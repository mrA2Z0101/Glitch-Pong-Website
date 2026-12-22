import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { RATE, BPM_RANGE, ENERGY_STEP, MIN_LIFT, analyse, pack } from '../scripts/beat-analysis.mjs';
import { trackList } from '../scripts/make-beats.mjs';

// The maps move with the music (docs/music-reactive.md). Three parts:
//   scripts/beat-analysis.mjs  finds the beats in a track (run by scripts/make-beats.mjs)
//   glitchpong-beats.js        the beats it found in every track, generated
//   glitchpong-music.js        turns "the song is 73 seconds in" into the signal the maps draw with
// The drawing itself lives in glitchpong-site.js and is only checked here for
// how it is wired up.
const require = createRequire(import.meta.url);
const M = require('../glitchpong-music.js');
const B = require('../glitchpong-beats.js');
const A = require('../glitchpong-arenas.js');
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const site = read('glitchpong-site.js');

// ── A drum machine with known beat times ─────────────────────────────────────
// Kick on every beat, snare on 2 and 4, a hat `hats` times a beat, over a held
// chord and a little noise. `accent` adds a crash and a sub on the first beat
// of every bar, starting with beat number `accent.first`; `accent.short` is a
// beat number where a bar of three ends and the count starts again.
function drums(bpm, offset, seconds, { hats = 2, accent = null } = {}) {
  let seed = 7;
  const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
  const pcm = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < pcm.length; i++) pcm[i] = 0.05 * noise() + 0.08 * Math.sin(2 * Math.PI * 220 * i / RATE) + 0.06 * Math.sin(2 * Math.PI * 330 * i / RATE);
  const beat = 60 / bpm, times = [], downbeats = [];
  const hit = (at, length, fn) => { const s0 = Math.round(at * RATE); for (let i = 0; i < RATE * length && s0 + i < pcm.length; i++) pcm[s0 + i] += fn(i); };
  for (let t = offset, k = 0; t < seconds - 0.2; t += beat, k++) {
    times.push(t);
    hit(t, 0.18, (i) => 0.7 * Math.exp(-i / (RATE * 0.05)) * Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-i / (RATE * 0.02))) * i / RATE) + (i < 40 ? 0.3 * noise() : 0));
    if (k % 2 === 1) hit(t, 0.12, (i) => 0.35 * Math.exp(-i / (RATE * 0.03)) * noise());
    for (let h = 1; h < hats; h++) hit(t + beat * h / hats, 0.03, (i) => 0.15 * Math.exp(-i / (RATE * 0.008)) * noise());
    const one = accent && (accent.short && k >= accent.short ? (k - accent.short) % 4 === 0 : (k - accent.first) % 4 === 0);
    if (one) {
      downbeats.push(t);
      hit(t, 0.5, (i) => 0.3 * Math.exp(-i / (RATE * 0.15)) * noise() + 0.5 * Math.exp(-i / (RATE * 0.2)) * Math.sin(2 * Math.PI * 45 * i / RATE));
    }
  }
  return { pcm, times, downbeats };
}

// How far each found beat is from the nearest true one, away from the ends.
function errors(found, truth, seconds) {
  return found.filter((b) => b > 2 && b < seconds - 2).map((b) => truth.reduce((best, t) => (Math.abs(b - t) < Math.abs(best) ? b - t : best), 9));
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test('finds the beats of a plain four-on-the-floor track, to the hundredth of a second', () => {
  for (const [bpm, offset] of [[120, 0.31], [100, 0.2], [140, 0.44]]) {
    const { pcm, times } = drums(bpm, offset, 40);
    const found = analyse(pcm);
    assert.ok(Math.abs(found.bpm - bpm) < 0.5, `${bpm}: tempo ${found.bpm.toFixed(2)}`);
    assert.ok(Math.abs(found.beats.length - times.length) <= 2, `${bpm}: ${found.beats.length} beats for ${times.length}`);
    const errs = errors(found.beats, times, 40);
    assert.ok(Math.abs(mean(errs)) < 0.006, `${bpm}: beats run ${(mean(errs) * 1000).toFixed(1)} ms off on average`);
    assert.ok(Math.max(...errs.map(Math.abs)) < 0.02, `${bpm}: worst beat is ${(Math.max(...errs.map(Math.abs)) * 1000).toFixed(0)} ms off`);
    assert.ok(found.lift > 1.5, `${bpm}: the beats stand out (${found.lift.toFixed(2)}x)`);
    assert.ok(Math.abs(found.len - 40) < 0.01);
  }
});

test('a tempo outside the range is folded into it, so the court never strobes or crawls', () => {
  const fast = analyse(drums(174, 0.1, 40).pcm);
  assert.ok(Math.abs(fast.bpm - 87) < 0.5, `174 comes out as ${fast.bpm.toFixed(1)}`);
  const slow = analyse(drums(70, 0.4, 40).pcm);
  assert.ok(Math.abs(slow.bpm - 140) < 0.7, `70 comes out as ${slow.bpm.toFixed(1)}`);
  for (const found of [fast, slow]) assert.ok(found.bpm >= BPM_RANGE[0] && found.bpm < BPM_RANGE[1]);
});

test('busy sixteenths do not pull the beat onto every third one', () => {
  // The trap: at 100 with sixteenth-note hats, the track repeats just as
  // strongly every 0.45 s (133) as every 0.6 s (100).
  const { pcm, times } = drums(100, 0.2, 40, { hats: 4 });
  const found = analyse(pcm);
  assert.ok(Math.abs(found.bpm - 100) < 0.5, `tempo ${found.bpm.toFixed(1)}`);
  assert.ok(Math.max(...errors(found.beats, times, 40).map(Math.abs)) < 0.02);
});

test('a track that swings in threes keeps its own beat', () => {
  // Triplet hats: the shortest pulse is a third of a beat, so grouping it in
  // twos or fours would give 91.5 or 183, not 122.
  const { pcm, times } = drums(122, 0.25, 40, { hats: 3 });
  const found = analyse(pcm);
  assert.ok(Math.abs(found.bpm - 122) < 0.6, `tempo ${found.bpm.toFixed(1)}`);
  assert.ok(Math.max(...errors(found.beats, times, 40).map(Math.abs)) < 0.02);
});

// Which beats the game would treat as the first of a bar, in seconds.
function barStarts(found) {
  const t = M.track(pack(found), ENERGY_STEP);
  return [...t.beats].filter((_, i) => t.places[i] === 0);
}

test('the first beat of the bar is the one with the new sound on it', () => {
  for (const first of [0, 1, 2, 3]) {
    const { pcm, downbeats } = drums(120, 0.31, 40, { accent: { first } });
    const found = analyse(pcm);
    assert.deepEqual(found.slips, [], `bars starting on beat ${first}: the count never breaks`);
    const starts = barStarts(found).filter((b) => b > 2 && b < 38);
    assert.ok(starts.length >= 17, `bars starting on beat ${first}: ${starts.length} bars found`);
    for (const start of starts) assert.ok(downbeats.some((d) => Math.abs(d - start) < 0.02), `bars starting on beat ${first}: ${start.toFixed(2)} is not a bar start`);
  }
});

test('a bar of three, or a beat the tracker dropped, moves the count with it', () => {
  // Bars start on beats 0, 4, ... 36, then 39 (a bar of three), 43, 47, ...
  const { pcm, downbeats } = drums(120, 0.31, 40, { accent: { first: 0, short: 39 } });
  const found = analyse(pcm);
  assert.equal(found.slips.length, 1, JSON.stringify(found.slips));
  assert.equal(found.slips[0][1], 0, 'the slip is a bar starting early');
  assert.ok(Math.abs(found.beats[found.slips[0][0]] - downbeats[10]) < 0.02, 'at the bar of three');
  const starts = barStarts(found).filter((b) => b > 2 && b < 38);
  for (const start of starts) assert.ok(downbeats.some((d) => Math.abs(d - start) < 0.02), `${start.toFixed(2)} is not a bar start`);
  assert.ok(starts.some((b) => b < 15) && starts.some((b) => b > 25), 'on both sides of it');
});

test('silence, noise and drones give no beats rather than made-up ones', () => {
  let seed = 11;
  const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
  const n = RATE * 30;
  const sounds = {
    silence: new Float32Array(n),
    hiss: Float32Array.from({ length: n }, () => 0.3 * noise()),
    drone: Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 110 * i / RATE) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.13 * i / RATE)) + 0.02 * noise())
  };
  for (const [name, pcm] of Object.entries(sounds)) {
    const found = analyse(pcm);
    assert.equal(found.beats.length, 0, name);
    assert.equal(found.bpm, 0, name);
    assert.ok(found.lift < MIN_LIFT, name);
    assert.ok(Math.abs(found.len - 30) < 0.01, `${name}: still knows how long it is`);
  }
  assert.equal(analyse(new Float32Array(RATE * 2).fill(0.1)).beats.length, 0, 'too short to tell');
});

test('packing keeps every beat within a hundredth of a second', () => {
  const found = analyse(drums(128, 0.05, 30).pcm);
  const packed = pack(found);
  const t = M.track(packed, ENERGY_STEP);
  assert.equal(t.beats.length, found.beats.length);
  found.beats.forEach((b, i) => assert.ok(Math.abs(t.beats[i] - b) <= 0.0051, `beat ${i}`));
  assert.equal(packed.energy.length, found.energy.length);
  assert.match(packed.energy, /^[0-9]+$/);
});

// ── The generated file ───────────────────────────────────────────────────────
const named = trackList(site);

test('every music track the game names has beat data, and nothing else does', () => {
  assert.ok(named.length >= 30, `found ${named.length} tracks in glitchpong-site.js`);
  for (const file of named) {
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} exists`);
    assert.ok(B.tracks[file], `${file} has no entry in glitchpong-beats.js: run node scripts/make-beats.mjs`);
  }
  for (const file of Object.keys(B.tracks)) assert.ok(named.includes(file), `${file} is in glitchpong-beats.js but the game no longer plays it`);
  assert.equal(B.energyStep, ENERGY_STEP);
});

test('each track\'s beats are in order, steady, and cover the whole track', () => {
  for (const [file, entry] of Object.entries(B.tracks)) {
    assert.ok(entry.len > 20, `${file}: length`);
    assert.ok(entry.bpm >= BPM_RANGE[0] && entry.bpm < BPM_RANGE[1], `${file}: ${entry.bpm} beats a minute`);
    assert.ok([0, 1, 2, 3].includes(entry.bar), `${file}: bar`);
    let after = 0;
    for (const [index, place] of entry.slips || []) {
      assert.ok(Number.isInteger(index) && index > after && index <= entry.gaps.length, `${file}: a slip at beat ${index}`);
      assert.ok([0, 1, 2, 3].includes(place), `${file}: a slip to place ${place}`);
      after = index;
    }
    // The count of four may break now and then (a short bar, a dropped beat), not all the time.
    assert.ok((entry.slips || []).length <= entry.gaps.length / 60, `${file}: ${(entry.slips || []).length} slips in ${entry.gaps.length} beats`);
    assert.ok(Number.isInteger(entry.first) && entry.first >= 0, `${file}: first beat`);
    const period = 6000 / entry.bpm;
    assert.ok(entry.first < period * 1.5, `${file}: the first beat comes within a beat and a half of the start`);
    let steady = 0, end = entry.first;
    for (const gap of entry.gaps) {
      assert.ok(Number.isInteger(gap) && gap > period * 0.45 && gap < period * 1.55, `${file}: a gap of ${gap} at a period of ${period.toFixed(1)}`);
      if (Math.abs(gap - period) <= period * 0.1) steady += 1;
      end += gap;
    }
    assert.ok(steady / entry.gaps.length > 0.9, `${file}: only ${(100 * steady / entry.gaps.length).toFixed(0)}% of its beats keep time`);
    assert.ok(end / 100 <= entry.len && end / 100 > entry.len - period / 100 * 1.5, `${file}: the last beat is at ${end / 100} of ${entry.len}`);
    assert.match(entry.energy, /^[0-9]+$/, `${file}: energy`);
    assert.equal(entry.energy.length, Math.ceil(entry.len / B.energyStep), `${file}: a point every ${B.energyStep} s`);
    // A song that never changes would make the court's swell pointless.
    assert.ok(new Set(entry.energy).size >= 5, `${file}: energy moves`);
  }
});

// ── The signal ───────────────────────────────────────────────────────────────
// A made-up track: 120 beats a minute, first beat at 0.5 s, 10 s long, bars
// starting on its second beat, quiet for 5 s then loud.
const made = () => M.track({ len: 10, bpm: 120, bar: 1, first: 50, gaps: new Array(18).fill(50), energy: '0'.repeat(20) + '9'.repeat(20) }, 0.25);

test('the pulse is 1 on the beat, fades, and rises into the next', () => {
  assert.equal(M.pulse(0), 1);
  assert.ok(M.pulse(0.1) < 1 && M.pulse(0.1) > M.pulse(0.3) && M.pulse(0.3) > M.pulse(0.6));
  assert.ok(M.pulse(0.6) < 0.1, 'dark between beats');
  assert.ok(M.pulse(0.99) > M.pulse(0.95), 'rising again');
  assert.ok(Math.abs(M.pulse(1) - 1) < 1e-9);
  // never a jump from dark to full between two frames at 60 a second and 160 beats a minute
  const step = 160 / 60 / 60;
  for (let p = 0; p + step <= 1; p += 0.001) assert.ok(M.pulse(p + step) - M.pulse(p) < 0.75, `phase ${p.toFixed(3)}`);
  for (let p = 0; p <= 1.0001; p += 0.01) assert.ok(M.pulse(p) >= 0 && M.pulse(p) <= 1);
});

test('the signal follows the track: beat on every beat, bar on every fourth', () => {
  const t = made();
  assert.equal(t.beats.length, 19);
  assert.ok(Math.abs(t.beats[18] - 9.5) < 1e-9);
  assert.equal(M.track(null), null);
  assert.equal(M.track({}), null);
  for (let i = 0; i < 19; i++) {
    const s = M.at(t, 0.5 + i * 0.5);
    assert.equal(s.count, i);
    assert.equal(s.beat, 1, `beat ${i}`);
    assert.equal(s.bar, (i - 1) % 4 === 0 ? 1 : 0, `beat ${i}`);
    assert.equal(s.live, true);
    assert.equal(s.bpm, 120);
  }
  const between = M.at(t, 0.75);
  assert.ok(Math.abs(between.phase - 0.5) < 1e-9);
  assert.ok(between.beat < 0.2);
  // the last sixteenth before a bar: both are rising
  const upbeat = M.at(t, 0.5 + 0.5 * 5 - 0.005);
  assert.ok(upbeat.beat > 0.5 && upbeat.bar > 0.5);
  // ...but before an ordinary beat only the beat is
  const ordinary = M.at(t, 0.5 + 0.5 * 4 - 0.005);
  assert.ok(ordinary.beat > 0.5);
  assert.equal(ordinary.bar, 0);
});

test('where a track says the count of four slips, the bar goes with it', () => {
  // 12 beats; bars start on beats 1 and 5, then early on 8 (a bar of three).
  const t = M.track({ len: 7, bpm: 120, bar: 1, slips: [[8, 0]], first: 50, gaps: new Array(11).fill(50), energy: '5' }, 0.25);
  assert.deepEqual([...t.places], [3, 0, 1, 2, 3, 0, 1, 2, 0, 1, 2, 3]);
  const bars = [];
  for (let i = 0; i < 12; i++) if (M.at(t, 0.5 + i * 0.5).bar === 1) bars.push(i);
  assert.deepEqual(bars, [1, 5, 8]);
  // past the last beat (6.0 s) the count carries on from it: 6.5 s would be beat 12, a bar start
  assert.equal(M.at(t, 6.5).count, 12);
  assert.equal(M.at(t, 6.5).bar, 1);
  // and before the first beat it runs backwards from it: 0.0 s is place 2
  assert.equal(M.at(t, 0).bar, 0);
  // (bars starting on beat 3 put one on the beat before beat 0, too)
  assert.equal(M.at(M.track({ len: 7, bpm: 120, bar: 3, first: 50, gaps: [50, 50, 50], energy: '5' }, 0.25), 0).bar, 1);
  assert.equal(M.at(M.track({ len: 7, bpm: 120, bar: 0, first: 50, gaps: [50, 50, 50], energy: '5' }, 0.25), 0.5).bar, 1);
});

test('before the first beat, after the last and around the loop, the grid carries on', () => {
  const t = made();
  const early = M.at(t, 0.25);
  assert.equal(early.count, -1);
  assert.ok(Math.abs(early.phase - 0.5) < 1e-9);
  assert.equal(M.at(t, 0).beat, 1, 'a beat falls on 0.0 when the grid is carried back');
  const late = M.at(t, 9.75);
  assert.equal(late.count, 18);
  assert.ok(Math.abs(late.phase - 0.5) < 1e-9);
  // the music loops: 10.5 s is 0.5 s into the second time round
  assert.deepEqual(M.at(t, 10.5), M.at(t, 0.5));
  assert.deepEqual(M.at(t, 25.75), M.at(t, 5.75));
  assert.deepEqual(M.at(t, -0.5), M.at(t, 9.5));
});

test('energy is read off the track and smoothed between its points', () => {
  const t = made();
  assert.equal(M.at(t, 2).energy, 0);
  assert.equal(M.at(t, 8).energy, 1);
  const rising = M.at(t, 4.875).energy;      // half way between the last 0 and the first 9
  assert.ok(Math.abs(rising - 0.5) < 1e-9);
  const none = M.track({ len: 10, bpm: 120, bar: 0, first: 50, gaps: [50, 50] }, 0.25);
  assert.equal(M.at(none, 1).energy, 0.5, 'a track with no curve sits in the middle');
});

test('real tracks give a clean signal from end to end', () => {
  for (const [file, entry] of Object.entries(B.tracks)) {
    const t = M.track(entry, B.energyStep);
    assert.equal(M.track(entry, B.energyStep), t, 'unpacked once');
    let beats = 0, last = -Infinity;
    for (let time = 0; time < entry.len; time += 1 / 120) {
      const s = M.at(t, time);
      assert.ok(s.beat >= 0 && s.beat <= 1 && s.bar >= 0 && s.bar <= s.beat + 1e-9 && s.energy >= 0 && s.energy <= 1, `${file} at ${time.toFixed(2)}`);
      if (s.count !== last) { beats += 1; last = s.count; }
    }
    const expected = entry.len * entry.bpm / 60;
    assert.ok(Math.abs(beats - expected) < expected * 0.03 + 2, `${file}: ${beats} beats where the tempo says ${expected.toFixed(0)}`);
  }
});

test('the position is followed smoothly and snaps on a loop or a seek', () => {
  const state = { time: null };
  assert.equal(M.follow(state, 12, 1 / 60, 1), 12, 'starts where the song is');
  // The element reports late and in steps: here it only moves every fifth frame.
  let reported = 12, worst = 0, before = 12;
  for (let frame = 1; frame <= 600; frame++) {
    if (frame % 5 === 0) reported = 12 + frame / 60;
    const now = M.follow(state, reported, 1 / 60, 1);
    assert.ok(now > before, 'never runs backwards');
    assert.ok(now - before < 2.5 / 60, 'never lurches');
    worst = Math.max(worst, Math.abs(now - (12 + frame / 60)));
    before = now;
  }
  assert.ok(worst < 0.07, `stays within ${(worst * 1000).toFixed(0)} ms of the song`);
  assert.equal(M.follow(state, 0.02, 1 / 60, 1), 0.02, 'the loop point: jump with it');
  assert.equal(M.follow(state, 61, 1 / 60, 1), 61, 'a seek: jump with it');
});

test('with no music to follow, a clock that speeds up with Heat stands in', () => {
  assert.deepEqual(M.TUNING.freeBpm, A.TUNING.bpm, 'the same range as BEAT DROP');
  assert.equal(M.freeBpm(0), M.TUNING.freeBpm[0]);
  assert.equal(M.freeBpm(1), M.TUNING.freeBpm[1]);
  assert.equal(M.freeBpm(7), M.TUNING.freeBpm[1]);
  for (const heat of [0, 0.5, 1]) {
    const state = { phase: 0 };
    let beats = 0, last = 0, s = null;
    for (let frame = 0; frame < 3600; frame++) {
      s = M.free(state, heat, 1 / 60);
      if (s.count !== last) { beats += 1; last = s.count; }
    }
    assert.ok(Math.abs(beats - M.freeBpm(heat)) <= 1, `${beats} beats in a minute at Heat ${heat}`);
    assert.equal(s.live, false, 'and says so, so the court can hold back');
    assert.ok(s.energy > 0 && s.energy < 1);
  }
  assert.ok(M.free({ phase: 0 }, 1, 0).energy > M.free({ phase: 0 }, 0, 0).energy);
  // bars count from the clock's own start
  const state = { phase: 0 };
  assert.equal(M.free(state, 0, 0).bar, 1);
  state.phase = 1;
  assert.equal(M.free(state, 0, 0).bar, 0);
  state.phase = 4;
  assert.equal(M.free(state, 0, 0).bar, 1);
});

test('a map with its own beat (BEAT DROP) feeds the same signal', () => {
  const s = M.fromPhase(8, 132, 0.7);
  assert.equal(s.beat, 1);
  assert.equal(s.bar, 1);
  assert.equal(s.count, 8);
  assert.equal(s.live, true);
  assert.equal(M.fromPhase(9.5, 132, 2).energy, 1, 'energy is kept between 0 and 1');
  assert.equal(M.fromPhase(9, 132, 0.7).bar, 0);
  assert.deepEqual(M.quiet(), { beat: 0, bar: 0, phase: 0, count: 0, energy: 0, bpm: 0, live: false });
});

// ── How the game uses it ─────────────────────────────────────────────────────
test('the page, the offline cache and the app all load the beats and the signal before the game', () => {
  const html = read('index.html');
  const worker = read('service-worker.js');
  const gameAt = html.indexOf('<script src="glitchpong-site.js');
  assert.ok(gameAt > 0);
  for (const file of ['glitchpong-beats.js', 'glitchpong-music.js']) {
    const tag = html.match(new RegExp(`<script src="(${file.replace('.', '\\.')}[^"]*)"`));
    assert.ok(tag, `index.html loads ${file}`);
    assert.ok(html.indexOf(tag[0]) < gameAt, `${file} comes before the game itself`);
    assert.ok(worker.includes(`"./${tag[1]}"`), `service-worker.js caches ${tag[1]}`);
  }
  const game = html.match(/<script src="(glitchpong-site\.js[^"]*)"/);
  assert.ok(worker.includes(`"./${game[1]}"`), 'service-worker.js caches the same version of the game as the page loads');

  const app = read('ios-app/src/index.html');
  const build = read('ios-app/build-www.mjs');
  for (const file of ['glitchpong-beats.js', 'glitchpong-music.js']) {
    assert.ok(app.includes(`<script src="${file}"></script>`), `the app page loads ${file}`);
    assert.ok(app.indexOf(`<script src="${file}"`) < app.indexOf('<script src="glitchpong-site.js"'));
    assert.ok(build.includes(`"${file}"`), `build-www.mjs copies ${file}`);
  }
});

test('the court only ever draws with the signal: it cannot change a rally', () => {
  const from = site.indexOf('THE MAPS MOVE WITH THE MUSIC');
  const to = site.indexOf('function drawArenaBase(');
  assert.ok(from > 0 && to > from);
  const block = site.slice(from, to);
  // Online, each player hears a different track, so nothing in play may depend on it.
  assert.doesNotMatch(block, /\b(ballX|ballY|vx|vy|leftY|rightY|leftScore|rightScore|paddleH|BALL_R)\b/);
  assert.doesNotMatch(block, /\bheat\s*[-+*]?=[^=]/, 'reads Heat, never sets it');
  assert.doesNotMatch(block, /shadowBlur/, 'no blur: it is the costliest thing a canvas draws');
  // ...and the two modules it leans on are plain sums: no dice, no clocks of their own
  for (const file of ['glitchpong-music.js', 'glitchpong-beats.js']) {
    assert.doesNotMatch(read(file).replace(/^\s*\/\/.*$/gm, ''), /Math\.random|Date\.now|performance\.now|document\.|window\./, file);
  }
});

test('the pulse steps aside for battery saver, the player\'s switch, reduced motion and the effects setting', () => {
  const block = site.slice(site.indexOf('function updateMusicSignal()'), site.indexOf('function musicLevel('));
  for (const guard of ['beatPulseEnabled', '!savingPower()', '!isPaused', '!gameOver', 'Math.min(1, rules.fx)', 'calmFlashes ? MUSIC_LOOK.calm : 1']) {
    assert.ok(block.includes(guard), `updateMusicSignal checks ${guard}`);
  }
  // BEAT DROP keeps its own beat; everything else follows the song or the stand-in clock.
  assert.match(block, /currentArenaId === "beat"[\s\S]*fromPhase\(beatClock\(\)/);
  assert.match(block, /MusicSignal\.at\(MusicSignal\.track\(entry, MusicBeats\.energyStep\)/);
  assert.match(block, /MusicSignal\.free\(musicFree, hr, dt\)/);

  // Worked out once a frame, before anything is drawn; drawn under the ball and on the walls.
  const frame = site.slice(site.indexOf('      updateMusicSignal();'), site.indexOf('      drawCourtMapEdges(getHeatRatio());'));
  assert.match(frame, /updateMusicSignal\(\);\s+drawArenaBase\(0\.18, !isMatrix\);[\s\S]*drawArenaOverlay\(\);\s+drawMusicWalls\(\);/);
  assert.equal(site.split('drawMusicCourt();').length - 1, 2, 'once for the ordinary courts, once for Matrix (which repaints the lot)');
  // The menu draws the same court behind its buttons. It must not be left holding a match's last pulse.
  assert.match(site, /function renderWaitingScreen\(\) \{\s+updateMenuDemo\(\);\s+updateMusicSignal\(\);/);
  assert.match(block, /modeSelected && currentScreen === "game"/);

  // The switch has its own record: the arcade rewrites glitchPongPerformance whole.
  assert.match(site, /const BEAT_PULSE_STORAGE_KEY = "glitchPong_beatPulse_v1";/);
  assert.match(site, /data-beat-pulse aria-pressed="\$\{beatPulseEnabled\}"/);
  assert.doesNotMatch(read('glitchcade-power.js'), /glitchPong_beatPulse_v1/);
});

test('the audio engine tells the court which track is playing and how far in', () => {
  const clock = site.slice(site.indexOf('        musicClock() {'), site.indexOf('        musicClock() {') + 420);
  assert.match(clock, /!currentMusic \|\| !musicEnabled \|\| visibilitySuspended \|\| currentMusic\.paused\) return null;/);
  assert.match(clock, /file: currentMusicFile, time: currentMusic\.currentTime/);
  assert.match(site, /currentMusicKey = key;\s+currentMusicFile = file;/);
});

// ── Each map's own accent (from 50% Heat) ────────────────────────────────────
test('a map\'s own accent joins in at 50% Heat and is all there at Critical Heat', () => {
  assert.equal(M.joined(0, 0.5, 0.8), 0);
  assert.equal(M.joined(0.5, 0.5, 0.8), 0, 'nothing yet at exactly 50%');
  assert.equal(M.joined(0.8, 0.5, 0.8), 1);
  assert.equal(M.joined(1, 0.5, 0.8), 1);
  assert.ok(Math.abs(M.joined(0.65, 0.5, 0.8) - 0.5) < 1e-9, 'half way at 65%');
  let last = 0;
  for (let heat = 0; heat <= 1.0001; heat += 0.01) {
    const now = M.joined(heat, 0.5, 0.8);
    assert.ok(now >= last - 1e-12 && now >= 0 && now <= 1, `never falls as Heat rises (${heat.toFixed(2)})`);
    assert.ok(now - last < 0.06, 'and comes in gradually, not as a switch');
    last = now;
  }
  assert.equal(M.joined(0.9, 0.7, 0.7), 1, 'a zero-width join is a step, not a division by zero');
  assert.equal(M.joined(0.6, 0.7, 0.7), 0);
});

test('anything that takes turns changes turn while its light is down', () => {
  // The pulse falls away after a beat, then rises into the next one. The turn
  // has to change before that rise, or the wrong lamp would flicker first.
  const attack = M.TUNING.attack;
  for (let step = 0; step < 200; step++) {
    const phase = (step + 0.5) / 200;          // never exactly on the line between falling and rising
    const s = M.fromPhase(40 + phase, 120, 0.5);
    assert.equal(M.pulsed(s), phase > 1 - attack ? 41 : 40, `phase ${phase.toFixed(4)}`);
  }
  // Walk through two beats: whenever the turn changes, the pulse is at its lowest.
  let turn = M.pulsed(M.fromPhase(40, 120, 0.5));
  for (let at = 40; at < 42; at += 1 / 240) {
    const s = M.fromPhase(at, 120, 0.5), now = M.pulsed(s);
    if (now !== turn) { assert.ok(s.beat < 0.01, `the turn changed with the pulse at ${s.beat.toFixed(3)}`); turn = now; }
  }
  assert.equal(turn, 42);
  // ...and it works on a real track, including before its first beat.
  const t = M.track(B.tracks['sounds/music/in_game_music1.mp3'], B.energyStep);
  assert.ok(Number.isInteger(M.pulsed(M.at(t, 0))));
});

// Which function draws each arena's backdrop. The court maps are read from
// the game's own table; the first four and ARCHIVE BUILD 0.1 draw themselves.
const body = (name) => {
  const from = site.indexOf(`    function ${name}(`);
  assert.ok(from > 0, `${name} exists`);
  const next = site.indexOf('\n    function ', from + 10);
  return site.slice(from, next);
};
const arenaIds = () => {
  const registry = site.slice(site.indexOf('const ARENA_REGISTRY = ['), site.indexOf('function getArena()'));
  return [...registry.matchAll(/^\s{8}id:\s+"([a-z]+)"/gm)].map((m) => m[1]);
};
const backdropOf = () => {
  const table = body('drawCourtMapBackdrop').match(/const draw = \{([\s\S]*?)\}\[currentArenaId\]/)[1].replace(/\/\/.*$/gm, '');
  const map = { classic: 'drawSystemBackdrop', matrix: 'drawMatrixArena', construct: 'drawConstructBackdrop', blackhole: 'drawBlackHoleBackdrop', archive: 'drawArchiveBuild' };
  for (const m of table.matchAll(/(\w+):\s*(\w+)/g)) map[m[1]] = m[2];
  return map;
};

test('every arena has an accent of its own in its backdrop', () => {
  const ids = arenaIds(), draws = backdropOf();
  assert.equal(ids.length, 20);
  assert.deepEqual(ids.slice().sort(), ['classic', 'matrix', 'construct', 'blackhole', ...A.IDS].sort(), 'the four original arenas and the sixteen maps with rules');
  for (const id of ids) {
    assert.ok(draws[id], `${id} has a backdrop to put an accent in`);
    const code = body(draws[id]);
    assert.match(code, /mapAccent\.(beat|bar|phase)/, `${id}: ${draws[id]} draws with the accent`);
    assert.match(code, /The arena's accent \(from 50% Heat\)/, `${id}: and says what it is`);
  }
  // No two arenas share a backdrop, so none is left with another's accent...
  assert.equal(new Set(ids.map((id) => draws[id])).size, 20);
  // ...except that ARCHIVE BUILD 0.1 is drawn over the ordinary Glitch Arena, on purpose.
  assert.match(body('drawArenaBase'), /else if \(!drawCourtMapBackdrop\(heatRatio\)\) \{\s+drawSystemBackdrop\(alpha\);/);
});

test('an accent is never on something the ball can touch or that tells a rule', () => {
  // ROOFTOP's lightning turns the wind, a lit bumper kicks, LAST TRAIN's
  // signals mean a train is coming, PENALTY BOX's posts are the goal, and so on.
  const rules = ['drawCourtMapRules', 'drawCourtMapEdges', 'drawPenaltyPosts', 'drawOverflowSeam', 'drawLeakWalls', 'drawDefragWalls', 'drawFreefallGravity',
    'drawCoolantIce', 'drawCoolantSkids', 'drawRooftopStorm', 'drawBeatWindow', 'drawBricks', 'drawBumpers', 'drawPortals', 'drawTrain', 'drawEchoGhosts', 'drawPanicDarkness'];
  for (const name of rules) assert.doesNotMatch(body(name), /mapAccent|musicSignal|musicAmp/, `${name} draws something that matters in play`);
  // BLACK-HOLE NEXUS: the core's size shows the pull, so the accent leaves it alone.
  const hole = body('drawBlackHoleBackdrop');
  assert.doesNotMatch(hole.slice(hole.indexOf('const coreR ='), hole.indexOf('\n', hole.indexOf('const coreR ='))), /mapAccent/);
  // QUANTUM SHIFT's ring starts clear of the rim the ball goes in by.
  assert.match(body('drawPortalBackdrop'), /p\.r \* \(1\.25 \+ mapAccent\.phase/);
  // BREAKPOINT CROSSOVER's lit bricks keep away from the real ones on the centre line.
  assert.match(body('drawBricksBackdrop'), /if \(Math\.abs\(x \+ bw \/ 2 - W \/ 2\) < bw \* 1\.2\) continue;/);
});

test('an accent only ever draws: nothing in play can read it', () => {
  const blockFrom = site.indexOf('THE MAPS MOVE WITH THE MUSIC'), blockTo = site.indexOf('function drawArenaBase(');
  const lines = site.split('\n');
  let at = 0, seen = 0;
  for (const line of lines) {
    const inBlock = at >= blockFrom && at < blockTo;
    at += line.length + 1;
    if (!line.includes('mapAccent')) continue;
    const text = line.trim();
    if (inBlock) continue;
    seen += 1;
    // Outside the block that works it out, a line with the accent in it sets up a drawing call and nothing else.
    assert.match(text, /^(\/\/|const |ctx\.|lamp\.|beam\.|if \(mapAccent\.on[ )])/, text.slice(0, 90));
    assert.doesNotMatch(text, /Math\.random|mapAccent\.\w+\s*[-+*/]?=[^=]/, 'no dice (it would shift every later roll), and nobody else writes to it');
    assert.doesNotMatch(text, /\b(ballX|ballY|vx|vy|leftY|rightY|leftScore|rightScore|heat)\s*[-+*/]?=[^=]/, text.slice(0, 90));
  }
  assert.ok(seen >= 30, `${seen} drawing lines use the accent`);
  // It is worked out in one place, from the same things that hold the court's pulse back.
  const update = site.slice(site.indexOf('function updateMusicSignal()'), site.indexOf('function musicLevel('));
  assert.match(update, /musicAmp \+= \(allowed \* \(MUSIC_LOOK\.rest/);
  assert.match(update, /mapAccent\.on \+= \(allowed \* MusicSignal\.joined\(hr, MUSIC_LOOK\.accentFrom \* sooner, MUSIC_LOOK\.accentFull \* sooner\)/);
  assert.match(update, /mapAccent\.beat = musicSignal\.beat \* mapAccent\.on;\s+mapAccent\.bar = musicSignal\.bar \* mapAccent\.on;/);
  assert.match(update, /mapAccent\.count = \(\(MusicSignal\.pulsed\(musicSignal\) % 240\) \+ 240\) % 240;/, 'never negative, and 240 divides by 2, 3, 4 and 6');
  assert.match(site, /accentFrom: 0\.5,[^\n]*\n\s+accentFull: 0\.8,/);
  // THE EYE'S LAIR counts towards the Eye's arrival (70% there), so its accent joins at 35%.
  assert.match(update, /const sooner = eyeArrivesAt\(\) \/ HEAT_MAX;/);
  assert.equal(A.TUNING.lairHeat, 0.7);
  assert.ok(M.joined(0.45, 0.5 * A.TUNING.lairHeat, 0.8 * A.TUNING.lairHeat) > 0.4, 'well in by 45% Heat there');
  assert.equal(M.joined(0.45, 0.5, 0.8), 0, 'and not at all anywhere else');
});
