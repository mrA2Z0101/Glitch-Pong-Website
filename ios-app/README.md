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
| `capacitor.config.json` | App name and id, background colour, hidden status bar, the Game Center switch. |
| `ios/` | The Xcode project. The app icon and launch screen are under `ios/App/App/Assets.xcassets`. |
| `ios/App/App/GameCenterPlugin.swift` | The native half of the Game Center save (see below). |
| `../glitchpong-cloud.js` | The web half: decides when to save to Game Center and when to restore. |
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
- The app is locked to landscape and is iPhone-only.
- With Game Center turned on (next section), progress is saved to the player's Game Center
  account. The website keeps its save in the browser only.

`tests/standalone.test.mjs` covers the list above.

## Game Center save

The app can keep the player's save in their Game Center account, so progress survives a
deleted app and follows them to another iPhone. The save is the same one Save Data exports:
level, XP, perks, stats, achievements, coins, cosmetics and settings.

**It is switched off in this repository**, because Apple only lets an app use Game Center
when all of these are true:

1. You are in the paid **Apple Developer Program**. A free Apple ID (a "Personal Team", the
   kind whose apps stop opening after 7 days) cannot sign an app for Game Center or iCloud,
   and the build fails if you add them.
2. The app has a record in **App Store Connect** with the same bundle id, and Game Center is
   turned on for it there. Until then Game Center answers "this application is not recognized".
3. In Xcode, under **App → Signing & Capabilities → + Capability**, the app has **Game
   Center** and **iCloud**. For iCloud tick **iCloud Documents** and add a container (Xcode
   offers `iCloud.io.github.mra2z0101.glitchpong`). Saved games are stored in the player's
   iCloud, which is why both are needed.

Then turn it on in `capacitor.config.json` and run `npm run sync`:

```json
"GameCenter": { "enabled": true }
```

How it behaves once it is on:

- The app signs the player in to Game Center when it opens. If nobody is signed in on the
  iPhone, iOS shows its own sign-in sheet; closing it just leaves the save on the device.
- Progress is saved to the account a few seconds after it changes, when the player returns
  to the main menu, and when the app goes to the background.
- A new install with nothing on it takes the save from Game Center and restarts once.
- A save made on another iPhone is picked up when the app opens or comes back to the
  front. Restoring reloads the game, so mid-match it waits for the main menu.
- If this iPhone and Game Center each hold progress the other lacks, nothing is overwritten:
  a card on the main menu, and Settings → Save Data, show both and the player picks one.
- Offline, or signed out, the game plays as before and saves on the device.

`glitchpong-cloud.js` holds those rules (`decide()` is the whole table) and
`tests/cloud-save.test.mjs` covers them against a stand-in for the native plugin. The
plugin itself only runs on a real iPhone signed as above.

## Before the App Store

- **Bundle id.** It is `io.github.mra2z0101.glitchpong`. To use another, change `appId`
  in `capacitor.config.json` and the Bundle Identifier in Xcode's Signing tab.
- **App icon.** The current one is the site's 128-pixel G mark enlarged to 1024 pixels,
  so it is a little soft. Replace `AppIcon-512@2x.png` with a 1024×1024 original (no
  transparency) if you have one.
- **Size.** The app is about 136 MB, nearly all of it the 39 music tracks.
