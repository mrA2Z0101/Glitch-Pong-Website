import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
import { contentsJson, encodePng, setName } from '../scripts/make-app-icons.mjs';

// The iPhone app's Home Screen icons: the Store's APP ICONS tab (docs/app-icons.md).
// These cover the list of icons, their picture files, and what the game asks of the
// phone. They do not run any Swift: whether the icon really changes can only be seen
// in the iOS simulator or on an iPhone.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const site = read('glitchpong-site.js');
const swift = read('ios-app/ios/App/App/GlitchAppIconPlugin.swift');
const catalogDir = new URL('../ios-app/ios/App/App/Assets.xcassets/', import.meta.url);

function loadCosmetics({ standalone = false, stored = {} } = {}) {
  const store = Object.assign({}, stored);
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const sandbox = { localStorage, window: standalone ? { GLITCH_PONG_STANDALONE: true } : {}, Math, JSON, Object, Array, Number, String, Map, Set, Date };
  vm.createContext(sandbox);
  vm.runInContext(`${read('glitchpong-cosmetics.js')}\nthis.G = GlitchCosmetics;`, sandbox);
  return sandbox.G;
}

// The bridge with stand-in plugins. `icon` is the stand-in for GlitchAppIconPlugin.swift.
function loadNative(icon) {
  const calls = [];
  const Plugins = {};
  if (icon) {
    Plugins.GlitchAppIcon = {};
    for (const [method, answer] of Object.entries(icon)) {
      Plugins.GlitchAppIcon[method] = (options) => { calls.push({ method, options }); return answer(options); };
    }
  }
  const sandbox = { Capacitor: { Plugins }, Math, JSON, Object, Array, Number, String, Promise, Date, Error, RegExp };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('glitchpong-native.js'), sandbox);
  return { appIcon: sandbox.GlitchNative.appIcon, calls };
}

// A 2D context that accepts every call, so the drawings can run without a browser.
function fakeCtx() {
  const gradient = { addColorStop() {} };
  return new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      return () => {};
    },
    set(target, prop, value) { target[prop] = value; return true; }
  });
}

// Width, height, bit depth and colour type of a PNG, from its first chunk.
function pngHeader(bytes) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'a PNG file');
  assert.equal(bytes.subarray(12, 16).toString('latin1'), 'IHDR');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), depth: bytes[24], colour: bytes[25] };
}

const web = loadCosmetics();
const app = loadCosmetics({ standalone: true });
const icons = Array.from(web.APP_ICONS);
const extra = icons.filter((it) => it.id !== 'default');

test('the APP ICONS tab is in the iPhone app only', () => {
  assert.ok(!Array.from(web.SLOTS).includes('icon'), 'the website has no icon tab');
  assert.equal(Array.from(app.SLOTS).at(-1), 'icon', 'the app has it, after every other tab');
  assert.deepEqual(Array.from(web.APP_SLOTS), ['icon']);
  const info = app.SLOT_INFO.icon;
  assert.equal(info.label, 'APP ICONS');
  assert.equal(info.shared, true, 'one icon for the whole phone');
  assert.equal(info.mastery, false);
  assert.equal(info.shuffle, false);
  for (const set of app.SETS) assert.ok(!('icon' in set.pieces), `${set.id} has no icon piece`);
  // Shuffle Loadout never picks an icon: iOS would show its notice before every match.
  app.setShuffle('blue', true);
  const rolled = app.rollShuffle({ level: 50 }, () => 0.99);
  assert.ok(rolled.blue && !('icon' in rolled.blue));
});

test('there are 15 icons: a free standard one, two secrets, and ids the phone accepts', () => {
  assert.equal(icons.length, 15);
  assert.equal(icons[0].id, 'default');
  assert.equal(icons[0].unlock.type, 'free');
  assert.equal(new Set(icons.map((it) => it.id)).size, icons.length, 'ids are unique');
  assert.equal(new Set(icons.map((it) => it.name)).size, icons.length, 'names are unique');
  assert.deepEqual(icons.filter((it) => it.secret).map((it) => it.id).sort(), ['missingtexture', 'stealth']);
  for (const it of icons) {
    // glitchpong-native.js refuses any other id, and it becomes part of a file name.
    assert.match(it.id, /^[a-z0-9]{1,40}$/, `${it.id} is lower-case letters and digits`);
    assert.equal(it.slot, 'icon');
    assert.ok(it.desc.length > 10 && web.RARITY[it.rarity], `${it.id} has a description and a rarity`);
  }
});

test('every unlock rule counts something the game really counts', () => {
  const data = { level: 1, arenaStats: {}, bossSurvivals: 0 };
  let stats = {}, achievements = {};
  app.setContext(() => ({ stats, achievements, coins: 0 }));
  const open = () => { app.refreshContext(); return icons.filter((it) => app.progressFor(it, data).unlocked).map((it) => it.id); };
  assert.deepEqual(open(), ['default'], 'a new player has the standard icon only');

  for (const it of extra) {
    const u = it.unlock;
    if (u.type === 'level') assert.ok(u.level <= 50, `${it.id}: level ${u.level} can be reached`);
    if (u.type === 'arenaWins') assert.ok(web.ARENA_NAMES[u.arena], `${it.id}: ${u.arena} is an arena`);
    if (u.type === 'achievement') assert.match(site, new RegExp(`\\{ id: "${u.id}",`), `${it.id}: ${u.id} is an achievement`);
    if (u.type === 'stat' && u.stat !== 'dailyBestStreak') {
      assert.ok(site.includes(`GlitchAchievements.count("${u.stat}")`), `${it.id}: the game counts ${u.stat}`);
    }
  }
  // The streak comes from the Daily Glitch save, through the Store's context.
  assert.match(site, /dailyBestStreak: glitchDailyBestStreak\(\)/);
  assert.match(site, /if \(playerWon && matchHitCritical\) GlitchAchievements\.count\("criticalWins"\)/);
  assert.equal(site.match(/^ +matchHitCritical = false;$/gm).length, 2, 'the Critical Heat flag is cleared at both places a match starts');

  data.level = 5;
  assert.deepEqual(open(), ['default', 'deadchannel']);
  stats = { dailyBestStreak: 7, criticalWins: 2, shutoutWins: 3 };
  assert.deepEqual(open(), ['default', 'deadchannel', 'streak', 'stealth']);
  stats = { dailyBestStreak: 30, criticalWins: 3, shutoutWins: 3 };
  achievements = { world_tour: 1 };
  data.level = 50;
  data.bossSurvivals = 5;
  data.arenaStats = { classic: { wins: 5 }, matrix: { wins: 3 }, construct: { wins: 3 }, blackhole: { wins: 8 } };
  const left = icons.map((it) => it.id).filter((id) => !open().includes(id));
  assert.deepEqual(left.sort(), ['highscore', 'mixtape'], 'everything but the two that cost coins');
  const wallet = { coins: 120, spend(n) { if (this.coins < n) return false; this.coins -= n; return true; } };
  assert.equal(app.buy('icon', 'highscore', wallet, data), 'ok');
  assert.equal(app.buy('icon', 'mixtape', wallet, data), 'ok');
  assert.equal(wallet.coins, 0, '50 + 70 coins');
  assert.equal(open().length, 15);
});

test('unlocks are announced in the app and not on the website', () => {
  const data = { level: 5, arenaStats: {}, bossSurvivals: 0 };
  assert.ok(app.syncUnlocks(data).some((c) => c.slot === 'icon' && c.item.id === 'deadchannel'));
  assert.ok(data.cosmeticsUnlocked.includes('icon-deadchannel'));
  assert.ok(app.isNew('icon', 'deadchannel', data), 'it gets a NEW badge');
  const there = { level: 5, arenaStats: {}, bossSurvivals: 0 };
  assert.ok(web.syncUnlocks(there).every((c) => c.slot !== 'icon'));
  assert.equal(web.coinItems().filter((c) => c.slot === 'icon').length, 0, 'PRIZETRON does not sell them');
  assert.equal(app.coinItems().filter((c) => c.slot === 'icon').length, 2);
});

test('a save keeps its bought icons on a trip to the website and back', () => {
  const save = { equipped: { blue: { icon: 'mixtape', paddle: 'scanline' }, red: {} }, owned: ['icon-mixtape', 'icon-nosuchicon'], seen: ['icon-mixtape'] };
  const onWeb = web.sanitize(save);
  assert.deepEqual(Array.from(onWeb.owned), ['icon-mixtape'], 'the website knows the icon and keeps it');
  assert.ok(!('icon' in onWeb.equipped.blue), 'it has nothing to put the icon on');
  const back = app.sanitize(JSON.parse(JSON.stringify(onWeb)));
  assert.deepEqual(Array.from(back.owned), ['icon-mixtape']);
  assert.equal(back.equipped.blue.icon, 'default', 'which icon is on is the phone\'s to say');
  assert.equal(app.sanitize(save).equipped.red.icon, 'mixtape', 'shared: both sides hold the same icon');
});

test('every icon draws, and an id that is not an icon draws nothing', () => {
  assert.equal(web.APP_ICON_SIZE, 1024);
  const ctx = fakeCtx();
  for (const it of icons) {
    assert.equal(web.drawAppIcon(ctx, it.id), true, `${it.id} has a drawing`);
    assert.equal(web.drawAppIconTile(ctx, it.id, 10, 10, 92, { dpr: 2 }), true);
  }
  assert.equal(web.drawAppIcon(ctx, 'default', { img: {} }), true, 'the standard icon can be its picture');
  assert.equal(web.drawAppIcon(ctx, 'nosuchicon'), false);
  assert.equal(web.drawAppIconTile(ctx, 'nosuchicon', 0, 0, 92), false);
  assert.equal(web.appIconCanvas('mixtape', 184), null, 'no page here to make a canvas on');
});

test('every icon in the Store has a 1024 × 1024 picture with no transparency in the Xcode catalog', () => {
  for (const it of extra) {
    const dir = new URL(`${setName(it.id)}.appiconset/`, catalogDir);
    assert.ok(existsSync(dir), `${setName(it.id)}.appiconset is there (run scripts/make-app-icons.mjs)`);
    const contents = JSON.parse(readFileSync(new URL('Contents.json', dir), 'utf8'));
    assert.equal(contents.images.length, 1);
    assert.deepEqual(contents.images[0], { filename: `${setName(it.id)}.png`, idiom: 'universal', platform: 'ios', size: '1024x1024' });
    assert.equal(readFileSync(new URL('Contents.json', dir), 'utf8'), contentsJson(`${setName(it.id)}.png`));
    const header = pngHeader(readFileSync(new URL(contents.images[0].filename, dir)));
    assert.deepEqual(header, { width: 1024, height: 1024, depth: 8, colour: 2 }, `${it.id}: 1024 square, RGB, no alpha`);
  }
  const sets = readdirSync(catalogDir).filter((d) => /^AppIcon-.*\.appiconset$/.test(d)).sort();
  assert.deepEqual(sets, extra.map((it) => `${setName(it.id)}.appiconset`).sort(), 'and no picture is left over from an icon that is gone');
  assert.ok(existsSync(new URL('AppIcon.appiconset/AppIcon-512@2x.png', catalogDir)), 'the standard icon is untouched');
});

test('the picture writer makes a PNG that reads back as the same pixels', () => {
  const w = 7, h = 5;
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 73 + (i >> 3) * 31) & 0xff;
  const png = encodePng(rgba, w, h);
  assert.deepEqual(pngHeader(png), { width: w, height: h, depth: 8, colour: 2 });
  // Walk the chunks, unpack the picture data and undo each row's filter.
  let at = 8, packed = Buffer.alloc(0);
  const seen = [];
  while (at < png.length) {
    const len = png.readUInt32BE(at), type = png.subarray(at + 4, at + 8).toString('latin1');
    seen.push(type);
    if (type === 'IDAT') packed = Buffer.concat([packed, png.subarray(at + 8, at + 8 + len)]);
    at += 12 + len;
  }
  assert.deepEqual(seen, ['IHDR', 'sRGB', 'IDAT', 'IEND']);
  const raw = inflateSync(packed);
  const row = w * 3;
  assert.equal(raw.length, (row + 1) * h);
  const out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const a = i >= 3 ? out[y * row + i - 3] : 0, b = y ? out[(y - 1) * row + i] : 0, c = y && i >= 3 ? out[(y - 1) * row + i - 3] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const guess = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[y * row + i] = (raw[y * (row + 1) + 1 + i] + guess) & 0xff;
    }
  }
  for (let px = 0; px < w * h; px++) {
    for (let ch = 0; ch < 3; ch++) assert.equal(out[px * 3 + ch], rgba[px * 4 + ch], `pixel ${px} channel ${ch}`);
  }
});

test('Xcode builds every icon set into the app, and Swift builds the same names', () => {
  const project = read('ios-app/ios/App/App.xcodeproj/project.pbxproj');
  assert.equal(project.match(/ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;/g).length, 2, 'the standard icon, in Debug and Release');
  assert.equal(project.match(/ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = YES;/g).length, 2, 'and all the others, in both');
  assert.equal(setName('mixtape'), 'AppIcon-mixtape');
  assert.match(swift, /private static let prefix = "AppIcon-"/);
  assert.match(swift, /private static let standard = "default"/);
  assert.match(swift, /let jsName = "GlitchAppIcon"/);
  assert.match(swift, /setAlternateIconName\(name\)/);
  assert.match(swift, /supportsAlternateIcons/);
  // The plugin looks the name up in the built app before it asks iOS. In the simulator,
  // one request for an icon the app doesn't have made iOS turn down every later change.
  assert.match(swift, /CFBundleAlternateIcons/);
  const lookup = swift.indexOf('Self.built().contains(Self.prefix + id)');
  assert.ok(lookup > 0 && lookup < swift.indexOf('setAlternateIconName(name)'), 'the name is looked up before iOS is asked');
});

test('with no icon plugin the bridge says the icon can\'t be changed', async () => {
  const { appIcon } = loadNative(null);
  assert.equal(appIcon.available, false);
  assert.deepEqual({ ...(await appIcon.get()) }, { supported: false, icon: 'default' });
  await assert.rejects(appIcon.set('mixtape'));
});

test('the bridge passes the phone\'s answer on and never trusts a strange one', async () => {
  let now = { supported: true, icon: 'default' };
  const { appIcon, calls } = loadNative({
    get: async () => now,
    set: async (o) => { now = { supported: true, icon: o.icon }; return now; }
  });
  assert.equal(appIcon.available, true);
  assert.deepEqual({ ...(await appIcon.get()) }, { supported: true, icon: 'default' });
  assert.deepEqual({ ...(await appIcon.set('mixtape')) }, { supported: true, icon: 'mixtape' });
  assert.equal(calls.at(-1).method, 'set');
  assert.deepEqual({ ...calls.at(-1).options }, { icon: 'mixtape' }, 'the phone is asked for that id and nothing else');
  assert.deepEqual({ ...(await appIcon.get()) }, { supported: true, icon: 'mixtape' });

  const before = calls.length;
  for (const bad of ['', 'Mix Tape', '../mixtape', 'AppIcon-mixtape', null, undefined, 7.5]) await assert.rejects(appIcon.set(bad), `${String(bad)} is refused`);
  assert.equal(calls.length, before, 'and the phone is never asked');

  for (const odd of [null, {}, { supported: 'yes', icon: 42 }, { supported: true, icon: '<b>' }, 'mixtape']) {
    now = odd;
    const got = await appIcon.get();
    assert.equal(got.icon, 'default', `${JSON.stringify(odd)} reads as the standard icon`);
    assert.equal(typeof got.supported, 'boolean');
  }
});

test('a phone that refuses, or a plugin that breaks, never reaches the game as a crash', async () => {
  const { appIcon } = loadNative({
    get: () => { throw new Error('broken'); },
    set: async () => { throw new Error('NOT_CHANGED'); }
  });
  assert.deepEqual({ ...(await appIcon.get()) }, { supported: false, icon: 'default' });
  await assert.rejects(appIcon.set('mixtape'), /NOT_CHANGED/);
});

test('the game changes the icon only through the bridge, and shows what the phone says', () => {
  assert.match(site, /const NativeAppIcon = typeof GlitchNative !== "undefined" \? GlitchNative\.appIcon : null;/);
  assert.equal(site.match(/NativeAppIcon\.set\(/g).length, 1, 'one place changes the icon');
  // That place checks the icon is unlocked first, and is only reached from the tab's button.
  const use = /function useAppIcon\(id\) \{[\s\S]*?\n {4}\}/.exec(site)[0];
  assert.match(use, /!GlitchCosmetics\.isUnlocked\("icon", id, GlitchProgression\.data\)\) return;/);
  assert.ok(use.indexOf('isUnlocked') < use.indexOf('NativeAppIcon.set('), 'locked icons are refused before the phone is asked');
  assert.equal(site.match(/useAppIcon\(/g).length, 2, 'the function and its one caller');
  // The card that is marked as in use is the phone's icon, not the save's.
  assert.match(site, /const equipped = iconTab \? appIcon\.icon : GlitchCosmetics\.getSaved\(storeSide, storeSlot, data\);/);
  assert.match(site, /icon: "The Glitch Pong icon on your Home Screen\./);
  // The standard icon's card uses a small copy of the real picture.
  assert.match(site, /appIconImage\.src = "assets\/app_icon\.png"/);
  assert.deepEqual(pngHeader(readFileSync(new URL('../assets/app_icon.png', import.meta.url))), { width: 256, height: 256, depth: 8, colour: 2 });
});

test('the icons page lists every icon by name, with the rule that unlocks it', () => {
  const doc = read('docs/app-icons.md');
  const rows = [...doc.matchAll(/^\| ([A-Z][A-Z -]+) \| (Common|Rare|Epic|Legendary)(, secret)? \| (.+) \|$/gm)];
  assert.deepEqual(rows.map((m) => m[1]), icons.map((it) => it.name), 'the same icons in the same order');
  rows.forEach((m, i) => {
    const it = icons[i];
    assert.equal(m[2].toLowerCase(), it.rarity, `${it.name} rarity`);
    assert.equal(!!m[3], !!it.secret, `${it.name} secret`);
    const u = it.unlock;
    const want = u.type === 'level' ? `level ${u.level}`
      : u.type === 'arenaWins' ? `Win ${u.count} matches in`
      : u.type === 'boss' ? `Survive the Eye ${u.count} times`
      : u.type === 'coins' ? `${u.cost} coins`
      : u.type === 'stat' ? String(u.count)
      : u.type === 'achievement' ? 'achievement' : 'start with it';
    assert.ok(m[4].includes(want), `${it.name}: the page says "${m[4]}", the Store's rule needs "${want}"`);
  });
});
