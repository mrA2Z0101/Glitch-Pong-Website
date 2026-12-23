import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';

// The iPhone app's native side (glitchpong-native.js): haptics and Game Center.
// (The Home Screen icon has tests of its own: tests/app-icons.test.mjs.)
// The Swift plugins are stood in for here, so these tests cover what the game
// asks of them and that the two sides agree on names. They do not run any Swift.
// See docs/haptics.md and docs/game-center.md.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const source = read('glitchpong-native.js');
const site = read('glitchpong-site.js');
const appDir = new URL('../ios-app/ios/App/App/', import.meta.url);

// A fresh copy of the module with its own storage and stand-in plugins.
function load({ stored = {}, plugins } = {}) {
  const store = Object.assign({}, stored);
  const calls = [];
  const listeners = {};
  const fake = (name, methods) => {
    const p = { addListener: (event, fn) => { listeners[`${name}.${event}`] = fn; } };
    for (const [method, answer] of Object.entries(methods)) {
      p[method] = (options) => { calls.push({ plugin: name, method, options }); return answer(options); };
    }
    return p;
  };
  const Plugins = plugins === null ? undefined : {
    GlitchHaptics: fake('GlitchHaptics', { play: async () => ({}), stop: async () => ({}) }),
    GlitchGameCenter: fake('GlitchGameCenter', Object.assign({
      signIn: async () => ({ signedIn: true, name: 'PLAYER ONE' }),
      submitScore: async () => ({}),
      reportAchievements: async () => ({}),
      show: async () => ({})
    }, plugins || {}))
  };
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const sandbox = { localStorage, Capacitor: Plugins ? { Plugins } : undefined, Math, JSON, Object, Array, Number, String, Promise, Date };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return { N: sandbox.GlitchNative, calls, listeners, store, of: (method) => calls.filter((c) => c.method === method) };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
// Objects made inside the sandbox have that realm's prototypes; compare them as plain data.
const plain = (value) => JSON.parse(JSON.stringify(value));

// ── Haptics ─────────────────────────────────────────────────────────────────

test('on the website there are no plugins, and nothing happens', () => {
  const { N, calls } = load({ plugins: null });
  assert.equal(N.haptics.available, false);
  assert.equal(N.gameCenter.available, false);
  assert.equal(N.haptics.play('hit', 0.5), false);
  assert.equal(N.haptics.stop(), false);
  assert.equal(N.gameCenter.submit('rally', 40), false);
  assert.equal(N.gameCenter.report([{ id: 'first_win', unlockedAt: 1 }]), 0);
  assert.equal(N.gameCenter.show('leaderboards'), false);
  assert.equal(calls.length, 0);
});

test('with no window.Capacitor at all, loading the file is still safe', () => {
  const require = createRequire(import.meta.url);
  const N = require('../glitchpong-native.js');
  assert.equal(N.haptics.available, false);
  assert.equal(N.haptics.level, 'full');
  assert.equal(N.haptics.play('hit', 1), false);
});

test('every pattern is a short list of taps and buzzes the plugin can play', () => {
  const { N } = load();
  const names = Object.keys(N.haptics.PATTERNS);
  assert.ok(names.length >= 15);
  for (const name of names) {
    for (const heat of [0, 0.5, 1]) {
      const events = N.haptics.build(name, heat);
      assert.ok(Array.isArray(events) && events.length > 0 && events.length <= 8, name);
      for (const e of events) {
        assert.ok(e.t >= 0 && e.t < 2, `${name}: starts within two seconds`);
        assert.ok(e.i > 0 && e.i <= 1, `${name}: intensity 0 to 1`);
        assert.ok(e.s >= 0 && e.s <= 1, `${name}: sharpness 0 to 1`);
        if ('d' in e) assert.ok(e.d > 0 && e.d <= 1.5, `${name}: a buzz is short`);
      }
    }
  }
  assert.equal(N.haptics.build('no such pattern'), null);
});

test('your own hit gets harder and crisper with Heat, and always beats the other paddle\'s', () => {
  const { N } = load();
  const cold = N.haptics.build('hit', 0)[0];
  const hot = N.haptics.build('hit', 1)[0];
  assert.ok(hot.i > cold.i && hot.s > cold.s);
  assert.ok(cold.i > N.haptics.build('rival', 1)[0].i * 1.5, 'the coldest hit of yours is clearly stronger than their hottest');
  // Heat outside 0 to 1 (or missing) can't push a value out of range.
  assert.deepEqual(plain(N.haptics.build('hit', 9)), [plain(hot)]);
  assert.deepEqual(plain(N.haptics.build('hit')), [plain(cold)]);
});

test('the setting scales every pattern, and OFF silences them', () => {
  const { N, calls, store } = load();
  assert.equal(N.haptics.level, 'full');
  const full = N.haptics.build('dash')[0].i;
  N.haptics.level = 'light';
  assert.equal(JSON.parse(store[N.haptics.KEY]).level, 'light');
  const light = N.haptics.build('dash')[0].i;
  assert.ok(light < full && light > 0);
  N.haptics.level = 'nonsense';
  assert.equal(N.haptics.level, 'light', 'an unknown level is ignored');
  N.haptics.level = 'off';
  assert.equal(N.haptics.build('dash'), null);
  assert.equal(N.haptics.play('dash'), false);
  assert.equal(calls.filter((c) => c.method === 'play').length, 0);
  assert.equal(calls.filter((c) => c.method === 'stop').length, 1, 'turning it off stops the rumble');
  // The choice is read back the next time the app opens.
  assert.equal(load({ stored: store }).N.haptics.level, 'off');
  assert.equal(load({ stored: { [N.haptics.KEY]: '{"level":"loud"}' } }).N.haptics.level, 'full');
  assert.equal(load({ stored: { [N.haptics.KEY]: 'not json' } }).N.haptics.level, 'full');
});

test('playing hands the plugin the events, and only the rumble can be stopped', () => {
  const { N, of } = load();
  assert.equal(N.haptics.play('hit', 0.5), true);
  assert.equal(N.haptics.play('critical'), true);
  const [hit, rumble] = of('play');
  assert.deepEqual(plain(hit.options), { events: plain(N.haptics.build('hit', 0.5)) });
  assert.equal(rumble.options.key, 'rumble');
  assert.ok(rumble.options.events[0].d > 1, 'each rumble overlaps the next, a second later');
  assert.equal(N.haptics.stop(), true);
  assert.deepEqual(plain(of('stop')[0].options), { key: 'rumble' });
});

test('the same pattern can\'t fire twice in the same instant', () => {
  const { N, of } = load();
  assert.equal(N.haptics.play('hit', 0.2), true);
  assert.equal(N.haptics.play('hit', 0.2), false);
  assert.equal(N.haptics.play('dash'), true, 'a different pattern still plays');
  assert.equal(of('play').length, 2);
});

test('a plugin that fails never throws into the game', async () => {
  const errors = [];
  const onRejection = (e) => errors.push(e);
  process.on('unhandledRejection', onRejection);
  try {
    const { N } = load({ plugins: { submitScore: async () => { throw new Error('offline'); }, show: () => { throw new Error('no window'); } } });
    await N.gameCenter.signIn();
    assert.equal(N.gameCenter.submit('rally', 12), true);
    assert.equal(N.gameCenter.show('dashboard'), true);
    await settle();
    await settle();
    assert.deepEqual(errors, []);
  } finally {
    process.off('unhandledRejection', onRejection);
  }
});

// ── Game Center ─────────────────────────────────────────────────────────────

const ACHIEVEMENTS = [
  { id: 'first_win', goal: 1, progress: 1, unlockedAt: 1700000000000 },
  { id: 'wins_50', goal: 50, progress: 10, unlockedAt: 0 },
  { id: 'rally_25', goal: 25, progress: 25, unlockedAt: 0 },          // at the goal but not yet unlocked by the game
  { id: 'secret_one', goal: 3, progress: 2, unlockedAt: 0, secret: true }
];

test('nothing is sent until a player is signed in', async () => {
  const { N, calls } = load({ plugins: { signIn: async () => ({ signedIn: false }) } });
  assert.equal(N.gameCenter.submit('rally', 30), false);
  assert.equal(await N.gameCenter.signIn(), false);
  assert.deepEqual(plain(N.gameCenter.state), { signedIn: false, name: '' });
  assert.equal(N.gameCenter.submit('rally', 30), false);
  assert.equal(N.gameCenter.report(ACHIEVEMENTS), 0);
  assert.equal(N.gameCenter.show('achievements'), false);
  assert.deepEqual(calls.map((c) => c.method), ['signIn']);
});

test('signing in tells whoever is watching, once', async () => {
  const { N } = load();
  const seen = [];
  const off = N.gameCenter.onChange((state) => seen.push(state));
  assert.equal(await N.gameCenter.signIn(), true);
  assert.equal(await N.gameCenter.signIn(), true);
  assert.deepEqual(plain(seen), [{ signedIn: true, name: 'PLAYER ONE' }]);
  off();
});

test('the two all-time leaderboards only ever get a higher score; the daily one gets every new best', async () => {
  const { N, of } = load();
  await N.gameCenter.signIn();
  assert.equal(N.gameCenter.submit('rally', 31), true);
  assert.equal(N.gameCenter.submit('rally', 31), false);
  assert.equal(N.gameCenter.submit('rally', 12), false);
  assert.equal(N.gameCenter.submit('rally', 40.9), true);
  assert.equal(N.gameCenter.submit('eye', 0), false, 'a zero is not a score');
  assert.equal(N.gameCenter.submit('nope', 5), false);
  assert.equal(N.gameCenter.submit('daily', 1800), true);
  assert.equal(N.gameCenter.submit('daily', 1200), true, 'tomorrow\'s first score may be lower than today\'s');
  assert.deepEqual(plain(of('submitScore').map((c) => c.options)), [
    { leaderboardId: 'glitchpong.lb.longest_rally', score: 31 },
    { leaderboardId: 'glitchpong.lb.longest_rally', score: 40 },
    { leaderboardId: 'glitchpong.lb.daily_score', score: 1800 },
    { leaderboardId: 'glitchpong.lb.daily_score', score: 1200 }
  ]);
});

test('a score Game Center refused is sent again next time', async () => {
  let fail = true;
  const { N, of } = load({ plugins: { submitScore: async () => { if (fail) throw new Error('offline'); return {}; } } });
  await N.gameCenter.signIn();
  assert.equal(N.gameCenter.submit('eye', 3), true);
  await settle();
  fail = false;
  assert.equal(N.gameCenter.submit('eye', 3), true);
  await settle();
  assert.equal(N.gameCenter.submit('eye', 3), false);
  assert.equal(of('submitScore').length, 2);
});

test('achievements go up as a percentage, and only when they have moved', async () => {
  const { N, of } = load();
  await N.gameCenter.signIn();
  assert.equal(N.gameCenter.report(ACHIEVEMENTS), 3);
  assert.deepEqual(plain(of('reportAchievements')[0].options.achievements), [
    { id: 'glitchpong.ach.first_win', percent: 100 },
    { id: 'glitchpong.ach.wins_50', percent: 19 },
    // Only the game unlocks one: progress alone stops at 99.
    { id: 'glitchpong.ach.rally_25', percent: 99 }
    // The secret one is not sent: any progress would reveal it in Game Center.
  ]);
  assert.equal(N.gameCenter.report(ACHIEVEMENTS), 0, 'nothing moved');
  const later = ACHIEVEMENTS.map((a) => (a.id === 'secret_one' ? Object.assign({}, a, { unlockedAt: 5 }) : a));
  assert.equal(N.gameCenter.report(later), 1);
  assert.deepEqual(plain(of('reportAchievements')[1].options.achievements), [{ id: 'glitchpong.ach.secret_one', percent: 100 }]);
  assert.equal(N.gameCenter.report('not a list'), 0);
});

test('a different player signing in gets everything sent again', async () => {
  const { N, of, listeners } = load();
  await N.gameCenter.signIn();
  N.gameCenter.sync({ rally: 30, eye: 2, achievements: ACHIEVEMENTS });
  N.gameCenter.sync({ rally: 30, eye: 2, achievements: ACHIEVEMENTS });
  assert.equal(of('submitScore').length, 2);
  assert.equal(of('reportAchievements').length, 1);
  listeners['GlitchGameCenter.change']({ signedIn: true, name: 'PLAYER TWO' });
  assert.equal(N.gameCenter.state.name, 'PLAYER TWO');
  N.gameCenter.sync({ rally: 30, eye: 2, achievements: ACHIEVEMENTS });
  assert.equal(of('submitScore').length, 4);
  assert.equal(of('reportAchievements').length, 2);
  listeners['GlitchGameCenter.change']({ signedIn: false });
  N.gameCenter.sync({ rally: 99, eye: 9, achievements: ACHIEVEMENTS });
  assert.equal(of('submitScore').length, 4, 'signed out: nothing more is sent');
});

test('opening Game Center names the screen, and the leaderboard if there is one', async () => {
  const { N, of } = load();
  await N.gameCenter.signIn();
  N.gameCenter.show('achievements');
  N.gameCenter.show('leaderboards', 'daily');
  N.gameCenter.show();
  assert.deepEqual(plain(of('show').map((c) => c.options)), [
    { view: 'achievements' },
    { view: 'leaderboards', leaderboardId: 'glitchpong.lb.daily_score' },
    { view: 'dashboard' }
  ]);
});

// ── The game, the Swift side and the docs agree with each other ──────────────

// The achievements the app has: the game's list without the ones marked for the arcade.
function appAchievements() {
  const list = site.slice(site.indexOf('const ACHIEVEMENTS = ['), site.indexOf('].filter((a) => !(GLITCH_STANDALONE && a.arcade));'));
  return list.split('\n').filter((line) => /^\s*\{ id: "/.test(line) && !/arcade: true/.test(line)).map((line) => /id: "(\w+)"/.exec(line)[1]);
}

test('every Game Center id is one App Store Connect will accept', () => {
  const { N } = load();
  const ids = Object.values(N.gameCenter.LEADERBOARDS).concat(appAchievements().map(N.gameCenter.achievementId));
  assert.ok(ids.length > 20);
  assert.equal(new Set(ids).size, ids.length, 'no two share an id');
  for (const id of ids) assert.match(id, /^[A-Za-z0-9._]{1,100}$/, id);
});

test('docs/game-center.md lists every leaderboard and achievement to create', () => {
  const { N } = load();
  const doc = read('docs/game-center.md');
  for (const id of Object.values(N.gameCenter.LEADERBOARDS)) assert.ok(doc.includes(`\`${id}\``), `${id} is in the doc`);
  const ids = appAchievements();
  for (const id of ids) assert.ok(doc.includes(`\`${N.gameCenter.achievementId(id)}\``), `${id} is in the doc`);
  const listed = [...doc.matchAll(/`glitchpong\.ach\.(\w+)`/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(listed)].sort(), ids.slice().sort(), 'and nothing the app doesn\'t have');
});

test('the Swift plugins have the names and methods the game calls', () => {
  const swift = {};
  for (const file of readdirSync(appDir).filter((f) => /Plugin\.swift$/.test(f))) {
    const text = readFileSync(new URL(file, appDir), 'utf8');
    const jsName = /let jsName = "(\w+)"/.exec(text)[1];
    const declared = [...text.matchAll(/CAPPluginMethod\(name: "(\w+)"/g)].map((m) => m[1]);
    const written = [...text.matchAll(/@objc func (\w+)\(_ call: CAPPluginCall\)/g)].map((m) => m[1]);
    assert.deepEqual(declared.slice().sort(), written.slice().sort(), `${file}: every declared method is written`);
    swift[jsName] = declared;
  }
  const called = {};
  for (const m of source.matchAll(/const p = plugin\("(\w+)"\);[\s\S]*?\n {4}\}/g)) {
    for (const c of m[0].matchAll(/call\(p, "(\w+)"/g)) (called[m[1]] = called[m[1]] || new Set()).add(c[1]);
  }
  assert.deepEqual(Object.keys(called).sort(), ['GlitchAppIcon', 'GlitchGameCenter', 'GlitchHaptics']);
  // The Game Center save (glitchpong-cloud.js) calls the same plugin for its own two methods.
  const cloud = read('glitchpong-cloud.js');
  assert.match(cloud, /window\.Capacitor\.Plugins\.GlitchGameCenter\)/);
  for (const c of cloud.matchAll(/\bplugin\.(\w+)\(/g)) if (c[1] !== 'addListener') called.GlitchGameCenter.add(c[1]);
  for (const [name, methods] of Object.entries(called)) {
    assert.ok(swift[name], `${name} has a Swift plugin`);
    assert.deepEqual([...methods].sort(), swift[name].slice().sort(), `${name}: Swift and JavaScript list the same methods`);
  }
});

test('every Swift file in the app is in the Xcode project, and the plugins are registered', () => {
  const project = read('ios-app/ios/App/App.xcodeproj/project.pbxproj');
  const files = readdirSync(appDir).filter((f) => f.endsWith('.swift'));
  assert.ok(files.length >= 7);
  for (const file of files) {
    assert.match(project, new RegExp(`/\\* ${file} in Sources \\*/ = \\{isa = PBXBuildFile`), `${file} is compiled`);
  }
  const bridge = readFileSync(new URL('GlitchBridgeViewController.swift', appDir), 'utf8');
  for (const file of files.filter((f) => /Plugin\.swift$/.test(f))) {
    assert.ok(bridge.includes(`registerPluginInstance(${file.replace('.swift', '')}())`), `${file} is registered`);
  }
  assert.match(readFileSync(new URL('CapacitorView.swift', appDir), 'utf8'), /GlitchBridgeViewController\(\)/);
});

test('the game only reaches the native side through glitchpong-native.js', () => {
  assert.ok(!/Capacitor\.Plugins|window\.Capacitor/.test(site), 'glitchpong-site.js never touches Capacitor itself');
  assert.match(site, /typeof GlitchNative !== "undefined"/);
  assert.match(site, /typeof GlitchDaily !== "undefined"/);
});
