import Capacitor
import Foundation
import GameKit
import UIKit

/// Game Center for the game: who is signed in, the leaderboards, the achievements and,
/// where it is switched on, the player's save.
///
/// `glitchpong-native.js` holds the leaderboard and achievement ids and decides what to
/// send. `glitchpong-cloud.js` decides when the save goes up to Game Center and when it
/// comes back. `docs/game-center.md` lists what has to be set up in App Store Connect and
/// in Xcode before any of this reaches Game Center. Until then every call here fails
/// quietly and the game carries on without it.
///
///     signIn()                                           → { signedIn, name, playerId, saves }
///     submitScore({ leaderboardId, score })
///     reportAchievements({ achievements: [{ id, percent }] })
///     show({ view, leaderboardId? })                     view: "leaderboards", "achievements" or "dashboard"
///     loadSave({ name })                                 → { found: false } or { found: true, data, modified, device }
///     storeSave({ name, data })                          → { modified }
///     event "change"                                     → the same as signIn(), when the player signs in or out later
///     event "saveChanged"                                → { name }, when another device saved
///
/// `saves` is plugins.GlitchGameCenter.saves in capacitor.config.json. It is off in this
/// repository: saved games live in the player's iCloud, so they need the iCloud capability
/// as well as Game Center (see ios-app/README.md).
@objc(GlitchGameCenterPlugin)
public class GlitchGameCenterPlugin: CAPPlugin, CAPBridgedPlugin, GKLocalPlayerListener {
    public let identifier = "GlitchGameCenterPlugin"
    public let jsName = "GlitchGameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportAchievements", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "loadSave", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeSave", returnType: CAPPluginReturnPromise)
    ]

    // Only touched on the main thread.
    private var asked = false                  // Game Center has been asked who is playing
    private var answered = false               // ...and has answered at least once
    private var listening = false              // ...and tells us when another device saves
    private var waiting: [CAPPluginCall] = []  // signIn() calls made before that answer

    private var savesOn: Bool { getConfig().getBoolean("saves", false) }

    // MARK: Signing in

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
            GKLocalPlayer.local.authenticateHandler = { [weak self] signInSheet, error in
                DispatchQueue.main.async { self?.signInAnswered(signInSheet, error) }
            }
        }
    }

    private func signInAnswered(_ signInSheet: UIViewController?, _ error: Error?) {
        if let signInSheet = signInSheet, let screen = bridge?.viewController {
            // Nobody is signed in. Game Center calls back once the sheet closes.
            screen.present(signInSheet, animated: true)
            return
        }
        if let error = error {
            CAPLog.print("Game Center sign-in: \(error.localizedDescription)")
        }
        let local = GKLocalPlayer.local
        if savesOn && local.isAuthenticated && !listening {
            listening = true
            local.register(self)
        }
        let state = playerState()
        let first = !answered
        answered = true
        waiting.forEach { $0.resolve(state) }
        waiting.removeAll()
        // Everyone who asked has just been answered. Later answers are news.
        if !first {
            notifyListeners("change", data: state)
        }
    }

    private func playerState() -> [String: Any] {
        let player = GKLocalPlayer.local
        let signedIn = player.isAuthenticated
        return [
            "signedIn": signedIn,
            "name": signedIn ? player.alias : "",
            "playerId": signedIn ? player.gamePlayerID : "",
            "saves": savesOn
        ]
    }

    // MARK: Leaderboards and achievements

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

    // MARK: The saved game

    /// The player whose saved games can be used, or nil with the call already rejected.
    private func playerForSaves(_ call: CAPPluginCall) -> GKLocalPlayer? {
        guard savesOn else {
            call.reject("Game Center saves are switched off in this build.", "SAVES_OFF")
            return nil
        }
        let local = GKLocalPlayer.local
        guard local.isAuthenticated else {
            call.reject("Nobody is signed in to Game Center.", "SIGNED_OUT")
            return nil
        }
        return local
    }

    /// Resolves with { found: false }, or { found: true, data, modified, device }.
    @objc func loadSave(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), !name.isEmpty else {
            call.reject("loadSave needs the save's name.", "BAD_REQUEST")
            return
        }
        guard let local = playerForSaves(call) else { return }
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
            call.reject("storeSave needs the save's name and its data.", "BAD_REQUEST")
            return
        }
        guard let local = playerForSaves(call) else { return }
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
