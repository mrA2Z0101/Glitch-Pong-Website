# Game Center

The iPhone app sends three leaderboards and the game's achievements to Game Center. Until the setup below is done, the app behaves exactly as it did before: Game Center answers "not available", and the game carries on without it.

## What the app does

- Asks Game Center who is playing when the app opens. If nobody is signed in, iOS shows its own sign-in sheet once. Someone who closes it can sign in later from the Settings app.
- After every match and every achievement unlock, sends anything that has gone up: the longest rally, the number of Eye survivals and each achievement's progress.
- Sends the Daily Glitch score whenever the player sets a new best for the day (see [daily-glitch.md](daily-glitch.md)).
- Adds a **GAME CENTER ACHIEVEMENTS** button to the Achievements screen, **GAME CENTER LEADERBOARDS** to the Stats screen and **LEADERBOARD** to the Daily Glitch panel. On iOS 18 and later that last one opens straight on the daily leaderboard; before that it opens the list of leaderboards.

The game's own achievements stay the source of truth. Game Center gets a copy, so a player who signs in late, or on a new phone after importing a save code, has everything sent the next time something changes.

## Setup

You need a paid Apple Developer Program membership. A free Apple ID can build and run the app, but can't use Game Center.

### 1. Xcode

1. Open the project (`npm run open` in `ios-app/`).
2. Click **App** at the top of the left sidebar, then the **Signing & Capabilities** tab.
3. Click **+ Capability** and add **Game Center**.

That creates `App.entitlements` and turns Game Center on for the bundle id. It is left out of the repository on purpose: with it in, the app would no longer build for anyone signing with a free Apple ID.

### 2. App Store Connect

Create the app record if there isn't one (bundle id `io.github.mra2z0101.glitchpong`), then open its **Game Center** page and add the items below. The ids must match exactly, and can never be changed afterwards.

#### Leaderboards

| Leaderboard ID | Type | Display name | Score format | Submission type | Sort order | Suffix |
|---|---|---|---|---|---|---|
| `glitchpong.lb.longest_rally` | Classic | Longest Rally | Integer | Best Score | High to Low | hit / hits |
| `glitchpong.lb.eye_survivals` | Classic | Eye Survivals | Integer | Best Score | High to Low | survival / survivals |
| `glitchpong.lb.daily_score` | Recurring | Daily Glitch | Integer | Best Score | High to Low | point / points |

For the recurring one:

- **Start Date and Time:** any coming day at 00:00. App Store Connect takes this time in UTC, which is when the Daily Glitch changes.
- **Duration:** 1 day.
- **Restarts Interval:** 1 day.

#### Achievements

All 25 are **Achievable More Than Once: No**. Use the description for both the pre-earned and the earned text. Each one needs a 1024 × 1024 image. The points are a suggestion: they add up to 800, and Game Center allows 1000 in all (100 at most for one achievement), so there is room to add more later.

| Achievement ID | Display name | Description | Points | Hidden |
|---|---|---|---|---|
| `glitchpong.ach.first_win` | Boot Sequence | Win your first match. | 10 | No |
| `glitchpong.ach.streak_3` | Hat Trick | Win 3 matches in a row. | 20 | No |
| `glitchpong.ach.streak_7` | Unstoppable | Win 7 matches in a row. | 50 | No |
| `glitchpong.ach.matches_25` | Regular | Play 25 matches. | 20 | No |
| `glitchpong.ach.wins_50` | Glitch Legend | Win 50 matches. | 60 | No |
| `glitchpong.ach.rally_25` | Long Connection | Keep a rally going for 25 hits. | 20 | No |
| `glitchpong.ach.rally_50` | Marathon Signal | Keep a rally going for 50 hits. | 40 | No |
| `glitchpong.ach.shutout` | Flawless | Win a match without giving up a point. | 30 | No |
| `glitchpong.ach.comeback` | System Reboot | Win a match after trailing by 4 or more. | 30 | No |
| `glitchpong.ach.clutch` | Ice in the Veins | Win a match that went to Clutch Mode. | 30 | No |
| `glitchpong.ach.hard_win` | Hard Reset | Beat the Hard AI. | 30 | No |
| `glitchpong.ach.hard_wins_10` | Overclocked | Beat the Hard AI 10 times. | 50 | No |
| `glitchpong.ach.world_tour` | World Tour | Win a match in all twenty arenas. | 60 | No |
| `glitchpong.ach.critical` | Meltdown | Push a rally to Critical Heat (80%+). | 10 | No |
| `glitchpong.ach.boss` | Eye Contact | Survive the Eye. | 20 | No |
| `glitchpong.ach.boss_5` | Eye of the Storm | Survive the Eye 5 times. | 30 | No |
| `glitchpong.ach.powerups_25` | Power User | Collect 25 power-ups. | 20 | No |
| `glitchpong.ach.dash_100` | Afterburner | Dash 100 times. | 20 | No |
| `glitchpong.ach.level_10` | Signal Surge | Reach level 10. | 30 | No |
| `glitchpong.ach.level_25` | Glitch Master | Reach level 25. | 60 | No |
| `glitchpong.ach.coins_100` | High Score | Earn 100 Glitchcade coins. | 20 | No |
| `glitchpong.ach.online_win` | Handshake | Win an online match. | 30 | No |
| `glitchpong.ach.mastery_1` | True Colours | Master a cosmetic: win 25 matches with it equipped. | 40 | No |
| `glitchpong.ach.full_set` | Matching Outfit | Win a match wearing a complete cosmetic set. | 30 | Yes |
| `glitchpong.ach.boss_10` | Staring Contest | Survive the Eye 10 times. | 40 | Yes |

The two hidden ones are the game's secret achievements. The app sends nothing for them until they are unlocked, so Game Center keeps them hidden too.

The website's two prize-counter achievements (COLLECTOR, SOLD OUT) aren't in the app, so they aren't here.

### 3. Turn it on for the version

On the app version's page in App Store Connect, tick **Game Center**. The leaderboards and achievements are reviewed along with the app, and reach players once that version is approved. Until then, test them in a build you run from Xcode on an iPhone that is signed in to Game Center.

## Adding an achievement later

1. Add it to the game as usual (see [achievements.md](achievements.md)).
2. Create it in App Store Connect with the id `glitchpong.ach.` followed by the game's `id`.
3. Add its row to the table above. `tests/native.test.mjs` fails until this page lists every achievement the app has.

A point value can't be changed once its achievement is live, so new ones have to fit in what is left of the 1000.

## Where it lives

- `ios-app/ios/App/App/GlitchGameCenterPlugin.swift`: the Capacitor plugin that talks to GameKit.
- `glitchpong-native.js`: the ids, and what gets sent when.
- `glitchpong-cloud.js`: the Game Center save, which uses the same plugin and the same sign-in. It is switched off until iCloud is set up too: see "Game Center save" in [`ios-app/README.md`](../ios-app/README.md).
- `glitchpong-site.js`: search for `Game Center` for the sign-in at launch, the sync and the three buttons.

`tests/native.test.mjs` covers the JavaScript side with a stand-in plugin. Nothing in the tests talks to Game Center itself: signing in, a score appearing on a leaderboard and an achievement appearing in the Game Center app all have to be checked on a real iPhone once the setup above is done.
