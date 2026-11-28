// ═══════════════════════════════════════════════════════════════════════════
// DEFRAG — sound
//
// Music is streamed, one recording at a time, from the files Glitch Pong
// already ships: each sector is one of its arenas and plays that arena's track
// (the same ones Signal Lost plays for the same ten).
// DO NOT BLINK plays while THE EYE is looking. Sound effects are
// synthesized. The countdown voice is Glitch Pong's.
// ═══════════════════════════════════════════════════════════════════════════

import { createSampler } from '../../glitchcade-kit.js?v=kit-3';

const M = '../sounds/music/';
// by the sector's rule (see SECTORS in js/rules.js)
export const MUSIC = {
  standard: [M + 'in_game_music1.mp3', M + 'in_game_music2.mp3'],
  overflow: [M + 'in_game_music3.mp3', M + 'in_game_music4.mp3'],
  panic: [M + 'panic_music1.mp3'],
  coolant: [M + 'coolant_music1.mp3'],
  portal: [M + 'construct_music1.mp3', M + 'construct_music2.mp3'],
  leak: [M + 'leak_music1.mp3'],
  echo: [M + 'echo_music1.mp3'],
  defrag: [M + 'matrix_music1.mp3', M + 'matrix_music2.mp3'],
  train: [M + 'train_music1.mp3'],
  lair: [M + 'lair_music1.mp3'],
  menu: [M + 'matrix_music3.mp3', M + 'in_game_music2.mp3'],
  eye: ['../breakpoint/sounds/music/do-not-blink-1.mp3', '../breakpoint/sounds/music/do-not-blink-2.mp3']
};
const CLIPS = { 3: '../sounds/sfx/3.mp3', 2: '../sounds/sfx/2.mp3', 1: '../sounds/sfx/1.mp3', GO: '../sounds/sfx/GO.mp3' };

export function createAudio() {
  let ctx = null, master = null, musicGain = null, sfxGain = null, filter = null;
  let el = null, theme = null, wanted = null, take = {}, volume = 0.7, muted = false;
  const clips = {};
  const failed = new Set();
  let sampler = null;
  // Glitch Pong's recorded effects, for the moments every cabinet shares.
  // [sample, volume, layer]: with layer the synthesized sound plays too.
  const RECORDED = {
    hover: ['hover', 0.22], start: ['start', 0.55], over: ['over', 0.7],
    glitch: ['glitch', 0.45], teleport: ['teleport', 0.5], step: ['dash', 0.5], ready: ['ready', 0.4],
    near: ['near', 0.5], critical: ['critical', 0.55], sector: ['score', 0.6],
    quad: ['combo', 0.55, true], restored: ['crowd', 0.35, true]
  };

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.5;
    filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 18000;
    filter.connect(musicGain); musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9; sfxGain.connect(master);
    el = new Audio();
    el.preload = 'none';
    el.preservesPitch = false;
    try { ctx.createMediaElementSource(el).connect(filter); } catch (e) {}
    el.addEventListener('ended', () => { if (theme) { take[theme] = (take[theme] || 0) + 1; load(); } });
    el.addEventListener('error', () => { if (el.error && theme) { failed.add(el.src); take[theme] = (take[theme] || 0) + 1; if (failed.size < 12) load(); } });
    sampler = createSampler(ctx, sfxGain);
    sampler.preload(Object.values(RECORDED).map((r) => r[0]));
    for (const [k, url] of Object.entries(CLIPS)) {
      fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); })
        .then((buf) => ctx.decodeAudioData(buf)).then((b) => { clips[k] = b; }).catch(() => {});
    }
    if (wanted) music(wanted);
  }

  function load() {
    if (!el || !theme) return;
    const list = MUSIC[theme];
    el.src = list[(take[theme] || 0) % list.length];
    el.play().catch(() => {});
  }
  // a sector's rule, 'menu', 'eye', or null for silence
  function music(key) {
    wanted = key;
    if (!ctx) return;
    if (key === theme) { if (key && el.paused) el.play().catch(() => {}); return; }
    theme = key;
    if (!key) { el.pause(); return; }
    load();
  }
  function pauseMusic(on) {
    if (!el || !theme) return;
    if (on) el.pause(); else el.play().catch(() => {});
  }
  // The recording bends with the game: duller while paused or while the
  // preview is static, a little faster at Critical Heat.
  function bend(rate, cutoff) {
    if (!el || !ctx) return;
    try { el.playbackRate = rate; } catch (e) {}
    filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.2);
  }

  function tone(freq, dur, o = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (o.when || 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.15, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(sfxGain);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  function noise(dur, o = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (o.when || 0);
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass'; f.frequency.value = o.freq || 1200;
    g.gain.value = o.vol || 0.2;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t0);
  }

  const SFX = {
    click: () => tone(520, 0.05, { vol: 0.1 }),
    move: () => tone(240, 0.025, { type: 'square', vol: 0.035 }),
    rotate: () => tone(420, 0.04, { type: 'triangle', vol: 0.06 }),
    land: () => { noise(0.06, { freq: 700, vol: 0.12, type: 'lowpass' }); tone(110, 0.06, { vol: 0.08 }); },
    hard: (rows = 0) => { noise(0.1, { freq: 500 + rows * 40, vol: 0.18, type: 'lowpass' }); tone(160, 0.1, { to: 70, vol: 0.12 }); },
    hold: () => { tone(330, 0.06, { type: 'triangle', vol: 0.08 }); tone(494, 0.08, { type: 'triangle', vol: 0.08, when: 0.05 }); },
    // a clear: one note a row, higher with the combo
    clear: (n = 1, combo = 0) => {
      const base = 392 * Math.pow(1.06, Math.min(combo, 12));
      for (let i = 0; i < n; i++) tone(base * Math.pow(1.26, i), 0.14, { type: 'triangle', vol: 0.16, when: i * 0.06 });
    },
    quad: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, { type: 'square', vol: 0.12, when: i * 0.06 })); noise(0.3, { freq: 5000, vol: 0.12, type: 'highpass' }); },
    step: () => { noise(0.16, { freq: 2400, vol: 0.2 }); tone(300, 0.16, { to: 900, type: 'sawtooth', vol: 0.1 }); },
    quantum: () => tone(1320, 0.03, { type: 'sine', vol: 0.06 }),
    power: () => { tone(660, 0.1, { type: 'triangle', vol: 0.18 }); tone(990, 0.2, { type: 'triangle', vol: 0.18, when: 0.1 }); },
    shield: () => { tone(200, 0.12, { vol: 0.2 }); tone(800, 0.25, { type: 'triangle', vol: 0.2, when: 0.08 }); },
    topout: () => { noise(0.7, { freq: 600, vol: 0.4, type: 'lowpass' }); tone(400, 0.8, { to: 40, type: 'sawtooth', vol: 0.22 }); },
    warn: () => { tone(180, 0.12, { vol: 0.14 }); tone(180, 0.12, { vol: 0.14, when: 0.2 }); },
    glitch: () => { noise(0.2, { freq: 3000, vol: 0.18, type: 'bandpass' }); tone(80 + Math.random() * 600, 0.12, { type: 'sawtooth', vol: 0.08 }); },
    corrupt: () => { tone(140, 0.2, { to: 70, type: 'sawtooth', vol: 0.12 }); noise(0.15, { freq: 900, vol: 0.12 }); },
    fire: () => { noise(0.35, { freq: 1200, vol: 0.35 }); tone(900, 0.35, { to: 120, type: 'sawtooth', vol: 0.2 }); },
    block: () => { tone(880, 0.08, { type: 'triangle', vol: 0.2 }); tone(1320, 0.14, { type: 'triangle', vol: 0.16, when: 0.05 }); },
    train: () => { noise(0.8, { freq: 300, vol: 0.4, type: 'lowpass' }); tone(110, 0.8, { type: 'square', vol: 0.15 }); },
    junk: () => { noise(0.3, { freq: 220, vol: 0.3, type: 'lowpass' }); tone(70, 0.3, { type: 'square', vol: 0.14 }); },
    cascade: () => { [784, 659, 523, 392].forEach((f, i) => tone(f, 0.1, { type: 'triangle', vol: 0.12, when: i * 0.05 })); },
    eye: () => { tone(110, 0.9, { type: 'sine', vol: 0.3 }); tone(116, 0.9, { type: 'sine', vol: 0.25 }); },
    sector: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.18, when: i * 0.09 })); },
    restored: () => { [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.2, when: i * 0.12 })); },
    hover: () => tone(880, 0.025, { type: 'triangle', vol: 0.03 }),
    start: () => { tone(330, 0.1, { type: 'triangle', vol: 0.14 }); tone(660, 0.18, { type: 'triangle', vol: 0.14, when: 0.08 }); },
    teleport: () => { tone(1200, 0.12, { to: 300, type: 'sine', vol: 0.12 }); noise(0.1, { freq: 4000, vol: 0.08, type: 'highpass' }); },
    ready: () => tone(1046, 0.08, { type: 'triangle', vol: 0.08 }),
    near: () => tone(740, 0.12, { to: 980, type: 'triangle', vol: 0.12 }),
    critical: () => { tone(220, 0.4, { to: 440, type: 'sawtooth', vol: 0.14 }); },
    extra: () => { tone(660, 0.1, { type: 'triangle', vol: 0.18 }); tone(990, 0.2, { type: 'triangle', vol: 0.18, when: 0.1 }); },
    over: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', vol: 0.16, when: i * 0.22 })); },
    // BAD SECTOR's terminal: one tick per few letters
    type: () => tone(1500 + Math.random() * 500, 0.012, { vol: 0.02 })
  };

  return {
    init,
    get ready() { return !!ctx; },
    sfx(name, ...args) {
      if (!ctx) return;
      const rec = RECORDED[name];
      const played = rec && sampler && sampler.play(rec[0], { vol: rec[1], fade: name === 'restored' ? 3 : 0 });
      if ((!played || (rec && rec[2])) && SFX[name]) SFX[name](...args);
    },
    countdown(key) {
      if (!ctx) return;
      const b = clips[key];
      if (b) {
        const src = ctx.createBufferSource(), g = ctx.createGain();
        g.gain.value = 0.85; src.buffer = b; src.connect(g); g.connect(sfxGain); src.start();
      } else if (key === 'GO') { tone(660, 0.12, { vol: 0.2 }); tone(990, 0.3, { vol: 0.2, when: 0.1 }); }
      else tone(440, 0.14, { vol: 0.2 });
    },
    music, pauseMusic, bend,
    setVolume(v) { volume = v; if (master && !muted) master.gain.value = v; },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : volume; }
  };
}
