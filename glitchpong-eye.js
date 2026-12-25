"use strict";

// THE EYE — how the boss looks and moves.
//
// glitchpong-site.js runs his fight: when he arrives, where each shot goes and
// who scores. This file is only what the player sees of him. Once a frame it
// reads the fight (step) and keeps a handful of numbers (where the pupil
// points, how far the lids are open, how angry he is), and draw() paints him
// from those over his own art.
//
//   hunting pupil   restless while he decides, on your paddle once he has chosen
//   breathing       a slow float, and a swell on the music's beat
//   charge-up       the pupil thins to a slit and the iris burns before a throw
//   recoil, flinch  he kicks back as he throws and winces when a shot is blocked
//   rage            each block reddens him, opens the lids wider and grows the cracks
//   the tear        he arrives through a rip in the court that his lids force open
//
// Looks only. Nothing here may change the fight: no dice and no clock of its
// own, and he never looks at a side before the fight has him look there, so
// the tell a player reads is the one it always was. No page either, so
// tests/eye.test.mjs runs it under Node. See docs/the-eye.md.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GlitchEye = api;
})(typeof self !== "undefined" ? self : this, function () {
  const TUNING = {
    size: 262,            // his art is a 500 px square; it is drawn this many pixels wide
    lidRest: 0.88,        // how far open his lids rest (1 is the art as painted)...
    lidRage: 0.2,         // ...and how much wider they are by his last shot
    lookFar: 58,          // how far the iris slides to a side, in the art's pixels
    lookTall: 10,         // ...and up or down
    dart: [0.2, 0.3],     // how far it darts while he decides, as a share of that (side, up)
    dartEvery: 9,         // frames between darts
    chargeFrames: 14,     // frames from choosing a side to a full charge (the fight gives him 16)
    hover: [2.2, 4],      // the float, in pixels (side, up)
    breath: 0.025,        // how much he swells as he breathes
    beat: 0.05,           // ...and on the music's beat
    recoil: 9,            // pixels he kicks back when he throws
    knock: 7,             // pixels a blocked shot knocks him
    wince: 0.55,          // how far a block shuts his lids
    shakeFrom: 4,         // blocks before he starts to shake
    shake: 1.2,           // pixels of shake for each block from then on
    crack: 135,           // how far the cracks reach at full rage, in the art's pixels
    blocks: 6,            // blocks that end the fight (full rage)
    cardFrames: 112,      // how long the name card stays
    shockFrames: 40       // how long the shockwave takes to cross the court
  };

  // His open-eye art (assets/boss_eye_neutral.png) is a 500 px square with the
  // eye in the middle. These are the edges of the opening between his lids,
  // measured off that picture as [x, y] from its centre, just inside the bright
  // rim of each lid. If the art is redrawn, measure them again.
  const ART = 500;
  const LID_TOP = [[-116, 0], [-100, -5], [-90, -8], [-80, -11], [-70, -15], [-60, -18], [-50, -21], [-40, -24], [-30, -26], [-15, -27],
    [0, -28], [15, -27.5], [30, -27], [40, -25], [50, -23], [60, -21], [70, -18], [80, -14], [90, -10], [100, -6], [116, 0]];
  const LID_BOTTOM = [[100, 2], [90, 8], [80, 12], [70, 17], [60, 21], [50, 24], [40, 26], [30, 28], [15, 29.5],
    [0, 30], [-15, 29.5], [-30, 27], [-40, 25], [-50, 22], [-60, 19], [-70, 15], [-80, 11], [-90, 6], [-100, 2]];
  const CORNER = 116;                          // how far each corner of the opening is from the centre
  const IRIS = { x: 1, y: -2, r: 36 };         // where the painted iris sits, and its size
  // Where the eye sits in the open art and in the shut art (x, y, width, height),
  // so a blink neither grows him nor moves him.
  const OPEN_BOX = [104, 186, 282, 132];
  const SHUT_BOX = [12, 132, 470, 230];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const rgba = (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  // Past the end and back: how his lids land when they first open.
  const backOut = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2.9 * x * x * x + 1.9 * x * x; };
  // The same number every time for the same n, from 0 to 1. This is all the
  // chance he has: the fight's own dice are never touched.
  const noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  // ════════════════════════════════════════════════════════════════════════
  // THE LOOK — numbers only
  // ════════════════════════════════════════════════════════════════════════
  function create() {
    return {
      frames: 0,
      phase: null, returns: 0, leftHits: 0, rightHits: 0, hadShot: false,
      px: 0, py: 0,       // where the iris is: -1 to 1 across, -1 to 1 up and down
      lid: 0,             // how far open the lids are: 0 shut, 1 as painted
      rest: TUNING.lidRest,
      blink: 0,           // 0 open, 1 shut
      charge: 0,          // 0 to 1 over the frames before a throw
      lockFrames: 0,
      slit: 0,            // how thin the pupil is
      flare: 0,           // how hot the iris burns
      rage: 0,            // 0 calm, 1 at his last shot
      stage: 0,           // blocks so far
      pop: 0,             // lids thrown wide as he fires
      flinch: 0,          // 1 as a shot is blocked, easing to 0
      tear: 0,            // the glitch tear that crosses him with it
      wobble: 0,          // ...and the wobble in what he is holding
      kickX: 0,
      ox: 0, oy: 0,       // where he is drawn, in pixels from his place
      scale: 1,
      rip: 0,             // the arrival: how long the rip is, 0 to 1
      art: 0,             // how solid his lids are: 0 while he is only a rip, 1 once he is out
      orbs: 0,            // how many of his six shots are out of the rip yet, 0 to 1
      shock: -1,          // frames since the shockwave began, or -1
      card: -1,           // frames since the name card landed, or -1
      popL: 0, popR: 0,   // a pip that has just been won
      arrived: false      // true for the one frame his lids burst open
    };
  }

  // `s` is the fight as it stands this frame:
  //   phase      "alarm", "center_glitch", "materialize", "aim", "throw", "resolve" or "outro"
  //   timer      frames left in that phase
  //   look       "neutral", "left" or "right": where the fight has him looking
  //   aimY       how high the paddle on that side is, -1 (top) to 1 (bottom)
  //   shot       null, or where his shot is: { x, y }, each -1 to 1 from the middle of the court
  //   returns, leftHits, rightHits   blocks so far
  //   outcome    null, "success" (he was survived) or "fail"; failedSide is who let a shot through
  //   blinking   the fight's own blink timer
  //   beat       the music's beat, 0 to 1
  //   calm       reduced motion; fx is the match's effects setting, 0 to 1
  function step(look, s) {
    const T = TUNING;
    look.frames += 1;
    look.arrived = false;
    const f = look.frames;
    const calm = !!s.calm, fx = s.fx == null ? 1 : clamp(s.fx, 0, 1);
    const side = s.look === "left" ? -1 : s.look === "right" ? 1 : 0;
    const part = (frames) => 1 - clamp(s.timer / frames, 0, 1);

    // ── what just happened ──
    const threw = !!s.shot && !look.hadShot;
    const blocked = s.returns > look.returns;
    if (s.phase === "materialize" && look.phase !== "materialize") {
      look.arrived = true;
      look.shock = 0;
      look.card = 0;
    }
    if (threw) {
      look.kickX = -(side || 1) * T.recoil;
      look.pop = 1;
      look.flare = 1;
    }
    if (blocked) {
      const onLeft = s.leftHits > look.leftHits;
      look.flinch = 1;
      look.tear = 1;
      look.wobble = 1;
      look.kickX = (onLeft ? 1 : -1) * T.knock;
      if (onLeft) look.popL = 1; else look.popR = 1;
    }
    look.phase = s.phase;
    look.returns = s.returns;
    look.leftHits = s.leftHits;
    look.rightHits = s.rightHits;
    look.hadShot = !!s.shot;
    look.stage = clamp(s.returns, 0, T.blocks);

    // ── the pupil ──
    let tx = 0, ty = 0, quick = 0.3;
    if (s.phase === "alarm" || s.phase === "center_glitch") {
      // Behind the rip, looking the court over.
      tx = Math.sin(f * 0.085) * 0.85;
      ty = Math.sin(f * 0.05) * 0.3;
      quick = 0.2;
    } else if (s.phase === "materialize") {
      quick = 0.3;
    } else if (side) {
      // He has chosen. Only now does he look at a side: this is the tell.
      if (s.shot) {
        tx = side * (0.6 + 0.4 * Math.min(1, Math.abs(s.shot.x)));
        ty = clamp(s.shot.y, -1, 1);
      } else {
        tx = side;
        ty = clamp(s.aimY || 0, -1, 1);
      }
      quick = 0.55;   // fast: his old art turned in a single frame
    } else if (s.phase === "outro") {
      tx = s.failedSide === "left" ? -0.9 : s.failedSide === "right" ? 0.9 : 0;
      quick = 0.25;
    } else {
      // Deciding. Restless, but never far enough to read as a choice.
      const n = Math.floor(f / T.dartEvery);
      tx = (noise(n) * 2 - 1) * T.dart[0];
      ty = (noise(n + 500) * 2 - 1) * T.dart[1];
      quick = 0.5;
    }
    look.px += (tx - look.px) * quick;
    look.py += (ty - look.py) * quick;

    // ── the charge ──
    look.lockFrames = s.phase === "aim" && side ? look.lockFrames + 1 : 0;
    look.charge = clamp(look.lockFrames / T.chargeFrames, 0, 1);
    look.slit = look.charge > 0 ? look.charge : look.slit * 0.84;
    look.flare = look.charge > 0 ? Math.max(look.charge, look.flare * 0.9) : look.flare * 0.9;
    if (look.slit < 0.01) look.slit = 0;
    if (look.flare < 0.01) look.flare = 0;

    // ── rage ──
    look.rage += (clamp(s.returns / T.blocks, 0, 1) - look.rage) * 0.07;
    look.rest = T.lidRest + T.lidRage * look.rage;

    // ── everything that eases away ──
    look.pop *= 0.82;
    look.flinch *= 0.84;
    look.tear = look.tear * 0.8 < 0.04 ? 0 : look.tear * 0.8;
    look.wobble = look.wobble * 0.86 < 0.02 ? 0 : look.wobble * 0.86;
    look.kickX *= 0.78;
    look.popL *= 0.88;
    look.popR *= 0.88;
    if (look.shock >= 0 && ++look.shock > T.shockFrames) look.shock = -1;
    if (look.card >= 0 && ++look.card > T.cardFrames) look.card = -1;

    // ── the lids, and the way in and out ──
    const inFight = s.phase === "aim" || s.phase === "throw" || s.phase === "resolve";
    look.blink += ((s.blinking && inFight && !side ? 1 : 0) - look.blink) * 0.55;   // he never blinks through a tell
    if (s.phase === "alarm") {
      const a = part(96);
      const strain = Math.pow(Math.max(0, Math.sin(f * 0.21)), 6);
      look.rip = 0.6 + 0.4 * ease(a);
      look.lid = 0.02 + a * (0.03 + 0.07 * strain);
      look.art = 0;
      look.orbs = a;
    } else if (s.phase === "center_glitch") {
      const a = part(28);
      look.rip = 1;
      look.lid = 0.1 + 0.28 * ease(a) + (calm || f % 4 < 2 ? 0 : 0.035);
      look.art = 0;
      look.orbs = 1;
    } else if (s.phase === "materialize") {
      const a = part(26);
      look.rip = 1 - ease(a);
      look.lid = mix(0.38, look.rest, backOut(a));
      look.art = ease(a * 1.6);
      look.orbs = 1;
    } else if (s.phase === "outro" && s.outcome === "success") {
      // Survived. He leaves the way he came: the lids close and the rip seals.
      const a = part(46);
      look.lid += (look.rest * (1 - ease(a * 1.15)) - look.lid) * 0.5;
      look.art = 1 - ease((a - 0.72) / 0.28);
      look.rip = 0.5 * ease((a - 0.6) / 0.25) * (1 - ease((a - 0.85) / 0.15));
      look.orbs = 1;
    } else {
      const wide = s.phase === "outro" ? 0.15 : 0;
      const want = (look.rest + wide - 0.08 * look.charge + 0.16 * look.pop) * (1 - T.wince * look.flinch) * (1 - look.blink);
      look.lid += (want - look.lid) * 0.45;
      look.rip = 0;
      look.art = 1;
      look.orbs = 1;
    }

    // ── where he floats ──
    const shakeBy = calm ? 0 : (Math.max(0, look.stage - T.shakeFrom + 1) * T.shake + 0.8 * look.charge) * fx * look.art;
    look.ox = Math.sin(f * 0.031 + 1) * T.hover[0] + look.kickX * (calm ? 0.4 : 1) + (noise(f) * 2 - 1) * shakeBy;
    look.oy = Math.sin(f * 0.045) * T.hover[1] + (noise(f + 900) * 2 - 1) * shakeBy;
    look.scale = 1 + T.breath * Math.sin(f * 0.07) + T.beat * clamp(s.beat || 0, 0, 1) * fx + 0.04 * look.pop;
    return look;
  }

  // ════════════════════════════════════════════════════════════════════════
  // DRAWING
  // ════════════════════════════════════════════════════════════════════════

  // The opening between his lids, as a path. Units are the art's pixels from
  // its centre; `lid` squeezes it shut.
  function lens(ctx, lid, grow) {
    const g = grow || 1;
    ctx.beginPath();
    ctx.moveTo(LID_TOP[0][0] * g, LID_TOP[0][1] * lid * g);
    for (let i = 1; i < LID_TOP.length; i++) ctx.lineTo(LID_TOP[i][0] * g, LID_TOP[i][1] * lid * g);
    for (let i = 0; i < LID_BOTTOM.length; i++) ctx.lineTo(LID_BOTTOM[i][0] * g, LID_BOTTOM[i][1] * lid * g);
    ctx.closePath();
  }

  // His open art with the eyeball cut out, so the one drawn here shows through
  // the hole. Made once, when the picture has loaded. Null where there is no
  // page to make a canvas on.
  function lids(image, doc) {
    doc = doc || (typeof document !== "undefined" ? document : null);
    if (!doc || !image) return null;
    const layer = doc.createElement("canvas");
    layer.width = ART;
    layer.height = ART;
    const g = layer.getContext("2d");
    if (!g) return null;
    g.drawImage(image, 0, 0, ART, ART);
    g.globalCompositeOperation = "destination-out";
    g.translate(ART / 2, ART / 2);
    lens(g, 1);
    g.fill();
    return layer;
  }

  // A crooked line from (x0, y0) to (x1, y1). `seed` picks the crookedness.
  function crooked(ctx, x0, y0, x1, y1, bend, seed) {
    const length = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(length / 14));
    const nx = -(y1 - y0) / (length || 1), ny = (x1 - x0) / (length || 1);
    ctx.moveTo(x0, y0);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, off = i === steps ? 0 : (noise(seed + i * 3.7) - 0.5) * 2 * bend;
      ctx.lineTo(mix(x0, x1, t) + nx * off, mix(y0, y1, t) + ny * off);
    }
  }

  // A line of light: a wide faint stroke, a narrower one, then a bright core.
  function glowStroke(ctx, path, rgb, alpha, width) {
    const passes = [[width * 7, 0.18], [width * 2.6, 0.5], [width, 0.95]];
    for (let i = 0; i < passes.length; i++) {
      ctx.beginPath();
      path();
      ctx.lineWidth = passes[i][0];
      ctx.strokeStyle = i === 2 ? rgba(mix3(rgb, [255, 255, 255], 0.75), alpha * passes[i][1]) : rgba(rgb, alpha * passes[i][1]);
      ctx.stroke();
    }
  }

  // The rip in the court he comes through. `length` is 0 to 1; `lid` parts it.
  function ripLine(ctx, length, lid, frames, calm, alpha) {
    if (length <= 0 || alpha <= 0) return;
    const reach = CORNER * 0.2 + (CORNER + 95) * length - CORNER * 0.2 * length;   // a spark at first, then well past his corners
    const flick = calm ? 0 : Math.floor(frames / 3) * 17;
    const open = lid > 0.03;
    const inner = open ? Math.min(CORNER, reach) : 0;
    const rgb = [255, 70, 200];
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (!open) {
      // the dark showing through before it parts
      ctx.strokeStyle = rgba([4, 0, 10], 0.9 * alpha);
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      crooked(ctx, -reach * 0.92, 0, reach * 0.92, 0, 5, 40 + flick);
      ctx.stroke();
    }
    glowStroke(ctx, () => {
      if (!open) crooked(ctx, -reach, 0, reach, 0, 5, 40 + flick);
      else {
        if (reach > inner) {
          crooked(ctx, -reach, 0, -inner, 0, 5, 41 + flick);
          crooked(ctx, inner, 0, reach, 0, 5, 42 + flick);
        }
        ctx.moveTo(LID_TOP[0][0], 0);
        for (let i = 1; i < LID_TOP.length; i++) ctx.lineTo(LID_TOP[i][0], LID_TOP[i][1] * lid);
        ctx.moveTo(LID_TOP[0][0], 0);
        for (let i = LID_BOTTOM.length - 1; i >= 0; i--) ctx.lineTo(LID_BOTTOM[i][0], LID_BOTTOM[i][1] * lid);
        ctx.lineTo(CORNER, 0);
      }
    }, rgb, alpha, open ? 2.2 : 2.6);
    // Bits of the court coming loose along it.
    for (let i = 0; i < 7; i++) {
      const n = noise(i * 9.1 + flick);
      if (n < 0.45) continue;
      const x = (noise(i * 5.3 + flick * 0.5) * 2 - 1) * reach;
      const y = (noise(i * 2.9 + flick) - 0.5) * (26 + 60 * lid);
      ctx.fillStyle = rgba(i % 2 ? [90, 240, 255] : [255, 70, 200], alpha * (0.35 + 0.5 * n));
      ctx.fillRect(x, y, 6 + 16 * noise(i + flick), 3);
    }
    ctx.restore();
  }

  // The eyeball, drawn inside the opening. He has no picture for this: it is
  // painted here in the colours of his art, so the iris can move, burn and thin.
  function eyeball(ctx, look, quality) {
    const hot = clamp(Math.max(look.rage * 0.85, look.flare), 0, 1);   // the iris burns with rage, and as he charges
    const sore = look.rage * 0.7;                                       // the white only reddens with rage
    const lid = look.lid;
    // the white, which was never white
    let g = ctx.createLinearGradient(-CORNER, 0, CORNER, 0);
    g.addColorStop(0, rgba(mix3([4, 12, 58], [44, 4, 18], sore), 1));
    g.addColorStop(0.3, rgba(mix3([44, 66, 140], [128, 26, 44], sore), 1));
    g.addColorStop(0.7, rgba(mix3([70, 30, 116], [134, 18, 36], sore), 1));
    g.addColorStop(1, rgba(mix3([8, 2, 30], [40, 2, 10], sore), 1));
    ctx.fillStyle = g;
    ctx.fillRect(-CORNER - 8, -40, CORNER * 2 + 16, 80);

    // veins in from the corners as he angers
    if (look.rage > 0.12 && quality >= 0.6) {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = rgba([255, 50, 70], 0.2 + 0.5 * look.rage);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const from = i < 3 ? -1 : 1, reach = (34 + 40 * noise(i + 3)) * look.rage;
        const y = (noise(i + 20) - 0.5) * 30 * lid;
        crooked(ctx, from * (CORNER - 6), y * 0.3, from * (CORNER - 6 - reach), y, 4, 60 + i);
      }
      ctx.stroke();
    }

    // the iris
    const ix = IRIS.x + look.px * TUNING.lookFar, iy = IRIS.y + look.py * TUNING.lookTall, r = IRIS.r * (1 + 0.05 * look.flare);
    g = ctx.createLinearGradient(ix - r, iy, ix + r, iy);
    g.addColorStop(0, rgba(mix3([14, 116, 196], [255, 132, 44], hot), 1));
    g.addColorStop(0.55, rgba(mix3([84, 70, 200], [255, 60, 46], hot), 1));
    g.addColorStop(1, rgba(mix3([126, 48, 182], [206, 16, 54], hot), 1));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ix, iy, r, 0, Math.PI * 2);
    ctx.fill();
    if (quality >= 0.7) {
      // the fibres of the iris
      ctx.lineWidth = 1.5;
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? "rgba(0,0,30,0.22)" : "rgba(255,255,255,0.17)";
        ctx.beginPath();
        for (let i = pass; i < 22; i += 2) {
          const a = (i / 22) * Math.PI * 2 + (noise(i) - 0.5) * 0.2;
          ctx.moveTo(ix + Math.cos(a) * r * 0.42, iy + Math.sin(a) * r * 0.42);
          ctx.lineTo(ix + Math.cos(a) * r * 0.94, iy + Math.sin(a) * r * 0.94);
        }
        ctx.stroke();
      }
    }
    g = ctx.createRadialGradient(ix, iy, r * 0.25, ix, iy, r);
    g.addColorStop(0, rgba([255, 255, 255], 0.16 + 0.3 * look.flare));
    g.addColorStop(0.5, rgba([255, 255, 255], 0.04));
    g.addColorStop(0.82, "rgba(0,2,24,0.05)");
    g.addColorStop(1, "rgba(0,2,24,0.9)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ix, iy, r, 0, Math.PI * 2);
    ctx.fill();

    // the pupil: round at rest, a slit as he charges
    const wide = 14 * (1 - 0.7 * look.slit), tall = 14 * (1 + 0.5 * look.slit);
    ctx.fillStyle = "rgb(0,0,14)";
    ctx.beginPath();
    ctx.ellipse(ix + 1, iy - 3, wide, tall, 0, 0, Math.PI * 2);
    ctx.fill();
    if (look.flare > 0.05) {
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = rgba([255, 210, 170], 0.75 * look.flare);
      ctx.stroke();
    }
    // the glint
    ctx.fillStyle = "rgba(150,200,255,0.45)";
    ctx.beginPath();
    ctx.arc(ix + 7, iy - 12, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.beginPath();
    ctx.arc(ix + 7, iy - 12, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // the shadow his upper lid throws
    const top = LID_TOP[10][1] * lid;
    g = ctx.createLinearGradient(0, top, 0, top + 17);
    g.addColorStop(0, "rgba(0,0,6,0.86)");
    g.addColorStop(1, "rgba(0,0,6,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-CORNER - 8, top - 2, CORNER * 2 + 16, 20);
  }

  // Cracks reaching out of his corners into the court: the rage you can see
  // from across the room.
  function cracks(ctx, look, quality, calm) {
    const amount = look.rage * look.art * clamp(look.lid / (look.rest * 0.6), 0, 1);   // they draw back in as his lids close
    if (amount < 0.06) return;
    const f = look.frames;
    const pulse = calm ? 1 : 1 + 0.06 * Math.sin(f * 0.2);
    const branches = look.stage >= 3 ? 5 : 3;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    glowStroke(ctx, () => {
      for (let sideSign = -1; sideSign <= 1; sideSign += 2) {
        for (let b = 0; b < branches; b++) {
          const seed = (sideSign + 2) * 50 + b * 11;
          const spread = [0, -0.5, 0.5, -1.05, 1.05][b];
          const angle = (sideSign < 0 ? Math.PI : 0) + spread * sideSign;
          const length = TUNING.crack * amount * (0.55 + 0.45 * noise(seed)) * pulse * (b > 2 ? 0.7 : 1);
          const x0 = sideSign * (CORNER + 8), y0 = spread * 10 * look.lid;
          const x1 = x0 + Math.cos(angle) * length, y1 = y0 + Math.sin(angle) * length;
          crooked(ctx, x0, y0, x1, y1, 9, seed);
          if (quality >= 0.7 && length > 40) {
            const mx = mix(x0, x1, 0.5), my = mix(y0, y1, 0.5), twig = angle + (noise(seed + 2) > 0.5 ? 0.7 : -0.7);
            crooked(ctx, mx, my, mx + Math.cos(twig) * length * 0.4, my + Math.sin(twig) * length * 0.4, 6, seed + 5);
          }
        }
      }
    }, [255, 44, 66], 0.35 + 0.55 * amount, 1.5);
    ctx.restore();
  }

  // His lids: the art with the eyeball cut out, or the shut art in a blink.
  function lidArt(ctx, look, art) {
    if (look.art <= 0) return;
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * look.art;
    if (look.lid < 0.3 && look.blink > 0.4 && art && art.shut) {
      ctx.save();
      ctx.scale(1, look.rest);
      ctx.drawImage(art.shut, SHUT_BOX[0], SHUT_BOX[1], SHUT_BOX[2], SHUT_BOX[3],
        OPEN_BOX[0] - ART / 2, OPEN_BOX[1] - ART / 2, OPEN_BOX[2], OPEN_BOX[3]);
      ctx.restore();
    } else if (art && art.lids) {
      ctx.save();
      ctx.scale(1, Math.max(0.06, look.lid));
      ctx.drawImage(art.lids, -ART / 2, -ART / 2, ART, ART);
      ctx.restore();
    } else {
      // No picture yet: plain lids, so he is never missing.
      ctx.lineWidth = 9;
      ctx.strokeStyle = "rgba(208,190,244,0.95)";
      lens(ctx, Math.max(0.06, look.lid), 1.04);
      ctx.stroke();
    }
    ctx.globalAlpha = before;
  }

  // Everything that moves with him. `o`: { x, y } where he is on the canvas,
  // and optionally size, shrink, alpha, quality (0 to 1), calm, ghost (true for
  // the frames he glitches as he changes where he looks).
  // `art`: { lids: from lids(), shut: his shut-eye picture }, either may be missing.
  function draw(ctx, look, art, o) {
    const quality = o.quality == null ? 1 : o.quality;
    const k = (o.size || TUNING.size) / ART * look.scale * (o.shrink == null ? 1 : o.shrink);
    const f = look.frames;
    const hot = clamp(Math.max(look.rage, look.flare), 0, 1);
    ctx.save();
    ctx.translate(o.x + look.ox, o.y + look.oy);
    ctx.scale(k, k);
    if (o.alpha != null) ctx.globalAlpha = o.alpha;

    // the dark he sits in, and the glow around him
    const glow = Math.max(look.art, look.rip * 0.5);
    if (glow > 0) {
      const reach = 150 + 40 * look.rage + 50 * look.flare;
      const g = ctx.createRadialGradient(0, 0, 18, 0, 0, reach);
      const tint = mix3([124, 70, 255], [255, 40, 62], hot);
      g.addColorStop(0, rgba(tint, (0.36 + 0.26 * look.flare) * glow));
      g.addColorStop(0.55, rgba(tint, 0.12 * glow));
      g.addColorStop(1, rgba(tint, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, reach, 0, Math.PI * 2);
      ctx.fill();
      // ...darkest right behind him, so he reads on any court
      const dark = ctx.createRadialGradient(0, 0, 60, 0, 0, 170);
      dark.addColorStop(0, rgba([6, 0, 16], 0.7 * look.art));
      dark.addColorStop(1, rgba([6, 0, 16], 0));
      ctx.fillStyle = dark;
      ctx.save();
      ctx.scale(1, 0.25 + 0.4 * look.lid);
      ctx.beginPath();
      ctx.arc(0, 0, 170, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    cracks(ctx, look, quality, !!o.calm);

    const body = () => {
      if (look.lid > 0.02) {
        ctx.save();
        lens(ctx, look.lid, 1.02);
        ctx.clip();
        eyeball(ctx, look, quality);
        ctx.restore();
      }
      lidArt(ctx, look, art);
    };
    if (look.tear > 0 && !o.calm) {
      // A blocked shot tears him sideways for a few frames.
      const bands = 5, from = -85, tall = 170 / bands;
      for (let b = 0; b < bands; b++) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-ART / 2, from + b * tall, ART, tall);
        ctx.clip();
        ctx.translate((noise(b * 7 + Math.floor(f / 2) * 13) - 0.5) * 76 * look.tear, 0);
        body();
        ctx.restore();
      }
    } else {
      body();
    }
    if (o.ghost && look.art > 0 && art && art.lids && !o.calm) {
      // The old glitch as he changes where he looks: two faint copies, split apart.
      const before = ctx.globalAlpha;
      ctx.globalAlpha = before * 0.3 * look.art;
      ctx.save(); ctx.translate(-22, 4); ctx.scale(1, Math.max(0.06, look.lid)); ctx.drawImage(art.lids, -ART / 2, -ART / 2, ART, ART); ctx.restore();
      ctx.save(); ctx.translate(18, -6); ctx.scale(1, Math.max(0.06, look.lid)); ctx.drawImage(art.lids, -ART / 2, -ART / 2, ART, ART); ctx.restore();
      ctx.globalAlpha = before;
    }

    ripLine(ctx, look.rip, look.lid, f, !!o.calm, 1 - look.art * 0.85);
    ctx.restore();
  }

  // The rip on its own, for the moments before the fight has begun.
  // `o`: { x, y, length (0 to 1), frames } and optionally size, calm.
  function drawRip(ctx, o) {
    const k = (o.size || TUNING.size) / ART;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(k, k);
    ripLine(ctx, clamp(o.length, 0, 1), 0, o.frames || 0, !!o.calm, o.alpha == null ? 1 : o.alpha);
    ctx.restore();
  }

  // What he is holding: the six shots circling him. `orbs` is the fight's own
  // list ({ x, y, radius, active }); nothing here moves them. `o`: { x, y }
  // (his place), next (which one he throws next), hit (a shot was just blocked),
  // and optionally size, quality, calm.
  function drawOrbs(ctx, look, orbs, o) {
    const f = look.frames, quality = o.quality == null ? 1 : o.quality;
    const k = (o.size || TUNING.size) / ART * look.scale;
    const hotRgb = mix3([255, 64, 64], [255, 150, 60], look.rage);
    ctx.save();
    for (let i = 0; i < orbs.length; i++) {
      const orb = orbs[i];
      if (!orb.active) continue;
      // They come out of the rip one at a time.
      const born = clamp(look.orbs * 6 - i * 0.8, 0, 1);
      if (born <= 0) continue;
      const out = easeOut(born);
      const dx = orb.x - o.x, dy = orb.y - o.y, far = Math.hypot(dx, dy) || 1;
      const push = look.wobble > 0 && !o.calm ? Math.sin(f * 0.9 + i * 2.1) * 6 * look.wobble : 0;
      const x = o.x + dx * out + (dx / far) * push, y = o.y + dy * out + (dy / far) * push;
      const chosen = i === o.next && look.charge > 0;
      const r = (8 + (chosen ? 5 * look.charge : 0)) * out;

      if (born >= 1 && quality >= 0.6) {
        // the streak it leaves, longer the angrier he is
        const angle = Math.atan2(dy, dx), tail = 0.2 + 0.5 * look.rage, parts = 4;
        ctx.lineCap = "butt";
        for (let p = 0; p < parts; p++) {
          ctx.strokeStyle = rgba(hotRgb, (0.5 + 0.2 * look.rage) * (1 - p / parts));
          ctx.lineWidth = 6 - p * 1.3;
          ctx.beginPath();
          ctx.arc(o.x, o.y, far + push, angle - tail * (p + 1) / parts, angle - tail * p / parts);
          ctx.stroke();
        }
      }
      if (chosen) {
        // The one he is about to throw: his stare runs out to it.
        const ex = o.x + look.ox + (IRIS.x + look.px * TUNING.lookFar) * k, ey = o.y + look.oy + IRIS.y * k;
        glowStroke(ctx, () => crooked(ctx, ex, ey, x, y, 5, 80 + (o.calm ? 0 : Math.floor(f / 2) * 7)), [255, 90, 70], 0.75 * look.charge, 1.3);
      }
      const reach = r * (2.6 + (chosen ? look.charge : 0));
      const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, reach);
      g.addColorStop(0, rgba(hotRgb, 0.6 + (o.hit ? 0.25 : 0)));
      g.addColorStop(1, rgba(hotRgb, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, reach, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(chosen ? mix3([255, 255, 255], [255, 220, 190], look.charge) : [255, 255, 255], 0.86 + (o.hit ? 0.1 : 0));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // The ring that crosses the court as his lids burst open.
  function drawShock(ctx, x, y, frames, reach, o) {
    if (frames < 0 || frames > TUNING.shockFrames) return;
    const p = frames / TUNING.shockFrames, r = easeOut(p) * reach, fade = (1 - p) * (o && o.calm ? 0.4 : 1) * (o && o.fx != null ? o.fx : 1);
    ctx.save();
    if (frames < 6 && !(o && o.calm)) {
      ctx.fillStyle = rgba([255, 200, 245], 0.2 * (1 - frames / 6) * (o && o.fx != null ? o.fx : 1));
      ctx.fillRect(0, 0, o.width || 0, o.height || 0);
    }
    ctx.strokeStyle = rgba([255, 70, 200], 0.22 * fade);
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r - 10), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = rgba([255, 235, 250], 0.75 * fade);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // The alarm before he is out: red closing in from the edges of the court,
  // not a flash over all of it.
  function drawAlarm(ctx, width, height, strength) {
    if (strength <= 0) return;
    const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.22, width / 2, height / 2, Math.hypot(width, height) * 0.56);
    g.addColorStop(0, "rgba(255,24,44,0)");
    g.addColorStop(1, rgba([255, 24, 44], strength));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  // ── the name card ──
  // Letters five squares wide and seven tall, like the game's own logo.
  const GLYPHS = {
    T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
    Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."]
  };
  const NAME = "THE EYE";
  const TITLE = "C O R E   E N T I T Y";

  function word(ctx, text, unit, left, top) {
    let x = left;
    for (const letter of text) {
      const rows = GLYPHS[letter];
      if (!rows) { x += unit * 3; continue; }
      for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < 5; c++) if (rows[r][c] === "#") ctx.fillRect(x + c * unit, top + r * unit, unit, unit);
      }
      x += unit * 6;
    }
  }
  function wordWidth(text, unit) {
    let w = 0;
    for (const letter of text) w += GLYPHS[letter] ? unit * 6 : unit * 3;
    return w - unit;
  }

  // "THE EYE", slammed across the top of the court as his lids open.
  function drawNameCard(ctx, width, height, frames, o) {
    const life = TUNING.cardFrames;
    if (frames < 0 || frames >= life) return;
    const calm = !!(o && o.calm);
    const unit = clamp(Math.round(height / 80), 4, 8);
    const landing = clamp(frames / 9, 0, 1), leaving = clamp((frames - (life - 16)) / 16, 0, 1);
    const alpha = Math.min(1, landing * 2) * (1 - leaving);
    const big = calm ? 1 : 1 + (1 - easeOut(landing)) * 1.6;
    const y = Math.round(height * 0.17);
    const wide = wordWidth(NAME, unit), tall = unit * 7;
    // On the shortest courts (a phone screen 320 points high) the full band
    // reached down into his ring of shots, so there the card is his name alone.
    const short = height < 350;
    const under = short ? 5 : 8;   // units from the middle of his name to the lower rule
    ctx.save();
    // The band behind his name thins to nothing before the edges of the court,
    // so it never lies over a paddle.
    const band = (rgb, a) => {
      const g = ctx.createLinearGradient(0, 0, width, 0);
      g.addColorStop(0.1, rgba(rgb, 0));
      g.addColorStop(0.32, rgba(rgb, a));
      g.addColorStop(0.68, rgba(rgb, a));
      g.addColorStop(0.9, rgba(rgb, 0));
      return g;
    };
    ctx.fillStyle = band([8, 0, 16], 0.62 * alpha);
    ctx.fillRect(0, y - unit * 6, width, unit * (6 + under));
    ctx.fillStyle = band([255, 60, 90], 0.8 * alpha);
    ctx.fillRect(0, y - unit * 6, width, 2);
    ctx.fillRect(0, y + unit * under - 2, width, 2);
    if (frames < 5 && !calm) {
      ctx.fillStyle = band([255, 255, 255], 0.32 * (1 - frames / 5));
      ctx.fillRect(0, y - unit * 6, width, unit * (6 + under));
    }
    ctx.translate(Math.round(width / 2), y);
    ctx.scale(big, big);
    const slip = calm || !leaving ? 0 : (noise(frames) - 0.5) * 30 * leaving;
    const left = Math.round(-wide / 2 + slip), top = Math.round(-tall / 2);
    ctx.fillStyle = rgba([80, 240, 255], 0.85 * alpha);
    word(ctx, NAME, unit, left - Math.ceil(unit * 0.6), top);
    ctx.fillStyle = rgba([255, 50, 200], 0.85 * alpha);
    word(ctx, NAME, unit, left + Math.ceil(unit * 0.6), top + Math.ceil(unit * 0.3));
    ctx.fillStyle = rgba([246, 236, 255], alpha);
    word(ctx, NAME, unit, left, top);
    ctx.fillStyle = rgba([255, 150, 170], 0.95 * alpha * clamp((frames - 8) / 10, 0, 1));
    ctx.font = `bold ${Math.max(10, unit * 2)}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (!short) ctx.fillText(TITLE, 0, tall / 2 + unit * 2.4);
    ctx.restore();
  }

  // Three pips a side in place of a line of text: one fills each time that
  // side blocks a shot. `o`: { left, right } (0 to 3), leftRgb and rightRgb
  // (each "r,g,b"), popL and popR from the look.
  function drawPips(ctx, width, height, o) {
    const y = height - 30, gap = 19, r = 5.5, need = 3;
    ctx.save();
    for (let s = 0; s < 2; s++) {
      const won = s ? o.right : o.left, rgb = s ? o.rightRgb : o.leftRgb, pop = s ? o.popR : o.popL, dir = s ? -1 : 1;
      const from = width / 2 + (s ? 1 : -1) * (36 + gap * (need - 1));
      for (let i = 0; i < need; i++) {
        const x = from + dir * i * gap, full = i < won, newest = full && i === won - 1 ? pop || 0 : 0;
        if (full) {
          if (newest > 0.02) {
            ctx.strokeStyle = `rgba(${rgb},${(0.8 * newest).toFixed(3)})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, r + 16 * (1 - newest), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = `rgba(${rgb},0.95)`;
          ctx.beginPath();
          ctx.arc(x, y, r * (1 + 0.8 * newest), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.9)";
          ctx.beginPath();
          ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "rgba(255,40,60,0.14)";
          ctx.strokeStyle = "rgba(255,110,130,0.7)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    // him, between the two sides
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 13, y);
    ctx.quadraticCurveTo(width / 2, y - 9, width / 2 + 13, y);
    ctx.quadraticCurveTo(width / 2, y + 9, width / 2 - 13, y);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,90,110,0.95)";
    ctx.beginPath();
    ctx.arc(width / 2, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return { TUNING, ART, LID_TOP, LID_BOTTOM, IRIS, NAME, create, step, lens, lids, draw, drawRip, drawOrbs, drawShock, drawAlarm, drawNameCard, drawPips };
});
