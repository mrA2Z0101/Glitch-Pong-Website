"use strict";

// THE EYE — how the boss sounds, and what he says.
//
// glitchpong-site.js runs his fight and glitchpong-eye.js is how he looks.
// This file is what the player hears of him. Once a frame it reads the fight
// (step) and answers with cues: the sounds that start on this frame and the
// line he speaks, if any. The game plays them.
//
//   the drone       under him the whole time he is out, harsher with every block
//   the rip         the court tearing in the frames before his lids open
//   the sting       his lids bursting open, and his first words after it
//   the charge      a whine that climbs while he shows his choice, on that side
//   the hurt        a shot blocked; twice in a fight he answers it out loud
//   the way out     driven off, or a shot through and the last word is his
//   the Lair        its music, muffled, bleeding in under him
//
// His effects are made here from oscillators and noise. His voice is sixteen
// recordings in sounds/sfx/eye/, and each line is also drawn on the court
// (drawCaption), so it is there with the sound off.
//
// Sound only. Nothing here may change the fight: no dice and no clock of its
// own, and the charge never starts before the frame the fight has him look at
// a side, so the tell a player hears is the tell a player sees. No page
// either, so tests/eye-sound.test.mjs runs it under Node. See docs/the-eye.md.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GlitchEyeSound = api;
})(typeof self !== "undefined" ? self : this, function () {
  const TUNING = {
    blocks: 6,              // blocks that see him off: the fight's own number
    tiers: [5, 10],         // fights survived before he knows you, and before he knows you well
    sayAfter: 0.3,          // seconds between his lids opening and his first word
    captionFrames: 120,     // how long his words stay on the court
    bus: 0.85,              // everything he makes but his voice
    voice: 0.9,             // his voice
    drone: [0.026, 0.06],   // his drone: calm, and at full rage
    droneHz: 55,            // its lowest note
    bleed: 0.34,            // the Lair's music under him, at full rage
    whineHz: 520,           // where the charge starts; it ends three times higher
    pan: 0.7,               // how far to a side the charge and the shot sit
    duck: 0.5               // how far the match's music steps back while he is out
  };

  // ════════════════════════════════════════════════════════════
  // WHAT HE SAYS
  // ════════════════════════════════════════════════════════════
  const LINES = {
    see:        { text: "I SEE YOU.",             file: "sounds/sfx/eye/i-see-you.mp3" },
    called:     { text: "YOU CALLED ME.",         file: "sounds/sfx/eye/you-called-me.mp3" },
    cabinet:    { text: "THIS CABINET IS MINE.",  file: "sounds/sfx/eye/this-cabinet-is-mine.mp3" },
    again:      { text: "YOU AGAIN.",             file: "sounds/sfx/eye/you-again.mp3" },
    remember:   { text: "I REMEMBER YOU.",        file: "sounds/sfx/eye/i-remember-you.mp3" },
    hands:      { text: "I KNOW YOUR HANDS.",     file: "sounds/sfx/eye/i-know-your-hands.mp3" },
    afraid:     { text: "STILL NOT AFRAID?",      file: "sounds/sfx/eye/still-not-afraid.mp3" },
    no:         { text: "NO.",                    file: "sounds/sfx/eye/no.mp3" },
    enough:     { text: "ENOUGH.",                file: "sounds/sfx/eye/enough.mp3" },
    impossible: { text: "IMPOSSIBLE.",            file: "sounds/sfx/eye/impossible.mp3" },
    blinked:    { text: "YOU BLINKED.",           file: "sounds/sfx/eye/you-blinked.mp3" },
    slow:       { text: "TOO SLOW.",              file: "sounds/sfx/eye/too-slow.mp3" },
    mine:       { text: "MINE.",                  file: "sounds/sfx/eye/mine.mp3" },
    back:       { text: "I WILL RETURN.",         file: "sounds/sfx/eye/i-will-return.mp3" },
    learning:   { text: "YOU ARE LEARNING.",      file: "sounds/sfx/eye/you-are-learning.mp3" },
    cabinets:   { text: "I HAVE OTHER CABINETS.", file: "sounds/sfx/eye/i-have-other-cabinets.mp3" }
  };
  for (const id of Object.keys(LINES)) LINES[id].id = id;
  // Twenty seconds of the Lair's own track, muffled.
  const BLEED = "sounds/sfx/eye/lair-bleed.mp3";

  const SCRIPT = {
    // His first words, by how often he has been survived: under 5, 5 to 9, 10 and on.
    arrive: [["see", "called", "cabinet"], ["again", "remember"], ["hands", "afraid", "again"]],
    // The blocks he answers out loud.
    block: { 2: "no", 4: "enough" },
    // A shot got through: the player's own side, or the other one.
    hitMine: ["slow", "blinked"],
    hitOther: ["mine"],
    // Driven off, by how often that now makes: under 5, 5 to 9, 10 and on.
    leave: [["impossible", "back"], ["learning", "back"], ["cabinets", "learning"]]
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const count = (n) => Math.max(0, Math.floor(Number(n) || 0));
  const tierOf = (n) => (n >= TUNING.tiers[1] ? 2 : n >= TUNING.tiers[0] ? 1 : 0);
  const tierStart = (tier) => (tier === 0 ? 0 : TUNING.tiers[tier - 1]);
  const turn = (list, n) => list[((n % list.length) + list.length) % list.length];
  // The same jitter for the same frame, every time. Not a dice roll.
  const noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  // Which line he says. `when` is "arrive", "block", "hit" or "leave".
  // `who` is what he knows of the player:
  //   survived   fights survived, ever (the save's own count)
  //   lost       fights in a row, since the page opened, that a shot got through
  //   mine       for "hit": true when the shot got past a person, not the computer
  // `n` is the block, for "block". The first fight at 5 and at 10 survived
  // always opens with the new line, and losing turns to the next one.
  function pick(when, who, n) {
    const survived = count(who && who.survived), lost = count(who && who.lost);
    let id = null;
    if (when === "arrive") {
      const tier = tierOf(survived);
      id = turn(SCRIPT.arrive[tier], survived - tierStart(tier) + lost);
    } else if (when === "block") {
      id = SCRIPT.block[n] || null;
    } else if (when === "hit") {
      id = who && who.mine ? turn(SCRIPT.hitMine, lost) : SCRIPT.hitOther[0];
    } else if (when === "leave") {
      const after = survived + 1, tier = tierOf(after);
      id = turn(SCRIPT.leave[tier], after - Math.max(1, tierStart(tier)));
    }
    return id ? LINES[id] : null;
  }

  // Every recording one fight could need, so the game can fetch them before he speaks.
  function filesFor(who) {
    const lines = [pick("arrive", who), pick("leave", who), pick("hit", Object.assign({}, who, { mine: true })), pick("hit", Object.assign({}, who, { mine: false }))];
    for (const block of Object.keys(SCRIPT.block)) lines.push(pick("block", who, Number(block)));
    const files = [];
    for (const line of lines) if (line && files.indexOf(line.file) < 0) files.push(line.file);
    return files;
  }

  // ════════════════════════════════════════════════════════════
  // THE CUES — numbers and names only
  // ════════════════════════════════════════════════════════════
  function create() {
    return {
      frames: 0,
      phase: null, returns: 0, leftHits: 0, hadShot: false,
      locked: false,      // he is showing his choice
      side: 0,            // the side he last chose: -1 left, 1 right
      here: false,        // his lids have opened
      level: 0,           // how present he is, 0 to 1: the drone follows it
      rage: 0,            // 0 calm, 1 at his last shot
      cues: []
    };
  }

  function say(cues, line, after) {
    if (line) cues.push({ cue: "say", line, after });
  }

  // `s` is the fight as it stands this frame, as his look is given it:
  //   phase      "alarm", "center_glitch", "materialize", "aim", "throw", "resolve" or "outro"
  //   timer      frames left in that phase
  //   look       "neutral", "left" or "right": where the fight has him looking
  //   shot       null, or anything at all while a shot is in the air
  //   returns, leftHits   blocks so far
  //   outcome    null, "success" (he was survived) or "fail"; failedSide is who let a shot through
  // `who` is as for pick(), with left and right: true for a side a person holds.
  // Returns this frame's cues, each { cue, ... }:
  //   ready    files: the recordings this fight may need
  //   rip, arrive, leave                 no more to say about them
  //   charge   pan, seconds (how long until he throws), step (blocks so far)
  //   throw, hurt, fail                  pan, and step where it matters
  //   say      line ({ id, text, file }), after (seconds to wait)
  function step(state, s, who) {
    const T = TUNING, cues = state.cues;
    cues.length = 0;
    state.frames += 1;
    const side = s.look === "left" ? -1 : s.look === "right" ? 1 : 0;
    if (side) state.side = side;
    if (state.frames === 1) cues.push({ cue: "ready", files: filesFor(who) });

    const entered = s.phase !== state.phase;
    if (entered && s.phase === "center_glitch") cues.push({ cue: "rip" });
    if (entered && s.phase === "materialize") {
      cues.push({ cue: "arrive" });
      say(cues, pick("arrive", who), T.sayAfter);
    }
    // The tell. This is the first frame the fight has him look at a side, and
    // the charge starts on it: never a frame sooner.
    const locked = s.phase === "aim" && side !== 0;
    if (locked && !state.locked) cues.push({ cue: "charge", pan: side * T.pan, seconds: Math.max(1, s.timer) / 60, step: s.returns });
    if (s.shot && !state.hadShot) cues.push({ cue: "throw", pan: state.side * T.pan, step: s.returns });
    if (s.returns > state.returns) {
      cues.push({ cue: "hurt", pan: (s.leftHits > state.leftHits ? -1 : 1) * T.pan * 0.5, step: s.returns });
      if (s.returns < T.blocks) say(cues, pick("block", who, s.returns), 0.05);
    }
    if (entered && s.phase === "outro") {
      if (s.outcome === "fail") {
        const left = s.failedSide === "left";
        cues.push({ cue: "fail", pan: (left ? -1 : 1) * T.pan });
        say(cues, pick("hit", Object.assign({}, who, { mine: !!(who && (left ? who.left : who.right)) })), 0.12);
      } else {
        cues.push({ cue: "leave" });
        say(cues, pick("leave", who), 0.05);
      }
    }
    state.phase = s.phase;
    state.returns = s.returns;
    state.leftHits = s.leftHits;
    state.hadShot = !!s.shot;
    state.locked = locked;
    state.here = s.phase !== "alarm" && s.phase !== "center_glitch";

    // How present he is: gathering behind the alarm, all there once his lids
    // open, and gone with the rip that takes him. A shot through, and he stays.
    let level = 1;
    if (s.phase === "alarm") level = 0.4 * (1 - clamp(s.timer / 96, 0, 1));
    else if (s.phase === "center_glitch") level = 0.4 + 0.3 * (1 - clamp(s.timer / 28, 0, 1));
    else if (s.phase === "outro" && s.outcome !== "fail") level = clamp(s.timer / 46, 0, 1);
    state.level += (level - state.level) * 0.25;
    state.rage += (clamp(s.returns / T.blocks, 0, 1) - state.rage) * 0.07;
    return cues;
  }

  // ════════════════════════════════════════════════════════════
  // THE SOUND — everything below needs an AudioContext
  // ════════════════════════════════════════════════════════════
  const soon = (ac, at) => (at == null ? ac.currentTime + 0.012 : at);
  const semis = (n) => Math.pow(2, n / 12);

  // Everything he makes in one fight goes through one of these: his effects
  // through `out`, his voice through `voice`, both through a limiter so that a
  // sting, a line and the drone at once cannot clip.
  function open(ac) {
    const out = ac.createGain(), voice = ac.createGain();
    out.gain.value = TUNING.bus;
    voice.gain.value = TUNING.voice;
    let end = ac.destination;
    if (ac.createDynamicsCompressor) {
      const squash = ac.createDynamicsCompressor();
      squash.threshold.value = -14;
      squash.knee.value = 8;
      squash.ratio.value = 5;
      squash.attack.value = 0.004;
      squash.release.value = 0.16;
      squash.connect(ac.destination);
      end = squash;
    }
    out.connect(end);
    voice.connect(end);
    // `lair` is the game's: true once it has asked for the Lair's music for this rig.
    return { ac, out, voice, drone: null, bleed: null, lair: false, speaking: [], noise: null, closed: false };
  }

  // A second of noise, the same second every time.
  function noiseOf(rig) {
    if (!rig.noise) {
      const ac = rig.ac, buffer = ac.createBuffer(1, Math.floor(ac.sampleRate), ac.sampleRate), data = buffer.getChannelData(0);
      let x = 20483;
      for (let i = 0; i < data.length; i++) { x = (x * 16807) % 2147483647; data[i] = x / 1073741823.5 - 1; }
      rig.noise = buffer;
    }
    return rig.noise;
  }

  // Left or right of the middle.
  function sit(rig, node, pan) {
    if (pan && rig.ac.createStereoPanner) {
      const panner = rig.ac.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      node.connect(panner);
      panner.connect(rig.out);
    } else node.connect(rig.out);
  }

  // Struck and dying away, or (swell) rising to its end and cut off there.
  function envelope(param, o, at, end) {
    param.setValueAtTime(0.0001, at);
    if (o.swell) {
      param.exponentialRampToValueAtTime(o.level, end - 0.012);
      param.exponentialRampToValueAtTime(0.0001, end + 0.03);
    } else {
      param.exponentialRampToValueAtTime(o.level, at + (o.attack || 0.005));
      param.exponentialRampToValueAtTime(0.0001, end);
    }
  }

  // One note: from and to are its pitch, lowpass and lowpassTo dull it.
  function tone(rig, o) {
    const ac = rig.ac, osc = ac.createOscillator(), gain = ac.createGain();
    const at = o.at, end = at + o.length;
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.from, at);
    if (o.to && o.to !== o.from) osc.frequency.exponentialRampToValueAtTime(o.to, at + o.length * (o.swell ? 1 : 0.7));
    envelope(gain.gain, o, at, end);
    if (o.lowpass) {
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(o.lowpass, at);
      if (o.lowpassTo) filter.frequency.exponentialRampToValueAtTime(o.lowpassTo, end);
      osc.connect(filter);
      filter.connect(gain);
    } else osc.connect(gain);
    sit(rig, gain, o.pan);
    osc.start(at);
    osc.stop(end + 0.06);
  }

  // One burst of noise through a filter that can sweep.
  function hiss(rig, o) {
    const ac = rig.ac, src = ac.createBufferSource(), band = ac.createBiquadFilter(), gain = ac.createGain();
    const at = o.at, end = at + o.length;
    src.buffer = noiseOf(rig);
    src.loop = true;
    band.type = o.filter || "bandpass";
    band.frequency.setValueAtTime(o.from, at);
    if (o.to && o.to !== o.from) band.frequency.exponentialRampToValueAtTime(o.to, end);
    band.Q.value = o.q || 0.8;
    envelope(gain.gain, o, at, end);
    src.connect(band);
    band.connect(gain);
    sit(rig, gain, o.pan);
    src.start(at);
    src.stop(end + 0.06);
  }

  const SOUNDS = {
    // The court tearing, through the frames before his lids open.
    rip(rig, at) {
      hiss(rig, { at, length: 0.45, level: 0.32, from: 500, to: 5200, q: 2.4, swell: true });
      tone(rig, { at, length: 0.45, level: 0.06, type: "square", from: 42, to: 230, lowpass: 1900, swell: true });
    },
    // His lids burst open.
    arrive(rig, at) {
      tone(rig, { at, length: 1.1, level: 0.55, from: 120, to: 36 });                       // the weight of him
      tone(rig, { at, length: 0.22, level: 0.45, type: "triangle", from: 240, to: 70 });    // ...and a knock a phone's speaker can carry
      // a chord with a tritone and a minor ninth in it, closing like a lid
      for (const hz of [110, 155.56, 233.08]) tone(rig, { at, length: 1.7, level: 0.12, attack: 0.012, type: "sawtooth", from: hz, lowpass: 2600, lowpassTo: 280 });
      hiss(rig, { at, length: 0.3, level: 0.22, filter: "highpass", from: 2800 });
      hiss(rig, { at, length: 1.2, level: 0.3, filter: "lowpass", from: 180, q: 0.5 });
    },
    // The charge. It climbs for as long as he shows his choice and is cut off
    // by the throw; each block starts it a semitone higher.
    charge(rig, at, c) {
      const hz = TUNING.whineHz * semis(c.step || 0), length = Math.max(0.05, c.seconds || 0.26);
      tone(rig, { at, length, level: 0.2, from: hz, to: hz * 3, swell: true, pan: c.pan });
      tone(rig, { at, length, level: 0.07, type: "triangle", from: hz * 2, to: hz * 6, swell: true, pan: c.pan });
      hiss(rig, { at, length, level: 0.05, from: 3000, to: 7000, q: 3, swell: true, pan: c.pan });
    },
    throw(rig, at, c) {
      tone(rig, { at, length: 0.22, level: 0.15, type: "sawtooth", from: 880, to: 110, lowpass: 2600, pan: c.pan });
      tone(rig, { at, length: 0.16, level: 0.3, from: 150, to: 60, pan: c.pan });
      hiss(rig, { at, length: 0.14, level: 0.22, from: 1300, q: 1.2, pan: c.pan });
    },
    // A shot blocked. It hurts him, and higher each time.
    hurt(rig, at, c) {
      const hz = 196 * semis((c.step || 1) - 1);
      tone(rig, { at, length: 0.34, level: 0.17, type: "sawtooth", from: hz, to: hz * 0.42, lowpass: 1200, pan: c.pan });
      tone(rig, { at, length: 0.34, level: 0.13, type: "sawtooth", from: hz * 1.06, to: hz * 0.4, lowpass: 1200, pan: c.pan });
      tone(rig, { at, length: 0.2, level: 0.07, type: "square", from: hz / 2, to: hz * 0.2, lowpass: 900, pan: c.pan });
      hiss(rig, { at, length: 0.07, level: 0.13, filter: "highpass", from: 5000, pan: c.pan });
    },
    // A shot got through.
    fail(rig, at, c) {
      tone(rig, { at, length: 0.8, level: 0.6, from: 170, to: 30 });
      tone(rig, { at, length: 0.25, level: 0.4, type: "triangle", from: 300, to: 80, pan: c.pan });
      hiss(rig, { at, length: 0.6, level: 0.32, filter: "lowpass", from: 420, q: 0.5 });
      for (const hz of [55, 58.27]) tone(rig, { at: at + 0.05, length: 0.9, level: 0.12, attack: 0.08, type: "sawtooth", from: hz, lowpass: 700 });
    },
    // Survived: he is pulled back through the rip.
    leave(rig, at) {
      hiss(rig, { at, length: 0.7, level: 0.2, from: 4200, to: 180, q: 2 });
      tone(rig, { at, length: 0.7, level: 0.2, from: 220, to: 40 });
    }
  };

  // Plays one cue from step(). "ready" and "say" are the game's to act on (they
  // need files); this answers false for them.
  function play(rig, cue, at) {
    const make = cue && SOUNDS[cue.cue];
    if (!make || rig.closed) return false;
    make(rig, soon(rig.ac, at), cue);
    return true;
  }

  // His drone: two low saws a hair apart, a fifth, and a tritone on top.
  const DRONE = [[1, "sawtooth", 1], [1.007, "sawtooth", 0.8], [1.498, "sawtooth", 0.3], [2.828, "triangle", 0.2]];
  function startDrone(rig, at) {
    const ac = rig.ac, gain = ac.createGain(), filter = ac.createBiquadFilter(), throb = ac.createOscillator(), depth = ac.createGain();
    gain.gain.setValueAtTime(0, at);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, at);
    filter.Q.value = 4;
    const oscs = DRONE.map(([ratio, type, level]) => {
      const osc = ac.createOscillator(), own = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(TUNING.droneHz * ratio, at);
      own.gain.value = level;
      osc.connect(own);
      own.connect(filter);
      osc.start(at);
      return osc;
    });
    throb.frequency.setValueAtTime(0.7, at);
    depth.gain.setValueAtTime(0, at);
    throb.connect(depth);
    depth.connect(gain.gain);
    throb.start(at);
    filter.connect(gain);
    gain.connect(rig.out);
    return { gain, filter, throb, depth, oscs };
  }

  // Called every frame he is out: `level` is how present he is and `rage` how
  // angry, each 0 to 1 (step() keeps both). Rage opens the drone up, sharpens
  // it by a semitone, sets it throbbing, and lets more of the Lair through.
  function hold(rig, level, rage, at) {
    if (rig.closed) return;
    const T = TUNING, when = soon(rig.ac, at);
    level = clamp(level || 0, 0, 1);
    rage = clamp(rage || 0, 0, 1);
    if (!rig.drone && level > 0.01) rig.drone = startDrone(rig, when);
    const drone = rig.drone;
    if (drone) {
      const loud = level * mix(T.drone[0], T.drone[1], rage);
      drone.gain.gain.setTargetAtTime(loud, when, 0.09);
      drone.filter.frequency.setTargetAtTime(mix(420, 1300, rage), when, 0.2);
      drone.throb.frequency.setTargetAtTime(mix(0.7, 6, rage), when, 0.3);
      drone.depth.gain.setTargetAtTime(loud * 0.4 * rage, when, 0.2);
      for (let i = 0; i < drone.oscs.length; i++) drone.oscs[i].frequency.setTargetAtTime(T.droneHz * DRONE[i][0] * (1 + 0.06 * rage), when, 0.3);
    }
    const lair = rig.bleed;
    if (lair) {
      lair.gain.gain.setTargetAtTime(level * T.bleed * (0.45 + 0.55 * rage), when, 0.9);
      lair.filter.frequency.setTargetAtTime(mix(420, 1500, rage), when, 0.4);
    }
  }

  // The Lair's music, muffled, under him. `buffer` is the excerpt, decoded.
  // It starts silent; hold() brings it up.
  function bleed(rig, buffer, at) {
    if (rig.closed || rig.bleed || !buffer) return;
    const ac = rig.ac, when = soon(ac, at), src = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
    src.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, when);
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(0, when);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(rig.out);
    src.start(when);
    rig.bleed = { src, filter, gain };
  }

  // The Lair's music stops, and may be asked for again (the music switch).
  function unbleed(rig, at) {
    rig.lair = false;
    if (!rig.bleed) return;
    const when = soon(rig.ac, at);
    rig.bleed.gain.gain.setTargetAtTime(0, when, 0.05);
    try { rig.bleed.src.stop(when + 0.4); } catch (error) {}
    rig.bleed = null;
  }

  // One of his lines. `buffer` is the recording, decoded.
  function speak(rig, buffer, at) {
    if (rig.closed || !buffer) return;
    const src = rig.ac.createBufferSource();
    src.buffer = buffer;
    src.connect(rig.voice);
    src.start(soon(rig.ac, at));
    rig.speaking.push(src);
  }

  // The fight is over. What he was making dies away over `fade` seconds. A
  // line he has begun is finished, unless `hush` says to cut that too.
  function close(rig, fade, hush, at) {
    if (rig.closed) return;
    rig.closed = true;
    const when = soon(rig.ac, at), over = Math.max(0.02, fade || 0);
    const stop = (node, by) => { try { node.stop(by); } catch (error) {} };
    rig.out.gain.setTargetAtTime(0, when, over / 4);
    if (rig.drone) { rig.drone.oscs.forEach((osc) => stop(osc, when + over + 0.05)); stop(rig.drone.throb, when + over + 0.05); }
    if (rig.bleed) stop(rig.bleed.src, when + over + 0.05);
    if (hush) {
      rig.voice.gain.setTargetAtTime(0, when, 0.01);
      rig.speaking.forEach((src) => stop(src, when + 0.08));
    }
  }

  // ════════════════════════════════════════════════════════════
  // HIS WORDS ON THE COURT
  // ════════════════════════════════════════════════════════════
  // `frames` counts from 0 when the line starts. The words type themselves on
  // in a few frames and fade at the end; `o.calm` (reduced motion) shows them
  // whole and still.
  function drawCaption(ctx, width, height, text, frames, o) {
    const life = TUNING.captionFrames;
    if (!text || frames < 0 || frames >= life) return;
    const calm = !!(o && o.calm);
    // As tall as the court allows, and never so wide that a long line reaches
    // the paddles on a narrow court (a monospace letter is 0.6 of its size).
    const size = clamp(Math.round(Math.min(height / 24, (width * 0.7) / (0.62 * Math.max(8, text.length)))), 9, 26);
    const alpha = clamp((frames + 1) / 5, 0, 1) * (1 - clamp((frames - (life - 22)) / 22, 0, 1));
    const shown = calm ? text : text.slice(0, Math.ceil(text.length * clamp((frames + 1) / 12, 0, 1)));
    const y = Math.round(Math.min(height * 0.8, height - 66));
    ctx.save();
    // A dark band behind them that thins to nothing before the paddles.
    const band = ctx.createLinearGradient(0, 0, width, 0);
    band.addColorStop(0.16, "rgba(8,0,16,0)");
    band.addColorStop(0.36, `rgba(8,0,16,${(0.6 * alpha).toFixed(3)})`);
    band.addColorStop(0.64, `rgba(8,0,16,${(0.6 * alpha).toFixed(3)})`);
    band.addColorStop(0.84, "rgba(8,0,16,0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, Math.round(y - size * 1.15), width, Math.round(size * 2.3));
    ctx.font = `bold ${size}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const slip = calm || frames > 9 ? 0 : (noise(frames) - 0.5) * 8;
    const split = Math.max(1, Math.round(size / 12));
    ctx.fillStyle = `rgba(80,240,255,${(0.7 * alpha).toFixed(3)})`;
    ctx.fillText(shown, width / 2 - split + slip, y);
    ctx.fillStyle = `rgba(255,50,200,${(0.7 * alpha).toFixed(3)})`;
    ctx.fillText(shown, width / 2 + split - slip, y + 1);
    ctx.fillStyle = `rgba(255,236,240,${alpha.toFixed(3)})`;
    ctx.fillText(shown, width / 2, y);
    ctx.restore();
  }

  return { TUNING, LINES, SCRIPT, BLEED, pick, filesFor, create, step, open, play, hold, bleed, unbleed, speak, close, drawCaption };
});
