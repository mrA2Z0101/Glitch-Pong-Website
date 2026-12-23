import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

// How the Eye looks and moves (docs/the-eye.md). Two parts:
//   glitchpong-eye.js    his look: where the pupil is, how wide the lids are,
//                        how angry he is, and the drawing of all of it
//   glitchpong-site.js   his fight, which this must never change
// The rule these tests hold: the look is worked out FROM the fight, once a
// frame, and nothing in the fight reads it back.
const require = createRequire(import.meta.url);
const E = require('../glitchpong-eye.js');
const N = require('../glitchpong-native.js');
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const source = read('glitchpong-eye.js');
const site = read('glitchpong-site.js');
const T = E.TUNING;

// One frame of the fight as the game hands it over.
const frame = (over = {}) => Object.assign({
  phase: 'aim', timer: 30, look: 'neutral', aimY: 0, shot: null,
  returns: 0, leftHits: 0, rightHits: 0, outcome: null, failedSide: null,
  blinking: false, beat: 0, calm: false, fx: 1
}, over);
const run = (look, frames, over) => { for (let i = 0; i < frames; i++) E.step(look, frame(typeof over === 'function' ? over(i) : over)); return look; };
// A look that has arrived and is in the fight, deciding.
const settled = (over) => run(E.create(), 40, over);

// The fight's own opening, phase by phase, with the game's timers.
function arrive(look, each) {
  const play = (phase, frames) => { for (let t = frames - 1; t >= 0; t--) { E.step(look, frame({ phase, timer: t })); if (each) each(phase, t, look); } };
  play('alarm', 96);
  play('center_glitch', 28);
  play('materialize', 26);
  return look;
}

test('his look uses no dice, no clock and no page', () => {
  // A roll here would shift every later roll in the match, his aim included.
  assert.doesNotMatch(source, /Math\.random/);
  assert.doesNotMatch(source, /Date\.now|performance\.|setTimeout|setInterval|requestAnimationFrame/);
  assert.doesNotMatch(source, /\bwindow\b|localStorage|navigator\./);
  // The one use of the page is the helper that cuts his eyeball out of his art, and it is handed a page to use.
  assert.equal(source.match(/\bdocument\b/g).length, 2);
  assert.match(source, /doc = doc \|\| \(typeof document !== "undefined" \? document : null\);/);
});

test('the same fight always gives the same look', () => {
  const script = (i) => ({
    phase: i % 60 < 36 ? 'aim' : i % 60 < 52 ? 'throw' : 'resolve',
    timer: 36 - (i % 60),
    look: i % 60 > 20 && i % 60 < 52 ? (i % 120 < 60 ? 'left' : 'right') : 'neutral',
    shot: i % 60 >= 36 && i % 60 < 52 ? { x: (i % 60 - 36) / 16, y: 0.2 } : null,
    returns: Math.min(6, Math.floor(i / 60)), leftHits: Math.min(3, Math.floor(i / 120)), rightHits: Math.min(3, Math.floor((i + 60) / 120)),
    beat: (i % 30) / 30
  });
  const a = run(E.create(), 400, script), b = run(E.create(), 400, script);
  assert.deepEqual(a, b);
  for (const [key, value] of Object.entries(a)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${key} is a number`);
});

test('the tell: his pupil only goes to a side when the fight says he has chosen', () => {
  // Deciding: restless, but never far enough to be read as a choice.
  const look = E.create();
  let widest = 0;
  for (let i = 0; i < 600; i++) { E.step(look, frame()); if (i > 10) widest = Math.max(widest, Math.abs(look.px)); }
  assert.ok(widest <= T.dart[0] + 1e-9, `while deciding he looks at most ${T.dart[0]} of the way, saw ${widest.toFixed(3)}`);
  assert.ok(widest > 0.05, 'and he does look about');

  // Chosen: his old art turned in one frame, so the pupil has to be most of the way there at once.
  for (const side of ['left', 'right']) {
    const sign = side === 'left' ? -1 : 1;
    const eye = settled();
    E.step(eye, frame({ look: side, timer: 16 }));
    assert.ok(eye.px * sign > 0.4, `one frame after choosing ${side} the pupil is ${eye.px.toFixed(2)}`);
    E.step(eye, frame({ look: side, timer: 15 }));
    assert.ok(eye.px * sign > 0.7, `two frames after, ${eye.px.toFixed(2)}`);
    run(eye, 6, { look: side, timer: 10 });
    assert.ok(eye.px * sign > 0.97);
    // ...which is far outside anything he does while deciding.
    assert.ok(0.4 > T.dart[0] * 1.9);
  }
});

test('he looks at the paddle he has chosen, high or low', () => {
  const high = run(settled(), 10, { look: 'left', aimY: -0.8 });
  const low = run(settled(), 10, { look: 'left', aimY: 0.8 });
  assert.ok(high.py < -0.6 && low.py > 0.6);
  // Out of range heights from the game are held in.
  const far = run(settled(), 10, { look: 'right', aimY: 9 });
  assert.ok(far.py <= 1);
});

test('he charges only once he has chosen, and is fully charged before he throws', () => {
  const eye = settled();
  assert.equal(eye.charge, 0);
  assert.equal(eye.slit, 0);
  // The fight shows its choice for the last 16 frames of the aim.
  assert.ok(T.chargeFrames <= 16, 'the charge fits inside the tell');
  let last = 0;
  for (let t = 16; t >= 1; t--) {
    E.step(eye, frame({ look: 'right', timer: t }));
    assert.ok(eye.charge >= last, 'it only grows');
    last = eye.charge;
  }
  assert.equal(eye.charge, 1);
  assert.equal(eye.slit, 1);
  // The throw: the charge lets go, he recoils away from the shot and his lids snap wide.
  E.step(eye, frame({ phase: 'throw', look: 'right', shot: { x: 0.05, y: 0 } }));
  assert.equal(eye.charge, 0);
  assert.ok(eye.kickX < 0, 'thrown to the right, knocked to the left');
  assert.ok(eye.pop > 0.5);
  const mirror = run(settled(), 16, { look: 'left', timer: 8 });
  E.step(mirror, frame({ phase: 'throw', look: 'left', shot: { x: -0.05, y: 0 } }));
  assert.ok(mirror.kickX > 0);
  // While he is undecided nothing charges, however long he takes.
  const waiting = run(E.create(), 300, {});
  assert.equal(waiting.charge, 0);
});

test('he watches his shot fly', () => {
  const eye = run(settled(), 16, { look: 'right', timer: 8 });
  run(eye, 12, { phase: 'throw', look: 'right', shot: { x: 0.8, y: -0.7 } });
  assert.ok(eye.px > 0.85 && eye.py < -0.6);
});

test('a block makes him flinch, and he has recovered before his next aim', () => {
  const eye = run(settled(), 16, { look: 'left', timer: 8 });
  run(eye, 20, { phase: 'throw', look: 'left', shot: { x: -0.9, y: 0 } });
  const open = eye.lid;
  // The left paddle blocks it.
  E.step(eye, frame({ phase: 'resolve', timer: 18, returns: 1, leftHits: 1 }));
  assert.ok(eye.flinch > 0.8 && eye.tear > 0.7);
  assert.ok(eye.kickX > 0, 'hit from the left, knocked to the right');
  assert.ok(eye.popL > 0.8 && eye.popR === 0, "the blocker's pip pops");
  run(eye, 3, { phase: 'resolve', timer: 15, returns: 1, leftHits: 1 });
  assert.ok(eye.lid < open * 0.75, 'his lids clench');
  // The fight gives him 18 frames before he aims again.
  run(eye, 14, { phase: 'resolve', timer: 4, returns: 1, leftHits: 1 });
  assert.equal(eye.tear, 0);
  assert.ok(eye.flinch < 0.06);
  assert.ok(Math.abs(eye.kickX) < 0.2);
  // A block on the other side pops the other pip and knocks him the other way.
  const other = settled();
  E.step(other, frame({ phase: 'resolve', timer: 18, returns: 1, rightHits: 1 }));
  assert.ok(other.popR > 0.8 && other.popL === 0 && other.kickX < 0);
  // Nothing flinches when nothing was blocked.
  const calm = run(settled(), 60, {});
  assert.equal(calm.flinch < 1e-3 && calm.tear === 0, true);
});

test('every block makes him angrier, and it never goes past six', () => {
  let before = -1;
  for (let returns = 0; returns <= T.blocks; returns++) {
    const eye = run(E.create(), 200, { returns });
    assert.ok(Math.abs(eye.rage - returns / T.blocks) < 0.01);
    assert.ok(eye.rage > before);
    assert.equal(eye.stage, returns);
    assert.ok(Math.abs(eye.rest - (T.lidRest + T.lidRage * eye.rage)) < 1e-9, 'his lids sit wider the angrier he is');
    before = eye.rage;
  }
  const silly = run(E.create(), 200, { returns: 40 });
  assert.ok(silly.rage <= 1 && silly.stage === T.blocks);
  // He only shakes once he is nearly beaten.
  const still = [], shaking = [];
  const early = run(E.create(), 200, { returns: 1 }), late = run(E.create(), 200, { returns: 5 });
  for (let i = 0; i < 40; i++) { E.step(early, frame({ returns: 1 })); still.push(early.ox); E.step(late, frame({ returns: 5 })); shaking.push(late.ox); }
  const rough = (xs) => xs.slice(1).reduce((sum, x, i) => sum + Math.abs(x - xs[i]), 0) / (xs.length - 1);
  assert.ok(rough(shaking) > rough(still) * 4);
});

test('he never blinks through a tell', () => {
  const blinked = run(settled(), 12, { blinking: true });
  assert.ok(blinked.lid < 0.08, 'undecided, a blink shuts his lids');
  for (const side of ['left', 'right']) {
    const telling = run(settled(), 12, { blinking: true, look: side, timer: 8 });
    assert.ok(telling.lid > 0.6, `showing ${side}, he keeps his eye open (${telling.lid.toFixed(2)})`);
    assert.ok(telling.blink < 0.01);
  }
  // A blink that had already started opens the moment he chooses.
  const caught = run(settled(), 6, { blinking: true });
  run(caught, 4, { blinking: true, look: 'left', timer: 13 });
  assert.ok(caught.lid > 0.55);
});

test('his arrival: a rip, lids forced apart, then open, once', () => {
  const look = E.create();
  let arrivals = 0;
  const seen = {};
  arrive(look, (phase, t, l) => {
    if (l.arrived) arrivals += 1;
    (seen[phase] = seen[phase] || []).push({ t, lid: l.lid, art: l.art, rip: l.rip, orbs: l.orbs, card: l.card, shock: l.shock });
  });
  // The alarm: only the rip, held nearly shut, getting longer; what he holds comes out of it.
  for (const f of seen.alarm) { assert.equal(f.art, 0); assert.ok(f.lid < 0.13); assert.ok(f.rip >= 0.6 && f.rip <= 1); assert.equal(f.card, -1); }
  assert.ok(seen.alarm[0].rip < 0.62, 'it starts at the length the cinematic left it');
  assert.ok(seen.alarm.at(-1).rip > 0.99 && seen.alarm.at(-1).orbs > 0.98 && seen.alarm[0].orbs < 0.05);
  // The breach: his lids are forced apart, but his art is still not there.
  assert.ok(seen.center_glitch.at(-1).lid > 0.33 && seen.center_glitch[0].lid < 0.16);
  for (const f of seen.center_glitch) assert.equal(f.art, 0);
  // Open: his art comes in, the rip goes, his lids overshoot and settle where they rest.
  const open = seen.materialize;
  assert.ok(Math.max(...open.map((f) => f.lid)) > T.lidRest, 'they burst past where they rest');
  assert.ok(Math.abs(open.at(-1).lid - T.lidRest) < 0.01);
  assert.ok(open.at(-1).art > 0.99 && open.at(-1).rip < 0.01);
  assert.equal(arrivals, 1, 'the burst is reported once, for the buzz and the jolt');
  assert.equal(open[0].card, 1);
  assert.equal(open[0].shock, 1);
  // The shockwave and the name card run their length and stop.
  run(look, T.shockFrames - 26 + 1, {});
  assert.equal(look.shock, -1);
  run(look, T.cardFrames, {});
  assert.equal(look.card, -1);
  // The card is gone well inside the first two exchanges (36 + 34 frames of aim alone).
  assert.ok(T.cardFrames <= 120);
});

test('survived: his lids close and the rip seals over him', () => {
  const eye = run(settled(), 100, { returns: 5 });
  const lids = [];
  for (let t = 45; t >= 0; t--) { E.step(eye, frame({ phase: 'outro', timer: t, returns: 6, outcome: 'success' })); lids.push({ lid: eye.lid, art: eye.art, rip: eye.rip }); }
  assert.ok(lids[5].lid > 0.5, 'not at once');
  assert.ok(lids.at(-1).lid < 0.03 && lids.at(-1).art < 0.01 && lids.at(-1).rip < 0.01, 'nothing is left of him');
  assert.ok(Math.max(...lids.map((f) => f.rip)) > 0.3, 'the rip shows as it seals');
  // Beaten instead: he stays open and looks at the side that let it through.
  const lost = run(settled(), 30, { phase: 'outro', timer: 20, outcome: 'fail', failedSide: 'left' });
  assert.ok(lost.px < -0.8 && lost.lid > 0.8 && lost.art === 1);
});

test('with reduced motion he keeps still: no shake, a gentler knock', () => {
  const at = (calm) => {
    const eye = run(E.create(), 200, { returns: 6, calm });
    const xs = [];
    for (let i = 0; i < 40; i++) { E.step(eye, frame({ returns: 6, calm })); xs.push(eye.ox); }
    return xs.slice(1).reduce((sum, x, i) => sum + Math.abs(x - xs[i]), 0) / (xs.length - 1);
  };
  assert.ok(at(true) < 0.2, 'only the slow hover is left');
  assert.ok(at(false) > at(true) * 5);
  const knock = (calm) => { const eye = settled({ calm }); E.step(eye, frame({ phase: 'resolve', returns: 1, leftHits: 1, calm })); return Math.abs(eye.ox - Math.sin(eye.frames * 0.031 + 1) * T.hover[0]); };
  assert.ok(knock(true) < knock(false) * 0.5);
  // The effects setting scales the shake and the beat too.
  const beat = (fx) => { const eye = settled({ beat: 0, fx }); E.step(eye, frame({ beat: 1, fx })); return eye.scale; };
  assert.ok(beat(1) > beat(0) + 0.04);
});

// ── Drawing ──────────────────────────────────────────────────────────────────
// A stand-in for the canvas that takes every call and counts the ones that must pair up.
function fakeCanvas() {
  const log = { save: 0, restore: 0, calls: 0, depth: 0, deepest: 0 };
  const paint = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'save') return () => { log.save += 1; log.depth += 1; log.deepest = Math.max(log.deepest, log.depth); };
      if (key === 'restore') return () => { log.restore += 1; log.depth -= 1; assert.ok(log.depth >= 0, 'a restore without a save'); };
      if (/^create.*Gradient$/.test(key)) return () => paint;
      if (key === 'measureText') return () => ({ width: 10 });
      return () => { log.calls += 1; };
    },
    set(target, key, value) { target[key] = value; return true; }
  });
  return { ctx, log };
}
const ORBS = [0, 1, 2, 3, 4, 5].map((i) => ({ active: i !== 2, angle: i, x: 300 + Math.cos(i) * 78, y: 180 + Math.sin(i) * 78 }));

test('every part of him draws at every moment of the fight, and leaves the canvas as it found it', () => {
  const shots = [];
  const look = E.create();
  arrive(look, (phase, t, l) => { if (t % 7 === 0) shots.push(Object.assign({}, l)); });
  run(look, 16, { look: 'left', timer: 8 }); shots.push(Object.assign({}, look));
  E.step(look, frame({ phase: 'throw', look: 'left', shot: { x: -0.1, y: 0 } })); shots.push(Object.assign({}, look));
  E.step(look, frame({ phase: 'resolve', returns: 1, leftHits: 1 })); shots.push(Object.assign({}, look));
  run(look, 60, { returns: 6, blinking: true }); shots.push(Object.assign({}, look));
  for (let t = 45; t >= 0; t -= 9) { E.step(look, frame({ phase: 'outro', timer: t, returns: 6, outcome: 'success' })); shots.push(Object.assign({}, look)); }

  const image = { width: 500, height: 500 };
  for (const state of shots) {
    for (const art of [{ lids: image, shut: image }, { lids: null, shut: null }, {}]) {
      for (const o of [{ quality: 1, calm: false, ghost: true }, { quality: 0.42, calm: true }, { shrink: 0.4 }]) {
        const { ctx, log } = fakeCanvas();
        const at = Object.assign({ x: 333, y: 187 }, o);
        E.draw(ctx, state, art, at);
        E.drawOrbs(ctx, state, ORBS, Object.assign({ next: 0, hit: true }, at));
        E.drawOrbs(ctx, state, ORBS, Object.assign({ next: -1, hit: false }, at));
        E.drawShock(ctx, at.x, at.y, state.shock, 700, { width: 667, height: 375, calm: o.calm, fx: 1 });
        E.drawNameCard(ctx, 667, 375, state.card, { calm: o.calm });
        E.drawPips(ctx, 667, 375, { left: state.leftHits, right: state.rightHits, leftRgb: '0,255,255', rightRgb: '255,0,255', popL: state.popL, popR: state.popR });
        E.drawAlarm(ctx, 667, 375, 0.4);
        E.drawRip(ctx, { x: 333, y: 187, length: 0.4, frames: state.frames, calm: o.calm });
        assert.equal(log.save, log.restore, 'every save has its restore');
        assert.equal(log.depth, 0);
      }
    }
  }
  // Things that are over draw nothing at all.
  const { ctx, log } = fakeCanvas();
  E.drawShock(ctx, 0, 0, -1, 700, { width: 667, height: 375 });
  E.drawNameCard(ctx, 667, 375, -1, {});
  E.drawNameCard(ctx, 667, 375, T.cardFrames, {});
  assert.equal(log.calls + log.save, 0);
});

test('his eyeball is cut out of his own art once, and a missing picture is not an error', () => {
  const steps = [];
  const g = new Proxy({}, { get: (t, key) => (key in t ? t[key] : (...args) => { steps.push(key); }), set: (t, key, value) => { t[key] = value; steps.push(`${key}=${value}`); return true; } });
  const doc = { createElement: (tag) => { assert.equal(tag, 'canvas'); return { getContext: () => g }; } };
  const layer = E.lids({ width: 500, height: 500 }, doc);
  assert.equal(layer.width, E.ART);
  assert.equal(layer.height, E.ART);
  assert.ok(steps.indexOf('drawImage') < steps.indexOf('globalCompositeOperation=destination-out'), 'his art goes down first, then the hole');
  assert.ok(steps.indexOf('fill') > steps.indexOf('globalCompositeOperation=destination-out'));
  assert.equal(E.lids(null, doc), null);
  assert.equal(E.lids({ width: 500, height: 500 }, null), null, 'no page, no layer (and no error)');
  assert.equal(E.lids({ width: 500, height: 500 }, { createElement: () => ({ getContext: () => null }) }), null);
});

test('the opening in his lids matches his art', () => {
  // Corner to corner along the middle of the art, closed at both ends.
  assert.deepEqual(E.LID_TOP[0].map(Math.abs), E.LID_TOP.at(-1).map(Math.abs));
  assert.equal(E.LID_TOP[0][1], 0);
  for (const [x, y] of E.LID_TOP) assert.ok(y <= 0 && Math.abs(x) <= 120);
  for (const [x, y] of E.LID_BOTTOM) assert.ok(y >= 0 && Math.abs(x) <= 120);
  // His iris is taller than the opening, as in the art, so the lids always cut across it.
  const tall = Math.max(...E.LID_BOTTOM.map((p) => p[1])) - Math.min(...E.LID_TOP.map((p) => p[1]));
  assert.ok(E.IRIS.r * 2 > tall);
  // At full look the pupil is still between the corners.
  assert.ok(T.lookFar + E.IRIS.r * 0.4 < 116);
  // He is drawn at the proportions of his art: one size, used for width and height.
  assert.equal(E.ART, 500);
  assert.ok(T.size >= 240 && T.size <= 300);
});

// ── How the game is wired to it ──────────────────────────────────────────────
const body = (name) => {
  const from = site.indexOf(`    function ${name}(`);
  assert.ok(from > 0, `${name} exists`);
  return site.slice(from, site.indexOf('\n    function ', from + 10));
};
const FIGHT = ['createOrbitBall', 'setBossEyeState', 'triggerPreBoss', 'updatePreBoss', 'startBossFight', 'finishBossFightWithScore', 'updateBossFight'];

test('the page, the offline cache and the app all load his look before the game', () => {
  const html = read('index.html');
  const worker = read('service-worker.js');
  const gameAt = html.indexOf('<script src="glitchpong-site.js');
  const tag = html.match(/<script src="(glitchpong-eye\.js[^"]*)"/);
  assert.ok(tag, 'index.html loads glitchpong-eye.js');
  assert.ok(html.indexOf(tag[0]) < gameAt, 'before the game itself');
  assert.ok(worker.includes(`"./${tag[1]}"`), `service-worker.js caches ${tag[1]}`);
  const game = html.match(/<script src="(glitchpong-site\.js[^"]*)"/);
  assert.ok(worker.includes(`"./${game[1]}"`), 'service-worker.js caches the same version of the game as the page loads');

  const app = read('ios-app/src/index.html');
  assert.ok(app.includes('<script src="glitchpong-eye.js"></script>'), 'the app page loads it');
  assert.ok(app.indexOf('<script src="glitchpong-eye.js"') < app.indexOf('<script src="glitchpong-site.js"'));
  assert.ok(read('ios-app/build-www.mjs').includes('"glitchpong-eye.js"'), 'build-www.mjs copies it');
  // The two pictures he is still drawn from are named in the game, so the app's build bundles them.
  for (const picture of ['assets/boss_eye_neutral.png', 'assets/straight_eye_blink.png']) assert.ok(site.includes(`"${picture}"`), picture);
});

test('his look is worked out from the fight, right after the fight moves, and with the tell the fight gives', () => {
  assert.match(site, /const EyeLook = typeof GlitchEye !== "undefined" \? GlitchEye : null;/);
  assert.match(site, /\n {8}updateBossFight\(\);\n {8}updateEyeLook\(\);\n/);
  assert.equal(site.match(/updateEyeLook\(\)/g).length, 2, 'defined once, called once');
  const update = body('updateEyeLook');
  // The side he looks at is the fight's own eyeState: the moment his old art used to turn.
  assert.match(update, /const side = bossData\.eyeState;/);
  assert.match(update, /look: side,/);
  assert.match(update, /phase: bossPhase,\s+timer: bossPhaseTimer,/);
  assert.match(update, /if \(eyeLookFor !== bossData\) \{ eyeLook = EyeLook\.create\(\); eyeLookFor = bossData; \}/, 'a new fight starts a new look');
  assert.match(update, /if \(!EyeLook \|\| !bossModeActive \|\| !bossData\) return;/);
});

test('nothing in the fight can read his look, and his look writes nothing in the fight', () => {
  for (const name of FIGHT) {
    assert.doesNotMatch(body(name), /eyeLook|EyeLook|eyeArt|GlitchEye/, `${name} does not know how he looks`);
  }
  // The computer opponent and the scoring never see it either: the names appear only in the drawing.
  const uses = site.split('\n').filter((line) => /\beyeLook\b|\bEyeLook\b/.test(line)).length;
  const drawing = ['updateEyeLook', 'drawBossFight', 'drawPreBoss', 'drawBlackHoleBossCinematic'].reduce((n, name) => n + body(name).split('\n').filter((line) => /\beyeLook\b|\bEyeLook\b/.test(line)).length, 0);
  // Outside those four there are three: the hook-up at the top, the variable, and its reset with the rest of the fight.
  assert.equal(uses - drawing, 3, 'every other use is the hook-up, the declaration and the reset');

  for (const name of ['updateEyeLook', 'drawBossFight']) {
    const text = body(name);
    assert.doesNotMatch(text, /Math\.random/, `${name} rolls no dice`);
    assert.doesNotMatch(text, /\bbossData\.\w+(\.\w+)*\s*[-+*/]?=[^=]/, `${name} changes nothing about him`);
    assert.doesNotMatch(text, /\b(bossPhase|bossPhaseTimer|bossOutcome|bossModeActive|leftY|rightY|leftScore|rightScore|heat|ballX|ballY|vx|vy)\s*[-+*/]?=[^=]/, `${name} changes nothing in play`);
    assert.doesNotMatch(text, /\.(push|splice|pop|shift)\(/, `${name} adds and removes nothing`);
  }
  // The one thing it sets off besides drawing: the buzz and the jolt when his lids burst open.
  const update = body('updateEyeLook');
  assert.match(update, /if \(eyeLook\.arrived\) \{[^}]*haptic\("eyeArrive"\);\s+if \(!calmFlashes\) triggerCameraKick\(0, -6, 0\.05\);\s+\}/);
  assert.doesNotMatch(body('triggerCameraKick'), /Math\.random|ballX|leftY|rightY|bossData/, 'and the jolt moves only the camera');
});

test("the fight's own numbers are the ones it had", () => {
  const fight = body('updateBossFight'), start = body('startBossFight');
  assert.match(start, /bossPhaseTimer = 96;/);                       // the alarm
  assert.match(fight, /bossPhaseTimer = 28;/);                       // the breach
  assert.match(fight, /bossPhaseTimer = 26;/);                       // his lids open
  assert.match(fight, /bossPhaseTimer = 36;/);                       // the first aim
  assert.match(fight, /bossPhaseTimer = 34;/);                       // every aim after
  assert.match(fight, /if \(bossPhaseTimer > 16\) \{/);              // he shows his choice for the last 16 frames
  assert.match(fight, /bossPhaseTimer = 18;/);                       // after a block
  assert.match(site, /function createOrbitBall\(angle, radius = 78\)/);
  assert.equal(T.blocks, 6);
  // What the look is told to expect, so the arrival keeps time with the fight.
  assert.match(source, /const a = part\(96\);/);
  assert.match(source, /const a = part\(28\);/);
  assert.match(source, /const a = part\(26\);/);
  assert.match(source, /const a = part\(46\);/);
});

test('with the file missing he is still drawn, plainly', () => {
  const draw = body('drawBossFight');
  assert.match(draw, /const look = EyeLook && eyeLookFor === bossData \? eyeLook : null;/);
  assert.match(draw, /\} else \{\s+\/\/ No glitchpong-eye\.js on this page/);
  assert.match(draw, /BOSS RETURNS \/\/ BLUE \$\{bossData\.leftHits\}\/3 \/\/ RED \$\{bossData\.rightHits\}\/3/);
  assert.match(body('drawPreBoss'), /\} else if \(bossEyeNeutralReady && eyeAlpha > 0\) \{/);
});

test('his lids bursting open have a buzz of their own in the app', () => {
  const pattern = N.haptics.PATTERNS.eyeArrive;
  assert.equal(typeof pattern, 'function');
  const events = pattern(1);
  assert.ok(events.length >= 2 && events.length <= 8);
  assert.ok(Math.max(...events.map((e) => e.i)) === 1, 'it opens at full strength');
  assert.match(body('updateEyeLook'), /haptic\("eyeArrive"\);/);
});
