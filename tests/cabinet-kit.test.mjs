import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as K from '../glitchcade-kit.js';

// The parts Black-Hole Nexus, Signal Lost and DEFRAG share: difficulty,
// achievements and the tutorial (glitchcade-kit.js). Each game's own lists are
// checked in its own test file.
const memStore = (start = null) => {
  let v = start === null ? null : JSON.parse(JSON.stringify(start));
  return { read: () => (v === null ? null : JSON.parse(JSON.stringify(v))), write: (x) => { v = JSON.parse(JSON.stringify(x)); }, peek: () => v };
};

test('three difficulties, as in Glitch Pong, and Medium is the game as it was made', () => {
  assert.deepEqual(K.DIFFICULTY_IDS, ['easy', 'medium', 'hard']);
  assert.equal(K.difficultyOf('medium').score, 1);
  assert.ok(K.difficultyOf('easy').score < 1 && K.difficultyOf('hard').score > 1);
  assert.equal(K.cleanDifficulty('nightmare'), 'medium');
  assert.equal(K.cleanDifficulty('hard'), 'hard');
  assert.equal(K.difficultyOf(undefined).id, 'medium');
});

test('achievements unlock at their goal, once, and pay', () => {
  const list = [
    { id: 'a', name: 'A', desc: 'one row', stat: 'rows', goal: 1 },
    { id: 'b', name: 'B', desc: 'ten rows', stat: 'rows', goal: 10, coins: 8 },
    { id: 'c', name: 'C', desc: 'by name' }
  ];
  const store = memStore(), paid = [], heard = [];
  const ach = K.createAchievements('defrag', list, { store, pay: (n, a) => paid.push([a.id, n]), now: () => 1234 });
  ach.onUnlock((a) => heard.push(a.id));
  assert.deepEqual(ach.check({ rows: 0 }), []);
  assert.deepEqual(ach.check({ rows: 3 }).map((a) => a.id), ['a']);
  assert.deepEqual(ach.check({ rows: 3 }), [], 'not twice');
  assert.deepEqual(ach.check({ rows: 12 }).map((a) => a.id), ['b']);
  assert.equal(ach.unlock('c').id, 'c');
  assert.equal(ach.unlock('c'), null);
  assert.equal(ach.unlock('nope'), null);
  assert.deepEqual(paid, [['a', K.ACH_COINS], ['b', 8], ['c', K.ACH_COINS]]);
  assert.deepEqual(heard, ['a', 'b', 'c']);
  assert.equal(ach.count(), 3);
  assert.deepEqual(store.peek().defrag, { a: 1234, b: 1234, c: 1234 });
  // the screen's view: progress, capped at the goal
  const fresh = K.createAchievements('signal', list, { store });
  const view = fresh.all({ rows: 4 });
  assert.deepEqual(view.map((a) => [a.id, a.got, a.have]), [['a', false, 1], ['b', false, 4], ['c', false, 0]]);
  assert.equal(fresh.count(), 0, 'one game\'s unlocks are its own');
  // erasing one game's leaves the others
  fresh.reset();
  assert.deepEqual(store.peek().defrag, { a: 1234, b: 1234, c: 1234 });
});

test('another tab\'s unlock is not paid for twice', () => {
  const list = [{ id: 'a', name: 'A', desc: '', stat: 'n', goal: 1 }];
  const store = memStore();
  let paid = 0;
  const one = K.createAchievements('nexus', list, { store, pay: (n) => { paid += n; } });
  const two = K.createAchievements('nexus', list, { store, pay: (n) => { paid += n; } });
  one.check({ n: 1 });
  two.check({ n: 1 });
  assert.equal(paid, K.ACH_COINS);
});

test('the achievement record drops anything that isn\'t one', () => {
  assert.deepEqual(K.sanitizeAchievements(null), { nexus: {}, signal: {}, defrag: {} });
  const clean = K.sanitizeAchievements({ defrag: { ok: 5.7, 'bad id!': 3, neg: -1, str: 'x' }, other: { a: 1 }, signal: [1, 2] });
  assert.deepEqual(clean, { nexus: {}, signal: {}, defrag: { ok: 5 } });
  assert.match(K.ACH_KEY, /^[a-z0-9_-]{1,40}$/i, 'the key survives the save export\'s filter');
});

test('the tutorial shows each step until it is done, then fillers, then finishes', () => {
  const steps = [
    { id: 'move', text: 'move', done: (e) => e.moves >= 2 },
    { id: 'heat', text: 'heat', when: (e) => e.heat > 10, done: (e, shown) => shown >= 1 },
    { id: 'clear', text: 'clear rows', filler: true, done: () => false }
  ];
  const tut = K.createTutor(steps);
  const e = { moves: 0, heat: 0 };
  assert.equal(tut.tick(0.1, e).id, 'move');
  assert.deepEqual(tut.progress(), { done: 0, total: 2 });
  e.moves = 2;
  assert.equal(tut.tick(0.1, e).id, 'clear', 'nothing else has anything to say yet');
  e.heat = 20;
  assert.equal(tut.tick(0.1, e).id, 'heat', 'a real step takes over from the filler');
  assert.equal(tut.tick(0.5, e).id, 'heat');
  assert.equal(tut.tick(0.6, e), null, 'every real step is done');
  assert.equal(tut.finished, true);
  const skipped = K.createTutor(steps);
  skipped.skip();
  assert.equal(skipped.tick(0.1, e), null);
});

test('levels: a curve to 30, and XP past the top is kept', () => {
  assert.deepEqual(K.levelFromXp(0), { level: 1, into: 0, need: K.xpToNext(1), progress: 0 });
  assert.equal(K.levelFromXp(K.xpForLevel(3)).level, 3);
  assert.equal(K.levelFromXp(K.xpForLevel(3) - 1).level, 2);
  assert.equal(K.levelFromXp(1e12).level, K.LEVEL_MAX);
  assert.equal(K.levelFromXp(-5).level, 1);
  for (let l = 2; l < K.LEVEL_MAX; l++) assert.ok(K.xpToNext(l) > K.xpToNext(l - 1), 'each level takes longer');
});

test('upgrades: the one above first, then the level, then the credits', () => {
  const ups = [{ id: 'a', name: 'A', cost: 100, max: 2 }, { id: 'b', name: 'B', cost: 300, max: 1 }];
  const tree = [{ name: 'X', nodes: ['a', 'b'] }];
  const save = { credits: 1000, up_a: 0, up_b: 0 };
  assert.equal(K.upgradeState(tree, ups, 'b', save, 99).state, 'locked', 'needs A first');
  assert.equal(K.buyUpgrade(tree, ups, 'a', save, 1), true);
  assert.deepEqual([save.credits, save.up_a], [900, 1]);
  assert.equal(K.upgradeState(tree, ups, 'b', save, 1).state, 'level', `needs level ${K.TIER_LEVELS[1]}`);
  assert.equal(K.upgradeState(tree, ups, 'a', save, 1).cost, 160, 'each rank costs more');
  assert.equal(K.buyUpgrade(tree, ups, 'b', save, K.TIER_LEVELS[1]), true);
  assert.equal(K.buyUpgrade(tree, ups, 'b', save, 99), false, 'one rank only');
  assert.equal(K.upgradeState(tree, ups, 'b', save, 99).state, 'max');
  const poor = { credits: 50 };
  assert.deepEqual([K.upgradeState(tree, ups, 'a', poor, 1).state, K.upgradeState(tree, ups, 'a', poor, 1).short], ['short', 50]);
  assert.equal(K.buyUpgrade(tree, ups, 'a', poor, 1), false);
  assert.deepEqual(K.ranksOf(ups, { up_a: 7, up_b: 'x' }), { a: 2, b: 0 }, 'clamped and cleaned');
});

test('the save export carries every field of every cabinet\'s save', async () => {
  const fs = await import('node:fs');
  const site = fs.readFileSync(new URL('../glitchpong-site.js', import.meta.url), 'utf8');
  const cap = Number(site.match(/const CABINET_FIELDS = (\d+);/)[1]);
  for (const g of K.ACH_GAMES) {
    const R = await import(`../${g}/js/rules.js`);
    const n = Object.keys(R.defaultSave()).length;
    assert.ok(n <= cap, `${g}'s save has ${n} fields; the export carries ${cap}`);
    for (const [k, v] of Object.entries(R.defaultSave())) assert.ok(['number', 'boolean', 'string'].includes(typeof v), `${g}.${k} is flat`);
  }
});

test('the save export and Reset Progress know the achievement record', () => {
  const read = (p) => import('node:fs').then((fs) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
  return Promise.all([read('glitchpong-site.js'), read('glitchpong-admin.js')]).then(([site, admin]) => {
    assert.ok(site.includes(K.ACH_KEY + ':'), 'exported');
    assert.ok(admin.includes(`"${K.ACH_KEY}"`), 'cleared');
  });
});
