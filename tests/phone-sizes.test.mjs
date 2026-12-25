import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';

// The iPhone app at every iPhone screen size (docs/phone-sizes.md).
// The app is sideways only, and its page runs to the very edges of the glass
// (viewport-fit=cover), so on a phone with a notch or a Dynamic Island the game
// itself has to keep clear of them and of the home bar. These tests hold the
// parts of the layout that were found wrong on one size or another.
const require = createRequire(import.meta.url);
const E = require('../glitchpong-eye.js');
const site = readFileSync(new URL('../glitchpong-site.js', import.meta.url), 'utf8');

// Every screen an iPhone on iOS 16 or later can have, held sideways, in points:
// width, height, the strip iOS keeps clear at each side (it reports the notch's
// side on both), and the strip the home bar owns along the bottom.
const PHONES = [
  { name: 'SE, Display Zoom',        w: 568, h: 320, side: 0,  bottom: 0 },
  { name: 'SE / 8',                  w: 667, h: 375, side: 0,  bottom: 0 },
  { name: 'notch, Display Zoom',     w: 693, h: 320, side: 39, bottom: 17 },
  { name: '8 Plus',                  w: 736, h: 414, side: 0,  bottom: 0 },
  { name: '12 / 13 mini, X, 11 Pro', w: 812, h: 375, side: 50, bottom: 21 },
  { name: '12-14, 16e',              w: 844, h: 390, side: 47, bottom: 21 },
  { name: '14 Pro-16',               w: 852, h: 393, side: 59, bottom: 21 },
  { name: '16 Pro, 17',              w: 874, h: 402, side: 62, bottom: 20 },
  { name: 'XR, 11, Pro Max',         w: 896, h: 414, side: 48, bottom: 21 },
  { name: 'Air',                     w: 912, h: 420, side: 68, bottom: 20 },
  { name: '12-14 Pro Max, Plus',     w: 926, h: 428, side: 47, bottom: 21 },
  { name: '15-16 Plus',              w: 932, h: 430, side: 59, bottom: 21 },
  { name: '16-17 Pro Max',           w: 956, h: 440, side: 62, bottom: 20 }
];
const NOTCHED = PHONES.filter((p) => p.side > 0);
const DESKTOP = { name: 'a desktop window', w: 1440, h: 900, side: 0, bottom: 0, desktop: true };

// One function out of the game's big closure, by name.
function fn(name) {
  const one = site.match(new RegExp(`\\n    function ${name}\\([^)]*\\) \\{ [^\\n]* \\}\\n`));
  if (one) return one[0];
  const m = site.match(new RegExp(`\\n    function ${name}\\([^)]*\\) \\{\\n[\\s\\S]*?\\n    \\}\\n`));
  assert.ok(m, `${name} is in glitchpong-site.js`);
  return m[0];
}

// The game's layout helpers, on one phone.
function game(phone, over = {}) {
  const box = Object.assign({
    Math, Object, String, Date,
    canvas: { width: phone.w, height: phone.h },
    safeInsetLeft: phone.side, safeInsetRight: phone.side, safeInsetBottom: phone.bottom,
    isMobileDevice: !phone.desktop,
    progScreen: 'matchSummary', progSummaryData: {}, progSummaryTimer: 0, matchWinner: 'left'
  }, over);
  vm.runInNewContext([
    fn('summaryIsCompact'), fn('summarySafeX'), fn('summaryNoticeColumn'), fn('perkCardLayout'), fn('hudBarFrame'),
    'this.api = { summaryIsCompact, summarySafeX, summaryNoticeColumn, perkCardLayout, hudBarFrame };'
  ].join('\n'), box);
  return box;
}

// ── menus ───────────────────────────────────────────────────────────────────
// Menu panels are DOM, so their rules are read rather than run.
const css = (selector) => {
  const at = site.indexOf(`\n        ${selector} {`);
  assert.ok(at > 0, `the phone rule for ${selector} exists`);
  return site.slice(at, site.indexOf('\n        }', at));
};

test('every menu panel stays between the notch and the far edge, and above the home bar', () => {
  const rule = css('.gp-mobile-ui .gp-mobile-panel');
  assert.match(rule, /width:calc\(100% - 2 \* max\(8px, env\(safe-area-inset-left, 0px\), env\(safe-area-inset-right, 0px\)\)\) !important;/);
  assert.match(rule, /max-height:calc\(100% - 12px - env\(safe-area-inset-bottom, 0px\)\) !important;/);
  // Lifted by half the strip, so the gap above and below the panel stays even.
  assert.match(rule, /top:calc\(50% - env\(safe-area-inset-bottom, 0px\) \/ 2\) !important;/);
});

test('with no notch and no home bar that rule is the one the game always had', () => {
  // max(8px, 0, 0) is 8px, twice is the old 16px; nothing is taken off the height or the middle.
  const rule = css('.gp-mobile-ui .gp-mobile-panel');
  assert.ok(!/safe-area-inset-top/.test(rule), 'sideways, nothing is at the top');
  assert.match(rule, /max-width:760px/);
});

test('the Custom Match button on the mode screen sits above the home bar', () => {
  assert.match(css('.gp-mobile-ui #gp-custom-action'), /bottom:max\(2\.2%, calc\(env\(safe-area-inset-bottom, 0px\) - 4px\)\) !important;/);
});

test('Custom Match options are full-size touch targets', () => {
  // Their inline 34px used to beat the phone rule.
  assert.match(site, /\.gp-mobile-ui #gp-custom-panel \[data-custom-set\],\s*\.gp-mobile-ui #gp-custom-panel \[data-custom-opponent\] \{ min-height:44px !important; \}/);
});

test('on the shortest screens the Daily Glitch chip keeps off the title', () => {
  assert.match(site, /@media \(max-height: 340px\) \{\s*\.gp-mobile-ui #gp-daily-action \{ left:0\.4% !important; padding:5px 7px !important; font-size:9px !important; \}\s*\}/);
});

test('a pinned Back row is solid, so the list never shows through it', () => {
  assert.match(css('.gp-mobile-ui .gp-mobile-sticky-actions'), /background:rgb\(5,9,18\)/);
});

// ── the perk cards ──────────────────────────────────────────────────────────
test('the three perk cards clear the notch on every iPhone', () => {
  for (const phone of PHONES) {
    const { compact, gap, cardW, cardH, startX, cardY } = game(phone).api.perkCardLayout();
    const right = startX + cardW * 3 + gap * 2;
    assert.equal(compact, true, phone.name);
    assert.ok(startX >= phone.side + 8, `${phone.name}: first card starts at ${startX}, the inset is ${phone.side}`);
    assert.ok(right <= phone.w - phone.side - 8, `${phone.name}: last card ends at ${right}`);
    assert.ok(Math.abs(startX + right - phone.w) < 0.001, `${phone.name}: the row is centred`);
    assert.ok(cardW >= 150, `${phone.name}: cards are ${cardW} wide, enough for their text`);
    // The prompt under the cards (16 below them, 11px type) is above the home bar.
    assert.ok(cardY + cardH + 20 <= phone.h - phone.bottom, `${phone.name}: the prompt ends at ${cardY + cardH + 20}`);
    assert.ok(cardH >= 118, phone.name);
  }
});

test('without a notch the cards are exactly where they always were', () => {
  for (const phone of PHONES.filter((p) => !p.side)) {
    const got = game(phone).api.perkCardLayout();
    const cardW = Math.min(260, (phone.w - 80) / 3);
    assert.equal(got.cardW, cardW, phone.name);
    assert.equal(got.gap, 8);
    assert.equal(got.cardY, 112);
    assert.equal(got.cardH, Math.max(118, Math.min(160, phone.h - 158)));
    assert.equal(got.startX, phone.w / 2 - (cardW * 3 + 16) / 2);
  }
  const wide = game(DESKTOP, { progScreen: 'perkSelect' }).api.perkCardLayout();
  assert.deepEqual([wide.compact, wide.gap, wide.cardW, wide.cardH, wide.cardY], [false, 18, 260, 180, 900 / 2 - 90 + 20]);
});

test('a tap is tested against the same cards that were drawn', () => {
  // Two copies of this sum once drifted apart; there is one now.
  assert.equal(site.split('perkCardLayout()').length - 1, 3, 'defined once, used by the drawing and by the touch test');
  assert.match(fn('drawPerkSelectScreen'), /const \{ compact, gap, cardW, cardH, startX, cardY \} = perkCardLayout\(\);/);
  // The touch test: the card under the finger's x, inside the cards' own top and bottom.
  assert.match(site, /if \(progScreen === "perkSelect"\) \{\n\s*const \{ gap, cardW, cardH, startX, cardY \} = perkCardLayout\(\);\n\s*if \(ty >= cardY && ty <= cardY \+ cardH\) \{/);
  assert.equal(site.split('(canvas.width - 80) / 3').length - 1, 0, 'no second copy of the old sum');
});

// ── the match summary ───────────────────────────────────────────────────────
test("the summary's margin clears the notch, and is unchanged where there is none", () => {
  for (const phone of PHONES) {
    const safeX = game(phone).api.summarySafeX();
    assert.ok(safeX >= phone.side + 8, `${phone.name}: margin ${safeX}, inset ${phone.side}`);
    if (!phone.side) assert.equal(safeX, Math.max(18, Math.min(42, phone.w * 0.045)), phone.name);
  }
  assert.equal(game(DESKTOP).api.summarySafeX(), 42);
});

// Everything drawMatchSummary writes, on one phone, once it has finished arriving.
function drawSummary(phone, data) {
  const texts = [], boxes = [];
  const ctx = new Proxy({ font: '' }, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'fillText') return (text, x, y) => texts.push({ text: String(text), x, y, px: parseFloat(String(target.font).replace(/^bold /, '')) });
      if (key === 'measureText') return (text) => ({ width: String(text).length * parseFloat(String(target.font).replace(/^bold /, '')) * 0.6 });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; }
  });
  const box = game(phone, {
    ctx, progSummaryData: data, progSummaryTimer: 400,
    roundRect: (c, x, y, w, h) => boxes.push({ x, y, w, h }),
    GlitchCosmetics: { SLOT_INFO: { trail: { noun: 'TRAIL' }, score: { noun: 'SCORE EFFECT' }, net: { noun: 'NET' } } },
    GlitchProgression: { getTitle: () => 'GHOST USER' }
  });
  vm.runInNewContext(`${fn('summaryIsCompact')}${fn('summarySafeX')}${fn('drawMatchSummary')}\ndrawMatchSummary();`, box);
  return { texts, boxes };
}
const ROWS = { paddleHit: 215, longRally: 75, scorePoint: 525, matchVictory: 250, nearMiss: 60, dashUse: 90, powerupPickup: 50, clutchPoint: 100, bossSurvival: 150, successfulJuke: 35, perfectRound: 300, noDamageBoss: 250 };
const FULL = {
  totalXP: 2100, breakdown: ROWS, levelBefore: 4, levelAfter: 5,
  newCosmetics: [{ item: { name: 'HEAT SIGNATURE' }, slot: 'trail' }, { item: { name: 'TICKER TAPE' }, slot: 'score' }, { item: { name: 'GOLDEN CORE' }, slot: 'net', mastered: true }],
  daily: { score: 1720, newBest: true, best: 1720, notes: ['STREAK 3 DAYS', '+15 DAILY COINS'] }
};

test('the fullest summary a match can give fits above the buttons on every iPhone', () => {
  for (const phone of PHONES) {
    const { texts, boxes } = drawSummary(phone, FULL);
    const buttons = boxes.filter((b) => b.h === 38);
    assert.equal(buttons.length, 2, `${phone.name}: MENU and LEVEL DETAILS`);
    const buttonTop = buttons[0].y;
    assert.ok(buttonTop + 38 <= phone.h - Math.max(0, phone.bottom - 5), `${phone.name}: the buttons end at ${buttonTop + 38}, above the home bar`);
    assert.ok(buttons[0].x >= phone.side + 8 && buttons[1].x + buttons[1].w <= phone.w - phone.side - 8, `${phone.name}: the buttons clear the notch`);
    for (const t of texts.filter((x) => x.text !== 'MENU' && x.text !== 'LEVEL DETAILS')) {
      assert.ok(t.y + t.px * 0.25 <= buttonTop, `${phone.name}: "${t.text}" at ${t.y} runs into the buttons at ${buttonTop}`);
    }
    // Rows keep a line each, never squeezed on top of one another.
    const rows = texts.filter((t) => /^\+\d+$/.test(t.text)).map((t) => t.y);
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i] - rows[i - 1] >= 13, `${phone.name}: rows ${rows[i] - rows[i - 1]} apart`);
    // Nothing earned is dropped: the rows shown still add up to the total.
    assert.equal(texts.filter((t) => /^\+\d+$/.test(t.text)).reduce((n, t) => n + Number(t.text), 0), 2100, phone.name);
    assert.ok(texts.some((t) => t.text === 'LEVEL 4  →  LEVEL 5'), `${phone.name}: the level line is shown`);
    assert.ok(texts.some((t) => t.text.startsWith('UNLOCKED: HEAT SIGNATURE TRAIL')), `${phone.name}: the unlocks are shown`);
    // The Daily Glitch card is in from the notch and clear of the table.
    const card = boxes.find((b) => b.h === 106);
    assert.ok(card && card.x >= phone.side + 8, `${phone.name}: the Daily card starts at ${card && card.x}`);
    assert.ok(card.x + card.w <= phone.w / 2 - Math.min(120, phone.w / 2 - card.x) - 13, `${phone.name}: the Daily card ends before the table`);
  }
});

test('a short summary is left alone: every row, in the order it was earned', () => {
  for (const phone of PHONES) {
    const { texts } = drawSummary(phone, { totalXP: 430, breakdown: { paddleHit: 105, scorePoint: 75, matchVictory: 250 }, levelBefore: 2, levelAfter: 2 });
    assert.deepEqual(texts.filter((t) => /^[A-Z ]+$/.test(t.text) && t.x < phone.w / 2 && t.text !== 'MENU').map((t) => t.text), ['PADDLE HIT', 'SCORE POINT', 'MATCH VICTORY'], phone.name);
  }
});

test('where rows are folded together, the biggest ones are the ones kept', () => {
  const { texts } = drawSummary(PHONES[0], FULL);
  const labels = texts.filter((t) => t.x < PHONES[0].w / 2 && /POINT|ROUND|MORE|VICTORY|BOSS/.test(t.text)).map((t) => t.text);
  assert.deepEqual(labels, ['SCORE POINT', '11 MORE']);
});

test('the desktop summary is not folded or moved', () => {
  const { texts, boxes } = drawSummary(DESKTOP, FULL);
  assert.equal(texts.filter((t) => /^\+\d+$/.test(t.text)).length, 12);
  assert.equal(boxes.length, 0, 'no touch buttons, no side card');
  assert.ok(texts.some((t) => t.text === 'PRESS  R  —  RETURN  TO  MENU'));
});

// ── the coin banner and the achievement pop-ups ─────────────────────────────
test('beside a phone summary there is a column for notices, clear of the table and the notch', () => {
  for (const phone of PHONES) {
    const api = game(phone).api;
    const col = api.summaryNoticeColumn();
    assert.ok(col, `${phone.name} has the column`);
    const left = phone.w - col.right - col.width;
    assert.ok(col.right >= phone.side + 8, `${phone.name}: ${col.right} in from the edge`);
    assert.ok(left >= phone.w / 2 + Math.min(120, phone.w / 2 - api.summarySafeX()) + 13, `${phone.name}: starts at ${left}, after the table`);
    assert.ok(col.width >= 110 && col.width <= 280, `${phone.name}: ${col.width} wide`);
    assert.ok(col.top >= Math.max(42, phone.h * 0.105) + 20, `${phone.name}: below the result line`);
  }
});

test('there is no such column off the summary, or in a tall window', () => {
  assert.equal(game(PHONES[5], { progScreen: null }).api.summaryNoticeColumn(), null);
  assert.equal(game(PHONES[5], { progScreen: 'perkSelect' }).api.summaryNoticeColumn(), null);
  assert.equal(game(PHONES[5], { progSummaryData: null }).api.summaryNoticeColumn(), null);
  assert.equal(game(DESKTOP).api.summaryNoticeColumn(), null);
});

// The two notices as the page holds them, and the game's code that places them.
function notices(phone, over) {
  const part = () => ({ style: {} });
  const coin = Object.assign(part(), { removed: false, remove() { this.removed = true; }, firstChild: part(), offsetTop: 0, offsetHeight: 62, getBoundingClientRect() { return { top: 64, bottom: 126, height: 62 }; } });
  const words = { children: [part(), part(), part()] };
  words.firstChild = words.children[0];
  const toast = { style: { opacity: '1' }, firstChild: part(), lastChild: words };
  const live = () => (coin.removed || !box.coinShown ? [] : [coin]);
  const box = game(phone, Object.assign({
    coinShown: true,
    achievementToast: toast,
    overlay: { querySelectorAll: () => live(), querySelector: () => live()[0] || null, getBoundingClientRect: () => ({ top: 0 }) }
  }, over));
  const flag = site.match(/\n    let noticesDocked = false;\n/);
  assert.ok(flag);
  vm.runInNewContext([
    fn('summaryIsCompact'), fn('summarySafeX'), fn('summaryNoticeColumn'), fn('placeCoinReward'), fn('placeAchievementToast'), flag[0], fn('dockMatchEndNotices'),
    'this.dock = dockMatchEndNotices; this.placeCoin = placeCoinReward; this.placeToast = placeAchievementToast; this.column = summaryNoticeColumn;'
  ].join('\n'), box);
  return { box, coin, toast, words };
}

test('on a phone the coin banner and the pop-up stand beside the summary, not on it', () => {
  for (const phone of PHONES) {
    const { box, coin, toast } = notices(phone);
    const col = box.column();
    coin.offsetTop = col.top;
    box.dock();
    assert.deepEqual([coin.style.left, coin.style.right, coin.style.top, coin.style.width], ['auto', `${col.right}px`, `${col.top}px`, `${col.width}px`], phone.name);
    assert.equal(coin.style.transform, 'translate(0,0)');
    assert.deepEqual([toast.style.left, toast.style.right, toast.style.width], ['auto', `${col.right}px`, `${col.width}px`], phone.name);
    assert.equal(toast.style.top, `${col.top + 62 + 8}px`, `${phone.name}: the pop-up goes under the coin card`);
    assert.equal(toast.style.transform, 'translate(0,0)');
    assert.equal(coin.removed, false);
  }
});

test('a pop-up with no coin banner takes the top of the column', () => {
  const { box, toast } = notices(PHONES[5], { coinShown: false });
  box.dock();
  assert.equal(toast.style.top, `${box.column().top}px`);
});

test('when the summary goes, the coin banner goes with it and the pop-up returns to the top', () => {
  const { box, coin, toast } = notices(PHONES[5]);
  box.dock();
  box.progScreen = 'perkSelect';
  box.dock();
  assert.equal(coin.removed, true, 'it was about the summary; it must not land on the next screen');
  assert.deepEqual([toast.style.left, toast.style.right, toast.style.width, toast.style.top], ['50%', 'auto', '', 'max(18px, env(safe-area-inset-top))']);
  assert.equal(toast.style.transform, 'translate(-50%,0)');
});

test('a hidden pop-up stays hidden when it is moved', () => {
  const { box, toast } = notices(PHONES[5]);
  toast.style.opacity = '0';
  box.dock();
  assert.equal(toast.style.transform, 'translate(0,-140%)');
});

test('in a tall window nothing about the notices changes', () => {
  const { box, coin, toast } = notices(DESKTOP);
  box.dock();
  assert.deepEqual(coin.style, {}, 'not touched');
  assert.deepEqual(toast.style, { opacity: '1' }, 'not touched');
  box.progScreen = null;
  box.dock();
  assert.equal(coin.removed, false, 'the banner runs its full time, as before');
  // Placed fresh, they go where they always went.
  box.placeCoin(coin, true);
  assert.deepEqual([coin.style.left, coin.style.top, coin.style.transform, coin.style.padding], ['50%', 'max(64px, calc(env(safe-area-inset-top) + 56px))', 'translate(-50%,0)', '10px 18px']);
  box.placeToast(true);
  assert.deepEqual([toast.style.left, toast.style.top, toast.style.maxWidth], ['50%', '136px', 'min(460px,90vw)']);
});

test('the notices are checked once a frame, before anything is drawn', () => {
  assert.match(site, /\n    function render\(\) \{\n      dockMatchEndNotices\(\);\n/);
  assert.match(fn('showCoinReward'), /placeCoinReward\(el, false\);\n\s*overlay\.appendChild\(el\);/);
  assert.match(fn('showNextAchievement'), /placeAchievementToast\(true\);/);
});

// ── during play ─────────────────────────────────────────────────────────────
test('the DROWSY warning stands with the Heat bar: in from the notch, up off the home bar', () => {
  assert.match(site, /const drowsyFrame = hudBarFrame\(\);\n\s*ctx\.fillText\(`💤 DROWSY  ×\$\{rallyHits - 29\}`, drowsyFrame\.x - 2, canvas\.height - 54 - drowsyFrame\.lift\);/);
  for (const phone of PHONES) {
    const frame = game(phone).api.hudBarFrame();
    assert.ok(frame.x - 2 >= phone.side + 18, `${phone.name}: starts at ${frame.x - 2}`);
    // The bar's own label is at height - 30 - lift, so the two stay 24 apart.
    if (!phone.side) assert.deepEqual([frame.x - 2, frame.lift], [18, 0], `${phone.name}: where it always was`);
  }
});

// ── the Eye ─────────────────────────────────────────────────────────────────
// His name card, drawn into a canvas that notes how far down it reached.
function nameCard(width, height) {
  let lowest = 0, shift = 0;
  const texts = [];
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'translate') return (x, y) => { shift = y; };
      if (key === 'fillRect') return (x, y, w, h) => { if (!shift) lowest = Math.max(lowest, y + h); };
      if (key === 'fillText') return (text) => texts.push(text);
      if (/^create.*Gradient$/.test(key)) return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; }
  });
  E.drawNameCard(ctx, width, height, 40, { calm: true });
  return { lowest, texts };
}

test("on a 320-point court the Eye's name card stops short of his ring of shots", () => {
  // His shots circle 78 points out from the middle of the court.
  for (const phone of PHONES.filter((p) => p.h < 350)) {
    const { lowest, texts } = nameCard(phone.w, phone.h);
    assert.ok(lowest <= phone.h / 2 - 78 - 6, `${phone.name}: the card reaches ${lowest}, the ring starts at ${phone.h / 2 - 78}`);
    assert.deepEqual(texts, [], 'his name alone');
  }
});

test('on every taller court the card is whole', () => {
  for (const phone of PHONES.filter((p) => p.h >= 350)) {
    const { lowest, texts } = nameCard(phone.w, phone.h);
    const unit = Math.min(8, Math.max(4, Math.round(phone.h / 80)));
    assert.equal(lowest, Math.round(phone.h * 0.17) + unit * 8, phone.name);
    assert.deepEqual(texts, ['C O R E   E N T I T Y'], phone.name);
  }
});

test('the list of phones here covers both kinds, and the smallest and largest', () => {
  assert.equal(PHONES.length, 13);
  assert.equal(NOTCHED.length, 10);
  assert.deepEqual([PHONES[0].w, PHONES[12].w], [568, 956]);
});
