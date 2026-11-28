// ═══════════════════════════════════════════════════════════════════════════
// DEFRAG — rules
//
// The classic this cabinet is a glitched take on is the falling-block puzzle:
// a well ten wide, pieces of four blocks that fall one at a time, move,
// rotate, drop, and lock; a full row clears; four rows at once is the big one.
// Pieces are dealt in shuffled sets of seven, so none is ever far away. You
// can hold one piece, and a ghost shows where the falling one will land.
//
// What the glitch adds is Glitch Pong's, and every glitch is a controlled one:
// it follows a fixed rule, it is shown before it happens, it is tied to Heat,
// and it can never make the game unwinnable. Heat builds with clears and close
// calls; past 25% the drive starts to glitch; at 100% THE EYE arrives. The
// ten sectors are Glitch Pong's arenas, each with the one rule that arena has.
//
// The whole game is here as numbers. Nothing touches the page or the canvas,
// so tests/defrag-rules.test.mjs plays it under Node with the same bot that
// runs the attract mode behind the menu. js/game.js draws what this decides.
//
// Cells are [x, y] with y going down. Rows 0 and 1 are hidden above the well:
// pieces appear there. Time is in seconds.
// ═══════════════════════════════════════════════════════════════════════════

import { difficultyOf, cleanDifficulty, levelFromXp } from '../../glitchcade-kit.js?v=kit-2';

export const COLS = 10;
export const HIDDEN = 2;              // rows above the visible well, where pieces appear

export const TUNE = {
  BACKUPS: 3, MAX_BACKUPS: 5,
  // how fast a piece falls: seconds a row, in sector 1, and how that shrinks
  GRAVITY: 0.8, GRAVITY_STEP: 0.86, GRAVITY_MIN: 0.05,
  SOFT: 20,                     // soft drop: this many times gravity
  LOCK: 0.5, LOCK_RESETS: 15,   // a landed piece locks after this long; moving or turning it resets that, up to this many times
  // rows to clear to finish a sector: LINES_BASE + n
  LINES_BASE: 8,
  // scoring (times the sector number, then by Heat)
  CLEAR_PTS: [0, 100, 300, 500, 800], EXTRA_ROW: 200, B2B: 1.5, COMBO: 50,
  SOFT_PT: 1, HARD_PT: 2, CLOSE_CALL: 50, QUARANTINE: 100, EYE_BONUS: 1000, STARING: 1000, CASCADE: 200,
  // Heat
  HEAT_CLEAR: [0, 3, 7, 12, 20], HEAT_B2B: 4, HEAT_CLOSE: 6, HEAT_QUARANTINE: 2,
  // Heat drains a little for each piece placed without clearing a row, not by the
  // clock (Glitch Pong drains it by distance, not time): how fast you play doesn't
  // matter, how well you play does
  HEAT_PIECE: 1.2, HEAT_CORRUPT: 0.08, HEAT_LOSS: 30, HEAT_AFTER_EYE: 40, CRITICAL: 80,
  CLOSE_ROWS: 3,                // a clear with blocks in the top this-many visible rows is a close call
  // the controlled glitches
  GLITCH_HEAT: 25,              // no glitches below this much Heat
  GLITCH_EVERY: 14, GLITCH_EVERY_HOT: 9, GLITCH_EVERY_CRITICAL: 6,
  WARN: { corrupt: 1.2, shift: 1.5, teleport: 0.8, packet: 1.0, quantum: 0 },
  PACKET_T: 4,                  // how long the preview is static
  SPREAD_EVERY: 8, SPREAD_WARN: 1.2, CORRUPT_MAX: 10,
  QUANTUM_BEAT: 0.6,
  SHIFT_CLEAR: 2,               // a row only shifts if it is at least this many rows below the falling piece
  SAFE_TOP: 4,                  // rows at the top of the well that shifts and trains never touch
  // the glitch step: one or two columns sideways, through whatever is in between
  STEP_COOL: 8,
  // power cells
  POWER_CHANCE: 0.1,
  // THE EYE
  EYE_SHOTS: 6, EYE_WARN: 1.0, EYE_GAP: 1.2, EYE_FIRST: 1.6, EYE_SPREAD: 3,
  LAIR_SHOTS: 3, LAIR_EVERY: 30, LAIR_FIRST: 12, LAIR_PTS: 300,
  // the sectors' rules
  JUNK_EVERY: 30, JUNK_FIRST: 20, JUNK_WARN: 2,
  CASCADE_EVERY: 20, CASCADE_FIRST: 14, CASCADE_WARN: 1.5,
  TRAIN_EVERY: 15, TRAIN_FIRST: 10, TRAIN_WARN: 1.6,
  ECHO_EVERY: 5,
  INTRO: 3.2, CLEAR: 2.4
};

// What each difficulty changes (the names and score multipliers are the
// arcade's, in glitchcade-kit.js). Medium is TUNE as it stands.
//   gravity  × the seconds a row takes to fall (more is slower)
//   lock     seconds a landed piece waits
//   backups  to start with
//   glitch   × the seconds between glitches
//   eye      shots THE EYE fires on a visit
//   heat     × the Heat a piece drains without a clear (more drains faster)
export const DIFFICULTY = {
  easy: { gravity: 1.4, lock: 0.7, backups: 5, glitch: 1.45, eye: 4, heat: 1.5 },
  medium: { gravity: 1, lock: TUNE.LOCK, backups: TUNE.BACKUPS, glitch: 1, eye: TUNE.EYE_SHOTS, heat: 1 },
  hard: { gravity: 0.72, lock: 0.4, backups: 2, glitch: 0.7, eye: 8, heat: 0.7 }
};

// ── UPGRADES ── bought with credits from runs (the shop is glitchcade-kit.js's).
// Each node needs the one above it in its branch; deeper ones need a player
// level too. A run is built with { id: rank } (createRun's `upgrades`).
// Ids are saved: never rename one.
export const UPGRADES = [
  { id: 'spare_backup', name: 'SPARE BACKUP', desc: '+1 backup at the start of a run.', cost: 200, max: 2 },
  { id: 'boot_shield', name: 'BOOT SHIELD', desc: 'Every sector starts with a Phase Shield.', cost: 450, max: 1 },
  { id: 'trim', name: 'DEEP RESTORE', desc: 'A top-out wipes two thirds of the well, not half.', cost: 700, max: 1 },
  { id: 'cold_backup', name: 'COLD BACKUP', desc: 'The first top-out in each sector costs no backup.', cost: 1400, max: 1 },
  { id: 'sticky', name: 'STICKY HEADS', desc: 'A landed piece waits 0.1 s longer before it locks.', cost: 150, max: 3 },
  { id: 'quick_step', name: 'QUICK STEP', desc: 'The glitch step charges 1.5 s faster.', cost: 300, max: 3 },
  { id: 'early_warning', name: 'EARLY WARNING', desc: 'Glitch warnings show 25% longer.', cost: 600, max: 2 },
  { id: 'underclock', name: 'UNDERCLOCK', desc: 'Pieces fall 8% slower.', cost: 1000, max: 2 },
  { id: 'power_luck', name: 'POWER CELLS', desc: 'Power cells turn up 30% more often.', cost: 150, max: 3 },
  { id: 'combo', name: 'CONTIGUOUS WRITES', desc: 'Combos score 25% more.', cost: 350, max: 3 },
  { id: 'preheat', name: 'PREHEAT', desc: 'Every sector starts at 20% Heat or more.', cost: 650, max: 1 },
  { id: 'data_miner', name: 'DATA MINER', desc: '+15% XP and credits from every run.', cost: 1200, max: 2 }
];
export const UPGRADE_TREE = [
  { name: 'STORAGE', nodes: ['spare_backup', 'boot_shield', 'trim', 'cold_backup'] },
  { name: 'CONTROL', nodes: ['sticky', 'quick_step', 'early_warning', 'underclock'] },
  { name: 'SCORE', nodes: ['power_luck', 'combo', 'preheat', 'data_miner'] }
];
const U = (s, id) => (s.up && s.up[id]) || 0;

// What a run earns toward levels and upgrades. Scaled by the difficulty, like the score.
export function runReward(s) {
  const st = s.stats, k = (s.scoreMult || 1) * (1 + 0.15 * U(s, 'data_miner'));
  return {
    xp: Math.round((50 + 100 * st.sectors + 20 * st.lines + 150 * st.eyes + 60 * st.quads) * k),
    credits: Math.round((25 * st.sectors + 2 * st.lines + 40 * st.eyes) * k)
  };
}
// The name of each level, three levels to a name.
export const LEVEL_TITLES = ['LOOSE FRAGMENT', 'SCATTERED FILE', 'SLOW READER', 'CLUSTER SORTER', 'BLOCK MOVER',
  'SECTOR SWEEPER', 'DISK DOCTOR', 'HEAD WHISPERER', 'BAD SECTOR HUNTER', 'CONTIGUOUS'];
export const levelTitle = (level) => LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((Math.max(1, level) - 1) / 3))];

// What the drive pays into the Glitchcade's wallet: the same as the other cabinets.
export const COINS = { sector: 2, eye: 10, lair: 10 };

// ── small helpers ──
export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Heat multiplies everything, on the same steps as the other cabinets.
export function heatMultiplier(heat) { return heat >= 75 ? 3 : heat >= 50 ? 2 : heat >= 25 ? 1.5 : 1; }

// ── the ten sectors: Glitch Pong's arenas, each with the one rule that arena has ──
export const SECTORS = [
  { rule: 'standard', name: 'GLITCH ARENA', line: 'NO TRICKS. LEARN THE WELL.' },
  { rule: 'overflow', name: 'STACK OVERFLOW', line: 'THE WELL IS TWO ROWS SHORTER.' },
  { rule: 'panic', name: 'KERNEL PANIC', line: 'LIGHTS OUT. A ROW ONE BLOCK FROM FULL STILL GLOWS.' },
  { rule: 'coolant', name: 'COOLANT LEAK', line: 'ICE. A LANDED PIECE SLIDES ONE MORE COLUMN. TURN IT TO STOP IT.' },
  { rule: 'portal', name: 'QUANTUM SHIFT', line: 'ONE QUANTUM PIECE IN EVERY SET OF SEVEN.' },
  { rule: 'leak', name: 'MEMORY LEAK', line: 'A JUNK ROW RISES EVERY 30 SECONDS. IT ALWAYS HAS A GAP.' },
  { rule: 'echo', name: 'ECHO', line: 'EVERY FIFTH PIECE REPEATS THE ONE BEFORE IT.' },
  { rule: 'defrag', name: 'DEFRAG', line: 'EVERY 20 SECONDS, LOOSE BLOCKS DROP INTO THE GAPS UNDER THEM.' },
  { rule: 'train', name: 'LAST TRAIN', line: 'A TRAIN SHOVES ONE ROW ALONG EVERY 15 SECONDS. SIGNALS FLASH FIRST.' },
  { rule: 'lair', name: "THE EYE'S LAIR", line: 'IT IS HERE THE WHOLE TIME. PUT A PIECE UNDER ITS GAZE.' }
];
export const LAST_SECTOR = SECTORS.length;
export function sectorSpec(n) { return SECTORS[(n - 1) % SECTORS.length]; }
// after the tenth sector the ten come round again, faster
export function tierOf(n) { return Math.floor((n - 1) / SECTORS.length); }
export function gravity(n) { return Math.max(TUNE.GRAVITY_MIN, TUNE.GRAVITY * Math.pow(TUNE.GRAVITY_STEP, n - 1)); }
export function linesFor(n) { return TUNE.LINES_BASE + ((n - 1) % SECTORS.length) + 1; }
export function rowsFor(n) { return sectorSpec(n).rule === 'overflow' ? 18 : 20; }

// ═══════════════════════════════════════════════════════════════════════════
// THE PIECES
// Seven of four blocks, and the domino a Split power-up makes. Each is given
// in its spawn rotation inside a square box; the other three rotations are
// that one turned about the box's centre.
// ═══════════════════════════════════════════════════════════════════════════
export const KINDS = ['I', 'O', 'T', 'S', 'Z', 'J', 'L', 'D'];
export const SEVEN = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
export const COLORS = {
  I: '#71efff', O: '#ffd27a', T: '#9a5dff', S: '#50fa7b', Z: '#ff4d6d', J: '#4d7bff', L: '#ff9a3d', D: '#eef7ff'
};
const BASE = {
  I: { n: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  O: { n: 4, cells: [[1, 0], [2, 0], [1, 1], [2, 1]], fixed: true },
  T: { n: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  S: { n: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  Z: { n: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  J: { n: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { n: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  D: { n: 2, cells: [[0, 0], [1, 0]] }
};
export const SHAPES = {};
for (const k of KINDS) {
  const b = BASE[k], rots = [b.cells];
  for (let r = 1; r < 4; r++) rots.push(b.fixed ? b.cells : rots[r - 1].map(([x, y]) => [b.n - 1 - y, x]));
  SHAPES[k] = rots;
}
// cell codes on the board: 1–8 are the pieces' own colours, then the glitched ones
export const CODE = { CORRUPT: 20, BAD: 21, CRACKED: 22, JUNK: 23 };
export const codeOf = (k) => KINDS.indexOf(k) + 1;
export const kindOfCode = (c) => KINDS[c - 1] || null;

// Wall kicks: when a turn doesn't fit, these nudges are tried in order. (x, y)
// with y going down. One table for the long piece, one for the rest.
const KICKS = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]
};
const KICKS_I = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]], '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]], '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]], '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]], '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
};

export function pieceCells(p, rot = p.rot, x = p.x, y = p.y, k = p.k) {
  return SHAPES[k][rot].map(([cx, cy]) => [x + cx, y + cy]);
}
// Is a cell taken, or outside the well? Above the top is open air.
export function blocked(s, x, y) {
  if (x < 0 || x >= COLS || y >= s.H) return true;
  return y >= 0 && s.board[y][x] !== 0;
}
export function fits(s, p, rot = p.rot, x = p.x, y = p.y, k = p.k) {
  for (const [cx, cy] of pieceCells(p, rot, x, y, k)) if (blocked(s, cx, cy)) return false;
  return true;
}
// how far the piece would fall from where it is
export function dropDistance(s, p) {
  let d = 0;
  while (fits(s, p, p.rot, p.x, p.y + d + 1)) d++;
  return d;
}
export const ghostY = (s) => (s.piece ? s.piece.y + dropDistance(s, s.piece) : 0);

// ═══════════════════════════════════════════════════════════════════════════
// A RUN
// ═══════════════════════════════════════════════════════════════════════════
const emptyRow = () => new Array(COLS).fill(0);
export function createRun(opts = {}) {
  const seed = opts.seed === undefined ? (Math.random() * 2 ** 31) | 0 : opts.seed;
  const difficulty = cleanDifficulty(opts.difficulty);
  const diff = DIFFICULTY[difficulty];
  const up = Object.assign({}, opts.upgrades || {});
  const R = (id) => up[id] || 0;
  const s = {
    seed, rng: mulberry32(seed),
    difficulty, diff, scoreMult: difficultyOf(difficulty).score, up,
    lockDelay: diff.lock + 0.1 * R('sticky'), warnMult: 1 + 0.25 * R('early_warning'), fallMult: diff.gravity * (1 + 0.08 * R('underclock')),
    coldUsed: false,
    n: 0, tier: 0, rule: 'standard', name: '', rows: 20, H: 20 + HIDDEN,
    board: [], pw: [],
    piece: null, hold: null, holdUsed: false,
    queue: [], bag: [], dealt: 0, lastKind: null,
    phase: 'intro', phaseT: TUNE.INTRO,
    t: 0, sectorT: 0,
    score: 0, lines: 0, combo: -1, b2b: false,
    heat: 0, critical: false,
    backups: diff.backups + R('spare_backup'),
    stepCool: 0, shield: false, strike: false,
    glitchT: TUNE.GLITCH_EVERY, glitch: null, packetT: 0,
    spreadT: TUNE.SPREAD_EVERY, spread: null,
    eye: null, eyePaid: false, lairT: TUNE.LAIR_FIRST,
    junkT: TUNE.JUNK_FIRST, junk: null,
    cascadeT: TUNE.CASCADE_FIRST, cascade: null,
    trainT: TUNE.TRAIN_FIRST, train: null,
    moods: opts.moods !== false,
    events: [],
    stats: {
      lines: 0, clears: 0, quads: 0, quarantined: 0, closeCalls: 0, eyes: 0, staring: 0,
      topOuts: 0, shields: 0, sectors: 0, coins: 0, pieces: 0, maxCombo: 0, glitches: 0,
      steps: 0, powers: 0, criticals: 0,
      time: 0, cause: '', restored: false
    }
  };
  beginSector(s, opts.sector || 1);
  return s;
}

function emit(s, type, detail) { s.events.push(Object.assign({ type }, detail)); }

function beginSector(s, n) {
  const spec = sectorSpec(n);
  s.n = n; s.tier = tierOf(n); s.rule = spec.rule; s.name = spec.name;
  s.rows = rowsFor(n); s.H = s.rows + HIDDEN;
  s.board = Array.from({ length: s.H }, emptyRow);
  s.pw = Array.from({ length: s.H }, emptyRow);
  s.piece = null; s.hold = null; s.holdUsed = false;
  s.lines = 0; s.combo = -1; s.b2b = false;
  s.phase = 'intro'; s.phaseT = TUNE.INTRO; s.sectorT = 0;
  s.glitch = null; s.packetT = 0; s.spread = null; s.spreadT = TUNE.SPREAD_EVERY;
  s.glitchT = TUNE.GLITCH_EVERY * s.diff.glitch;
  s.coldUsed = false;
  if (U(s, 'boot_shield')) s.shield = true;
  if (U(s, 'preheat') && s.heat < 20) s.heat = 20;
  s.eye = null; s.eyePaid = false; s.lairT = TUNE.LAIR_FIRST;
  s.junk = null; s.junkT = TUNE.JUNK_FIRST;
  s.cascade = null; s.cascadeT = TUNE.CASCADE_FIRST;
  s.train = null; s.trainT = TUNE.TRAIN_FIRST;
  s.queue = []; s.bag = []; s.lastKind = null;
  fillQueue(s);
  emit(s, 'sector', { n, rule: s.rule, name: s.name, lines: linesFor(n) });
}

// after the tenth sector: the ten come round again, faster
export function continueRun(s) {
  if (s.phase !== 'won') return;
  beginSector(s, s.n + 1);
}

// ── dealing: shuffled sets of seven ──
function nextFromBag(s) {
  if (!s.bag.length) {
    s.bag = SEVEN.slice();
    for (let i = s.bag.length - 1; i > 0; i--) { const j = Math.floor(s.rng() * (i + 1)); [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]; }
    // QUANTUM SHIFT: one piece in every set of seven is quantum
    s.bagQuantum = s.rule === 'portal' ? Math.floor(s.rng() * 7) : -1;
  }
  const k = s.bag.shift();
  const quantum = s.bagQuantum === s.bag.length;
  return { k, quantum };
}
function deal(s) {
  let item;
  // ECHO: every fifth piece repeats the one before it
  if (s.rule === 'echo' && s.dealt % TUNE.ECHO_EVERY === TUNE.ECHO_EVERY - 1 && s.lastKind) item = { k: s.lastKind, echo: true };
  else {
    const { k, quantum } = nextFromBag(s);
    item = { k };
    if (quantum) item.q = otherKind(s, k);
  }
  s.dealt++;
  s.lastKind = item.k;
  // now and then one block of a piece is a power cell
  if (s.n > 1 && s.rng() < TUNE.POWER_CHANCE * (1 + 0.3 * U(s, 'power_luck'))) item.power = { i: Math.floor(s.rng() * 4), kind: ['shield', 'strike', 'split'][Math.floor(s.rng() * 3)] };
  return item;
}
function otherKind(s, k) {
  const others = SEVEN.filter((o) => o !== k);
  return others[Math.floor(s.rng() * others.length)];
}
function fillQueue(s) { while (s.queue.length < 5) s.queue.push(deal(s)); }

function makePiece(item) {
  const k = item.k;
  const x = k === 'O' ? 3 : k === 'D' ? 4 : 3;
  return {
    k, rot: 0, x, y: 0, q: item.q || null, qT: 0, echo: !!item.echo, power: item.power || null,
    lockT: 0, resets: 0, lowest: 0, fallT: 0, grounded: false, lastMove: 0, slid: false, id: Math.random()
  };
}

function spawn(s, item) {
  const p = makePiece(item || s.queue.shift());
  fillQueue(s);
  s.piece = p;
  s.holdUsed = s.holdUsed && !!item;
  if (!fits(s, p)) { topOut(s, 'spawn'); return; }
  // it appears in the hidden rows and drops straight into view if it can
  if (fits(s, p, p.rot, p.x, p.y + 1)) p.y++;
  p.lowest = p.y;
  s.stats.pieces++;
  emit(s, 'spawn', { k: p.k, quantum: !!p.q, power: p.power ? p.power.kind : '' });
}

// ═══════════════════════════════════════════════════════════════════════════
// MOVING THE PIECE
// ═══════════════════════════════════════════════════════════════════════════
function touched(p) {
  // a move or turn on the floor buys a little more time, but not forever
  if (p.grounded && p.resets < TUNE.LOCK_RESETS) { p.lockT = 0; p.resets++; }
}
function move(s, dx) {
  const p = s.piece;
  if (!p || !fits(s, p, p.rot, p.x + dx, p.y)) return false;
  p.x += dx; p.lastMove = dx;
  touched(p);
  emit(s, 'move', { dx });
  return true;
}
function rotate(s, dir) {
  const p = s.piece;
  if (!p || p.k === 'O') return false;
  const to = (p.rot + (dir > 0 ? 1 : 3)) % 4;
  const table = p.k === 'I' ? KICKS_I : KICKS;
  for (const [dx, dy] of table[`${p.rot}>${to}`]) {
    if (fits(s, p, to, p.x + dx, p.y + dy)) {
      p.rot = to; p.x += dx; p.y += dy; p.lastMove = 0;
      touched(p);
      emit(s, 'rotate', { dir });
      return true;
    }
  }
  return false;
}
// THE GLITCH STEP: one column sideways, or two, through whatever is in between.
// Only spent if it gets the piece somewhere.
function glitchStep(s, dir) {
  const p = s.piece;
  if (!p || s.stepCool > 0) return false;
  for (const d of [1, 2]) {
    if (fits(s, p, p.rot, p.x + dir * d, p.y)) {
      const through = d === 2 || !fits(s, p, p.rot, p.x + dir, p.y);
      p.x += dir * d; p.lastMove = dir;
      touched(p);
      s.stepCool = TUNE.STEP_COOL - 1.5 * U(s, 'quick_step');
      s.stats.steps++;
      emit(s, 'step', { dir, d, through });
      return true;
    }
  }
  return false;
}
function hardDrop(s) {
  const p = s.piece;
  const d = dropDistance(s, p);
  p.y += d;
  addScore(s, d * TUNE.HARD_PT);
  emit(s, 'hardDrop', { rows: d, k: p.k, cells: pieceCells(p) });
  lock(s);
}
function holdPiece(s) {
  const p = s.piece;
  if (!p || s.holdUsed) return false;
  const keep = { k: p.k, q: p.q, power: p.power };
  const back = s.hold;
  s.hold = keep;
  s.holdUsed = true;
  emit(s, 'hold', { k: p.k });
  if (back) spawn(s, back);
  else spawn(s);
  s.holdUsed = true;
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════
// LOCKING, CLEARING, SCORING
// ═══════════════════════════════════════════════════════════════════════════
// every score goes through here, and is scaled by the difficulty
function addScore(s, n) { const v = Math.round(n * (s.scoreMult || 1)); s.score += v; return v; }
function addHeat(s, n) {
  const before = s.heat;
  s.heat = clamp(s.heat + n, 0, 100);
  if (before < TUNE.CRITICAL && s.heat >= TUNE.CRITICAL) { s.critical = true; s.stats.criticals++; emit(s, 'heatCritical', {}); }
  if (s.heat < TUNE.CRITICAL) s.critical = false;
}

function lock(s) {
  const p = s.piece;
  // COOLANT LEAK: a landed piece slides one more column the way it last moved, unless it was turned
  if (s.rule === 'coolant' && !p.slid && p.lastMove) {
    p.slid = true;
    if (fits(s, p, p.rot, p.x + p.lastMove, p.y)) {
      p.x += p.lastMove;
      emit(s, 'slide', { dx: p.lastMove });
      if (fits(s, p, p.rot, p.x, p.y + 1)) { p.grounded = false; p.lockT = 0; return; }   // off the edge: it falls on
    }
  }
  const cells = pieceCells(p);
  const code = codeOf(p.k);
  cells.forEach(([x, y], i) => {
    if (y < 0) return;
    s.board[y][x] = code;
    s.pw[y][x] = p.power && p.power.i === i ? p.power.kind : 0;
  });
  s.piece = null;
  emit(s, 'lock', { k: p.k, cells });
  // locked entirely above the well, or partly off the top of it: the drive is full
  if (cells.every(([, y]) => y < HIDDEN) || cells.some(([, y]) => y < 0)) { topOut(s, 'lockout'); return; }
  if (!clearRows(s, false)) addHeat(s, -TUNE.HEAT_PIECE * s.diff.heat);
  if (s.phase === 'play' && !s.piece) spawn(s);
}

const isFull = (row) => row.every((c) => c !== 0);
function stackTop(s) {
  for (let y = 0; y < s.H; y++) if (s.board[y].some((c) => c !== 0)) return y;
  return s.H;
}
export const corruptCount = (s) => s.board.reduce((a, row) => a + row.filter((c) => c === CODE.CORRUPT).length, 0);

// Clear every full row. A row holding a bad sector doesn't go: it empties
// except for the bad blocks, which crack, and need that row filled once more.
function clearRows(s, cascade) {
  const full = [];
  for (let y = 0; y < s.H; y++) if (isFull(s.board[y])) full.push(y);
  if (!full.length) { s.combo = -1; return 0; }
  const close = stackTop(s) < HIDDEN + TUNE.CLOSE_ROWS;
  let quarantine = 0;
  const powers = [];
  const gone = [], cracked = [];
  for (const y of full) {
    const row = s.board[y];
    quarantine += row.filter((c) => c === CODE.CORRUPT).length;
    for (let x = 0; x < COLS; x++) if (s.pw[y][x]) powers.push(s.pw[y][x]);
    if (row.includes(CODE.BAD)) cracked.push(y); else gone.push(y);
  }
  // POWER STRIKE: the row under the lowest one cleared goes too
  let struck = -1;
  if (s.strike) {
    const below = Math.max(...full) + 1;
    if (below < s.H && s.board[below].some((c) => c !== 0) && !s.board[below].includes(CODE.BAD)) { struck = below; gone.push(below); }
    s.strike = false;
    if (struck >= 0) emit(s, 'strike', { y: struck });
  }
  emit(s, 'clear', { rows: full.concat(struck >= 0 ? [struck] : []), cracked, cascade: !!cascade });
  for (const y of cracked) {
    s.board[y] = s.board[y].map((c) => (c === CODE.BAD ? CODE.CRACKED : 0));
    s.pw[y] = emptyRow();
  }
  for (const y of gone.sort((a, b) => b - a)) { s.board.splice(y, 1); s.pw.splice(y, 1); }
  for (let i = 0; i < gone.length; i++) { s.board.unshift(emptyRow()); s.pw.unshift(emptyRow()); }

  const n = full.length + (struck >= 0 ? 1 : 0);
  const quad = n >= 4;
  const mult = heatMultiplier(s.heat);
  let pts = (TUNE.CLEAR_PTS[Math.min(4, n)] + Math.max(0, n - 4) * TUNE.EXTRA_ROW) * ((s.n - 1) % SECTORS.length + 1 + s.tier);
  const b2b = quad && s.b2b;
  if (b2b) pts *= TUNE.B2B;
  s.b2b = quad;
  s.combo++;
  pts += TUNE.COMBO * (1 + 0.25 * U(s, 'combo')) * s.combo * ((s.n - 1) % SECTORS.length + 1);
  pts = Math.round(pts * mult);
  if (cascade) pts += TUNE.CASCADE * n;
  if (close) pts += TUNE.CLOSE_CALL * ((s.n - 1) % SECTORS.length + 1);
  pts += Math.round(quarantine * TUNE.QUARANTINE * mult);
  pts = addScore(s, pts);
  s.lines += n;
  s.stats.lines += n; s.stats.clears++;
  if (quad) s.stats.quads++;
  if (close) s.stats.closeCalls++;
  s.stats.quarantined += quarantine;
  s.stats.maxCombo = Math.max(s.stats.maxCombo, s.combo);
  addHeat(s, TUNE.HEAT_CLEAR[Math.min(4, n)] + (b2b ? TUNE.HEAT_B2B : 0) + (close ? TUNE.HEAT_CLOSE : 0) + quarantine * TUNE.HEAT_QUARANTINE);
  emit(s, 'cleared', { n, pts, quad, b2b, combo: s.combo, close, quarantine, cascade: !!cascade, lines: s.lines, goal: linesFor(s.n) });
  for (const kind of powers) power(s, kind);
  if (s.lines >= linesFor(s.n) && s.phase === 'play') sectorClear(s);
  return n;
}

function power(s, kind) {
  if (kind === 'shield') s.shield = true;
  else if (kind === 'strike') s.strike = true;
  else if (kind === 'split') s.queue.unshift({ k: 'D' }, { k: 'D' });
  s.stats.powers++;
  emit(s, 'power', { kind });
}

// The stack reached the top. A backup restores the drive: the top half of
// the well is wiped and you go on. A Phase Shield does it for free.
function topOut(s, cause) {
  // COLD BACKUP takes the first one in a sector; a Phase Shield the next
  const cold = U(s, 'cold_backup') && !s.coldUsed;
  const shielded = cold || s.shield;
  if (cold) s.coldUsed = true;
  else if (shielded) { s.shield = false; s.stats.shields++; }
  else { s.backups--; s.stats.topOuts++; s.stats.cause = cause; }
  s.combo = -1; s.b2b = false;
  const wipe = HIDDEN + Math.floor(s.rows * (U(s, 'trim') ? 2 / 3 : 1 / 2));
  for (let y = 0; y < wipe; y++) { s.board[y] = emptyRow(); s.pw[y] = emptyRow(); }
  s.piece = null;
  s.glitch = null; s.spread = null; s.junk = null; s.cascade = null; s.train = null;
  if (!shielded) addHeat(s, -TUNE.HEAT_LOSS);
  emit(s, shielded ? 'shieldUsed' : 'topOut', { backups: s.backups, cause, cold });
  if (s.backups <= 0) { s.phase = 'over'; emit(s, 'gameOver', {}); return; }
  spawn(s);
}

function sectorClear(s) {
  const n = s.n;
  const lair = s.rule === 'lair';
  const coins = lair ? COINS.lair : COINS.sector;
  const bonus = addScore(s, 500 + 100 * n);
  // a backup back every third sector, up to the most you can carry
  const extra = n % 3 === 0 && s.backups < Math.max(TUNE.MAX_BACKUPS, s.diff.backups + U(s, 'spare_backup'));
  if (extra) s.backups++;
  s.stats.sectors++;
  s.stats.coins += coins;
  s.piece = null; s.eye = null;
  s.phase = 'clear'; s.phaseT = TUNE.CLEAR;
  emit(s, 'sectorClear', { n, coins, bonus, extra, lair });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE CONTROLLED GLITCHES
// Each is planned, shown for its warning time, checked again, and only then
// done. None happens while a piece is settling on the floor; none touches the
// rows where pieces appear.
// ═══════════════════════════════════════════════════════════════════════════
function glitchEvery(s) {
  return (s.heat >= TUNE.CRITICAL ? TUNE.GLITCH_EVERY_CRITICAL : s.heat >= 50 ? TUNE.GLITCH_EVERY_HOT : TUNE.GLITCH_EVERY) * s.diff.glitch;
}
const pick = (s, list) => list[Math.floor(s.rng() * list.length) % list.length];
function blocksIn(s, y) { return s.board[y].filter((c) => c !== 0).length; }
function pieceBottom(s) { return s.piece ? Math.max(...pieceCells(s.piece).map(([, y]) => y)) : -99; }

// Rows a shift or a train may move: below the top of the well, with something
// in them, and far enough under the falling piece that it can't be caught.
function shiftableRows(s) {
  const out = [];
  const below = pieceBottom(s) + TUNE.SHIFT_CLEAR;
  for (let y = HIDDEN + TUNE.SAFE_TOP; y < s.H; y++) {
    const n = blocksIn(s, y);
    if (n > 0 && n < COLS && y > below) out.push(y);
  }
  return out;
}
function teleportMoves(s) {
  const p = s.piece;
  if (!p || p.grounded || dropDistance(s, p) < 3) return [];
  return [-2, -1, 1, 2].filter((dx) => fits(s, p, p.rot, p.x + dx, p.y));
}
function normalCells(s) {
  const out = [];
  for (let y = HIDDEN; y < s.H; y++) for (let x = 0; x < COLS; x++) {
    const c = s.board[y][x];
    if ((c >= 1 && c <= 8) || c === CODE.JUNK) out.push([x, y]);
  }
  return out;
}

function planGlitch(s) {
  const options = [];
  const corrupting = corruptCount(s) < TUNE.CORRUPT_MAX && normalCells(s).length > 0;
  if (corrupting) options.push(['corrupt', 3]);
  if (shiftableRows(s).length) options.push(['shift', 2]);
  if (teleportMoves(s).length) options.push(['teleport', 2]);
  if (s.packetT <= 0) options.push(['packet', 1.5]);
  if (s.queue[0] && !s.queue[0].q && s.queue[0].k !== 'D') options.push(['quantum', 1.5]);
  if (!options.length) return;
  let r = s.rng() * options.reduce((a, o) => a + o[1], 0), kind = options[0][0];
  for (const [k, w] of options) { r -= w; if (r <= 0) { kind = k; break; } }
  const g = { kind, t: TUNE.WARN[kind] * s.warnMult, warn: TUNE.WARN[kind] * s.warnMult };
  if (kind === 'corrupt') g.cell = pick(s, normalCells(s));
  else if (kind === 'shift') { g.y = pick(s, shiftableRows(s)); g.dir = s.rng() < 0.5 ? -1 : 1; }
  else if (kind === 'teleport') { g.dx = pick(s, teleportMoves(s)); g.id = s.piece.id; }
  s.glitch = g;
  emit(s, 'glitchWarn', Object.assign({}, g));
}

// Shift a row along by `dir`, wrapping round the edges.
function shiftRow(s, y, dir) {
  const rot = (row) => (dir > 0 ? [row[COLS - 1], ...row.slice(0, COLS - 1)] : [...row.slice(1), row[0]]);
  s.board[y] = rot(s.board[y]);
  s.pw[y] = rot(s.pw[y]);
}

function doGlitch(s) {
  const g = s.glitch;
  s.glitch = null;
  let done = false;
  if (g.kind === 'corrupt') {
    const [x, y] = g.cell;
    const c = s.board[y] && s.board[y][x];
    if (((c >= 1 && c <= 8) || c === CODE.JUNK) && corruptCount(s) < TUNE.CORRUPT_MAX) { s.board[y][x] = CODE.CORRUPT; done = true; }
  } else if (g.kind === 'shift') {
    if (shiftableRows(s).includes(g.y)) { shiftRow(s, g.y, g.dir); done = true; }
  } else if (g.kind === 'teleport') {
    const p = s.piece;
    if (p && p.id === g.id && !p.grounded && fits(s, p, p.rot, p.x + g.dx, p.y)) { p.x += g.dx; done = true; }
  } else if (g.kind === 'packet') { s.packetT = TUNE.PACKET_T; done = true; }
  else if (g.kind === 'quantum') {
    const next = s.queue[0];
    if (next && !next.q && next.k !== 'D') { next.q = otherKind(s, next.k); done = true; }
  }
  if (done) s.stats.glitches++;
  emit(s, done ? 'glitch' : 'glitchFizzle', Object.assign({}, g));
}

// Corruption spreads to one neighbouring block every few seconds, after a warning.
function planSpread(s) {
  const from = [];
  for (let y = HIDDEN; y < s.H; y++) for (let x = 0; x < COLS; x++) if (s.board[y][x] === CODE.CORRUPT) from.push([x, y]);
  const pairs = [];
  for (const [x, y] of from) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= COLS || ny < HIDDEN || ny >= s.H) continue;
      const c = s.board[ny][nx];
      if ((c >= 1 && c <= 8) || c === CODE.JUNK) pairs.push({ from: [x, y], to: [nx, ny] });
    }
  }
  if (!pairs.length || from.length >= TUNE.CORRUPT_MAX) return;
  s.spread = Object.assign(pick(s, pairs), { t: TUNE.SPREAD_WARN * s.warnMult, warn: TUNE.SPREAD_WARN * s.warnMult });
  emit(s, 'spreadWarn', { to: s.spread.to });
}
function doSpread(s) {
  const { to } = s.spread;
  s.spread = null;
  const c = s.board[to[1]] && s.board[to[1]][to[0]];
  if (((c >= 1 && c <= 8) || c === CODE.JUNK) && corruptCount(s) < TUNE.CORRUPT_MAX) {
    s.board[to[1]][to[0]] = CODE.CORRUPT;
    emit(s, 'spread', { to });
  }
}

// ── the sectors' own rules ──
// MEMORY LEAK: a junk row rises from the floor, always with one gap. It never
// rises when the stack is near the top: it can push, it can't push you out.
function planJunk(s) {
  if (stackTop(s) < HIDDEN + TUNE.SAFE_TOP) return;
  s.junk = { t: TUNE.JUNK_WARN, warn: TUNE.JUNK_WARN, gap: Math.floor(s.rng() * COLS) };
  emit(s, 'junkWarn', { gap: s.junk.gap });
}
function doJunk(s) {
  const { gap } = s.junk;
  s.junk = null;
  if (stackTop(s) < HIDDEN + TUNE.SAFE_TOP) { emit(s, 'junkFizzle', {}); return; }
  s.board.shift(); s.pw.shift();
  const row = new Array(COLS).fill(CODE.JUNK);
  row[gap] = 0;
  s.board.push(row); s.pw.push(emptyRow());
  const p = s.piece;
  if (p && !fits(s, p)) p.y--;                  // the falling piece is lifted with the stack
  emit(s, 'junk', { gap });
}
// DEFRAG: loose blocks drop down the gaps under them, column by column. The
// falling piece is in the way like any other block.
function doCascade(s) {
  s.cascade = null;
  const p = s.piece;
  const held = new Set(p ? pieceCells(p).map(([x, y]) => x + ',' + y) : []);
  let moved = 0;
  for (let x = 0; x < COLS; x++) {
    for (let y = s.H - 2; y >= 0; y--) {
      if (s.board[y][x] === 0) continue;
      let to = y;
      while (to + 1 < s.H && s.board[to + 1][x] === 0 && !held.has(x + ',' + (to + 1))) to++;
      if (to !== y) {
        s.board[to][x] = s.board[y][x]; s.board[y][x] = 0;
        s.pw[to][x] = s.pw[y][x]; s.pw[y][x] = 0;
        moved++;
      }
    }
  }
  emit(s, 'cascade', { moved });
  if (moved) clearRows(s, true);
}
// LAST TRAIN: one row is shoved one column along, after the signals.
function planTrain(s) {
  const rows = shiftableRows(s);
  if (!rows.length) return;
  s.train = { t: TUNE.TRAIN_WARN, warn: TUNE.TRAIN_WARN, y: pick(s, rows), dir: 1 };
  emit(s, 'trainWarn', { y: s.train.y });
}
function doTrain(s) {
  const { y, dir } = s.train;
  s.train = null;
  if (!shiftableRows(s).includes(y)) { emit(s, 'trainFizzle', {}); return; }
  shiftRow(s, y, dir);
  emit(s, 'train', { y });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE EYE
// It looks at a column for a second, then fires down it. A falling piece in
// that column takes the shot. Anything else, and a bad sector lands on top of
// that column's stack. It never lands in the rows where pieces appear.
// ═══════════════════════════════════════════════════════════════════════════
function startEye(s, lair) {
  s.eye = { shots: 0, total: lair ? TUNE.LAIR_SHOTS : s.diff.eye, gap: TUNE.EYE_FIRST, aim: null, blocked: 0, lair };
  s.glitch = null;
  emit(s, 'eyeArrive', { lair });
}
function aimColumn(s) {
  const p = s.piece;
  if (!p) return Math.floor(s.rng() * COLS);
  const xs = pieceCells(p).map(([x]) => x);
  const mid = Math.round((Math.min(...xs) + Math.max(...xs)) / 2);
  return clamp(mid + Math.floor(s.rng() * (TUNE.EYE_SPREAD * 2 + 1)) - TUNE.EYE_SPREAD, 0, COLS - 1);
}
function eyeFire(s) {
  const e = s.eye, col = e.aim.col;
  e.aim = null;
  e.shots++;
  const p = s.piece;
  const blockedBy = p && pieceCells(p).some(([x]) => x === col);
  let landed = -1;
  if (blockedBy) e.blocked++;
  else {
    let y = 0;
    while (y < s.H && s.board[y][col] === 0) y++;
    const at = y - 1;
    if (at >= HIDDEN + 1) { s.board[at][col] = CODE.BAD; s.pw[at][col] = 0; landed = at; }
  }
  emit(s, 'eyeShot', { col, blocked: !!blockedBy, y: landed });
  if (e.shots >= e.total) {
    const perfect = e.blocked === e.total;
    let pts = e.lair ? TUNE.LAIR_PTS : TUNE.EYE_BONUS;
    if (perfect && !e.lair) { pts += TUNE.STARING; s.stats.staring++; }
    addScore(s, pts);
    let coins = 0;
    if (!e.lair) {
      s.stats.eyes++;
      s.heat = TUNE.HEAT_AFTER_EYE; s.critical = false;
      if (!s.eyePaid) { s.eyePaid = true; coins = COINS.eye; s.stats.coins += coins; }
    }
    emit(s, 'eyeGone', { pts, perfect, lair: e.lair, coins });
    s.eye = null;
  } else e.gap = TUNE.EYE_GAP;
}

// ═══════════════════════════════════════════════════════════════════════════
// ONE STEP
// `input` is { actions: [...], soft }. Actions are taken in order and the list
// is emptied: 'left' 'right' 'cw' 'ccw' 'hard' 'hold' 'stepL' 'stepR'.
// `soft` is held.
// ═══════════════════════════════════════════════════════════════════════════
export function step(s, input, dt) {
  const actions = input && input.actions ? input.actions : [];
  if (s.phase === 'over' || s.phase === 'won') { actions.length = 0; return; }
  s.t += dt;
  if (s.phase === 'intro') {
    s.phaseT -= dt;
    actions.length = 0;
    if (s.phaseT <= 0) { s.phase = 'play'; emit(s, 'go', {}); spawn(s); }
    return;
  }
  if (s.phase === 'clear') {
    s.phaseT -= dt;
    actions.length = 0;
    if (s.phaseT <= 0) {
      if (s.n === LAST_SECTOR) { s.phase = 'won'; s.stats.restored = true; emit(s, 'restored', {}); }
      else beginSector(s, s.n + 1);
    }
    return;
  }
  s.sectorT += dt;
  s.stats.time += dt;
  s.stepCool = Math.max(0, s.stepCool - dt);
  s.packetT = Math.max(0, s.packetT - dt);

  // the player
  for (const a of actions) {
    if (!s.piece || s.phase !== 'play') break;
    if (a === 'left') move(s, -1);
    else if (a === 'right') move(s, 1);
    else if (a === 'cw') rotate(s, 1);
    else if (a === 'ccw') rotate(s, -1);
    else if (a === 'stepL') glitchStep(s, -1);
    else if (a === 'stepR') glitchStep(s, 1);
    else if (a === 'hold') holdPiece(s);
    else if (a === 'hard') hardDrop(s);
  }
  actions.length = 0;
  if (s.phase !== 'play') return;

  // gravity, and the piece settling
  const p = s.piece;
  if (p) {
    // a quantum piece flips between its two shapes on a steady beat
    if (p.q) {
      p.qT += dt;
      if (p.qT >= TUNE.QUANTUM_BEAT) {
        p.qT -= TUNE.QUANTUM_BEAT;
        if (fits(s, p, p.rot, p.x, p.y, p.q)) { const k = p.k; p.k = p.q; p.q = k; emit(s, 'quantumFlip', { k: p.k }); }
      }
    }
    const soft = !!(input && input.soft);
    p.fallT += dt * (soft ? TUNE.SOFT : 1);
    const g = gravity(s.n) * s.fallMult;
    while (p.fallT >= g && s.piece === p) {
      p.fallT -= g;
      if (fits(s, p, p.rot, p.x, p.y + 1)) {
        p.y++;
        if (soft) addScore(s, TUNE.SOFT_PT);
        if (p.y > p.lowest) { p.lowest = p.y; p.resets = 0; }
      } else { p.fallT = 0; break; }
    }
    p.grounded = !fits(s, p, p.rot, p.x, p.y + 1);
    if (p.grounded) {
      p.lockT += dt;
      if (p.lockT >= s.lockDelay) lock(s);
    } else p.lockT = 0;
  } else spawn(s);
  if (s.phase !== 'play') return;

  // corruption on the board keeps the drive warm
  const corrupt = corruptCount(s);
  if (corrupt) addHeat(s, corrupt * TUNE.HEAT_CORRUPT * dt);
  if (s.heat >= 100 && !s.eye) startEye(s, false);

  // THE EYE
  if (s.eye) {
    const e = s.eye;
    if (e.aim) { e.aim.t -= dt; if (e.aim.t <= 0) eyeFire(s); }
    else { e.gap -= dt; if (e.gap <= 0) { e.aim = { col: aimColumn(s), t: TUNE.EYE_WARN, warn: TUNE.EYE_WARN }; emit(s, 'eyeAim', { col: e.aim.col }); } }
  } else if (s.rule === 'lair') {
    s.lairT -= dt;
    if (s.lairT <= 0) { s.lairT = TUNE.LAIR_EVERY; startEye(s, true); }
  }

  const settling = s.piece && s.piece.grounded;
  // the glitches (paused while THE EYE is here)
  if (!s.eye) {
    if (s.glitch) {
      s.glitch.t = Math.max(0, s.glitch.t - dt);
      if (s.glitch.t <= 0 && !settling) doGlitch(s);
    } else if (s.heat >= TUNE.GLITCH_HEAT) {
      s.glitchT -= dt;
      if (s.glitchT <= 0) { s.glitchT = glitchEvery(s); planGlitch(s); }
    }
  }
  // corruption spreading
  if (s.spread) {
    s.spread.t = Math.max(0, s.spread.t - dt);
    if (s.spread.t <= 0 && !settling) doSpread(s);
  } else if (corruptCount(s) > 0) {
    s.spreadT -= dt;
    if (s.spreadT <= 0) { s.spreadT = TUNE.SPREAD_EVERY; planSpread(s); }
  }
  // the sector's rule
  if (s.rule === 'leak') {
    if (s.junk) { s.junk.t -= dt; if (s.junk.t <= 0 && !settling) doJunk(s); }
    else { s.junkT -= dt; if (s.junkT <= 0) { s.junkT = TUNE.JUNK_EVERY; planJunk(s); } }
  } else if (s.rule === 'defrag') {
    if (s.cascade) { s.cascade.t -= dt; if (s.cascade.t <= 0 && !settling) doCascade(s); }
    else { s.cascadeT -= dt; if (s.cascadeT <= 0) { s.cascadeT = TUNE.CASCADE_EVERY; s.cascade = { t: TUNE.CASCADE_WARN, warn: TUNE.CASCADE_WARN }; emit(s, 'cascadeWarn', {}); } }
  } else if (s.rule === 'train') {
    if (s.train) { s.train.t -= dt; if (s.train.t <= 0 && !settling) doTrain(s); }
    else { s.trainT -= dt; if (s.trainT <= 0) { s.trainT = TUNE.TRAIN_EVERY; planTrain(s); } }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// THE BOT — plays the attract mode, and the tests. It sees what a player
// sees: the well, the falling piece, the next one, the hold. For each place
// the piece could go it weighs how the well would look afterwards.
// ═══════════════════════════════════════════════════════════════════════════
function evaluate(s, board, rows) {
  const H = board.length;
  const heights = new Array(COLS).fill(0);
  let holes = 0, covered = 0;
  for (let x = 0; x < COLS; x++) {
    let seen = false, above = 0;
    for (let y = 0; y < H; y++) {
      if (board[y][x] !== 0) { if (!seen) { heights[x] = H - y; seen = true; } above++; }
      else if (seen) { holes++; covered += above; }
    }
  }
  let agg = 0, bump = 0, max = 0, wells = 0;
  for (let x = 0; x < COLS; x++) {
    agg += heights[x]; max = Math.max(max, heights[x]);
    if (x) bump += Math.abs(heights[x] - heights[x - 1]);
    const l = x ? heights[x - 1] : 99, r = x < COLS - 1 ? heights[x + 1] : 99;
    const w = Math.min(l, r) - heights[x];
    if (w > 2) wells += w - 2;
  }
  const danger = Math.max(0, max - (s.rows - 7));
  return -0.51 * agg + 0.76 * rows - 0.36 * holes - 0.18 * bump - 0.05 * covered - 0.3 * wells - 2.5 * danger * danger;
}

// Where `k` would end up if dropped at rotation `rot` and column `x`, and how good that is.
function placement(s, k, rot, x, startY, slideDir) {
  const p = { k, rot, x, y: startY };
  if (!fits(s, p)) return null;
  let y = startY;
  while (fits(s, p, rot, x, y + 1)) y++;
  // COOLANT LEAK: it slides once more the way it last moved, then falls on
  if (s.rule === 'coolant' && slideDir && fits(s, p, rot, x + slideDir, y)) {
    x += slideDir;
    while (fits(s, p, rot, x, y + 1)) y++;
  }
  const board = s.board.map((r) => r.slice());
  let above = true;
  for (const [cx, cy] of pieceCells(p, rot, x, y)) { if (cy >= 0) board[cy][cx] = 1; if (cy >= HIDDEN) above = false; }
  if (above) return { score: -1e9 };
  let rows = 0, corrupt = 0;
  for (let r = board.length - 1; r >= 0; r--) {
    if (board[r].every((c) => c !== 0) && !board[r].includes(CODE.BAD)) {
      corrupt += board[r].filter((c) => c === CODE.CORRUPT).length;
      board.splice(r, 1); board.unshift(emptyRow()); rows++; r++;
    }
  }
  return { score: evaluate(s, board, rows) + corrupt * 0.4, x, y };
}
// Can the piece get from where it is to (rot, x) by turning in place and then sliding?
function reachable(s, p, rot, x) {
  let cur = { k: p.k, rot: p.rot, x: p.x, y: p.y };
  if (rot !== p.rot) {
    let ok = false;
    for (const dy of [0, -1, 1]) if (fits(s, cur, rot, p.x, p.y + dy)) { cur = { k: p.k, rot, x: p.x, y: p.y + dy }; ok = true; break; }
    if (!ok) return null;
  }
  const dir = Math.sign(x - cur.x);
  for (let cx = cur.x; cx !== x; cx += dir) if (!fits(s, cur, rot, cx + dir, cur.y)) return null;
  return cur.y;
}
function best(s, p, noise, rand) {
  let top = null;
  for (let rot = 0; rot < 4; rot++) {
    if (p.k === 'O' && rot) break;
    for (let x = -2; x < COLS; x++) {
      const y0 = reachable(s, p, rot, x);
      if (y0 === null) continue;
      const slide = x !== p.x ? Math.sign(x - p.x) : rot !== p.rot ? 0 : p.lastMove;
      const r = placement(s, p.k, rot, x, y0, slide);
      if (!r) continue;
      const score = r.score + (noise ? (rand() - 0.5) * noise : 0);
      if (!top || score > top.score) top = { rot, x, score };
    }
  }
  return top;
}

// Returns the input for this moment. `skill` 1 plays as well as it can and
// makes every move at once; lower plays a little worse and one move at a time.
export function botInput(s, skill = 1, rand = Math.random) {
  const out = { actions: [], soft: false };
  const p = s.piece;
  if (s.phase !== 'play' || !p) return out;
  const noise = (1 - skill) * 3;
  let plan = best(s, p, noise, rand);
  // would the held piece (or the next one) go somewhere better?
  if (!s.holdUsed && !p.q) {
    const other = s.hold ? s.hold.k : s.queue[0] && s.queue[0].k;
    if (other && other !== p.k) {
      const alt = best(s, Object.assign({}, p, { k: other, rot: 0 }), noise, rand);
      if (alt && plan && alt.score > plan.score + 1.5) { out.actions.push('hold'); return out; }
    }
  }
  if (!plan) { out.actions.push('hard'); return out; }
  // THE EYE is looking at a column: put the piece under its gaze if that can be done, and wait
  const aim = s.eye && s.eye.aim;
  if (aim) {
    const xs = pieceCells(p).map(([x]) => x);
    if (!xs.includes(aim.col) && dropDistance(s, p) > 1) {
      const dx = aim.col < Math.min(...xs) ? -1 : 1;
      if (fits(s, p, p.rot, p.x + dx, p.y)) out.actions.push(dx < 0 ? 'left' : 'right');
      return out;
    }
    if (dropDistance(s, p) > 1) return out;
  }
  const turns = (plan.rot - p.rot + 4) % 4;
  const moves = [];
  if (turns === 1) moves.push('cw'); else if (turns === 3) moves.push('ccw'); else if (turns === 2) moves.push('cw', 'cw');
  const dx = plan.x - p.x;
  for (let i = 0; i < Math.abs(dx); i++) moves.push(dx < 0 ? 'left' : 'right');
  if (skill >= 1) { out.actions.push(...moves, 'hard'); return out; }
  if (moves.length) out.actions.push(moves[0]);
  else out.actions.push('hard');
  return out;
}

// ═══════════════════════════════════════════════════════════════════════════
// AFTER A RUN
// ═══════════════════════════════════════════════════════════════════════════
export const CAUSES = {
  spawn: 'THE STACK REACHED THE TOP',
  lockout: 'A PIECE LOCKED ABOVE THE WELL'
};
export function runRecap(s) {
  return {
    score: Math.floor(s.score),
    sector: s.n,
    sectors: s.stats.sectors,
    lines: s.stats.lines,
    quads: s.stats.quads,
    eyes: s.stats.eyes,
    staring: s.stats.staring,
    quarantined: s.stats.quarantined,
    closeCalls: s.stats.closeCalls,
    maxCombo: Math.max(0, s.stats.maxCombo),
    coins: s.stats.coins,
    restored: s.stats.restored,
    time: Math.round(s.stats.time),
    cause: s.stats.cause ? CAUSES[s.stats.cause] || '' : ''
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// THE SAVE — what BAD SECTOR keeps. Stored in the browser under SAVE_KEY and
// carried by Glitch Pong's save export.
// ═══════════════════════════════════════════════════════════════════════════
export const SAVE_KEY = 'glitchcade_defrag_v1';
export const TOUCH_MODES = ['buttons', 'gestures'];
const DEFAULT_RANKS = {};
export function defaultSave() {
  return {
    ...DEFAULT_RANKS,
    v: 1,
    best: 0, bestSector: 0,
    runs: 0,
    lines: 0, quads: 0,
    topOuts: 0,           // times the stack reached the top
    sectors: 0, eyes: 0, staring: 0,
    restored: 0,          // times the tenth sector has been cleared
    coins: 0,             // coins this cabinet has paid (the arcade's daily board subtracts them)
    seconds: 0,
    // best score on each difficulty, and the lifetime counts the achievements read
    bestEasy: 0, bestMedium: 0, bestHard: 0,
    quarantined: 0, closeCalls: 0, maxCombo: 0, steps: 0, powers: 0, criticals: 0, glitches: 0,
    hardRestored: 0,      // the drive restored on Hard
    cleanRestored: 0,     // ...without losing a backup
    vol: 70, fx: true, moods: true, talk: true, ghost: true,
    touch: 'buttons',     // touch screens: on-screen buttons, or gestures on the well only
    difficulty: 'medium', // the last one picked
    tutorialDone: false,  // the guided first run has been finished or skipped
    xp: 0, credits: 0,    // levels, and what the upgrades are bought with
    upgradesOn: true      // runs use the upgrades bought (off: the game as made)
  };
}
// each upgrade's rank, flat, so the save export carries it
for (const u of UPGRADES) DEFAULT_RANKS['up_' + u.id] = 0;
const COUNTS = ['xp', 'credits', ...Object.keys(DEFAULT_RANKS), 'best', 'bestSector', 'runs', 'lines', 'quads', 'topOuts', 'sectors', 'eyes', 'staring', 'restored', 'coins', 'seconds',
  'bestEasy', 'bestMedium', 'bestHard', 'quarantined', 'closeCalls', 'maxCombo', 'steps', 'powers', 'criticals', 'glitches', 'hardRestored', 'cleanRestored'];
export const bestKey = (difficulty) => 'best' + cleanDifficulty(difficulty)[0].toUpperCase() + cleanDifficulty(difficulty).slice(1);
const int = (v, lo = 0, hi = 1e9) => { const n = Number(v); return Number.isFinite(n) ? clamp(Math.floor(n), lo, hi) : lo; };
export function sanitizeSave(v) {
  const out = defaultSave();
  if (!v || typeof v !== 'object') return out;
  for (const k of COUNTS) out[k] = int(v[k]);
  out.vol = v.vol === undefined ? 70 : int(v.vol, 0, 100);
  for (const k of ['fx', 'moods', 'talk', 'ghost']) out[k] = v[k] === undefined ? true : !!v[k];
  out.touch = TOUCH_MODES.includes(v.touch) ? v.touch : 'buttons';
  out.difficulty = cleanDifficulty(v.difficulty);
  out.tutorialDone = !!v.tutorialDone;
  out.upgradesOn = v.upgradesOn === undefined ? true : !!v.upgradesOn;
  for (const u of UPGRADES) out['up_' + u.id] = int(v['up_' + u.id], 0, u.max);
  return out;
}
// ═══════════════════════════════════════════════════════════════════════════
// ACHIEVEMENTS — counters and goals, as Glitch Pong's are (the engine is in
// glitchcade-kit.js). `stat` names a number achievementStats() hands out:
// what the save holds from finished runs, plus the run going on now, so they
// unlock the moment they're earned. Ids are saved: never rename one.
// ═══════════════════════════════════════════════════════════════════════════
export const ACHIEVEMENTS = [
  { id: 'first_row', name: 'FIRST WRITE', desc: 'Clear your first row.', stat: 'lines', goal: 1, coins: 2 },
  { id: 'quad', name: 'FULL DEFRAG', desc: 'Clear four rows at once.', stat: 'quads', goal: 1 },
  { id: 'combo_4', name: 'CONTIGUOUS', desc: 'Clear rows with five pieces in a row (a 4 combo).', stat: 'maxCombo', goal: 4 },
  { id: 'sector_5', name: 'HALFWAY READ', desc: 'Reach sector 5.', stat: 'bestSector', goal: 5 },
  { id: 'eye', name: 'EYE CONTACT', desc: 'Survive THE EYE.', stat: 'eyes', goal: 1 },
  { id: 'critical', name: 'MELTDOWN', desc: 'Push Heat to Critical (80%+).', stat: 'criticals', goal: 1 },
  { id: 'step_50', name: 'THROUGH THE WALL', desc: 'Use the glitch step 50 times.', stat: 'steps', goal: 50 },
  { id: 'powers_10', name: 'POWER CYCLE', desc: 'Collect 10 power cells.', stat: 'powers', goal: 10 },
  { id: 'quarantine_20', name: 'QUARANTINE', desc: 'Clear 20 corrupted blocks out of the well.', stat: 'quarantined', goal: 20 },
  { id: 'close_10', name: 'HEAD CRASH', desc: 'Clear rows with the stack at the top 10 times.', stat: 'closeCalls', goal: 10 },
  { id: 'sector_10', name: 'THE LAIR', desc: 'Reach THE EYE\'S LAIR, sector 10.', stat: 'bestSector', goal: 10 },
  { id: 'restored', name: 'DRIVE RESTORED', desc: 'Clear the tenth sector and beat the game.', stat: 'restored', goal: 1, coins: 10 },
  { id: 'staring', name: 'STARING CONTEST', desc: 'Block every one of THE EYE\'s shots on one visit.', stat: 'staring', goal: 1, coins: 6 },
  { id: 'quad_25', name: 'OPTIMISED', desc: 'Make 25 full defrags.', stat: 'quads', goal: 25, coins: 8 },
  { id: 'rows_1000', name: 'DISK CHECK', desc: 'Clear 1,000 rows.', stat: 'lines', goal: 1000, coins: 10 },
  { id: 'hard_restored', name: 'BAD SECTOR, GOOD RUN', desc: 'Restore the drive on Hard.', stat: 'hardRestored', goal: 1, coins: 15 },
  // secrets
  { id: 'clean_restored', name: 'ZERO REDUNDANCY', desc: 'Restore the drive without losing a backup.', stat: 'cleanRestored', goal: 1, coins: 15, secret: true },
  { id: 'first_upgrade', name: 'FIRMWARE UPDATE', desc: 'Buy your first upgrade.', stat: 'upgrades', goal: 1, coins: 2 },
  { id: 'level_10', name: 'SENIOR TECHNICIAN', desc: 'Reach level 10.', stat: 'level', goal: 10, coins: 8 },
  { id: 'all_upgrades', name: 'FULLY OPTIMISED', desc: 'Buy every rank of every upgrade.', stat: 'upgrades', goal: UPGRADES.reduce((a, u) => a + (u.max || 1), 0), coins: 15, secret: true },
  { id: 'second_pass', name: 'SECOND PASS', desc: 'Keep going past the tenth sector and reach the eleventh.', stat: 'bestSector', goal: 11, coins: 6, secret: true }
];
// `save` is the record of finished runs; `s` the run going on now, or null.
export function achievementStats(save, s) {
  const r = s ? s.stats : null;
  const add = (k, live) => (save[k] || 0) + (r ? live : 0);
  return {
    lines: add('lines', r && r.lines), quads: add('quads', r && r.quads), eyes: add('eyes', r && r.eyes), staring: add('staring', r && r.staring),
    quarantined: add('quarantined', r && r.quarantined), closeCalls: add('closeCalls', r && r.closeCalls),
    steps: add('steps', r && r.steps), powers: add('powers', r && r.powers), criticals: add('criticals', r && r.criticals),
    maxCombo: Math.max(save.maxCombo || 0, r ? r.maxCombo : 0),
    bestSector: Math.max(save.bestSector || 0, s ? s.n : 0),
    // these three are counted by the page the moment the tenth sector clears
    restored: save.restored || 0, hardRestored: save.hardRestored || 0, cleanRestored: save.cleanRestored || 0,
    level: levelFromXp(save.xp).level,
    upgrades: UPGRADES.reduce((a, u) => a + (save['up_' + u.id] || 0), 0)
  };
}
// Folds the tenth sector being cleared into the record (the run may go on).
export function recordRestore(save, s) {
  save.restored++;
  if (s.difficulty === 'hard') save.hardRestored++;
  if (s.stats.topOuts === 0) save.cleanRestored++;
}

// Fold a finished run into the record. Returns what was new.
export function recordRun(save, s) {
  const r = runRecap(s);
  const bk = bestKey(s.difficulty);
  const fresh = { best: r.score > save.best, sector: r.sector > save.bestSector, bestHere: r.score > save[bk] };
  save.best = Math.max(save.best, r.score);
  save[bk] = Math.max(save[bk], r.score);
  save.quarantined += s.stats.quarantined;
  save.closeCalls += s.stats.closeCalls;
  save.maxCombo = Math.max(save.maxCombo, s.stats.maxCombo);
  save.steps += s.stats.steps;
  save.powers += s.stats.powers;
  save.criticals += s.stats.criticals;
  save.glitches += s.stats.glitches;
  save.bestSector = Math.max(save.bestSector, r.sector);
  save.lines += r.lines;
  save.quads += r.quads;
  save.topOuts += s.stats.topOuts;
  save.sectors += r.sectors;
  save.eyes += r.eyes;
  save.staring += r.staring;
  save.seconds += r.time;
  return fresh;
}
