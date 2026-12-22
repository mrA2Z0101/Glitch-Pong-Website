import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

// Daily Glitch (glitchpong-daily.js): the iPhone app's challenge of the day.
// One arena and one rule twist a day, the same for everyone, with a score, a
// streak and a coin reward. See docs/daily-glitch.md.
const require = createRequire(import.meta.url);
const D = require('../glitchpong-daily.js');
const site = readFileSync(new URL('../glitchpong-site.js', import.meta.url), 'utf8');

const DAY = 86400000;
const at = (iso) => Date.parse(iso);
const win = (over = {}) => Object.assign({ won: true, playerScore: 7, opponentScore: 3, bestRally: 12, eyeSurvivals: 0 }, over);
const loss = (over = {}) => Object.assign({ won: false, playerScore: 4, opponentScore: 7, bestRally: 9, eyeSurvivals: 0 }, over);

// The 730 days from 1 January 2026.
const START = D.dayNumber('2026-01-01');
const twoYears = Array.from({ length: 730 }, (_, i) => D.challenge(D.keyOfDay(START + i)));

test('the day turns over at midnight UTC, wherever the player is', () => {
  assert.equal(D.dayKey(at('2026-12-22T00:00:00Z')), '2026-12-22');
  assert.equal(D.dayKey(at('2026-12-22T23:59:59Z')), '2026-12-22');
  assert.equal(D.dayKey(at('2026-12-23T00:00:00Z')), '2026-12-23');
  assert.equal(D.msUntilNext(at('2026-12-22T23:00:00Z')), 3600000);
  assert.equal(D.msUntilNext(at('2026-12-22T00:00:00Z')), DAY);
  assert.equal(D.keyOfDay(D.dayNumber('2028-02-29')), '2028-02-29');
  assert.ok(Number.isNaN(D.dayNumber('yesterday')));
});

test('a date always gives the same challenge', () => {
  const a = D.challenge('2026-12-22');
  assert.deepEqual(a, D.challenge('2026-12-22'));
  assert.equal(a.date, '2026-12-22');
  assert.equal(a.difficulty, 'medium');
  assert.ok(D.ARENAS.includes(a.arena));
  assert.ok(D.TWISTS.some((t) => t.id === a.twist.id && t.name === a.twist.name));
  assert.equal(D.challenge('not a date'), null);
  // The caller may change what it was handed without changing the next answer.
  a.rules.winScore = 99;
  assert.notEqual(D.challenge('2026-12-22').rules.winScore, 99);
});

test('no arena comes up two days running, and none is left out for long', () => {
  for (let i = 1; i < twoYears.length; i++) {
    assert.notEqual(twoYears[i].arena, twoYears[i - 1].arena, `${twoYears[i].date} repeats the day before`);
  }
  const last = {};
  let longest = 0;
  twoYears.forEach((c, i) => {
    if (c.arena in last) longest = Math.max(longest, i - last[c.arena]);
    last[c.arena] = i;
  });
  assert.equal(Object.keys(last).length, D.ARENAS.length, 'every arena comes up');
  assert.ok(longest < D.ARENAS.length * 2, `an arena was away for ${longest} days`);
});

test('every twist comes up, and never on an arena it is barred from', () => {
  const seen = new Set();
  for (const c of twoYears) {
    const twist = D.TWISTS.find((t) => t.id === c.twist.id);
    seen.add(twist.id);
    assert.ok(!(twist.not || []).includes(c.arena), `${c.date}: ${twist.id} on ${c.arena}`);
    assert.deepEqual(c.rules, twist.rules);
  }
  assert.equal(seen.size, D.TWISTS.length);
});

test('the arenas are the game\'s own, minus the one that has to be earned', () => {
  const registry = site.slice(site.indexOf('const ARENA_REGISTRY = ['), site.indexOf('function getArena('));
  const ids = [...registry.matchAll(/^ {8}id:\s+"(\w+)"/gm)].map((m) => m[1]);
  assert.ok(ids.length >= 20, 'found the arena list in glitchpong-site.js');
  assert.deepEqual(D.ARENAS, ids.filter((id) => id !== 'lair'));
  assert.match(registry, /id:\s+"lair"[\s\S]*eyeReward/, 'the lair is still the locked one');
});

test('a twist only changes rules the game has, and never makes a match easier to farm', () => {
  const block = site.slice(site.indexOf('const STANDARD_RULES = Object.freeze({'));
  const standard = Function(`return (${block.slice(block.indexOf('{'), block.indexOf('});') + 1)});`)();
  assert.equal(standard.winScore, 7);
  const ids = new Set();
  for (const twist of D.TWISTS) {
    assert.ok(!ids.has(twist.id), `${twist.id} is listed once`);
    ids.add(twist.id);
    assert.ok(twist.name && twist.desc);
    for (const [rule, value] of Object.entries(twist.rules)) {
      assert.ok(rule in standard, `${twist.id}: the game has no rule called ${rule}`);
      assert.equal(typeof value, typeof standard[rule], `${twist.id}.${rule}`);
    }
    for (const arena of twist.not || []) assert.ok(D.ARENAS.includes(arena), `${twist.id} bars a real arena`);
    // A daily match earns XP and coins like any other, so it can't be a shorter or slower one.
    const r = Object.assign({}, standard, twist.rules);
    assert.ok(r.winScore >= standard.winScore, `${twist.id} shortens the match`);
    assert.ok(r.startSpeed >= standard.startSpeed && r.speedGain >= standard.speedGain, `${twist.id} slows the ball`);
    assert.ok(r.maxSpeed === 0 || r.maxSpeed >= standard.maxSpeed, `${twist.id} lowers the top speed`);
    assert.ok(r.boss && r.heatRate >= standard.heatRate, `${twist.id} keeps the Eye away`);
  }
});

test('the score rewards winning, a clean sheet, a long rally and the Eye', () => {
  const S = D.SCORE;
  assert.equal(D.score(win({ opponentScore: 0, bestRally: 0 })).total, S.win + 7 * S.point);
  assert.equal(D.score(win()).total, S.win + 7 * S.point + 3 * S.conceded + 12 * S.rallyHit);
  assert.equal(D.score(win({ eyeSurvivals: 1 })).total - D.score(win()).total, S.eye);
  // The rally only counts up to the cap.
  assert.equal(D.score(win({ bestRally: 500 })).total, D.score(win({ bestRally: S.rallyCap })).total);
  // A win always beats a loss with the same rally.
  assert.ok(D.score(win({ playerScore: 7, opponentScore: 6 })).total > D.score(loss({ playerScore: 6, opponentScore: 7 })).total);
  assert.equal(D.score(loss({ playerScore: 0, opponentScore: 7, bestRally: 0 })).total, 0, 'never below zero');
  assert.equal(D.score(null).total, 0);
  assert.equal(D.score({ won: true, playerScore: 'x', opponentScore: -4, bestRally: NaN }).total, S.win);
  const parts = D.score(win()).parts;
  assert.equal(parts.reduce((sum, p) => sum + p.points, 0), D.score(win()).total);
});

test('the first win of each day pays, and pays more as the streak grows', () => {
  let state = D.fresh();
  const paid = [];
  for (let i = 0; i < 8; i++) {
    const out = D.record(state, D.keyOfDay(START + i), win());
    assert.equal(out.firstWin, true);
    assert.equal(out.streak, i + 1);
    paid.push(out.coins);
    state = out.state;
  }
  assert.deepEqual(paid, [15, 17, 19, 21, 23, 25, 25, 25]);
  assert.equal(state.streak, 8);
  assert.equal(state.bestStreak, 8);
  assert.equal(state.wins, 8);
});

test('a second win the same day pays nothing more, but a better score still counts', () => {
  const first = D.record(D.fresh(), '2026-12-22', win({ opponentScore: 5 }));
  const again = D.record(first.state, '2026-12-22', win({ opponentScore: 0 }));
  assert.equal(again.coins, 0);
  assert.equal(again.firstWin, false);
  assert.equal(again.newBest, true);
  assert.equal(again.streak, 1);
  assert.equal(again.state.attempts, 2);
  assert.equal(again.state.best, again.score);
  const worse = D.record(again.state, '2026-12-22', loss());
  assert.equal(worse.newBest, false);
  assert.equal(worse.state.best, again.score, 'the best of the day stands');
  assert.equal(worse.state.attempts, 3);
});

test('a loss pays nothing and leaves the streak to be saved later that day', () => {
  const yesterday = D.record(D.fresh(), '2026-12-21', win());
  const lost = D.record(yesterday.state, '2026-12-22', loss());
  assert.equal(lost.coins, 0);
  assert.equal(lost.firstWin, false);
  assert.equal(lost.streak, 1, 'yesterday\'s streak is still alive');
  assert.equal(D.view(lost.state, '2026-12-22').wonToday, false);
  assert.equal(D.view(lost.state, '2026-12-22').reward, 17);
  const saved = D.record(lost.state, '2026-12-22', win());
  assert.equal(saved.streak, 2);
  assert.equal(saved.coins, 17);
});

test('missing a day ends the streak', () => {
  let state = D.fresh();
  for (const day of ['2026-12-19', '2026-12-20', '2026-12-21']) state = D.record(state, day, win()).state;
  assert.equal(D.view(state, '2026-12-21').streak, 3);
  assert.equal(D.view(state, '2026-12-22').streak, 3, 'still alive the day after');
  assert.equal(D.view(state, '2026-12-23').streak, 0, 'gone once a day is missed');
  assert.equal(D.view(state, '2026-12-23').bestStreak, 3);
  const back = D.record(state, '2026-12-23', win());
  assert.equal(back.streak, 1);
  assert.equal(back.coins, 15);
  assert.equal(back.state.bestStreak, 3);
});

test('the menu shows today only: yesterday\'s tries and best score are gone', () => {
  const out = D.record(D.fresh(), '2026-12-22', win());
  assert.deepEqual(D.view(out.state, '2026-12-22'), { streak: 1, bestStreak: 1, wonToday: true, attempts: 1, best: out.score, reward: 0, wins: 1 });
  const next = D.view(out.state, '2026-12-23');
  assert.equal(next.attempts, 0);
  assert.equal(next.best, 0);
  assert.equal(next.wonToday, false);
  assert.equal(next.reward, 17);
  assert.deepEqual(D.view(null, '2026-12-22'), { streak: 0, bestStreak: 0, wonToday: false, attempts: 0, best: 0, reward: 15, wins: 0 });
});

test('a damaged or hand-edited record is cleaned up', () => {
  assert.deepEqual(D.sanitize(null), D.fresh());
  assert.deepEqual(D.sanitize('nope'), D.fresh());
  const odd = D.sanitize({ day: '2026-13-99', attempts: -3, best: 1e12, won: 'yes', lastWin: 'soon', streak: 400, bestStreak: 2, wins: 9 });
  assert.equal(odd.day, '');
  assert.equal(odd.attempts, 0);
  assert.equal(odd.best, 0, 'a best score needs a day to belong to');
  assert.equal(odd.won, false);
  assert.equal(odd.lastWin, '');
  assert.equal(odd.streak, 0, 'a streak needs a last win');
  const kept = D.sanitize({ day: '2026-12-22', attempts: 2, best: 1800, won: true, lastWin: '2026-12-22', streak: 4, bestStreak: 6, wins: 11, extra: 'x' });
  assert.deepEqual(kept, { day: '2026-12-22', attempts: 2, best: 1800, won: true, lastWin: '2026-12-22', streak: 4, bestStreak: 6, wins: 11 });
  // record() never changes the record it was given.
  const before = JSON.stringify(kept);
  D.record(kept, '2026-12-23', win());
  assert.equal(JSON.stringify(kept), before);
});

test('the website keeps the record through a save export and import', () => {
  assert.match(site, /glitchPong_daily_v1: \(v\) =>/, 'the save knows the Daily Glitch key');
  assert.equal(D.KEY, 'glitchPong_daily_v1');
});
