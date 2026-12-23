import Capacitor
import UIKit

/// The app's icon on the Home Screen.
///
/// The game's Store has an APP ICONS tab (`APP_ICONS` in `glitchpong-cosmetics.js`).
/// Every icon in it except the standard one is an extra icon set in
/// `Assets.xcassets`, named `AppIcon-<id>`, where `<id>` is the item's id in that
/// list. This file only switches between them and says which one is on. Which icons
/// a player has earned is the game's business, not this file's.
///
///     get()          -> { supported, icon }
///     set({ icon })  -> { supported, icon }
///         icon       an id from the Store, e.g. "mixtape".
///                    "default" is the icon the app came with.
///         supported  false where iOS won't let an app change its icon.
///
/// `set` fails, and changes nothing, if the app has no icon set of that name. It
/// finds that out itself and never asks iOS for such a name: after one request for
/// an icon the app doesn't have, iOS turned down every later change (seen in the
/// simulator, until the simulator was restarted).
///
/// iOS shows its own notice every time the icon changes. An app can't turn it off.
/// `set` answers once the player has pressed OK on it.
@objc(GlitchAppIconPlugin)
public class GlitchAppIconPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GlitchAppIconPlugin"
    public let jsName = "GlitchAppIcon"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)
    ]

    private static let prefix = "AppIcon-"
    private static let standard = "default"

    @objc func get(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(Self.state())
        }
    }

    @objc func set(_ call: CAPPluginCall) {
        let id = call.getString("icon") ?? ""
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons else {
                call.reject("This device can't change the app's icon.", "UNSUPPORTED")
                return
            }
            // The game only sends ids made of lower-case letters and digits. Anything
            // else is not an icon set's name, so it is refused before iOS is asked.
            guard !id.isEmpty, id.count <= 40, id.allSatisfy({ $0.isASCII && ($0.isLowercase || $0.isNumber) }) else {
                call.reject("That is not an icon's name.", "NO_SUCH_ICON")
                return
            }
            guard id == Self.standard || Self.built().contains(Self.prefix + id) else {
                call.reject("The app has no icon called \(id).", "NO_SUCH_ICON")
                return
            }
            let name: String? = id == Self.standard ? nil : Self.prefix + id
            if app.alternateIconName == name {
                call.resolve(Self.state())
                return
            }
            app.setAlternateIconName(name) { error in
                DispatchQueue.main.async {
                    if let error = error {
                        call.reject(error.localizedDescription, "NOT_CHANGED")
                    } else {
                        call.resolve(Self.state())
                    }
                }
            }
        }
    }

    /// The extra icon sets Xcode built into the app. It lists them in Info.plist.
    private static func built() -> Set<String> {
        let icons = Bundle.main.object(forInfoDictionaryKey: "CFBundleIcons") as? [String: Any]
        let extra = icons?["CFBundleAlternateIcons"] as? [String: Any]
        return Set((extra ?? [:]).keys)
    }

    /// Which icon is on now, as the Store's id for it. Call it on the main thread.
    private static func state() -> [String: Any] {
        let app = UIApplication.shared
        var icon = standard
        if let name = app.alternateIconName, name.hasPrefix(prefix) {
            icon = String(name.dropFirst(prefix.count))
        }
        return ["supported": app.supportsAlternateIcons, "icon": icon]
    }
}
