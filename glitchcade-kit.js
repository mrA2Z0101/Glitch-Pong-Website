// ═══════════════════════════════════════════════════════════════════════════
// GLITCHCADE CABINET KIT — what Black-Hole Nexus, Signal Lost and DEFRAG share
//
// The parts of Glitch Pong's polish that every cabinet should have, written
// once:
//
//   · DIFFICULTY   Easy, Medium and Hard, as in Glitch Pong. Each game decides
//                  what they change in its own rules; this file names them and
//                  sets what they do to a score.
//   · ACHIEVEMENTS Counters and goals, as Glitch Pong's are. One record for all
//                  three cabinets, under ACH_KEY. An unlock pays a few coins
//                  into the shared wallet.
//   · TUTORIAL     Breakpoint's guided first run: a list of steps, each shown
//                  until the player has done what it describes.
//   · The screens and pop-ups for those three, built into the page that asks,
//                  in that page's own colours and buttons.
//
// The top half is plain logic and runs under Node (tests/cabinet-kit.test.mjs).
// Nothing below `mountKit` runs until a page calls it.
// ═══════════════════════════════════════════════════════════════════════════

// ── DIFFICULTY ──
export const DIFFICULTIES = [
  { id: 'easy', name: 'EASY', desc: 'Slower, with more room for mistakes. Scores ×0.75.', score: 0.75 },
  { id: 'medium', name: 'MEDIUM', desc: 'The game as it was made.', score: 1 },
  { id: 'hard', name: 'HARD', desc: 'Faster, meaner, fewer second chances. Scores ×1.5.', score: 1.5 }
];
export const DIFFICULTY_IDS = DIFFICULTIES.map((d) => d.id);
export const difficultyOf = (id) => DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[1];
export const cleanDifficulty = (id) => (DIFFICULTY_IDS.includes(id) ? id : 'medium');

// ── ACHIEVEMENTS ──
// A game's list is [{ id, name, desc, stat, goal, coins, secret }]. `stat` is a
// number the game hands to check(); the achievement unlocks when it reaches
// `goal`. One with no stat is unlocked by name with unlock(id).
export const ACH_KEY = 'glitchcade_cabinet_achievements_v1';
export const ACH_GAMES = ['nexus', 'signal', 'defrag'];
export const ACH_COINS = 3;                  // what an unlock pays unless it says otherwise
const ID_RE = /^[a-z0-9_-]{1,40}$/i;

// The record: { nexus: { id: unlockTime }, signal: {...}, defrag: {...} }.
export function sanitizeAchievements(v) {
  const out = {};
  for (const g of ACH_GAMES) out[g] = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const g of ACH_GAMES) {
    const rec = v[g];
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    for (const id of Object.keys(rec).slice(0, 200)) {
      const t = Number(rec[id]);
      if (ID_RE.test(id) && Number.isFinite(t) && t >= 0) out[g][id] = Math.floor(t);
    }
  }
  return out;
}

// `store` is { read(), write(record) }; the page passes one over localStorage,
// the tests one over a plain object. `pay(coins, a)` is called for each unlock.
export function createAchievements(game, list, { store, pay = () => {}, now = () => Date.now() } = {}) {
  let rec = sanitizeAchievements(store && store.read());
  const listeners = [];
  const mine = () => rec[game];
  const api = {
    game, list,
    has: (id) => !!mine()[id],
    count: () => list.filter((a) => mine()[a.id]).length,
    total: () => list.length,
    coinsFor: (a) => (a.coins === undefined ? ACH_COINS : a.coins),
    // every achievement with whether it is unlocked and how far along it is
    all(stats = {}) {
      return list.map((a) => {
        const got = !!mine()[a.id];
        const have = a.stat ? Math.max(0, Math.min(a.goal, Math.floor(Number(stats[a.stat]) || 0))) : got ? 1 : 0;
        return Object.assign({}, a, { got, have: got && a.stat ? a.goal : have, at: mine()[a.id] || 0 });
      });
    },
    unlock(id) {
      const a = list.find((x) => x.id === id);
      if (!a || mine()[id]) return null;
      rec = sanitizeAchievements(store && store.read());      // another tab may have written since
      if (mine()[id]) return null;
      mine()[id] = now();
      if (store) store.write(rec);
      pay(api.coinsFor(a), a);
      listeners.forEach((fn) => fn(a));
      return a;
    },
    // unlock everything whose stat has reached its goal; returns what was new
    check(stats = {}) {
      const fresh = [];
      for (const a of list) {
        if (!a.stat || mine()[a.id]) continue;
        if ((Number(stats[a.stat]) || 0) >= a.goal) { const got = api.unlock(a.id); if (got) fresh.push(got); }
      }
      return fresh;
    },
    reload() { rec = sanitizeAchievements(store && store.read()); },
    reset() { rec = sanitizeAchievements(store && store.read()); rec[game] = {}; if (store) store.write(rec); },
    onUnlock(fn) { listeners.push(fn); }
  };
  return api;
}

// ── TUTORIAL ──
// Steps are [{ id, text, touch, when(e), done(e, shown) }]. `e` is whatever the
// game counts while the lesson runs; `shown` is how long the step has been up.
// A step is shown once `when` holds (always, if it has none) and stays until
// `done`. A `filler` step only shows while no other has anything to say, and
// isn't counted in the progress.
export function createTutor(steps) {
  const t = { done: {}, step: null, shown: 0, finished: false };
  const real = steps.filter((s) => !s.filler);
  const api = {
    t, steps,
    get step() { return t.step; },
    get finished() { return t.finished; },
    progress: () => ({ done: real.filter((s) => t.done[s.id]).length, total: real.length }),
    // advance by dt with the game's counts; returns the step to show (or null)
    tick(dt, e) {
      if (t.finished) return null;
      if (t.step) {
        t.shown += dt;
        if (t.step.done(e, t.shown)) { t.done[t.step.id] = true; t.step = null; t.shown = 0; }
        else if (!t.step.filler) return t.step;
      }
      const next = steps.find((s) => !s.filler && !t.done[s.id] && (!s.when || s.when(e)));
      if (next) { if (t.step !== next) { t.step = next; t.shown = 0; } return t.step; }
      if (real.every((s) => t.done[s.id])) { t.finished = true; t.step = null; return null; }
      const filler = steps.find((s) => s.filler && !t.done[s.id]);
      if (filler && t.step !== filler) { t.step = filler; t.shown = 0; }
      return t.step;
    },
    skip() { t.finished = true; t.step = null; }
  };
  return api;
}

// ── LEVELS ──
// Every run earns XP; levels follow a curve like Glitch Pong's, flatter, to 30.
// xpToNext(L) is what level L takes to finish.
export const LEVEL_MAX = 30;
export const xpToNext = (level) => Math.round(250 * Math.pow(level, 1.25));
export function levelFromXp(xp) {
  let level = 1, left = Math.max(0, Math.floor(Number(xp) || 0));
  while (level < LEVEL_MAX && left >= xpToNext(level)) { left -= xpToNext(level); level++; }
  const need = level < LEVEL_MAX ? xpToNext(level) : 0;
  return { level, into: left, need, progress: need ? left / need : 1 };
}
export const xpForLevel = (level) => { let t = 0; for (let l = 1; l < level; l++) t += xpToNext(l); return t; };

// ── UPGRADES ──
// Bought with credits a run earns (each game's own currency, kept in its own
// save: arcade coins are never spent here). A game's `upgrades` are
// [{ id, name, desc, cost, max, grow }], each rank costing cost × grow^rank;
// its `tree` is [{ name, nodes: [id, ...] }]: a node needs the one above it
// in its branch to have a rank, and the n-th node of a branch needs player
// level TIER_LEVELS[n]. Ranks live in the save as flat `up_<id>` numbers so
// the save export carries them.
export const TIER_LEVELS = [1, 3, 6, 10];
export const rankOf = (save, id) => Math.max(0, Math.floor(Number(save && save['up_' + id]) || 0));
export function upgradeCost(u, rank) { return Math.round(u.cost * Math.pow(u.grow || 1.6, rank)); }
export function upgradeState(tree, upgrades, id, save, level) {
  const u = upgrades.find((x) => x.id === id);
  const branch = tree.find((b) => b.nodes.includes(id));
  const tier = branch ? branch.nodes.indexOf(id) : 0;
  const parent = tier > 0 ? branch.nodes[tier - 1] : null;
  const rank = rankOf(save, id), max = u.max || 1;
  const cost = rank < max ? upgradeCost(u, rank) : 0;
  const needLevel = TIER_LEVELS[Math.min(tier, TIER_LEVELS.length - 1)];
  const credits = Math.floor(Number(save && save.credits) || 0);
  let state;
  if (rank >= max) state = 'max';
  else if (parent && rankOf(save, parent) < 1) state = 'locked';
  else if (level < needLevel) state = 'level';
  else if (credits < cost) state = 'short';
  else state = 'buy';
  return { id, rank, max, cost, state, parent, needLevel, tier, short: Math.max(0, cost - credits) };
}
// Buys one rank if it can; changes `save` and returns true, or returns false.
export function buyUpgrade(tree, upgrades, id, save, level) {
  const st = upgradeState(tree, upgrades, id, save, level);
  if (st.state !== 'buy') return false;
  save.credits -= st.cost;
  save['up_' + id] = st.rank + 1;
  return true;
}
// Every rank a save holds, as { id: rank } (what a run is built with)
export function ranksOf(upgrades, save) {
  const out = {};
  for (const u of upgrades) out[u.id] = Math.min(u.max || 1, rankOf(save, u.id));
  return out;
}

// ── RECORDED SOUND ──
// Glitch Pong's own recorded effects (sounds/sfx), for the moments every
// cabinet shares. A game plays them through its own Web Audio graph, so its
// volume and mute apply; until a file has loaded, play() returns false and
// the game falls back to its synthesized sound.
export const SFX_DIR = '../sounds/sfx/';
export const SAMPLES = {
  hover: 'Button Hover.mp3',          // the pointer onto a button
  start: 'Game Start.mp3',            // a run begins
  over: 'Game Over.mp3',              // the last life, ball or backup
  glitch: 'Glitch Pulse.mp3',         // a controlled glitch lands
  dash: 'Dash Activation.mp3',        // the dash, or its cousin in each game
  ready: 'Dash Cooldown Ready.mp3',   // ...charged again
  trail: 'Dash Trail Movement.mp3',
  near: 'Near Miss Sound.mp3',        // a close call
  critical: 'Critical Moment (high heat + long rally).mp3',
  score: 'Score Sound.mp3',           // a sector or maze cleared
  teleport: 'Teleport Sound.mp3',     // something moved without crossing the space between
  juke: 'Juke Sound.mp3',
  combo: 'Combo Rally Build (if you add it).mp3',
  crowd: 'Clapping Crowd.mp3',        // the game beaten
  hit: 'Paddle Hit Sound.mp3',
  wall: 'Wall Bounce Sound.mp3'
};
export function createSampler(ctx, dest, dir = SFX_DIR) {
  const bufs = {}, asked = {};
  const load = (name) => {
    if (asked[name] || !SAMPLES[name] || !ctx) return;
    asked[name] = true;
    fetch(dir + encodeURIComponent(SAMPLES[name]))
      .then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
      .then((b) => ctx.decodeAudioData(b)).then((b) => { bufs[name] = b; }).catch(() => {});
  };
  return {
    preload(names = Object.keys(SAMPLES)) { names.forEach(load); },
    has: (name) => !!bufs[name],
    // { vol, rate, fade: seconds to fade out over (for the long ones) }
    play(name, o = {}) {
      load(name);
      const b = bufs[name];
      if (!b || !ctx) return false;
      const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
      src.buffer = b;
      src.playbackRate.value = o.rate || 1;
      g.gain.setValueAtTime(o.vol === undefined ? 0.6 : o.vol, t);
      if (o.fade) g.gain.setTargetAtTime(0.0001, t + Math.max(0, b.duration / (o.rate || 1) - o.fade), o.fade / 3);
      src.connect(g); g.connect(dest);
      src.start(t);
      return true;
    }
  };
}

// ── THE COUNTDOWN ── Glitch Pong's own 3 · 2 · 1 · GO art (assets/, 16:9
// frames with the glyph in the middle). drawCountdown draws it centred on
// (x, y), `h` tall, and returns false until the picture has loaded.
const COUNT_ART = {};
export function countdownArt(key) {
  if (typeof Image === 'undefined') return null;
  if (!COUNT_ART[key]) { const im = new Image(); im.src = `../assets/${key}.png`; COUNT_ART[key] = im; }
  return COUNT_ART[key];
}
export function drawCountdown(ctx, key, x, y, h, alpha = 1) {
  const im = countdownArt(key);
  if (!im || !im.complete || !im.naturalWidth) return false;
  const w = h * im.naturalWidth / im.naturalHeight;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = false;          // it's pixel art
  ctx.drawImage(im, x - w / 2, y - h / 2, w, h);
  ctx.restore();
  return true;
}

// ═══════════════════════════════════════════════════════════════════════════
// THE PAGE — screens and pop-ups, in the cabinet's own style
// ═══════════════════════════════════════════════════════════════════════════
const CSS = `
#kitToasts{position:fixed;right:14px;top:max(74px,9vh);z-index:90;display:flex;flex-direction:column;gap:8px;pointer-events:none;max-width:min(360px,80vw)}
.kit-toast{background:rgba(6,8,20,.94);border:1px solid rgba(255,210,122,.45);border-left:3px solid var(--amber);
  padding:9px 14px 9px 12px;font:15px/1.3 'Share Tech Mono',monospace;color:var(--text);
  box-shadow:0 0 24px rgba(255,210,122,.22);animation:kitIn .35s ease-out, kitOut .5s ease-in 3.9s forwards}
.kit-toast b{display:block;font:700 10px Orbitron,monospace;letter-spacing:.18em;color:var(--amber);margin-bottom:3px}
.kit-toast i{font-style:normal;color:var(--amber)}
@keyframes kitIn{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
@keyframes kitOut{to{opacity:0;transform:translateY(-8px)}}
#kitTutor{position:absolute;left:50%;top:var(--tutor-y,110px);transform:translateX(-50%);z-index:35;width:min(600px,92%);
  background:rgba(3,4,10,.86);border:1px solid rgba(255,210,122,.7);border-left:4px solid var(--amber);
  padding:9px 16px 12px;display:none;pointer-events:none;box-shadow:0 0 26px rgba(255,210,122,.16)}
#kitTutor.on{display:block}
#kitTutor b{display:block;font:700 10px Orbitron,monospace;letter-spacing:.18em;color:var(--amber);margin-bottom:5px}
#kitTutor p{font:16px/1.4 'Share Tech Mono',monospace;color:var(--text);text-align:center;margin:0}
body.portrait #kitTutor p{font-size:21px}
body.portrait #kitTutor b{font-size:12px}
.kit-diff{display:flex;flex-direction:column;gap:10px;width:min(420px,88vw)}
.kit-diff button{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:3px}
.kit-diff button small{font:13px/1.35 'Share Tech Mono',monospace;letter-spacing:.3px;text-transform:none;color:var(--muted)}
.kit-diff button.cur{outline:2px solid var(--amber);outline-offset:2px}
.kit-diff .best{font:12px 'Share Tech Mono',monospace;color:var(--amber);letter-spacing:.5px}
.kit-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:9px;width:min(760px,92vw);max-height:56vh;overflow:auto;padding:2px 4px 2px 2px}
.kit-ach{border:1px solid var(--line-s);background:rgba(8,12,28,.7);padding:9px 11px;text-align:left}
.kit-ach h3{font:700 11px Orbitron,monospace;letter-spacing:.12em;color:var(--text);margin:0 0 4px}
.kit-ach p{font:13px/1.35 'Share Tech Mono',monospace;color:var(--muted);margin:0}
.kit-ach .bar{height:4px;background:rgba(255,255,255,.08);margin-top:7px}
.kit-ach .bar i{display:block;height:100%;background:var(--cyan)}
.kit-ach .pay{float:right;font:12px 'Share Tech Mono',monospace;color:var(--amber)}
.kit-ach.got{border-color:rgba(255,210,122,.6);box-shadow:inset 0 0 18px rgba(255,210,122,.08)}
.kit-ach.got h3{color:var(--amber)}
.kit-ach.secret:not(.got){opacity:.6}
.kit-shop-head{display:flex;gap:22px;align-items:center;justify-content:center;flex-wrap:wrap;font:13px 'Share Tech Mono',monospace;color:var(--muted)}
.kit-shop-head b{font:22px VT323,monospace;color:var(--text);margin-left:6px}
.kit-shop-head .cr b{color:var(--amber)}
.kit-lv{width:min(420px,80vw);height:6px;background:rgba(255,255,255,.08);margin:2px auto 0}
.kit-lv i{display:block;height:100%;background:linear-gradient(90deg,var(--cyan),var(--pink))}
.kit-tree{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;width:min(820px,94vw);max-height:54vh;overflow:auto;padding:2px}
.kit-branch h4{font:700 11px Orbitron,monospace;letter-spacing:.2em;color:var(--cyan);margin:0 0 8px;text-align:center}
.kit-node{border:1px solid var(--line-s);background:rgba(8,12,28,.75);padding:8px 10px;margin-bottom:8px;text-align:left;cursor:pointer;position:relative}
.kit-node+.kit-node:before{content:'';position:absolute;left:50%;top:-9px;width:1px;height:8px;background:var(--line-s)}
.kit-node h3{font:700 11px Orbitron,monospace;letter-spacing:.08em;color:var(--text);margin:0 0 3px}
.kit-node p{font:13px/1.3 'Share Tech Mono',monospace;color:var(--muted);margin:0}
.kit-node .ns{display:flex;justify-content:space-between;margin-top:6px;font:12px 'Share Tech Mono',monospace}
.kit-node .pips{color:var(--amber);letter-spacing:2px}
.kit-node .tag{color:var(--muted)}
.kit-node.buy{border-color:rgba(255,210,122,.7);box-shadow:inset 0 0 16px rgba(255,210,122,.1)}
.kit-node.buy .tag{color:var(--amber)}
.kit-node.max{border-color:rgba(113,239,255,.55)}
.kit-node.max .tag{color:var(--cyan)}
.kit-node.locked,.kit-node.level{opacity:.5;cursor:default}
.kit-node:focus-visible{outline:2px solid var(--amber)}
body.portrait .kit-tree{grid-template-columns:1fr;max-height:60vh}
body.portrait .kit-node h3{font-size:13px}
body.portrait .kit-node p{font-size:16px}
body.portrait:has(#scrShop.on) #nullLine{display:none}
.kit-gain{display:flex;gap:16px;justify-content:center;flex-wrap:wrap;font:13px 'Share Tech Mono',monospace;color:var(--muted);margin:2px 0}
.kit-gain b{color:var(--text);font-weight:400}
.kit-gain .up{color:var(--amber);font:700 11px Orbitron,monospace;letter-spacing:.14em}
body.portrait .kit-gain{font-size:18px}
body.portrait .kit-gain .up{font-size:13px}
body.portrait .kit-grid{grid-template-columns:1fr 1fr;max-height:62vh}
body.portrait .kit-diff{width:min(520px,90vw)}
body.portrait .kit-diff button small{font-size:17px}
body.portrait:has(#scrDiff.on) #nullLine, body.portrait:has(#scrAchv.on) #nullLine{display:none}
@media (max-width:700px){#kitToasts{top:6px;left:50%;right:auto;transform:translateX(-50%);width:min(340px,90vw)}.kit-toast{font-size:14px}.kit-toast:not(:last-child){display:none}}
body.portrait .kit-ach h3{font-size:12px}
body.portrait .kit-ach p{font-size:15px}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// localStorage behind the store interface createAchievements wants
export const achievementStore = {
  read() { try { return JSON.parse(localStorage.getItem(ACH_KEY)); } catch (e) { return null; } },
  write(v) { try { localStorage.setItem(ACH_KEY, JSON.stringify(v)); } catch (e) {} }
};

// Puts the kit's screens and pop-ups into the page. `screens` is the element
// the page's .screen elements live in; `stage` the one the canvas is in.
// The page's own show(id) switches to the new screens like any other.
export function mountKit({ screens, stage, sfx = () => {}, hover = null }) {
  // the pointer onto a button makes Glitch Pong's hover sound (a mouse only:
  // on a touch screen it would play with every tap)
  if (hover) {
    let lastHover = 0;
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target && e.target.closest && e.target.closest('button, .kit-node');
      if (!b || b.disabled || (e.relatedTarget && b.contains(e.relatedTarget))) return;
      const now = performance.now();
      if (now - lastHover < 70) return;
      lastHover = now;
      hover();
    });
  }
  ['1', '2', '3', 'GO'].forEach(countdownArt);
  if (!document.getElementById('kitCss')) {
    const st = document.createElement('style');
    st.id = 'kitCss';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const toasts = document.createElement('div');
  toasts.id = 'kitToasts';
  document.body.appendChild(toasts);
  const tutor = document.createElement('div');
  tutor.id = 'kitTutor';
  tutor.innerHTML = '<b></b><p></p>';
  stage.appendChild(tutor);

  const diff = document.createElement('div');
  diff.id = 'scrDiff';
  diff.className = 'screen';
  diff.innerHTML = '<p class="eyebrow">Choose how hard</p><h2 class="st">DIFFICULTY</h2><div class="kit-diff"></div><button class="small kit-back" type="button">Back</button>';
  screens.appendChild(diff);

  const achv = document.createElement('div');
  achv.id = 'scrAchv';
  achv.className = 'screen';
  achv.innerHTML = '<p class="eyebrow"></p><h2 class="st">ACHIEVEMENTS</h2><div class="kit-grid"></div><button class="small kit-back" type="button">Back</button>';
  screens.appendChild(achv);

  const shopEl = document.createElement('div');
  shopEl.id = 'scrShop';
  shopEl.className = 'screen';
  shopEl.innerHTML = '<p class="eyebrow">Bought with credits from your runs</p><h2 class="st">UPGRADES</h2>' +
    '<div class="kit-shop-head"></div><div class="kit-lv"><i></i></div><div class="kit-tree"></div>' +
    '<div class="row"><button class="small kit-toggle" type="button"></button><button class="small kit-back" type="button">Back</button></div>';
  screens.appendChild(shopEl);

  let shownTutor = '';
  return {
    toast(title, text) {
      const el = document.createElement('div');
      el.className = 'kit-toast';
      el.innerHTML = `<b>${esc(title)}</b>${text}`;
      toasts.appendChild(el);
      setTimeout(() => el.remove(), 4500);
    },
    // the pop-up an unlock shows
    achievementToast(a, coins) {
      this.toast('ACHIEVEMENT UNLOCKED', `${esc(a.name)}${coins ? ` <i>+${coins} ◎</i>` : ''}<br><span style="color:var(--muted);font-size:13px">${esc(a.desc)}</span>`);
    },
    // the lesson's current step, or nothing
    tutor(step, progress, isTouch) {
      if (!step) { if (shownTutor) { tutor.classList.remove('on'); shownTutor = ''; } return; }
      const text = isTouch && step.touch ? step.touch : step.text;
      const head = step.filler ? 'TUTORIAL' : `TUTORIAL ${Math.min(progress.total, progress.done + 1)} / ${progress.total}`;
      const key = head + text;
      if (key === shownTutor) return;
      shownTutor = key;
      tutor.querySelector('b').textContent = head;
      tutor.querySelector('p').textContent = text;
      tutor.classList.add('on');
    },
    // fill the difficulty screen; onPick(id) when one is chosen, onBack() for Back
    difficulty({ current, bests = {}, onPick, onBack }) {
      const box = diff.querySelector('.kit-diff');
      box.innerHTML = DIFFICULTIES.map((d, i) =>
        `<button class="px-btn${i === 2 ? ' red' : ''}${d.id === current ? ' cur' : ''}" data-d="${d.id}" type="button">${d.name}<small>${esc(d.desc)}</small>${bests[d.id] ? `<span class="best">BEST ${Number(bests[d.id]).toLocaleString('en-US')}</span>` : ''}</button>`).join('');
      box.querySelectorAll('button').forEach((b) => { b.onclick = () => { sfx(); onPick(b.dataset.d); }; });
      diff.querySelector('.kit-back').onclick = () => { sfx(); onBack(); };
      const cur = box.querySelector('.cur') || box.querySelector('button');
      try { cur.focus({ preventScroll: true }); } catch (e) {}
    },
    // fill the upgrade screen. `save` holds credits and ranks; onBuy(id) buys
    // one rank (the game saves and refreshes); onToggle switches upgrades on
    // or off for runs; `title` is the level's name.
    shop({ tree, upgrades, save, level, title, enabled, onBuy, onToggle, onBack }) {
      const lv = levelFromXp(save.xp);
      shopEl.querySelector('.kit-shop-head').innerHTML =
        `<span>LEVEL<b>${lv.level}</b></span><span>${esc(title || '')}</span><span class="cr">CREDITS<b>${Math.floor(save.credits).toLocaleString('en-US')}</b></span>`;
      shopEl.querySelector('.kit-lv i').style.width = Math.round(lv.progress * 100) + '%';
      shopEl.querySelector('.kit-tree').innerHTML = tree.map((b) => `<div class="kit-branch"><h4>${esc(b.name)}</h4>` + b.nodes.map((id) => {
        const u = upgrades.find((x) => x.id === id);
        const st = upgradeState(tree, upgrades, id, save, level);
        const pips = Array.from({ length: st.max }, (_, i) => (i < st.rank ? '■' : '□')).join('');
        const tag = st.state === 'max' ? (st.max > 1 ? 'MAX' : 'OWNED')
          : st.state === 'locked' ? 'NEEDS ' + esc(upgrades.find((x) => x.id === st.parent).name)
          : st.state === 'level' ? `LEVEL ${st.needLevel}`
          : st.state === 'buy' ? `BUY ${st.cost.toLocaleString('en-US')} CR`
          : `${st.cost.toLocaleString('en-US')} CR`;
        return `<div class="kit-node ${st.state}" data-id="${id}" tabindex="0" role="button"><h3>${esc(u.name)}</h3><p>${esc(u.desc)}</p><div class="ns"><span class="pips">${pips}</span><span class="tag">${tag}</span></div></div>`;
      }).join('') + '</div>').join('');
      shopEl.querySelectorAll('.kit-node').forEach((n) => {
        const go = () => onBuy(n.dataset.id);
        n.onclick = go;
        n.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      });
      const tog = shopEl.querySelector('.kit-toggle');
      tog.textContent = 'Upgrades in runs: ' + (enabled ? 'On' : 'Off');
      tog.onclick = () => { sfx(); onToggle(); };
      shopEl.querySelector('.kit-back').onclick = () => { sfx(); onBack(); };
    },
    // what a finished run earned, for the game-over screen
    gainHtml({ xp, credits, before, after, titleOf }) {
      const a = levelFromXp(before), b = levelFromXp(after);
      const up = b.level > a.level ? `<span class="up">LEVEL UP · ${b.level}${titleOf ? ' · ' + esc(titleOf(b.level)) : ''}</span>` : `<span>LEVEL <b>${b.level}</b> · ${Math.round(b.progress * 100)}%</span>`;
      return `<div class="kit-gain"><span>+<b>${xp.toLocaleString('en-US')}</b> XP</span><span>+<b>${credits.toLocaleString('en-US')}</b> CR</span>${up}</div>`;
    },
    // fill the achievements screen from ach.all(stats)
    achievements({ ach, stats, onBack }) {
      const all = ach.all(stats);
      achv.querySelector('.eyebrow').textContent = `${ach.count()} of ${ach.total()} unlocked`;
      achv.querySelector('.kit-grid').innerHTML = all.map((a) => {
        const hide = a.secret && !a.got;
        const pct = a.stat ? Math.round((100 * a.have) / a.goal) : a.got ? 100 : 0;
        return `<div class="kit-ach${a.got ? ' got' : ''}${a.secret ? ' secret' : ''}">` +
          `<span class="pay">${a.got ? '✓' : `◎ ${ach.coinsFor(a)}`}</span>` +
          `<h3>${hide ? '???' : esc(a.name)}</h3><p>${hide ? 'A secret. Keep playing.' : esc(a.desc)}</p>` +
          (a.stat && !a.got && !hide && a.goal > 1 ? `<div class="bar"><i style="width:${pct}%"></i></div>` : '') + '</div>';
      }).join('');
      achv.querySelector('.kit-back').onclick = () => { sfx(); onBack(); };
    }
  };
}
