# DEFRAG

How DEFRAG (cabinet 05, `defrag/`) is put together: the classic underneath it, what it takes from Glitch Pong, the controlled glitches, THE EYE, the ten sectors and their rules, the two characters who talk, why it can always be beaten, and where to change each. What was measured is at the end.

It began as the 30-second ROM fragment on cabinet 05. It is now a whole game on the same cabinet, next to Signal Lost, and the fragment is gone (see [glitchcade-floor.md](glitchcade-floor.md) for what that means for old saves).

## The classic underneath

Every cabinet in the Glitchcade is a take on one arcade classic, in the Glitch Pong look. DEFRAG is the **falling-block puzzle**:

- A well ten blocks wide. Pieces of four blocks fall one at a time; you move them, turn them, and drop them. A full row clears.
- Four rows at once is the big one. Here it is called a **full defrag**.
- Pieces are dealt in shuffled sets of seven, so none is ever far away. Five are shown coming.
- You can **hold** one piece for later, once per piece.
- A **ghost** shows where the falling piece will land. A landed piece waits half a second before it locks, and moving or turning it buys more time, up to 15 times.

It takes the genre's mechanics and nothing else: its own rules, its own look and sound, its own characters.

## The idea

A drive is a disk of sectors. When it gets fragmented, the pieces of what you wanted are scattered; defragmenting puts them back in order. Here the well is the drive and the rows are its sectors. One part of the disk will not read: **BAD SECTOR**. It is the voice of the game, it corrupts blocks, and it knows it is a game.

Two characters talk:

- **BAD SECTOR** speaks in capitals on the terminal line under the well. It says "I". It talks to the player.
- **The ball**, the same sentient ball as the other cabinets', is the drive's **read head**. It rolls along the top of your stack toward where the piece will land, keeps out of THE EYE's gaze, and talks in lower case.

**THE EYE** is the same Eye as in the other games. It arrives when Heat is full, as it does in Glitch Pong, and the tenth sector is its lair.

## Files

| File | What's in it |
|---|---|
| `defrag/js/rules.js` | The whole game as numbers: pieces, the well, Heat, the glitches, THE EYE, the ten sectors, scoring, the save, and the bot. Runs under Node; nothing in it touches the page. |
| `defrag/js/voice.js` | What BAD SECTOR and the ball say, and when. Plain data. |
| `defrag/js/game.js` | Drawing, sound cues, controls, menus, the two voices on screen, the attract mode. |
| `defrag/js/audio.js` | The music list (`MUSIC`) and the synthesized sound effects. |
| `defrag/js/wallet.js` | The shared coin wallet, the cabinet messages to the arcade, ball skins, and what the other cabinets' saves say. |
| `defrag/js/neon.js` | Glass, neon tubes, light and bloom. The same file as Nexus's and Signal Lost's; a test keeps the copies identical. |
| `defrag/index.html` | The page: HUD, screens, touch buttons. |
| `tests/defrag-rules.test.mjs` | The rules, the fairness checks, the voices, and what the arcade expects. |
| `scripts/defrag-sim.mjs` | Plays runs with the bot and prints how they went. |

## Controls

| Input | Action |
|---|---|
| ← → / A D | Move. Held, it moves once, waits 0.17 s, then repeats every 0.05 s. |
| ↑ / X / W | Turn clockwise |
| Z / Q | Turn anticlockwise |
| ↓ / S | Soft drop (held) |
| Space | Hard drop |
| C | Hold |
| Shift | Glitch step, the way you last moved (or the way you are holding) |
| P / Esc | Pause |
| Enter | Play, play again, or keep going after the tenth sector |

On a touch screen there are two clusters of buttons: ◀ ▶ and SOFT under the left thumb, HOLD, TURN, STEP and DROP under the right. Upright, they sit under the well; on its side, out beside it. **Settings → Touch** switches to gestures only: drag along the well to move a column at a time, tap to turn, flick down to drop, flick up to hold, and drag slowly down to soft-drop.

## What it takes from Glitch Pong

- **Heat**, 0–100%. A clear adds 3 / 7 / 12 / 20 for one to four rows, more for a full defrag straight after another, a close call, or clearing corruption. Every piece placed without clearing a row takes 1.2 off, so Heat follows how well you play, not how fast. Corrupted blocks on the board keep it warm. Heat multiplies your score ×1.5 at 25%, ×2 at 50%, ×3 at 75%, the same steps as the other cabinets.
- **The controlled glitches.** They start at 25% Heat, come every 14 seconds, every 9 above 50%, and every 6 at Critical (80%+). Every one follows the rules below.
- **THE EYE**, at 100% Heat.
- **The glitch step**: Glitch Pong's dash, sideways. One or two columns, through whatever is in between, then 8 seconds to recharge. It is only spent if it gets the piece somewhere.
- **Power cells**: from sector 2, about one piece in ten has one glowing block. Clear the row it is in to get it:

| Cell | Mark | What it does |
|---|---|---|
| PHASE SHIELD | S | Kept until the stack reaches the top; that top-out costs no backup. |
| POWER STRIKE | P | Your next clear takes the row under it as well. |
| SPLIT | ÷ | The next two pieces are dominoes: two blocks, for filling a gap. |

- **Backups**, instead of lives. You start with three. When the stack reaches the top, a backup restores the drive: the top half of the well is wiped, Heat drops by 30, and you carry on. Every third sector gives one back, up to five.
- **Coins** into the shared wallet: 2 a sector, 10 for the tenth, and 10 the first time THE EYE is survived in a sector.

## The controlled glitches

Every glitch follows the same four rules, as Glitch Pong's do:

1. **It is shown before it happens**, where it will happen, for at least as long as the warning below.
2. **It is checked again** when the warning runs out. If it no longer makes sense (the block it marked has been cleared, the piece has moved), it fizzles.
3. **It never lands while a piece is settling** on the stack: it waits until the next piece is falling.
4. **It never touches the top of the well**, where pieces appear. Shifts and trains leave the top four rows alone and never move a row within two of the falling piece.

| Glitch | Warning | What happens |
|---|---|---|
| CORRUPT | 1.2 s, the block outlined in pink | One block becomes corrupt: it still fills its row, but it spreads to a neighbour every 8 seconds, after its own warning, up to 10 on the board. Clearing a row with corruption in it is a **quarantine**, worth points and Heat. |
| SHIFT | 1.5 s, the row outlined with arrows | One row slides one column, wrapping round. |
| TELEPORT | 0.8 s, a dashed outline | The falling piece jumps one or two columns, only if it is well above the stack and the new place is free. |
| PACKET LOSS | 1 s, the NEXT box flickers | The NEXT box is static for 4 seconds. |
| QUANTUM | none: the next piece is marked QUANTUM in the NEXT box | That piece flips between two shapes on a steady beat, and only when the other shape fits. |

While THE EYE is here, nothing else glitches.

## THE EYE

At 100% Heat THE EYE appears over the well and fires six shots. Before each it looks down one column for a second (the column turns pink). A falling piece anywhere in that column takes the shot. Otherwise a **bad sector** lands on top of that column's stack: a grey block marked with an X. It never lands in the top row of the well.

A row with a bad sector in it doesn't clear when it fills. It empties, and the bad sector **cracks**. Fill that row again and it goes.

When the six are done THE EYE leaves, Heat drops to 40%, and it pays 1,000 points, plus 1,000 more for a **staring contest**: all six blocked. The first visit in a sector pays 10 coins.

## Difficulty, achievements and the first run

These come from the arcade's shared [cabinet kit](cabinet-kit.md).

| | Easy | Medium | Hard |
|---|---|---|---|
| Fall speed | 1.4× slower | as made | 1.4× faster |
| Lock delay | 0.7 s | 0.5 s | 0.4 s |
| Backups to start | 5 | 3 | 2 |
| Time between glitches | ×1.45 | as made | ×0.7 |
| THE EYE's shots | 4 | 6 | 8 |
| Heat drained by a piece that clears nothing | ×1.5 | as made | ×0.7 |
| Score | ×0.75 | ×1 | ×1.5 |

Coins are the same on all three. Play asks which one; the last choice is remembered. The bot restores the drive on Hard, and a test checks it.

**Achievements**: 18, two of them secret, paying 2 to 15 coins each (`ACHIEVEMENTS` in `rules.js`). They count across runs, so most can be worked toward slowly, and they unlock mid-run.

**The first run** on Easy or Medium is a lesson: one step at a time, each up until you have done it. Move, turn, drop, clear a row, hold, the glitch step, Heat, and the first glitch warning. It ends when sector 1 clears.

**What it keeps** shows the best score on each difficulty and every count the achievements read.

### Levels and upgrades

Every run earns XP and credits: XP for sectors, rows, full defrags and THE EYE; credits for sectors, rows and THE EYE. Both are scaled by the difficulty. One full run is worth about four levels at the start. Levels have ten names, from LOOSE FRAGMENT to CONTIGUOUS.

| STORAGE | CONTROL | SCORE |
|---|---|---|
| **Spare Backup** (×2): +1 backup to start | **Sticky Heads** (×3): +0.1 s lock delay | **Power Cells** (×3): power cells 30% more often |
| **Boot Shield**: every sector starts with a Phase Shield | **Quick Step** (×3): glitch step charges 1.5 s faster | **Contiguous Writes** (×3): combos score 25% more |
| **Deep Restore**: a top-out wipes two thirds of the well | **Early Warning** (×2): glitch warnings 25% longer | **Preheat**: every sector starts at 20% Heat or more |
| **Cold Backup**: the first top-out in a sector costs nothing | **Underclock** (×2): pieces fall 8% slower | **Data Miner** (×2): +15% XP and credits |

The second row needs level 3, the third level 6, the fourth level 10. The bot still restores the drive with all of them bought.

## The ten sectors

Each sector is one of Glitch Pong's arenas, with that arena's one rule, colour and music. A sector clears when enough rows have gone: 9 in the first, one more each sector, 18 in the tenth. The well starts empty in each. Pieces fall faster every sector.

| # | Sector | Its rule |
|---|---|---|
| 01 | GLITCH ARENA | None. Learn the well. |
| 02 | STACK OVERFLOW | The well is two rows shorter. |
| 03 | KERNEL PANIC | Lights out. Only the area round the falling piece and where it will land can be seen. A row one block from full glows through the dark, with its gap lit. |
| 04 | COOLANT LEAK | Ice. A landed piece slides one more column the way it last moved, unless the last thing you did was turn it. |
| 05 | QUANTUM SHIFT | One quantum piece in every set of seven. |
| 06 | MEMORY LEAK | Every 30 seconds a junk row rises from the floor, after a 2-second warning showing its gap. It always has one gap, and it never rises when the stack is within four rows of the top. |
| 07 | ECHO | Every fifth piece repeats the one before it. |
| 08 | DEFRAG | Every 20 seconds, after a countdown, loose blocks drop into the gaps under them. A row that fills that way clears and pays extra. |
| 09 | LAST TRAIN | Every 15 seconds signals flash beside one row, and 1.6 seconds later a train shoves it one column along. |
| 10 | THE EYE'S LAIR | THE EYE comes every 30 seconds whatever the Heat, three shots at a time. The sector pays 10 coins. |

Clearing the tenth **restores the drive**: the game has been beaten. You can stop there, or keep going; the ten come round again, faster, for as long as you last.

## Why it can always be beaten

- Nothing happens without a warning in the place it will happen, and the warnings are long enough to react to.
- No glitch, junk row or train can put a block where the falling piece is, or into the rows pieces appear in. A shift or a train only moves a row well below the piece.
- A junk row always has a gap and never rises when the stack is high. The DEFRAG sector's cascade only ever moves blocks down.
- THE EYE's shots can always be blocked by putting the piece under its gaze, and a bad sector can always be cleared by filling its row twice.
- Reaching the top costs a backup, not the run, until the last one.
- The bot that plays the attract mode restores the drive in every paced run the tests and the sim have tried.

`tests/defrag-rules.test.mjs` checks each of these.

## The two voices

### BAD SECTOR

It speaks on the terminal line under the well, one line at a time, typed out. It picks from `BAD_LINES` in `voice.js` by event, and never repeats a line until every line for that event has been said. It knows:

- your record: runs, top-outs, full defrags, best score, how many times you have restored the drive;
- the clock (it has things to say after midnight);
- whether it is in the arcade or just a tab;
- what you did in the other cabinets: THE EYE survived in Glitch Pong, balls lost to Null in Black-Hole Nexus, times the static caught you in Signal Lost.

It has a line for each sector, each glitch, THE EYE, a top-out, a close call, a quarantine, a full defrag, pausing, leaving the tab (it renames it DRIVE IDLE — COME BACK and counts how long you were gone), and the EXIT TO ARCADE button, which flickers to DRIVE BUSY and similar when the pointer is on it. **Settings → Bad sector** silences it.

### The ball

The read head. It rolls along the top of your stack toward the piece's column and moves away from a column THE EYE is looking down. It wears the ball skin and trail you have equipped in Glitch Pong. Its lines (`BALL_LINES`) are short and lower case, in a bubble beside it. **Settings → Read head** turns it off.

### Adding a line

Add a string, or `{ t, if }` with a condition on the context, to the event's list in `voice.js`. `{name}` in a line is filled from the context (`context()` in `game.js`). The tests check that every line is in the right case, fits the line, and has no unfilled `{name}`.

## In the arcade

- Cabinet 05, on the left wall next to Signal Lost, with its own marquee, side art and attract screen (pieces falling into a small well, and BAD SECTOR talking to whoever is standing there). It is on the ceiling TVs and in the title menu's camera tour.
- It runs in the same full-screen frame as the other finished games, from the cabinet or the title menu's DEFRAG button. EXIT TO ARCADE brings you back.
- It reports each finished run to the arcade (`glitchcade:defrag`) for the high-score channel, and its coins count toward the daily challenge (`dfCoins`). PRIZETRON knows about it.
- Its record is `glitchcade_defrag_v1`. The save export carries it and Reset Progress clears it.

## What was measured

`node scripts/defrag-sim.mjs` plays runs with the bot. Below skill 1 the bot presses one key per decision, so how often it decides sets its speed. Two players, eight runs each:

| | Quick: skill 0.9, ~7 keys a second | Slow: skill 0.4, ~4 keys a second |
|---|---|---|
| Restored the drive | 8 of 8 | 8 of 8 |
| Time | 10 minutes | 22 minutes |
| Score (median) | 228,000 | 245,000 |
| Coins (median) | 38 | 58 |
| Glitches in a run (median) | 28 | 69 |
| Average Heat | 46% | 47% |
| Staring contests (all runs) | 3 | 7 |
| Top-outs | none | none |

A sector takes 40 seconds to a minute and a half for the quick player, and two to three minutes for the slow one. The slow player sees more glitches and more of THE EYE because it spends longer in each sector at the same Heat.

The bot never tops out. It never panics, it sees the whole well, and it is not reading BAD SECTOR. So these numbers say the rules allow a clean run at a human pace. They do not say how hard a first run is for a person.

## Where to change things

| To change | Look at |
|---|---|
| Speed, lock delay, rows per sector, scoring, Heat, glitch timings, THE EYE | `TUNE` in `rules.js` |
| What a sector pays | `COINS` in `rules.js` |
| The sectors and their rules | `SECTORS`, then `beginSector`, `deal`, `lock` and the end of `step` in `rules.js` |
| A new glitch | `planGlitch` and `doGlitch` in `rules.js`, its warning in `drawWarnings` in `game.js`, a line in `voice.js` |
| How the bot plays | `evaluate` and `botInput` in `rules.js` |
| The colours of a sector | `TINT` and `ACCENT` in `game.js` |
| Music | `MUSIC` in `audio.js` |
| What is said | `voice.js` |
| What a difficulty changes | `DIFFICULTY` in `rules.js` |
| Achievements | `ACHIEVEMENTS` and `achievementStats` in `rules.js` |
| Upgrades, rewards, level names | `UPGRADES`, `UPGRADE_TREE`, `runReward`, `LEVEL_TITLES` in `rules.js` |
| The lesson | `TUTOR_STEPS` in `game.js` |
