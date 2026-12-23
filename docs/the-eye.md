# The Eye

The Eye is the boss of Glitch Pong. It arrives when a rally reaches full Heat, throws six shots (three at each player), and the first player to miss one gives the other 2 points. This page is about how it **looks and moves**. The rules of its fight are in [the strategy guide](strategy-guide.md#3-heat-and-the-eye-boss).

## What it does

| Moment | What you see |
|---|---|
| The ball freezes at full Heat | The ball glitches to the centre and splits into a **rip** across the court. In Black-Hole Nexus the rip opens over the hole |
| The alarm (`SYSTEM CORRUPTED`) | Red closes in from the edges. The rip gets longer, a pupil sweeps behind it, and the six shots it will throw come out of it one after another |
| The breach (`CORRUPTION BREACH`) | Its lids force the rip apart from the inside |
| It opens | The lids burst open past where they rest, a shockwave crosses the court, the court jolts, and a card names it: **THE EYE // CORE ENTITY**. In the app the phone gives a slam and a long buzz |
| Deciding | It hovers and breathes with the music. The pupil darts about, never far |
| **The tell** | The pupil snaps to the side it has chosen and to the height of that paddle. The iris burns orange and narrows to a slit, and the shot it is about to throw swells, joined to the iris by a thread |
| The throw | It recoils away from the shot, its lids snap wide, and it watches the shot fly |
| A block | It flinches: the lids clench, it is knocked back, and it tears sideways for a moment. The blocker's pip fills |
| With every block | It gets angrier: the white of the eye reddens, cracks spread further from its corners, the lids sit wider and the shots it holds trail more light. From 4 blocks it shakes |
| Survived (6 blocks) | The lids close and the rip seals over it |
| A shot gets through | It stays open, looks at the side that missed, and shrinks away |

The line of text at the bottom of the court (`BOSS RETURNS // BLUE 0/3 // RED 0/3`) is now **six pips**, three a side in each player's colour. One fills each time that side blocks.

## What it never changes

The look is worked out *from* the fight, once a frame, and nothing in the fight reads it back.

- **The tell is the fight's own.** The pupil only goes to a side when the fight says it has chosen, which is the same frame its old art used to turn: the last 16 frames of each aim. While it is deciding, the pupil stays within a fifth of the way to either side. It never blinks through a tell.
- **Shots start where they always did.** The ring of shots is the same size and turns at the same speed. The shot about to be thrown swells where it is; it does not move.
- **No dice and no clock.** `glitchpong-eye.js` never calls `Math.random`, so it cannot shift any later roll in the match (the Eye's own aim included). Its old drawing did roll dice, for its jitter.
- **The timings are the same**: the alarm, the breach, the opening, every aim, and the pause after a block.

It is drawn at the true proportions of its art and about a fifth wider than before. It used to be squashed to a little over half its height.

## Settings it follows

| Setting | Effect |
|---|---|
| Reduced motion (the device's setting) | No shake, no tearing, no flash when it opens, and the name card does not zoom. The knock from a block is gentler |
| Effects (in the rules) | Scales the shake, the beat pulse and the shockwave |
| Low graphics quality / battery saver | Less detail: no veins in the eye, no branches on the cracks, no trails behind the shots |
| Music off, or between beats | It still breathes; it just stops pulsing on the beat |

## Where things are

| What | File |
|---|---|
| The look: pupil, lids, charge, flinch, rage, the way in and out, and all the drawing | `glitchpong-eye.js` |
| The fight, and the one hook that hands it to the look (`updateEyeLook`, then `drawBossFight`) | `glitchpong-site.js` |
| The buzz when it opens (`eyeArrive`) | `glitchpong-native.js` |
| Its art: the open eye and the shut eye | `assets/boss_eye_neutral.png`, `assets/straight_eye_blink.png` |
| Tests | `tests/eye.test.mjs` |

The eyeball is painted by the code and its lids are its own art with the eyeball cut out, which is what lets the pupil move. Glitch Pong no longer loads the pictures of it looking left and right. Other Glitchcade games still use those two, so the files stay.

On a page without `glitchpong-eye.js` the fight still runs, with the art drawn plainly and the old line of text.

## Tuning

Every number is in `TUNING` at the top of `glitchpong-eye.js`.

| Name | What it is | Now |
|---|---|---|
| `size` | How wide its 500 px art is drawn, in pixels | 262 |
| `lidRest`, `lidRage` | How open the lids sit, and how much wider at full rage | 0.88, +0.2 |
| `lookFar`, `lookTall` | How far the pupil travels at a full look, in the art's pixels | 58, 10 |
| `dart`, `dartEvery` | How far it looks about while deciding, and how often | 0.2 across, 0.3 up and down, every 9 frames |
| `chargeFrames` | Frames from choosing to fully charged. Must stay at or under 16, the length of the tell | 14 |
| `recoil`, `knock`, `wince` | How far a throw and a block push it, and how hard the lids clench | 9, 7, 0.55 |
| `shakeFrom`, `shake` | The block count at which it starts to shake, and how hard | 4, 1.2 |
| `cardFrames`, `shockFrames` | How long the name card and the shockwave last | 112, 40 |

The size of the ring of shots is **not** here. It belongs to the fight (`createOrbitBall` in `glitchpong-site.js`), because it decides where each shot starts. That is also why the Eye is the same size in pixels on every screen: on a large desktop court it is smaller against the court than on a phone. Making it bigger there means growing the ring with it, which is a change to the fight.

## What has been checked

- `node --test tests/eye.test.mjs`: the tell, the charge, the flinch, rage, blinking, the arrival and the exit, reduced motion, that every part draws at every moment, and that nothing in the fight can read the look.
- **The fight is the same fight.** The game file from before this change and the one after were played with the same dice, the same clock and the same hands, with the dice held still while the Eye was drawn. Five fights matched on every frame (two won with all six shots blocked, in Classic Grid and Black-Hole Nexus, and three lost after no blocks, one and two, in Classic Grid and Matrix Mainframe): phase, timer, target, each shot's position and speed, each ring position, both paddles and the score.
- Played in a browser at phone size (667 x 375) and desktop size (1280 x 720), with reduced motion at low quality, in Classic Grid and Black-Hole Nexus, won and lost.
- Not yet seen on a phone.
