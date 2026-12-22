# Glitch Pong for iPhone

Glitch Pong (cabinet 01) on its own, as an iPhone app. It is the same game code as the
website, loaded from inside the app by [Capacitor](https://capacitorjs.com), so it
works offline and a change to the game shows up in both places.

The rest of the Glitchcade (the 3D arcade, the other cabinets) is not in the app.

## Run it on your Mac

You need Xcode and Node.js 24 or newer. In Terminal, from this folder:

```bash
npm install
```

```bash
npm run sync
```

```bash
npm run open
```

`npm run sync` gathers Glitch Pong's files into `www/` and hands them to the Xcode
project. `npm run open` opens that project in Xcode. Then, in Xcode:

1. Click **App** at the top of the left sidebar, then the **Signing & Capabilities** tab.
   Set **Team** to your Apple ID (add it under Xcode → Settings → Accounts if the list
   is empty).
2. At the top of the window choose where to run it: an iPhone simulator, or
   your own iPhone plugged in with a cable.
3. Press the ▶ button.

The first time you run on a real iPhone it asks you to turn on Developer Mode
(Settings → Privacy & Security) and to trust your developer certificate
(Settings → General → VPN & Device Management).

## After you change the game

The app holds a copy of the game files, so copy them in again and press ▶:

```bash
npm run sync
```

## What is in here

| | |
|---|---|
| `src/index.html` | The app's only page. It loads Glitch Pong and nothing else. |
| `build-www.mjs` | Copies the page, Glitch Pong's scripts and the images and sounds they name into `www/`. |
| `capacitor.config.json` | App name and id, background colour, hidden status bar. |
| `ios/App/App/Glitch*.swift` | The app's own native code: haptics and Game Center, as two small Capacitor plugins. |
| `ios/` | The Xcode project. The app icon and launch screen are under `ios/App/App/Assets.xcassets`. |
| `www/`, `node_modules/` | Built or downloaded. Not kept in git. |

## How the app differs from the website

The page sets `window.GLITCH_PONG_STANDALONE = true`, and `glitchpong-site.js` and
`glitchpong-cosmetics.js` read it. With no arcade around the game:

- The main menu has no EXIT TO ARCADE button.
- **The Eye's Lair** opens after you survive the Eye 5 times (`STANDALONE_LAIR_SURVIVALS`
  in `glitchpong-site.js`). On the website it is the reward for the arcade's Eye Gauntlet.
- The two prize-counter achievements (COLLECTOR, SOLD OUT) and the three cosmetics earned
  outside Pong (BRICKWORK, BRICK BREAKER, PRIZETRON) are left out.
- Coins are still paid for wins and spent in the Store.
- Save Data offers the save code but not a file download, which the app's web view
  can't do. A code copied from the website imports into the app, and the other way round.
- Online play is always peer-to-peer (see `docs/multiplayer.md`). The admin panel is not included.
- The main menu has a **DAILY GLITCH** button: one arena and rule twist a day, the same for
  everyone, with a streak and a coin reward (see `docs/daily-glitch.md`).
- The phone taps and rumbles along with the match. Settings → Controls has the
  OFF / LIGHT / FULL switch (see `docs/haptics.md`).
- Leaderboards and achievements go to Game Center once it is set up (see below).
- The app is locked to landscape and is iPhone-only.

`tests/standalone.test.mjs`, `tests/daily.test.mjs` and `tests/native.test.mjs` cover the list above.
They don't run the Swift code or touch a real phone: how the haptics feel and whether Game
Center accepts a score can only be checked on an iPhone.

## Before the App Store

- **Game Center.** It does nothing until you add the Game Center capability in Xcode and
  create three leaderboards and 25 achievements in App Store Connect. `docs/game-center.md`
  has the steps and every id. It needs a paid Apple Developer Program membership; with a
  free Apple ID the app still builds and plays, without Game Center.
- **Bundle id.** It is `io.github.mra2z0101.glitchpong`. To use another, change `appId`
  in `capacitor.config.json` and the Bundle Identifier in Xcode's Signing tab.
- **App icon.** The current one is the site's 128-pixel G mark enlarged to 1024 pixels,
  so it is a little soft. Replace `AppIcon-512@2x.png` with a 1024×1024 original (no
  transparency) if you have one.
- **Size.** The app is about 136 MB, nearly all of it the 39 music tracks.
