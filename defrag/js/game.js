// ═══════════════════════════════════════════════════════════════════════════
// DEFRAG — the page: drawing, sound, controls, menus, and the two voices.
//
// js/rules.js decides everything that happens in a run and hands back a list
// of events; this file turns the run into a picture and the events into
// sound, sparks, coins and things BAD SECTOR says. Nothing in here changes
// the rules, so what the tests measure is what you play.
// ═══════════════════════════════════════════════════════════════════════════
import {
  TUNE, COLS, HIDDEN, COLORS, CODE, SHAPES, TOUCH_MODES, sectorSpec, linesFor,
  createRun, step, botInput, continueRun, heatMultiplier, pieceCells, ghostY, runRecap, recordRun, kindOfCode,
  ACHIEVEMENTS, achievementStats, recordRestore, bestKey, UPGRADES, UPGRADE_TREE, runReward, levelTitle
} from './rules.js';
import { createAchievements, createTutor, mountKit, achievementStore, difficultyOf, levelFromXp, ranksOf, buyUpgrade, drawCountdown } from '../../glitchcade-kit.js?v=kit-3';
import { BAD_LINES, BALL_LINES, EXIT_FLICKER, AWAY_TITLE, pick } from './voice.js';
import { Wallet, Save, Cabinet, Look, otherCabinets } from './wallet.js';
import { createAudio } from './audio.js';
import { TAU, roundRect, light, tube, glass, comet, sparks, brackets, createBloom, seeded } from './neon.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const wrap = $('wrap');
const stage = $('stage');
const IS_TOUCH = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
document.body.classList.toggle('touch', IS_TOUCH);

// glitchcade-power.js is shared with the arcade; the stub keeps this page
// working when it is opened on its own without it.
const Power = window.GlitchPower || {
  saving: false, state: 'off', batterySaver: false, setBatterySaver() { return false; }, onChange() {},
  createPacer: () => ({ due: () => true, reset() {} }), fpsFor: () => Infinity
};
const audio = createAudio();
const save = Save.data;
if (Save.fresh && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) save.fx = false;
const fxFull = () => save.fx;

// ── difficulty, achievements and the guided first run (glitchcade-kit.js) ──
const kit = mountKit({ screens: stage, stage, sfx: () => { audio.init(); audio.sfx('click'); }, hover: () => audio.sfx('hover') });
const ach = createAchievements('defrag', ACHIEVEMENTS, {
  store: achievementStore,
  // an unlock pays into the wallet, and counts as coins this cabinet paid
  pay: (n) => { if (n > 0) { Wallet.award(n); save.coins += n; Save.write(); } }
});
ach.onUnlock((a) => {
  kit.achievementToast(a, ach.coinsFor(a));
  audio.sfx('extra');
  Bad.say('achievement', { ach: a.name }, { chance: 0.6 });
});
let achT = 0;
function checkAchievements() {
  if (!run || view !== run) return;
  ach.check(achievementStats(save, mode === 'over' ? null : run));
}
// The lesson: one step at a time, each up until it has been done. `lesson`
// is what it counts while it runs.
const TUTOR_STEPS = [
  { id: 'move', text: 'Move the piece with ← → (or A D). Hold a key to keep it moving.', touch: '◀ ▶ move the piece. Hold one to keep it moving.',
    done: (e) => e.moves >= 3 },
  { id: 'turn', text: 'Turn it with ↑ (or X). Z turns it the other way.', touch: '⟳ turns the piece.', done: (e) => e.turns >= 2 },
  { id: 'drop', text: 'SPACE drops it straight down onto the dotted outline: where it will land. Hold ↓ to drop it faster.',
    touch: 'DROP sends it straight down onto the dotted outline. Hold SOFT to drop it faster.', done: (e) => e.drops >= 2 || e.locks >= 4 },
  { id: 'clear', text: 'Fill a row from wall to wall and it clears. Clear 9 rows to finish the sector.', when: (e) => e.drops >= 2 || e.locks >= 4,
    done: (e, shown) => e.lines >= 1 && shown >= 2 },
  { id: 'hold', text: 'C puts the falling piece in HOLD for later, and brings it back when you press it again. Once per piece.',
    touch: 'HOLD puts the falling piece aside for later. Press it again to bring it back. Once per piece.',
    when: (e) => e.lines >= 1, done: (e, shown) => e.holds >= 1 || shown >= 10 },
  { id: 'step', text: 'SHIFT is the glitch step: one or two columns sideways, through anything in the way. Then 8 seconds to charge.',
    touch: 'STEP is the glitch step: one or two columns sideways, through anything in the way. Then 8 seconds to charge.',
    when: (e) => e.lines >= 1, done: (e, shown) => e.steps >= 1 || shown >= 10 },
  { id: 'heat', text: 'Clearing rows builds HEAT, the bar at the bottom. It multiplies your score, and past 25% the drive starts to glitch.',
    when: (e) => e.heat >= 8, done: (e, shown) => shown >= 8 },
  { id: 'glitch', text: 'A glitch is coming. Every glitch is shown first, where it will happen. Keep your piece out of its way.',
    when: (e) => e.warned, done: (e, shown) => shown >= 6 },
  { id: 'play', text: 'Clear the sector. BAD SECTOR is watching.', filler: true, done: () => false }
];
let tutor = null;
const lesson = { moves: 0, turns: 0, drops: 0, locks: 0, lines: 0, holds: 0, steps: 0, heat: 0, warned: false };
function endTutor() {
  if (!tutor) return;
  tutor = null;
  save.tutorialDone = true;
  Save.write();
  kit.tutor(null);
  document.body.classList.remove('tutoring');
}

// ── colours (the Glitch Pong set) ──
const C = { cyan: '#71efff', pink: '#ff58d9', purple: '#9a5dff', amber: '#ffd27a', red: '#ff4d6d', green: '#50fa7b', text: '#eef7ff', void: '#03040a' };
// each sector is one of Glitch Pong's arenas, and its well takes that arena's colour
const TINT = {
  standard: C.cyan, overflow: C.green, panic: '#ff7a8a', coolant: '#cfe8ff', portal: C.purple,
  leak: C.amber, echo: C.pink, defrag: C.green, train: '#ff9a3d', lair: C.purple
};
const GLITCHED = { [CODE.CORRUPT]: C.pink, [CODE.BAD]: '#8c93a8', [CODE.CRACKED]: '#6b7184', [CODE.JUNK]: '#5a4a8a' };
const POWER = { shield: { col: C.cyan, mark: 'S', name: 'PHASE SHIELD' }, strike: { col: C.amber, mark: 'P', name: 'POWER STRIKE' }, split: { col: '#ffffff', mark: '÷', name: 'SPLIT' } };
const CS = 30;                        // a cell, in pixels at the design size

// ── the Eye's sprites: Glitch Pong's ──
const eyeImg = {};
for (const [k, src] of Object.entries({
  neutral: '../assets/boss_eye_neutral.png', left: '../assets/boss_eye_left.png', right: '../assets/boss_eye_right.png'
})) { const im = new Image(); im.src = src; eyeImg[k] = im; }
const ready = (im) => im && im.complete && im.naturalWidth > 0;

// ═══════════════════════════════════════════════════════════════════════════
// LAYOUT — one design size per orientation, scaled to the window
// ═══════════════════════════════════════════════════════════════════════════
let LW = 960, LH = 704, cx = 480, ox = 0, oyTop = 0, wellBottom = 0, ratio = 1, glowK = 1, scale = 1, portrait = false;
const dark = document.createElement('canvas');
const dctx = dark.getContext('2d');

function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  portrait = vh > vw * 1.08;
  document.body.classList.toggle('portrait', portrait);
  LW = portrait ? 640 : 960;
  LH = portrait ? 900 : 704;
  cx = LW / 2;
  wellBottom = portrait ? 662 : 664;
  ox = cx - (COLS * CS) / 2;
  wrap.style.width = (LW + 20) + 'px';
  canvas.style.aspectRatio = `${LW} / ${LH}`;
  wrap.style.transform = 'none';
  const buttons = IS_TOUCH && save.touch === 'buttons';
  document.body.classList.toggle('touch-gestures', IS_TOUCH && save.touch === 'gestures');
  // a phone held upright has height to spare: the screen grows downward and the buttons sit under the well
  if (portrait && buttons) {
    const chrome = wrap.offsetHeight - canvas.offsetHeight;
    LH = Math.max(940, Math.min(1080, Math.floor(wrap.offsetWidth * vh / vw) - chrome));
    canvas.style.aspectRatio = `${LW} / ${LH}`;
  }
  scale = Math.min(vw / wrap.offsetWidth, vh / wrap.offsetHeight, IS_TOUCH ? 3 : 1.7) * 0.985;
  wrap.style.transform = `scale(${scale})`;
  // the touch buttons: under the well when upright, out beside the cabinet on a phone on its side
  let tb = portrait ? Math.max(78, Math.min(104, (LH - wellBottom - 120) / 2.4)) : 84, padX = 18, padY = 16;
  if (IS_TOUCH && !portrait) {
    const r = stage.getBoundingClientRect(), real = Math.max(52, Math.min(78, vh * 0.17));
    tb = real / scale;
    const need = real * 2 + real * 0.14 + 16;
    if (r.left >= need) { padX = ((r.left - need) / 2 + 8 - r.left) / scale; padY = (r.bottom - (vh - 12)) / scale; }
    else padX = (8 - r.left) / scale;
  }
  stage.style.setProperty('--tb', tb + 'px');
  stage.style.setProperty('--pad-x', padX + 'px');
  stage.style.setProperty('--pad-y', padY + 'px');
  stage.style.setProperty('--line-y', (wellBottom + 14) + 'px');
  const dpr = Math.min(window.devicePixelRatio || 1, Power.saving ? 1 : 2);
  ratio = Math.max(0.5, Math.min(3, scale * dpr));
  canvas.width = Math.round(LW * ratio);
  canvas.height = Math.round(LH * ratio);
  dark.width = Math.round(LW / 2); dark.height = Math.round(LH / 2);
  glowK = Power.saving ? 0.3 : IS_TOUCH ? 0.7 : 1;
  stillFor = '';
  document.body.classList.toggle('saver', Power.saving);
}
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', layout);
Power.onChange(() => { layout(); refreshSettings(); });

const glow = (color, blur) => { ctx.shadowColor = color; ctx.shadowBlur = blur * glowK; };
const noGlow = () => { ctx.shadowBlur = 0; };
const rgba = (hex, a) => { const n = parseInt(hex.slice(1, 7), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
// where row y of the well (counting the hidden ones) is drawn
const oyOf = (s) => wellBottom - s.rows * CS;
const cellX = (x) => ox + x * CS;
const cellY = (s, y) => oyOf(s) + (y - HIDDEN) * CS;

// ═══════════════════════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════════════════════
const STEP = 1 / 120;
let mode = 'menu';                 // menu | play | pause | won | over
let run = null;                    // your run
let attract = createRun();         // the bot's, behind the menu
let view = attract;                // the one being drawn
const input = { actions: [], soft: false, kind: IS_TOUCH ? 'touch' : 'key' };
// held directions, with the delay and the repeat a falling-block game is played with
const held = { left: false, right: false, t: 0, dir: 0, rep: 0, last: 1 };
const DAS = 0.17, ARR = 0.05;
let botHold = { actions: [] }, botTick = 0;
let acc = 0, last = performance.now(), clock = 0;
let pausedAt = 0, pauseNagged = false, awayAt = 0, autoPaused = false, menuT = 0, menuSaid = 0;
let settingsFrom = 'scrMenu';

function newFx() {
  return { parts: [], floats: [], trail: [], shake: 0, glitch: 0, flash: 0, banner: null, bubble: null, count: 0, rows: [], drops: [], shots: [], head: null, jam: 0 };
}
let fx = newFx();

// ═══════════════════════════════════════════════════════════════════════════
// THE TWO VOICES
// ═══════════════════════════════════════════════════════════════════════════
// What the game knows right now: BAD SECTOR's lines are picked and filled from this.
function context(extra) {
  const s = run;
  const live = s && mode !== 'over';
  return Object.assign({
    runs: save.runs, next: save.runs + 1,
    topOuts: save.topOuts + (live ? s.stats.topOuts : 0),
    quads: save.quads + (live ? s.stats.quads : 0),
    best: save.best, restored: save.restored, coins: Wallet.get().coins, hour: new Date().getHours(),
    input: input.kind, cabinet: Cabinet.active,
    sector: s ? s.n : 1, backups: s ? s.backups : 0, away: 0, name: ''
  }, otherCabinets(), extra);
}

const Bad = {
  el: $('nullLine'), text: $('nullText'),
  line: '', shown: 0, hold: 0, next: null, used: new Set(),
  // force: say it now, over whatever is on the line. chance: say it only sometimes.
  say(event, extra, o = {}) {
    if (!save.talk && event !== 'talkOff') return;
    if (o.chance !== undefined && Math.random() > o.chance) return;
    const line = pick(BAD_LINES, event, context(extra), Math.random, this.used);
    if (!line) return;
    if (o.force || !this.line) this.start(line);
    else this.next = line;            // one line waits; anything more is dropped
  },
  start(line) {
    this.line = line; this.shown = 0; this.next = null;
    this.hold = 2.4 + line.length * 0.035;
    this.el.classList.add('on');
  },
  clear() { this.line = ''; this.next = null; this.el.classList.remove('on'); },
  update(dt) {
    if (!this.line) return;
    if (this.shown < this.line.length) {
      const before = Math.floor(this.shown);
      this.shown = Math.min(this.line.length, this.shown + dt * 46);
      if (Math.floor(this.shown / 3) !== Math.floor(before / 3)) audio.sfx('type');
      this.text.textContent = this.line.slice(0, Math.floor(this.shown));
      return;
    }
    this.hold -= dt;
    if (this.hold <= 0) {
      if (this.next) this.start(this.next);
      else this.clear();
    }
  }
};

// the read head's lines: small, lower case, next to it
const ballUsed = new Set();
function ballSay(event, chance = 1) {
  if (!save.moods || view !== run || Math.random() > chance) return;
  const line = pick(BALL_LINES, event, {}, Math.random, ballUsed);
  if (line) fx.bubble = { text: line, t: 2.6 };
}

// ═══════════════════════════════════════════════════════════════════════════
// EVENTS — what the rules said happened, turned into everything you notice
// ═══════════════════════════════════════════════════════════════════════════
function burst(x, y, color, n, speed = 140, life = 0.6) {
  if (Power.saving) n = Math.ceil(n / 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
    fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.5), max: life, color, size: 2 + Math.random() * 3 });
  }
  if (n >= 10) fx.parts.push({ x, y, vx: 0, vy: 0, life: life * 0.7, max: life * 0.7, color, size: 0, ring: 12 + speed * 0.16 });
}
function float(x, y, text, color, size = 18) { fx.floats.push({ x, y, text, color, size, life: 0.9 }); }
function banner(title, sub, line, dur) { fx.banner = { title, sub, line, t: dur, dur }; }
const pad2 = (n) => String(n).padStart(2, '0');
const wellMidY = (s) => (oyOf(s) + wellBottom) / 2;

function handle(s, live) {
  for (const e of s.events) onEvent(s, e, live);
  s.events.length = 0;
}

function onEvent(s, e, live) {
  const snd = (name, ...a) => { if (live) audio.sfx(name, ...a); };
  switch (e.type) {
    case 'sector': {
      fx.count = 0; fx.rows = []; fx.drops = []; fx.shots = []; fx.head = null;
      banner(`SECTOR ${pad2(e.n)}`, e.name, sectorSpec(e.n).line + `   ·   CLEAR ${e.lines} ROWS`, TUNE.INTRO);
      stillFor = '';
      if (!live) break;
      audio.music(e.rule);
      if (e.n === 1) { Bad.say('runStart', null, { force: true }); ballSay('runStart', 0.7); }
      else Bad.say('sector_' + e.rule, null, { force: true });
      break;
    }
    case 'go': if (live) { audio.countdown('GO'); fx.go = 0.7; } break;
    case 'move': snd('move'); if (live) lesson.moves++; break;
    case 'rotate': snd('rotate'); if (live) lesson.turns++; break;
    case 'hold': snd('hold'); if (live) lesson.holds++; break;
    case 'slide': snd('move'); float(cellX(s.piece ? s.piece.x + 1 : 5), wellMidY(s), 'ICE', '#cfe8ff', 14); break;
    case 'quantumFlip': snd('quantum'); break;
    case 'hardDrop': {
      snd('hard', e.rows);
      if (live) lesson.drops++;
      if (e.rows > 1) {
        // a streak down the columns it fell through
        const xs = [...new Set(e.cells.map(([x]) => x))];
        const bottom = Math.max(...e.cells.map(([, y]) => y));
        fx.drops.push({ xs, y0: cellY(s, bottom - e.rows - 1), y1: cellY(s, bottom + 1), col: COLORS[e.k], t: 0.25 });
      }
      fx.shake = Math.max(fx.shake, 0.08);
      break;
    }
    case 'lock': if (!fx.drops.length) snd('land'); if (live) lesson.locks++; break;
    case 'step':
      snd('step');
      if (live) lesson.steps++;
      fx.glitch = Math.max(fx.glitch, 0.12);
      if (live) { Bad.say('step', null, { chance: 0.25 }); ballSay('step', 0.3); }
      break;
    case 'clear':
      // the rows flash white where they were
      for (const y of e.rows) fx.rows.push({ y: cellY(s, y), t: 0.35, cracked: e.cracked.includes(y) });
      break;
    case 'cleared': {
      const y = cellY(s, HIDDEN) + 60;
      if (live) lesson.lines += e.n;
      if (e.quad) {
        snd('quad');
        float(cx, wellMidY(s) - 40, e.b2b ? 'BACK-TO-BACK FULL DEFRAG' : 'FULL DEFRAG', C.cyan, e.b2b ? 30 : 34);
        fx.flash = 0.18; fx.shake = Math.max(fx.shake, 0.35);
        if (live) { Bad.say('fullDefrag', null, { chance: 0.6 }); ballSay('fullDefrag', 0.6); }
      } else snd('clear', e.n, e.combo);
      float(cx, wellMidY(s), '+' + e.pts.toLocaleString('en-US'), C.text, 22);
      if (e.combo > 0) float(cx, wellMidY(s) + 30, `COMBO ${e.combo}`, C.pink, 16);
      if (e.close) { float(cx, y, 'CLOSE CALL', C.amber, 18); snd('near'); if (live) Bad.say('closeCall', null, { chance: 0.25 }); }
      if (e.quarantine) {
        float(cx, wellMidY(s) + 58, `QUARANTINE ×${e.quarantine}`, C.pink, 17);
        if (live) { Bad.say('quarantine', null, { chance: 0.5 }); ballSay('quarantine', 0.4); }
      }
      if (e.cascade) float(cx, wellMidY(s) - 70, 'DEFRAGMENTED', C.green, 22);
      for (let i = 0; i < Math.min(4, e.n); i++) burst(ox + Math.random() * COLS * CS, fx.rows.length ? fx.rows[fx.rows.length - 1 - i % fx.rows.length].y + CS / 2 : wellMidY(s), i % 2 ? C.cyan : C.pink, 14, 220);
      break;
    }
    case 'power': {
      const p = POWER[e.kind];
      snd('power');
      float(cx, wellMidY(s) - 100, p.name, p.col, 24);
      if (live) Bad.say('power', null, { chance: 0.35 });
      break;
    }
    case 'strike': float(cx, cellY(s, e.y), 'POWER STRIKE', C.amber, 18); break;
    case 'glitchWarn':
      snd('warn');
      if (live) lesson.warned = true;
      if (live) Bad.say('glitch_' + e.kind, null, { chance: 0.4 });
      break;
    case 'glitch':
      snd(e.kind === 'corrupt' ? 'corrupt' : e.kind === 'teleport' ? 'teleport' : 'glitch');
      fx.glitch = Math.max(fx.glitch, 0.25);
      if (e.kind === 'packet') fx.jam = TUNE.PACKET_T;
      if (e.kind === 'teleport' && s.piece) { const c = pieceCells(s.piece); burst(cellX(c[0][0]) + CS / 2, cellY(s, c[0][1]) + CS / 2, C.amber, 14, 160); }
      break;
    case 'spreadWarn': snd('warn'); break;
    case 'spread':
      snd('corrupt');
      burst(cellX(e.to[0]) + CS / 2, cellY(s, e.to[1]) + CS / 2, C.pink, 10, 120);
      if (live) Bad.say('spread', null, { chance: 0.2 });
      break;
    case 'junkWarn': case 'cascadeWarn': case 'trainWarn': snd('warn'); break;
    case 'junk': snd('junk'); fx.shake = Math.max(fx.shake, 0.25); if (live) Bad.say('junk', null, { chance: 0.3 }); break;
    case 'cascade': snd('cascade'); fx.glitch = Math.max(fx.glitch, 0.2); if (live && e.moved) Bad.say('cascade', null, { chance: 0.4 }); break;
    case 'train': snd('train'); fx.shake = Math.max(fx.shake, 0.3); if (live) Bad.say('train', null, { chance: 0.3 }); break;
    case 'heatCritical':
      float(cx, wellMidY(s) - 150, 'CRITICAL HEAT', C.pink, 30);
      fx.glitch = 0.4;
      if (live) { audio.sfx('critical'); Bad.say('heatCritical'); ballSay('critical', 0.4); }
      break;
    case 'eyeArrive':
      snd('eye');
      float(cx, wellMidY(s) - 150, 'THE EYE', C.purple, 38);
      fx.glitch = 0.5; fx.shake = 0.3;
      if (live) { audio.music('eye'); if (!e.lair) Bad.say('eyeArrive', null, { force: true }); ballSay('eye', 0.6); }
      break;
    case 'eyeAim': snd('warn'); break;
    case 'eyeShot': {
      const x = cellX(e.col) + CS / 2;
      fx.shots.push({ x, t: 0.35, blocked: e.blocked });
      if (e.blocked) { snd('block'); float(x, wellMidY(s) - 30, 'BLOCKED', C.cyan, 16); burst(x, oyOf(s) + 40, C.cyan, 16, 200); }
      else { snd('fire'); fx.shake = Math.max(fx.shake, 0.3); if (e.y >= 0) burst(x, cellY(s, e.y) + CS / 2, '#8c93a8', 14, 160); }
      break;
    }
    case 'eyeGone':
      snd('sector');
      float(cx, wellMidY(s) - 150, `${e.perfect ? 'STARING CONTEST  ' : 'IT HAS GONE  '}+${e.pts}`, e.perfect ? C.amber : C.cyan, 26);
      if (e.coins) float(cx, wellMidY(s) - 115, `+${e.coins} ◎ COINS`, C.amber, 18);
      if (!live) break;
      audio.music(s.rule);
      if (e.coins) { Wallet.award(e.coins); save.coins += e.coins; Save.write(); }
      if (!e.lair) {
        if (e.perfect) { Bad.say('staring', null, { force: true }); ballSay('staring'); }
        else { Bad.say('eyeSurvived', null, { force: true }); ballSay('eyeSurvived', 0.6); }
      }
      break;
    case 'shieldUsed':
      snd('shield');
      float(cx, wellMidY(s), e.cold ? 'COLD BACKUP' : 'PHASE SHIELD', C.cyan, 28);
      fx.flash = 0.2; fx.glitch = 0.4;
      if (live) Bad.say('shieldUsed', null, { force: true });
      break;
    case 'topOut':
      snd('topout');
      fx.shake = 0.6; fx.glitch = 0.6; fx.flash = 0.35;
      float(cx, wellMidY(s), 'RESTORING FROM BACKUP', C.red, 24);
      if (live && e.backups > 0) { Bad.say('topOut', { backups: e.backups }, { force: true }); ballSay('topOut', 0.7); }
      break;
    case 'sectorClear':
      snd('sector');
      if (live && e.n === 1) endTutor();
      banner(`SECTOR ${pad2(e.n)} CLEAN`, `+${e.coins} ◎ COINS`, e.extra ? `CLEAR BONUS +${e.bonus}   ·   +1 BACKUP` : `CLEAR BONUS +${e.bonus}`, TUNE.CLEAR);
      if (!live) break;
      Wallet.award(e.coins);
      save.coins += e.coins;
      Save.write();
      if (e.extra) { audio.sfx('extra'); Bad.say('extraBackup', null, { chance: 0.7 }); }
      else if (!e.lair) Bad.say('sectorClear', null, { chance: 0.6 });
      ballSay('sectorClear', 0.4);
      break;
    case 'restored': if (live) won(); break;
    case 'gameOver': if (live) endRun(); break;
    default: break;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// RUNS
// ═══════════════════════════════════════════════════════════════════════════
function show(id) {
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('on', el.id === id));
  document.body.classList.toggle('attract', view === attract);
  $('btnPauseHud').classList.toggle('on', mode === 'play');
  document.body.classList.toggle('playing', mode === 'play');     // the touch buttons
}
function release() { held.left = held.right = false; held.dir = 0; input.soft = false; input.actions.length = 0; }

// `opts` is for the console: Defrag.startRun({ sector: 10, seed: 1 }) starts at THE EYE'S LAIR
function startRun(opts = {}) {
  audio.init();
  save.runs++; Save.write();
  run = createRun(Object.assign({ moods: save.moods, difficulty: save.difficulty, upgrades: save.upgradesOn ? ranksOf(UPGRADES, save) : {} }, opts));
  view = run; fx = newFx(); acc = 0; release();
  mode = 'play';
  // the guided first run: once, from sector 1, on Easy or Medium
  endTutorView();
  if (!save.tutorialDone && run.n === 1 && run.difficulty !== 'hard') {
    tutor = createTutor(TUTOR_STEPS);
    Object.keys(lesson).forEach((k) => { lesson[k] = typeof lesson[k] === 'boolean' ? false : 0; });
    document.body.classList.add('tutoring');
  }
  show(null);
  audio.sfx('start');
  handle(run, true);
  if (run.difficulty !== 'medium') Bad.say(run.difficulty === 'hard' ? 'diffHard' : 'diffEasy', null, { chance: 0.7 });
}
function endTutorView() { tutor = null; kit.tutor(null); document.body.classList.remove('tutoring'); }
// Play: choose how hard first
function pickDifficulty() {
  kit.difficulty({
    current: save.difficulty,
    bests: { easy: save.bestEasy, medium: save.bestMedium, hard: save.bestHard },
    onPick: (id) => { save.difficulty = id; Save.write(); startRun({ difficulty: id }); },
    onBack: () => show('scrMenu')
  });
  show('scrDiff');
}

function chips(list) {
  return list.map(([k, v, hl]) => `<div class="sc${hl ? ' hl' : ''}"><i>${k}</i><b>${v}</b></div>`).join('');
}
const clockOf = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

// the tenth sector is clean: the game has been beaten. The run can go on, or stop here.
function won() {
  mode = 'won'; release();
  recordRestore(save, run); Save.write();
  checkAchievements();
  const r = runRecap(run);
  Cabinet.report('run', { score: r.score, sector: r.sector, restored: true });
  audio.sfx('restored');
  $('wScore').textContent = r.score.toLocaleString('en-US');
  $('wStats').innerHTML = chips([['Rows', r.lines], ['Full defrags', r.quads], ['Eyes survived', r.eyes], ['Time', clockOf(r.time)], ['Coins', '◎ ' + r.coins, true]]);
  show('scrWon');
  Bad.say('restored', null, { force: true });
  ballSay('restored');
  refreshMenu();
}

function endRun() {
  const s = run;
  mode = 'over';
  const fresh = recordRun(save, s);
  // what the run earned toward levels and upgrades
  const reward = runReward(s), xpBefore = save.xp;
  save.xp += reward.xp;
  save.credits += reward.credits;
  Save.write();
  const lvBefore = levelFromXp(xpBefore).level, lvNow = levelFromXp(save.xp).level;
  $('oGain').innerHTML = kit.gainHtml({ xp: reward.xp, credits: reward.credits, before: xpBefore, after: save.xp, titleOf: levelTitle });
  endTutorView();
  ach.check(achievementStats(save, null));
  const r = runRecap(s);
  Cabinet.report('run', { score: r.score, sector: r.sector, restored: r.restored });
  if (!r.restored) audio.sfx('over');
  audio.bend(0.85, 900);
  $('oEyebrow').textContent = `Sector ${pad2(r.sector)} // ${s.name}`;
  $('oTitle').textContent = r.restored && s.backups > 0 ? 'DRIVE RESTORED' : fresh.best && r.score > 0 ? 'NEW HIGH SCORE' : 'GAME OVER';
  $('oScore').textContent = r.score.toLocaleString('en-US');
  $('oStats').innerHTML = chips([['Sectors', r.sectors], ['Rows', r.lines], ['Full defrags', r.quads], ['Eyes survived', r.eyes], ['Time', clockOf(r.time)], ['Coins', '◎ ' + r.coins, true]]);
  $('oCause').innerHTML = r.cause && s.backups <= 0 ? `LAST BACKUP: <b>${r.cause}</b>` : '';
  show('scrOver');
  if (lvNow > lvBefore) { audio.sfx('extra'); Bad.say('levelUp', { level: lvNow, title: levelTitle(lvNow) }, { force: true }); }
  else Bad.say(fresh.best && r.score > 0 ? 'newBest' : 'gameOver', null, { force: true });
  ballSay('gameOver');
  refreshMenu();
}

function toMenu() {
  mode = 'menu';
  attract = createRun();
  view = attract; fx = newFx(); run = null; stillFor = '';
  release();
  audio.bend(1, 18000);
  audio.music('menu');
  menuT = 0; menuSaid = 1;
  refreshMenu();
  show('scrMenu');
}

function pause(auto = false) {
  if (mode !== 'play') return;
  mode = 'pause'; release();
  pausedAt = performance.now(); pauseNagged = false; autoPaused = auto;
  $('pSector').textContent = `${pad2(run.n)} · ${difficultyOf(run.difficulty).name}`;
  $('btnSkipTut').style.display = tutor ? '' : 'none';
  audio.bend(1, 900);
  show('scrPause');
  if (!auto) Bad.say('pause', null, { force: true });
}
function resume() {
  if (mode !== 'pause') return;
  mode = 'play'; acc = 0; last = performance.now();
  audio.bend(1, 18000);
  show(null);
  Bad.say('resume', null, { chance: 0.5, force: true });
}

// ═══════════════════════════════════════════════════════════════════════════
// UPDATE
// ═══════════════════════════════════════════════════════════════════════════
let bent = '';
// a held direction moves once, waits, then repeats
function heldMoves(dt) {
  const dir = held.left && !held.right ? -1 : held.right && !held.left ? 1 : 0;
  if (dir !== held.dir) { held.dir = dir; held.t = 0; held.rep = 0; return; }
  if (!dir) return;
  held.t += dt;
  if (held.t < DAS) return;
  held.rep += dt;
  while (held.rep >= ARR) { held.rep -= ARR; input.actions.push(dir < 0 ? 'left' : 'right'); }
}
function press(a) {
  if (mode !== 'play') return;
  if (a === 'left' || a === 'right') held.last = a === 'left' ? -1 : 1;
  input.actions.push(a);
}
function update(dt) {
  clock += dt;
  if (mode === 'play') {
    heldMoves(dt);
    acc += dt;
    while (acc >= STEP && mode === 'play') {
      step(run, input, STEP);
      acc -= STEP;
      if (run.events.length) handle(run, true);
    }
    if (mode === 'play') {
      // the 3-2-1 before a sector
      const n = run.phase === 'intro' && run.phaseT <= 2.4 ? Math.ceil(run.phaseT / 0.8) : 0;
      if (n !== fx.count) { fx.count = n; if (n > 0) audio.countdown(String(n)); }
      // the glitch step charged again
      const charged = run.stepCool <= 0;
      if (charged && fx.stepWas === false && run.phase === 'play') audio.sfx('ready');
      fx.stepWas = charged;
      if (tutor) {
        lesson.heat = run.heat;
        const st = run.phase === 'play' ? tutor.tick(dt, lesson) : null;
        if (tutor.finished) endTutor();
        else kit.tutor(st, tutor.progress(), input.kind === 'touch');
      }
      achT += dt;
      if (achT > 0.5) { achT = 0; checkAchievements(); }
      const key = run.packetT > 0 ? 'p' : run.critical ? 'c' : '';
      if (key !== bent) { bent = key; audio.bend(key === 'c' ? 1.05 : 1, key === 'p' ? 2200 : 18000); }
    }
  } else if (mode === 'menu') {
    // the scheduled defrag plays behind the menu
    acc += dt;
    while (acc >= STEP) {
      if (botTick++ % 14 === 0) botHold = botInput(attract, 0.6);
      step(attract, botHold, STEP);
      acc -= STEP;
      if (attract.events.length) handle(attract, false);
      if (attract.phase === 'won') continueRun(attract);
    }
    if (attract.phase === 'over') { attract = createRun(); view = attract; fx = newFx(); stillFor = ''; }
    menuT += dt;
    if (menuSaid === 1 && menuT > 14) { menuSaid = 2; Bad.say('attract'); }
    else if (menuSaid === 2 && menuT > 50) { menuSaid = 3; Bad.say('idleMenu'); }
  }
  if (mode !== 'play') kit.tutor(null);
  if (mode === 'pause' && !pauseNagged && performance.now() - pausedAt > 25000) {
    pauseNagged = true;
    Bad.say('pauseLong');
  }

  // things that only exist on the screen
  const s = view;
  if (mode !== 'pause') {
    for (let i = fx.parts.length - 1; i >= 0; i--) {
      const p = fx.parts[i];
      p.life -= dt;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.97; p.vy *= 0.97;
    }
    for (let i = fx.floats.length - 1; i >= 0; i--) {
      const f = fx.floats[i];
      f.life -= dt; f.y -= 26 * dt;
      if (f.life <= 0) fx.floats.splice(i, 1);
    }
    for (const list of [fx.rows, fx.drops, fx.shots]) for (let i = list.length - 1; i >= 0; i--) { list[i].t -= dt; if (list[i].t <= 0) list.splice(i, 1); }
    for (const k of ['shake', 'glitch', 'flash', 'jam', 'go']) fx[k] = Math.max(0, (fx[k] || 0) - dt);
    if (fx.banner) { fx.banner.t -= dt; if (fx.banner.t <= 0) fx.banner = null; }
    if (fx.bubble) { fx.bubble.t -= dt; if (fx.bubble.t <= 0) fx.bubble = null; }
    moveHead(s, dt);
  }
  Bad.update(dt);
  hud();
}

// The read head: the ball rolls along the top of the stack, toward where the
// piece is going to land, and keeps out of a column THE EYE is looking down.
function stackTopAt(s, x) {
  for (let y = 0; y < s.H; y++) if (s.board[y][x] !== 0) return y;
  return s.H;
}
function moveHead(s, dt) {
  const p = s.piece;
  let want = p ? Math.min(COLS - 1, Math.max(0, Math.round(pieceCells(p).reduce((a, [x]) => a + x, 0) / 4))) : COLS / 2;
  const aim = s.eye && s.eye.aim;
  if (aim && Math.abs(want - aim.col) < 2) want = aim.col < COLS / 2 ? Math.min(COLS - 1, aim.col + 3) : Math.max(0, aim.col - 3);
  const h = fx.head || (fx.head = { x: want, y: s.H });
  h.x += (want - h.x) * Math.min(1, dt * 4);
  const col = Math.min(COLS - 1, Math.max(0, Math.round(h.x)));
  const top = stackTopAt(s, col);
  h.y += (top - h.y) * Math.min(1, dt * 10);
  const px = { x: cellX(h.x) + CS / 2, y: cellY(s, h.y) - 9 };
  const prev = fx.trail[0];
  if (prev && Math.hypot(prev.x - px.x, prev.y - px.y) > CS * 4) fx.trail = [];
  fx.trail.unshift(px);
  if (fx.trail.length > 12) fx.trail.length = 12;
}

// ═══════════════════════════════════════════════════════════════════════════
// HUD (the page around the canvas)
// ═══════════════════════════════════════════════════════════════════════════
const cache = {};
function set(id, text) { if (cache[id] !== text) { cache[id] = text; $(id).textContent = text; } }
function hud() {
  const s = view, mine = view === run;
  set('vScore', String(Math.floor(s.score)).padStart(6, '0'));
  set('vChain', String(Math.max(0, s.combo)));
  set('vMult', 'x' + heatMultiplier(s.heat));
  set('vSector', pad2(s.n));
  set('vRule', s.name);
  set('vLines', `${Math.min(s.lines, linesFor(s.n))}/${linesFor(s.n)}`);
  set('vBackups', '●'.repeat(Math.max(0, s.backups)) + '○'.repeat(Math.max(0, TUNE.BACKUPS - s.backups)));
  const heat = Math.round(s.heat);
  if (cache.heat !== heat) { cache.heat = heat; $('heatFill').style.width = heat + '%'; $('heatLab').classList.toggle('hot', heat >= TUNE.CRITICAL); }
  const stepPct = Math.round(100 * (1 - s.stepCool / TUNE.STEP_COOL));
  if (cache.step !== stepPct) {
    cache.step = stepPct;
    $('stepFill').style.width = stepPct + '%';
    $('stepLab').classList.toggle('ready', stepPct >= 100);
    const btn = document.querySelector('#pad [data-k="step"]');
    if (btn) btn.classList.toggle('ready', stepPct >= 100);
  }
  const tags = (s.shield ? 'S' : '') + (s.strike ? 'P' : '');
  if (cache.tags !== tags) {
    cache.tags = tags;
    $('puList').innerHTML = (s.shield ? `<span class="puTag" style="color:${C.cyan};border-color:${C.cyan}">SHIELD</span>` : '') +
      (s.strike ? `<span class="puTag" style="color:${C.amber};border-color:${C.amber}">STRIKE</span>` : '');
  }
  const boss = !!s.eye && mine && s.phase === 'play';
  if (cache.boss !== boss) { cache.boss = boss; $('bossBar').classList.toggle('on', boss); }
  if (boss) {
    const w = Math.round(100 * (1 - s.eye.shots / s.eye.total));
    if (cache.bossW !== w) { cache.bossW = w; $('bossHpFill').style.width = w + '%'; }
  }
}
function refreshCoins() { set('vCoins', String(Wallet.get().coins)); set('mCoins', String(Wallet.get().coins)); }
function refreshMenu() {
  set('mBest', save.best.toLocaleString('en-US'));
  set('mLevel', String(levelFromXp(save.xp).level));
  set('mSector', save.restored ? `RESTORED x${save.restored}` : save.bestSector ? 'SECTOR ' + pad2(save.bestSector) : '—');
  refreshCoins();
}
window.addEventListener('glitchcade:wallet', refreshCoins);
window.addEventListener('storage', (e) => { if (!e.key || e.key === Wallet.KEY) refreshCoins(); });

// ═══════════════════════════════════════════════════════════════════════════
// DRAWING
// ═══════════════════════════════════════════════════════════════════════════
// The picture is built the way the other cabinets build theirs: a painted
// backdrop kept on its own sheet, glass and neon over it, and a bloom pass
// that lets the bright things spill light. The rules are not touched.
const still = document.createElement('canvas');
const bloom = createBloom();
let stillFor = '';

// what each of Glitch Pong's arenas leaves on the wall behind its well
const ACCENT = {
  standard(c, col) {
    c.strokeStyle = rgba(col, 0.1); c.lineWidth = 1.5;
    c.setLineDash([10, 12]); c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, LH); c.stroke(); c.setLineDash([]);
    c.beginPath(); c.arc(cx, LH / 2, 330, 0, TAU); c.stroke();
  },
  overflow(c, col, rnd) {
    c.font = '11px "Share Tech Mono", monospace'; c.textAlign = 'center';
    for (let x = 14; x < LW; x += 22) {
      const top = rnd() * LH, n = 6 + Math.floor(rnd() * 16);
      for (let j = 0; j < n; j++) { c.fillStyle = rgba(col, 0.03 + 0.14 * (j / n)); c.fillText((rnd() * 16 | 0).toString(16).toUpperCase(), x, (top + j * 13) % LH); }
    }
  },
  panic(c, col) {
    for (const y of [0, LH - 26]) for (let x = -40; x < LW + 40; x += 34) {
      c.fillStyle = rgba(col, 0.07);
      c.beginPath(); c.moveTo(x, y + 26); c.lineTo(x + 16, y + 26); c.lineTo(x + 34, y); c.lineTo(x + 18, y); c.fill();
    }
  },
  coolant(c, col, rnd) {
    c.strokeStyle = rgba(col, 0.09); c.lineWidth = 1;
    for (let i = 0; i < 46; i++) {
      const x = rnd() * LW, y = rnd() * LH, r = 5 + rnd() * 16;
      c.beginPath();
      for (let k = 0; k < 3; k++) { const a = rnd() * 0.3 + k * Math.PI / 3; c.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      c.stroke();
    }
  },
  portal(c) {
    for (const [x, col] of [[ox - 120, C.cyan], [ox + COLS * CS + 120, C.pink]]) for (let i = 0; i < 6; i++) {
      c.strokeStyle = rgba(col, 0.14 - i * 0.02); c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(x, LH / 2, 20 + i * 18, 60 + i * 40, 0, 0, TAU); c.stroke();
    }
  },
  leak(c, col, rnd) {
    for (let i = 0; i < 44; i++) {
      const x = rnd() * LW, y = rnd() * LH * 0.8, l = 40 + rnd() * 170;
      const g = c.createLinearGradient(0, y, 0, y + l);
      g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, 0.16));
      c.fillStyle = g; c.fillRect(x, y, 1.5, l);
    }
  },
  echo(c, col) {
    for (let i = 0; i < 9; i++) {
      c.strokeStyle = rgba(i % 2 ? C.cyan : col, 0.13 - i * 0.01); c.lineWidth = 1.5;
      c.beginPath(); c.arc(cx, LH / 2, 260 + i * 46, 0, TAU); c.stroke();
    }
  },
  // the disc, a block at a time
  defrag(c, col, rnd) {
    for (let y = 10; y < LH; y += 15) for (let x = 10; x < LW; x += 21) {
      const v = rnd();
      if (v < 0.5) continue;
      c.fillStyle = rgba(v > 0.93 ? C.amber : col, v > 0.8 ? 0.11 : 0.04);
      c.fillRect(x, y, 17, 11);
    }
  },
  train(c, col) {
    for (const x of [ox - 26, ox + COLS * CS + 26]) {
      c.strokeStyle = rgba(col, 0.22); c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, LH); c.stroke();
    }
  },
  lair(c, col) {
    for (let i = 0; i < 6; i++) {
      c.strokeStyle = rgba(i % 2 ? C.pink : col, 0.16 - i * 0.02); c.lineWidth = 2;
      c.beginPath(); c.ellipse(cx, LH * 0.42, 300 + i * 50, 130 + i * 40, 0, 0, TAU); c.stroke();
    }
  }
};

// the wall behind the well: painted once for each sector and each window size
function paintBackdrop(s) {
  const q = Power.saving ? 1 : Math.min(1.5, Math.max(1, ratio)), rule = s.rule;
  const key = `${LW}x${LH}:${q}:${rule}:${s.rows}`;
  if (key === stillFor) return;
  stillFor = key;
  still.width = Math.round(LW * q); still.height = Math.round(LH * q);
  const c = still.getContext('2d');
  c.setTransform(q, 0, 0, q, 0, 0);
  const col = TINT[rule] || C.cyan, rnd = seeded(41 + rule.length * 977 + rule.charCodeAt(0) * 13);
  c.fillStyle = C.void; c.fillRect(0, 0, LW, LH);
  const neb = (x, y, R, tint, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, rgba(tint, a)); g.addColorStop(0.5, rgba(tint, a * 0.35)); g.addColorStop(1, rgba(tint, 0));
    c.fillStyle = g; c.fillRect(0, 0, LW, LH);
  };
  neb(cx, LH / 2, 640, '#241a6e', 0.5);
  neb(LW * 0.04, LH * 0.2, 380, col, 0.16);
  neb(LW * 0.96, LH * 0.78, 400, C.pink, 0.12);
  for (let i = 0; i < 150; i++) {
    const x = rnd() * LW, y = rnd() * LH, z = rnd();
    c.fillStyle = `rgba(${200 + z * 55 | 0},${210 + z * 45 | 0},255,${0.08 + z * z * 0.5})`;
    c.beginPath(); c.arc(x, y, 0.35 + z * 0.9, 0, TAU); c.fill();
  }
  c.strokeStyle = rgba(col, 0.055); c.lineWidth = 1;
  c.beginPath();
  for (let x = ox % 54; x <= LW; x += 54) { c.moveTo(x, 0); c.lineTo(x, LH); }
  for (let y = 0; y <= LH; y += 54) { c.moveTo(0, y); c.lineTo(LW, y); }
  c.stroke();
  (ACCENT[rule] || ACCENT.standard)(c, col, rnd);
  c.textAlign = 'left';
  const fg = c.createLinearGradient(0, LH - 150, 0, LH);
  fg.addColorStop(0, rgba(col, 0)); fg.addColorStop(1, rgba(col, 0.15));
  c.fillStyle = fg; c.fillRect(0, LH - 150, LW, 150);
  const v = c.createRadialGradient(cx, LH / 2, 300, cx, LH / 2, Math.hypot(LW, LH) * 0.62);
  v.addColorStop(0, 'rgba(1,1,6,0)'); v.addColorStop(1, 'rgba(1,1,6,0.74)');
  c.fillStyle = v; c.fillRect(0, 0, LW, LH);
  brackets(c, 12, 12, LW - 24, LH - 24, col, 26, 0.4);
  // the well: dark glass with faint columns, in a frame of neon
  const top = oyOf(s), h = s.rows * CS;
  roundRect(c, ox - 6, top - 6, COLS * CS + 12, h + 12, 8);
  c.fillStyle = 'rgba(3,4,12,0.82)'; c.fill();
  c.strokeStyle = rgba(col, 0.06); c.lineWidth = 1;
  c.beginPath();
  for (let x = 1; x < COLS; x++) { c.moveTo(ox + x * CS, top); c.lineTo(ox + x * CS, top + h); }
  for (let y = 1; y < s.rows; y++) { c.moveTo(ox, top + y * CS); c.lineTo(ox + COLS * CS, top + y * CS); }
  c.stroke();
  roundRect(c, ox - 6, top - 6, COLS * CS + 12, h + 12, 8);
  c.save();
  c.lineJoin = 'round';
  c.strokeStyle = rgba(col, 0.18); c.lineWidth = 9; c.stroke();
  c.strokeStyle = rgba(col, 0.95); c.lineWidth = 2; c.stroke();
  c.restore();
  // the side panels for HOLD and NEXT
  for (const [x, label] of [[ox - 156, 'HOLD'], [ox + COLS * CS + 16, 'NEXT']]) {
    roundRect(c, x, top, 140, label === 'HOLD' ? 118 : 300, 8);
    c.fillStyle = 'rgba(4,5,14,0.72)'; c.fill();
    c.strokeStyle = rgba(col, 0.35); c.lineWidth = 1; c.stroke();
    c.font = '700 12px Orbitron, sans-serif'; c.textAlign = 'center';
    c.fillStyle = rgba(col, 0.9); c.fillText(label, x + 70, top + 20);
  }
}

// one block: holographic glass in the piece's colour
function drawCell(x, y, col, a = 1, o = {}) {
  ctx.save();
  ctx.globalAlpha = a;
  glass(ctx, x + CS / 2, y + CS / 2, CS - 3, CS - 3, col, { r: 4, fill: o.fill === undefined ? 0.34 : o.fill, lw: 1.6 });
  ctx.restore();
}
function drawGlitchedCell(code, x, y, t) {
  const col = GLITCHED[code];
  if (code === CODE.CORRUPT) {
    // a block that is part of BAD SECTOR now: pink, full of snow, never quite still
    const jit = fxFull() ? Math.sin(t * 20 + x) * 0.8 : 0;
    drawCell(x + jit, y, col, 1, { fill: 0.25 });
    ctx.save();
    roundRect(ctx, x + 3, y + 3, CS - 6, CS - 6, 3); ctx.clip();
    const f = Math.floor(t * 14);
    for (let j = 0; j < 6; j++) {
      const v = (Math.sin(x * 0.37 + y * 0.11 + j * 7.1 + f * 1.7) + 1) / 2;
      ctx.fillStyle = rgba(v > 0.8 ? '#ffffff' : col, 0.2 + v * 0.6);
      ctx.fillRect(x + 3 + v * 14, y + 4 + j * 4, 6 + v * 10, 1.6);
    }
    ctx.restore();
    return;
  }
  drawCell(x, y, col, 1, { fill: 0.42 });
  ctx.strokeStyle = 'rgba(20,22,30,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (code === CODE.BAD) { ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + CS - 8, y + CS - 8); ctx.moveTo(x + CS - 8, y + 8); ctx.lineTo(x + 8, y + CS - 8); }
  else if (code === CODE.CRACKED) { ctx.moveTo(x + 7, y + 6); ctx.lineTo(x + 15, y + 15); ctx.lineTo(x + 11, y + 24); }
  else { ctx.moveTo(x + 6, y + CS / 2); ctx.lineTo(x + CS - 6, y + CS / 2); }
  ctx.stroke();
}
function drawPowerMark(kind, x, y, t) {
  const p = POWER[kind];
  light(ctx, x + CS / 2, y + CS / 2, 20 + Math.sin(t * 6) * 4, p.col, 0.8);
  ctx.font = '900 14px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff'; ctx.fillText(p.mark, x + CS / 2, y + CS / 2 + 1);
}

function drawBoard(s, t) {
  for (let y = HIDDEN; y < s.H; y++) {
    const row = s.board[y];
    for (let x = 0; x < COLS; x++) {
      const c = row[x];
      if (!c) continue;
      const px = cellX(x), py = cellY(s, y);
      if (c >= CODE.CORRUPT) drawGlitchedCell(c, px, py, t);
      else drawCell(px, py, COLORS[kindOfCode(c)]);
      if (s.pw[y][x]) drawPowerMark(s.pw[y][x], px, py, t);
    }
  }
}

function drawPiece(s, t) {
  const p = s.piece;
  if (!p || s.phase !== 'play') return;
  const col = COLORS[p.k];
  // the ghost: where it will land
  if (save.ghost || view !== run) {
    const gy = ghostY(s);
    if (gy !== p.y) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      for (const [x, y] of pieceCells(p, p.rot, p.x, gy)) {
        if (y < HIDDEN) continue;
        roundRect(ctx, cellX(x) + 3, cellY(s, y) + 3, CS - 6, CS - 6, 4);
        ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.restore();
    }
  }
  // a quantum piece shows the shape it will flip to, faintly, on the beat
  if (p.q) {
    const k = (p.qT / TUNE.QUANTUM_BEAT);
    for (const [x, y] of pieceCells(p, p.rot, p.x, p.y, p.q)) if (y >= HIDDEN) drawCell(cellX(x), cellY(s, y), COLORS[p.q], 0.12 + 0.25 * k, { fill: 0.1 });
  }
  const settling = p.grounded ? 1 - Math.min(1, p.lockT / TUNE.LOCK) * 0.35 : 1;
  pieceCells(p).forEach(([x, y], i) => {
    if (y < HIDDEN) return;
    const px = cellX(x), py = cellY(s, y);
    light(ctx, px + CS / 2, py + CS / 2, CS * 0.9, col, 0.35 * glowK);
    drawCell(px, py, col, settling, { fill: 0.5 });
    if (p.power && p.power.i === i) drawPowerMark(p.power.kind, px, py, t);
  });
  if (p.q && Math.floor(t * 10) % 2 && fxFull()) {
    const [x, y] = pieceCells(p)[0];
    if (y >= HIDDEN) { ctx.font = '700 11px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = C.purple; ctx.fillText('Q', cellX(x) + CS / 2, cellY(s, y) - 6); }
  }
}

// What is about to happen, drawn where it will happen: every glitch's warning.
function drawWarnings(s, t) {
  const on = Math.floor(t * 10) % 2;
  const g = s.glitch;
  if (g && s.phase === 'play') {
    if (g.kind === 'corrupt') {
      const [x, y] = g.cell, px = cellX(x), py = cellY(s, y);
      roundRect(ctx, px + 1, py + 1, CS - 2, CS - 2, 5);
      ctx.strokeStyle = rgba(C.pink, on ? 1 : 0.4); ctx.lineWidth = 2.5; ctx.stroke();
      light(ctx, px + CS / 2, py + CS / 2, CS, C.pink, on ? 0.6 : 0.2);
    } else if (g.kind === 'shift') {
      const py = cellY(s, g.y);
      roundRect(ctx, ox - 2, py, COLS * CS + 4, CS, 4);
      ctx.strokeStyle = rgba(C.amber, on ? 1 : 0.45); ctx.lineWidth = 2; ctx.stroke();
      // arrows out past the edge of the well, the way it will move
      ctx.font = '900 20px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(C.amber, on ? 1 : 0.5);
      const arrow = g.dir > 0 ? '▶' : '◀';
      ctx.fillText(arrow, ox - 18, py + CS / 2); ctx.fillText(arrow, ox + COLS * CS + 18, py + CS / 2);
    } else if (g.kind === 'teleport' && s.piece) {
      const p = s.piece;
      ctx.save(); ctx.setLineDash([3, 3]);
      for (const [x, y] of pieceCells(p, p.rot, p.x + g.dx, p.y)) {
        if (y < HIDDEN) continue;
        roundRect(ctx, cellX(x) + 2, cellY(s, y) + 2, CS - 4, CS - 4, 4);
        ctx.strokeStyle = rgba(C.amber, on ? 1 : 0.5); ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.restore();
    }
  }
  if (s.spread) {
    const [x, y] = s.spread.to, px = cellX(x), py = cellY(s, y);
    roundRect(ctx, px + 2, py + 2, CS - 4, CS - 4, 5);
    ctx.strokeStyle = rgba(C.pink, on ? 0.9 : 0.3); ctx.lineWidth = 2; ctx.stroke();
  }
  if (s.junk) {
    // the junk row, coming up through the floor, with its gap shown
    const k = 1 - s.junk.t / s.junk.warn, y = wellBottom + 6 - k * 10;
    for (let x = 0; x < COLS; x++) {
      if (x === s.junk.gap) { ctx.strokeStyle = rgba(C.green, on ? 1 : 0.4); ctx.lineWidth = 2; ctx.strokeRect(cellX(x) + 4, y - 6, CS - 8, 8); continue; }
      ctx.fillStyle = rgba(GLITCHED[CODE.JUNK], 0.6 + 0.3 * on); ctx.fillRect(cellX(x) + 2, y - 4, CS - 4, 6);
    }
  }
  if (s.cascade) {
    const k = s.cascade.t / s.cascade.warn;
    ctx.font = '700 15px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = rgba(C.green, on ? 1 : 0.5);
    ctx.fillText(`DEFRAG IN ${Math.max(0, k * s.cascade.warn).toFixed(1)}`, cx, oyOf(s) - 16);
    ctx.fillStyle = rgba(C.green, 0.05 + 0.08 * on); ctx.fillRect(ox, oyOf(s), COLS * CS, s.rows * CS);
  }
  if (s.train) {
    const py = cellY(s, s.train.y);
    for (const x of [ox - 22, ox + COLS * CS + 22]) {
      ctx.fillStyle = on ? C.red : '#3a1a20';
      ctx.beginPath(); ctx.arc(x, py + CS / 2, 7, 0, TAU); ctx.fill();
      if (on) light(ctx, x, py + CS / 2, 22, C.red, 0.8);
    }
    roundRect(ctx, ox - 2, py, COLS * CS + 4, CS, 4);
    ctx.strokeStyle = rgba(TINT.train, on ? 0.9 : 0.35); ctx.lineWidth = 2; ctx.stroke();
  }
  // THE EYE's gaze down a column, and its shots
  const e = s.eye;
  if (e && e.aim && s.phase === 'play') {
    const x = cellX(e.aim.col), k = 1 - e.aim.t / e.aim.warn;
    ctx.fillStyle = rgba(C.pink, 0.08 + 0.2 * k + (on ? 0.06 : 0));
    ctx.fillRect(x + 2, oyOf(s), CS - 4, s.rows * CS);
    ctx.strokeStyle = rgba(C.pink, 0.5 + 0.5 * on); ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 2, oyOf(s), CS - 4, s.rows * CS);
  }
  for (const sh of fx.shots) {
    const a = sh.t / 0.35;
    ctx.fillStyle = sh.blocked ? rgba(C.cyan, 0.7 * a) : `rgba(255,255,255,${0.85 * a})`;
    ctx.fillRect(sh.x - 5, oyOf(s), 10, s.rows * CS);
    light(ctx, sh.x, oyOf(s) + 30, 40, sh.blocked ? C.cyan : C.pink, a);
  }
}

function drawEye(s, t) {
  const e = s.eye;
  const col = e.aim ? e.aim.col : COLS / 2;
  const side = (col - (COLS - 1) / 2) / ((COLS - 1) / 2);
  const im = side < -0.3 ? eyeImg.left : side > 0.3 ? eyeImg.right : eyeImg.neutral;
  const S = (portrait ? 150 : 170) + Math.sin(t * 2) * 4, x = cx, y = Math.max(S * 0.42, oyOf(s) - S * 0.18);
  ctx.save();
  ctx.globalAlpha = e.aim && Math.floor(t * 12) % 2 ? 0.75 : 0.95;
  light(ctx, x, y, S * 0.7, C.purple, 0.5);
  if (ready(im)) ctx.drawImage(im, x - S / 2, y - S / 2, S, S);
  else {
    ctx.beginPath(); ctx.ellipse(x, y, 44, 20, 0, 0, TAU);
    tube(ctx, C.purple, 3, 1);
    ctx.fillStyle = C.pink; ctx.beginPath(); ctx.arc(x + side * 14, y, 8, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// HOLD and NEXT
function drawMini(k, x, y, size, a = 1, q = null) {
  const cells = SHAPES[k][0];
  const xs = cells.map(([cx2]) => cx2), ys = cells.map(([, cy2]) => cy2);
  const w = (Math.max(...xs) - Math.min(...xs) + 1) * size, h = (Math.max(...ys) - Math.min(...ys) + 1) * size;
  const x0 = x - w / 2 - Math.min(...xs) * size, y0 = y - h / 2 - Math.min(...ys) * size;
  ctx.save();
  ctx.globalAlpha = a;
  for (const [cx2, cy2] of cells) glass(ctx, x0 + cx2 * size + size / 2, y0 + cy2 * size + size / 2, size - 2, size - 2, COLORS[k], { r: 3, fill: 0.4, lw: 1.2 });
  ctx.restore();
  if (q) { ctx.font = '700 10px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = C.purple; ctx.fillText('QUANTUM', x, y + 26); }
}
function drawSide(s, t) {
  const top = oyOf(s);
  const hx = ox - 156 + 70, nx = ox + COLS * CS + 16 + 70;
  if (s.hold) drawMini(s.hold.k, hx, top + 66, 20, s.holdUsed ? 0.35 : 1, s.hold.q);
  if (s.packetT > 0 && view === run) {
    // PACKET LOSS: the preview is static for a few seconds
    const f = Math.floor(t * 20);
    for (let i = 0; i < 70; i++) {
      const v = (Math.sin(i * 12.9898 + f * 78.233) * 43758.5453) % 1;
      ctx.fillStyle = `rgba(255,255,255,${Math.abs(v) * 0.5})`;
      ctx.fillRect(nx - 60 + (i * 37 % 120), top + 34 + (i * 53 % 256), 10, 3);
    }
    ctx.font = '700 11px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = C.red;
    ctx.fillText('PACKET LOSS', nx, top + 160);
    return;
  }
  const flick = s.glitch && s.glitch.kind === 'packet' && Math.floor(t * 12) % 2;
  s.queue.slice(0, 3).forEach((it, i) => {
    const y = top + 70 + i * 86;
    const quantum = it.q && Math.floor(t / TUNE.QUANTUM_BEAT) % 2;
    drawMini(quantum ? it.q : it.k, nx, y, i ? 16 : 20, flick ? 0.3 : i ? 0.75 : 1, it.q);
    if (it.echo) { ctx.font = '700 10px Orbitron, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = TINT.echo; ctx.fillText('ECHO', nx, y + 30); }
    if (it.power) { const p = POWER[it.power.kind]; light(ctx, nx + 34, y - 18, 12, p.col, 0.8); }
  });
}

// the read head, rolling along the top of the stack
function drawHead(s, t) {
  if (!fx.head || !save.moods || s.phase !== 'play') return;
  const p = fx.trail[0];
  if (!p) return;
  const R = 7;
  ctx.save();
  if (Look.get('trail') !== 'default') Look.draw.trail(ctx, fx.trail, { rgb: Look.rgb, hex: Look.hex, t, heat: s.heat / 100, quality: glowK < 0.5 ? 0.5 : 1, vx: 0, vy: 0, r: R, charge: 1, speed: 2, rally: Math.max(0, s.combo) });
  else comet(ctx, fx.trail, R * 0.9, Look.hex, 0.55);
  if (Look.get('ball') !== 'default') Look.draw.ball(ctx, p.x, p.y, R + 1, { rgb: Look.rgb, hex: Look.hex, t, heat: s.heat / 100, quality: 1, vx: 0, vy: 0, r: R, charge: 1, speed: 2, rally: 0 });
  else {
    light(ctx, p.x, p.y, R * 3.6, Look.hex, 0.7);
    const g = ctx.createRadialGradient(p.x - 2, p.y - 2, 0, p.x, p.y, R);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, Look.hex); g.addColorStop(1, rgba(Look.hex, 0.8));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill();
  }
  ctx.restore();
  if (fx.bubble && view === run) {
    ctx.font = '15px "Share Tech Mono", monospace';
    const right = p.x > cx;
    ctx.textAlign = right ? 'right' : 'left'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = Math.min(1, fx.bubble.t * 2);
    const bx = p.x + (right ? -14 : 14), by = p.y - 18, tw = ctx.measureText(fx.bubble.text).width;
    roundRect(ctx, right ? bx - tw - 7 : bx - 7, by - 11, tw + 14, 22, 4);
    ctx.fillStyle = 'rgba(3,4,10,0.85)'; ctx.fill();
    ctx.strokeStyle = rgba(Look.hex, 0.5); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = Look.hex; ctx.fillText(fx.bubble.text, bx, by);
    ctx.globalAlpha = 1;
  }
}

// KERNEL PANIC: only what is near the falling piece can be seen
function drawDark(s) {
  const p = s.piece, k = dark.width / LW;
  dctx.setTransform(1, 0, 0, 1, 0, 0);
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, dark.width, dark.height);
  dctx.fillStyle = 'rgba(1,1,6,0.93)';
  dctx.fillRect((ox - 6) * k, (oyOf(s) - 6) * k, (COLS * CS + 12) * k, (s.rows * CS + 12) * k);
  if (p) {
    dctx.globalCompositeOperation = 'destination-out';
    // a pool of light where it will land, and a smaller one where it is
    for (const [py, R0] of [[ghostY(s), 4.2], [p.y, 2.6]]) {
      const cells = pieceCells(p, p.rot, p.x, py);
      const mx = cells.reduce((a, [x]) => a + x, 0) / cells.length, my = cells.reduce((a, [, y]) => a + y, 0) / cells.length;
      const x = (cellX(mx) + CS / 2) * k, y = (cellY(s, my) + CS / 2) * k, R = CS * R0 * k;
      const g = dctx.createRadialGradient(x, y, R * 0.3, x, y, R);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath(); dctx.arc(x, y, R, 0, TAU); dctx.fill();
    }
  }
  ctx.drawImage(dark, 0, 0, LW, LH);
}

function drawFloats() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of fx.floats) {
    ctx.globalAlpha = Math.min(1, f.life * 2.2);
    ctx.font = `700 ${Math.round(f.size * 0.62)}px Orbitron, sans-serif`;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillText(f.text, f.x + 1, f.y + 1.5);
    glow(f.color, 10);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    noGlow();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function chroma(text, x, y, off, fill) {
  ctx.fillStyle = C.cyan; ctx.fillText(text, x - off, y);
  ctx.fillStyle = C.pink; ctx.fillText(text, x + off, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

function drawBanner(s) {
  const bn = fx.banner;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (bn && view === run) {
    const a = Math.min(1, bn.t * 3, (bn.dur - bn.t) * 5);
    ctx.globalAlpha = Math.max(0, a);
    const y = wellMidY(s) - 120, wdt = Math.min(LW - 40, 560), tint = TINT[s.rule] || C.cyan;
    roundRect(ctx, cx - wdt / 2, y - 32, wdt, 100, 6);
    ctx.fillStyle = 'rgba(4,5,14,0.9)'; ctx.fill();
    ctx.strokeStyle = rgba(tint, 0.55); ctx.lineWidth = 1; ctx.stroke();
    brackets(ctx, cx - wdt / 2 - 6, y - 38, wdt + 12, 112, tint, 14, 0.9);
    ctx.font = '900 28px Orbitron, "Arial Black", sans-serif';
    chroma(bn.title, cx, y - 6, 2.5, C.text);
    ctx.font = '700 15px Orbitron, sans-serif';
    ctx.fillStyle = C.amber; ctx.fillText(bn.sub, cx, y + 24);
    ctx.font = '13px "Share Tech Mono", monospace';
    ctx.fillStyle = 'rgba(238,247,255,0.8)';
    // long lines go on two
    const words = bn.line.split(' '), lines = [''];
    for (const w of words) { const tryL = (lines[lines.length - 1] + ' ' + w).trim(); if (ctx.measureText(tryL).width > wdt - 30 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = tryL; }
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, cx, y + 46 + i * 16));
    ctx.globalAlpha = 1;
  }
  // 3 · 2 · 1 · GO in the well: Glitch Pong's own pixel art, with text until it has loaded
  if (view === run && s.phase === 'intro' && s.phaseT <= 2.4) {
    const n = Math.ceil(s.phaseT / 0.8), k = (s.phaseT % 0.8) / 0.8;
    if (!drawCountdown(ctx, String(n), cx, wellMidY(s) + 40, 230 + k * 70, 0.4 + k * 0.6)) {
      ctx.font = `900 ${Math.round(70 + k * 36)}px Orbitron, "Arial Black", sans-serif`;
      ctx.globalAlpha = 0.35 + k * 0.65;
      chroma(String(n), cx, wellMidY(s) + 60, 4, '#fff');
      ctx.globalAlpha = 1;
    }
  }
  if (view === run && fx.go > 0) drawCountdown(ctx, 'GO', cx, wellMidY(s) + 40, 260 + (0.7 - fx.go) * 160, Math.min(1, fx.go * 2.5));
}

function draw() {
  const s = view, t = clock;
  const rich = fxFull() && !Power.saving && !bloomOff;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; noGlow();
  paintBackdrop(s);
  ctx.drawImage(still, 0, 0, LW, LH);
  ctx.save();
  if (fx.shake > 0 && fxFull()) ctx.translate((Math.random() - 0.5) * fx.shake * 14, (Math.random() - 0.5) * fx.shake * 14);
  drawSide(s, t);
  // everything inside the well is cut off at its edges
  ctx.save();
  ctx.beginPath(); ctx.rect(ox - 4, oyOf(s) - 4, COLS * CS + 8, s.rows * CS + 8); ctx.clip();
  drawBoard(s, t);
  for (const d of fx.drops) {
    const a = d.t / 0.25;
    for (const x of d.xs) {
      const g = ctx.createLinearGradient(0, d.y0, 0, d.y1);
      g.addColorStop(0, rgba(d.col, 0)); g.addColorStop(1, rgba(d.col, 0.35 * a));
      ctx.fillStyle = g; ctx.fillRect(cellX(x) + 4, d.y0, CS - 8, d.y1 - d.y0);
    }
  }
  // KERNEL PANIC: the stack goes dark, the falling piece stays lit
  if (s.rule === 'panic' && s.phase === 'play') { drawDark(s); drawBoardGlowRows(s, t); }
  drawPiece(s, t);
  for (const r of fx.rows) {
    const a = r.t / 0.35;
    ctx.fillStyle = r.cracked ? `rgba(160,170,200,${0.6 * a})` : `rgba(255,255,255,${0.85 * a})`;
    ctx.fillRect(ox + (1 - a) * COLS * CS / 2, r.y + 2, COLS * CS * a, CS - 4);
  }
  sparks(ctx, fx.parts);
  ctx.restore();
  if (rich) bloom.apply(ctx, canvas, LW, LH, IS_TOUCH ? 0.7 : 0.85);
  drawWarnings(s, t);
  drawHead(s, t);
  if (s.eye) drawEye(s, t);
  drawFloats();
  ctx.restore();
  drawBanner(s);

  if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.5, fx.flash) * (fxFull() ? 0.5 : 0.15)})`; ctx.fillRect(0, 0, LW, LH); }
  // tearing: slices of the picture pulled sideways
  const tear = fxFull() && (fx.glitch > 0 || (s.critical && Math.random() < 0.03));
  if (tear) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const n = fx.glitch > 0 ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const y = Math.floor(Math.random() * canvas.height), h = Math.floor((6 + Math.random() * 26) * ratio);
      const dx = Math.round((Math.random() - 0.5) * 60 * ratio);
      ctx.drawImage(canvas, 0, y, canvas.width, h, dx, y, canvas.width, h);
    }
  }
}
// the dark doesn't hide the rows that are one block from full
function drawBoardGlowRows(s, t) {
  for (let y = HIDDEN; y < s.H; y++) {
    if (s.board[y].filter((c) => c !== 0).length !== COLS - 1) continue;
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 5);
    roundRect(ctx, ox, cellY(s, y) + 2, COLS * CS, CS - 4, 4);
    ctx.strokeStyle = TINT.panic; ctx.lineWidth = 2; ctx.stroke();
    // and where the missing block goes
    const gap = s.board[y].findIndex((c) => c === 0);
    light(ctx, cellX(gap) + CS / 2, cellY(s, y) + CS / 2, CS, TINT.panic, 0.7);
    ctx.restore();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// MENUS AND SETTINGS
// ═══════════════════════════════════════════════════════════════════════════
function refreshSettings() {
  $('setVol').value = save.vol;
  $('setFx').textContent = 'Screen FX: ' + (save.fx ? 'Full' : 'Reduced');
  $('setFx').classList.toggle('ghostc', !save.fx);
  $('setGhost').textContent = 'Ghost piece: ' + (save.ghost ? 'On' : 'Off');
  $('setMoods').textContent = 'Read head: ' + (save.moods ? 'Talks' : 'Off');
  $('setTalk').textContent = 'Bad sector: ' + (save.talk ? 'Talks' : 'Silent');
  $('setTalk').classList.toggle('ghostc', !save.talk);
  $('setTouch').textContent = 'Touch: ' + (save.touch === 'gestures' ? 'Gestures only' : 'Buttons');
  $('setTutorial').textContent = 'Tutorial: ' + (save.tutorialDone ? 'Done' : 'On next run');
  $('setSaver').textContent = 'Battery saver: ' + (Power.state === 'on' ? 'On' : Power.state === 'auto' ? 'Auto · low battery' : 'Off');
  $('setSaver').classList.toggle('ghostc', Power.saving);
  const skins = Look.available;
  for (const id of ['setSkin', 'setTrail']) { $(id).style.display = skins ? '' : 'none'; $(id).nextElementSibling.style.display = skins ? '' : 'none'; }
  if (skins) {
    $('setSkin').textContent = 'Ball skin: ' + Look.name('ball');
    $('setTrail').textContent = 'Ball trail: ' + Look.name('trail');
  }
  document.body.classList.toggle('reduced-fx', !save.fx);
}
function click() { audio.init(); audio.sfx('click'); }

$('btnPlay').onclick = () => { click(); pickDifficulty(); };
$('btnRetry').onclick = () => { click(); audio.bend(1, 18000); startRun({ difficulty: run ? run.difficulty : save.difficulty }); };
function openShop() {
  const level = levelFromXp(save.xp).level;
  kit.shop({
    tree: UPGRADE_TREE, upgrades: UPGRADES, save, level, title: levelTitle(level), enabled: save.upgradesOn,
    onBuy: (id) => {
      if (!buyUpgrade(UPGRADE_TREE, UPGRADES, id, save, level)) { audio.sfx('warn'); return; }
      Save.write();
      audio.sfx('power');
      ach.check(achievementStats(save, null));
      Bad.say('upgrade', null, { chance: 0.5 });
      openShop();
    },
    onToggle: () => { save.upgradesOn = !save.upgradesOn; Save.write(); openShop(); },
    onBack: () => { refreshMenu(); show('scrMenu'); }
  });
  show('scrShop');
}
$('btnShop').onclick = () => { click(); openShop(); };
$('btnAchv').onclick = () => { click(); kit.achievements({ ach, stats: achievementStats(save, null), onBack: () => show('scrMenu') }); show('scrAchv'); };
$('btnSkipTut').onclick = () => { click(); endTutor(); resume(); };
$('setTutorial').onclick = () => { click(); save.tutorialDone = !save.tutorialDone; Save.write(); refreshSettings(); };
$('btnOverMenu').onclick = () => { click(); toMenu(); };
$('btnKeepGoing').onclick = () => {
  click();
  continueRun(run);
  mode = 'play'; acc = 0; last = performance.now();
  show(null);
  handle(run, true);
  Bad.say('keepGoing', null, { force: true });
};
$('btnWonMenu').onclick = () => { click(); endRun(); };
$('btnHow').onclick = () => { click(); show('scrHow'); };
$('btnRecord').onclick = () => {
  click();
  const m = Math.floor(save.seconds / 60);
  const best = (n) => (n ? n.toLocaleString('en-US') : '—');
  $('recordList').innerHTML = chips([
    ['Level', `${levelFromXp(save.xp).level} · ${levelTitle(levelFromXp(save.xp).level)}`, true], ['XP', save.xp.toLocaleString('en-US')],
    ['Credits', save.credits.toLocaleString('en-US')], ['Upgrade ranks', `${UPGRADES.reduce((a, u) => a + save['up_' + u.id], 0)} / ${UPGRADES.reduce((a, u) => a + u.max, 0)}`],
    ['Best · Easy', best(save.bestEasy)], ['Best · Medium', best(save.bestMedium)], ['Best · Hard', best(save.bestHard), true],
    ['Deepest sector', save.bestSector || '—'], ['Runs', save.runs], ['Time defragging', m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`],
    ['Rows cleared', save.lines], ['Full defrags', save.quads], ['Best combo', save.maxCombo], ['Close calls', save.closeCalls],
    ['Corruption cleared', save.quarantined], ['Glitches survived', save.glitches], ['Glitch steps', save.steps], ['Power cells', save.powers],
    ['Top-outs', save.topOuts], ['Sectors', save.sectors], ['Eyes survived', save.eyes], ['Staring contests', save.staring],
    ['Drive restored', save.restored], ['Restored on Hard', save.hardRestored], ['Achievements', `${ach.count()} / ${ach.total()}`, true], ['Coins paid', '◎ ' + save.coins, true]
  ]);
  $('recordNote').innerHTML = save.topOuts
    ? `THE STACK HAS REACHED THE TOP <b>${save.topOuts}</b> TIMES. IT BRINGS THIS UP.`
    : save.lines ? `<b>${save.lines}</b> ROWS CLEARED AND NOT ONE TOP-OUT. IT DOES NOT BRING THIS UP.` : 'NOTHING ON THE DRIVE YET.';
  show('scrRecord');
};
function openSettings(from) { click(); settingsFrom = from; Look.refresh(); refreshSettings(); show('scrSettings'); }
$('btnSettings').onclick = () => openSettings('scrMenu');
$('btnPauseSettings').onclick = () => openSettings('scrPause');
document.querySelectorAll('.screen .back').forEach((b) => {
  b.onclick = () => { click(); show(b.closest('.screen').id === 'scrSettings' ? settingsFrom : 'scrMenu'); };
});
$('btnResume').onclick = () => { click(); resume(); };
$('btnQuit').onclick = () => { click(); run.stats.cause = ''; endRun(); };
$('btnPauseHud').onclick = () => { click(); pause(); };

$('setVol').oninput = (e) => {
  const was = save.vol;
  save.vol = Number(e.target.value); Save.write();
  audio.init(); audio.setVolume(save.vol / 100);
  if (was > 0 && save.vol === 0) Bad.say('muted', null, { force: true });
};
$('setFx').onclick = () => { click(); save.fx = !save.fx; Save.write(); refreshSettings(); if (!save.fx) Bad.say('fxOff', null, { force: true }); };
$('setGhost').onclick = () => { click(); save.ghost = !save.ghost; Save.write(); refreshSettings(); };
$('setMoods').onclick = () => { click(); save.moods = !save.moods; Save.write(); refreshSettings(); if (!save.moods) Bad.say('moodsOff', null, { force: true }); if (run) run.moods = save.moods; };
$('setTalk').onclick = () => {
  click();
  save.talk = !save.talk; Save.write(); refreshSettings();
  if (!save.talk) { Bad.say('talkOff', null, { force: true }); Bad.next = null; } else Bad.say('resume', null, { force: true });
};
$('setTouch').onclick = () => { click(); save.touch = TOUCH_MODES[(TOUCH_MODES.indexOf(save.touch) + 1) % TOUCH_MODES.length]; Save.write(); layout(); refreshSettings(); };
$('setSaver').onclick = () => { click(); Power.setBatterySaver(!Power.batterySaver); layout(); refreshSettings(); };
$('setSkin').onclick = () => { click(); Look.cycle('ball'); refreshSettings(); };
$('setTrail').onclick = () => { click(); Look.cycle('trail'); refreshSettings(); };
let resetArmed = 0;
$('setReset').onclick = () => {
  click();
  if (performance.now() - resetArmed > 4000) { resetArmed = performance.now(); $('setReset').textContent = 'Sure? Press again'; return; }
  resetArmed = 0;
  const keep = { vol: save.vol, fx: save.fx, moods: save.moods, talk: save.talk, ghost: save.ghost, touch: save.touch, difficulty: save.difficulty, tutorialDone: save.tutorialDone, upgradesOn: save.upgradesOn };
  Save.reset(); Object.assign(save, Save.data, keep); Save.data = save; Save.write();
  $('setReset').textContent = 'Erase what it keeps';
  refreshMenu();
  Bad.say('erased', null, { force: true });
};

// EXIT TO ARCADE: only inside the cabinet. BAD SECTOR would rather you didn't.
if (Cabinet.active) {
  const exit = $('btnExit');
  exit.style.display = '';
  let flick = 0;
  exit.addEventListener('pointerenter', () => {
    if (!save.talk || !save.fx) return;
    exit.textContent = EXIT_FLICKER[flick++ % EXIT_FLICKER.length];
    setTimeout(() => { exit.textContent = 'Exit to arcade'; }, 420);
  });
  exit.onclick = () => {
    click();
    Bad.say('exit', null, { force: true });
    setTimeout(() => Cabinet.exit(), save.talk ? 900 : 0);
  };
}

// ── input: the keyboard ──
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'cw', KeyX: 'cw', KeyW: 'cw', KeyZ: 'ccw', KeyQ: 'ccw',
  Space: 'hard', KeyC: 'hold', ShiftLeft: 'step', ShiftRight: 'step'
};
window.addEventListener('keydown', (e) => {
  const a = KEYS[e.code];
  const soft = e.code === 'ArrowDown' || e.code === 'KeyS';
  if (e.repeat) { if (a || soft) e.preventDefault(); return; }
  audio.init();
  if (a === 'hard' && mode !== 'play' && e.target && e.target.tagName === 'BUTTON') return;      // let a focused button take it
  if (a || soft) {
    e.preventDefault();
    input.kind = 'key';
    if (mode !== 'play') return;
    if (soft) { input.soft = true; return; }
    if (a === 'left' || a === 'right') { held[a] = true; press(a); return; }
    if (a === 'step') { press(held.left && !held.right ? 'stepL' : held.right && !held.left ? 'stepR' : held.last < 0 ? 'stepL' : 'stepR'); return; }
    press(a);
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    e.preventDefault();
    if (mode === 'play') pause();
    else if (mode === 'pause') { if ($('scrSettings').classList.contains('on')) show('scrPause'); else resume(); }
    else if (mode === 'menu') {
      if (!$('scrMenu').classList.contains('on')) show('scrMenu');
      else if (e.code === 'Escape' && Cabinet.active) Cabinet.exit();
    }
    return;
  }
  if (e.code === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) {
    if (mode === 'over') $('btnRetry').click();
    else if (mode === 'won') $('btnKeepGoing').click();
    else if (mode === 'menu' && $('scrMenu').classList.contains('on')) $('btnPlay').click();
  }
});
window.addEventListener('keyup', (e) => {
  const a = KEYS[e.code];
  if (a === 'left' || a === 'right') held[a] = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') input.soft = false;
});

// ── input: touch buttons. ◀ ▶ repeat while held, ▼ is held, the rest are taps ──
function haptic() { if (save.fx && navigator.vibrate) { try { navigator.vibrate(6); } catch (err) { /* not allowed here */ } } }
for (const btn of document.querySelectorAll('#pad button')) {
  const k = btn.dataset.k;
  const down = (e) => {
    e.preventDefault();
    audio.init();
    input.kind = 'touch';
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* an old browser */ }
    btn.classList.add('held');
    haptic();
    if (k === 'left' || k === 'right') { held[k] = true; press(k); }
    else if (k === 'soft') input.soft = mode === 'play';
    else if (k === 'step') press(held.last < 0 ? 'stepL' : 'stepR');
    else press(k);
  };
  const up = () => {
    btn.classList.remove('held');
    if (k === 'left' || k === 'right') held[k] = false;
    if (k === 'soft') input.soft = false;
  };
  btn.addEventListener('pointerdown', down);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, up);
}
// ── input: gestures on the well. Drag to move a column at a time, tap to turn,
// flick down to drop, flick up to hold, and a slow drag down is a soft drop. ──
let touch = null;
canvas.addEventListener('pointerdown', (e) => {
  audio.init();
  if (e.pointerType === 'mouse') { input.kind = 'mouse'; return; }
  input.kind = 'touch';
  if (mode !== 'play') return;
  touch = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, t0: performance.now(), moved: false, soft: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!touch || e.pointerId !== touch.id || mode !== 'play') return;
  const col = CS * scale * 0.9;
  while (e.clientX - touch.x > col) { press('right'); touch.x += col; touch.moved = true; haptic(); }
  while (touch.x - e.clientX > col) { press('left'); touch.x -= col; touch.moved = true; haptic(); }
  const dy = e.clientY - touch.y0, dt = performance.now() - touch.t0;
  if (dy > col * 2.2 && dt > 220 && Math.abs(e.clientX - touch.x0) < col * 1.5) { input.soft = true; touch.soft = true; touch.moved = true; }
});
function endTouch(e) {
  if (!touch || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.x0, dy = e.clientY - touch.y0, dt = performance.now() - touch.t0;
  const col = CS * scale * 0.9;
  if (touch.soft) input.soft = false;
  else if (dt < 260 && dy > col * 1.6 && Math.abs(dy) > Math.abs(dx) * 1.5) press('hard');
  else if (dt < 260 && dy < -col * 1.6 && Math.abs(dy) > Math.abs(dx) * 1.5) press('hold');
  else if (!touch.moved && dt < 300 && Math.hypot(dx, dy) < col * 0.6) press('cw');
  touch = null;
}
canvas.addEventListener('pointerup', endTouch);
canvas.addEventListener('pointercancel', endTouch);
window.addEventListener('blur', release);
stage.addEventListener('contextmenu', (e) => e.preventDefault());

// ── looking away: it pauses for you, renames the tab, and counts ──
const TITLE = document.title;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    awayAt = performance.now();
    if (save.talk) document.title = AWAY_TITLE;
    if (mode === 'play') pause(true);
    audio.pauseMusic(true);
  } else {
    document.title = TITLE;
    audio.pauseMusic(false);
    last = performance.now();
    if (autoPaused && mode === 'pause') {
      autoPaused = false;
      Bad.say('away', { away: Math.round((performance.now() - awayAt) / 1000) }, { force: true });
    }
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// THE LOOP
// ═══════════════════════════════════════════════════════════════════════════
const pacer = Power.createPacer();
function wantFps() {
  if (mode === 'pause') return Power.saving ? 5 : 12;
  const m = mode === 'play' ? 'active' : mode === 'menu' ? 'calm' : 'idle';
  return Power.fpsFor({ touch: IS_TOUCH, saving: Power.saving, mode: m });
}
// A machine that cannot keep up loses the bloom, not the frame rate.
let bloomOff = false, slowT = 0;
function watchSpeed(dt) {
  if (bloomOff || !fxFull() || Power.saving || (mode !== 'play' && mode !== 'menu') || wantFps() < 50) { slowT = 0; return; }
  slowT = dt > 1 / 42 ? slowT + dt : Math.max(0, slowT - dt * 2);
  if (slowT > 2.5) bloomOff = true;
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!pacer.due(now, wantFps())) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  watchSpeed(dt);
  update(dt);
  draw();
}

// ── boot ──
layout();
audio.setVolume(save.vol / 100);
audio.music('menu');                 // starts with the first key or click
refreshSettings();
refreshMenu();
handle(attract, false);
show('scrMenu');
if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
setTimeout(() => { Bad.say(save.runs ? 'boot' : 'bootFirst'); menuSaid = 1; menuT = 0; }, 900);
requestAnimationFrame(frame);

// for the console and the tests that drive the page
window.Defrag = {
  get run() { return run; }, get mode() { return mode; }, get view() { return view; }, get fx() { return fx; },
  get bloomOff() { return bloomOff; }, set bloomOff(v) { bloomOff = !!v; slowT = 0; },
  Bad, save, startRun, endRun, pause, resume, toMenu, won, input
};
