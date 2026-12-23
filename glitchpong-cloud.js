// ═══════════════════════════════════════════════════════════════════════════
// GAME CENTER SAVE (the iPhone app only)
// Keeps a copy of the player's save in their Game Center account, so progress
// survives a deleted app and follows them to another iPhone. The save is the
// one GlitchSave exports (glitchpong-site.js); the native half is
// ios-app/ios/App/App/GlitchGameCenterPlugin.swift, the same plugin that sends
// the leaderboards and achievements (glitchpong-native.js). Without that
// plugin, or with saves switched off in capacitor.config.json
// (plugins.GlitchGameCenter.saves), this does nothing and progress stays on
// the device as before.
// ═══════════════════════════════════════════════════════════════════════════
const GlitchCloud = (function () {
  const SAVE_NAME = "glitch-pong-progress";
  // What this device last knew Game Center to hold: { player, hash, at }.
  const STATE_KEY = "glitchPong_cloudSync_v1";
  // Set just before a restored save reloads the page, read once by the next page.
  const RESTORED_KEY = "glitchPong_cloudRestored";
  const SETTLE_MS = 4000;       // wait this long after progress changes before saving
  const RESTORE_GUARD_MS = 60000;

  let plugin = null;
  let player = null;            // { id, name } once signed in
  let phase = "off";            // off | connecting | signed-out | syncing | synced | waiting | conflict | restoring | error
  let info = {};                // what the phase needs shown: summaries, a message
  let isIdle = () => false;     // the game says when a reload would interrupt nothing
  let tail = Promise.resolve();
  let queued = false;
  let settleTimer = 0;
  let booted = false;
  let bootedAt = 0;
  let restoredOnLoad = false;

  // ── Comparing saves ────────────────────────────────────────────────────
  // JSON with sorted keys: two saves with the same contents give the same text.
  function stable(v) {
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    if (v && typeof v === "object") {
      return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
    }
    return JSON.stringify(v === undefined ? null : v);
  }

  // cyrb53: a short fingerprint, enough to tell two saves apart.
  function fingerprint(text) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  // Counters that only ever go up. A save that is behind on none of them has
  // every bit of progress the other one has.
  function progressOf(save) {
    const prog = save.glitchPong_progression_v1 || {};
    const wallet = save.glitchcade_wallet_v1 || {};
    const ach = save.glitchPong_achievements_v1 || {};
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return [
      n(prog.prestigeRank), n(prog.totalXP), n(prog.matchesPlayed), n(prog.wins),
      n(wallet.earned), Object.keys(ach.unlocked || {}).length
    ];
  }

  // Reads a save's text into what the comparison needs, or null if it isn't a save.
  // Both sides go through GlitchSave.parse, so they are cleaned the same way.
  function describe(text) {
    const result = typeof text === "string" && text ? window.GlitchSave.parse(text) : { ok: false };
    if (!result.ok) return null;
    const progress = progressOf(result.save);
    const s = result.summary;
    return {
      save: result.save,
      hash: fingerprint(stable(result.save)),
      progress,
      empty: progress.every((x) => x === 0) && !s.coins,
      summary: { level: s.level, wins: s.wins, matches: s.matches, coins: s.coins, achievements: s.achievements }
    };
  }

  // What to do with this device's save and Game Center's.
  //   local, cloud: describe() results (cloud is null when Game Center holds nothing)
  //   synced:       the fingerprint Game Center held when this device last synced
  //   known:        that sync was with the player signed in now
  // Returns "match" | "idle" | "upload" | "adopt" | "ask".
  function decide({ local, cloud, synced, known }) {
    const here = local && !local.empty;
    if (!cloud) return here ? "upload" : "idle";
    if (local && local.hash === cloud.hash) return "match";
    if (!here) return cloud.empty ? "idle" : "adopt";
    if (cloud.empty) return "upload";
    const ahead = local.progress.some((x, i) => x > cloud.progress[i]);
    const behind = local.progress.some((x, i) => x < cloud.progress[i]);
    // Never synced as this player: the two saves may have nothing to do with each
    // other. Ask, unless they hold the same progress and differ only in settings.
    if (!known || !synced) return ahead || behind ? "ask" : "upload";
    if (synced === cloud.hash) return "upload";          // only this device moved on
    if (synced === local.hash) return "adopt";           // only another device moved on
    // Both moved on. If one holds all the progress of the other, it wins.
    if (ahead && behind) return "ask";
    return behind ? "adopt" : "upload";
  }

  // ── What this device remembers ─────────────────────────────────────────
  function loadState() {
    try {
      const v = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      if (v && typeof v.player === "string" && typeof v.hash === "string") return v;
    } catch (e) {}
    return { player: "", hash: "", at: 0 };
  }

  function saveState(hash) {
    try { localStorage.setItem(STATE_KEY, JSON.stringify({ player: player.id, hash, at: Date.now() })); } catch (e) {}
  }

  // ── Status, for the Save Data screen and the main menu ─────────────────
  function status() {
    return Object.assign({ phase, player: player ? player.name : "", savedAt: loadState().at || 0 }, info);
  }

  function set(next, extra) {
    phase = next;
    info = extra || {};
    try { window.dispatchEvent(new CustomEvent("glitchpong:cloud", { detail: status() })); } catch (e) {}
    return status();
  }

  // ── Syncing ────────────────────────────────────────────────────────────
  // choice: "device" keeps this device's save, "cloud" takes Game Center's;
  // with neither, decide() picks.
  function sync(choice) {
    if (!player || !plugin) return Promise.resolve(status());
    // One at a time, and a plain sync that is already waiting its turn covers this one.
    if (!choice && queued) return tail;
    if (!choice) queued = true;
    tail = tail.then(() => {
      if (!choice) queued = false;
      return run(choice);
    }).catch(() => set("error"));
    return tail;
  }

  async function run(choice) {
    if (!player) return status();
    const signedInAs = player.id;
    if (phase !== "conflict" && phase !== "waiting") set("syncing");

    let cloudText = null;
    try {
      const found = await plugin.loadSave({ name: SAVE_NAME });
      if (found && found.found && typeof found.data === "string") cloudText = found.data;
    } catch (e) {
      return set("error");
    }
    if (!player || player.id !== signedInAs) return status();   // signed out meanwhile

    const cloud = describe(cloudText);
    if (cloudText && !cloud) {
      // Written by a newer version of the game: leave it alone rather than overwrite it.
      let version = 0;
      try { version = Number(JSON.parse(cloudText).version) || 0; } catch (e) {}
      if (version > 1) return set("error", { newer: true });
    }

    // One snapshot, so what is compared is what is uploaded.
    const localText = window.GlitchSave.snapshot();
    const local = describe(localText);
    const state = loadState();
    const known = state.player === player.id;

    let action = choice === "device" ? "upload"
      : choice === "cloud" ? (cloud ? "adopt" : "idle")
      : decide({ local, cloud, synced: state.hash, known });

    if (action === "adopt" && !choice) {
      // Restoring reloads the game. Never twice in a row unasked, and never mid-match.
      if (restoredOnLoad && Date.now() - bootedAt < RESTORE_GUARD_MS) action = "ask";
      else if (!isIdle()) return set("waiting", { cloud: cloud.summary });
    }

    if (action === "match") { saveState(cloud.hash); return set("synced"); }
    if (action === "idle") return set("synced");
    if (action === "ask") return set("conflict", { device: local ? local.summary : null, cloud: cloud.summary });

    if (action === "upload") {
      if (!local) return set("synced");
      try { await plugin.storeSave({ name: SAVE_NAME, data: localText }); }
      catch (e) { return set("error"); }
      if (!player || player.id !== signedInAs) return status();
      saveState(local.hash);
      return set("synced");
    }

    // adopt: Game Center's save replaces this device's, then the game restarts with it.
    saveState(cloud.hash);
    try { sessionStorage.setItem(RESTORED_KEY, "1"); } catch (e) {}
    window.GlitchSave.apply(cloud.save);
    set("restoring", { cloud: cloud.summary });
    setTimeout(() => window.location.reload(), 900);
    return status();
  }

  // Progress changed: save it once things settle (a match pays out in several steps).
  function saveSoon() {
    if (!player) return;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => sync(), SETTLE_MS);
  }

  function onPlayer(answer) {
    if (!answer || !answer.saves) { player = null; return set("off"); }
    if (!answer.signedIn || !answer.playerId) { player = null; return set("signed-out"); }
    player = { id: String(answer.playerId), name: String(answer.name || "") };
    sync();
  }

  function boot() {
    if (booted) return;
    booted = true;
    bootedAt = Date.now();
    plugin = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.GlitchGameCenter) || null;
    if (!plugin || !window.GlitchSave || typeof window.GlitchSave.snapshot !== "function") return;
    try {
      restoredOnLoad = sessionStorage.getItem(RESTORED_KEY) === "1";
      sessionStorage.removeItem(RESTORED_KEY);
    } catch (e) {}

    set("connecting");
    // Game Center calls back again if the player signs in or out in Settings,
    // and when another device saves.
    try {
      plugin.addListener("change", onPlayer);
      plugin.addListener("saveChanged", () => sync());
    } catch (e) {}
    plugin.signIn().then(onPlayer, () => set("off"));

    // Leaving the app saves what changed; coming back picks up another device's save.
    document.addEventListener("visibilitychange", () => { clearTimeout(settleTimer); sync(); });
    window.addEventListener("glitchcade:wallet", saveSoon);
    window.addEventListener("glitchpong:achievement", saveSoon);
  }

  // Called by the game once its menus exist. isIdle() is true on the main menu,
  // where restoring a save (which reloads the page) interrupts nothing.
  function attach(hooks) {
    if (hooks && typeof hooks.isIdle === "function") isIdle = hooks.isIdle;
    boot();
  }

  // The game is back on its main menu: a good moment to save, or to restore.
  function nudge() { if (booted && player) { clearTimeout(settleTimer); sync(); } }

  return {
    attach, nudge, status, sync,
    keepDevice: () => sync("device"),
    useCloud: () => sync("cloud"),
    decide, describe, SAVE_NAME
  };
})();
window.GlitchCloud = GlitchCloud;
