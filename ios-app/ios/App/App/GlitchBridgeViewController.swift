import Capacitor

/// The web view the game runs in, with the app's own plugins added to it.
/// They are written in this folder, so Capacitor can't find them by itself the
/// way it finds a plugin installed from npm.
class GlitchBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GlitchHapticsPlugin())
        bridge?.registerPluginInstance(GlitchAppIconPlugin())
        bridge?.registerPluginInstance(GlitchGameCenterPlugin())
    }
}
