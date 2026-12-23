// Turns clean recordings of the Eye's lines into his voice (docs/the-eye.md):
// a little lower, doubled an octave down, a metallic buzz and a short echo,
// some digital grit, and a stutter on the first sound of the lines he arrives
// with. Every line comes out at the same loudness. Needs ffmpeg and ffprobe.
//
//   node scripts/make-eye-voice.mjs <folder of recordings> [out folder]
//
// Each recording is one line, trimmed to the words, named for the file it
// becomes: i-see-you.wav makes sounds/sfx/eye/i-see-you.mp3. Any format ffmpeg
// reads will do. To add a line: record it, add it to LINES and SCRIPT in
// glitchpong-eye-sound.js, give it a row here if it needs one, and run this.
//
// With --lair it instead cuts the excerpt of the Lair's music that plays under
// him (sounds/sfx/eye/lair-bleed.mp3) from the track itself:
//
//   node scripts/make-eye-voice.mjs --lair
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'sounds/sfx/eye');
const PITCH = 0.94;       // how much lower he is than the recording
const LOUDNESS = -16;     // mean level of every finished line, in dB: the countdown voice's
// The lines that are not said at the usual pace, or that open with a stutter.
// His last words are hurried so they are over before the countdown's "3".
const USUAL = { speed: 1.03, stutter: false };
const LINES = {
  'i-see-you': { stutter: true },
  'you-called-me': { stutter: true },
  'this-cabinet-is-mine': { speed: 1.1, stutter: true },
  'you-again': { speed: 1, stutter: true },
  'i-remember-you': { stutter: true },
  'i-know-your-hands': { speed: 1.05, stutter: true },
  'still-not-afraid': { stutter: true },
  'no': { speed: 1 },
  'enough': { speed: 1 },
  'impossible': { speed: 1.04 },
  'you-blinked': { speed: 1.08 },
  'too-slow': { speed: 1.04 },
  'mine': { speed: 1 },
  'i-will-return': { speed: 1.14 },
  'you-are-learning': { speed: 1.14 },
  'i-have-other-cabinets': { speed: 1.14 }
};

function run(tool, args) {
  const done = spawnSync(tool, args, { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (done.error) throw new Error(`${tool} did not run: ${done.error.message}`);
  if (done.status !== 0) throw new Error(`${tool} failed:\n${done.stderr}`);
  return done;
}
const ffmpeg = (args) => run('ffmpeg', ['-hide_banner', '-nostats', '-loglevel', 'error', '-y', ...args]);
function measure(file) {
  const heard = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'volumedetect', '-f', 'null', '-']).stderr;
  const seconds = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', '--', file]).stdout);
  return { mean: Number(heard.match(/mean_volume: (-?[\d.]+)/)[1]), peak: Number(heard.match(/max_volume: (-?[\d.]+)/)[1]), seconds };
}

function makeLine(from, name, out) {
  const { speed, stutter } = Object.assign({}, USUAL, LINES[name]);
  // The stutter says the first sixth of a second twice.
  const head = stutter
    ? '[0:a]asplit=2[s1][s2];[s1]atrim=0:0.16,afade=t=out:st=0.135:d=0.025,apad=pad_dur=0.03[st];[st][s2]concat=n=2:v=0:a=1[raw];'
    : '[0:a]anull[raw];';
  const graph = head +
    // Lower, without getting slower; then three copies of him.
    `[raw]asetrate=${Math.round(44100 * PITCH)},aresample=44100,atempo=${(speed / PITCH).toFixed(4)},asplit=3[m][o][r];` +
    '[m]highpass=f=70,equalizer=f=2600:t=q:w=1.2:g=4[main];' +                      // the words
    '[o]asetrate=22050,aresample=44100,atempo=2.0,lowpass=f=900,volume=0.55[oct];' +  // an octave under them
    '[r]highpass=f=500,lowpass=f=3200,tremolo=f=62:d=0.95,volume=0.42[ring];' +       // the buzz
    '[main][oct][ring]amix=inputs=3:normalize=0,apad=pad_dur=0.28,' +
    'aecho=0.85:0.7:41|79:0.30|0.16,' +
    'acrusher=bits=8:mode=log:aa=1:samples=3:mix=0.28,' +
    'acompressor=threshold=0.125:ratio=3:attack=4:release=90:makeup=2,' +
    'afade=t=in:d=0.008[out]';
  const rough = join(out, `${name}.pre.wav`), final = join(out, `${name}.mp3`);
  ffmpeg(['-i', from, '-filter_complex', graph, '-map', '[out]', '-ac', '1', '-ar', '44100', rough]);
  const before = measure(rough);
  ffmpeg(['-i', rough, '-af',
    `volume=${(LOUDNESS - before.mean).toFixed(2)}dB,alimiter=limit=0.89:attack=2:release=40:level=disabled,afade=t=out:st=${(before.seconds - 0.14).toFixed(3)}:d=0.14`,
    '-map_metadata', '-1', '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', final]);
  rmSync(rough);
  return Object.assign({ name, bytes: statSync(final).size }, measure(final));
}

// Twenty-two seconds of the Lair's track from a downbeat, a little slower and
// muffled. The game muffles it further and brings it up as he gets angrier.
function makeLair(out) {
  const final = join(out, 'lair-bleed.mp3');
  ffmpeg(['-ss', '22.71', '-t', '21.5', '-i', join(ROOT, 'sounds/music/lair_music1.mp3'), '-af',
    'pan=mono|c0=0.5*c0+0.5*c1,asetrate=48000*0.97,aresample=22050,lowpass=f=1500,highpass=f=60,volume=4dB,alimiter=limit=0.8:level=disabled,afade=t=in:d=0.04,afade=t=out:st=19.8:d=2.2',
    '-map_metadata', '-1', '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '48k', final]);
  return Object.assign({ name: 'lair-bleed', bytes: statSync(final).size }, measure(final));
}

const args = process.argv.slice(2);
const lair = args.includes('--lair');
const [from, to] = args.filter((arg) => arg !== '--lair');
if (!lair && !from) {
  console.error('usage: node scripts/make-eye-voice.mjs <folder of recordings> [out folder]\n       node scripts/make-eye-voice.mjs --lair [out folder]');
  process.exit(1);
}
const out = (lair ? from : to) || OUT;
mkdirSync(out, { recursive: true });
const made = [];
if (lair) made.push(makeLair(out));
else {
  for (const file of readdirSync(from).sort()) {
    if (!/\.(wav|mp3|m4a|flac|ogg|aiff?)$/i.test(file)) continue;
    const name = basename(file, extname(file));
    if (!LINES[name]) console.warn(`${name}: not one of his lines yet; made at the usual pace, with no stutter`);
    made.push(makeLine(join(from, file), name, out));
  }
}
for (const line of made) console.log(`${line.name.padEnd(24)} ${line.seconds.toFixed(2)} s  mean ${line.mean.toFixed(1)} dB  peak ${line.peak.toFixed(1)} dB  ${(line.bytes / 1024).toFixed(1)} KB`);
console.log(`${made.length} file${made.length === 1 ? '' : 's'} in ${out}`);
