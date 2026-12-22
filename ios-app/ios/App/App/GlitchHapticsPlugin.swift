import Capacitor
import CoreHaptics
import Foundation

/// Haptics for the game, played with Core Haptics.
///
/// `glitchpong-native.js` decides what every moment feels like and sends it here as
/// a short list of taps and buzzes. This file only turns that list into a pattern
/// and plays it, so a new or retuned pattern never needs a change here.
///
///     play({ events: [{ t, i, s, d? }], key? })
///         t   seconds from now
///         i   intensity, 0 to 1
///         s   sharpness, 0 (a dull thud) to 1 (a crisp tick)
///         d   length in seconds: with it the event is a buzz, without it a tap
///         key a name to stop the pattern by. A new pattern replaces the one that
///             was playing under the same key.
///     stop({ key })
@objc(GlitchHapticsPlugin)
public class GlitchHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GlitchHapticsPlugin"
    public let jsName = "GlitchHaptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private static let maxEvents = 32
    private static let maxSeconds = 5.0

    /// The engine reports back on a thread of its own, so everything that touches
    /// the properties below runs on this queue.
    private let queue = DispatchQueue(label: "glitchpong.haptics")
    private let supported = CHHapticEngine.capabilitiesForHardware().supportsHaptics
    private var engine: CHHapticEngine?
    private var running = false
    private var keyed: [String: CHHapticPatternPlayer] = [:]

    @objc func play(_ call: CAPPluginCall) {
        let events = Self.events(from: call.getArray("events") ?? [])
        let key = call.getString("key")
        guard supported, !events.isEmpty else {
            call.resolve()
            return
        }
        queue.async { [weak self] in
            guard let self = self else { return }
            do {
                let engine = try self.startedEngine()
                let player = try engine.makePlayer(with: CHHapticPattern(events: events, parameters: []))
                if let key = key {
                    try? self.keyed[key]?.stop(atTime: CHHapticTimeImmediate)
                    self.keyed[key] = player
                }
                try player.start(atTime: CHHapticTimeImmediate)
                call.resolve()
            } catch {
                // The engine can be stopped from outside (a phone call, the app going
                // to the background). Start it again for the next pattern.
                self.running = false
                call.reject("The haptic pattern could not be played.", "HAPTICS_FAILED", error)
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        let key = call.getString("key")
        queue.async { [weak self] in
            if let self = self, let key = key, let player = self.keyed.removeValue(forKey: key) {
                try? player.stop(atTime: CHHapticTimeImmediate)
            }
            call.resolve()
        }
    }

    // MARK: - The engine

    private func startedEngine() throws -> CHHapticEngine {
        let engine = try self.engine ?? makeEngine()
        if !running {
            try engine.start()
            running = true
        }
        return engine
    }

    private func makeEngine() throws -> CHHapticEngine {
        let engine = try CHHapticEngine()
        engine.playsHapticsOnly = true           // the game's sound comes from the web view
        engine.isAutoShutdownEnabled = true      // the engine stops itself when nothing has played for a while
        engine.stoppedHandler = { [weak self] _ in self?.engineStopped() }
        engine.resetHandler = { [weak self] in self?.engineStopped() }
        self.engine = engine
        return engine
    }

    private func engineStopped() {
        queue.async { [weak self] in
            self?.running = false
            self?.keyed.removeAll()
        }
    }

    // MARK: - Reading the pattern

    private static func events(from list: JSArray) -> [CHHapticEvent] {
        var events: [CHHapticEvent] = []
        for case let item as [String: Any] in list.prefix(maxEvents) {
            let intensity = number(item["i"]) ?? 0
            guard intensity > 0 else { continue }
            let time = min(max(number(item["t"]) ?? 0, 0), maxSeconds)
            let parameters = [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: Float(min(intensity, 1))),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: Float(min(max(number(item["s"]) ?? 0.5, 0), 1)))
            ]
            if let length = number(item["d"]), length > 0 {
                events.append(CHHapticEvent(eventType: .hapticContinuous, parameters: parameters,
                                            relativeTime: time, duration: min(length, maxSeconds)))
            } else {
                events.append(CHHapticEvent(eventType: .hapticTransient, parameters: parameters, relativeTime: time))
            }
        }
        return events
    }

    private static func number(_ value: Any?) -> Double? {
        guard let number = (value as? NSNumber)?.doubleValue, number.isFinite else { return nil }
        return number
    }
}
