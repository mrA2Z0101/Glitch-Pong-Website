import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as R from '../nexus/js/rules.js';
import { NULL_LINES, BALL_LINES, EXIT_FLICKER, pick, fill } from '../nexus/js/voice.js';
import { createAchievements, DIFFICULTY_IDS, levelFromXp, TIER_LEVELS } from '../glitchcade-kit.js';

// Black-Hole Nexus (cabinet 03), a glitched take on the spin-and-thrust rock
// shooter: the rules in nexus/js/rules.js and the two voices in nexus/js/voice.js. The run is played here by the same bot that
// plays the attract mode behind the menu. The drawing and the menus
// (nexus/js/game.js) are not covered, apart from what they ask of these files.
const { TUNE } = R;
const DT = 1 / 60;
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// advance a run, collecting its events
function advance(s, seconds, input = {}, events = []) {
  for (let i = 0; i < Math.round(seconds / DT) && s.phase !== 'over'; i++) {
    R.step(s, typeof input === 'function' ? input(s) : input, DT);
    events.push(...s.events);
    s.events.length = 0;
  }
  return events;
}
// put the ball somewhere, at rest, facing a given way (default: straight at the hole)
function place(s, th, r, facing = th + Math.PI) {
  Object.assign(s.ball, { x: Math.cos(th) * r, y: Math.sin(th) * r, vx: 0, vy: 0, a: facing, inv: 0, cool: 0 });
  s.history = [];
}
// a run that is past its countdown, with nothing on the screen and nothing arriving
function playing(opts = {}) {
  const s = R.createRun(Object.assign({ seed: 11 }, opts));
  advance(s, TUNE.INTRO + 0.1);
  assert.equal(s.phase, 'play');
  s.objs = []; s.shots = [];
  s.spawnT = 1e9;
  place(s, 0, 200);
  return s;
}
let nextId = 9000;
const debris = (s, size, o) => {
  const obj = Object.assign({ id: nextId++, kind: 'debris', size, rad: TUNE.RAD[size], look: 'brick', tint: 0, age: 2, warm: 0.5, vx: 0, vy: 0, spin: 0, rot: 0 }, o);
  s.objs.push(obj);
  return obj;
};
const pieces = (s, size) => s.objs.filter((o) => o.kind === 'debris' && (size === undefined || o.size === size));
// the bot, deciding twenty times a second like the page's attract mode
function botRun(seed, maxSeconds, skill = 1, opts = {}) {
  const s = R.createRun(Object.assign({ seed }, opts));
  let hold = {}, n = 0;
  const events = advance(s, maxSeconds, (st) => { if (n++ % 3 === 0) hold = R.botInput(st, skill); return hold; });
  return { s, events };
}

test('every fifth sector is THE EYE and the others take the six rules in turn', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => R.sectorRule(n).id),
    ['standard', 'leak', 'panic', 'lag', 'eye', 'shift', 'overclock', 'standard', 'leak', 'eye', 'panic']);
  assert.equal(R.isEyeSector(5), true);
  assert.equal(R.isEyeSector(0), false);
  for (const rule of [...R.SECTOR_RULES, R.EYE_RULE]) {
    assert.match(rule.name, /^[A-Z ]+$/);
    assert.ok(rule.line.length <= 60, `${rule.id}: the line fits the banner`);
  }
  let last = 0;
  for (let n = 1; n <= 40; n++) { const q = R.quota(n); assert.ok(q >= last && q <= 91); last = q; }
  assert.equal(R.quota(1), 5 * TUNE.MASS[3], 'sector 1 is five big pieces, broken all the way down');
});

test('Heat multiplies on Breakpoint\'s steps; depth and rally add to it', () => {
  assert.deepEqual([0, 24, 25, 49, 50, 74, 75, 100].map(R.heatMultiplier), [1, 1, 1.5, 1.5, 2, 2, 3, 3]);
  assert.deepEqual([280, 211, 209, 131, 129, 60].map(R.bandOf), [1, 1, 2, 2, 3, 3]);
  assert.equal(R.chainBonus(0), 1);
  assert.equal(R.chainBonus(20), 2);
  assert.equal(R.chainBonus(500), 2, 'the rally bonus stops at double');
  assert.equal(R.points(10, 250, 0, 0), 10);
  assert.equal(R.points(10, 100, 80, 20), 180, 'x3 for depth, x3 for Heat, x2 for the rally');
  assert.ok(R.clearBonus(8) > R.clearBonus(2));
  assert.ok(TUNE.PIECE[1] > TUNE.PIECE[2] && TUNE.PIECE[2] > TUNE.PIECE[3], 'the small pieces are worth the most');
  assert.equal(TUNE.MASS[3], 1 + 2 * TUNE.MASS[2], 'a big piece is itself and two of the next size down');
});

test('the ball turns, thrusts the way it faces, and keeps drifting', () => {
  const s = playing();
  place(s, 0, 200, 0);
  advance(s, 0.5, { right: true });
  assert.ok(Math.abs(s.ball.a - TUNE.TURN * 0.5) < 0.05, 'turned at the turn rate');
  advance(s, 0.5, { left: true });
  assert.ok(Math.abs(s.ball.a) < 0.05, 'and back');
  // thrust along a tangent, then let go
  place(s, 0, 200, Math.PI / 2);
  advance(s, 0.4, { thrust: true });
  const v = s.ball.vy;
  assert.ok(v > 80, `moving the way it faces: ${v}`);
  advance(s, 0.4);
  assert.ok(s.ball.vy > v * 0.6, 'still drifting after the button is let go');
  assert.ok(Math.hypot(s.ball.vx, s.ball.vy) <= TUNE.MAX_SPEED);
});

test('the hole pulls harder near it, and thrust always wins', () => {
  assert.ok(R.gravity(60) > R.gravity(200) && R.gravity(200) > R.gravity(289));
  assert.ok(TUNE.THRUST > R.gravity(TUNE.R_HOLE) * TUNE.SURGE_PULL * 1.5, 'even at the horizon while it breathes in');
  const s = playing();
  place(s, 1, s.holeR + TUNE.BALL_R + 6, 1);        // at the horizon's edge, facing straight out
  s.surge = { state: 'on', t: 9 };
  advance(s, 1.5, { thrust: true });
  assert.ok(R.dist(s.ball) > 150, `climbed to ${R.dist(s.ball)}`);
  assert.equal(s.balls, TUNE.BALLS);
});

test('off one side of the screen, back on the other', () => {
  const s = playing();
  place(s, 0, TUNE.R_OUT - 3, 0);
  s.ball.vx = 200;
  const events = advance(s, 0.1);
  assert.ok(events.some((e) => e.type === 'wrap'));
  assert.ok(s.ball.x < -200, `it is on the far side: ${s.ball.x}`);
  assert.ok(s.ball.vx > 150, 'still going the same way');
  // debris does the same
  const o = debris(s, 2, { x: 0, y: TUNE.R_OUT - 2, vy: 60 });
  advance(s, 0.2);
  assert.ok(o.y < -200);
  // a shot does not: it stops at the edge
  place(s, 0, 200, 0);
  advance(s, 0.05, { fire: true });
  assert.equal(s.shots.length, 1);
  advance(s, 1);
  assert.equal(s.shots.length, 0);
});

test('doing nothing loses every ball and earns nothing', () => {
  for (const input of [{}, { fire: true }, { left: true, fire: true }]) {
    const s = R.createRun({ seed: 4 });
    const events = advance(s, 120, input);
    assert.equal(s.phase, 'over', JSON.stringify(input));
    assert.equal(s.stats.sectors, 0);
    assert.equal(s.stats.coins, 0);
    assert.ok(events.some((e) => e.type === 'gameOver'));
  }
});

test('a competent player clears the first sectors and can beat the first Eye', () => {
  const runs = [1, 2, 3, 4, 5, 6].map((seed) => botRun(seed, 420));
  const reached = runs.map((r) => r.s.sector);
  if (process.env.SHOW_SCORES) console.log('sectors reached', reached, 'scores', runs.map((r) => Math.floor(r.s.score)));
  assert.ok(reached.filter((n) => n >= 4).length >= 5, `most runs get to sector 4: ${reached}`);
  assert.ok(reached.filter((n) => n >= 6).length >= 3, `and half of them beat THE EYE: ${reached}`);
  for (const { s, events } of runs) {
    const clears = events.filter((e) => e.type === 'sectorClear');
    assert.ok(clears.length > 0, 'sector 1 was cleared');
    assert.equal(clears.reduce((sum, e) => sum + e.coins, 0), s.stats.coins, 'coins are what the sectors paid');
    assert.ok(clears.every((e) => e.coins === (e.eye ? R.COINS.eye : R.COINS.sector)));
    assert.ok(Number.isFinite(s.score) && s.score >= 0);
  }
});

test('a sector pays the same coins as Breakpoint', () => {
  assert.deepEqual(R.COINS, { sector: 2, eye: 10 });
  const wallet = src('breakpoint/js/wallet.js');
  assert.match(wallet, /const COINS = \{ sector: 2, boss: 10 \}/);
});

test('a shot breaks a big piece in two, and those in two again', () => {
  const s = playing();
  place(s, 0, 200, Math.PI / 2);                    // facing along the tangent
  const big = debris(s, 3, { x: 200, y: 110 });
  let events = advance(s, 0.3, { fire: true });
  const first = events.find((e) => e.type === 'break');
  assert.equal(first.size, 3);
  assert.equal(first.pts, R.points(TUNE.PIECE[3], 200, 0, 1));
  assert.ok(!s.objs.includes(big));
  assert.ok(pieces(s, 2).length >= 1, 'it left medium pieces behind');
  // shoot everything that is left: seven pieces in all from one big one.
  // (The ball is held still and the pieces are frozen where they land, so
  // this is only about what breaks into what.)
  s.freeze = 1e9;
  const pilot = (st) => {
    Object.assign(st.ball, { x: 200, y: 0, vx: 0, vy: 0, inv: 99 });
    const left = pieces(st);
    if (!left.length) return {};
    const o = left.reduce((p, q) => (Math.hypot(p.x - 200, p.y) < Math.hypot(q.x - 200, q.y) ? p : q));
    const off = R.angDiff(st.ball.a, Math.atan2(o.y, o.x - 200));
    return { left: off < -0.03, right: off > 0.03, fire: Math.abs(off) < 0.08 };
  };
  advance(s, 40, pilot, events);
  assert.equal(pieces(s).length, 0, 'all of it is gone');
  const breaks = events.filter((e) => e.type === 'break');
  assert.equal(breaks.length, TUNE.MASS[3]);
  assert.deepEqual(breaks.map((e) => e.size).sort(), [1, 1, 1, 1, 2, 2, 3]);
  assert.equal(s.stats.broken, 7);
  assert.equal(s.bits, 7, 'and each one counts toward the sector');
  assert.ok(s.bestChain >= 2, 'a rally');
  assert.ok(s.score > TUNE.PIECE[3]);
});

test('breaking the last piece of the quota clears the sector and pays', () => {
  const s = playing();
  place(s, 0, 200, Math.PI / 2);
  s.bits = s.quota - 1;
  debris(s, 1, { x: 200, y: 90 });
  debris(s, 3, { x: -100, y: -100 });
  const events = advance(s, 0.3, { fire: true });
  const clear = events.find((e) => e.type === 'sectorClear');
  assert.ok(clear);
  assert.equal(clear.coins, 2);
  assert.equal(s.phase, 'clear');
  assert.equal(s.objs.length, 0, 'what was left is swept away');
  advance(s, TUNE.CLEAR + 0.1);
  assert.equal(s.sector, 2);
  assert.equal(s.rule.id, 'leak');
  assert.equal(s.bits, 0);
  // the rally ends if nothing else is broken in time
  const r = playing();
  place(r, 0, 200, Math.PI / 2);
  debris(r, 1, { x: 200, y: 90 });
  advance(r, 0.3, { fire: true });
  assert.equal(r.chain, 1);
  const later = advance(r, TUNE.CHAIN_WINDOW + 0.3, (st) => ({ thrust: R.dist(st.ball) < 180, left: false }));
  assert.ok(later.some((e) => e.type === 'chainBreak'));
  assert.equal(r.chain, 0);
});

test('a kill is worth more the nearer the ball is to the hole when it makes it', () => {
  const at = (r) => {
    const s = playing();
    place(s, 0, r, Math.PI / 2);
    debris(s, 1, { x: r, y: 80 });
    return advance(s, 0.3, { fire: true }).find((e) => e.type === 'break');
  };
  const far = at(240), mid = at(180), near = at(110);
  assert.deepEqual([far.band, mid.band, near.band], [1, 2, 3]);
  assert.equal(mid.pts, far.pts * 2);
  assert.equal(near.pts, far.pts * 3);
});

test('something still materialising can\'t be touched or shot', () => {
  const s = playing();
  const o = debris(s, 2, { x: s.ball.x, y: s.ball.y, age: 0, warm: 1 });
  let events = advance(s, 0.3, { fire: true });
  assert.equal(s.balls, TUNE.BALLS, 'the ball passed through it while it formed');
  assert.ok(!events.some((e) => e.type === 'break'));
  o.x = s.ball.x; o.y = s.ball.y; o.age = 0.95;
  events = advance(s, 0.3);
  assert.ok(events.some((e) => e.type === 'ballLost' && e.cause === 'debris'), 'solid now');
});

test('debris takes a ball; a near miss scores instead', () => {
  const s = playing();
  debris(s, 2, { x: s.ball.x + 10, y: s.ball.y });
  let events = advance(s, 0.2);
  const lost = events.find((e) => e.type === 'ballLost');
  assert.equal(lost.cause, 'debris');
  assert.equal(s.balls, TUNE.BALLS - 1);
  assert.ok(s.ball.inv > 0, 'the new ball can\'t be hurt for a moment');
  assert.ok(R.dist(s.ball) > 190, 'and it starts again from high up');
  assert.ok(Math.hypot(s.ball.vx, s.ball.vy) > 40, 'already moving round the hole');
  // a graze: close enough to count, not close enough to hit
  const g = playing();
  debris(g, 2, { x: g.ball.x + TUNE.RAD[2] * 0.88 + TUNE.BALL_R + 7, y: g.ball.y });
  events = advance(g, 0.1);
  assert.ok(events.some((e) => e.type === 'graze'));
  assert.equal(g.balls, TUNE.BALLS);
  assert.equal(g.stats.grazes, 1);
  assert.ok(g.score > 0 && g.heat > 0);
});

test('LOYAL: the last ball refuses the horizon once a sector, if its moods are on', () => {
  const s = playing();
  s.balls = 1;
  place(s, 2, s.holeR + TUNE.BALL_R + 1);
  let events = advance(s, 0.4);
  assert.ok(events.some((e) => e.type === 'loyal'));
  assert.equal(s.balls, 1);
  assert.ok(s.ball.vx * s.ball.x + s.ball.vy * s.ball.y > 0, 'thrown back out');
  events = advance(s, 20);
  assert.ok(events.some((e) => e.type === 'gameOver'), 'the second time it goes in');
  // moods off: no refusal
  const off = playing({ moods: false });
  off.balls = 1;
  place(off, 2, off.holeR + TUNE.BALL_R + 1);
  events = advance(off, 0.4);
  assert.ok(!events.some((e) => e.type === 'loyal'));
  assert.equal(off.phase, 'over');
});

test('power-ups: a firewall takes one hit, a spread fires three, a freeze stops the debris', () => {
  const s = playing();
  s.objs.push({ id: nextId++, kind: 'power', power: 'shield', x: s.ball.x, y: s.ball.y, vx: 0, vy: 0, rad: 12, age: 1, warm: 0.2, life: 9 });
  advance(s, 0.1);
  assert.equal(s.shield, true);
  debris(s, 2, { x: s.ball.x + 8, y: s.ball.y });
  const events = advance(s, 0.2);
  assert.ok(events.some((e) => e.type === 'shieldBreak'));
  assert.equal(s.shield, false);
  assert.equal(s.balls, TUNE.BALLS);
  assert.equal(pieces(s).length, 0, 'the firewall destroyed what it hit');

  const m = playing();
  m.spread = TUNE.SPREAD_T;
  advance(m, 0.05, { fire: true });
  assert.equal(m.shots.length, 3);
  m.spread = 0; m.shots = []; m.ball.cool = 0;
  advance(m, 0.05, { fire: true });
  assert.equal(m.shots.length, 1);

  const f = playing();
  f.freeze = TUNE.FREEZE_T;
  const junk = debris(f, 2, { x: -150, y: 0, vx: 0, vy: 40 });
  advance(f, 1, { thrust: true });
  assert.equal(junk.y, 0);
  f.ball.inv = 99;
  advance(f, TUNE.FREEZE_T);
  assert.ok(junk.y > 0, 'and it moves again afterwards');
  // a power-up left alone goes away
  const p = playing();
  p.objs.push({ id: nextId++, kind: 'power', power: 'freeze', x: -200, y: 0, vx: 0, vy: 0, rad: 12, age: 1, warm: 0.2, life: 0.5 });
  p.ball.inv = 99;
  advance(p, 0.7, { thrust: true });
  assert.equal(p.objs.length, 0);
});

test('MEMORY LEAK: every piece the hole eats widens it, up to a limit', () => {
  const s = playing({ sector: 2 });
  assert.equal(s.rule.id, 'leak');
  place(s, 0, 250, 0);
  s.ball.inv = 99;
  const before = s.holeR;
  for (let i = 0; i < 30; i++) debris(s, 1, { x: Math.cos(i) * (s.holeR + 2 + i * 0.01), y: Math.sin(i) * (s.holeR + 2 + i * 0.01), vx: -Math.cos(i) * 60, vy: -Math.sin(i) * 60 });
  const events = advance(s, 1, { thrust: true });
  assert.ok(events.filter((e) => e.type === 'debrisEaten').length >= 12);
  assert.equal(s.leak, TUNE.LEAK_MAX);
  assert.ok(Math.abs(s.holeR - before - TUNE.LEAK_MAX) < 2);
  assert.equal(s.bits, 0, 'what the hole eats does not count toward the sector');
  // breaking a piece yourself narrows it again
  place(s, 0, 250, Math.PI / 2);
  s.objs = [];
  debris(s, 1, { x: 250, y: 80 });
  advance(s, 0.3, { fire: true });
  assert.equal(s.leak, TUNE.LEAK_MAX - TUNE.LEAK_PLUG);
  // a standard sector's hole does not grow from what it eats
  const plain = playing();
  place(plain, 0, 250, 0);
  debris(plain, 1, { x: plain.holeR + 1, y: 0, vx: -60 });
  advance(plain, 0.5, { thrust: true });
  assert.equal(plain.leak, 0);
});

test('LAG SPIKE puts the ball back where it was; QUANTUM SHIFT moves the debris across', () => {
  const s = playing({ sector: 4 });
  assert.equal(s.rule.id, 'lag');
  place(s, 0, 220, Math.PI / 2);
  s.lag = { state: 'idle', t: 1 };
  const events = [];
  advance(s, 1 + TUNE.LAG_WARN - 0.05, { thrust: true }, events);
  assert.ok(events.some((e) => e.type === 'lagWarn'), 'warned first');
  assert.ok(!events.some((e) => e.type === 'lagSnap'));
  const target = R.lagTarget(s);
  const yBefore = s.ball.y;
  advance(s, 0.1, { thrust: true }, events);
  assert.ok(events.some((e) => e.type === 'lagSnap'));
  assert.ok(s.ball.y < yBefore - 30, 'it went backwards');
  assert.ok(Math.hypot(s.ball.x - target.x, s.ball.y - target.y) < 40, 'to about where the warning showed');
  assert.ok(s.ball.inv > 0);

  const q = playing({ sector: 6 });
  assert.equal(q.rule.id, 'shift');
  const far = debris(q, 2, { x: 100, y: -150 });
  const onBall = debris(q, 2, { x: -q.ball.x + 20, y: -q.ball.y });     // its far side is where the ball is
  assert.equal(R.shiftLands(q, far), true);
  assert.equal(R.shiftLands(q, onBall), false);
  q.shift = { state: 'warn', t: 0.05 };
  const ev = advance(q, 0.1);
  assert.ok(ev.some((e) => e.type === 'shiftJump'));
  assert.ok(Math.abs(far.x + 100) < 3 && Math.abs(far.y - 150) < 3, 'to the far side of the hole');
  assert.ok(onBall.x < 0, 'but nothing lands on the ball');
  assert.equal(q.balls, TUNE.BALLS);
});

test('OVERCLOCK drifts the debris faster and pays half again for a kill', () => {
  const s = playing({ sector: 7 });
  assert.equal(s.rule.id, 'overclock');
  place(s, 0, 250, Math.PI / 2);
  const junk = debris(s, 2, { x: 0, y: -280, vx: 0, vy: 0 });
  junk.vx = 50;
  const x = junk.x;
  advance(s, 1, {});
  assert.ok(Math.abs(junk.x - x - 50 * TUNE.OVERCLOCK) < 4, `moved ${junk.x - x}`);
  s.heat = 0;
  place(s, 0, 250, Math.PI / 2);
  debris(s, 1, { x: 250, y: 80 });
  const ev = advance(s, 0.3, { fire: true });
  assert.equal(ev.find((e) => e.type === 'break').pts, R.points(TUNE.PIECE[1] * 1.5, 250, 0, 1));
});

test('at Critical Heat the hole breathes in and NULL throws your score at you', () => {
  const s = playing();
  place(s, 0, 240, 0);
  s.score = 123456;
  s.heat = 95; s.theftT = 0.1; s.surge = { state: 'idle', t: 0.1 };
  const events = advance(s, 0.3, { thrust: true });
  assert.ok(events.some((e) => e.type === 'heatCritical'));
  const theft = events.find((e) => e.type === 'hudTheft');
  assert.equal(theft.digits, '3456', 'the last four digits of the score');
  const glyphs = s.objs.filter((o) => o.look === 'glyph');
  assert.deepEqual(glyphs.map((o) => o.ch), ['3', '4', '5', '6']);
  assert.ok(glyphs.every((o) => o.warm >= 1 && o.size === 1), 'small pieces that take a moment to become solid');
  assert.ok(events.some((e) => e.type === 'surgeWarn'));
  advance(s, TUNE.SURGE_WARN + 0.1, { thrust: true }, events);
  assert.equal(s.surge.state, 'on');
  // one of your own digits is a cause of death with its own name
  const g = glyphs[0];
  g.age = 5; g.x = s.ball.x; g.y = s.ball.y; g.vx = g.vy = 0;
  s.ball.inv = 0;
  advance(s, 0.1, {}, events);
  assert.ok(events.some((e) => e.type === 'ballLost' && e.cause === 'score'));
  assert.ok(R.CAUSES.score);
  assert.ok(s.heat < 95 - 20, 'losing a ball cools things down');
});

test('NULL notices when you stop shooting', () => {
  const s = playing();
  s.ball.inv = 999;
  const events = advance(s, TUNE.IDLE + 1, (st) => ({ thrust: R.dist(st.ball) < 200, left: false }));
  assert.ok(events.some((e) => e.type === 'idle'));
});

test('THE EYE gets harder each time it comes back', () => {
  const a = R.eyeSpec(5), b = R.eyeSpec(10), c = R.eyeSpec(15), z = R.eyeSpec(500);
  assert.ok(b.hp > a.hp && b.gazeW > a.gazeW && b.gapHalf < a.gapHalf);
  assert.equal(a.beams, 1);
  assert.equal(b.beams, 1);
  assert.equal(c.beams, 2, 'from the third Eye it looks both ways');
  assert.ok(z.hp <= 96 && z.gapHalf >= 34 && z.gazeW <= 0.95, 'and it stops getting worse');
  assert.ok(a.gapHalf * 2 > TUNE.BALL_R * 8, 'the gap is a good deal wider than the ball');
});

test('THE EYE: its gaze takes a ball anywhere but the gap, and not while it is shut', () => {
  const eye = (r, lid = 'open') => {
    const s = playing({ sector: 5 });
    assert.equal(s.rule.id, 'eye');
    s.eye.lidT = 1e9; s.eye.gapSpeed = 0; s.eye.lid = lid;
    place(s, 1, r(s));
    s.eye.gazeTh = 1 - 0.1;                       // the bar is just about to sweep over the ball
    return s;
  };
  let s = eye((st) => R.gapRadius(st.eye));
  advance(s, 0.5);
  assert.equal(s.balls, TUNE.BALLS, 'threaded the gap');
  s = eye((st) => R.gapRadius(st.eye) + st.eye.gapHalf + 30);
  const events = advance(s, 0.5);
  assert.ok(events.some((e) => e.type === 'ballLost' && e.cause === 'gaze'));
  s = eye((st) => R.gapRadius(st.eye) + st.eye.gapHalf + 30, 'shut');
  advance(s, 0.5);
  assert.equal(s.balls, TUNE.BALLS, 'shut: it isn\'t looking');
});

test('THE EYE: shots hurt it while it is open, bounce off while it is shut, and it pays 10', () => {
  const s = playing({ sector: 5 });
  s.eye.lidT = 1e9; s.eye.gazeW = 0; s.eye.gazeTh = Math.PI;       // looking the other way
  place(s, 0, 150);                                                 // facing the hole
  const hp = s.eye.hp;
  assert.ok(hp >= 40, 'it takes a lot of shots');
  s.eye.lid = 'shut';
  let events = advance(s, 0.6, (st) => ({ fire: true, thrust: false, left: false, right: false }));
  assert.ok(events.some((e) => e.type === 'eyeDeflect'));
  assert.equal(s.eye.hp, hp, 'wasted');
  s.eye.lid = 'open';
  place(s, 0, 150);
  events = advance(s, 0.6, { fire: true });
  assert.ok(events.some((e) => e.type === 'eyeHit'));
  assert.ok(s.eye.hp < hp);
  // the last one
  s.eye.hp = 1;
  place(s, 0, 150);
  events = advance(s, 0.6, { fire: true });
  const clear = events.find((e) => e.type === 'sectorClear');
  assert.ok(events.some((e) => e.type === 'eyeDefeated'));
  assert.equal(clear.eye, true);
  assert.equal(clear.coins, 10);
  assert.equal(s.stats.eyes, 1);
});

test('GRUDGE: against THE EYE the ball\'s shots bend toward it, if its moods are on', () => {
  const bend = (moods) => {
    const s = playing({ sector: 5, moods });
    s.eye.lidT = 1e9; s.eye.gazeW = 0; s.eye.gazeTh = Math.PI;
    place(s, 0, 200, Math.PI / 2 + 0.5);            // firing well wide of the hole
    advance(s, 0.03, { fire: true });
    const shot = s.shots[0];
    advance(s, 0.3, { thrust: false });
    return shot.vx;                                 // how hard it has been pulled toward the middle
  };
  assert.ok(bend(true) < bend(false) - 20, 'pulled in harder with moods on');
});

test('the run recap names what ended it', () => {
  const s = R.createRun({ seed: 9 });
  advance(s, 120);
  const r = R.runRecap(s);
  assert.ok(r.cause === R.CAUSES.eaten || r.cause === R.CAUSES.debris);
  assert.equal(r.sector, 1);
  assert.equal(r.coins, 0);
  assert.equal(r.broken, 0);
  for (const c of ['eaten', 'debris', 'score', 'gaze']) assert.match(R.CAUSES[c], /^[A-Z ]+$/);
});

test('the save: junk is dropped, runs are folded in, bests only go up', () => {
  assert.deepEqual(R.sanitizeSave(null), R.defaultSave());
  assert.deepEqual(R.sanitizeSave('garbage'), R.defaultSave());
  const clean = R.sanitizeSave({ best: 4200.9, runs: -3, ballsEaten: 'many', vol: 400, fx: 0, talk: false, crashSeen: 1, evil: { x: 1 } });
  assert.equal(clean.best, 4200);
  assert.equal(clean.runs, 0);
  assert.equal(clean.ballsEaten, 0);
  assert.equal(clean.vol, 100);
  assert.equal(clean.fx, false);
  assert.equal(clean.talk, false);
  assert.equal(clean.moods, true, 'a switch that was never saved is on');
  assert.equal(clean.crashSeen, true);
  assert.equal('evil' in clean, false);
  assert.match(R.SAVE_KEY, /^[a-z0-9_-]{1,40}$/i, 'the key survives the save export\'s filter');

  const save = R.defaultSave();
  save.best = 50;
  const s = R.createRun({ seed: 9 });
  advance(s, 120);
  s.score = 900;
  let fresh = R.recordRun(save, s);
  assert.deepEqual(fresh, { best: true, sector: true, bestHere: true });
  assert.equal(save.bestMedium, 900, 'the best on that difficulty too');
  assert.equal(save.best, 900);
  assert.equal(save.ballsLost, TUNE.BALLS);
  s.score = 10;
  fresh = R.recordRun(save, s);
  assert.equal(fresh.best, false);
  assert.equal(save.best, 900);
  assert.equal(save.ballsLost, TUNE.BALLS * 2);
  // the new fields: a difficulty that is one of the three, and the lesson not yet done
  assert.equal(R.defaultSave().tutorialDone, false);
  assert.equal(R.defaultSave().difficulty, 'medium');
  const odd = R.sanitizeSave({ difficulty: 'impossible', tutorialDone: 'yes', bestHard: 77.5, deepKills: -4 });
  assert.equal(odd.difficulty, 'medium');
  assert.equal(odd.tutorialDone, true);
  assert.equal(odd.bestHard, 77);
  assert.equal(odd.deepKills, 0);
  assert.equal(R.sanitizeSave({ difficulty: 'hard' }).difficulty, 'hard');
});

// ── difficulty and achievements ──
test('Easy, Medium and Hard: gentler and kinder, the game as made, faster and meaner', () => {
  assert.deepEqual(Object.keys(R.DIFFICULTY), DIFFICULTY_IDS);
  const [e, m, h] = DIFFICULTY_IDS.map((difficulty) => R.createRun({ seed: 3, difficulty }));
  assert.equal(R.createRun({ seed: 3 }).difficulty, 'medium', 'Medium if none is given');
  assert.equal(R.createRun({ seed: 3, difficulty: 'impossible' }).difficulty, 'medium');
  assert.deepEqual([e.balls, m.balls, h.balls], [4, TUNE.BALLS, 2]);
  // Medium is TUNE exactly
  const md = R.DIFFICULTY.medium;
  assert.deepEqual([md.pull, md.speed, md.debris, md.eyeHp, md.gaze, md.gap, md.inv, md.power], [1, 1, 1, 1, 1, 0, TUNE.RESPAWN_INV, TUNE.POWER_CHANCE]);
  assert.ok(e.diff.pull < 1 && h.diff.pull > 1, 'the hole pulls less on Easy, more on Hard');
  assert.ok(e.diff.speed < 1 && h.diff.speed > 1 && e.diff.debris < 1 && h.diff.debris > 1);
  assert.ok(e.diff.inv > md.inv && h.diff.inv < md.inv);
  // THE EYE: fewer shots and a wider gap on Easy, more and narrower on Hard
  const eyes = DIFFICULTY_IDS.map((difficulty) => R.createRun({ seed: 3, difficulty, sector: 5 }).eye);
  const spec = R.eyeSpec(5);
  assert.equal(eyes[1].hp, spec.hp);
  assert.equal(eyes[1].gapHalf, spec.gapHalf);
  assert.ok(eyes[0].hp < spec.hp && eyes[2].hp > spec.hp);
  assert.ok(eyes[0].gapHalf > spec.gapHalf && eyes[2].gapHalf < spec.gapHalf);
  assert.ok(eyes[2].gapHalf * 2 > TUNE.BALL_R * 8, 'even on Hard the gap is a good deal wider than the ball');
  assert.ok(eyes[0].gazeW < eyes[1].gazeW && eyes[2].gazeW > eyes[1].gazeW);
  // the same kill scores x0.75, x1 and x1.5
  const pts = DIFFICULTY_IDS.map((difficulty) => {
    const s = playing({ difficulty });
    place(s, 0, 240, Math.PI / 2);
    debris(s, 1, { x: 240, y: 80 });
    return advance(s, 0.3, { fire: true }).find((x) => x.type === 'break').pts;
  });
  const base = R.points(TUNE.PIECE[1], 240, 0, 1);
  assert.deepEqual(pts, [Math.round(base * 0.75), base, Math.round(base * 1.5)]);
  // Hard is still fair: the bot clears sectors on it and beats THE EYE at a human pace
  const hard = [1, 2, 3, 4, 5, 6].map((seed) => botRun(seed, 420, 1, { difficulty: 'hard' }).s);
  const reached = hard.map((s) => s.sector);
  assert.ok(hard.every((s) => s.stats.sectors >= 1), `every Hard run salvages a sector: ${reached}`);
  assert.ok(hard.filter((s) => s.stats.eyes >= 1).length >= 2, `and some of them beat THE EYE: ${reached}`);
});

test('the achievements: ids that survive the save, goals the game can reach, and they unlock mid-run', () => {
  const ids = R.ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(R.ACHIEVEMENTS.length >= 16 && R.ACHIEVEMENTS.length <= 21);
  assert.equal(R.ACHIEVEMENTS.filter((a) => a.secret).length, 3, 'three secrets');
  const allUp = R.ACHIEVEMENTS.find((a) => a.id === 'all_upgrades');
  assert.equal(allUp.goal, R.UPGRADES.reduce((a, u) => a + u.max, 0), 'every rank of every upgrade');
  const stats = R.achievementStats(R.defaultSave(), null);
  for (const a of R.ACHIEVEMENTS) {
    assert.match(a.id, /^[a-z0-9_-]{1,40}$/);
    assert.ok(a.stat in stats, `${a.id}: ${a.stat} is something the game counts`);
    assert.ok(a.goal >= 1 && a.name === a.name.toUpperCase() && a.desc.length <= 80, a.id);
    assert.ok(a.coins === undefined || (a.coins >= 2 && a.coins <= 15), `${a.id}: pays 2 to 15`);
  }
  // a run in progress counts toward them as it goes
  const save = R.defaultSave();
  const s = playing({ sector: 5, difficulty: 'hard' });
  s.eye.lidT = 1e9; s.eye.gazeW = 0; s.eye.gazeTh = Math.PI; s.eye.hp = 1;
  place(s, 0, 150);
  advance(s, 0.6, { fire: true });
  assert.equal(s.stats.eyes, 1);
  const live = R.achievementStats(save, s);
  assert.equal(live.bestSector, 5);
  assert.equal(live.hardEyes, 1, 'THE EYE beaten on Hard');
  assert.equal(live.cleanEyes, 1, 'and without losing a ball');
  const store = () => ({ v: null, read() { return this.v; }, write(x) { this.v = x; } });
  const got = createAchievements('nexus', R.ACHIEVEMENTS, { store: store() }).check(live).map((a) => a.id);
  for (const id of ['eye', 'hard_eye', 'clean_eye']) assert.ok(got.includes(id), id);
  // the counters each come from something that happens in a run
  const k = playing();
  place(k, 0, 110, Math.PI / 2);
  debris(k, 1, { x: 110, y: 80 });
  advance(k, 0.3, { fire: true });
  assert.equal(k.stats.deepKills, 1, 'a kill from inside the x3 ring');
  k.heat = 95;
  place(k, 0, 240, 0);
  advance(k, 0.1, { thrust: true });
  assert.equal(k.stats.criticals, 1);
  place(k, 0, TUNE.R_OUT - 3, 0);
  k.ball.vx = 200;
  advance(k, 0.1);
  assert.equal(k.stats.wraps, 1);
  // folded into the save at the end of a run
  const after = R.defaultSave();
  R.recordRun(after, k);
  assert.deepEqual([after.deepKills, after.criticals, after.wraps, after.broken], [1, 1, 1, 1]);
  // a whole bot run unlocks a good handful
  const run = botRun(2, 420);
  const whole = R.defaultSave();
  R.recordRun(whole, run.s);
  const many = createAchievements('nexus', R.ACHIEVEMENTS, { store: store() }).check(R.achievementStats(whole, null));
  assert.ok(many.length >= 8, `a full run unlocks ${many.length}: ${many.map((a) => a.id)}`);
});

test('the guided first run has a step for each control, Heat, the warnings, THE EYE and the hole', () => {
  const game = src('nexus/js/game.js');
  for (const id of ['turn', 'thrust', 'fire', 'hole', 'bands', 'wrap', 'heat', 'warn', 'rules', 'eye']) assert.match(game, new RegExp(`id: '${id}'`), `a step for ${id}`);
  assert.match(game, /createTutor\(/);
  assert.match(game, /tutorialDone/);
  assert.match(game, /createAchievements\('nexus'/);
});

// ── levels and upgrades ──
test('the upgrade tree: three branches of four, every upgrade in one place, dearer further down', () => {
  assert.equal(R.UPGRADES.length, 12);
  assert.equal(R.UPGRADE_TREE.length, 3);
  const placed = R.UPGRADE_TREE.flatMap((b) => b.nodes);
  assert.deepEqual(placed.slice().sort(), R.UPGRADES.map((u) => u.id).sort());
  for (const b of R.UPGRADE_TREE) {
    assert.equal(b.nodes.length, 4);
    const costs = b.nodes.map((id) => R.UPGRADES.find((u) => u.id === id).cost);
    assert.deepEqual(costs, costs.slice().sort((x, y) => x - y), `${b.name}: deeper costs more`);
  }
  for (const u of R.UPGRADES) {
    assert.match(u.id, /^[a-z0-9_]{1,30}$/);
    assert.ok(u.desc.length <= 60 && u.name === u.name.toUpperCase() && u.max >= 1 && u.max <= 3, u.id);
    assert.ok(u.cost >= 150 && u.cost <= 1400, u.id);
  }
  // the save holds every rank, flat, and cleans what it is given
  const clean = R.sanitizeSave({ up_thrusters: 9, up_rally: -2, up_slingshot: 1, xp: 1234.5, credits: 'lots', upgradesOn: false });
  assert.deepEqual([clean.up_thrusters, clean.up_rally, clean.up_slingshot, clean.xp, clean.credits, clean.upgradesOn], [3, 0, 1, 1234, 0, false]);
  assert.equal(R.sanitizeSave({}).upgradesOn, true);
  for (const u of R.UPGRADES) assert.equal(R.defaultSave()['up_' + u.id], 0);
  // no upgrades: the game exactly as made
  const plain = R.createRun({ seed: 2 });
  assert.deepEqual([plain.thrust, plain.turn, plain.pull, plain.warnMult, plain.chainWindow, plain.powerChance, plain.balls],
    [TUNE.THRUST, TUNE.TURN, 1, 1, TUNE.CHAIN_WINDOW, TUNE.POWER_CHANCE, TUNE.BALLS]);
  // what the achievements read
  const save = R.defaultSave();
  save.up_thrusters = 2; save.up_gyro = 1; save.xp = 1e6;
  const st = R.achievementStats(save, null);
  assert.equal(st.upgrades, 3);
  assert.equal(st.level, 30);
});

test('each upgrade does what it says', () => {
  const all = Object.fromEntries(R.UPGRADES.map((u) => [u.id, u.max]));
  const plain = R.createRun({ seed: 4 }), up = R.createRun({ seed: 4, upgrades: all });
  assert.equal(up.balls, plain.balls + 2, 'SPARE BALL');
  assert.ok(Math.abs(up.thrust - TUNE.THRUST * 1.3) < 1e-9, 'THRUSTERS: 10% a rank');
  assert.ok(Math.abs(up.turn - TUNE.TURN * 1.36) < 1e-9, 'GYROSCOPE: 12% a rank');
  assert.ok(Math.abs(up.pull - 0.84) < 1e-9, 'ANCHOR: 8% less a rank');
  assert.ok(Math.abs(up.warnMult - 1.5) < 1e-9, 'EARLY WARNING');
  assert.ok(Math.abs(up.chainWindow - TUNE.CHAIN_WINDOW - 1.5) < 1e-9, 'LONG RALLY');
  assert.ok(Math.abs(up.powerChance - TUNE.POWER_CHANCE * 1.9) < 1e-9, 'LUCKY BREAK');
  assert.equal(up.shield, true, 'BOOT FIREWALL');
  assert.ok(up.heat >= 25, 'PREHEAT');
  // the flight really is faster: the same half second of turning goes further
  const t0 = playing(), t1 = playing({ upgrades: { gyro: 3 } });
  for (const x of [t0, t1]) place(x, 0, 200, 0);
  advance(t0, 0.5, { right: true }); advance(t1, 0.5, { right: true });
  assert.ok(Math.abs(t1.ball.a - t0.ball.a * 1.36) < 0.03);
  // a warning lasts longer
  const w = playing({ upgrades: { early_warning: 2 } });
  place(w, 0, 240, 0);
  w.heat = 60; w.surge = { state: 'idle', t: 0.01 };
  advance(w, 0.05, { thrust: true });
  assert.equal(w.surge.state, 'warn');
  assert.ok(w.surge.t > TUNE.SURGE_WARN * 1.4, 'the breath is warned 50% longer');
  // AFTERGLOW: a new ball is safe 2 s longer
  const a = playing({ upgrades: { afterglow: 2 } });
  debris(a, 2, { x: a.ball.x + 10, y: a.ball.y });
  advance(a, 0.05);
  assert.ok(Math.abs(a.ball.inv - (TUNE.RESPAWN_INV + 2)) < 0.1, `safe for ${a.ball.inv}`);
  // SLINGSHOT: once a sector the horizon throws the ball back, with balls to spare
  const sl = playing({ upgrades: { slingshot: 1 } });
  place(sl, 2, sl.holeR + TUNE.BALL_R + 1);
  let ev = advance(sl, 0.3);
  assert.ok(ev.some((e) => e.type === 'slingshot'));
  assert.equal(sl.balls, TUNE.BALLS);
  place(sl, 2, sl.holeR + TUNE.BALL_R + 1);
  ev = advance(sl, 0.3);
  assert.ok(ev.some((e) => e.type === 'ballLost' && e.cause === 'eaten'), 'the second time it takes it');
  // DEEP SALVAGE
  const base = R.createRun({ seed: 1 }), mined = R.createRun({ seed: 1, upgrades: { deep_salvage: 2 } });
  for (const x of [base, mined]) Object.assign(x.stats, { sectors: 3, broken: 120, eyes: 1 });
  assert.equal(R.runReward(mined).xp, Math.round(R.runReward(base).xp * 1.3));
  assert.equal(R.runReward(mined).credits, Math.round(R.runReward(base).credits * 1.3));
});

test('runs earn XP and credits: a full run opens the next tier, Hard earns more, and maxed upgrades keep it fair', () => {
  const quick = botRun(3, 120), full = botRun(2, 420);
  const q = R.runReward(quick.s), f = R.runReward(full.s);
  assert.ok(q.xp > 0 && q.credits > 0);
  assert.ok(f.xp > q.xp * 2 && f.credits > q.credits * 2, 'a longer run earns more');
  assert.ok(levelFromXp(f.xp).level >= TIER_LEVELS[1], `one full run reaches level ${TIER_LEVELS[1]}: ${f.xp} XP`);
  const cheapest = Math.min(...R.UPGRADES.map((u) => u.cost));
  assert.ok(f.credits >= cheapest * 2, `a full run buys a couple of upgrades: ${f.credits} CR`);
  const runs = DIFFICULTY_IDS.map((difficulty) => R.createRun({ seed: 1, difficulty }));
  for (const x of runs) Object.assign(x.stats, { sectors: 3, broken: 120, eyes: 0 });
  const xp = runs.map((x) => R.runReward(x).xp);
  assert.ok(xp[0] < xp[1] && xp[1] < xp[2], `Easy earns less, Hard more: ${xp}`);
  assert.equal(R.levelTitle(1), R.LEVEL_TITLES[0]);
  assert.equal(R.LEVEL_TITLES.length, 10);
  assert.ok(R.levelTitle(30) && R.levelTitle(1) !== R.levelTitle(30));
  for (const t of R.LEVEL_TITLES) assert.equal(t, t.toUpperCase());
  // with everything bought the game still plays: the bot still beats THE EYE, on Medium and on Hard
  const all = Object.fromEntries(R.UPGRADES.map((u) => [u.id, u.max]));
  for (const difficulty of ['medium', 'hard']) {
    const maxed = botRun(1, 420, 1, { upgrades: all, difficulty }).s;
    assert.ok(maxed.stats.eyes >= 1, `${difficulty}, maxed: reached ${maxed.sector}`);
  }
});

// ── the two voices ──
const FULL = {
  runs: 7, next: 8, ballsLost: 21, ballsEaten: 9, best: 5000, coins: 44, hour: 2, input: 'touch', cabinet: true,
  pongRally: 41, pongWins: 3, pongLosses: 5, bpSectors: 12, sector: 4, quota: 16, score: 1234, balls: 2, chain: 10, away: 12,
  ach: 'NOTHING LEFT TO BOLT ON', startBalls: 3, tutoring: true, level: 30, title: 'THE ONE THAT GOT AWAY'
};

test('NULL talks in capitals, the ball in lower case, and no line is left with a hole in it', () => {
  for (const [event, lines] of Object.entries(NULL_LINES)) {
    assert.ok(lines.length > 0, event);
    for (const l of lines) {
      const text = fill(typeof l === 'string' ? l : l.t, FULL);
      assert.ok(!/[{}]/.test(text), `${event}: every {name} is something the game knows: ${text}`);
      assert.equal(text, text.toUpperCase(), `${event}: ${text}`);
      assert.ok(text.length <= 110, `${event}: fits the terminal line: ${text}`);
    }
  }
  for (const [event, lines] of Object.entries(BALL_LINES)) {
    for (const l of lines) {
      assert.equal(l, l.toLowerCase(), `${event}: ${l}`);
      assert.ok(l.length <= 40);
    }
  }
  assert.ok(EXIT_FLICKER.length >= 3);
});

test('NULL only says what is true of this player', () => {
  const firstVisit = { runs: 0, next: 1, ballsLost: 0, ballsEaten: 0, best: 0, coins: 0, hour: 14, input: 'key', cabinet: false, pongRally: 0, bpSectors: 0 };
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(pick(NULL_LINES, 'boot', firstVisit, Math.random));
  for (const line of seen) {
    assert.ok(!/CABINET 01|CABINET 02|COINS|MIDNIGHT|THUMB|WALKED|YOUR BEST/.test(line), `not true of a first visit by keyboard, in the afternoon, from a link: ${line}`);
  }
  assert.ok([...seen].some((l) => l.includes('TYPED MY ADDRESS')), 'it knows there is no arcade around it');
  // someone who has played the other two cabinets hears about them
  const all = new Set();
  for (let i = 0; i < 400; i++) all.add(pick(NULL_LINES, 'boot', FULL, Math.random));
  assert.ok([...all].some((l) => l.includes('41')), 'the longest rally from cabinet 01');
  assert.ok([...all].some((l) => l.includes('12 SECTORS')), 'the sectors purged in cabinet 02');
  assert.ok([...all].some((l) => l.includes('MIDNIGHT')));
  assert.ok([...all].some((l) => l.includes('THUMB')));
  // an event with every line conditional still has something for anyone, or nothing at all
  assert.equal(pick(NULL_LINES, 'no-such-event', FULL), '');
});

test('nothing is repeated until everything that fits has been said', () => {
  const used = new Set();
  const n = NULL_LINES.ballEaten.length;
  const round = [];
  for (let i = 0; i < n; i++) round.push(pick(NULL_LINES, 'ballEaten', FULL, Math.random, used));
  assert.equal(new Set(round).size, n, 'one full round, no repeats');
  assert.ok(pick(NULL_LINES, 'ballEaten', FULL, Math.random, used), 'and then it starts again');
});

// ── what the page and the arcade ask of these files ──
test('every line the game asks for exists', () => {
  const game = src('nexus/js/game.js');
  const asked = [...game.matchAll(/Null\.say\('([a-zA-Z_]+)'[,)]/g)].map((m) => m[1]);
  assert.ok(asked.length > 20);
  for (const event of asked) assert.ok(NULL_LINES[event], `NULL has a line for ${event}`);
  for (const rule of [...R.SECTOR_RULES, R.EYE_RULE]) assert.ok(NULL_LINES['rule_' + rule.id], `a line for the ${rule.id} sector`);
  assert.ok(NULL_LINES.crash && NULL_LINES.bootFirst);
  for (const m of game.matchAll(/ballSay\('([a-zA-Z]+)'/g)) assert.ok(BALL_LINES[m[1]], `the ball has a line for ${m[1]}`);
  // what ended the run decides what NULL says about it
  for (const key of ['ballEaten', 'ballGaze', 'ballScore', 'ballDebris']) assert.ok(NULL_LINES[key]);
});

test('the page loads the arcade\'s shared files at the arcade\'s versions', () => {
  const html = src('nexus/index.html'), arcade = src('index.html');
  for (const shared of ['glitchpong-cosmetics.js', 'glitchcade-power.js']) {
    assert.ok(existsSync(new URL('../' + shared, import.meta.url)));
    const here = html.match(new RegExp(shared.replace('.', '\\.') + '(\\?v=[\\w-]+)'))[1];
    assert.ok(arcade.includes(shared + here), `${shared}${here} on both pages`);
  }
  assert.ok(html.indexOf('src="../glitchpong-cosmetics.js') < html.indexOf('src="js/game.js'), 'skins are loaded before the game asks for them');
  assert.match(html, /id="game"/, 'the arcade checks for this before it shows the frame');
  for (const k of ['left', 'right', 'thrust', 'fire']) assert.ok(html.includes(`data-k="${k}"`), `a touch button for ${k}`);
  for (const id of ['btnAchv', 'setTutorial', 'btnSkipTut', 'btnShop', 'oGain', 'mLevel']) assert.ok(html.includes(`id="${id}"`), `the page has ${id}`);
  // the music and the Eye are the other cabinets' files
  const audio = src('nexus/js/audio.js'), game = src('nexus/js/game.js');
  for (const m of [...audio.matchAll(/'\.\.\/([^']+\.mp3)'/g), ...game.matchAll(/'\.\.\/([^']+\.png)'/g)]) {
    assert.ok(existsSync(new URL('../' + m[1], import.meta.url)), `${m[1]} exists`);
  }
});

test('the recorded sounds are Glitch Pong\'s files, and the countdown is its pixel art', async () => {
  const { RECORDED } = await import('../nexus/js/audio.js');
  const { SAMPLES, SFX_DIR } = await import('../glitchcade-kit.js');
  assert.equal(SFX_DIR, '../sounds/sfx/', 'the kit looks one folder up, as the cabinet pages do');
  const audio = src('nexus/js/audio.js'), game = src('nexus/js/game.js');
  for (const [name, [sample, vol]] of Object.entries(RECORDED)) {
    assert.ok(SAMPLES[sample], `${name}: ${sample} is one of the kit's samples`);
    assert.ok(existsSync(new URL('../sounds/sfx/' + SAMPLES[sample], import.meta.url)), `sounds/sfx/${SAMPLES[sample]} exists`);
    assert.ok(vol > 0 && vol <= 1, name);
    // a synthesized sound for each, until its recording has loaded
    assert.match(audio, new RegExp(`\\b${name}: \\(`), `${name} has a synthesized fallback`);
  }
  // the moments the arcade shares
  for (const sample of ['hover', 'start', 'over', 'glitch', 'near', 'critical', 'score', 'crowd', 'teleport']) {
    assert.ok(Object.values(RECORDED).some((r) => r[0] === sample), `something plays ${sample}`);
  }
  // and the page asks for every one of them by name
  for (const name of Object.keys(RECORDED)) {
    if (name === 'hover') continue;
    assert.ok(new RegExp(`(sfx|snd)\\('${name}'`).test(game), `game.js plays ${name}`);
  }
  // frequent sounds stay synthesized
  for (const name of ['shot', 'break', 'eyeTick', 'type']) assert.ok(!RECORDED[name], `${name} stays synthesized`);
  assert.match(game, /drawCountdown\(ctx, String\(n\)/, 'the 3 · 2 · 1 is the pixel art');
  assert.match(game, /drawCountdown\(ctx, 'GO'/, 'and so is GO');
  assert.match(game, /mountKit\(\{.*hover: \(\) => audio\.sfx\('hover'\)/, 'buttons make the hover sound');
  for (const k of ['1', '2', '3', 'GO']) assert.ok(existsSync(new URL(`../assets/${k}.png`, import.meta.url)));
});

test('the arcade knows cabinet 03', () => {
  const arcade = src('glitchcade.js'), floor = src('glitchcade-floor.js'), site = src('glitchpong-site.js'), admin = src('glitchpong-admin.js');
  assert.match(arcade, /NEXUS_URL = 'nexus\/index\.html\?cabinet'/);
  assert.match(arcade, /id: 'nexus', title: 'BLACK-HOLE NEXUS', slot: 3/);
  assert.match(arcade, /'glitchcade:nexus'/);
  assert.match(floor, /onNexusReport/);
  assert.ok(floor.includes(`'${R.SAVE_KEY}'`), 'the daily board reads this cabinet\'s coins');
  assert.ok(site.includes(R.SAVE_KEY + ':'), 'the save export carries the record');
  assert.ok(admin.includes(`"${R.SAVE_KEY}"`), 'Reset Progress clears it');
  // the frame posts what the arcade listens for
  const wallet = src('nexus/js/wallet.js');
  assert.match(wallet, /type: 'glitchcade:exit'/);
  assert.match(wallet, /type: 'glitchcade:nexus'/);
  assert.match(wallet, /KEY: 'glitchcade_wallet_v1'/);
});
