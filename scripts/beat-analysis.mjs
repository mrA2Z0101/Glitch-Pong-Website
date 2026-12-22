// Finds the beats and the loudness curve of a piece of music.
//
// scripts/make-beats.mjs runs this over every Glitch Pong track and writes
// glitchpong-beats.js, which the game reads (docs/music-reactive.md). Nothing
// here touches a file or the network: analyse() takes samples and returns
// numbers, so tests/music.test.mjs can feed it a click track.

export const RATE = 22050;        // samples a second analyse() expects, mono
const FRAME = 1024;               // 46 ms of sound in each slice...
const HOP = 256;                  // ...taken every 11.6 ms
export const FPS = RATE / HOP;
const BANDS = 36;                 // frequency bands, 40 Hz to 10 kHz
const LOW_HZ = 150;               // below this is kick drum and bass

// The pulse the game shows is kept between these, doubling or halving the
// song's tempo to fit. Slower than 80 feels disconnected from the music; faster
// than 160 is more than 2.7 flashes a second.
export const BPM_RANGE = [80, 160];
const TIGHTNESS = 100;            // how firmly beats hold to the tempo (Ellis 2007)
const BAR_SLIP = 8;               // what breaking the count of four costs, in typical beats' worth of new sound
export const ENERGY_STEP = 0.25;  // seconds between points on the energy curve
// Beat strength ("lift") is how much more new sound falls on the beats than
// elsewhere. Noise and drones come out near 1.1, the game's music at 1.6 to 2.5.
export const MIN_LIFT = 1.3;      // under this there is no beat to speak of
// A drum hit lands this long after the middle of the slice that first shows it.
// Measured with drum tracks whose beat times are known (tests/music.test.mjs).
const ONSET_LAG = 0.008;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = -2 * Math.PI / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const cos = Math.cos(step * k), sin = Math.sin(step * k);
        const a = start + k, b = a + half;
        const xr = re[b] * cos - im[b] * sin, xi = re[b] * sin + im[b] * cos;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

function percentile(values, p) {
  const sorted = Float64Array.from(values).sort();
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];
}

// For every slice: how much new sound arrived (in all bands, and in the bass),
// and how loud it was.
function slices(pcm) {
  const count = Math.max(0, Math.floor((pcm.length - FRAME) / HOP) + 1);
  const window = new Float64Array(FRAME);
  for (let i = 0; i < FRAME; i++) window[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FRAME - 1));
  // Which band each frequency bin belongs to.
  const band = new Int16Array(FRAME / 2).fill(-1);
  const lowBands = [];
  const lo = Math.log(40), hi = Math.log(10000);
  for (let bin = 1; bin < FRAME / 2; bin++) {
    const hz = bin * RATE / FRAME;
    if (hz < 40 || hz >= 10000) continue;
    band[bin] = Math.min(BANDS - 1, Math.floor((Math.log(hz) - lo) / (hi - lo) * BANDS));
    if (hz < LOW_HZ && !lowBands.includes(band[bin])) lowBands.push(band[bin]);
  }

  const db = new Float32Array(count * BANDS);
  const power = new Float64Array(count);
  const re = new Float64Array(FRAME), im = new Float64Array(FRAME), sum = new Float64Array(BANDS);
  let peak = -Infinity;
  for (let t = 0; t < count; t++) {
    let total = 0;
    for (let i = 0; i < FRAME; i++) {
      const s = pcm[t * HOP + i];
      re[i] = s * window[i]; im[i] = 0;
      total += s * s;
    }
    power[t] = total / FRAME;
    fft(re, im);
    sum.fill(0);
    for (let bin = 1; bin < FRAME / 2; bin++) if (band[bin] >= 0) sum[band[bin]] += re[bin] * re[bin] + im[bin] * im[bin];
    for (let b = 0; b < BANDS; b++) {
      const value = 10 * Math.log10(sum[b] + 1e-10);
      db[t * BANDS + b] = value;
      if (value > peak) peak = value;
    }
  }
  const floor = peak - 80;
  const onset = new Float64Array(count), low = new Float64Array(count);
  for (let t = 1; t < count; t++) {
    let all = 0, bass = 0;
    for (let b = 0; b < BANDS; b++) {
      const rise = Math.max(floor, db[t * BANDS + b]) - Math.max(floor, db[(t - 1) * BANDS + b]);
      if (rise > 0) { all += rise; if (lowBands.includes(b)) bass += rise; }
    }
    onset[t] = all / BANDS;
    low[t] = bass / Math.max(1, lowBands.length);
  }
  return { count, onset, low, power, db, floor };
}

// Beat periods worth trying, in slices, each kept inside BPM_RANGE. A song at
// 170 comes out at 85, so which "octave" of the tempo the ear would pick
// doesn't matter. What does matter is whether the song's shortest pulse groups
// in twos or in threes: a track at 100 with busy sixteenths repeats just as
// strongly every three of them (133) as every four. So this offers both
// groupings, and analyse() keeps the one whose beats land on the accents.
function beatCandidates(onset) {
  const n = onset.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += onset[i];
  mean /= Math.max(1, n);
  const shortest = FPS * 60 / BPM_RANGE[1], longest = FPS * 60 / BPM_RANGE[0];
  const maxLag = Math.min(n - 2, Math.ceil(longest * 4) + 2);
  const ac = new Float64Array(maxLag + 2);
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += (onset[i] - mean) * (onset[i - lag] - mean);
    ac[lag] = s / (n - lag);
  }
  // Every interval the track repeats at, to a fraction of a slice.
  const peaks = [];
  for (let lag = 5; lag <= maxLag; lag++) {
    if (ac[lag] > ac[lag - 1] && ac[lag] >= ac[lag + 1] && ac[lag] > 0) {
      const bend = ac[lag - 1] - 2 * ac[lag] + ac[lag + 1];
      peaks.push({ lag: lag + (bend ? 0.5 * (ac[lag - 1] - ac[lag + 1]) / bend : 0), strength: ac[lag] });
    }
  }
  if (!peaks.length) return [(shortest + longest) / 2];
  const top = Math.max(...peaks.map((p) => p.strength));
  // The shortest pulse: the first strong one. Then tighten it against all its
  // multiples, which pins it down far better than one peak can.
  const first = peaks.find((p) => p.strength >= 0.5 * top).lag;
  let num = 0, den = 0;
  for (const p of peaks) {
    const k = Math.round(p.lag / first);
    if (k >= 1 && Math.abs(p.lag / first - k) < 0.2 && p.strength >= 0.4 * top) { num += p.lag * k * p.strength; den += k * k * p.strength; }
  }
  const pulse = den > 0 ? num / den : first;
  const fit = (period) => {
    while (period < shortest) period *= 2;
    while (period >= longest) period /= 2;
    return period;
  };
  const twos = fit(pulse), threes = fit(pulse * 3);
  return Math.abs(twos - threes) / twos < 0.03 ? [twos] : [twos, threes];
}

// How well a run of beats sits on the music: how much more new sound there is
// on the beats than on average, marked down for beats the tracker had to pull
// off the grid to find any.
function gridScore(onset, beats, period) {
  if (beats.length < 4) return 0;
  let mean = 0, on = 0, off = 0;
  for (let i = 0; i < onset.length; i++) mean += onset[i];
  mean /= onset.length;
  beats.forEach((t, i) => {
    let best = 0;
    for (let d = -1; d <= 1; d++) if (t + d >= 0 && t + d < onset.length) best = Math.max(best, onset[t + d]);
    on += best;
    if (i > 0 && Math.abs(t - beats[i - 1] - period) > 2.5) off += 1;
  });
  return mean > 0 ? (on / beats.length / mean) * (1 - off / (beats.length - 1)) : 0;
}

// Ellis's dynamic programming beat tracker: the run of beats that lands on the
// most new sound while keeping close to one period apart.
function trackBeats(onset, period) {
  const n = onset.length;
  let mean = 0, sq = 0;
  for (let i = 0; i < n; i++) mean += onset[i];
  mean /= Math.max(1, n);
  for (let i = 0; i < n; i++) sq += (onset[i] - mean) ** 2;
  const std = Math.sqrt(sq / Math.max(1, n)) || 1;

  // Smear each onset a little, so a beat a slice early or late still scores.
  const reach = Math.round(period);
  const bell = new Float64Array(reach * 2 + 1);
  for (let i = -reach; i <= reach; i++) bell[i + reach] = Math.exp(-0.5 * (i * 32 / period) ** 2);
  const local = new Float64Array(n);
  let localMax = 0;
  for (let t = 0; t < n; t++) {
    let s = 0;
    for (let i = Math.max(-reach, -t); i <= reach && t + i < n; i++) s += onset[t + i] / std * bell[i + reach];
    local[t] = s;
    if (s > localMax) localMax = s;
  }

  const from = Math.round(period * 2), to = Math.round(period / 2);
  const penalty = new Float64Array(from + 1);
  for (let gap = to; gap <= from; gap++) penalty[gap] = -TIGHTNESS * Math.log(gap / period) ** 2;
  const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
  let started = false;
  for (let t = 0; t < n; t++) {
    let bestPrev = -1, bestValue = -Infinity;
    for (let gap = to; gap <= from && t - gap >= 0; gap++) {
      const value = score[t - gap] + penalty[gap];
      if (value > bestValue) { bestValue = value; bestPrev = t - gap; }
    }
    if (!started && local[t] < 0.01 * localMax) { score[t] = local[t]; continue; }   // silence before the music
    started = true;
    score[t] = local[t] + (bestPrev >= 0 ? bestValue : 0);
    back[t] = bestPrev;
  }

  // The last beat: the latest peak that scores at least half the typical peak.
  const peaks = [];
  for (let t = 1; t < n - 1; t++) if (score[t] > score[t - 1] && score[t] >= score[t + 1]) peaks.push(t);
  if (!peaks.length) return [];
  const typical = percentile(peaks.map((t) => score[t]), 0.5);
  let last = peaks[peaks.length - 1];
  for (let i = peaks.length - 1; i >= 0; i--) if (score[peaks[i]] * 2 > typical) { last = peaks[i]; break; }
  const beats = [];
  for (let t = last; t >= 0; t = back[t]) beats.push(t);
  return beats.reverse();
}

// Where each beat sits in its bar: 0 for the first beat, then 1, 2, 3. A bar
// usually opens with something new that stays: a chord, a bass note, a crash.
// So average the sound over each beat, see how much each one brings in that
// the beat before it didn't have, and find the count of four that puts its
// "one" on the beats that bring in the most. (How hard a beat hits is no use
// here: the kick lands just as hard on all four.) The count normally just
// runs 0 1 2 3 0 1 2 3, but it may slip when the music makes it worth it:
// a bar of three, or a beat the tracker dropped. BAR_SLIP is what a slip costs.
function barPlaces(beats, db, floor) {
  const n = beats.length;
  const fresh = new Float64Array(n);
  let before = null, total = 0;
  for (let i = 0; i + 1 < n; i++) {
    const from = beats[i], to = Math.max(from + 1, beats[i + 1]);
    const held = new Float64Array(BANDS);
    for (let t = from; t < to; t++) for (let b = 0; b < BANDS; b++) held[b] += Math.max(floor, db[t * BANDS + b]);
    for (let b = 0; b < BANDS; b++) held[b] /= to - from;
    if (before) for (let b = 0; b < BANDS; b++) if (held[b] > before[b]) fresh[i] += held[b] - before[b];
    total += fresh[i];
    before = held;
  }
  const typical = total / Math.max(1, n - 2) || 1;

  // The best-scoring count, by dynamic programming over (beat, place in bar).
  const back = new Uint8Array(n * 4);
  let score = new Float64Array(4);
  for (let i = 1; i < n; i++) {
    const next = new Float64Array(4);
    for (let place = 0; place < 4; place++) {
      let best = -Infinity;
      for (let was = 0; was < 4; was++) {
        const value = score[was] - ((was + 1) % 4 === place ? 0 : BAR_SLIP);
        if (value > best) { best = value; back[i * 4 + place] = was; }
      }
      next[place] = best + (place === 0 ? fresh[i] / typical : 0);
    }
    score = next;
  }
  const places = new Uint8Array(n);
  let place = score.indexOf(Math.max(...score));
  for (let i = n - 1; i >= 0; i--) { places[i] = place; place = back[i * 4 + place]; }
  return places;
}



// How much is going on, 0 to 9, every ENERGY_STEP seconds: loudness and how
// many new sounds there are, each measured against the rest of the same track.
function energyCurve(power, onset, seconds) {
  const points = Math.max(1, Math.ceil(seconds / ENERGY_STEP));
  const per = FPS * ENERGY_STEP;
  const loud = new Float64Array(points), busy = new Float64Array(points);
  for (let p = 0; p < points; p++) {
    // two seconds around the point, so a single drum hit doesn't count as a loud passage
    const a = Math.max(0, Math.floor((p - 3.5) * per)), b = Math.min(power.length, Math.ceil((p + 4.5) * per));
    let pw = 0, on = 0;
    for (let t = a; t < b; t++) { pw += power[t]; on += onset[t]; }
    const span = Math.max(1, b - a);
    loud[p] = 10 * Math.log10(pw / span + 1e-10);
    busy[p] = on / span;
  }
  const scale = (values, minSpread) => {
    const top = percentile(values, 0.95);
    const bottom = Math.min(percentile(values, 0.10), top - minSpread);
    return (v) => Math.max(0, Math.min(1, (v - bottom) / (top - bottom)));
  };
  const loudness = scale(loud, 9), activity = scale(busy, 1e-6);
  let out = "";
  for (let p = 0; p < points; p++) out += Math.round((0.6 * loudness(loud[p]) + 0.4 * activity(busy[p])) * 9);
  return out;
}

// pcm: mono samples at RATE, as a Float32Array. Returns
//   { len, bpm, bar, slips, beats, energy, lift }
// with len and beats in seconds, bar the index of the first beat that starts a
// bar, slips the beats where the count of four breaks (as [index, place in
// bar]), energy a string of digits, and lift how much more new sound there is
// on the beats than anywhere else (1 would be a grid laid down at random).
export function analyse(pcm) {
  const seconds = pcm.length / RATE;
  const { count, onset, power, db, floor } = slices(pcm);
  if (count < FPS * 4) return { len: seconds, bpm: 0, bar: 0, slips: [], beats: [], energy: "0", lift: 0 };
  let frames = [], best = -1;
  for (const period of beatCandidates(onset)) {
    const run = trackBeats(onset, period);
    const score = gridScore(onset, run, period);
    if (score > best) { best = score; frames = run; }
  }
  if (frames.length < 4) return { len: seconds, bpm: 0, bar: 0, slips: [], beats: [], energy: energyCurve(power, onset, seconds), lift: 0 };

  // Carry the grid out to both ends of the file, where the tracker gives up
  // (a quiet intro, a fade), so the pulse never just stops.
  const typical = (frames[frames.length - 1] - frames[0]) / (frames.length - 1);
  const early = [], late = [];
  for (let t = frames[0] - typical; t > -typical / 2; t -= typical) early.unshift(Math.max(0, Math.round(t)));
  for (let t = frames[frames.length - 1] + typical; t < count; t += typical) late.push(Math.round(t));
  // ...and the count of four with it.
  const tracked = barPlaces(frames, db, floor);
  const places = [];
  early.forEach((t, i) => places.push((tracked[0] - (early.length - i) + 4 * early.length) % 4));
  tracked.forEach((place) => places.push(place));
  late.forEach((t, i) => places.push((tracked[tracked.length - 1] + i + 1) % 4));
  frames = early.concat(frames, late);
  const bar = (4 - places[0]) % 4;
  const slips = [];
  for (let i = 1; i < places.length; i++) if (places[i] !== (places[i - 1] + 1) % 4) slips.push([i, places[i]]);

  let on = 0, all = 0, near = 0;
  const marked = new Uint8Array(count);
  for (const t of frames) for (let d = -2; d <= 2; d++) if (t + d >= 0 && t + d < count) marked[t + d] = 1;
  for (let t = 0; t < count; t++) { all += onset[t]; if (marked[t]) { on += onset[t]; near += 1; } }

  // Noise, a drone or silence still gets a grid from the tracker. It just
  // doesn't land on anything, and no beats is the honest answer.
  const lift = all > 0 && near > 0 ? (on / all) / (near / count) : 0;
  if (lift < MIN_LIFT) return { len: seconds, bpm: 0, bar: 0, slips: [], beats: [], energy: energyCurve(power, onset, seconds), lift };

  const time = (t) => (t * HOP + FRAME / 2) / RATE + ONSET_LAG;
  return { len: seconds, bpm: 60 * FPS / typical, bar, slips, beats: frames.map(time), energy: energyCurve(power, onset, seconds), lift };
}

// What goes in glitchpong-beats.js for one track: times in hundredths of a
// second, beats as the first one and then the gap to each next one.
export function pack(result) {
  const cs = result.beats.map((s) => Math.round(s * 100));
  const packed = {
    len: Math.round(result.len * 100) / 100,
    bpm: Math.round(result.bpm * 10) / 10,
    bar: result.bar,
    first: cs.length ? cs[0] : 0,
    gaps: cs.slice(1).map((t, i) => t - cs[i]),
    energy: result.energy
  };
  if (result.slips && result.slips.length) packed.slips = result.slips;
  return packed;
}
