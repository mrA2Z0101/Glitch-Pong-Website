import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// The iPhone app's Game Center save: glitchpong-cloud.js compares this device's save
// with the one in the player's Game Center account and decides which way it goes.
// The native half (GlitchGameCenterPlugin.swift, which also sends the leaderboards and
// achievements) is stood in for by a fake here.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const saveText = (prog, wallet = {}, extra = {}) => JSON.stringify({
  game: 'glitch-pong', type: 'save', version: 1,
  data: { glitchPong_progression_v1: prog, glitchcade_wallet_v1: wallet, ...extra }
});
const NONE = { level: 1, totalXP: 0, matchesPlayed: 0, wins: 0 };
const LOW = { level: 3, totalXP: 900, matchesPlayed: 6, wins: 2 };
const HIGH = { level: 9, totalXP: 9000, matchesPlayed: 40, wins: 22 };
const FORK = { level: 4, totalXP: 1500, matchesPlayed: 3, wins: 3 };   // more XP than LOW, fewer matches

// A page with a save in storage and, optionally, a Game Center plugin whose "cloud" is `gc.text`.
function page({ local = null, gc = null, idle = true } = {}) {
  const store = {};
  const session = {};
  const storage = (o) => ({
    getItem: (k) => (k in o ? o[k] : null),
    setItem: (k, v) => { o[k] = String(v); },
    removeItem: (k) => { delete o[k]; }
  });
  if (local) store.save = local;
  const heard = {};
  const timers = [];
  const window = {
    addEventListener: (ev, fn) => { (heard[ev] = heard[ev] || []).push(fn); },
    dispatchEvent: () => true,
    location: { reload: () => { window.reloads += 1; } },
    reloads: 0,
    // The real GlitchSave cleans every value; this one keeps what the comparison reads.
    GlitchSave: {
      snapshot: () => store.save || '',
      parse: (text) => {
        let obj = null;
        try { obj = JSON.parse(text); } catch (e) { return { ok: false }; }
        if (!obj || obj.game !== 'glitch-pong' || Number(obj.version) > 1) return { ok: false };
        const p = obj.data.glitchPong_progression_v1 || {};
        const w = obj.data.glitchcade_wallet_v1 || {};
        return { ok: true, save: obj.data, summary: { level: p.level || 1, wins: p.wins || 0, matches: p.matchesPlayed || 0, coins: w.coins || 0, prizes: 0, achievements: 0 } };
      },
      apply: (save) => { store.save = JSON.stringify({ game: 'glitch-pong', type: 'save', version: 1, data: save }); }
    }
  };
  if (gc) {
    gc.loads = 0; gc.stores = 0; gc.listeners = {};
    window.Capacitor = { Plugins: { GlitchGameCenter: {
      addListener: (ev, fn) => { gc.listeners[ev] = fn; },
      signIn: async () => gc.player,
      loadSave: async ({ name }) => {
        gc.loads += 1; gc.name = name;
        if (gc.offline) throw new Error('offline');
        return gc.text == null ? { found: false } : { found: true, data: gc.text };
      },
      storeSave: async ({ data }) => { gc.stores += 1; gc.text = data; return {}; }
    } } };
  }
  const sandbox = {
    window, localStorage: storage(store), sessionStorage: storage(session),
    document: { addEventListener: (ev, fn) => { (heard[ev] = heard[ev] || []).push(fn); } },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].fn = () => {}; },
    CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
    Promise, JSON, Object, Array, Number, String, Math, Date
  };
  vm.createContext(sandbox);
  vm.runInContext(`${read('glitchpong-cloud.js')}\nthis.Cloud = GlitchCloud;`, sandbox);
  const Cloud = sandbox.Cloud;
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
  return {
    Cloud, store, session, window, heard, timers, settle,
    state: { idle },
    async start() { Cloud.attach({ isIdle: () => this.state.idle }); await settle(); return Cloud.status(); },
    level: () => JSON.parse(store.save).data.glitchPong_progression_v1.level
  };
}
// What the plugin's signIn() answers: `saves` is the switch in capacitor.config.json.
const SIGNED_IN = { saves: true, signedIn: true, playerId: 'G:1', name: 'Tester' };

test('decide: which way a save goes', () => {
  const { Cloud } = page();
  const d = (text) => Cloud.describe(text);
  const low = d(saveText(LOW)), high = d(saveText(HIGH)), fork = d(saveText(FORK)), none = d(saveText(NONE));
  const lowMuted = d(saveText(LOW, {}, { glitchcade_muted: '1' }));
  const go = (local, cloud, synced = '', known = true) => Cloud.decide({ local, cloud, synced, known });

  assert.equal(go(null, null), 'idle', 'nothing anywhere');
  assert.equal(go(none, null), 'idle', 'a save with no progress is not worth uploading');
  assert.equal(go(low, null), 'upload', 'first backup');
  assert.equal(go(low, d(saveText(LOW))), 'match');
  assert.equal(go(null, high), 'adopt', 'new install');
  assert.equal(go(none, high), 'adopt', 'new install that has opened the game once');
  assert.equal(go(low, none), 'upload');
  assert.equal(go(high, low, low.hash), 'upload', 'only this device moved on');
  assert.equal(go(low, high, low.hash), 'adopt', 'only another device moved on');
  assert.equal(go(high, low, high.hash), 'adopt', 'the other device chose the lesser save on purpose');
  assert.equal(go(high, low, fork.hash), 'upload', 'both moved on, this one holds everything');
  assert.equal(go(low, high, fork.hash), 'adopt', 'both moved on, the other holds everything');
  assert.equal(go(low, fork, high.hash), 'ask', 'both moved on, each has something the other lacks');
  assert.equal(go(lowMuted, low, high.hash), 'upload', 'same progress, different settings: this device\'s settings');
  assert.equal(go(low, high, low.hash, false), 'ask', 'synced as another player: unrelated saves');
  assert.equal(go(low, high, '', true), 'ask', 'never synced');
  assert.equal(go(lowMuted, low, '', false), 'upload', 'never synced but the same progress: nothing to ask');
});

test('describe ignores key order and rejects what is not a save', () => {
  const { Cloud } = page();
  const a = Cloud.describe(saveText({ level: 3, totalXP: 900, wins: 2, matchesPlayed: 6 }));
  const b = Cloud.describe(saveText({ wins: 2, matchesPlayed: 6, totalXP: 900, level: 3 }));
  assert.equal(a.hash, b.hash);
  assert.notEqual(a.hash, Cloud.describe(saveText(HIGH)).hash);
  assert.equal(Cloud.describe('not json'), null);
  assert.equal(Cloud.describe(''), null);
  assert.equal(Cloud.describe(null), null);
});

test('without the plugin, or with saves off or nobody signed in, nothing is touched', async () => {
  const bare = page({ local: saveText(LOW) });
  assert.equal((await bare.start()).phase, 'off');

  // Signed in, so the leaderboards work, but the save switch is off.
  const off = { player: { saves: false, signedIn: true, playerId: 'G:1', name: 'Tester' }, text: saveText(HIGH) };
  const p = page({ local: saveText(LOW), gc: off });
  assert.equal((await p.start()).phase, 'off');
  assert.equal(off.loads + off.stores, 0);
  assert.equal(p.level(), 3);

  const out = { player: { saves: true, signedIn: false, playerId: '', name: '' }, text: saveText(HIGH) };
  const q = page({ local: saveText(LOW), gc: out });
  assert.equal((await q.start()).phase, 'signed-out');
  assert.equal(out.loads + out.stores, 0);
});

test('first backup, then nothing more until the save changes', async () => {
  const gc = { player: SIGNED_IN, text: null };
  const p = page({ local: saveText(LOW), gc });
  const st = await p.start();
  assert.equal(st.phase, 'synced');
  assert.equal(st.player, 'Tester');
  assert.equal(gc.name, 'glitch-pong-progress');
  assert.equal(gc.stores, 1);
  assert.equal(gc.text, saveText(LOW));

  await p.Cloud.sync();
  assert.equal(gc.stores, 1, 'unchanged save is not uploaded again');

  p.store.save = saveText(HIGH);
  p.heard['glitchcade:wallet'][0]();
  const timer = p.timers[p.timers.length - 1];
  assert.ok(timer.ms >= 1000, 'waits for the payout to settle');
  timer.fn(); await p.settle();
  assert.equal(gc.stores, 2);
  assert.equal(gc.text, saveText(HIGH));
});

test('a new install takes the save from Game Center and restarts once', async () => {
  const gc = { player: SIGNED_IN, text: saveText(HIGH) };
  const p = page({ gc });
  assert.equal((await p.start()).phase, 'restoring');
  assert.equal(p.level(), 9);
  assert.equal(gc.stores, 0);
  p.timers.filter((t) => t.ms < 2000).forEach((t) => t.fn());
  assert.equal(p.window.reloads, 1);
  assert.equal(p.session.glitchPong_cloudRestored, '1', 'the next page knows it was just restored');
});

test('a save from another device waits for the main menu', async () => {
  const gc = { player: SIGNED_IN, text: saveText(LOW) };
  const p = page({ local: saveText(LOW), gc });
  assert.equal((await p.start()).phase, 'synced');

  p.state.idle = false;                      // mid-match
  gc.text = saveText(HIGH);
  gc.listeners.saveChanged(); await p.settle();
  assert.equal(p.Cloud.status().phase, 'waiting');
  assert.equal(p.level(), 3);
  assert.equal(p.window.reloads, 0);

  p.state.idle = true;                       // back on the main menu
  p.Cloud.nudge(); await p.settle();
  assert.equal(p.Cloud.status().phase, 'restoring');
  assert.equal(p.level(), 9);
});

test('two unrelated saves: the player picks, and either answer sticks', async () => {
  const gc = { player: SIGNED_IN, text: saveText(HIGH) };
  const p = page({ local: saveText(LOW), gc });
  const st = await p.start();
  assert.equal(st.phase, 'conflict');
  assert.equal(st.device.level, 3);
  assert.equal(st.cloud.level, 9);
  assert.equal(gc.stores, 0);
  assert.equal(p.level(), 3);

  await p.Cloud.keepDevice();
  assert.equal(p.Cloud.status().phase, 'synced');
  assert.equal(gc.text, saveText(LOW));

  const gc2 = { player: SIGNED_IN, text: saveText(HIGH) };
  const q = page({ local: saveText(LOW), gc: gc2 });
  await q.start();
  await q.Cloud.useCloud();
  assert.equal(q.Cloud.status().phase, 'restoring');
  assert.equal(q.level(), 9);
  assert.equal(gc2.stores, 0);
});

test('offline, or a save from a newer game, changes nothing', async () => {
  const gc = { player: SIGNED_IN, text: saveText(HIGH), offline: true };
  const p = page({ local: saveText(LOW), gc });
  assert.equal((await p.start()).phase, 'error');
  assert.equal(gc.stores, 0);
  assert.equal(p.level(), 3);
  gc.offline = false; gc.text = saveText(LOW);
  await p.Cloud.sync();
  assert.equal(p.Cloud.status().phase, 'synced');

  const newer = { player: SIGNED_IN, text: JSON.stringify({ game: 'glitch-pong', type: 'save', version: 2, data: {} }) };
  const q = page({ local: saveText(LOW), gc: newer });
  const st = await q.start();
  assert.equal(st.phase, 'error');
  assert.equal(st.newer, true);
  assert.equal(newer.stores, 0, 'never overwrites a save it cannot read');
});

test('signing in later starts the backup; a second player is never mixed in silently', async () => {
  const gc = { player: { saves: true, signedIn: false, playerId: '', name: '' }, text: null };
  const p = page({ local: saveText(LOW), gc });
  await p.start();
  gc.listeners.change(SIGNED_IN); await p.settle();
  assert.equal(p.Cloud.status().phase, 'synced');
  assert.equal(gc.stores, 1);

  // Someone else signs in on the same iPhone, with their own save.
  gc.text = saveText(HIGH);
  gc.listeners.change({ saves: true, signedIn: true, playerId: 'G:2', name: 'Other' }); await p.settle();
  assert.equal(p.Cloud.status().phase, 'conflict');
  assert.equal(gc.text, saveText(HIGH));
  assert.equal(p.level(), 3);
});

test('the app loads the script, ships it, and keeps the save off until it is set up', () => {
  const html = read('ios-app/src/index.html');
  assert.ok(html.indexOf('glitchpong-cloud.js') > 0 && html.indexOf('glitchpong-cloud.js') < html.indexOf('glitchpong-site.js"'),
    'loaded before the game, which attaches to it as it starts');
  assert.match(read('ios-app/build-www.mjs'), /"glitchpong-cloud\.js"/);
  assert.doesNotMatch(read('index.html'), /glitchpong-cloud\.js/, 'the website has no Game Center');
  const config = JSON.parse(read('ios-app/capacitor.config.json'));
  assert.equal(config.plugins.GlitchGameCenter.saves, false);
  assert.equal(config.plugins.GameCenter, undefined, 'one switch, under the plugin\'s own name');
});

test('the game shows the Game Center state and only restores on the main menu', () => {
  const src = read('glitchpong-site.js');
  assert.match(src, /function snapshot\(\) \{ return JSON\.stringify\(collect\(true\)\); \}/);
  assert.match(src, /if \(!quiet\) GlitchAchievements\.check\(\)/, 'a background snapshot unlocks nothing mid-match');
  assert.match(src, /const cloud = GLITCH_STANDALONE && window\.GlitchCloud \? window\.GlitchCloud : null;/);
  assert.match(src, /cloud\.attach\(\{ isIdle: \(\) => currentScreen === "main" \}\)/);
  assert.match(src, /pongAudio\.startMenuMusic\(\);\s+if \(cloud\) cloud\.nudge\(\);/);
  // The player's Game Center name goes in as text, not markup.
  const box = src.slice(src.indexOf('function renderCloudBox()'), src.indexOf('function reviewImport('));
  assert.match(box, /row\.textContent = line/);
  assert.doesNotMatch(box, /innerHTML[^;]*st\.player/);
});

test('one native plugin carries the save, the leaderboards and the achievements', () => {
  const swift = read('ios-app/ios/App/App/GlitchGameCenterPlugin.swift');
  const cloud = read('glitchpong-cloud.js');
  const native = read('glitchpong-native.js');
  assert.match(swift, /public let jsName = "GlitchGameCenter"/);
  assert.match(cloud, /window\.Capacitor\.Plugins\.GlitchGameCenter\)/);
  for (const method of ['signIn', 'loadSave', 'storeSave']) {
    assert.match(swift, new RegExp(`CAPPluginMethod\\(name: "${method}"`));
    assert.match(swift, new RegExp(`@objc func ${method}\\(_ call: CAPPluginCall\\)`));
    assert.match(cloud, new RegExp(`plugin\\.${method}\\(`));
  }
  for (const event of ['change', 'saveChanged']) {
    assert.match(swift, new RegExp(`notifyListeners\\("${event}"`));
    assert.match(cloud, new RegExp(`addListener\\("${event}"`));
  }
  // The leaderboards' half listens to the same sign-in news.
  assert.match(native, /p\.addListener\("change", setAuth\)/);
  // What signIn() answers, and what each half reads from it.
  const state = swift.slice(swift.indexOf('private func playerState()'), swift.indexOf('// MARK: Leaderboards'));
  for (const key of ['signedIn', 'name', 'playerId', 'saves']) assert.match(state, new RegExp(`"${key}":`));
  for (const key of ['saves', 'signedIn', 'playerId', 'name']) assert.match(cloud, new RegExp(`answer\\.${key}\\b`));
  assert.match(swift, /getConfig\(\)\.getBoolean\("saves", false\)/, 'the save is off unless the config turns it on');
  assert.match(swift, /guard savesOn else \{\s+call\.reject\(/, 'and with it off the plugin refuses to read or write one');

  // Game Center keeps one sign-in handler. A second plugin setting its own would
  // silence the first, so there is one plugin and it is registered once.
  const app = 'ios-app/ios/App/App/';
  const sources = ['App.swift', 'AppDelegate.swift', 'SceneDelegate.swift', 'CapacitorView.swift',
    'GlitchBridgeViewController.swift', 'GlitchGameCenterPlugin.swift', 'GlitchHapticsPlugin.swift'].map((f) => read(app + f)).join('\n');
  assert.equal(sources.match(/authenticateHandler\s*=/g).length, 1);
  assert.equal(sources.match(/class GlitchGameCenterPlugin\b/g).length, 1);
  assert.equal(sources.match(/class GlitchBridgeViewController\b/g).length, 1);
  assert.equal(sources.match(/registerPluginInstance\(GlitchGameCenterPlugin\(\)\)/g).length, 1);
  assert.ok(!existsSync(new URL('../ios-app/ios/App/App/GameCenterPlugin.swift', import.meta.url)), 'the save-only plugin was folded in');
  const project = read('ios-app/ios/App/App.xcodeproj/project.pbxproj');
  assert.equal(project.match(/GlitchGameCenterPlugin\.swift/g).length, 6, 'file reference, build file, group and build phase');
  assert.doesNotMatch(project, /[^h]GameCenterPlugin\.swift/, 'and nothing still names the old file');
});
