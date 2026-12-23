# Maps that move with the music

Every court pulses in time with the song that is playing. The music decides
**when** something pulses, and Heat decides **how hard**.

## What you see

Three things, on all twenty arenas, in the arena's own accent colour:

| Part | What it does |
|---|---|
| Centre line | A band of light swells down it on each beat |
| Top and bottom walls | Glow inwards from the edge on each beat |
| Corners | Take a tint of colour on each beat |

The first beat of each bar hits a little harder than the other three.

| Heat | Strength |
|---|---|
| 0% | 35% of full: a faint breath |
| 50% | About two thirds |
| 100% | Full |

A quiet passage of a song pulls the strength down to as little as 55% of that,
and a loud one lets all of it through. Strength eases between values, so
nothing snaps on or off.

On a phone the top wall sits behind the score bar and the bottom wall behind
the Heat bar, so the centre line and the corners are what you mostly see there.

## Each map's own accent

From 50% Heat, each arena adds one thing of its own that hits on the beat. It
comes in gradually and is all there at 80% (Critical Heat).

| Arena | What hits on the beat |
|---|---|
| GLITCH ARENA | The data lanes flare, the cyan side and the magenta side taking turns |
| MATRIX MAINFRAME | One code column in four flares, a different four each beat |
| THE CONSTRUCT | The aperture fires a line of light down the floor, and the two monoliths light in turn |
| BLACK-HOLE NEXUS | A pulse runs outwards through the rings around the hole |
| PENALTY BOX | The mown stripes of the pitch light in turn. The floodlights lift on the first beat of the bar |
| STACK OVERFLOW | A lit band steps up the stack, one slot a beat |
| MEMORY LEAK | Every leaked block throbs together |
| DEFRAG | The clusters light one colour at a time |
| FREEFALL | The dust streaks stretch and brighten |
| COOLANT LEAK | Each leaking joint lets a drop go on the beat. It lands on the next and leaves a ring |
| ROOFTOP | Half the city's windows light each beat, and the lamp on the aerial blinks |
| BEAT DROP | Two club beams swing to a new spot each beat |
| BREAKPOINT CROSSOVER | Ten bricks in the backdrop light each beat, a different ten each time |
| TILT | The insert lights flash, odd then even. The playfield rings lift on the first beat of the bar |
| QUANTUM SHIFT | The wave field kicks, and a ring spreads from each portal |
| LAST TRAIN | The platform lamps flare together, most on the first beat of the bar |
| ECHO | The repeated centre lines light outwards, one after another |
| KERNEL PANIC | One line of the log in four flares, and the flare steps down the screen |
| ARCHIVE BUILD 0.1 | The prototype's net and seams brighten |
| THE EYE'S LAIR | The veins pulse and the pupil widens |

Three things to know:

- **An accent is always in the backdrop.** It is never on something the ball
  can touch or that tells you a rule. So ROOFTOP's lightning is left alone
  (lightning there means the wind is turning), TILT's bumpers are left alone (a
  lit bumper has just kicked), LAST TRAIN's signals are left alone (they flash
  in turn to warn of a train, which is why the lamps flare together), and
  QUANTUM SHIFT's rings start clear of the rim the ball goes in by.
- **THE EYE'S LAIR joins sooner.** The Eye arrives at 70% Heat there, not 100%,
  so the accent joins at 35% and is all there at 56%.
- **ARCHIVE BUILD 0.1 hands over.** The prototype has faded out by 75% Heat. Its
  own accent shows from 50% to 75%, and after that the Glitch Arena underneath
  carries the beat with its lanes.

In KERNEL PANIC the log is under the dark like everything else. A flared line
shows faintly through, and nothing else gets any lighter.

Everything in the next section applies to the accents as well.

## When it holds back

| Situation | Pulse |
|---|---|
| Battery saver on, or the battery is low | Off |
| **Settings → Appearance → BEAT PULSE** set to OFF | Off |
| Custom Match with screen effects at 0% | Off |
| Custom Match with screen effects under 100% | Scaled down to match (never above 100%) |
| The device asks for reduced motion | 30% of normal |
| Paused, between matches, on the level-up and summary screens, in menus | Fades out |
| On the lowest graphics level | Walls and centre line only: the corner tint is skipped |

The pulse is never faster than 160 a minute (2.7 a second), whatever the song.

The BEAT PULSE switch is stored on the device as `glitchPong_beatPulse_v1`. It
is not part of the save code.

## Rules of play

None. This is looks only. Online, each player hears a different randomly picked
track, so nothing in play may depend on the music. `tests/music.test.mjs` fails
if the drawing code touches the ball, the paddles, the score or Heat.

## Where the beat comes from

The game plays music through plain audio elements and cannot hear it. So the
beats are worked out ahead of time:

1. `scripts/make-beats.mjs` listens to every track the game names and writes
   `glitchpong-beats.js`: when each beat falls, which beats start a bar, and how
   much is going on every quarter of a second.
2. While a match plays, the game asks the audio element how far into the song
   it is, and `glitchpong-music.js` looks that up.

Two cases have no song to follow:

- **BEAT DROP** makes its own music from its own clock. The court pulses to
  that clock, so the pulse and the beat rule always agree.
- **Music off** (or a track with no beat data). A stand-in clock runs instead,
  from 104 beats a minute at no Heat to 160 at full Heat: the same range as
  BEAT DROP. The court pulses at 60% of normal strength while it does.

## Adding or replacing a track

1. Add the MP3 and list it in `glitchpong-site.js` as usual
   ([soundtrack.md](soundtrack.md)).
2. Run `node scripts/make-beats.mjs`. It needs `ffmpeg` installed. It takes
   about a minute and a half and prints each track's tempo and beat strength.
3. Run `node --test tests/*.mjs`. It fails while a track the game names has no
   entry in `glitchpong-beats.js`, or while the file still lists a track the
   game no longer plays.

Don't edit `glitchpong-beats.js` by hand. It is about 58 KB for 33 tracks.

A track with no steady beat (ambient, a drone) gets no entry and falls back to
the stand-in clock. The script says so.

## The signal, for anyone drawing a map

`updateMusicSignal()` in `glitchpong-site.js` runs once a frame and fills in
`musicSignal`:

| Field | Meaning |
|---|---|
| `beat` | 1 on the beat, easing to 0, with a short rise into the next beat |
| `bar` | The same, but only on the first beat of each bar |
| `phase` | 0 to 1: how far from the last beat to the next |
| `count` | Which beat this is. Use it for anything that alternates |
| `energy` | 0 to 1: how much is going on in the song right now |
| `bpm` | The tempo the pulse is running at |
| `live` | False while the stand-in clock is running |

`musicAmp` (0 to 1) is how hard the court is pulsing after Heat, energy and all
the settings above. A map that wants its own accent should multiply by it, so
it respects battery saver, the player's switch and reduced motion for free.
`musicLevel([always, onBeat, onBar])` does that sum, and `musicRgb()` gives the
arena's accent colour.

`mapAccent` is what an arena's own accent draws with. It is all zeros below
50% Heat and whenever the pulse is held back, so a backdrop can add it straight
into what it already draws:

| Field | Meaning |
|---|---|
| `on` | 0 to 1: how far the accent has joined in. Use it for anything that has to stay visible between beats, like a ring spreading out |
| `beat`, `bar` | The signal's `beat` and `bar`, times `on` |
| `count` | Which beat the pulse is for, 0 to 239. It moves on while the light is down, so anything that takes turns never flickers on the wrong one |
| `phase` | 0 to 1: how far from the last beat to the next |

Rules for an accent: put it in the arena's backdrop function, never on
anything in play; don't call `Math.random` for it (the game's dice are seeded,
and an extra roll would change the match); and comment it "The arena's accent
(from 50% Heat)". `tests/music.test.mjs` checks all three.

The shared layer is two functions: `drawMusicCourt()` (centre line and corners,
drawn under the ball) and `drawMusicWalls()` (drawn on the screen itself,
because the camera zooms in as Heat rises and would push the walls out of view).

## Tuning

| What | Where |
|---|---|
| How strong each part is, and how Heat and energy scale it | `MUSIC_LOOK` in `glitchpong-site.js` |
| The Heat at which the accents join, and at which they are all there | `accentFrom` and `accentFull` in `MUSIC_LOOK` |
| How strong one arena's accent is | The numbers next to `mapAccent` in that arena's backdrop function |
| The shape of the pulse, the stand-in clock's range, how closely the song's position is followed | `TUNING` in `glitchpong-music.js` |
| The tempo range, how firmly beats hold to the tempo, what counts as "no beat" | The constants at the top of `scripts/beat-analysis.mjs` (run `make-beats` again after changing them) |

## How the beats are found

- The track is cut into slices 12 ms apart and split into 36 frequency bands.
  "New sound" in a slice is how much louder each band got.
- The track's shortest regular pulse is found from how the new sound repeats.
  The beat is that pulse grouped in twos or in threes. Both are tried, and the
  one whose beats land on more new sound is kept.
- The tempo is doubled or halved until it is between 80 and 160 a minute. A
  song at 174 pulses at 87.
- Beats are then placed one by one to land on the most new sound while staying
  close to that tempo, so the grid follows a song that drifts.
- A bar is taken to start on the beat that most often brings in sound the
  beat before it didn't have (a chord, a bass note, a crash). The count of
  four may restart where the music clearly does.

## How it was checked

- **Drum tracks made in code, with known beat times** (nine tempos from 70 to
  174): the right tempo every time, beats within 1.3 ms on average and 8 ms at
  worst. The bar start was right for all four possible positions, and a bar of
  three in the middle of a track was followed.
- **Noise, a drone and silence** give no beats.
- **Two independent beat trackers** (librosa and essentia) were run on the 32
  in-match tracks. On 28 of them at least one agrees with this one on 75% or
  more of the beats. The two agree with each other on 19.
- **In a browser**, phone-sized: on one arena the pulse was checked beat by
  beat and changed within one frame of each of the track's beats. All twenty
  arenas pulsed at their track's tempo with no page errors. Battery saver, the
  BEAT PULSE switch, screen effects at 0%, 50% and 200%, reduced motion, pause
  and going back to the menu each did what the table above says. Three arenas
  were also looked at desktop-sized. With a real audio element in Chromium, the
  song's position advanced at real time and the pulse followed it.

- **The accents, in a browser**, phone-sized and desktop-sized, all twenty
  arenas. Each arena played the same seeded match twice, once with accents and
  once with them held off. The ball, paddles, score, Heat and every map rule
  were identical frame for frame (299 to 383 frames a match) on all twenty, at both sizes.
  Below the Heat where the accent joins, the picture was identical pixel for
  pixel. At Critical Heat it differed, and every arena's accent was looked at
  on a contact sheet. No page errors. On one arena the accent was checked to be
  absent at 35% Heat, part way in at 65% and all there at 84%, and to step
  aside for battery saver, the BEAT PULSE switch, screen effects at 0% and 50%,
  reduced motion and pause. It followed the stand-in clock with music off and
  BEAT DROP's own clock there.
- **In the iPhone simulator**, with the app as Xcode builds it (Xcode 27.3,
  iPhone 17, iOS 27.2). A check copy of the app played each arena by itself for
  ten seconds at Critical Heat while the screen was recorded. All twenty
  arenas reached a match, drew 59 to 60 frames a second and reported no script
  errors. The music was a real audio element in the app's own web view: the
  song's position advanced at real time and the pulse followed it. Each
  arena's accent was seen to come up on the beat and fall away again, in
  frames 80 ms apart. The check copy had Game Center and haptics switched off.

## Not tested

- **By ear.** Nobody has listened to a track while watching the court. The
  checks above say the pulse lands on the audio's own accents. They cannot say
  it lands where a person would tap their foot.
- **Four tracks neither other tracker agrees on.** Listen to these first:

  | Track | This tracker | librosa | essentia | What differs |
  |---|---|---|---|---|
  | `construct_music5` | 101 | 135 | 134 | Tempo: twos or threes |
  | `construct_music1` | 87 | 174 | 116 | Tempo |
  | `penalty_music1` | 122 | 122 | 122 | Same tempo, a third of a beat apart |
  | `construct_music3` | 100 | 100 | 100 | Same tempo, agreeing on about 70% of beats |

  On each of these, this tracker's beats land on more new sound than either
  of the others' do, which is why its answer was kept. On three of the four
  they also land on more bass; on `construct_music1` essentia's do.
- **The menu theme.** `menu_theme.mp3` replaced the old menu track after those
  comparisons. Its beats come from this tracker alone (110 beats a minute, with
  a beat strength of 2.2, where a grid laid down at random scores 1) and were
  not compared with the other two. The menu doesn't pulse, so nothing shows yet.
- **Bar starts on real tracks.** There is nothing to compare them with. A
  wrong one moves the stronger pulse to another beat of the bar; the beat
  itself is unaffected.
- **A real iPhone, and the website in Safari.** The app was checked in the
  iPhone simulator, which draws with the Mac's processor and graphics. How
  fast it runs on a phone, and what it does to the battery, were not measured.
  The website was not opened in Safari.
- **Bluetooth headphones.** They delay sound by 0.1 to 0.3 seconds and the game
  can't measure that, so the pulse will run ahead of what you hear.
- **Whether the strengths look right.** `MUSIC_LOOK` and each accent's numbers
  are a first guess from still pictures and from simulator recordings read
  frame by frame. Nobody has watched them at full speed with the sound on.
  The quietest on a phone are COOLANT LEAK, ROOFTOP, TILT and KERNEL PANIC
  (each changes about 1% of the screen or less on a beat); the loudest are
  PENALTY BOX and LAST TRAIN (most of the screen, but only by a few percent
  of brightness).
- **The first two seconds of a match.** In the simulator the stand-in clock
  drove the pulse for about the first 2.3 seconds on the match screen (the
  3-2-1 countdown), and the song took over after that. Why the song's position
  is not available sooner was not looked into. Heat is zero then in a real
  match, so it is a faint pulse and no accent. The simulator check forced Heat
  up from the start; nobody has judged how the changeover looks at zero Heat.
