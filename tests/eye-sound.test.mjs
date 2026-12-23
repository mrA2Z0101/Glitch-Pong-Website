import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

// How the Eye sounds and what he says (docs/the-eye.md). Two parts:
//   glitchpong-eye-sound.js   the cues, his lines, and the sound itself
//   glitchpong-site.js        his fight, which this must never change
// The rule is the one his look keeps: the sound is worked out FROM the fight,
// once a frame, and nothing in the fight hears it.
const require = createRequire(import.meta.url);
const S = require('../glitchpong-eye-sound.js');
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const source = read('glitchpong-eye-sound.js');
const site = read('glitchpong-site.js');
const T = S.TUNING;
const VOICE_DIR = new URL('../sounds/sfx/eye/', import.meta.url);

// One frame of the fight as the game hands it over.
const frame = (over = {}) => Object.assign({
  phase: 'aim', timer: 30, look: 'neutral', shot: null,
  returns: 0, leftHits: 0, outcome: null, failedSide: null
}, over);
const ME = { survived: 0, lost: 0, left: true, right: false };

// A whole fight, frame by frame, with the game's own timers: the alarm, the
// breach, his lids opening, then aim (the tell for the last 16 frames), the
// throw and the block, six times over. `lose` is the shot that gets through.
function fight(who = ME, { lose = 0, flight = 30, each } = {}) {
  const state = S.create(), heard = [];
  let n = 0, returns = 0, leftHits = 0;
  const tick = (over) => {
    const cues = S.step(state, frame(Object.assign({ returns, leftHits }, over)), who);
    for (const cue of cues) heard.push(Object.assign({ frame: n }, cue));
    if (each) each(state, over, n);
    n += 1;
  };
  const hold = (phase, frames, over) => { for (let t = frames; t > 0; t--) tick(Object.assign({ phase, timer: t }, typeof over === 'function' ? over(t) : over)); };
  hold('alarm', 96);
  hold('center_glitch', 28);
  hold('materialize', 26);
  let ended = false;
  for (let shot = 1; shot <= T.blocks && !ended; shot++) {
    const side = shot % 2 ? 'right' : 'left';
    hold('aim', shot === 1 ? 36 : 34, (t) => ({ look: t > 16 ? 'neutral' : side }));
    for (let f = 0; f < flight; f++) tick({ phase: 'throw', timer: 0, look: side, shot: { x: f } });
    if (shot === lose) {
      hold('outro', 46, { look: side, outcome: 'fail', failedSide: side });
      ended = true;
    } else {
      returns += 1;
      if (side === 'left') leftHits += 1;
      if (returns === T.blocks) { hold('outro', 46, { outcome: 'success' }); ended = true; }
      else hold('resolve', 18);
    }
  }
  return { state, heard, frames: n };
}
const names = (heard) => heard.map((c) => (c.cue === 'say' ? `say:${c.line.id}` : c.cue));

test('his sound uses no dice, no clock and no page', () => {
  // A roll here would shift every later roll in the match, his aim included.
  assert.doesNotMatch(source, /Math\.random/);
  assert.doesNotMatch(source, /Date\.now|performance\.|setTimeout|setInterval|requestAnimationFrame/);
  assert.doesNotMatch(source, /\bwindow\b|\bdocument\b|localStorage|navigator\.|\bfetch\(|new Audio\b/);
});

test('the same fight always sounds the same', () => {
  const a = fight(), b = fight();
  assert.deepEqual(a.heard, b.heard);
  assert.deepEqual(a.state, b.state);
});

test('a fight he is driven out of, start to finish', () => {
  const { heard } = fight();
  assert.deepEqual(names(heard), [
    'ready', 'rip', 'arrive', 'say:see',
    'charge', 'throw', 'hurt',
    'charge', 'throw', 'hurt', 'say:no',
    'charge', 'throw', 'hurt',
    'charge', 'throw', 'hurt', 'say:enough',
    'charge', 'throw', 'hurt',
    'charge', 'throw', 'hurt', 'leave', 'say:impossible'
  ]);
  // The rip is the breach, his lids open 28 frames later, and his first word waits for the sting.
  const at = (name) => heard.find((c) => c.cue === name).frame;
  assert.equal(at('ready'), 0);
  assert.equal(at('rip'), 96);
  assert.equal(at('arrive'), 96 + 28);
  assert.equal(heard.find((c) => c.cue === 'say').after, T.sayAfter);
  // Six blocks, counted the way the fight counts them, each one a step angrier.
  assert.deepEqual(heard.filter((c) => c.cue === 'hurt').map((c) => c.step), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(heard.filter((c) => c.cue === 'charge').map((c) => c.step), [0, 1, 2, 3, 4, 5]);
});

test('the tell: the charge starts on the frame the fight has him look at a side, never sooner', () => {
  let firstSide = -1;
  const { heard } = fight(ME, { each: (state, over, n) => { if (firstSide < 0 && over.phase === 'aim' && over.look !== 'neutral') firstSide = n; } });
  const charges = heard.filter((c) => c.cue === 'charge');
  assert.equal(charges[0].frame, firstSide);
  assert.equal(charges[0].frame, 96 + 28 + 26 + (36 - 16), 'the first aim is 36 frames and he shows his choice for the last 16');
  for (const c of charges) assert.ok(Math.abs(c.seconds - 16 / 60) < 1e-9, 'it climbs for exactly as long as he shows it');
  // ...and from the side he has chosen: right first here, then left, in turn.
  assert.deepEqual(charges.map((c) => Math.sign(c.pan)), [1, -1, 1, -1, 1, -1]);
  assert.deepEqual(heard.filter((c) => c.cue === 'throw').map((c) => Math.sign(c.pan)), [1, -1, 1, -1, 1, -1]);
  for (const c of charges) assert.equal(Math.abs(c.pan), T.pan);

  // While he is still deciding there is nothing to hear but the drone.
  const state = S.create();
  for (let t = 36; t > 16; t--) {
    const cues = S.step(state, frame({ timer: t }), ME).filter((c) => c.cue !== 'ready');
    assert.deepEqual(cues, [], `nothing at ${t} frames to go`);
  }
  assert.deepEqual(S.step(state, frame({ timer: 16, look: 'left' }), ME).map((c) => c.cue), ['charge']);
  // Holding the look does not start it twice, and a look outside the aim is not a tell.
  assert.deepEqual(S.step(state, frame({ timer: 15, look: 'left' }), ME), []);
  assert.deepEqual(S.step(S.create(), frame({ phase: 'resolve', look: 'right' }), ME).map((c) => c.cue), ['ready']);
});

test('a shot gets through: the last word is his, and it knows whose paddle it passed', () => {
  const lost = fight(ME, { lose: 2 });   // the second shot goes left: a person's side
  assert.deepEqual(names(lost.heard).slice(-4), ['charge', 'throw', 'fail', 'say:slow']);
  assert.ok(lost.heard.find((c) => c.cue === 'fail').pan < 0, 'from the side it went through');
  assert.ok(!names(lost.heard).includes('leave'));
  // Past the computer's paddle, he takes it for himself.
  assert.equal(names(fight(ME, { lose: 1 }).heard).pop(), 'say:mine');
  // Two players: both sides are people.
  assert.equal(names(fight({ survived: 0, lost: 0, left: true, right: true }, { lose: 1 }).heard).pop(), 'say:slow');
  // Nobody at the paddles (the computer playing itself).
  assert.equal(names(fight({ survived: 0, lost: 0, left: false, right: false }, { lose: 2 }).heard).pop(), 'say:mine');
  // Lose twice running and he does not repeat himself.
  assert.equal(names(fight({ survived: 0, lost: 1, left: true, right: false }, { lose: 2 }).heard).pop(), 'say:blinked');
});

test('he changes his words once he has been survived 5 and 10 times', () => {
  const first = (survived, lost = 0) => S.pick('arrive', { survived, lost }).id;
  const last = (survived) => S.pick('leave', { survived }).id;
  assert.deepEqual(T.tiers, [5, 10], 'the same counts as the achievements');
  // Arriving: a stranger, then someone he has met, then someone he knows.
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => first(n)), ['see', 'called', 'cabinet', 'see', 'called']);
  assert.deepEqual([5, 6, 7, 9].map((n) => first(n)), ['again', 'remember', 'again', 'again']);
  assert.deepEqual([10, 11, 12, 13, 40].map((n) => first(n)), ['hands', 'afraid', 'again', 'hands', 'hands']);
  // Losing to him does not raise the count, so the line still turns.
  assert.deepEqual([0, 1, 2].map((lost) => first(0, lost)), ['see', 'called', 'cabinet']);
  // Leaving: the 1st, the 5th and the 10th time he is driven off each get the new line.
  assert.equal(last(0), 'impossible');
  assert.equal(last(1), 'back');
  assert.equal(last(4), 'learning');
  assert.equal(last(5), 'back');
  assert.equal(last(9), 'cabinets');
  assert.equal(last(10), 'learning');
  // Two blocks in a fight he answers, and never the last: that one is his exit.
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => (S.pick('block', ME, n) || {}).id), [undefined, 'no', undefined, 'enough', undefined, undefined]);
  // A save with no count yet, or a broken one, is a stranger.
  for (const who of [null, undefined, {}, { survived: NaN }, { survived: -3 }, { survived: '2x' }]) assert.equal(S.pick('arrive', who).id, 'see');
  // Every line in the script exists, and every line is in the script.
  const used = new Set([].concat(...S.SCRIPT.arrive, ...S.SCRIPT.leave, S.SCRIPT.hitMine, S.SCRIPT.hitOther, Object.values(S.SCRIPT.block)));
  assert.deepEqual([...used].sort(), Object.keys(S.LINES).sort());
});

test('every line has its recording, and the fight asks for it before he needs it', () => {
  const onDisk = readdirSync(VOICE_DIR).sort();
  const wanted = Object.values(S.LINES).map((line) => line.file.replace('sounds/sfx/eye/', '')).concat(S.BLEED.replace('sounds/sfx/eye/', '')).sort();
  assert.deepEqual(onDisk, wanted, 'sounds/sfx/eye/ holds exactly his recordings');
  let total = 0;
  for (const line of Object.values(S.LINES)) {
    const size = statSync(new URL(`../${line.file}`, import.meta.url)).size;
    total += size;
    assert.ok(size > 6000 && size < 60000, `${line.file} is a short recording (${size} bytes)`);
    // Named whole, in quotes, so the app's build finds it (ios-app/build-www.mjs reads the scripts for them).
    assert.ok(source.includes(`"${line.file}"`), `${line.file} is named in the module`);
    assert.ok(line.text.length <= 22 && /^[A-Z ?.]+$/.test(line.text), `"${line.text}" fits the court`);
    assert.equal(S.LINES[line.id], line);
  }
  assert.ok(source.includes(`"${S.BLEED}"`));
  total += statSync(new URL(`../${S.BLEED}`, import.meta.url)).size;
  assert.ok(total < 700 * 1024, `all of his sound is under 700 KB (${total} bytes)`);
  assert.ok(read('ios-app/build-www.mjs').includes('"glitchpong-eye-sound.js"'), 'the app build reads this script for its sounds');

  // Whatever he says in a fight was in the list that fight asked for on its first frame.
  for (const survived of [0, 1, 2, 4, 5, 6, 9, 10, 11, 12]) {
    for (const lost of [0, 1]) {
      for (const sides of [{ left: true, right: false }, { left: true, right: true }, { left: false, right: false }]) {
        const who = Object.assign({ survived, lost }, sides);
        assert.ok(S.filesFor(who).length >= 6 && S.filesFor(who).length <= 8);
        for (const lose of [0, 1, 2, 5]) {
          const { heard } = fight(who, { lose });
          const ready = heard[0].files;
          for (const c of heard) if (c.cue === 'say') assert.ok(ready.includes(c.line.file), `${c.line.id} was asked for`);
        }
      }
    }
  }
});

test('how present he is: gathering, there, and gone; and never angrier than six blocks', () => {
  const levels = {};
  const { state } = fight(ME, { each: (s, over, n) => {
    assert.ok(s.level >= 0 && s.level <= 1 && s.rage >= 0 && s.rage <= 1, `in range at frame ${n}`);
    (levels[over.phase] = levels[over.phase] || []).push(s.level);
  } });
  assert.ok(levels.alarm[0] < 0.01 && levels.alarm[95] > 0.3 && levels.alarm[95] <= 0.4, 'he gathers behind the alarm');
  for (let i = 1; i < 96; i++) assert.ok(levels.alarm[i] >= levels.alarm[i - 1]);
  assert.ok(Math.min(...levels.aim) > 0.95, 'all there for the whole fight');
  assert.ok(levels.outro[45] < 0.12, 'and gone with the rip that takes him');
  assert.ok(state.rage > 0.9);
  assert.equal(state.here, true);
  // A shot through, and he stays.
  const lost = {};
  fight(ME, { lose: 1, each: (s, over) => { (lost[over.phase] = lost[over.phase] || []).push(s.level); } });
  assert.ok(Math.min(...lost.outro) > 0.95);
  // His lids have not opened until they have.
  const early = S.create();
  S.step(early, frame({ phase: 'alarm', timer: 96 }), ME);
  assert.equal(early.here, false);
  S.step(early, frame({ phase: 'center_glitch', timer: 28 }), ME);
  assert.equal(early.here, false);
  S.step(early, frame({ phase: 'materialize', timer: 26 }), ME);
  assert.equal(early.here, true);
});

// ── The sound itself, on a stand-in for the browser's audio ─────────────────
function fakeAudio({ panner = true, squash = true } = {}) {
  const log = { nodes: [], started: [], values: [] };
  let now = 10;
  const param = (name, owner) => {
    const p = { value: 0 };
    const check = (value, time, method) => {
      assert.ok(Number.isFinite(value), `${owner}.${name} ${method} gets a number`);
      assert.ok(Number.isFinite(time) && time >= now - 1e-9, `${owner}.${name} ${method} is not scheduled in the past`);
      if (method === 'exponentialRampToValueAtTime') assert.ok(value > 0, 'an exponential ramp cannot reach zero');
      log.values.push({ owner, name, method, value, time });
    };
    for (const method of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime']) p[method] = (value, time) => check(value, time, method);
    p.setTargetAtTime = (value, time, constant) => { check(value, time, 'setTargetAtTime'); assert.ok(constant > 0); };
    return p;
  };
  const node = (kind, params = []) => {
    const n = { kind, to: [], connect(other) { assert.ok(other, `${kind} connects to something`); n.to.push(other); return other; } };
    for (const name of params) n[name] = param(name, kind);
    log.nodes.push(n);
    return n;
  };
  const source = (kind, params) => {
    const n = node(kind, params);
    n.start = (at) => { assert.ok(Number.isFinite(at) && at >= now - 1e-9); n.startedAt = at; log.started.push(n); };
    n.stop = (at) => { assert.ok(at === undefined || Number.isFinite(at)); if (n.startedAt === undefined) throw new Error('stopped before it started'); n.stoppedAt = at === undefined ? now : at; };
    return n;
  };
  const ac = {
    sampleRate: 8000,
    destination: { kind: 'destination' },
    get currentTime() { return now; },
    advance(seconds) { now += seconds; },
    createGain: () => node('gain', ['gain']),
    createOscillator: () => source('osc', ['frequency']),
    createBufferSource: () => source('buffer', []),
    createBiquadFilter: () => node('filter', ['frequency', 'Q']),
    createBuffer: (channels, length, rate) => { const data = new Float32Array(length); return { duration: length / rate, getChannelData: () => data }; }
  };
  if (panner) ac.createStereoPanner = () => node('panner', ['pan']);
  if (squash) ac.createDynamicsCompressor = () => node('squash', ['threshold', 'knee', 'ratio', 'attack', 'release']);
  return { ac, log };
}
// Everything a node leads to, down to the speakers.
const reaches = (node, target, seen = new Set()) => node === target || (node.to || []).some((next) => !seen.has(next) && (seen.add(next), reaches(next, target, seen)));

test('every sound he makes is scheduled, ends, and reaches the speakers through his own limiter', () => {
  for (const shape of [{}, { panner: false }, { squash: false }, { panner: false, squash: false }]) {
    const { ac, log } = fakeAudio(shape);
    const rig = S.open(ac);
    assert.equal(rig.out.gain.value, T.bus);
    assert.equal(rig.voice.gain.value, T.voice);
    const { heard } = fight(ME);
    const lost = fight(ME, { lose: 2 }).heard;
    for (const cue of heard.concat(lost.filter((c) => c.cue === 'fail'))) {
      const made = S.play(rig, cue);
      assert.equal(made, cue.cue !== 'ready' && cue.cue !== 'say', `${cue.cue}`);
      ac.advance(0.3);
    }
    // One-shots: every source that starts has its stop booked, within two seconds.
    assert.ok(log.started.length > 60, `${log.started.length} sources`);
    for (const src of log.started) {
      assert.ok(src.stoppedAt > src.startedAt && src.stoppedAt - src.startedAt < 2, `${src.kind} stops`);
      assert.ok(reaches(src, ac.destination), `${src.kind} reaches the speakers`);
      if (shape.squash !== false) assert.ok(reaches(src, log.nodes.find((n) => n.kind === 'squash')), 'through the limiter');
    }
    for (const n of log.nodes) if (n.kind === 'panner') assert.ok(Math.abs(n.pan.value) <= 1 && n.pan.value !== 0);
    assert.equal(log.nodes.some((n) => n.kind === 'panner'), shape.panner !== false, 'no panner where the browser has none');
    // Nothing in his effects is asked to be louder than the sting.
    for (const v of log.values) if (v.owner === 'gain' && v.name === 'gain') assert.ok(v.value <= 0.6 + 1e-9, `a gain of ${v.value}`);
  }
  // The noise is the same noise every time, and it is noise.
  const a = fakeAudio(), b = fakeAudio();
  const ra = S.open(a.ac), rb = S.open(b.ac);
  S.play(ra, { cue: 'rip' }); S.play(rb, { cue: 'rip' });
  const da = ra.noise.getChannelData(0), db = rb.noise.getChannelData(0);
  assert.deepEqual(da, db);
  let low = 1, high = -1, sum = 0;
  for (const x of da) { low = Math.min(low, x); high = Math.max(high, x); sum += x; }
  assert.ok(low < -0.95 && low >= -1 && high > 0.95 && high <= 1 && Math.abs(sum / da.length) < 0.05);
});

test('his drone follows him: silent until he gathers, harsher with rage, gone when he is', () => {
  const { ac, log } = fakeAudio();
  const rig = S.open(ac);
  S.hold(rig, 0, 0);
  assert.equal(rig.drone, null, 'nothing before there is anything of him');
  S.hold(rig, 0.3, 0);
  assert.ok(rig.drone);
  assert.equal(rig.drone.oscs.length, 4);
  const last = (owner, name) => log.values.filter((v) => v.owner === owner && v.name === name && v.method === 'setTargetAtTime').pop().value;
  const loudAt = (level, rage) => { log.values.length = 0; S.hold(rig, level, rage); return log.values.find((v) => v.owner === 'gain' && v.method === 'setTargetAtTime').value; };
  assert.ok(Math.abs(loudAt(1, 0) - T.drone[0]) < 1e-9);
  assert.ok(Math.abs(loudAt(1, 1) - T.drone[1]) < 1e-9);
  assert.ok(last('filter', 'frequency') > 1000, 'rage opens it up');
  assert.equal(loudAt(0, 1), 0);
  assert.ok(Math.abs(loudAt(5, 9) - T.drone[1]) < 1e-9, 'out-of-range numbers are held to the range');
  assert.ok(T.drone[1] < 0.1, 'it sits well under his voice');
  S.hold(rig, 0.5, 0.5);
  assert.equal(log.started.filter((n) => n.kind === 'osc').length, 5, 'one drone, however often it is held: four notes and the throb');

  // The Lair's music: silent until held up, once only, and stopped by the music switch.
  const lair = { duration: 22 };
  S.bleed(rig, null);
  assert.equal(rig.bleed, null);
  S.bleed(rig, lair);
  const src = rig.bleed.src;
  S.bleed(rig, lair);
  assert.equal(rig.bleed.src, src);
  log.values.length = 0;
  S.hold(rig, 1, 1);
  const up = log.values.filter((v) => v.method === 'setTargetAtTime').map((v) => v.value);
  assert.ok(up.some((v) => Math.abs(v - T.bleed) < 1e-9), 'at full rage it is at its level');
  rig.lair = true;
  S.unbleed(rig);
  assert.equal(rig.bleed, null);
  assert.equal(rig.lair, false, 'and it can be asked for again');
  assert.ok(src.stoppedAt > ac.currentTime);
  S.unbleed(rig);   // twice is not an error

  // The fight ends: everything of his stops, but a line he has begun is finished.
  S.bleed(rig, lair);
  const line = { duration: 1.4 };
  S.speak(rig, line);
  S.speak(rig, null);
  assert.equal(rig.speaking.length, 1);
  const spoken = rig.speaking[0];
  assert.ok(reaches(spoken, rig.voice) && !reaches(spoken, rig.out), 'his voice does not go through the bus that fades');
  S.close(rig, 0.5, false);
  assert.equal(rig.closed, true);
  for (const osc of rig.drone.oscs.concat(rig.drone.throb, rig.bleed.src)) assert.ok(osc.stoppedAt >= ac.currentTime + 0.5, 'the drone and the Lair stop after the fade');
  assert.equal(spoken.stoppedAt, undefined, 'the line plays out');
  // Closed is closed.
  const before = log.nodes.length;
  assert.equal(S.play(rig, { cue: 'arrive' }), false);
  S.hold(rig, 1, 1); S.speak(rig, line); S.bleed(rig, lair); S.close(rig, 1, true);
  assert.equal(log.nodes.length, before);
  assert.equal(spoken.stoppedAt, undefined);

  // Sound switched off, or the tab hidden: the line is cut too.
  const second = fakeAudio(), rig2 = S.open(second.ac);
  S.speak(rig2, line);
  S.close(rig2, 0, true);
  assert.ok(rig2.speaking[0].stoppedAt <= second.ac.currentTime + 0.1);
});

// ── His words on the court ──────────────────────────────────────────────────
function fakeCanvas() {
  const log = { save: 0, restore: 0, depth: 0, text: [], rects: [] };
  const paint = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'save') return () => { log.save += 1; log.depth += 1; };
      if (key === 'restore') return () => { log.restore += 1; log.depth -= 1; assert.ok(log.depth >= 0); };
      if (/^create.*Gradient$/.test(key)) return () => paint;
      if (key === 'fillText') return (text, x, y) => { assert.ok(Number.isFinite(x) && Number.isFinite(y)); log.text.push({ text, x, y, font: target.font, style: target.fillStyle }); };
      if (key === 'fillRect') return (x, y, w, h) => { log.rects.push({ x, y, w, h }); };
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; }
  });
  return { ctx, log };
}

test('his words are on the court for every line, sound or no sound', () => {
  for (const [width, height] of [[667, 375], [844, 390], [1280, 720], [320, 568]]) {
    for (const line of Object.values(S.LINES)) {
      for (const calm of [false, true]) {
        for (let f = 0; f < T.captionFrames; f += 7) {
          const { ctx, log } = fakeCanvas();
          S.drawCaption(ctx, width, height, line.text, f, { calm });
          assert.equal(log.save, 1);
          assert.equal(log.depth, 0, 'the canvas is left as it was found');
          assert.equal(log.text.length, 3, 'two ghosts and the words');
          const words = log.text[2];
          assert.equal(words.x, width / 2);
          // Below him and above the row of blocks (height - 30), clear of the paddles' ends.
          assert.ok(words.y > height * 0.6 && words.y < height - 50, `at ${words.y} of ${height}`);
          assert.ok(line.text.startsWith(words.text) && words.text.length > 0);
          if (calm || f >= 12) assert.equal(words.text, line.text, 'whole once it has typed on');
          const size = Number(words.font.match(/(\d+)px/)[1]);
          assert.ok(size >= 9 && size <= 26);
          if (width > height) assert.ok(size >= 13, 'full size on a court wider than it is tall');
          // Monospace is 0.6 of its size a letter: the longest line still fits between the paddles.
          assert.ok(line.text.length * size * 0.62 < width * 0.72, `"${line.text}" fits a ${width} court`);
          assert.equal(log.rects.length, 1);
        }
      }
    }
  }
  // With reduced motion the words do not slip or type.
  const still = fakeCanvas(), moving = fakeCanvas();
  S.drawCaption(still.ctx, 667, 375, 'I SEE YOU.', 2, { calm: true });
  S.drawCaption(moving.ctx, 667, 375, 'I SEE YOU.', 2, {});
  assert.equal(still.log.text[0].text, 'I SEE YOU.');
  assert.ok(moving.log.text[0].text.length < 'I SEE YOU.'.length);
  assert.equal(still.log.text[0].x + still.log.text[1].x, 667, 'the ghosts sit either side, evenly');
  // Nothing to say draws nothing.
  for (const [text, frames] of [['', 5], ['NO.', -1], ['NO.', T.captionFrames], [null, 0]]) {
    const { ctx, log } = fakeCanvas();
    S.drawCaption(ctx, 667, 375, text, frames, {});
    assert.equal(log.save + log.text.length + log.rects.length, 0);
  }
  // It fades out at the end: the last frame is all but gone.
  const end = fakeCanvas();
  S.drawCaption(end.ctx, 667, 375, 'NO.', T.captionFrames - 1, {});
  assert.ok(Number(end.log.text[2].style.match(/,([\d.]+)\)$/)[1]) < 0.1);
});

// ── How the game uses it ────────────────────────────────────────────────────
const body = (name) => {
  const from = site.indexOf(`    function ${name}(`);
  assert.ok(from > 0, `${name} exists`);
  return site.slice(from, site.indexOf('\n    function ', from + 10));
};
const inner = (name) => {
  const from = site.indexOf(`      function ${name}(`);
  assert.ok(from > 0, `${name} exists`);
  return site.slice(from, site.indexOf('\n      }\n', from) + 9);
};
const FIGHT = ['createOrbitBall', 'setBossEyeState', 'triggerPreBoss', 'updatePreBoss', 'startBossFight', 'finishBossFightWithScore', 'updateBossFight'];

test('the page, the offline cache and the app all load his sound before the game', () => {
  const html = read('index.html');
  const worker = read('service-worker.js');
  const gameAt = html.indexOf('<script src="glitchpong-site.js');
  const tag = html.match(/<script src="(glitchpong-eye-sound\.js[^"]*)"/);
  assert.ok(tag, 'index.html loads glitchpong-eye-sound.js');
  assert.ok(html.indexOf(tag[0]) < gameAt, 'before the game itself');
  assert.ok(worker.includes(`"./${tag[1]}"`), `service-worker.js caches ${tag[1]}`);
  const game = html.match(/<script src="(glitchpong-site\.js[^"]*)"/);
  assert.ok(worker.includes(`"./${game[1]}"`), 'service-worker.js caches the same version of the game as the page loads');

  const app = read('ios-app/src/index.html');
  assert.ok(app.includes('<script src="glitchpong-eye-sound.js"></script>'), 'the app page loads it');
  assert.ok(app.indexOf('<script src="glitchpong-eye-sound.js"') < app.indexOf('<script src="glitchpong-site.js"'));
  // With the file missing the game still runs, silently.
  assert.match(site, /const EyeSound = typeof GlitchEyeSound !== "undefined" \? GlitchEyeSound : null;/);
  assert.match(body('updateEyeSound'), /if \(!EyeSound \|\| !bossModeActive \|\| !bossData\) return;/);
  assert.match(body('drawEyeWords'), /if \(!EyeSound\) return;/);
  assert.match(inner('eyeSound'), /if \(!EyeSound\) return;/);
});

test('his sound is worked out from the fight, right after his look, with the tell the fight gives', () => {
  assert.match(site, /\n {8}updateBossFight\(\);\n {8}updateEyeLook\(\);\n {8}updateEyeSound\(\);\n/);
  assert.equal(site.match(/updateEyeSound\(\)/g).length, 2, 'defined once, called once');
  assert.match(site, /\n {6}drawBossFight\(\);\n {6}drawEyeWords\(\);\n/);
  assert.equal(site.match(/drawEyeWords\(\)/g).length, 2, 'defined once, called once');
  const update = body('updateEyeSound');
  // The side the charge comes from is the fight's own eyeState: the moment his eye turns.
  assert.match(update, /look: bossData\.eyeState,/);
  assert.match(update, /phase: bossPhase,\s+timer: bossPhaseTimer,/);
  assert.match(update, /shot: bossData\.projectile,/);
  assert.match(update, /returns: bossData\.successfulReturns,/);
  assert.match(update, /if \(eyeVoiceFor !== bossData\) \{ eyeVoice = EyeSound\.create\(\); eyeVoiceFor = bossData; \}/, 'a new fight starts a new sound');
  // What he knows of the player is the save's own count, and which paddles people hold.
  assert.match(update, /survived: GlitchProgression\.data\.bossSurvivals,/);
  assert.match(update, /left: mySide\("left"\),\s+right: mySide\("right"\)/);
  // The module's numbers are the fight's.
  const fightCode = body('updateBossFight'), start = body('startBossFight');
  assert.match(start, /bossPhaseTimer = 96;/);
  assert.match(fightCode, /bossPhaseTimer = 28;/);
  assert.match(fightCode, /if \(bossPhaseTimer > 16\) \{/);
  assert.match(fightCode, /successfulReturns >= 6/);
  assert.equal(T.blocks, 6);
  assert.match(source, /s\.timer \/ 96/);
  assert.match(source, /s\.timer \/ 28/);
  assert.match(source, /s\.timer \/ 46/);
});

test('nothing in the fight can hear him, and his sound writes nothing in the fight', () => {
  const mine = /eyeVoice|EyeSound|eyeSaid|eyeLostRun|GlitchEyeSound|eyeRig|pongAudio\.eye/;
  for (const name of FIGHT) assert.doesNotMatch(body(name), mine, `${name} does not know how he sounds`);
  for (const name of ['updateEyeLook', 'drawBossFight']) assert.doesNotMatch(body(name), mine, `${name} is his look, not his sound`);
  // His sound does not read his look either: both come from the fight, side by side.
  for (const name of ['updateEyeSound', 'drawEyeWords']) {
    const text = body(name);
    assert.doesNotMatch(text, /\beyeLook\b|\bEyeLook\b|eyeArt/, `${name} does not read his look`);
    assert.doesNotMatch(text, /Math\.random/, `${name} rolls no dice`);
    assert.doesNotMatch(text, /\bbossData\.\w+(\.\w+)*\s*[-+*/]?=[^=]/, `${name} changes nothing about him`);
    assert.doesNotMatch(text, /\b(bossPhase|bossPhaseTimer|bossOutcome|bossModeActive|bossData|leftY|rightY|leftScore|rightScore|heat|ballX|ballY|vx|vy|isPaused|roundFrozen)\s*[-+*/]?=[^=]/, `${name} changes nothing in play`);
    assert.doesNotMatch(text, /\.(push|splice|pop|shift)\(/, `${name} adds and removes nothing`);
    // The only things it sets are its own.
    const set = [...text.matchAll(/(?:^|[\s;{(])([A-Za-z_$][\w$.]*)\s*(?:[-+*/]?=)(?!=)/gm)].map((m) => m[1]).filter((n) => !/^(const|let)$/.test(n));
    for (const target of set) assert.match(target, /^(eyeVoice|eyeVoiceFor|eyeSaid\.text|eyeSaid\.frames|eyeLostRun|cues|waiting)$/, `${name} sets ${target}`);
  }
  // The audio side reads no match state at all, and only the audio system's own switches.
  const audio = inner('eyeSound') + inner('eyeClose') + inner('eyeLoad');
  assert.doesNotMatch(audio, /Math\.random|bossData|bossPhase|leftY|rightY|ballX|ballY|leftScore|rightScore|\bheat\b/);
  // Every name outside those functions: the hook-up, the four variables, the reset, and the audio system's own doors.
  const lines = site.split('\n').filter((line) => /\beyeVoice\b|\beyeVoiceFor\b|\beyeSaid\b|\beyeLostRun\b/.test(line));
  const inside = ['updateEyeSound', 'drawEyeWords'].reduce((n, name) => n + body(name).split('\n').filter((line) => /\beyeVoice\b|\beyeVoiceFor\b|\beyeSaid\b|\beyeLostRun\b/.test(line)).length, 0);
  assert.equal(lines.length - inside, 7, 'four declarations and three lines of reset');
});

test('his sound obeys the switches: SFX off, a hidden tab and a stopped match all silence him', () => {
  const sound = inner('eyeSound');
  // SFX off or the tab hidden: nothing new is made, and what was playing is cut, his voice too.
  assert.match(sound, /if \(!sfxEnabled \|\| visibilitySuspended\) \{ eyeClose\(0\.1, true\); return; \}/);
  // No sound before the browser allows it (a context still suspended is left alone).
  assert.match(sound, /if \(!ac \|\| ac\.state !== "running"\) return;/);
  // The Lair's music follows the music switch, is skipped where it would fight the arena's own track, and on a low battery.
  assert.match(sound, /const lair = musicEnabled && !lean && currentArenaId !== "lair" && arenaRules\.id !== "beat";/);
  assert.match(sound, /if \(!lair\) EyeSound\.unbleed\(rig\);/);
  assert.match(sound, /EyeSound\.hold\(rig, lean \? 0 : state\.level, state\.rage\);/, 'on a low battery the drone is dropped; his voice and effects stay');
  // A line that arrives too late is not said: his words are on the court.
  assert.match(sound, /if \(eyeRig === rig && sfxEnabled && late < 0\.6\) EyeSound\.speak\(/);
  // The doors out: every way the game stops sound stops his.
  assert.match(site, /stopNexusHum\(\);\n {8}eyeClose\(0, true\);\n {8}currentMusic = null;/, 'stopAll');
  assert.match(site, /transientAudios\.clear\(\);\n {8}eyeClose\(0\.05, true\);/, 'the tab is hidden');
  assert.match(site, /activeSfxSources\.clear\(\);\n {12}eyeClose\(0, true\);/, 'SFX switched off');
  assert.match(site, /eyeGone\(\) \{ eyeClose\(0\.5, false\); \}/, 'the fight ends: a fade, and the line plays out');
  // His recordings load the way the game's other sounds do, and a failed download is forgotten so it can be tried again.
  const load = inner('eyeLoad');
  assert.match(load, /fetch\(soundUrl\(file\)\)/);
  assert.match(load, /if \(!response\.ok\) throw/);
  assert.match(load, /\.catch\(\(error\) => \{ eyeFiles\.delete\(file\); throw error; \}\)/);
  // A new match starts with nothing of him left over.
  assert.match(body('resetGlitchState'), /eyeVoice = null;\s+eyeVoiceFor = null;\s+eyeSaid\.frames = -1;\s+pongAudio\.eyeGone\(\);/);
  // Paused, the drone waits and the words hold.
  const words = body('drawEyeWords');
  assert.match(words, /const waiting = isPaused \|\| adminFrozen\(\);/);
  assert.match(words, /if \(!waiting\) eyeSaid\.frames = /);
  assert.match(words, /\{ calm: calmFlashes \}/, 'reduced motion reaches his words');
});
