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

Don't edit `glitchpong-beats.js` by hand. It is about 57 KB for 33 tracks.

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

The shared layer is two functions: `drawMusicCourt()` (centre line and corners,
drawn under the ball) and `drawMusicWalls()` (drawn on the screen itself,
because the camera zooms in as Heat rises and would push the walls out of view).

## Tuning

| What | Where |
|---|---|
| How strong each part is, and how Heat and energy scale it | `MUSIC_LOOK` in `glitchpong-site.js` |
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
- **Two independent beat trackers** (librosa and essentia) were run on all 33
  tracks. On 28 tracks at least one of them agrees with this one on 75% or more
  of the beats. The two agree with each other on 19.
- **In a browser**, phone-sized: on one arena the pulse was checked beat by
  beat and changed within one frame of each of the track's beats. All twenty
  arenas pulsed at their track's tempo with no page errors. Battery saver, the
  BEAT PULSE switch, screen effects at 0%, 50% and 200%, reduced motion, pause
  and going back to the menu each did what the table above says. Three arenas
  were also looked at desktop-sized. With a real audio element in Chromium, the
  song's position advanced at real time and the pulse followed it.

## Not tested

- **By ear.** Nobody has listened to a track while watching the court. The
  checks above say the pulse lands on the audio's own accents. They cannot say
  it lands where a person would tap their foot.
- **Five tracks neither other tracker agrees on.** Listen to these first:

  | Track | This tracker | librosa | essentia | What differs |
  |---|---|---|---|---|
  | `construct_music5` | 101 | 135 | 134 | Tempo: twos or threes |
  | `construct_music1` | 87 | 174 | 116 | Tempo |
  | `Menu Music` | 88 | 117 | 88 | Half a beat apart from essentia (the menu doesn't pulse yet, so this one doesn't show) |
  | `penalty_music1` | 122 | 122 | 122 | Same tempo, a third of a beat apart |
  | `construct_music3` | 100 | 100 | 100 | Same tempo, agreeing on about 70% of beats |

  On each of these, this tracker's beats land on more new sound than either
  of the others' do, which is why its answer was kept. On four of the five
  they also land on more bass; on `construct_music1` essentia's do.
- **Bar starts on real tracks.** There is nothing to compare them with. A
  wrong one moves the stronger pulse to another beat of the bar; the beat
  itself is unaffected.
- **Safari and a real iPhone.** The browser checks ran in Chromium.
- **Bluetooth headphones.** They delay sound by 0.1 to 0.3 seconds and the game
  can't measure that, so the pulse will run ahead of what you hear.
- **Whether the strengths look right.** `MUSIC_LOOK` is a first guess from
  screenshots.
