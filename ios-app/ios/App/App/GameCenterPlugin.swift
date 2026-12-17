import Capacitor
import Foundation
import GameKit

/// Game Center for Glitch Pong: signs the player in and keeps their save among the saved
/// games of their Game Center account. The web half is glitchpong-cloud.js.
///
/// It stays off unless capacitor.config.json sets plugins.GameCenter.enabled to true. The
/// app can only talk to Game Center once it is signed with the Game Center and iCloud
/// capabilities, which need an Apple Developer Program membership (see ios-app/README.md).
@objc(GlitchGameCenterPlugin)
public class GlitchGameCenterPlugin: CAPPlugin, CAPBridgedPlugin, GKLocalPlayerListener {
    public let identifier = "GlitchGameCenterPlugin"
    public let jsName = "GameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "loadSave", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeSave", returnType: CAPPluginReturnPromise)
    ]

    private var askedToSignIn = false
    private var answered = false
    private var listening = false
    private var waiting: [CAPPluginCall] = []

    // MARK: Signing in

    /// Resolves with { available, signedIn, playerId, alias, displayName }.
    /// Later changes (the player signs in or out in Settings) arrive as "playerChanged".
    @objc func signIn(_ call: CAPPluginCall) {
        guard getConfig().getBoolean("enabled", false) else {
            call.resolve(["available": false, "signedIn": false])
            return
        }
        DispatchQueue.main.async {
            if self.answered {
                call.resolve(self.playerState())
                return
            }
            self.waiting.append(call)
            if self.askedToSignIn { return }
            self.askedToSignIn = true
            self.watchSignIn()
        }
    }

    /// Game Center keeps this handler and calls it again whenever the answer changes.
    private func watchSignIn() {
        GKLocalPlayer.local.authenticateHandler = { [weak self] viewController, error in
            DispatchQueue.main.async { self?.signInAnswered(viewController, error) }
        }
    }

    private func signInAnswered(_ viewController: UIViewController?, _ error: Error?) {
        if let viewController = viewController {
            // Nobody is signed in on this iPhone: show Game Center's own sign-in sheet.
            // The handler runs again once the player has signed in or closed it.
            bridge?.viewController?.present(viewController, animated: true)
            return
        }
        if let error = error {
            CAPLog.print("Game Center sign-in: \(error.localizedDescription)")
        }
        let local = GKLocalPlayer.local
        if local.isAuthenticated && !listening {
            listening = true
            local.register(self)
        }
        let state = playerState()
        let first = !answered
        answered = true
        waiting.forEach { $0.resolve(state) }
        waiting.removeAll()
        if !first {
            notifyListeners("playerChanged", data: state)
        }
    }

    private func playerState() -> [String: Any] {
        let local = GKLocalPlayer.local
        guard local.isAuthenticated else {
            return ["available": true, "signedIn": false]
        }
        return [
            "available": true,
            "signedIn": true,
            "playerId": local.gamePlayerID,
            "alias": local.alias,
            "displayName": local.displayName
        ]
    }

    // MARK: The saved game

    /// Resolves with { found: false }, or { found: true, data, modified, device }.
    @objc func loadSave(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), !name.isEmpty else {
            call.reject("A save name is required.")
            return
        }
        let local = GKLocalPlayer.local
        guard local.isAuthenticated else {
            call.reject("Not signed in to Game Center.", "NOT_SIGNED_IN")
            return
        }
        local.fetchSavedGames { games, error in
            if let error = error {
                call.reject(error.localizedDescription, "LOAD_FAILED", error)
                return
            }
            // Two devices that saved while apart leave two saves with one name. Newest first.
            let copies = (games ?? [])
                .filter { $0.name == name }
                .sorted { ($0.modificationDate ?? .distantPast) > ($1.modificationDate ?? .distantPast) }
            guard let newest = copies.first else {
                call.resolve(["found": false])
                return
            }
            newest.loadData { data, error in
                guard let data = data, let text = String(data: data, encoding: .utf8) else {
                    call.reject(error?.localizedDescription ?? "The save could not be read.", "LOAD_FAILED", error)
                    return
                }
                let result: [String: Any] = [
                    "found": true,
                    "data": text,
                    "modified": (newest.modificationDate ?? Date()).timeIntervalSince1970 * 1000,
                    "device": newest.deviceName ?? ""
                ]
                guard copies.count > 1 else {
                    call.resolve(result)
                    return
                }
                // Keep the newest copy and tell Game Center the others are settled.
                local.resolveConflictingSavedGames(copies, with: data) { _, _ in
                    call.resolve(result)
                }
            }
        }
    }

    /// Saves { name, data } (data is the save's text). Resolves with { modified }.
    @objc func storeSave(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), !name.isEmpty,
              let text = call.getString("data"), let data = text.data(using: .utf8) else {
            call.reject("A save name and its data are required.")
            return
        }
        let local = GKLocalPlayer.local
        guard local.isAuthenticated else {
            call.reject("Not signed in to Game Center.", "NOT_SIGNED_IN")
            return
        }
        local.saveGameData(data, withName: name) { saved, error in
            if let error = error {
                call.reject(error.localizedDescription, "SAVE_FAILED", error)
                return
            }
            call.resolve(["modified": (saved?.modificationDate ?? Date()).timeIntervalSince1970 * 1000])
        }
    }

    // MARK: GKSavedGameListener

    /// Another device saved: the web half compares and takes the save if it is ahead.
    public func player(_ player: GKPlayer, didModifySavedGame savedGame: GKSavedGame) {
        notifyListeners("saveChanged", data: ["name": savedGame.name ?? ""])
    }

    public func player(_ player: GKPlayer, hasConflictingSavedGames savedGames: [GKSavedGame]) {
        notifyListeners("saveChanged", data: ["name": savedGames.first?.name ?? ""])
    }
}
