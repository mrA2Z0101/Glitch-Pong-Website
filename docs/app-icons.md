# App icons

The iPhone app's Store has an **APP ICONS** tab. An icon you pick there replaces the Glitch Pong icon on the Home Screen. The website has no such tab: a web page can't change an icon.

## The icons

| Icon | Rarity | How you get it |
|---|---|---|
| NEON CORE | Common | You start with it. It is the app's standard icon |
| DEAD CHANNEL | Common | Reach level 5 |
| CLASSIC GRID | Rare | Win 5 matches in Classic Grid |
| MATRIX MAINFRAME | Rare | Win 3 matches in Matrix Mainframe |
| THE CONSTRUCT | Rare | Win 3 matches in The Construct |
| HIGH SCORE | Rare | 50 coins |
| STREAK | Rare | Win the Daily Glitch 7 days in a row |
| MIXTAPE | Epic | 70 coins |
| CRITICAL | Epic | Win 3 matches that reached Critical Heat |
| THE EYE | Legendary | Survive the Eye 5 times |
| EVENT HORIZON | Legendary | Win 8 matches in Black-Hole Nexus |
| NO DAYS OFF | Legendary | Win the Daily Glitch 30 days in a row |
| GOLD MASTER | Legendary | Reach level 50 |
| MISSING TEXTURE | Epic, secret | Unlock the World Tour achievement (win in all twenty arenas) |
| STEALTH | Epic, secret | Win 3 matches without giving up a point |

The two secret icons show as `? ? ?` until they are earned. The streak counts the longest run of days ever reached, so an icon that was earned stays earned after the streak breaks.

Icons are cosmetic like everything else in the Store. They have no gold trim, they are left out of Shuffle Loadout, and they are not part of a matching set.

## How it behaves

- There is one icon for the whole phone, so it does not matter which player's side the Store is showing.
- iOS shows its own notice ("You have changed the icon for Glitch Pong") every time the icon changes. An app can't turn that off. The game waits behind the notice, and the card says CHANGING… until OK is pressed.
- The phone keeps which icon is on, not the save. The game asks the phone when it starts and when the Store opens, and shows what it answers. So after a save is moved from another phone, the icon on the Home Screen is still the one this phone had.
- A save that goes to the website and back keeps the icons that were bought.
- Where iOS won't let an app change its icon, the tab says so and still shows what has been unlocked.
- The Swift plugin looks an icon's name up in the built app before it asks iOS for it, and refuses a name the app doesn't have. iOS must not be asked for one: see "What has been checked".

## How it is built

| Part | File |
|---|---|
| The list of icons and their unlock rules (`APP_ICONS`), and the drawings (`drawAppIcon`) | `glitchpong-cosmetics.js` |
| The tab's cards and the USE THIS ICON button | `glitchpong-site.js` (`useAppIcon`, `refreshAppIcon`) |
| The calls to the phone (`GlitchNative.appIcon.get()` and `.set(id)`) | `glitchpong-native.js` |
| The Swift side, which calls `UIApplication.setAlternateIconName` | `ios-app/ios/App/App/GlitchAppIconPlugin.swift` |
| The picture files | `ios-app/ios/App/App/Assets.xcassets/AppIcon-<id>.appiconset/` |
| The script that writes the picture files | `scripts/make-app-icons.mjs` |

The `icon` slot is in `APP_SLOTS`, not `SLOTS`. It joins `SLOTS` only on the app's page (`window.GLITCH_PONG_STANDALONE`), which is what keeps the tab off the website.

Each icon is drawn once, by one function, on a 1024 × 1024 canvas. The Store's cards show that drawing made small, and `scripts/make-app-icons.mjs` saves the same drawing as the file Xcode builds into the app. The standard icon is the exception: it is a picture (`AppIcon.appiconset`), and `assets/app_icon.png` is a small copy of it for its card.

An icon set's name in Xcode is `AppIcon-` followed by the icon's id in `APP_ICONS`. Xcode builds every icon set into the app because the project sets `ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = YES`.

Two things the unlock rules count were added for the icons: `criticalWins` (an achievement counter: a win in a match where a rally reached Critical Heat) and `dailyBestStreak` (read from the Daily Glitch save).

## Adding an icon

1. Add a line to `APP_ICONS` in `glitchpong-cosmetics.js`. The id is lower-case letters and digits only.
2. Write its drawing function next to the others and add it to `ICON_ART`.
3. Run `node scripts/make-app-icons.mjs`. It needs Playwright (`npm i playwright`).
4. Look at the new picture, add the icon to the table above, and commit the new `AppIcon-<id>.appiconset` folder.
5. Build the app in Xcode. Nothing in the Xcode project needs to change.

`tests/app-icons.test.mjs` fails if an icon in the Store has no picture, if a picture is the wrong size or has transparency, or if this page's table and the Store disagree.

## What has been checked

The Store tab was checked in a phone-sized browser with a stand-in for the Swift plugin.

The app was built with Xcode 27.3 and run in the iPhone 17 simulator with the real Swift plugin:

- The built app's `Info.plist` lists all 14 extra icons.
- The Store changed the icon to each of the 15 in turn. A small UI test pressed OK on iOS's notice each time. The notice showed the right picture every time, the card then said ON YOUR HOME SCREEN, and the save followed.
- The two icons that cost coins were bought first, and the coins were taken once.
- After the app was closed, the Home Screen showed the new icon. When the app was opened again, the Store showed the icon the phone reported.
- Closing the app while the notice was still up kept the new icon and did no harm.

The first run also found the reason for the look-up in the Swift plugin. A request for an icon the app doesn't have failed, as it should, but after it iOS turned down every later change with "Resource temporarily unavailable", for real icons too, until the simulator was restarted.

The look-up was added and the run was repeated, starting with a request for an icon the app doesn't have. The plugin refused it itself, the simulator's log showed that iOS was never asked for it, and all 15 changes after it went through.

It has not been tried on an iPhone.
