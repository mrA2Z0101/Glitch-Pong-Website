import Capacitor
import Foundation
import GameKit
import UIKit

/// Game Center for the game: who is signed in, the leaderboards and the achievements.
///
/// `glitchpong-native.js` holds the leaderboard and achievement ids and decides
/// what to send. `docs/game-center.md` lists what has to be set up in App Store
/// Connect and in Xcode before any of this reaches Game Center. Until then every
/// call here fails quietly and the game carries on without it.
///
///     signIn()                                           → { signedIn, name }
///     submitScore({ leaderboardId, score })
///     reportAchievements({ achievements: [{ id, percent }] })
///     show({ view, leaderboardId? })                     view: "leaderboards", "achievements" or "dashboard"
///     event "change"                                     → { signedIn, name }, when the player signs in or out
@objc(GlitchGameCenterPlugin)
public class GlitchGameCenterPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GlitchGameCenterPlugin"
    public let jsName = "GlitchGameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportAchievements", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise)
    ]

    // Only touched on the main thread.
    private var asked = false                  // Game Center has been asked who is playing
    private var answered = false               // ...and has answered at least once
    private var waiting: [CAPPluginCall] = []  // signIn() calls made before that answer

    /// Game Center is only ever asked once: it keeps the handler and calls it again
    /// whenever the player signs in or out. iOS shows its own sign-in sheet the
    /// first time; someone who closes it signs in later from the Settings app.
    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.answered {
                call.resolve(self.playerState())
                return
            }
            self.waiting.append(call)
            if self.asked { return }
            self.asked = true
            GKLocalPlayer.local.authenticateHandler = { [weak self] signInSheet, _ in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    if let signInSheet = signInSheet, let screen = self.bridge?.viewController {
                        // Nobody is signed in. Game Center calls back once the sheet closes.
                        screen.present(signInSheet, animated: true)
                        return
                    }
                    self.answered = true
                    let state = self.playerState()
                    self.waiting.forEach { $0.resolve(state) }
                    self.waiting.removeAll()
                    self.notifyListeners("change", data: state)
                }
            }
        }
    }

    @objc func submitScore(_ call: CAPPluginCall) {
        guard let leaderboardId = call.getString("leaderboardId"), !leaderboardId.isEmpty,
              let score = call.getInt("score") else {
            call.reject("submitScore needs a leaderboardId and a whole-number score.", "BAD_REQUEST")
            return
        }
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated else {
                call.reject("Nobody is signed in to Game Center.", "SIGNED_OUT")
                return
            }
            GKLeaderboard.submitScore(score, context: 0, player: GKLocalPlayer.local,
                                      leaderboardIDs: [leaderboardId]) { error in
                if let error = error {
                    call.reject("Game Center did not take the score.", "SUBMIT_FAILED", error)
                } else {
                    call.resolve()
                }
            }
        }
    }

    @objc func reportAchievements(_ call: CAPPluginCall) {
        let items = call.getArray("achievements") ?? []
        let achievements: [GKAchievement] = items.compactMap { item in
            guard let item = item as? [String: Any], let id = item["id"] as? String, !id.isEmpty,
                  let percent = (item["percent"] as? NSNumber)?.doubleValue, percent.isFinite else { return nil }
            let achievement = GKAchievement(identifier: id)
            achievement.percentComplete = min(max(percent, 0), 100)
            achievement.showsCompletionBanner = false   // the game shows its own pop-up
            return achievement
        }
        if achievements.isEmpty {
            call.resolve()
            return
        }
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated else {
                call.reject("Nobody is signed in to Game Center.", "SIGNED_OUT")
                return
            }
            GKAchievement.report(achievements) { error in
                if let error = error {
                    call.reject("Game Center did not take the achievements.", "REPORT_FAILED", error)
                } else {
                    call.resolve()
                }
            }
        }
    }

    /// Opens Game Center's own screens over the game.
    @objc func show(_ call: CAPPluginCall) {
        let view = call.getString("view") ?? "dashboard"
        let leaderboardId = call.getString("leaderboardId") ?? ""
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated else {
                call.reject("Nobody is signed in to Game Center.", "SIGNED_OUT")
                return
            }
            // Straight to one leaderboard where iOS can (18 and later); otherwise the list of them.
            if #available(iOS 18.0, *), view == "leaderboards", !leaderboardId.isEmpty {
                GKAccessPoint.shared.trigger(leaderboardID: leaderboardId, playerScope: .global, timeScope: .allTime) {
                    call.resolve()
                }
                return
            }
            let state: GKGameCenterViewControllerState
            switch view {
            case "leaderboards": state = .leaderboards
            case "achievements": state = .achievements
            default: state = .dashboard
            }
            GKAccessPoint.shared.trigger(state: state) {
                call.resolve()
            }
        }
    }

    private func playerState() -> [String: Any] {
        let player = GKLocalPlayer.local
        return ["signedIn": player.isAuthenticated, "name": player.isAuthenticated ? player.alias : ""]
    }
}
