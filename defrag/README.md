# DEFRAG

Cabinet 05 of the Glitchcade, next to Signal Lost. A glitched take on the falling-block puzzle, set in the **Glitch Pong** universe.

The well is a drive and the rows are its sectors. Fill a row and it clears; clear enough and the sector is defragmented. One part of the disk will not read: **BAD SECTOR**, which corrupts your blocks, talks to you, and knows it is a game.

## Run it

No build step. From the repo root:

```bash
python -m http.server 5180
```

then open `http://localhost:5180/defrag/`. It needs a server (the game is ES modules), and it needs to sit in the repo next to the other games, because it uses their music, their Eye, and their ball skins.

## Controls

| Input | Action |
|---|---|
| ← → / A D | Move (hold to repeat) |
| ↑ / X / W | Turn clockwise |
| Z / Q | Turn anticlockwise |
| ↓ / S | Soft drop |
| Space | Hard drop |
| C | Hold |
| Shift | Glitch step: one or two columns sideways, through a block, then 8 seconds to recharge |
| P / Esc | Pause |
| Enter | Play, play again, or keep going after the tenth sector |
| Touch | Buttons under the thumbs, or Settings → Touch → Gestures only: drag to move, tap to turn, flick down to drop, flick up to hold |

## What is in it

- **The classic underneath:** a well ten wide, pieces of four dealt in shuffled sets of seven, a ghost, hold, and four rows at once as the big one.
- **From Glitch Pong:** Heat, which multiplies your score up to ×3; **controlled glitches** that start at 25% Heat and are always shown before they happen; THE EYE arriving when Heat is full and firing down columns; power cells; and ten sectors that are Glitch Pong's arenas, each with that arena's one rule and its music.
- **An ending.** Clear the tenth sector, THE EYE'S LAIR, and the drive is restored. After that the ten come round again, faster, for as long as you last.
- **It can be beaten, and the tests check it.** No glitch lands without a warning, while a piece is settling, or in the rows pieces appear in; junk rows always have a gap; THE EYE's shots can always be blocked.
- **The look of the other cabinets:** glass blocks edged in neon, a painted backdrop for each sector, and light that blooms.
- **The sentient ball** as the drive's read head, rolling along the top of your stack. It talks.
- **BAD SECTOR**, which talks more. It reads your save, the clock, and what you did in the other cabinets.
- **Glitchcade coins**: 2 a sector, 10 for the tenth, 10 for surviving THE EYE, into the same wallet as the other games.

How it is put together, what the glitches can and cannot do, and what was measured: [docs/defrag.md](../docs/defrag.md).
