import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as R from '../defrag/js/rules.js';
import { BAD_LINES, BALL_LINES, EXIT_FLICKER, pick, fill } from '../defrag/js/voice.js';
import { MUSIC } from '../defrag/js/audio.js';
import { createAchievements, DIFFICULTY_IDS, levelFromXp, TIER_LEVELS } from '../glitchcade-kit.js';

// DEFRAG (cabinet 05), a glitched take on the falling-block puzzle: the rules
// in defrag/js/rules.js and the two voices in defrag/js/voice.js. Runs are
// played here by the same bot that plays the attract mode behind the menu.
// The drawing and the menus (defrag/js/game.js) are not covered, apart from
// what they ask of these files.
const { TUNE, COLS, HIDDEN, CODE, COINS } = R;
const DT = 1 / 60;
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// advance a run, collecting its events
function advance(s, seconds, input = {}, events = []) {
  for (let i = 0; i < Math.round(seconds / DT) && s.phase !== 'over' && s.phase !== 'won'; i++) {
    R.step(s, typeof input === 'function' ? input(s) : input, DT);
    events.push(...s.events);
    s.events.length = 0;
  }
  return events;
}
// one step, with these keys pressed, and its events
function press(s, ...actions) {
  R.step(s, { actions }, 1 / 240);
  const ev = s.events.slice();
  s.events.length = 0;
  return ev;
}
// advance until an event of this type, or give up
function until(s, type, seconds = 60, input = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    R.step(s, typeof input === 'function' ? input(s) : input, DT);
    const e = s.events.find((ev) => ev.type === type);
    const all = s.events.slice();
    s.events.length = 0;
    if (e) return { e, all, t: i * DT };
    if (s.phase === 'over' || s.phase === 'won') break;
  }
  return null;
}
// a run past its countdown, with a piece falling
function playing(opts = {}) {
  const s = R.createRun(Object.assign({ seed: 11 }, opts));
  advance(s, TUNE.INTRO + 0.05);
  s.events.length = 0;
  assert.equal(s.phase, 'play');
  assert.ok(s.piece);
  return s;
}
// make the falling piece this one, here
function setPiece(s, k, rot, x, y) {
  Object.assign(s.piece, { k, rot, x, y, q: null, qT: 0, power: null, lockT: 0, resets: 0, lowest: y, fallT: 0, grounded: false, lastMove: 0, slid: false });
  assert.ok(R.fits(s, s.piece), `${k} fits at ${x},${y}`);
  return s.piece;
}
const row = (fillCode, gaps = []) => Array.from({ length: COLS }, (_, x) => (gaps.includes(x) ? 0 : fillCode));
const bottom = (s) => s.H - 1;
const blank = (s) => { for (let y = 0; y < s.H; y++) { s.board[y].fill(0); s.pw[y].fill(0); } };
// the bottom row filled but for the first four columns, and the long piece
// lying flat over them: one hard drop clears one row
function readyOneRow(s) {
  s.board[bottom(s)] = row(1, [0, 1, 2, 3]);
  setPiece(s, 'I', 0, 0, 2);
}
// hard-drop piece after piece into an emptied well, and list what was dealt
function dealt(s, count) {
  const out = [{ k: s.piece.k, quantum: !!s.piece.q }];     // the one already falling was dealt first
  while (out.length < count) {
    for (const e of press(s, 'hard')) if (e.type === 'spawn' && e.k !== 'D') out.push(e);
    blank(s);
  }
  return out;
}
// the bot, deciding about seven keys a second, the way the attract mode does
function botRun(seed, maxSeconds, opts = {}) {
  const s = R.createRun(Object.assign({ seed }, opts));
  const rand = R.mulberry32(seed * 99);
  let n = 0;
  const events = advance(s, maxSeconds, (st) => (n++ % 9 === 0 ? R.botInput(st, 0.9, rand) : { actions: [] }));
  return { s, events };
}

// ── the sectors ──
test('there are ten sectors, each one of Glitch Pong\'s arenas, and each harder than the last', () => {
  assert.equal(R.SECTORS.length, 10);
  assert.equal(R.LAST_SECTOR, 10);
  const rules = new Set(R.SECTORS.map((x) => x.rule));
  assert.equal(rules.size, 10, 'one rule each');
  assert.deepEqual([...rules], ['standard', 'overflow', 'panic', 'coolant', 'portal', 'leak', 'echo', 'defrag', 'train', 'lair']);
  for (let n = 1; n <= 10; n++) {
    const s = R.createRun({ seed: 1, sector: n });
    assert.equal(s.rule, R.SECTORS[n - 1].rule);
    assert.equal(s.rows, s.rule === 'overflow' ? 18 : 20, `${s.name}: STACK OVERFLOW's well is two rows shorter`);
    assert.equal(s.board.length, s.rows + HIDDEN);
    assert.ok(s.board.every((r) => r.length === COLS && r.every((c) => c === 0)), 'every sector starts with an empty well');
    assert.ok(R.SECTORS[n - 1].line.length <= 70, 'the rule fits on the banner');
    if (n > 1) {
      assert.ok(R.gravity(n) < R.gravity(n - 1), 'pieces fall faster');
      assert.equal(R.linesFor(n), R.linesFor(n - 1) + 1, 'and one more row is wanted');
    }
  }
  assert.equal(R.linesFor(1), 9);
  assert.equal(R.linesFor(10), 18);
  // after the tenth the ten come round again, faster still
  assert.equal(R.sectorSpec(11).rule, 'standard');
  assert.equal(R.tierOf(11), 1);
  assert.ok(R.gravity(11) < R.gravity(10));
  assert.ok(R.gravity(40) >= TUNE.GRAVITY_MIN);
});

test('Heat multiplies on the other cabinets\' steps, and a sector pays what the other cabinets pay', () => {
  assert.deepEqual([0, 25, 50, 75, 100].map(R.heatMultiplier), [1, 1.5, 2, 3, 3]);
  assert.deepEqual(COINS, { sector: 2, eye: 10, lair: 10 });
});

test('pieces are dealt in shuffled sets of seven', () => {
  const s = playing({ seed: 5 });
  const kinds = dealt(s, 70).map((e) => e.k);
  for (let i = 0; i < 70; i += 7) assert.deepEqual(kinds.slice(i, i + 7).sort(), R.SEVEN.slice().sort(), `set ${i / 7 + 1}: ${kinds.slice(i, i + 7)}`);
  assert.ok(new Set(kinds.slice(0, 7).join('') + kinds.slice(7, 14).join('')).size > 1);
  assert.equal(R.createRun({ seed: 9 }).queue.length, 5, 'five are shown coming');
});

// ── moving the piece ──
test('the piece moves, stops at the walls, turns with kicks, and drops onto its ghost', () => {
  const s = playing();
  setPiece(s, 'T', 0, 3, 4);
  press(s, ...Array(12).fill('left'));
  assert.equal(Math.min(...R.pieceCells(s.piece).map(([x]) => x)), 0, 'stops at the left wall');
  press(s, ...Array(12).fill('right'));
  assert.equal(Math.max(...R.pieceCells(s.piece).map(([x]) => x)), COLS - 1, 'and the right');
  // a turn against the wall is kicked back in
  setPiece(s, 'I', 1, -2, 4);
  assert.deepEqual(R.pieceCells(s.piece).map(([x]) => x), [0, 0, 0, 0]);
  press(s, 'cw');
  assert.equal(s.piece.rot, 2);
  assert.ok(R.pieceCells(s.piece).every(([x]) => x >= 0 && x < COLS), 'still inside the well');
  // the O doesn't turn
  setPiece(s, 'O', 0, 3, 4);
  assert.equal(press(s, 'cw').filter((e) => e.type === 'rotate').length, 0);
  // the hard drop lands exactly on the ghost, and pays two a row
  setPiece(s, 'T', 0, 3, 3);
  const gy = R.ghostY(s), cells = R.pieceCells(s.piece, 0, 3, gy), before = s.score;
  const ev = press(s, 'hard');
  const hd = ev.find((e) => e.type === 'hardDrop');
  assert.equal(hd.rows, gy - 3);
  assert.equal(s.score - before, hd.rows * TUNE.HARD_PT);
  for (const [x, y] of cells) assert.equal(s.board[y][x], R.codeOf('T'));
  assert.ok(ev.some((e) => e.type === 'spawn'), 'and the next one comes');
});

test('hold swaps once per piece', () => {
  const s = playing();
  const first = s.piece.k, next = s.queue[0].k;
  press(s, 'hold');
  assert.equal(s.hold.k, first);
  assert.equal(s.piece.k, next);
  assert.equal(press(s, 'hold').filter((e) => e.type === 'hold').length, 0, 'not twice');
  press(s, 'hard');
  const third = s.piece.k;
  press(s, 'hold');
  assert.equal(s.piece.k, first, 'the held piece comes back');
  assert.equal(s.hold.k, third);
});

test('a landed piece waits before it locks, and moving it buys time, but not forever', () => {
  const s = playing();
  const p = setPiece(s, 'T', 0, 3, 3);
  p.y = R.ghostY(s); p.lowest = p.y;
  advance(s, TUNE.LOCK - 0.1);
  assert.equal(s.piece, p, 'still settling');
  advance(s, 0.2);
  assert.notEqual(s.piece, p, 'locked');
  // keep nudging it: each nudge resets the wait, up to LOCK_RESETS of them
  const q = setPiece(s, 'T', 0, 3, 3);
  q.y = R.ghostY(s); q.lowest = q.y;
  let t = 0, dir = 1, lockedAt = -1;
  for (let i = 0; i < 1200 && lockedAt < 0; i++) {
    const nudge = i % 18 === 17;              // every 0.3s
    R.step(s, { actions: nudge ? [dir > 0 ? 'right' : 'left'] : [] }, DT);
    if (nudge) dir = -dir;
    t += DT;
    if (s.piece !== q) lockedAt = t;
    s.events.length = 0;
  }
  assert.ok(lockedAt > TUNE.LOCK_RESETS * 0.3 - 0.1, `held off for ${lockedAt.toFixed(2)}s`);
  assert.ok(lockedAt < TUNE.LOCK_RESETS * 0.3 + TUNE.LOCK + 0.2, `but locked in the end (${lockedAt.toFixed(2)}s)`);
});

// ── clearing ──
test('a full row clears and scores; four at once is a full defrag; Heat rises with clears and drains without', () => {
  const s = playing();
  readyOneRow(s);
  let ev = press(s, 'hard');
  let c = ev.find((e) => e.type === 'cleared');
  assert.equal(c.n, 1);
  assert.equal(c.pts, TUNE.CLEAR_PTS[1]);
  assert.equal(s.lines, 1);
  assert.equal(s.heat, TUNE.HEAT_CLEAR[1]);
  assert.ok(s.board.every((r) => r.every((x) => x === 0)), 'the row is gone and nothing else was there');
  // four rows: the long piece standing up in the last column
  for (let y = bottom(s) - 3; y <= bottom(s); y++) s.board[y] = row(1, [9]);
  setPiece(s, 'I', 1, 7, 2);
  ev = press(s, 'hard');
  c = ev.find((e) => e.type === 'cleared');
  assert.equal(c.n, 4);
  assert.equal(c.quad, true);
  assert.equal(c.combo, 1, 'a clear straight after a clear is a combo');
  assert.equal(c.pts, TUNE.CLEAR_PTS[4] + TUNE.COMBO);
  assert.equal(s.stats.quads, 1);
  assert.equal(s.heat, TUNE.HEAT_CLEAR[1] + TUNE.HEAT_CLEAR[4]);
  // a piece that clears nothing drains a little Heat
  const h = s.heat;
  setPiece(s, 'O', 0, 3, 3);
  ev = press(s, 'hard');
  assert.ok(!ev.some((e) => e.type === 'cleared'));
  assert.equal(s.combo, -1, 'the combo is broken');
  assert.ok(Math.abs(s.heat - (h - TUNE.HEAT_PIECE)) < 1e-9);
});

test('a sector clears at its row count, pays, and opens the next; every third gives a backup back, up to five', () => {
  const s = playing();
  s.lines = R.linesFor(1) - 1;
  readyOneRow(s);
  const ev = press(s, 'hard');
  const sc = ev.find((e) => e.type === 'sectorClear');
  assert.ok(sc);
  assert.equal(sc.coins, COINS.sector);
  assert.equal(sc.extra, false);
  assert.equal(s.stats.coins, COINS.sector);
  assert.equal(s.phase, 'clear');
  const next = advance(s, TUNE.CLEAR + 0.05);
  assert.equal(s.n, 2);
  assert.ok(next.some((e) => e.type === 'sector' && e.n === 2 && e.rule === 'overflow'));
  assert.equal(s.lines, 0);
  // sector 3
  const t = playing({ sector: 3 });
  t.lines = R.linesFor(3) - 1;
  readyOneRow(t);
  assert.equal(press(t, 'hard').find((e) => e.type === 'sectorClear').extra, true);
  assert.equal(t.backups, TUNE.BACKUPS + 1);
  const full = playing({ sector: 6 });
  full.backups = TUNE.MAX_BACKUPS;
  full.lines = R.linesFor(6) - 1;
  readyOneRow(full);
  assert.equal(press(full, 'hard').find((e) => e.type === 'sectorClear').extra, false, 'not past five');
  assert.equal(full.backups, TUNE.MAX_BACKUPS);
});

test('the tenth sector clear restores the drive; the run can go on from there', () => {
  const s = playing({ sector: 10 });
  s.lines = R.linesFor(10) - 1;
  readyOneRow(s);
  const sc = press(s, 'hard').find((e) => e.type === 'sectorClear');
  assert.equal(sc.coins, COINS.lair);
  assert.equal(sc.lair, true);
  const ev = advance(s, TUNE.CLEAR + 0.05);
  assert.equal(s.phase, 'won');
  assert.ok(ev.some((e) => e.type === 'restored'));
  assert.equal(s.stats.restored, true);
  R.continueRun(s);
  assert.equal(s.n, 11);
  assert.equal(s.phase, 'intro');
  assert.equal(s.rule, 'standard');
});

test('reaching the top costs a backup and wipes the top half; the last backup ends the run; a Phase Shield forgives one', () => {
  const s = playing();
  const fillUp = () => { for (let y = 0; y < s.H; y++) s.board[y] = row(1, [y % COLS]); s.piece = null; };
  fillUp();
  s.heat = 50;
  let ev = advance(s, DT);
  const top = ev.find((e) => e.type === 'topOut');
  assert.ok(top);
  assert.equal(top.cause, 'spawn');
  assert.equal(s.backups, TUNE.BACKUPS - 1);
  assert.equal(s.heat, 50 - TUNE.HEAT_LOSS);
  for (let y = 0; y < HIDDEN + s.rows / 2; y++) assert.ok(s.board[y].every((c) => c === 0), `row ${y} wiped`);
  assert.ok(s.board[bottom(s)].some((c) => c !== 0), 'the bottom half is kept');
  assert.ok(s.piece, 'and play goes on');
  assert.equal(R.runRecap(s).cause, R.CAUSES.spawn);
  // a shield
  s.shield = true;
  fillUp();
  ev = advance(s, DT);
  assert.ok(ev.some((e) => e.type === 'shieldUsed'));
  assert.ok(!ev.some((e) => e.type === 'topOut'));
  assert.equal(s.backups, TUNE.BACKUPS - 1);
  assert.equal(s.shield, false);
  // the rest
  for (let i = 0; i < TUNE.BACKUPS - 1; i++) { fillUp(); ev = advance(s, DT); }
  assert.equal(s.phase, 'over');
  assert.ok(ev.some((e) => e.type === 'gameOver'));
  // a piece that locks above the well tops out too
  const t = playing();
  for (let y = HIDDEN; y < t.H; y++) t.board[y] = row(1, [y % COLS]);
  setPiece(t, 'O', 0, 3, 0);
  assert.equal(press(t, 'hard').find((e) => e.type === 'topOut').cause, 'lockout');
});

test('a bad sector in a full row cracks instead of clearing, and goes with that row filled again', () => {
  const s = playing();
  s.board[bottom(s)] = row(1, [0, 1, 2, 3]);
  s.board[bottom(s)][6] = CODE.BAD;
  setPiece(s, 'I', 0, 0, 2);
  let ev = press(s, 'hard');
  assert.deepEqual(ev.find((e) => e.type === 'clear').cracked, [bottom(s)]);
  assert.deepEqual(s.board[bottom(s)], row(0).map((_, x) => (x === 6 ? CODE.CRACKED : 0)), 'only the crack is left');
  // fill it again
  s.board[bottom(s)] = s.board[bottom(s)].map((c, x) => (c || x < 4 ? c : 1));
  setPiece(s, 'I', 0, 0, 2);
  ev = press(s, 'hard');
  assert.deepEqual(ev.find((e) => e.type === 'clear').cracked, []);
  assert.ok(s.board.every((r) => r.every((c) => c === 0)));
});

// ── the controlled glitches ──
test('no glitches below 25% Heat', () => {
  const s = playing();
  const ev = advance(s, 90, (st) => { st.heat = TUNE.GLITCH_HEAT - 1; return {}; });
  assert.ok(!ev.some((e) => e.type === 'glitchWarn' || e.type === 'glitch'));
});

test('every glitch is shown first, checked again, never lands while a piece is settling, and never touches the top of the well', () => {
  const kinds = {};
  for (const seed of [1, 2, 3, 4]) {
    const s = playing({ seed, sector: 4 + seed });
    const rand = R.mulberry32(seed);
    let warned = null, n = 0;
    for (let i = 0; i < 240 / DT && s.phase === 'play'; i++) {
      s.heat = 60;                              // hot: a glitch every GLITCH_EVERY_HOT seconds, no Eye
      const before = s.board.map((r) => r.slice());
      R.step(s, n++ % 9 === 0 ? R.botInput(s, 0.9, rand) : { actions: [] }, DT);
      for (const e of s.events) {
        if (e.type === 'glitchWarn') { assert.equal(warned, null, 'one at a time'); warned = { kind: e.kind, at: s.t }; }
        if (e.type === 'glitch' || e.type === 'glitchFizzle') {
          assert.ok(warned && warned.kind === e.kind, `${e.kind} was warned`);
          assert.ok(s.t - warned.at >= TUNE.WARN[e.kind] - 1e-6, `${e.kind}: warned ${(s.t - warned.at).toFixed(2)}s before`);
          warned = null;
        }
        if (e.type === 'glitch') {
          kinds[e.kind] = (kinds[e.kind] || 0) + 1;
          if (e.kind !== 'teleport') assert.ok(!s.piece || !s.piece.grounded, `${e.kind}: not while a piece settles`);
          if (e.kind === 'shift') assert.ok(e.y >= HIDDEN + TUNE.SAFE_TOP, 'a shift never moves the top rows');
          if (e.kind === 'corrupt') assert.ok(e.cell[1] >= HIDDEN, 'corruption is in the well');
        }
      }
      // a glitch never puts a block where the falling piece is
      if (s.piece) for (const [x, y] of R.pieceCells(s.piece)) if (y >= 0) assert.equal(s.board[y][x], 0);
      // the rows pieces appear in are never touched by a glitch
      if (s.events.some((e) => e.type === 'glitch')) for (let y = 0; y < HIDDEN; y++) assert.deepEqual(s.board[y], before[y]);
      assert.ok(R.corruptCount(s) <= TUNE.CORRUPT_MAX);
      s.events.length = 0;
    }
  }
  assert.ok(Object.keys(kinds).length >= 4, `most kinds of glitch were seen: ${JSON.stringify(kinds)}`);
});

test('the glitch step goes one or two columns sideways, through a block, then cools down', () => {
  const s = playing();
  for (let y = 0; y < s.H; y++) s.board[y][6] = 1;
  setPiece(s, 'I', 1, 3, 4);               // standing up in column 5
  assert.equal(press(s, 'right').filter((e) => e.type === 'move').length, 0, 'the wall is in the way');
  const st = press(s, 'stepR').find((e) => e.type === 'step');
  assert.deepEqual([st.d, st.through], [2, true]);
  assert.deepEqual([...new Set(R.pieceCells(s.piece).map(([x]) => x))], [7]);
  assert.equal(s.stepCool, TUNE.STEP_COOL);
  assert.equal(press(s, 'stepL').filter((e) => e.type === 'step').length, 0, 'cooling down');
  s.stepCool = 0;
  assert.equal(press(s, 'stepL').filter((e) => e.type === 'step').length, 1);
});

test('corruption spreads after a warning; clearing it scores quarantine', () => {
  const s = playing();
  s.board[bottom(s)] = row(1, [0, 1, 2, 3]);
  s.board[bottom(s)][7] = CODE.CORRUPT;
  s.board[bottom(s) - 1][7] = 1;
  const w = until(s, 'spreadWarn', TUNE.SPREAD_EVERY + 1, (st) => { if (st.piece) setPiece(st, 'O', 0, 3, 2); return {}; });
  assert.ok(w);
  const sp = until(s, 'spread', 5, (st) => { if (st.piece) setPiece(st, 'O', 0, 3, 2); return {}; });
  assert.ok(sp.t >= TUNE.SPREAD_WARN - 0.05);
  assert.equal(R.corruptCount(s), 2);
  setPiece(s, 'I', 0, 0, 2);
  const c = press(s, 'hard').find((e) => e.type === 'cleared');
  assert.ok(c.quarantine >= 1, 'the corrupt block in the cleared row was quarantined');
});

// ── THE EYE ──
test('at full Heat THE EYE arrives, fires down a column it has looked at, and leaves', () => {
  const s = playing();
  s.heat = 100;
  let ev = press(s);
  assert.ok(ev.some((e) => e.type === 'eyeArrive' && !e.lair));
  assert.equal(s.glitch, null, 'nothing else glitches while it is here');
  // a shot down an empty column lands a bad sector on the floor
  s.piece = null;
  s.eye.aim = { col: 2, t: DT / 2, warn: 1 };
  s.eye.gap = 99;
  ev = advance(s, DT);
  let shot = ev.find((e) => e.type === 'eyeShot');
  assert.equal(shot.blocked, false);
  if (shot.y >= 0) assert.equal(s.board[shot.y][2], CODE.BAD);
  // a full column: it never lands in the rows where pieces appear
  for (let y = HIDDEN + 1; y < s.H; y++) s.board[y][4] = 1;
  s.piece = null;
  s.eye.aim = { col: 4, t: DT / 2, warn: 1 };
  ev = advance(s, DT);
  shot = ev.find((e) => e.type === 'eyeShot');
  assert.equal(shot.y, -1);
  assert.ok(s.board.slice(0, HIDDEN + 1).every((r) => r[4] === 0));
});

test('a piece in the gaze takes the shot; six blocked is a staring contest; it pays once a sector', () => {
  const s = playing();
  s.heat = 100;
  let all = [];
  // every time it looks, stand the long piece up in that column
  const block = (st) => {
    if (st.eye && st.eye.aim && st.piece) {
      const col = st.eye.aim.col;
      if (!R.pieceCells(st.piece).some(([x]) => x === col)) setPiece(st, 'I', 1, col - 2, 2);
    }
    return {};
  };
  all = advance(s, 20, block);
  const gone = all.find((e) => e.type === 'eyeGone');
  assert.ok(gone, 'it left');
  assert.equal(all.filter((e) => e.type === 'eyeShot').length, TUNE.EYE_SHOTS);
  assert.ok(all.filter((e) => e.type === 'eyeShot').every((e) => e.blocked));
  assert.equal(gone.perfect, true);
  assert.equal(gone.pts, TUNE.EYE_BONUS + TUNE.STARING);
  assert.equal(gone.coins, COINS.eye);
  assert.equal(s.stats.staring, 1);
  assert.equal(s.stats.eyes, 1);
  assert.equal(s.heat, TUNE.HEAT_AFTER_EYE);
  // the second visit in the same sector pays no coins
  s.heat = 100;
  all = advance(s, 20, block);
  assert.equal(all.find((e) => e.type === 'eyeGone').coins, 0);
  assert.equal(s.stats.coins, COINS.eye);
});

// ── the sectors' own rules ──
test('COOLANT LEAK: a landed piece slides one more column the way it last moved, unless it was turned', () => {
  const s = playing({ sector: 4 });
  setPiece(s, 'O', 0, 3, 3);
  press(s, 'right');
  let ev = press(s, 'hard');
  assert.ok(ev.some((e) => e.type === 'slide' && e.dx === 1));
  assert.ok(s.board[bottom(s)][6] && s.board[bottom(s)][7], 'one column further than it was put');
  assert.equal(s.board[bottom(s)][5], 0);
  setPiece(s, 'T', 0, 3, 3);
  press(s, 'left'); press(s, 'cw');
  ev = press(s, 'hard');
  assert.ok(!ev.some((e) => e.type === 'slide'), 'turning it stops it');
});

test('QUANTUM SHIFT: exactly one quantum piece in every set of seven, and it flips on a beat', () => {
  const s = playing({ sector: 5, seed: 3 });
  const list = dealt(s, 49);
  for (let i = 0; i < 49; i += 7) assert.equal(list.slice(i, i + 7).filter((e) => e.quantum).length, 1, `set ${i / 7 + 1}`);
  // and a quantum piece flips to its other shape
  const t = playing({ sector: 5, seed: 3 });
  setPiece(t, 'T', 0, 3, 3);
  t.piece.q = 'S';
  const flip = until(t, 'quantumFlip', 2);
  assert.ok(flip.t <= TUNE.QUANTUM_BEAT + DT);
  assert.equal(t.piece.k, 'S');
  assert.equal(t.piece.q, 'T');
});

test('MEMORY LEAK: a junk row rises after a warning, always with a gap, and never when the stack is high', () => {
  const s = playing({ sector: 6 });
  s.board[bottom(s)] = row(1, [5]);
  const keepUp = (st) => { if (st.piece) setPiece(st, 'O', 0, 3, 2); return {}; };
  const w = until(s, 'junkWarn', TUNE.JUNK_FIRST + 1, keepUp);
  assert.ok(w);
  const j = until(s, 'junk', 5, keepUp);
  assert.ok(j.t >= TUNE.JUNK_WARN - 0.05);
  const r = s.board[bottom(s)];
  assert.equal(r.filter((c) => c === 0).length, 1, 'one gap');
  assert.equal(r[j.e.gap], 0);
  assert.ok(r.every((c, x) => x === j.e.gap || c === CODE.JUNK));
  assert.deepEqual(s.board[bottom(s) - 1], row(1, [5]), 'the stack was pushed up a row');
  // a high stack: no junk
  const t = playing({ sector: 6 });
  for (let y = HIDDEN + 2; y < t.H; y++) t.board[y] = row(1, [y % COLS]);
  t.junkT = DT;
  const ev = advance(t, 0.1, (st) => { if (st.piece) setPiece(st, 'O', 0, 3, 0); return {}; });
  assert.ok(!ev.some((e) => e.type === 'junkWarn'));
});

test('ECHO: every fifth piece repeats the one before it', () => {
  const s = playing({ sector: 7, seed: 8 });
  const kinds = dealt(s, 40).map((e) => e.k);
  for (let i = 4; i < 40; i += 5) assert.equal(kinds[i], kinds[i - 1], `piece ${i + 1}`);
});

test('DEFRAG: after a warning, loose blocks drop into the gaps under them, and full rows that makes clear', () => {
  const s = playing({ sector: 8 });
  s.board[bottom(s)] = row(1, [0]);
  s.board[bottom(s) - 4][0] = 1;              // a loose block, four rows above the gap
  s.cascadeT = DT;
  const keepUp = (st) => { if (st.piece) setPiece(st, 'O', 0, 4, 2); return {}; };
  const w = until(s, 'cascadeWarn', 1, keepUp);
  assert.ok(w);
  const c = until(s, 'cascade', 5, keepUp);
  assert.ok(c.t >= TUNE.CASCADE_WARN - 0.05);
  assert.ok(c.e.moved >= 1);
  const cleared = c.all.find((e) => e.type === 'cleared');
  assert.ok(cleared && cleared.cascade, 'the block filled the gap and the row went');
  assert.ok(s.board.every((r) => r.every((x) => x === 0)));
});

test('LAST TRAIN: signals flash, then one row is shoved a column along', () => {
  const s = playing({ sector: 9 });
  s.board[bottom(s)] = row(1, [5, 6, 7, 8, 9]);
  s.trainT = DT;
  const keepUp = (st) => { if (st.piece) setPiece(st, 'O', 0, 3, 2); return {}; };
  const w = until(s, 'trainWarn', 1, keepUp);
  assert.equal(w.e.y, bottom(s));
  const tr = until(s, 'train', 5, keepUp);
  assert.ok(tr.t >= TUNE.TRAIN_WARN - 0.05);
  assert.deepEqual(s.board[bottom(s)], row(1, [0, 6, 7, 8, 9]));
});

test('THE EYE\'S LAIR: it comes on a schedule, three shots at a time, and the sector pays 10', () => {
  const s = playing({ sector: 10 });
  const a = until(s, 'eyeArrive', TUNE.LAIR_FIRST + 1);
  assert.ok(a.e.lair);
  assert.ok(a.t >= TUNE.LAIR_FIRST - TUNE.INTRO - 0.5);
  assert.equal(s.eye.total, TUNE.LAIR_SHOTS);
  const g = until(s, 'eyeGone', 10);
  assert.equal(g.e.coins, 0, 'the lair pays for the sector, not the visit');
  assert.equal(g.e.pts, TUNE.LAIR_PTS);
});

// ── power cells ──
test('power cells: STRIKE takes the row below too, SPLIT deals two dominoes, SHIELD is kept for later', () => {
  const s = playing({ sector: 2 });
  s.board[bottom(s)] = row(1, [9]);
  s.board[bottom(s) - 1] = row(1, [0, 1, 2, 3]);
  s.pw[bottom(s) - 1][5] = 'strike';
  setPiece(s, 'I', 0, 0, 2);
  let ev = press(s, 'hard');
  assert.ok(ev.some((e) => e.type === 'power' && e.kind === 'strike'));
  assert.equal(s.strike, true, 'armed for the next clear');
  // the next clear takes the row below it as well
  s.board[bottom(s)] = row(1, [9]);
  s.board[bottom(s) - 1] = row(1, [0, 1, 2, 3]);
  setPiece(s, 'I', 0, 0, 2);
  ev = press(s, 'hard');
  assert.ok(ev.some((e) => e.type === 'strike'));
  assert.equal(ev.find((e) => e.type === 'cleared').n, 2);
  assert.ok(s.board.every((r) => r.every((x) => x === 0)));
  // split and shield
  readyOneRow(s);
  s.pw[bottom(s)][8] = 'split';
  s.pw[bottom(s)][9] = 'shield';
  press(s, 'hard');
  assert.equal(s.shield, true);
  assert.ok(s.piece.k === 'D' && s.queue[0].k === 'D', 'two dominoes come next');
});

// ── whole runs ──
test('doing nothing loses every backup and clears nothing', () => {
  const s = R.createRun({ seed: 2 });
  advance(s, 1500);
  assert.equal(s.phase, 'over');
  assert.equal(s.stats.lines, 0);
  assert.equal(s.stats.topOuts, TUNE.BACKUPS);
  assert.equal(s.stats.coins, 0);
});

test('the game can be beaten: a competent player restores the drive', () => {
  const runs = [1, 2, 3, 4].map((seed) => botRun(seed, 1800));
  const reached = runs.map((r) => r.s.n), won = runs.filter((r) => r.s.phase === 'won').length;
  if (process.env.SHOW_SCORES) console.log('sectors reached', reached, 'won', won, 'scores', runs.map((r) => Math.floor(r.s.score)));
  assert.ok(won >= 2, `at least half the runs restore the drive: ${won} of 4 (reached ${reached})`);
  assert.ok(reached.every((n) => n >= 5), `and every run gets a good way in: ${reached}`);
  for (const { s, events } of runs) {
    const clears = events.filter((e) => e.type === 'sectorClear'), eyes = events.filter((e) => e.type === 'eyeGone');
    assert.equal(clears.reduce((a, e) => a + e.coins, 0) + eyes.reduce((a, e) => a + e.coins, 0), s.stats.coins, 'coins are what the sectors and THE EYE paid');
    assert.ok(clears.every((e) => e.coins === (e.lair ? COINS.lair : COINS.sector)));
    assert.ok(events.filter((e) => e.type === 'glitch').length >= 5, 'and the drive glitched along the way');
    if (s.phase === 'won') assert.ok(s.stats.coins >= 9 * COINS.sector + COINS.lair);
  }
});

test('the save: junk is dropped, runs are folded in, bests only go up', () => {
  assert.deepEqual(R.sanitizeSave(null), R.defaultSave());
  assert.deepEqual(R.sanitizeSave('garbage'), R.defaultSave());
  const clean = R.sanitizeSave({ best: 4200.9, runs: -3, topOuts: 'often', vol: 400, fx: 0, talk: false, touch: 'sideways', evil: { x: 1 } });
  assert.equal(clean.best, 4200);
  assert.equal(clean.runs, 0);
  assert.equal(clean.topOuts, 0);
  assert.equal(clean.vol, 100);
  assert.equal(clean.fx, false);
  assert.equal(clean.talk, false);
  assert.equal(clean.moods, true, 'a switch that was never saved is on');
  assert.equal(clean.ghost, true);
  assert.equal(clean.touch, 'buttons');
  assert.equal(R.sanitizeSave({ touch: 'gestures' }).touch, 'gestures');
  assert.equal('evil' in clean, false);
  assert.match(R.SAVE_KEY, /^[a-z0-9_-]{1,40}$/i, 'the key survives the save export\'s filter');
  const save = R.defaultSave();
  const s = R.createRun({ seed: 4 });
  advance(s, 1500);
  s.score = 900;
  let fresh = R.recordRun(save, s);
  assert.deepEqual(fresh, { best: true, sector: true, bestHere: true });
  assert.equal(save.bestMedium, 900, 'the best on that difficulty too');
  assert.equal(save.best, 900);
  assert.equal(save.topOuts, TUNE.BACKUPS);
  s.score = 10;
  fresh = R.recordRun(save, s);
  assert.equal(fresh.best, false);
  assert.equal(save.best, 900);
});

// ── difficulty and achievements ──
test('Easy, Medium and Hard: slower and kinder, the game as made, faster and meaner', () => {
  assert.deepEqual(Object.keys(R.DIFFICULTY), DIFFICULTY_IDS);
  const [e, m, h] = DIFFICULTY_IDS.map((difficulty) => R.createRun({ seed: 3, difficulty }));
  assert.equal(R.createRun({ seed: 3 }).difficulty, 'medium', 'Medium if none is given');
  assert.equal(R.createRun({ seed: 3, difficulty: 'impossible' }).difficulty, 'medium');
  assert.deepEqual([e.backups, m.backups, h.backups], [5, TUNE.BACKUPS, 2]);
  assert.ok(e.diff.gravity > 1 && h.diff.gravity < 1);
  assert.ok(e.diff.lock > m.diff.lock && h.diff.lock < m.diff.lock);
  assert.ok(e.diff.eye < m.diff.eye && h.diff.eye > m.diff.eye);
  // the same clear scores ×0.75, ×1 and ×1.5
  const pts = DIFFICULTY_IDS.map((difficulty) => { const s = playing({ difficulty }); readyOneRow(s); return press(s, 'hard').find((x) => x.type === 'cleared').pts; });
  assert.deepEqual(pts, [75, 100, 150]);
  // Hard is still fair: the bot restores the drive on it at a human pace
  const hard = botRun(1, 1800, { difficulty: 'hard' });
  assert.equal(hard.s.phase, 'won', `Hard can be beaten (reached ${hard.s.n})`);
});

test('the achievements: ids that survive the save, goals the game can reach, and they unlock mid-run', () => {
  const ids = R.ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(R.ACHIEVEMENTS.length >= 15);
  const stats = R.achievementStats(R.defaultSave(), null);
  for (const a of R.ACHIEVEMENTS) {
    assert.match(a.id, /^[a-z0-9_-]{1,40}$/);
    assert.ok(a.stat in stats, `${a.id}: ${a.stat} is something the game counts`);
    assert.ok(a.goal >= 1 && a.name === a.name.toUpperCase() && a.desc.length <= 80, a.id);
  }
  // a run in progress counts toward them as it goes
  const save = R.defaultSave();
  save.lines = 999;
  const s = playing({ sector: 5 });
  readyOneRow(s);
  press(s, 'hard');
  const live = R.achievementStats(save, s);
  assert.equal(live.lines, 1000);
  assert.equal(live.bestSector, 5);
  const store = { v: null, read() { return this.v; }, write(x) { this.v = x; } };
  const got = createAchievements('defrag', R.ACHIEVEMENTS, { store }).check(live).map((a) => a.id);
  for (const id of ['first_row', 'sector_5', 'rows_1000']) assert.ok(got.includes(id), id);
  // the tenth sector cleared on Hard without a top-out
  const done = R.defaultSave(), w = R.createRun({ seed: 1, difficulty: 'hard' });
  R.recordRestore(done, w);
  assert.deepEqual([done.restored, done.hardRestored, done.cleanRestored], [1, 1, 1]);
  // a whole bot run unlocks a good handful
  const run = botRun(2, 1800);
  const after = R.defaultSave();
  R.recordRun(after, run.s);
  if (run.s.phase === 'won') R.recordRestore(after, run.s);
  const many = createAchievements('defrag', R.ACHIEVEMENTS, { store: { v: null, read() { return this.v; }, write(x) { this.v = x; } } }).check(R.achievementStats(after, null));
  assert.ok(many.length >= 8, `a full run unlocks ${many.length}: ${many.map((a) => a.id)}`);
});

test('the guided first run has a step for each control and for Heat and the glitches', () => {
  const game = src('defrag/js/game.js');
  for (const id of ['move', 'turn', 'drop', 'clear', 'hold', 'step', 'heat', 'glitch']) assert.match(game, new RegExp(`id: '${id}'`), `a step for ${id}`);
  assert.match(game, /createTutor\(/);
  assert.match(game, /tutorialDone/);
});

// ── levels and upgrades ──
test('the upgrade tree: three branches of four, every upgrade in one place, dearer further down', () => {
  assert.equal(R.UPGRADE_TREE.length, 3);
  const placed = R.UPGRADE_TREE.flatMap((b) => b.nodes);
  assert.deepEqual(placed.slice().sort(), R.UPGRADES.map((u) => u.id).sort());
  for (const b of R.UPGRADE_TREE) {
    assert.equal(b.nodes.length, 4);
    const costs = b.nodes.map((id) => R.UPGRADES.find((u) => u.id === id).cost);
    assert.deepEqual(costs, costs.slice().sort((x, y) => x - y), `${b.name}: deeper costs more`);
  }
  for (const u of R.UPGRADES) assert.ok(u.desc.length <= 60 && u.name === u.name.toUpperCase() && u.max >= 1, u.id);
  // the save holds every rank, flat, and cleans what it is given
  const clean = R.sanitizeSave({ up_sticky: 9, up_combo: -2, xp: 1234.5, credits: 'lots', upgradesOn: false });
  assert.deepEqual([clean.up_sticky, clean.up_combo, clean.xp, clean.credits, clean.upgradesOn], [3, 0, 1234, 0, false]);
  assert.equal(R.sanitizeSave({}).upgradesOn, true);
});

test('each upgrade does what it says', () => {
  const all = Object.fromEntries(R.UPGRADES.map((u) => [u.id, u.max]));
  const plain = R.createRun({ seed: 4 }), up = R.createRun({ seed: 4, upgrades: all });
  assert.equal(up.backups, plain.backups + 2, 'SPARE BACKUP');
  assert.ok(Math.abs(up.lockDelay - plain.lockDelay - 0.3) < 1e-9, 'STICKY HEADS');
  assert.ok(up.fallMult > plain.fallMult && Math.abs(up.warnMult - 1.5) < 1e-9, 'UNDERCLOCK, EARLY WARNING');
  advance(up, TUNE.INTRO + 0.05);
  assert.equal(up.shield, true, 'BOOT SHIELD');
  assert.ok(up.heat >= 20, 'PREHEAT');
  // COLD BACKUP takes the first top-out in a sector, the shield the next, then backups go
  const fill = () => { for (let y = 0; y < up.H; y++) up.board[y] = row(1, [y % COLS]); up.piece = null; };
  fill(); let ev = advance(up, DT);
  assert.ok(ev.some((e) => e.type === 'shieldUsed' && e.cold));
  for (let y = 0; y < HIDDEN + Math.floor(up.rows * 2 / 3); y++) assert.ok(up.board[y].every((c) => c === 0), `DEEP RESTORE wiped row ${y}`);
  fill(); ev = advance(up, DT);
  assert.ok(ev.some((e) => e.type === 'shieldUsed' && !e.cold));
  fill(); ev = advance(up, DT);
  assert.ok(ev.some((e) => e.type === 'topOut'));
  // QUICK STEP
  const st = playing({ upgrades: { quick_step: 3 } });
  setPiece(st, 'I', 1, 3, 4);
  press(st, 'stepR');
  assert.equal(st.stepCool, TUNE.STEP_COOL - 4.5);
  // CONTIGUOUS WRITES and DATA MINER
  const k = playing({ upgrades: { combo: 2 } });
  readyOneRow(k); press(k, 'hard'); readyOneRow(k);
  assert.equal(press(k, 'hard').find((e) => e.type === 'cleared').pts, TUNE.CLEAR_PTS[1] + TUNE.COMBO * 1.5);
  const base = R.createRun({ seed: 1 }), mined = R.createRun({ seed: 1, upgrades: { data_miner: 2 } });
  for (const x of [base, mined]) Object.assign(x.stats, { sectors: 3, lines: 30, eyes: 1, quads: 1 });
  assert.equal(R.runReward(mined).xp, Math.round(R.runReward(base).xp * 1.3));
});

test('runs earn XP and credits: a few runs open the next tier, Hard earns more, and maxed upgrades keep it fair', () => {
  const quick = botRun(3, 240), full = botRun(2, 1800);
  const q = R.runReward(quick.s), f = R.runReward(full.s);
  assert.ok(q.xp > 0 && q.credits > 0);
  assert.ok(f.xp > q.xp * 2 && f.credits > q.credits * 2, 'a longer run earns more');
  assert.ok(levelFromXp(f.xp).level >= TIER_LEVELS[1], `one full run reaches level ${TIER_LEVELS[1]}: ${f.xp} XP`);
  const cheapest = Math.min(...R.UPGRADES.map((u) => u.cost));
  assert.ok(f.credits >= cheapest * 2, `a full run buys a couple of upgrades: ${f.credits} CR`);
  const hard = R.createRun({ seed: 1, difficulty: 'hard' }), med = R.createRun({ seed: 1 });
  for (const x of [hard, med]) Object.assign(x.stats, { sectors: 3, lines: 30, eyes: 0, quads: 0 });
  assert.ok(R.runReward(hard).xp > R.runReward(med).xp);
  assert.ok(R.levelTitle(1) && R.levelTitle(30) && R.levelTitle(1) !== R.levelTitle(30));
  // with everything bought the game still plays: the bot still restores the drive
  const all = Object.fromEntries(R.UPGRADES.map((u) => [u.id, u.max]));
  const maxed = botRun(1, 1800, { upgrades: all });
  assert.equal(maxed.s.phase, 'won');
});

// ── the two voices ──
const FULL = {
  runs: 7, next: 8, topOuts: 21, quads: 9, best: 5000, restored: 2, coins: 44, hour: 2, input: 'touch', cabinet: true,
  pongEyes: 4, nexusEaten: 6, staticCaught: 3, sector: 4, backups: 2, away: 12, name: 'PING', ach: 'FULL DEFRAG', level: 7, title: 'BLOCK MOVER'
};

test('BAD SECTOR talks in capitals, the ball in lower case, and no line is left with a hole in it', () => {
  for (const [event, lines] of Object.entries(BAD_LINES)) {
    assert.ok(lines.length > 0, event);
    for (const l of lines) {
      const text = fill(typeof l === 'string' ? l : l.t, FULL);
      assert.ok(!/[{}]/.test(text), `${event}: every {name} is something the game knows: ${text}`);
      assert.equal(text, text.toUpperCase(), `${event}: ${text}`);
      assert.ok(text.length <= 125, `${event}: fits the terminal line (${text.length}): ${text}`);
    }
  }
  for (const [event, lines] of Object.entries(BALL_LINES)) {
    for (const l of lines) {
      assert.equal(l, l.toLowerCase(), `${event}: ${l}`);
      assert.ok(l.length <= 44);
    }
  }
  assert.ok(EXIT_FLICKER.length >= 3);
});

test('BAD SECTOR only says what is true of this player', () => {
  const firstVisit = { runs: 0, next: 1, topOuts: 0, quads: 0, best: 0, restored: 0, coins: 0, hour: 14, input: 'key', cabinet: false, pongEyes: 0, nexusEaten: 0, staticCaught: 0 };
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(pick(BAD_LINES, 'boot', firstVisit, Math.random));
  for (const line of seen) assert.ok(!/REACHED THE TOP|FOUR ROWS AT ONCE|CABINET 01|NULL|COINS|MIDNIGHT|WALKED|RESTORED|YOUR BEST|STATIC/.test(line), `not true of a first visit: ${line}`);
  assert.ok([...seen].some((l) => l.includes('JUST A TAB')), 'it knows there is no arcade around it');
  const all = new Set();
  for (let i = 0; i < 500; i++) all.add(pick(BAD_LINES, 'boot', FULL, Math.random));
  assert.ok([...all].some((l) => l.includes('TOP 21 TIMES')));
  assert.ok([...all].some((l) => l.includes('THE EYE 4 TIMES')), 'what you did in cabinet 01');
  assert.ok([...all].some((l) => l.includes('NULL SAYS IT HAS 6')), 'and in cabinet 03');
  assert.equal(pick(BAD_LINES, 'no-such-event', FULL), '');
  const used = new Set(), round = [];
  for (let i = 0; i < BAD_LINES.glitch_corrupt.length; i++) round.push(pick(BAD_LINES, 'glitch_corrupt', FULL, Math.random, used));
  assert.equal(new Set(round).size, BAD_LINES.glitch_corrupt.length, 'nothing repeats until it has all been said');
});

// ── what the page and the arcade ask of these files ──
test('every line the game asks for exists', () => {
  const game = src('defrag/js/game.js');
  const asked = [...game.matchAll(/Bad\.say\('([a-zA-Z_]+)'[,)]/g)].map((m) => m[1]);
  assert.ok(asked.length > 20);
  for (const event of asked) assert.ok(BAD_LINES[event], `BAD SECTOR has a line for ${event}`);
  for (const x of R.SECTORS) assert.ok(BAD_LINES['sector_' + x.rule], `a line for ${x.name}`);
  for (const kind of Object.keys(TUNE.WARN)) assert.ok(BAD_LINES['glitch_' + kind], `a line for the ${kind} glitch`);
  assert.ok(BAD_LINES.bootFirst && BAD_LINES.boot && BAD_LINES.attract);
  for (const m of game.matchAll(/ballSay\('([a-zA-Z]+)'/g)) assert.ok(BALL_LINES[m[1]], `the ball has a line for ${m[1]}`);
});

test('the page loads the arcade\'s shared files at the arcade\'s versions, and its music exists', () => {
  const html = src('defrag/index.html'), arcade = src('index.html');
  for (const shared of ['glitchpong-cosmetics.js', 'glitchcade-power.js']) {
    const here = html.match(new RegExp(shared.replace('.', '\\.') + '(\\?v=[\\w-]+)'))[1];
    assert.ok(arcade.includes(shared + here), `${shared}${here} on both pages`);
  }
  assert.ok(html.indexOf('src="../glitchpong-cosmetics.js') < html.indexOf('src="js/game.js'));
  assert.match(html, /id="game"/, 'the arcade checks for this before it shows the frame');
  for (const k of ['left', 'right', 'soft', 'cw', 'hold', 'hard', 'step']) assert.ok(html.includes(`data-k="${k}"`), `a touch button for ${k}`);
  assert.ok(html.includes('id="setTouch"'), 'a setting for buttons or gestures');
  assert.ok(html.includes('id="scrWon"'), 'a screen for beating the game');
  assert.ok(html.includes('id="btnAchv"') && html.includes('id="setTutorial"'), 'achievements, and the tutorial again');
  assert.ok(html.includes('id="btnShop"') && html.includes('id="oGain"') && html.includes('id="mLevel"'), 'upgrades, what a run earned, the level');
  // every sector has music, and every file is one the other cabinets already ship
  for (const x of R.SECTORS) assert.ok(MUSIC[x.rule] && MUSIC[x.rule].length, `music for ${x.name}`);
  assert.ok(MUSIC.menu && MUSIC.eye);
  const files = Object.values(MUSIC).flat();
  assert.ok(files.length >= 14);
  for (const f of files) assert.ok(existsSync(new URL('../defrag/' + f, import.meta.url)), `${f} exists`);
  for (const c of ['3', '2', '1', 'GO']) assert.ok(existsSync(new URL(`../sounds/sfx/${c}.mp3`, import.meta.url)));
  for (const k of ['neutral', 'left', 'right']) assert.ok(existsSync(new URL(`../assets/boss_eye_${k}.png`, import.meta.url)), 'THE EYE\'s sprites');
});

test('every cabinet draws with the same neon.js', () => {
  // the look is shared: one file, copied, and the copies must not drift apart
  assert.equal(src('defrag/js/neon.js'), src('signal/js/neon.js'));
  assert.equal(src('defrag/js/neon.js'), src('nexus/js/neon.js'));
  const game = src('defrag/js/game.js');
  assert.match(game, /from '\.\/neon\.js'/);
  assert.match(game, /bloom\.apply\(/);
  assert.match(game, /fxFull\(\) && !Power\.saving && !bloomOff/, 'reduced FX, the battery saver and a slow machine all turn the bloom off');
});

test('the arcade knows cabinet 05', () => {
  const arcade = src('glitchcade.js'), floor = src('glitchcade-floor.js'), site = src('glitchpong-site.js'), admin = src('glitchpong-admin.js');
  assert.match(arcade, /DEFRAG_URL = 'defrag\/index\.html\?cabinet'/);
  assert.match(arcade, /id: 'defrag', title: 'DEFRAG', slot: 5/);
  assert.match(arcade, /'glitchcade:defrag'/);
  assert.match(floor, /onDefragReport/);
  assert.ok(floor.includes(`'${R.SAVE_KEY}'`), 'the daily board reads this cabinet\'s coins');
  assert.ok(site.includes(R.SAVE_KEY + ':'), 'the save export carries the record');
  assert.ok(admin.includes(`"${R.SAVE_KEY}"`), 'Reset Progress clears it');
  const wallet = src('defrag/js/wallet.js');
  assert.match(wallet, /type: 'glitchcade:exit'/);
  assert.match(wallet, /type: 'glitchcade:defrag'/);
  assert.match(wallet, /KEY: 'glitchcade_wallet_v1'/);
  assert.ok(src('index.html').includes('id="gcMenuDF"'));
});
