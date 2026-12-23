import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// The iPhone app (ios-app/) ships Glitch Pong on its own. Its page sets
// window.GLITCH_PONG_STANDALONE, and the game then drops whatever needs the arcade
// floor, the prize counter or another cabinet.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

function loadCosmetics(standalone) {
  const store = {};
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const sandbox = { localStorage, window: standalone ? { GLITCH_PONG_STANDALONE: true } : {}, Math, JSON, Object, Array, Number, String };
  vm.createContext(sandbox);
  vm.runInContext(`${read('glitchpong-cosmetics.js')}\nthis.G = GlitchCosmetics;`, sandbox);
  return sandbox.G;
}

// Array.from: the lists come from the sandbox, whose arrays aren't this realm's.
const ids = (G) => Array.from(G.SLOTS).flatMap((slot) => Array.from(G.CATALOG[slot], (it) => `${slot}-${it.id}`));

test('the app leaves out exactly the cosmetics that need the arcade', () => {
  const web = loadCosmetics(false);
  const app = loadCosmetics(true);
  const dropped = ids(web).filter((id) => !ids(app).includes(id));
  assert.deepEqual(dropped.sort(), ['paddle-brickwork', 'paddle-shopkeeper', 'title-brickbreaker']);
  // The one thing the app adds is its Home Screen icons (tests/app-icons.test.mjs).
  const added = ids(app).filter((id) => !ids(web).includes(id));
  assert.ok(added.length > 0 && added.every((id) => id.startsWith('icon-')), 'only app icons were added');
  assert.equal(ids(app).length, ids(web).length - dropped.length + added.length);
});

test('nothing left in the app unlocks from Breakpoint or the prize counter', () => {
  const app = loadCosmetics(true);
  for (const slot of app.SLOTS) {
    for (const it of app.CATALOG[slot]) {
      const u = it.unlock;
      assert.ok(!(u.type === 'stat' && u.stat === 'breakpointSectors'), `${slot}-${it.id} needs Breakpoint`);
      assert.ok(!(u.type === 'achievement' && /^prizes_/.test(u.id)), `${slot}-${it.id} needs the prize counter`);
      assert.equal(it.slot, slot);
    }
  }
});

test('every set can still be completed in the app', () => {
  const app = loadCosmetics(true);
  for (const set of app.SETS) {
    for (const [slot, id] of Object.entries(set.pieces)) {
      assert.ok(app.CATALOG[slot].some((it) => it.id === id), `${set.id} still has its ${slot} piece`);
    }
  }
});

test('achievements that need the prize counter are marked for the app to drop', () => {
  const site = read('glitchpong-site.js');
  const list = site.slice(site.indexOf('const ACHIEVEMENTS = ['), site.indexOf('].filter((a) => !(GLITCH_STANDALONE && a.arcade));'));
  assert.ok(list.length > 0, 'found the achievements list and its standalone filter');
  const entries = list.split('\n').filter((line) => /^\s*\{ id: "/.test(line));
  assert.ok(entries.length >= 20);
  for (const line of entries) {
    const needsArcade = /stat: "prizes"|prize counter/.test(line);
    assert.equal(/arcade: true/.test(line), needsArcade, line.trim());
  }
});

test('the app page loads only scripts that the build copies', () => {
  const page = read('ios-app/src/index.html');
  const build = read('ios-app/build-www.mjs');
  const scripts = [...page.matchAll(/<script src="([^"?]+)/g)].map((m) => m[1]);
  assert.ok(scripts.includes('glitchpong-site.js'));
  assert.match(page, /GLITCH_PONG_STANDALONE = true/);
  for (const src of scripts) {
    assert.ok(existsSync(new URL(`../${src}`, import.meta.url)), `${src} exists`);
    assert.ok(build.includes(`"${src}"`), `build-www.mjs copies ${src}`);
  }
  // Left out on purpose: the arcade, the admin panel and the socket.io server script.
  assert.ok(!/glitchcade\.js|glitchpong-admin|socket\.io/.test(scripts.join(' ')));
});

test('the app page repairs the status-0 answers its web view gives for sound files', () => {
  // Capacitor on iOS serves local mp3 files with no HTTP status. Without this the game's
  // response.ok check fails and every sound effect is silent on a real iPhone, which no
  // browser run of the page would show.
  const page = read('ios-app/src/index.html');
  assert.match(page, /window\.fetch = function/);
  assert.match(page, /response\.status !== 0/);
  assert.ok(page.indexOf('window.fetch = function') < page.indexOf('<script src="glitchpong-site.js"'), 'installed before the game loads');
});

test('the menu theme is the song the game plays on its menus, and the file is there', () => {
  const src = read('glitchpong-site.js');
  const file = src.match(/menuMusic: "([^"]+)"/)[1];
  assert.equal(file, 'sounds/music/menu_theme.mp3');
  assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${file} exists`);
  assert.ok(!existsSync(new URL('../sounds/music/Menu Music.mp3', import.meta.url)), 'the old menu track is gone');
  // Every start of the menu music uses the one volume set for this track.
  assert.equal(src.match(/playMusicSource\(SOUND_FILES\.menuMusic, "menu", MENU_MUSIC_VOLUME,/g).length, 4);
  assert.doesNotMatch(src, /playMusicSource\(SOUND_FILES\.menuMusic, "menu", 0\./);
});
