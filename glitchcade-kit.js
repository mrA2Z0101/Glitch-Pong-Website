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
body.portrait .kit-grid{grid-template-columns:1fr 1fr;max-height:62vh}
body.portrait .kit-diff{width:min(520px,90vw)}
body.portrait .kit-diff button small{font-size:17px}
body.portrait:has(#scrDiff.on) #nullLine, body.portrait:has(#scrAchv.on) #nullLine{display:none}
@media (max-width:700px){#kitToasts{top:6px;left:50%;right:auto;transform:translateX(-50%);width:min(340px,90vw)}.kit-toast{font-size:14px}}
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
export function mountKit({ screens, stage, sfx = () => {} }) {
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
