"use strict";

// MUSIC SIGNAL — what the maps listen to.
//
// The game plays its songs through plain audio elements and can't hear them.
// scripts/make-beats.mjs listens ahead of time and writes glitchpong-beats.js:
// where every beat falls in every track. This file turns "the song is 73.2
// seconds in" into four numbers a map can draw with:
//
//   beat    1 on the beat, easing to 0 before the next one
//   bar     the same, but only on the first beat of each bar
//   energy  0 to 1: how much is going on in the song right now
//   count   which beat this is, for anything that alternates
//
// and says how far each map's own accent has joined in, which is a matter of
// Heat alone (joined).
//
// When there is nothing to follow (music off, or a track with no beat data) a
// clock that speeds up with Heat stands in, so the maps still move.
//
// Looks only. Nothing here may change where the ball goes: online, each player
// hears a different track. No page, no canvas and no audio either, so
// tests/music.test.mjs runs it under Node. See docs/music-reactive.md.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GlitchMusic = api;
})(typeof self !== "undefined" ? self : this, function () {
  const TUNING = {
    freeBpm: [104, 160],     // the stand-in clock's tempo at no Heat and at full Heat (BEAT DROP's range)
    freeEnergy: [0.35, 0.85],// ...and how much it says is going on
    barBeats: 4,             // beats in a bar
    attack: 0.1,             // the last part of a beat the pulse spends rising into the next
    snap: 0.12,              // the song's position may differ from ours by this many seconds before we jump to it
    follow: 0.1              // share of a smaller difference made up each frame
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mod = (a, n) => ((a % n) + n) % n;

  // 1 on the beat, falling away, then a short rise into the next beat so it
  // takes a couple of frames to come up rather than one.
  function fall(phase) { return Math.pow(1 - clamp(phase, 0, 1), 3); }
  function rise(phase) {
    const start = 1 - TUNING.attack;
    return phase > start ? Math.pow((clamp(phase, 0, 1) - start) / TUNING.attack, 2) : 0;
  }
  function pulse(phase) { return Math.max(fall(phase), rise(phase)); }

  // `index` is the beat just gone, `place` where it sits in its bar (0 is the
  // first beat) and `phase` how far we are towards the next.
  function signal(index, phase, place, energy, bpm, live) {
    return {
      beat: pulse(phase),
      bar: Math.max(place === 0 ? fall(phase) : 0, place === TUNING.barBeats - 1 ? rise(phase) : 0),
      phase, count: index, energy: clamp(energy, 0, 1), bpm, live
    };
  }

  // Unpacks one track's entry from glitchpong-beats.js. Kept per entry, so
  // calling it every frame costs nothing.
  const unpacked = new WeakMap();
  function track(entry, energyStep) {
    if (!entry || !Array.isArray(entry.gaps)) return null;
    let t = unpacked.get(entry);
    if (t) return t;
    const beats = new Float64Array(entry.gaps.length + 1);
    let at = entry.first;
    beats[0] = at / 100;
    for (let i = 0; i < entry.gaps.length; i++) { at += entry.gaps[i]; beats[i + 1] = at / 100; }
    // Where each beat sits in its bar: counting in fours from `bar`, except
    // where the track says the count slips (a short bar, a dropped beat).
    const places = new Uint8Array(beats.length);
    const slips = Array.isArray(entry.slips) ? entry.slips : [];
    let place = mod(-(entry.bar || 0), TUNING.barBeats), slip = 0;
    for (let i = 0; i < beats.length; i++) {
      if (slip < slips.length && slips[slip][0] === i) { place = mod(slips[slip][1], TUNING.barBeats); slip += 1; }
      places[i] = place;
      place = (place + 1) % TUNING.barBeats;
    }
    t = { len: entry.len, bpm: entry.bpm, beats, places, energy: entry.energy || "", step: energyStep || 0.25 };
    unpacked.set(entry, t);
    return t;
  }

  function energyAt(t, time) {
    const n = t.energy.length;
    if (!n) return 0.5;
    const pos = clamp(time / t.step, 0, n - 1), i = Math.floor(pos), j = Math.min(n - 1, i + 1);
    const a = t.energy.charCodeAt(i) - 48, b = t.energy.charCodeAt(j) - 48;
    return (a + (b - a) * (pos - i)) / 9;
  }

  // The signal `time` seconds into a track. The music loops, so time wraps.
  function at(t, time) {
    const period = 60 / t.bpm, beats = t.beats, last = beats.length - 1;
    if (t.len > 0) time = mod(time, t.len);
    let index, prev, next;
    if (time < beats[0]) {                       // before the first beat: carry the grid back
      const back = Math.ceil((beats[0] - time) / period);
      index = -back; prev = beats[0] - back * period; next = prev + period;
    } else if (time >= beats[last]) {            // after the last: carry it on
      const on = Math.floor((time - beats[last]) / period);
      index = last + on; prev = beats[last] + on * period; next = prev + period;
    } else {
      let lo = 0, hi = last;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (beats[mid] <= time) lo = mid; else hi = mid; }
      index = lo; prev = beats[lo]; next = beats[hi];
    }
    // Past either end the count of four carries on from the nearest real beat.
    const place = index < 0 ? t.places[0] + index : index > last ? t.places[last] + index - last : t.places[index];
    return signal(index, clamp((time - prev) / (next - prev), 0, 1), mod(place, TUNING.barBeats), energyAt(t, time), t.bpm, true);
  }

  // An audio element reports where it is in steps, and a little late. This
  // keeps a position that moves smoothly between reports. state: { time: null }.
  function follow(state, reported, dt, rate) {
    const guess = state.time == null ? reported : state.time + dt * (rate || 1);
    state.time = Math.abs(reported - guess) > TUNING.snap ? reported : guess + (reported - guess) * TUNING.follow;
    return state.time;
  }

  function freeBpm(heat) {
    return TUNING.freeBpm[0] + (TUNING.freeBpm[1] - TUNING.freeBpm[0]) * clamp(heat, 0, 1);
  }

  // The stand-in clock. state: { phase: 0 }, counted in beats.
  function free(state, heat, dt) {
    const bpm = freeBpm(heat);
    state.phase += bpm / 60 * dt;
    const energy = TUNING.freeEnergy[0] + (TUNING.freeEnergy[1] - TUNING.freeEnergy[0]) * clamp(heat, 0, 1);
    const index = Math.floor(state.phase);
    return signal(index, state.phase - index, mod(index, TUNING.barBeats), energy, bpm, false);
  }

  // For a map that keeps its own beat (BEAT DROP): `phase` counted in beats.
  function fromPhase(phase, bpm, energy) {
    const index = Math.floor(phase);
    return signal(index, phase - index, mod(index, TUNING.barBeats), energy, bpm, true);
  }

  const quiet = () => ({ beat: 0, bar: 0, phase: 0, count: 0, energy: 0, bpm: 0, live: false });

  // How far a map's own accent has joined in: nothing up to `from` Heat, all
  // of it from `full`, eased between the two.
  function joined(heat, from, full) {
    const x = clamp((heat - from) / Math.max(1e-6, full - from), 0, 1);
    return x * x * (3 - 2 * x);
  }

  // Which beat the pulse is for: the one just gone, or the next one once the
  // pulse has started rising into it. Anything that takes turns (left lamp,
  // right lamp) counts with this, so the turn changes while the light is down.
  function pulsed(s) {
    return s.count + (s.phase > 1 - TUNING.attack ? 1 : 0);
  }

  return { TUNING, pulse, track, at, follow, free, freeBpm, fromPhase, quiet, joined, pulsed };
});
