# The Eye

The Eye is the boss of Glitch Pong. It arrives when a rally reaches full Heat, throws six shots (three at each player), and the first player to miss one gives the other 2 points. This page is about how it **looks, moves, sounds and speaks**. The rules of its fight are in [the strategy guide](strategy-guide.md#3-heat-and-the-eye-boss).

## What it does

| Moment | What you see |
|---|---|
| The ball freezes at full Heat | The ball glitches to the centre and splits into a **rip** across the court. In Black-Hole Nexus the rip opens over the hole |
| The alarm (`SYSTEM CORRUPTED`) | Red closes in from the edges. The rip gets longer, a pupil sweeps behind it, and the six shots it will throw come out of it one after another |
| The breach (`CORRUPTION BREACH`) | Its lids force the rip apart from the inside |
| It opens | The lids burst open past where they rest, a shockwave crosses the court, the court jolts, and a card names it: **THE EYE // CORE ENTITY** (on a court under 350 points high, a phone with Display Zoom on, the card is his name alone so it stops short of his ring of shots). In the app the phone gives a slam and a long buzz |
| Deciding | It hovers and breathes with the music. The pupil darts about, never far |
| **The tell** | The pupil snaps to the side it has chosen and to the height of that paddle. The iris burns orange and narrows to a slit, and the shot it is about to throw swells, joined to the iris by a thread |
| The throw | It recoils away from the shot, its lids snap wide, and it watches the shot fly |
| A block | It flinches: the lids clench, it is knocked back, and it tears sideways for a moment. The blocker's pip fills |
| With every block | It gets angrier: the white of the eye reddens, cracks spread further from its corners, the lids sit wider and the shots it holds trail more light. From 4 blocks it shakes |
| Survived (6 blocks) | The lids close and the rip seals over it |
| A shot gets through | It stays open, looks at the side that missed, and shrinks away |

The line of text at the bottom of the court (`BOSS RETURNS // BLUE 0/3 // RED 0/3`) is now **six pips**, three a side in each player's colour. One fills each time that side blocks.

## What you hear

| Moment | Sound |
|---|---|
| The alarm | A low **drone** gathers under the alarm and stays for as long as the Eye is out |
| The breach | The court tearing: rising noise and a low growl |
| It opens | A **sting**: a heavy drop, a dissonant chord that closes like a lid, and a rumble. A third of a second later it speaks. In every arena but its own Lair and Beat Grid, the Lair's music comes in underneath, muffled |
| **The tell** | A **whine** climbs on the side it has chosen, from the frame its pupil snaps there until it throws. Each block starts the whine a semitone higher |
| The throw | A falling zap and a thud, on that side |
| A block | A short falling snarl, a semitone higher each time. After the 2nd and 4th block it answers out loud |
| With every block | The drone gets louder, brighter and a little sharper, it starts to throb, and more of the Lair's music comes through |
| Survived (6 blocks) | A falling sweep as the rip takes it, its last line, and everything of its fades in half a second |
| A shot gets through | A heavy boom from the side that missed, and the last word is the Eye's |

The match's own music steps back to half while the Eye is out, and a little further under each line. An iPhone does not let a page turn its music down, so there the music stays as it was.

## What it says

Every line is spoken and is also typed across the court below the Eye, so it is there with the sound off. Which line comes next is fixed by two counts and never by chance: how many times this player has survived the Eye (the save's own count, the one behind the achievements at 1, 5 and 10), and how many fights in a row have just been lost.

| When | Survived fewer than 5 times | 5 to 9 | 10 or more |
|---|---|---|---|
| Its lids open | I SEE YOU. / YOU CALLED ME. / THIS CABINET IS MINE. | YOU AGAIN. / I REMEMBER YOU. | I KNOW YOUR HANDS. / STILL NOT AFRAID? / YOU AGAIN. |
| Driven off | IMPOSSIBLE. the first time, then I WILL RETURN. | YOU ARE LEARNING. the 5th time, then I WILL RETURN. | I HAVE OTHER CABINETS. the 10th time, then it alternates with YOU ARE LEARNING. |

| When | Line |
|---|---|
| The 2nd block of a fight | NO. |
| The 4th block | ENOUGH. |
| A shot gets past a person | TOO SLOW., and YOU BLINKED. if the fight before was lost too |
| A shot gets past the computer | MINE. |

The first fight after reaching 5 and 10 always opens with the new line. Its last line overlaps the start of the countdown's "3" by up to a second; the lines it leaves with are spoken faster for that reason.

## What it never changes

The look is worked out *from* the fight, once a frame, and nothing in the fight reads it back.

- **The tell is the fight's own.** The pupil only goes to a side when the fight says it has chosen, which is the same frame its old art used to turn: the last 16 frames of each aim. While it is deciding, the pupil stays within a fifth of the way to either side. It never blinks through a tell.
- **Shots start where they always did.** The ring of shots is the same size and turns at the same speed. The shot about to be thrown swells where it is; it does not move.
- **No dice and no clock.** `glitchpong-eye.js` never calls `Math.random`, so it cannot shift any later roll in the match (the Eye's own aim included). Its old drawing did roll dice, for its jitter.
- **The timings are the same**: the alarm, the breach, the opening, every aim, and the pause after a block.
- **The sound follows the same rule.** `updateEyeSound` reads the fight once a frame, after the fight has moved, and nothing in the fight hears it. The whine starts on the frame the fight has the Eye look at a side and never sooner, so the tell a player hears is the tell a player sees. `glitchpong-eye-sound.js` has no dice and no clock either: even its noise is the same second of noise every time.

It is drawn at the true proportions of its art and about a fifth wider than before. It used to be squashed to a little over half its height.

## Settings it follows

| Setting | Effect |
|---|---|
| Reduced motion (the device's setting) | No shake, no tearing, no flash when it opens, and the name card does not zoom. The knock from a block is gentler |
| Effects (in the rules) | Scales the shake, the beat pulse and the shockwave |
| Low graphics quality / battery saver | Less detail: no veins in the eye, no branches on the cracks, no trails behind the shots |
| Music off, or between beats | It still breathes; it just stops pulsing on the beat |
| SFX off | The Eye is silent: no drone, no effects, no voice. Its words are still typed on the court |
| Music off | The Lair's music does not come in under it. Everything else plays |
| Battery saver, or a low battery | No drone and no Lair music. Its effects and its voice still play |
| The tab is hidden, or the match is quit | Everything of its stops at once, a line in mid-word included |
| Paused | The drone fades and waits; its words stay where they were |
| Reduced motion | Its words appear whole and still instead of typing on |

## Where things are

| What | File |
|---|---|
| The look: pupil, lids, charge, flinch, rage, the way in and out, and all the drawing | `glitchpong-eye.js` |
| The fight, and the one hook that hands it to the look (`updateEyeLook`, then `drawBossFight`) | `glitchpong-site.js` |
| The buzz when it opens (`eyeArrive`) | `glitchpong-native.js` |
| Its art: the open eye and the shut eye | `assets/boss_eye_neutral.png`, `assets/straight_eye_blink.png` |
| The sound: the cues, the lines and which comes next, the drone and every effect, and the words on the court | `glitchpong-eye-sound.js` |
| The hooks that hand the fight to the sound (`updateEyeSound`, `drawEyeWords`) and the part of `pongAudio` that decides whether it may be heard (`eyeSound`) | `glitchpong-site.js` |
| Its voice (16 recordings) and the excerpt of the Lair's music, 500 KB in all | `sounds/sfx/eye/` |
| The script that makes those files | `scripts/make-eye-voice.mjs` |
| Tests | `tests/eye.test.mjs`, `tests/eye-sound.test.mjs` |

The eyeball is painted by the code and its lids are its own art with the eyeball cut out, which is what lets the pupil move. Glitch Pong no longer loads the pictures of it looking left and right. Other Glitchcade games still use those two, so the files stay.

On a page without `glitchpong-eye.js` the fight still runs, with the art drawn plainly and the old line of text. Without `glitchpong-eye-sound.js` it runs with the sounds it had before and no words.

### The voice

The lines were recorded with ElevenLabs text-to-speech (the library voice "Branok - Evil and Villainous", model `eleven_v4`) and then made into the Eye's voice by `scripts/make-eye-voice.mjs`: pitched down 6%, doubled an octave lower, a metallic buzz, a short double echo and some digital grit, with a stutter on the first sound of the lines it arrives with. Every line comes out at the loudness of the countdown voice. The drone and every effect are made in the browser from oscillators and noise; there are no files for them.

To add or replace a line: record it clean, name the file for the line (`i-see-you.wav`), run `node scripts/make-eye-voice.mjs <folder>`, and add the line to `LINES` and `SCRIPT` in `glitchpong-eye-sound.js`. The tests check that every line has its recording and every recording its line. The app bundles the files because the module names each one.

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

The sound's numbers are in `TUNING` at the top of `glitchpong-eye-sound.js`.

| Name | What it is | Now |
|---|---|---|
| `voice`, `bus` | How loud its voice is, and everything else it makes | 0.9, 0.85 |
| `drone` | How loud the drone is when calm, and at full rage | 0.026, 0.06 |
| `droneHz` | The drone's lowest note | 55 Hz |
| `bleed` | How loud the Lair's music gets under it, at full rage | 0.34 |
| `whineHz` | Where the whine of the tell starts. It ends three times higher | 520 Hz |
| `pan` | How far to a side the whine and the shot sit | 0.7 |
| `duck` | How far the match's music steps back while it is out | 0.5 |
| `sayAfter` | Seconds between its lids opening and its first word | 0.3 |
| `captionFrames` | How long its words stay on the court | 120 |
| `tiers` | Fights survived before its lines change | 5, 10 |

The size of the ring of shots is **not** here. It belongs to the fight (`createOrbitBall` in `glitchpong-site.js`), because it decides where each shot starts. That is also why the Eye is the same size in pixels on every screen: on a large desktop court it is smaller against the court than on a phone. Making it bigger there means growing the ring with it, which is a change to the fight.

## What has been checked

- `node --test tests/eye.test.mjs`: the tell, the charge, the flinch, rage, blinking, the arrival and the exit, reduced motion, that every part draws at every moment, and that nothing in the fight can read the look.
- **The fight is the same fight.** The game file from before this change and the one after were played with the same dice, the same clock and the same hands, with the dice held still while the Eye was drawn. Five fights matched on every frame (two won with all six shots blocked, in Classic Grid and Black-Hole Nexus, and three lost after no blocks, one and two, in Classic Grid and Matrix Mainframe): phase, timer, target, each shot's position and speed, each ring position, both paddles and the score.
- Played in a browser at phone size (667 x 375) and desktop size (1280 x 720), with reduced motion at low quality, in Classic Grid and Black-Hole Nexus, won and lost.
- Seen on an iPhone 16e (the look and the arrival).

For the sound and the voice:

- `node --test tests/eye-sound.test.mjs`: the order of every cue in a fight won and a fight lost, that the whine starts on the frame of the tell and not before, which line is said at every count, that every line has its recording and is asked for before it is needed, that every sound made is scheduled to end and passes through the limiter, the drone and the Lair's music, the words on the court at four screen sizes, and that nothing in the fight can hear any of it.
- **The fight is still the same fight.** The game file from before the sound and the one after were played the same way as above. Five fights matched on every frame, the count of dice rolled included.
- Played in a browser at phone size: a fight won and a fight lost, in the Lair, with SFX off (nothing was made and no file was fetched), with music off (no Lair music), with battery saver on (no drone), with reduced motion, paused in the middle, and with the tab hidden and shown again. No errors in any of them.
- The sound of a whole fight was rendered through the module off line and measured: it peaks at -1.8 dB and does not clip, the voice sits 9 to 16 dB above the drone, and the whole of it averages -19 dB.
- A speech recogniser was given all 16 finished lines and heard each one as written.
- **Not yet checked: nobody has listened to it.** Levels and words were measured, not heard. It has not been played on a phone.
