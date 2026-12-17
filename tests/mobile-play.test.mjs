import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// Playing Glitch Pong on a phone: the frame clock on a half-rate screen, touches
// that never end, coming back from the background, and the menus without an Esc key.
const site = readFileSync(new URL('../glitchpong-site.js', import.meta.url), 'utf8');
const appPage = readFileSync(new URL('../ios-app/src/index.html', import.meta.url), 'utf8');

// One function out of the game's big closure, by name (it ends at its 4-space brace).
function fn(name) {
  const m = site.match(new RegExp(`\\n    function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}\\n`));
  assert.ok(m, `${name} is in glitchpong-site.js`);
  return m[0];
}

// ── the frame clock ─────────────────────────────────────────────────────────
function frameClock() {
  const decl = site.match(/\n    const FRAME_MS = 1000 \/ 60;\n    const frameCatchUp = [^\n]*\n/);
  assert.ok(decl, 'the catch-up state is declared');
  const box = { Math, modeSelected: true, currentScreen: 'game', isPaused: false, adminFrozen: () => false, onlineState: { active: false } };
  vm.runInNewContext(`${decl[0]}${fn('frameStepsFor')}\nthis.steps = frameStepsFor; this.clock = frameCatchUp;`, box);
  let now = 1000;
  // play `frames` drawn frames `gap` ms apart; how many match frames were played?
  box.play = (frames, gap) => { let n = 0; for (let i = 0; i < frames; i++) { now += gap; n += box.steps(now); } return n; };
  return box;
}

test('a 60 Hz screen plays one match frame per drawn frame', () => {
  const c = frameClock();
  assert.equal(c.play(600, 1000 / 60), 600);
  assert.equal(c.clock.on, false);
});

test('a 30 Hz screen (Low Power Mode) still plays sixty match frames a second', () => {
  const c = frameClock();
  c.play(45, 1000 / 30);                       // a second and a half to notice
  assert.equal(c.clock.on, true, 'it notices the slower screen');
  assert.equal(c.play(300, 1000 / 30), 600, 'ten seconds of screen is ten seconds of match');
});

test('in between, the match keeps real time rather than rounding to double speed', () => {
  const c = frameClock();
  c.play(60, 27);                              // about 37 frames a second
  const played = c.play(370, 27);              // 9.99 s
  assert.ok(Math.abs(played - 599) <= 2, `about 599 match frames, got ${played}`);
  // slower than 30: two per drawn frame at most, never a burst
  const slow = frameClock();
  slow.play(60, 50);
  assert.equal(slow.play(100, 50), 200);
});

test('it lets go as soon as the screen is fast again', () => {
  const c = frameClock();
  c.play(60, 1000 / 30);
  assert.equal(c.clock.on, true);
  assert.ok(c.play(3, 1000 / 60) <= 5, 'at most a frame or two of overshoot');
  assert.equal(c.clock.on, false);
  assert.equal(c.play(120, 1000 / 60), 120);
});

test('a dropped frame here and there does not switch it on', () => {
  const c = frameClock();
  let played = 0;
  for (let i = 0; i < 100; i++) { played += c.play(5, 1000 / 60); played += c.play(1, 34); }
  assert.equal(played, 600);
  assert.equal(c.clock.on, false);
});

test('a phone that is slow because the game is heavy is not given twice the work', () => {
  const c = frameClock();
  c.clock.work = 20;                           // ms for one pass
  assert.equal(c.play(120, 1000 / 30), 120);
  assert.equal(c.clock.on, false);
  // and one that was coping stops when it no longer is
  const d = frameClock();
  d.play(60, 1000 / 30);
  d.clock.work = 16;
  d.play(1, 1000 / 30);
  assert.equal(d.clock.on, false);
});

test('menus, the pause screen and online matches are never doubled', () => {
  for (const change of [{ isPaused: true }, { modeSelected: false }, { currentScreen: 'main' }, { onlineState: { active: true } }, { adminFrozen: () => true }]) {
    const c = frameClock();
    Object.assign(c, change);
    assert.equal(c.play(120, 50), 120, JSON.stringify(Object.keys(change)));
    assert.equal(c.clock.on, false);
  }
  // the pause screen draws slowly on purpose: resuming must not start doubled
  const c = frameClock();
  c.isPaused = true; c.play(200, 50);
  c.isPaused = false;
  assert.equal(c.play(60, 1000 / 60), 60);
});

test('a doubled frame asks the browser for exactly one next frame', () => {
  const loop = site.match(/\n    function loop\(now = performance\.now\(\)\) \{[\s\S]*?\n    \}\n/)[0];
  assert.ok(/catchUpPass = true;\s*try \{ runFrame\(\); \} finally \{ catchUpPass = false; \}/.test(loop), 'the extra pass is flagged, even if it throws');
  assert.ok(/if \(!catchUpPass\) state\.raf = requestAnimationFrame\(loop\);/.test(fn('scheduleFrame')));
  const run = site.match(/\n    function runFrame\(\) \{[\s\S]*?\n    \}\n/)[0];
  assert.ok(!/requestAnimationFrame\(/.test(run), 'the frame itself only ever calls scheduleFrame()');
  assert.ok((run.match(/scheduleFrame\(\);/g) || []).length >= 10);
});

// ── touches ────────────────────────────────────────────────────────────────
test('a touch that never ended is let go when the next one lands', () => {
  const box = {};
  vm.runInNewContext(`var p1Touch = { id: 7 }, p2Touch = { id: 9 }, log = [];
    function applyP1Dir(d) { log.push('p1:' + d); } function applyP2Dir(d) { log.push('p2:' + d); }
    ${fn('dropStaleTouches')}
    dropStaleTouches([{ identifier: 9 }, { identifier: 12 }]);
    this.out = { p1: p1Touch, p2: p2Touch, log };`, box);
  assert.equal(box.out.p1, null, 'finger 7 is no longer on the glass');
  assert.deepEqual({ ...box.out.p2 }, { id: 9 }, 'finger 9 still is');
  assert.deepEqual(Array.from(box.out.log), ['p1:0']);
  assert.ok(/pongAudio\.primeFromGesture\(\);\s*dropStaleTouches\(e\.touches\);/.test(site), 'checked on every touchstart');
});

test('pausing or leaving the app lets go of both paddles', () => {
  const box = {};
  vm.runInNewContext(`var keys = { w: true, s: false, up: false, down: true }, p1Touch = { id: 1 }, p2Touch = { id: 2 }, sent = [];
    var onlineState = { active: true }; function onlineSendInput(v) { sent.push(v); }
    ${fn('releaseHeldControls')}
    releaseHeldControls();
    this.out = { keys, p1Touch, p2Touch, sent };`, box);
  assert.deepEqual({ ...box.out.keys }, { w: false, s: false, up: false, down: false });
  assert.equal(box.out.p1Touch, null);
  assert.equal(box.out.p2Touch, null);
  assert.deepEqual(Array.from(box.out.sent), ['stop'], 'and the referee is told, online');
  assert.ok(/isPaused = true;\s*releaseHeldControls\(\);/.test(fn('showPauseMenu')), 'on pause');
  assert.ok(/if \(document\.hidden\) \{\s*pongAudio\.suspendForVisibility\(\);[\s\S]{0,260}releaseHeldControls\(\);/.test(site), 'when the page is hidden');
  assert.ok(/addListener\(window, "blur", \(\) => \{\s*releaseHeldControls\(\);/.test(site), 'when the phone takes the screen away');
});

test('against the AI the whole screen moves your paddle; in local 2P each half has its own', () => {
  assert.ok(/\(onlineState\.active \|\| !twoPlayerMode \|\| t\.clientX < canvas\.width \* P1_ZONE_X\) && !p1Touch/.test(site));
  assert.ok(/else if \(twoPlayerMode && t\.clientX > canvas\.width \* P2_ZONE_X && !p2Touch\)/.test(site));
});

// ── the rally ──────────────────────────────────────────────────────────────
test('Clutch Mode and the combo clock do not depend on which arena draws the paddles', () => {
  assert.ok(/function drawArenaBase\(alpha = 0\.18, showPaddles = true\) \{\s*tickRallyState\(\);/.test(site), 'ticked before anything is drawn');
  assert.equal((site.match(/updateClutchMode\(\);/g) || []).length, 1, 'and only there');
  const box = {};
  vm.runInNewContext(`var isPaused = false, progScreen = null, combo = 5, comboTimer = 2, clutch = 0;
    function adminFrozen() { return false; } function updateClutchMode() { clutch += 1; }
    ${fn('tickRallyState')}
    tickRallyState(); tickRallyState(); var mid = combo; tickRallyState();
    isPaused = true; comboTimer = 9; combo = 3; tickRallyState();
    this.out = { mid, combo, comboTimer, clutch };`, box);
  assert.equal(box.out.mid, 5, 'the combo lasts as long as its clock');
  assert.equal(box.out.clutch, 3, 'checked every frame of play');
  assert.deepEqual([box.out.combo, box.out.comboTimer], [3, 9], 'and a paused match keeps its combo');
});

test('a steep shot on a phone-sized court is not mistaken for a stuck ball', () => {
  const m = site.match(/const stuckWindow = 1000 \* \(courtBand\(\)\.bottom - courtBand\(\)\.top\) \/ canvas\.height\s*\* Math\.min\(1, canvas\.height \/ STUCK_REFERENCE_HEIGHT\);/);
  assert.ok(m, 'the stuck-ball window shrinks with the screen');
  const ref = Number(site.match(/const STUCK_REFERENCE_HEIGHT = (\d+);/)[1]);
  const windowMs = (h) => 1000 * Math.min(1, h / ref);
  assert.equal(windowMs(720), 1000, 'unchanged on a desktop court');
  assert.equal(windowMs(1080), 1000);
  // the fastest ordinary shot climbs 8px a frame: floor to ceiling on a 390px phone takes
  const crossingMs = (390 - 18) / 8 * (1000 / 60);
  assert.ok(crossingMs > windowMs(390), `${Math.round(crossingMs)}ms is outside the ${Math.round(windowMs(390))}ms window`);
});

test('a ball that has not cleared the wall yet is not turned back into it', () => {
  // The classic court's bounce, lifted out and run: a ball moving away from the
  // wall it is still touching must keep going (it used to flip every frame).
  const m = site.match(/const wallTop = BALL_R, wallBottom = canvas\.height - BALL_R;[\s\S]*?\n          \}\n(?=        \})/);
  assert.ok(m, 'the classic wall bounce');
  const bounce = (ballY, vy) => {
    const box = {};
    vm.runInNewContext(`var BALL_R = 9, canvas = { height: 390 }, ballY = ${ballY}, vy = ${vy}, wallBounced; ${m[0]} this.out = { ballY, vy, wallBounced };`, box);
    return { ...box.out };
  };
  assert.deepEqual(bounce(385, 6), { ballY: 381, vy: -6, wallBounced: true }, 'into the floor: turned round, back on the edge');
  assert.deepEqual(bounce(383, -2), { ballY: 381, vy: -2, wallBounced: false }, 'already leaving the floor: left alone');
  assert.deepEqual(bounce(4, -5), { ballY: 9, vy: 5, wallBounced: true });
  assert.deepEqual(bounce(7, 3), { ballY: 9, vy: 3, wallBounced: false });
  assert.deepEqual(bounce(200, 4), { ballY: 200, vy: 4, wallBounced: false });
});

// ── sound after the background ──────────────────────────────────────────────
test('sound comes back when the app does, whatever state iOS left it in', () => {
  assert.ok(/return !!ctx && ctx\.state !== "running" && ctx\.state !== "closed";/.test(site), '"interrupted" counts as needing a resume');
  assert.ok(!/\.state === "suspended"\) [a-zA-Z.]*\.resume\(\)/.test(site), 'nothing resumes only from "suspended"');
  assert.ok(/else if \(!\(currentScreen === "game" && isPaused\)\) \{[\s\S]{0,260}pongAudio\.resumeFromVisibility\(\);/.test(site), 'menus and online matches have no Resume button to do it');
  assert.ok(/if \(musicResumePending && !visibilitySuspended\) resumeInterruptedMusic\(\);/.test(site), 'a refused restart is retried on the next tap');
  assert.ok(/if \(!visibilitySuspended\) musicInterrupted = !!\(currentMusic && !currentMusic\.paused\);/.test(site), 'only music that was playing is restarted');
});

// ── menus on a phone ───────────────────────────────────────────────────────
test('every menu can be left without a keyboard', () => {
  assert.ok(/modeBackBtn\.id = "gp-mode-back-action";/.test(site));
  assert.ok(/modeBackBtn\.addEventListener\("click", \(\) => \{[\s\S]{0,200}showMainMenu\(\);/.test(site), 'the mode menu has a way back');
  assert.ok(/modeMenu\.appendChild\(modeBackBtn\);/.test(site));
  // the long scrolling panels keep BACK on screen
  const sticky = site.match(/\.gp-mobile-ui #gp-settings-panel > button\[aria-label="Back"\],[\s\S]*?\{([\s\S]*?)\}/);
  assert.ok(sticky && /position:sticky;/.test(sticky[1]) && /bottom:-12px;/.test(sticky[1]));
  for (const sel of ['#gp-store-panel > button[aria-label="Store Back"]', '#gp-stats-panel > button[aria-label="Stats Back"]', '#gp-achievements-panel > button[aria-label="Achievements Back"]']) {
    assert.ok(sticky[0].includes(sel), sel);
  }
  // and so does the Custom Match panel, whose BACK and CHOOSE ARENA sat under 900px of rules
  assert.ok(/<div class="gp-online-button-row gp-mobile-sticky-actions"[^>]*>\s*<button type="button" data-custom-action="back"/.test(site));
});

test('phone layouts fit the screen', () => {
  assert.ok(/\.gp-mobile-ui #gp-tab-bar \{[\s\S]*?grid-template-columns:repeat\(auto-fit,minmax\(96px,1fr\)\) !important;/.test(site), 'settings tabs share one row');
  assert.ok(/\.gp-mobile-ui \.gp-mobile-panel \{[\s\S]*?box-sizing:border-box !important;/.test(site), 'panels count their padding');
  for (const id of ['gp-host-name', 'gp-join-code', 'gp-join-name']) {
    assert.ok(new RegExp(`<input id="${id}"[^>]*style="box-sizing:border-box;width:100%;`).test(site), `${id} stays inside its panel`);
  }
  assert.ok(/\.gp-mobile-ui #gp-custom-action \{[\s\S]*?right:2\.5% !important;/.test(site), 'CUSTOM MATCH is off the PLAYER 2 button');
  // the Heat and XP bars keep clear of the notch and the home indicator
  assert.ok(/"padding-bottom:env\(safe-area-inset-bottom, 0px\)"/.test(site));
  const box = { Math };
  vm.runInNewContext(`var canvas = { width: 844, height: 390 }, safeInsetLeft = 47, safeInsetRight = 47, safeInsetBottom = 21;
    ${fn('hudBarFrame')}
    this.phone = hudBarFrame(); safeInsetLeft = safeInsetRight = safeInsetBottom = 0; canvas.width = 1280; this.desktop = hudBarFrame();`, box);
  assert.deepEqual({ ...box.phone }, { x: 67, w: 710, lift: 15 });
  assert.deepEqual({ ...box.desktop }, { x: 20, w: 1240, lift: 0 }, 'unchanged without insets');
  assert.equal((site.match(/const frame = hudBarFrame\(\);/g) || []).length, 2, 'both bars use it');
});

test('How to Play explains touch on a phone and keys on a desktop', () => {
  assert.ok(/\$\{isMobileDevice\s*\? 'Hold the <span[^']*upper half<\/span>[^']*Swipe fast to Dash[^']*'\s*: 'P1 uses <span[^']*W \/ S<\/span>/.test(site));
});

test('text boxes in the app can be selected, copied and pasted into', () => {
  assert.ok(/input, textarea \{\s*-webkit-user-select: text; user-select: text;\s*-webkit-touch-callout: default;\s*\}/.test(appPage));
});

// ── online ─────────────────────────────────────────────────────────────────
test('a lobby that answers after you have left does not pull you out of a match', () => {
  const run = (screen, inAnotherGame) => {
    const box = {};
    vm.runInNewContext(`var currentScreen = ${JSON.stringify(screen)}, log = [], onlineState = { socket: ${inAnotherGame ? '{}' : 'null'} };
      function connectOnline() { log.push('connect'); } function disconnectOnline() { log.push('hang up'); } function showOnlineLobby() { log.push('lobby'); }
      ${fn('adoptOnlineSession')}
      adoptOnlineSession({ lobbyState: {} }, 'multiplayer');
      this.log = log;`, box);
    return Array.from(box.log);
  };
  assert.deepEqual(run('multiplayer', false), ['connect', 'lobby'], 'still waiting: into the lobby');
  assert.deepEqual(run('game', false), ['connect', 'hang up'], 'gone to play: the new game is closed, the screen is left alone');
  assert.deepEqual(run('online-lobby', true), [], 'already in another game: that one is not disturbed');
  assert.equal((site.match(/adoptOnlineSession\(response, "(multiplayer|online-join)"\)/g) || []).length, 3, 'host, resume and join all go through it');
  assert.ok(/const current = \(\) => onlineState\.socket === socket && !!onlineState\.session;/.test(site), 'and a hung-up socket can no longer move the screen');
  assert.ok(/socket\.on\("match:start", payload => \{ if \(current\(\)\) beginOnlineMatch\(/.test(site));
});
