# The cabinet kit

`glitchcade-kit.js` is what Black-Hole Nexus (03), Signal Lost (04) and DEFRAG (05) share, so each has the polish Glitch Pong has without three copies of it:

- **Difficulty**: Easy, Medium and Hard, as in Glitch Pong.
- **Achievements**: counters and goals, as Glitch Pong's are, paying coins.
- **A guided first run**: Breakpoint's tutorial model, one step at a time.
- **Levels and upgrades**: XP to level 30, and credits for an upgrade tree, as Glitch Pong's levels and Breakpoint's shop.
- **Glitch Pong's sound and countdown**: its recorded effects and its pixel 3 · 2 · 1 · GO art.
- **Their screens and pop-ups**: the difficulty picker, the achievements screen, the upgrade screen, the unlock toast and the tutorial panel, built into the page in that page's own colours and buttons.

The top half of the file is plain logic and runs under Node (`tests/cabinet-kit.test.mjs`). The bottom half (`mountKit`) only runs when a page calls it.

## Difficulty

`DIFFICULTIES` names the three and sets what they do to a score: Easy ×0.75, Medium ×1, Hard ×1.5. Everything else a difficulty changes belongs to the game: each game's `rules.js` has a `DIFFICULTY` table, and Medium is always the game exactly as it was made.

Coins are the same on every difficulty. Each game keeps a best score per difficulty (`bestEasy`, `bestMedium`, `bestHard`), and its tests check that its own bot can still beat Hard.

## Achievements

A game's list is `[{ id, name, desc, stat, goal, coins, secret }]`. `stat` names a number the game's `achievementStats(save, run)` hands out: the record of finished runs plus the run going on now, so an achievement unlocks the moment it is earned. One with no `stat` is unlocked by name with `unlock(id)`.

- All three cabinets' unlocks are kept in one record, `glitchcade_cabinet_achievements_v1`: `{ nexus: { id: time }, signal: {...}, defrag: {...} }`. The save export carries it and Reset Progress clears it.
- An unlock pays `coins` (3 if it doesn't say) into the shared wallet. The game also adds them to the coins its own save says it has paid, so the arcade's daily board counts them as that cabinet's.
- "Erase what it keeps" in a cabinet's settings leaves its achievements alone. They pay coins, so erasing and earning them again would print money.
- **Ids are saved. Never rename one.** Add new ones at the end.

## Levels and upgrades

Every run earns **XP** and **credits**, from the game's `runReward(run)`, scaled by the difficulty like the score. The game-over screen shows what was earned and any level gained.

- **Levels** go to 30 (`LEVEL_MAX`). Level L takes `xpToNext(L)` = 250 × L^1.25 XP, so each takes a little longer than the last. Each game names them, three levels to a title.
- **Credits** are the game's own, kept in its own save. Arcade coins are never spent on upgrades, so the prize counter's economy is untouched.
- **The upgrade tree** is three branches of four (`UPGRADE_TREE` in the game's `rules.js`). A node can be bought once the one above it has a rank, and the n-th node of a branch needs player level 1, 3, 6 or 10 (`TIER_LEVELS`). Each rank costs `cost × 1.6^rank`.
- Ranks are kept flat in the save as `up_<id>`, so the save export carries them.
- **Upgrades in runs: On/Off** on the upgrade screen plays the game exactly as made, without losing what was bought.
- Each game's tests check that a run with every upgrade at its top rank is still the same game: the bot still beats it, and nothing an upgrade does breaks a fairness rule.

## Recorded sound and the countdown

`SAMPLES` names Glitch Pong's recorded effects in `sounds/sfx`: Button Hover, Game Start, Game Over, Glitch Pulse, Dash Activation, Dash Cooldown Ready, Near Miss, Critical Moment, Score Sound, Teleport, Juke, the combo build and the crowd. `createSampler(ctx, dest)` loads them and plays them through the game's own Web Audio graph, so the game's volume and mute apply. Until a file has loaded, `play()` returns false and the game plays its synthesized sound instead, so nothing is ever silent.

Each game's `audio.js` has a `RECORDED` table: which of its sounds use which recording, and how loud. Sounds that happen many times a second (every packet, every shot, every move) stay synthesized, so a run doesn't turn into a wall of samples.

`mountKit({ hover })` plays Glitch Pong's hover sound when a mouse moves onto a button. A touch screen doesn't get it, since there it would play with every tap.

`drawCountdown(ctx, key, x, y, h, alpha)` draws Glitch Pong's own pixel 3, 2, 1 and GO (`assets/`), the same art its matches start with. Each game falls back to its text countdown until the pictures have loaded.

## The guided first run

Steps are `[{ id, text, touch, when(e), done(e, shown) }]`. `e` is whatever the game counts while the lesson runs; `shown` is how long the step has been up. A step shows once `when` holds and stays until `done`. A `filler` step only shows while nothing else has anything to say, and isn't counted in TUTORIAL n / total.

Each game runs it on the first run on Easy or Medium, from its first sector, and ends it when that sector clears or every step is done. Pause has **Skip the tutorial**; Settings → **Tutorial** sets it to run again.

## Adding the kit to another cabinet

1. In `rules.js`: a `DIFFICULTY` table, `createRun({ difficulty, upgrades })`, scores through the multiplier, `ACHIEVEMENTS`, `achievementStats`, `UPGRADES`, `UPGRADE_TREE`, `runReward`, `levelTitle`, and the new fields in the save.
2. In `game.js`: `mountKit({ screens, stage, sfx })`, `createAchievements(game, ACHIEVEMENTS, { store: achievementStore, pay })`, a check every half second in play and at the end of a run, the difficulty picker on Play, and the lesson.
3. In `index.html`: the Achievements button, Settings → Tutorial, Pause → Skip the tutorial, and where the tutorial panel sits on that page.
4. Add the game's id to `ACH_GAMES` in the kit and to the save export's entry in `glitchpong-site.js`.
