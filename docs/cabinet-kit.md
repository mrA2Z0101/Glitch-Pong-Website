# The cabinet kit

`glitchcade-kit.js` is what Black-Hole Nexus (03), Signal Lost (04) and DEFRAG (05) share, so each has the polish Glitch Pong has without three copies of it:

- **Difficulty**: Easy, Medium and Hard, as in Glitch Pong.
- **Achievements**: counters and goals, as Glitch Pong's are, paying coins.
- **A guided first run**: Breakpoint's tutorial model, one step at a time.
- **Their screens and pop-ups**: the difficulty picker, the achievements screen, the unlock toast and the tutorial panel, built into the page in that page's own colours and buttons.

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

## The guided first run

Steps are `[{ id, text, touch, when(e), done(e, shown) }]`. `e` is whatever the game counts while the lesson runs; `shown` is how long the step has been up. A step shows once `when` holds and stays until `done`. A `filler` step only shows while nothing else has anything to say, and isn't counted in TUTORIAL n / total.

Each game runs it on the first run on Easy or Medium, from its first sector, and ends it when that sector clears or every step is done. Pause has **Skip the tutorial**; Settings → **Tutorial** sets it to run again.

## Adding the kit to another cabinet

1. In `rules.js`: a `DIFFICULTY` table, `createRun({ difficulty })`, scores through the multiplier, `ACHIEVEMENTS`, `achievementStats`, and the new fields in the save.
2. In `game.js`: `mountKit({ screens, stage, sfx })`, `createAchievements(game, ACHIEVEMENTS, { store: achievementStore, pay })`, a check every half second in play and at the end of a run, the difficulty picker on Play, and the lesson.
3. In `index.html`: the Achievements button, Settings → Tutorial, Pause → Skip the tutorial, and where the tutorial panel sits on that page.
4. Add the game's id to `ACH_GAMES` in the kit and to the save export's entry in `glitchpong-site.js`.
