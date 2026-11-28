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
