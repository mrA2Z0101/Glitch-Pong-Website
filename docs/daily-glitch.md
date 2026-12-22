# Daily Glitch

The iPhone app's challenge of the day: one arena and one rule twist, the same for every player. It takes the place of the arcade floor's daily board, which the app doesn't have. The website doesn't show it.

Players open it from the **DAILY GLITCH** button at the top left of the app's main menu. The button shows what a win pays today, or a tick and the streak once today's win is in.

## How a day works

- The day is the **UTC** date, so it turns over at the same moment for everyone (and at the same moment as the Game Center leaderboard, see [game-center.md](game-center.md)). The panel counts down to the next one.
- The match is against the **Medium** AI, first to 7 unless the twist says otherwise.
- It is a normal match with a few rules changed. It earns XP, the usual 10 coins for a win, and achievements.
- Players can retry as often as they like. The best score of the day is kept.
- When the match ends, the player's own arena and difficulty are put back.

A match that is still going when the day turns over counts for the day it started on, but its score isn't sent to Game Center, because that leaderboard has already moved on.

## Arenas and twists

Every arena except THE EYE'S LAIR (which has to be earned) is dealt out in a shuffled order, so each one comes up once every 19 days and never two days running. The seven twists are dealt the same way on their own seven-day cycle.

| Twist | What changes | Rules |
|---|---|---|
| OVERCLOCK | Serves are fast, and every return adds more speed than usual. | `startSpeed: 8, speedGain: 1.4` |
| HEATWAVE | Heat builds almost twice as fast, so the Eye comes early. | `heatRate: 1.8` |
| NO LIMITER | The ball has no top speed. | `maxSpeed: 0, speedGain: 1.3` |
| POWER SURGE | Power-ups appear far more often. Never on ARCHIVE BUILD 0.1, which starts with no power-ups. | `powerups: "frequent"` |
| MICRO BALL | The ball is 30% smaller. Never on KERNEL PANIC, where the court goes dark. | `ballSize: 0.7` |
| HEAVY BALL | The ball is half as big again and picks up speed faster. | `ballSize: 1.5, speedGain: 1.3` |
| MARATHON | First to 11 points, not 7. | `winScore: 11` |

If the day's twist is barred from the day's arena, the next twist in the deal is used.

## Score

| | Points |
|---|---|
| Winning | 1000 |
| Each point you score | 100 |
| Each point you concede | −50 |
| Each hit in your longest rally of the match (up to 50 hits) | 20 |
| Each time you survive the Eye | 300 |

A score never goes below zero. A win always scores more than a loss.

## Streak and coins

The first win of each day pays coins on top of the usual 10 for the win: 15, plus 2 for each day the streak has already been running, up to 25.

| Day of the streak | 1 | 2 | 3 | 4 | 5 | 6 and on |
|---|---|---|---|---|---|---|
| Daily coins | 15 | 17 | 19 | 21 | 23 | 25 |

A streak carries on if the last win was today or yesterday. Losing doesn't end it; a whole day without a win does.

## Where it lives

- `glitchpong-daily.js` holds all the rules above and nothing else: no drawing, no storage. `tests/daily.test.mjs` covers it.
- `glitchpong-site.js` has the menu button, the panel, the match and the result. Search for `Daily Glitch`.
- The record is stored under `glitchPong_daily_v1` and is part of the save code, so it moves with the player. The website keeps it in a save even though it doesn't use it.

## Changing it

- **A new twist:** add a line to `TWISTS` in `glitchpong-daily.js`. It can change any rule in `STANDARD_RULES` (`glitchpong-site.js`). The tests refuse a twist that shortens the match, slows the ball or keeps the Eye away, because a daily match pays XP and coins like any other.
- **A new arena:** add its id to `ARENAS` in `glitchpong-daily.js`. The tests fail if that list and the game's arena list differ.
- **Score and reward amounts:** `SCORE` and `REWARD` at the top of `glitchpong-daily.js`.

Adding or reordering twists or arenas changes which challenge falls on which day from then on. Players on an older version of the app would see a different challenge from players on the new one until they update.
