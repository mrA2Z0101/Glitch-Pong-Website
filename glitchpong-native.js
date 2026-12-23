"use strict";

// The iPhone app's native side, as the game sees it: haptics, Game Center and the
// app's Home Screen icon.
//
// The app's Swift code (ios-app/ios/App/App/Glitch*Plugin.swift) registers three
// Capacitor plugins, and Capacitor puts them on window.Capacitor.Plugins. This file
// talks to them for everything except the Game Center save, which has a file of its
// own (glitchpong-cloud.js) and uses the same Game Center plugin. Where the plugins
// are missing (the website, or a test) every call here does nothing and returns
// false, so glitchpong-site.js never has to ask where it is running.
//
// What a haptic feels like is decided here, not in Swift: the app only plays the
// list of taps and rumbles it is handed. See docs/haptics.md, docs/game-center.md
// and docs/app-icons.md.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GlitchNative = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  let injected = null;   // tests hand in their own plugins with use()
  function plugin(name) {
    try {
      const plugins = injected || (root && root.Capacitor && root.Capacitor.Plugins);
      return (plugins && plugins[name]) || null;
    } catch (e) { return null; }
  }
  const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  // A plugin call that fails (no haptic engine in the simulator, Game Center
  // signed out) must never reach the game as an unhandled rejection.
  function call(p, method, options) {
    try { return Promise.resolve(p[method](options)); } catch (e) { return Promise.reject(e); }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // HAPTICS
  //
  // A pattern is a list of events:
  //   t  when it starts, in seconds from the start of the pattern
  //   i  intensity, 0 to 1 (how hard)
  //   s  sharpness, 0 to 1 (0 is a dull thud, 1 is a crisp tick)
  //   d  how long it lasts, in seconds. Leave it out for a single tap.
  // To change how something feels, change its line in PATTERNS.
  // ═══════════════════════════════════════════════════════════════════════
  const tap = (t, i, s) => ({ t, i, s });
  const buzz = (t, i, s, d) => ({ t, i, s, d });

  const PATTERNS = {
    // `heat` is 0 to 1. Your own return: harder and crisper as the rally heats up.
    hit:      (heat) => [tap(0, 0.5 + 0.5 * heat, 0.5 + 0.35 * heat)],
    strike:   () => [tap(0, 1, 1), buzz(0.03, 0.8, 0.4, 0.14)],          // a Power Strike return
    rival:    (heat) => [tap(0, 0.18 + 0.12 * heat, 0.25)],             // the other paddle's return
    dash:     () => [tap(0, 1, 0.15), buzz(0.015, 0.6, 0.05, 0.1)],      // a low thud
    powerup:  () => [tap(0, 0.5, 0.9), tap(0.06, 0.7, 0.9)],
    scored:   () => [tap(0, 0.7, 0.6), tap(0.09, 1, 0.8)],
    conceded: () => [buzz(0, 0.9, 0.05, 0.28)],
    // Critical Heat. The game plays this once a second for as long as it lasts,
    // and each one runs just over a second, so it feels like one steady rumble.
    critical: () => [buzz(0, 0.32, 0.12, 1.05)],
    // The Eye
    eyeWake:     () => [tap(0, 0.6, 0.1), tap(0.28, 0.8, 0.1), tap(0.56, 1, 0.1), buzz(0.6, 0.5, 0.1, 0.35)],
    eyeArrive:   () => [tap(0, 1, 0.2), buzz(0.02, 1, 0.05, 0.45), tap(0.5, 0.6, 0.7)],   // its lids burst open
    eyeShot:     () => [tap(0, 0.85, 1), tap(0.07, 0.55, 1)],            // one of its shots is coming at you
    eyeBlock:    () => [tap(0, 1, 0.35)],
    eyeHit:      () => [buzz(0, 1, 0, 0.4)],                             // a shot got past you
    eyeSurvived: () => [tap(0, 0.6, 0.5), tap(0.1, 0.8, 0.6), tap(0.2, 1, 0.7)],
    // Around the match
    count:  () => [tap(0, 0.4, 0.5)],                                    // 3, 2, 1
    go:     () => [tap(0, 0.9, 0.7)],
    win:    () => [tap(0, 0.7, 0.5), tap(0.12, 0.8, 0.6), tap(0.24, 0.9, 0.7), tap(0.4, 1, 0.9), buzz(0.42, 0.6, 0.3, 0.3)],
    lose:   () => [buzz(0, 0.7, 0, 0.45)],
    unlock: () => [tap(0, 0.6, 0.8), tap(0.1, 0.9, 0.8)],                // an achievement, the daily reward
    ui:     () => [tap(0, 0.3, 0.6)]                                     // a menu button
  };

  // The setting in Settings → Controls. LIGHT plays everything at about half strength.
  const LEVELS = { off: 0, light: 0.55, full: 1 };
  const HAPTICS_KEY = "glitchPong_haptics_v1";
  const RUMBLE = "rumble";         // the one pattern that is stopped early: Critical Heat
  const MIN_GAP_MS = 30;           // the same pattern can't fire twice inside this

  let level = "full";
  try {
    const saved = JSON.parse(root.localStorage.getItem(HAPTICS_KEY) || "null");
    if (saved && Object.prototype.hasOwnProperty.call(LEVELS, saved.level)) level = saved.level;
  } catch (e) {}
  const lastPlayed = {};

  // The events for a pattern at the current setting, or null if nothing should play.
  function build(name, arg) {
    const make = PATTERNS[name];
    const scale = LEVELS[level];
    if (!make || !scale) return null;
    return make(clamp01(arg)).map((e) => {
      const out = { t: Math.max(0, e.t), i: clamp01(e.i * scale), s: clamp01(e.s) };
      if (e.d > 0) out.d = e.d;
      return out;
    });
  }

  const haptics = {
    PATTERNS, LEVELS, KEY: HAPTICS_KEY, build,
    get available() { return !!plugin("GlitchHaptics"); },
    get level() { return level; },
    set level(next) {
      if (!Object.prototype.hasOwnProperty.call(LEVELS, next)) return;
      level = next;
      try { root.localStorage.setItem(HAPTICS_KEY, JSON.stringify({ level })); } catch (e) {}
      if (level === "off") haptics.stop();
    },
    // Plays a pattern by name. `arg` is the Heat (0 to 1) for the ones that use it.
    play(name, arg) {
      const p = plugin("GlitchHaptics");
      if (!p) return false;
      const events = build(name, arg);
      if (!events) return false;
      const now = Date.now();
      if (now - (lastPlayed[name] || 0) < MIN_GAP_MS) return false;
      lastPlayed[name] = now;
      const options = { events };
      if (name === "critical") options.key = RUMBLE;
      call(p, "play", options).catch(() => {});
      return true;
    },
    // Cuts the Critical Heat rumble short (the point ended, the game was paused).
    stop() {
      const p = plugin("GlitchHaptics");
      if (!p) return false;
      call(p, "stop", { key: RUMBLE }).catch(() => {});
      return true;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════
  // GAME CENTER
  //
  // These ids have to exist in App Store Connect before anything shows up:
  // docs/game-center.md lists them with the settings to give each one.
  // Never rename one after release. Game Center files scores under the id.
  // ═══════════════════════════════════════════════════════════════════════
  const LEADERBOARDS = {
    rally: "glitchpong.lb.longest_rally",   // the longest rally you have ever had
    eye: "glitchpong.lb.eye_survivals",     // how many times you have survived the Eye
    daily: "glitchpong.lb.daily_score"      // today's Daily Glitch score (resets every day)
  };
  // The game's own achievement id (ACHIEVEMENTS in glitchpong-site.js) → Game Center's.
  const achievementId = (id) => `glitchpong.ach.${id}`;

  const gc = { signedIn: false, name: "", listening: false, scores: {}, achievements: {}, watchers: [] };

  function setAuth(result) {
    const signedIn = !!(result && result.signedIn);
    const name = signedIn && typeof result.name === "string" ? result.name.slice(0, 60) : "";
    const changed = signedIn !== gc.signedIn || name !== gc.name;
    if (!signedIn || name !== gc.name) { gc.scores = {}; gc.achievements = {}; }   // someone else: send it all again
    gc.signedIn = signedIn;
    gc.name = name;
    if (changed) gc.watchers.slice().forEach((fn) => { try { fn(gameCenter.state); } catch (e) {} });
  }

  const gameCenter = {
    LEADERBOARDS, achievementId,
    get available() { return !!plugin("GlitchGameCenter"); },
    get state() { return { signedIn: gc.signedIn, name: gc.name }; },
    // Called with the new state whenever the player signs in or out.
    onChange(fn) {
      gc.watchers.push(fn);
      return () => { const i = gc.watchers.indexOf(fn); if (i >= 0) gc.watchers.splice(i, 1); };
    },
    // Asks Game Center who is playing. iOS shows its own sign-in sheet the first
    // time if nobody is signed in. Resolves to true once a player is signed in.
    signIn() {
      const p = plugin("GlitchGameCenter");
      if (!p) return Promise.resolve(false);
      if (!gc.listening) {
        gc.listening = true;
        try { p.addListener("change", setAuth); } catch (e) {}
      }
      return call(p, "signIn").then((result) => { setAuth(result); return gc.signedIn; }, () => { setAuth(null); return false; });
    },
    // Sends a score to one of LEADERBOARDS. `rally` and `eye` only ever go up, so a
    // value that has already been sent is skipped.
    submit(board, value) {
      const p = plugin("GlitchGameCenter");
      const id = LEADERBOARDS[board];
      const score = Math.floor(Number(value) || 0);
      if (!p || !id || !gc.signedIn || score <= 0) return false;
      if (board !== "daily" && (gc.scores[board] || 0) >= score) return false;
      const before = gc.scores[board];
      gc.scores[board] = score;
      call(p, "submitScore", { leaderboardId: id, score }).catch(() => { gc.scores[board] = before; });
      return true;
    },
    // `list` is GlitchAchievements.list(). Sends the ones that have moved on since
    // the last call and returns how many that was. A secret achievement is only
    // sent once it is unlocked: Game Center reveals a hidden one at the first progress.
    report(list) {
      const p = plugin("GlitchGameCenter");
      if (!p || !gc.signedIn || !Array.isArray(list)) return 0;
      const moved = [];
      for (const a of list) {
        if (!a || typeof a.id !== "string") continue;
        const percent = a.unlockedAt ? 100 : a.secret ? 0 : Math.floor(99 * clamp01((Number(a.progress) || 0) / Math.max(1, Number(a.goal) || 1)));
        if (percent <= (gc.achievements[a.id] || 0)) continue;
        moved.push({ key: a.id, before: gc.achievements[a.id], id: achievementId(a.id), percent });
        gc.achievements[a.id] = percent;
      }
      if (!moved.length) return 0;
      call(p, "reportAchievements", { achievements: moved.map((m) => ({ id: m.id, percent: m.percent })) })
        .catch(() => { moved.forEach((m) => { gc.achievements[m.key] = m.before; }); });
      return moved.length;
    },
    // Everything that can change in a match, in one call.
    sync(now) {
      if (!gc.signedIn || !now) return;
      gameCenter.submit("rally", now.rally);
      gameCenter.submit("eye", now.eye);
      gameCenter.report(now.achievements);
    },
    // Opens Game Center over the game. `view` is "leaderboards", "achievements"
    // or "dashboard"; `board` is one of LEADERBOARDS to open straight to it
    // (iOS 18 and later; before that the list of leaderboards opens).
    show(view, board) {
      const p = plugin("GlitchGameCenter");
      if (!p || !gc.signedIn) return false;
      const options = { view: view || "dashboard" };
      if (board && LEADERBOARDS[board]) options.leaderboardId = LEADERBOARDS[board];
      call(p, "show", options).catch(() => {});
      return true;
    }
  };

  // ═══════════════════════════════════════════════════════════════════════
  // APP ICON
  //
  // The icon on the Home Screen, picked in the Store's APP ICONS tab. An icon's
  // name here is its id in the Store catalog (APP_ICONS in glitchpong-cosmetics.js);
  // "default" is the one the app came with. The phone keeps which icon is on, so
  // the game asks it instead of remembering.
  // ═══════════════════════════════════════════════════════════════════════
  const ICON_ID_RE = /^[a-z0-9]{1,40}$/;
  function iconAnswer(result) {
    const icon = result && typeof result.icon === "string" && ICON_ID_RE.test(result.icon) ? result.icon : "default";
    return { supported: !!(result && result.supported), icon };
  }

  const appIcon = {
    get available() { return !!plugin("GlitchAppIcon"); },
    // Resolves to { supported, icon }: whether this device can change the icon,
    // and the one that is on now. Never rejects.
    get() {
      const p = plugin("GlitchAppIcon");
      if (!p) return Promise.resolve(iconAnswer(null));
      return call(p, "get").then(iconAnswer, () => iconAnswer(null));
    },
    // Changes the icon. iOS shows its own notice when it has. Resolves to the same
    // { supported, icon } as get(); rejects if the icon was not changed.
    set(id) {
      const p = plugin("GlitchAppIcon");
      if (!p || typeof id !== "string" || !ICON_ID_RE.test(id)) return Promise.reject(new Error("The app icon can't be changed here."));
      return call(p, "set", { icon: id }).then(iconAnswer);
    }
  };

  return {
    haptics, gameCenter, appIcon,
    // For tests: stand-in plugins, in place of window.Capacitor.Plugins.
    use(plugins) { injected = plugins || null; }
  };
});
