"use strict";

// DAILY GLITCH — one challenge a day in the iPhone app: an arena and a rule twist,
// the same for every player, played against the Medium AI.
//
// The day is the UTC date, not the player's local one. Everyone is on the same
// challenge at the same moment, and it changes when the Game Center leaderboard for
// the day's score resets (see docs/game-center.md). The menu shows a countdown, so a
// change in the middle of someone's afternoon is not a surprise.
//
// Nothing here touches the page or the clock on its own: glitchpong-site.js passes in
// the time and the match result, and tests/daily.test.mjs runs it under Node.
// See docs/daily-glitch.md.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GlitchDaily = api;
})(typeof self !== "undefined" ? self : this, function () {
  const KEY = "glitchPong_daily_v1";
  const DAY_MS = 86400000;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  // Every arena the daily can land on: all of them but THE EYE'S LAIR, which a
  // player has to earn. tests/daily.test.mjs fails if this and ARENA_REGISTRY in
  // glitchpong-site.js drift apart.
  const ARENAS = [
    "classic", "matrix", "construct", "blackhole", "penalty", "overflow", "leak",
    "defrag", "freefall", "coolant", "rooftop", "beat", "bricks", "tilt", "portal",
    "train", "echo", "panic", "archive"
  ];

  // A twist changes a few of the match rules (STANDARD_RULES in glitchpong-site.js).
  // None of them makes a match shorter or the ball slower, so a daily match counts
  // for XP, coins and achievements like any other match against the AI.
  // `not` lists arenas a twist would do nothing on, or be unfair on.
  const TWISTS = [
    { id: "overclock", name: "OVERCLOCK", desc: "Serves are fast, and every return adds more speed than usual.", rules: { startSpeed: 8, speedGain: 1.4 } },
    { id: "heatwave", name: "HEATWAVE", desc: "Heat builds almost twice as fast, so the Eye comes early.", rules: { heatRate: 1.8 } },
    { id: "nolimit", name: "NO LIMITER", desc: "The ball has no top speed.", rules: { maxSpeed: 0, speedGain: 1.3 } },
    { id: "surge", name: "POWER SURGE", desc: "Power-ups appear far more often.", rules: { powerups: "frequent" }, not: ["archive"] },
    { id: "micro", name: "MICRO BALL", desc: "The ball is 30% smaller.", rules: { ballSize: 0.7 }, not: ["panic"] },
    { id: "heavy", name: "HEAVY BALL", desc: "The ball is half as big again and picks up speed faster.", rules: { ballSize: 1.5, speedGain: 1.3 } },
    { id: "marathon", name: "MARATHON", desc: "First to 11 points, not 7.", rules: { winScore: 11 } }
  ];

  const DIFFICULTY = "medium";

  // What a match is worth on the day's leaderboard.
  const SCORE = { win: 1000, point: 100, conceded: -50, rallyHit: 20, rallyCap: 50, eye: 300 };

  // Coins for the first win of the day: 15, plus 2 for each day the streak is
  // already running, up to 25. (A win also pays its usual 10.)
  const REWARD = { base: 15, perDay: 2, maxDays: 5 };

  // ── Deterministic helpers (the same recipes as the arcade's daily board) ──
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── Days ──
  function dayKey(now = Date.now()) { return new Date(now).toISOString().slice(0, 10); }
  function dayNumber(key) {
    if (!DATE_RE.test(key)) return NaN;
    const [y, m, d] = key.split("-").map(Number);
    const n = Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
    return Number.isFinite(n) && keyOfDay(n) === key ? n : NaN;   // 2026-02-31 is not a day
  }
  function keyOfDay(n) { return new Date(n * DAY_MS).toISOString().slice(0, 10); }
  function msUntilNext(now = Date.now()) { return DAY_MS - (((now % DAY_MS) + DAY_MS) % DAY_MS); }

  // ── Today's challenge ──
  // Arenas and twists are dealt like cards: each list is shuffled, played through
  // once, and shuffled again. So every arena comes round every 19 days, and the
  // same one never turns up two days running.
  function dealt(list, cycle, salt) {
    const shuffle = (c) => {
      const rand = mulberry32(hashStr(`gp_daily_${salt}_${c}`));
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const keep = a[i]; a[i] = a[j]; a[j] = keep;
      }
      return a;
    };
    const order = shuffle(cycle);
    // A new deal never opens with the card the last one closed on.
    if (cycle > 0 && list.length > 2 && order[0] === shuffle(cycle - 1)[list.length - 1]) {
      const keep = order[0]; order[0] = order[1]; order[1] = keep;
    }
    return order;
  }

  function challenge(key = dayKey()) {
    const day = dayNumber(key);
    if (!Number.isFinite(day) || day < 0) return null;
    const arena = dealt(ARENAS, Math.floor(day / ARENAS.length), "arena")[day % ARENAS.length];
    const deal = dealt(TWISTS, Math.floor(day / TWISTS.length), "twist");
    // If today's twist doesn't suit today's arena, take the next one in the deal.
    let twist = deal[day % TWISTS.length];
    for (let step = 1; step < TWISTS.length && (twist.not || []).includes(arena); step++) {
      twist = deal[(day + step) % TWISTS.length];
    }
    return {
      date: key,
      day,
      arena,
      twist: { id: twist.id, name: twist.name, desc: twist.desc },
      rules: Object.assign({}, twist.rules),
      difficulty: DIFFICULTY
    };
  }

  // ── Score ──
  // `match` is { won, playerScore, opponentScore, bestRally, eyeSurvivals }.
  function score(match) {
    const m = match || {};
    const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
    const rally = Math.min(SCORE.rallyCap, whole(m.bestRally));
    const parts = [
      { label: "WIN", points: m.won ? SCORE.win : 0 },
      { label: "POINTS SCORED", points: whole(m.playerScore) * SCORE.point },
      { label: "POINTS CONCEDED", points: whole(m.opponentScore) * SCORE.conceded },
      { label: "LONGEST RALLY", points: rally * SCORE.rallyHit },
      { label: "EYE SURVIVED", points: whole(m.eyeSurvivals) * SCORE.eye }
    ];
    return { total: Math.max(0, parts.reduce((sum, p) => sum + p.points, 0)), parts };
  }

  // ── The player's record ──
  // day/attempts/best/won describe one day's tries; lastWin/streak carry over.
  function fresh() {
    return { day: "", attempts: 0, best: 0, won: false, lastWin: "", streak: 0, bestStreak: 0, wins: 0 };
  }

  // Keeps only well-formed fields, so a hand-edited save can't put anything odd in.
  function sanitize(v) {
    const out = fresh();
    if (!v || typeof v !== "object") return out;
    const date = (x) => (typeof x === "string" && DATE_RE.test(x) && Number.isFinite(dayNumber(x)) ? x : "");
    const int = (x, max) => Math.max(0, Math.min(max, Math.floor(Number(x) || 0)));
    out.day = date(v.day);
    out.attempts = int(v.attempts, 1e6);
    out.best = int(v.best, 1e7);
    out.won = v.won === true;
    out.lastWin = date(v.lastWin);
    out.streak = out.lastWin ? Math.max(1, int(v.streak, 1e5)) : 0;
    out.bestStreak = Math.max(out.streak, int(v.bestStreak, 1e5));
    out.wins = Math.max(out.lastWin ? 1 : 0, int(v.wins, 1e6));
    if (!out.day) { out.attempts = 0; out.best = 0; out.won = false; }
    return out;
  }

  function reward(streakDay) {
    return REWARD.base + REWARD.perDay * Math.min(REWARD.maxDays, Math.max(0, Math.floor(streakDay) - 1));
  }

  // A streak is alive if the last win was today or yesterday.
  function liveStreak(s, today) {
    const gap = dayNumber(today) - dayNumber(s.lastWin);
    return s.lastWin && (gap === 0 || gap === 1) ? s.streak : 0;
  }

  // What the menu shows on `today`.
  function view(state, today = dayKey()) {
    const s = sanitize(state);
    const onToday = s.day === today;
    const streak = liveStreak(s, today);
    const wonToday = s.lastWin === today;
    return {
      streak,
      bestStreak: s.bestStreak,
      wonToday,
      attempts: onToday ? s.attempts : 0,
      best: onToday ? s.best : 0,
      // What the next win pays. Nothing more once today's is in.
      reward: wonToday ? 0 : reward(streak + 1),
      wins: s.wins
    };
  }

  // Writes one finished match into the record. Returns the new record and what
  // the match earned: { state, score, parts, coins, firstWin, newBest, streak }.
  function record(state, today, match) {
    const s = sanitize(state);
    const result = score(match);
    if (s.day !== today) { s.day = today; s.attempts = 0; s.best = 0; s.won = false; }
    s.attempts += 1;
    const newBest = result.total > s.best;
    if (newBest) s.best = result.total;
    let coins = 0, firstWin = false;
    if (match && match.won) {
      s.won = true;
      if (s.lastWin !== today) {
        firstWin = true;
        s.streak = liveStreak(s, today) + 1;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        s.lastWin = today;
        s.wins += 1;
        coins = reward(s.streak);
      }
    }
    return { state: s, score: result.total, parts: result.parts, coins, firstWin, newBest, streak: liveStreak(s, today) };
  }

  return {
    KEY, ARENAS, TWISTS, DIFFICULTY, SCORE, REWARD,
    dayKey, dayNumber, keyOfDay, msUntilNext,
    challenge, score, reward, fresh, sanitize, view, record
  };
});
