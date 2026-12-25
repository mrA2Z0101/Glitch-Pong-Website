// Generated from the user's Glitch Pong extension build.
// Website wrapper + original game logic.

window.chrome = window.chrome || {};
window.chrome.runtime = window.chrome.runtime || {};
if (typeof window.chrome.runtime.getURL !== "function") {
  window.chrome.runtime.getURL = function getURL(path) {
    return path;
  };
}

function resolveAssetPath(path) {
  const isExtensionContext = typeof window !== "undefined" && window.location && (
    window.location.protocol === "chrome-extension:" ||
    window.location.protocol === "moz-extension:" ||
    window.location.protocol === "edge-extension:"
  );

  if (isExtensionContext &&
    typeof window.chrome !== "undefined" &&
    window.chrome.runtime &&
    typeof window.chrome.runtime.getURL === "function") {
    try {
      return window.chrome.runtime.getURL(path);
    } catch (error) {
      console.warn("Glitch Pong asset URL fallback:", error);
    }
  }

  if (typeof document !== "undefined" && document.baseURI) {
    try {
      return new URL(path, document.baseURI).href;
    } catch (error) {}
  }

  return path;
}

// True in the iPhone app (ios-app/), where Glitch Pong ships on its own with no arcade
// floor, prize counter or other cabinets. The page sets it before this script loads.
const GLITCH_STANDALONE = !!window.GLITCH_PONG_STANDALONE;
// There the Eye's Lair opens after this many Eye survivals, not the arcade's Eye Gauntlet.
const STANDALONE_LAIR_SURVIVALS = 5;
// Two files only the app's page loads. Daily Glitch (glitchpong-daily.js) takes the
// place of the arcade's daily board; haptics and Game Center (glitchpong-native.js)
// need the app's Swift side. On the website both are null and nothing below runs.
const DailyGlitch = GLITCH_STANDALONE && typeof GlitchDaily !== "undefined" ? GlitchDaily : null;
const NativeHaptics = typeof GlitchNative !== "undefined" ? GlitchNative.haptics : null;
const NativeGameCenter = typeof GlitchNative !== "undefined" ? GlitchNative.gameCenter : null;
const NativeAppIcon = typeof GlitchNative !== "undefined" ? GlitchNative.appIcon : null;
// What the maps pulse to. glitchpong-beats.js is where the beats fall in each
// music track, and glitchpong-music.js turns "the song is 73 seconds in" into a
// beat. On a page without them nothing pulses.
const MusicSignal = typeof GlitchMusic !== "undefined" ? GlitchMusic : null;
const MusicBeats = typeof GlitchBeats !== "undefined" ? GlitchBeats : null;
// How the Eye looks and moves (glitchpong-eye.js). His fight is in this file;
// on a page without that one he is drawn plainly.
const EyeLook = typeof GlitchEye !== "undefined" ? GlitchEye : null;
const EyeSound = typeof GlitchEyeSound !== "undefined" ? GlitchEyeSound : null;


// ═══════════════════════════════════════════════════════════════════════════
// GLITCH PONG — XP & LEVEL PROGRESSION SYSTEM v1.0
// Persistent cyberpunk progression: levels, perks, cosmetics, match summary
// ═══════════════════════════════════════════════════════════════════════════
const GlitchProgression = (function() {

  // ─── Configuration ────────────────────────────────────────────────────────
  const CFG = {
    XP_BASE:     200,
    XP_EXPONENT: 1.5,
    MAX_LEVEL:   50,
    PERK_EVERY:  3,   // Perk choice offered every N levels
    STORAGE_KEY: "glitchPong_progression_v1"
  };

  const XP_REWARDS = {
    paddleHit:         5,
    longRally:         25,
    scorePoint:        75,
    matchVictory:      250,
    bossSurvival:      150,
    nearMiss:          20,
    dashUse:           30,
    successfulJuke:    35,
    successfulTeleport:35,
    powerupPickup:     25,
    clutchPoint:       100,
    perfectRound:      300,
    comebackWin:       200,
    noDamageBoss:      250
  };

  // All available perks
  const ALL_PERKS = [
    { id:"overclocked",  name:"OVERCLOCKED PADDLE",    desc:"Paddle speed +5%",                  stat:"paddleSpeedBonus",  val:0.05 },
    { id:"coolant",      name:"COOLANT LOOP",           desc:"Heat builds 10% slower",             stat:"heatResistance",    val:0.10 },
    { id:"dashcache",    name:"DASH CACHE",             desc:"Dash cooldown -15%",                 stat:"dashCooldownMult",  val:0.15 },
    { id:"ghostpacket",  name:"GHOST PACKET",           desc:"Teleport cooldown -15%",             stat:"teleportCooldown",  val:0.15 },
    { id:"jammer",       name:"SIGNAL JAMMER",          desc:"Juke illusion lasts longer",         stat:"jukeDuration",      val:0.15 },
    { id:"firewall",     name:"FIREWALL SHIELD",        desc:"Shield power-up is permanent×2",     stat:"shieldBonus",       val:2    },
    { id:"corruptret",   name:"CORRUPT RETURN",         desc:"First return after powerup faster",  stat:"corruptReturn",     val:0.15 },
    { id:"clutchprot",   name:"CLUTCH PROTOCOL",        desc:"Speed boost during Match Point",     stat:"clutchBoost",       val:0.08 },
    { id:"bosstrace",    name:"BOSS TRACE",             desc:"Boss projectiles glow brighter",     stat:"bossTrace",         val:1    },
    { id:"xpsurge",      name:"XP SURGE",               desc:"Gain 5% additional XP",              stat:"xpBonus",           val:0.05 },
    { id:"adaptive",     name:"ADAPTIVE KERNEL",        desc:"Reduces arena corruption effects",   stat:"adaptiveKernel",    val:0.12 },
    { id:"quantum",      name:"QUANTUM CACHE",          desc:"Occasionally duplicates power-ups",  stat:"quantumCache",      val:0.15 },
    { id:"packet",       name:"PACKET BURST",           desc:"Long rally win briefly boosts speed",stat:"packetBurst",       val:0.10 },
    { id:"emergency",    name:"EMERGENCY RESTORE",      desc:"Boss survival refreshes Dash",       stat:"emergencyRestore",  val:1    },
    { id:"mirror",       name:"MIRROR GHOST",           desc:"Teleport leaves a decoy image",      stat:"mirrorGhost",       val:1    }
  ];

  // Stat caps
  const STAT_CAPS = {
    paddleSpeedBonus: 0.15,
    heatResistance:   0.15,
    dashCooldownMult: 0.20,
    teleportCooldown: 0.20,
    xpBonus:          0.10
  };

  // Level reward titles
  const LEVEL_TITLES = [
    "NEWBIE PACKET","SIGNAL TRACE","BYTE RUNNER","HEX PILOT","GHOST USER",
    "PACKET GHOST","GLITCH RUNNER","FIREWALL BREACH","SIGNAL SURGE","BIT WARRIOR",
    "CORRUPT CODE","DARK KERNEL","CIPHER AGENT","PHASE BLADE","GHOST PROTOCOL",
    "QUANTUM TRACE","VOID PACKET","SHADOW NODE","NEXUS GHOST","SYSTEM BREACH",
    "ECHO KERNEL","DARK SIGNAL","BYTE PHANTOM","CORRUPT GHOST","GLITCH MASTER",
    "NEXUS PHANTOM","SIGNAL BREACH","QUANTUM GHOST","VOID TRACE","SYSTEM PHANTOM",
    "ECHO BREACH","DARK QUANTUM","BYTE NEXUS","CORRUPT SIGNAL","GHOST MASTER",
    "PHASE NEXUS","SHADOW BREACH","SIGNAL MASTER","QUANTUM NEXUS","VOID BREACH",
    "SYSTEM MASTER","ECHO NEXUS","DARK SIGNAL","BYTE MASTER","CORRUPT NEXUS",
    "GHOST BREACH","PHASE MASTER","SHADOW NEXUS","QUANTUM MASTER","GLITCH LORD"
  ];

  // ─── State ────────────────────────────────────────────────────────────────
  function defaultState() {
    return {
      level:          1,
      xp:             0,
      totalXP:        0,
      matchesPlayed:  0,
      wins:           0,
      losses:         0,
      currentWinStreak: 0,
      bestWinStreak:  0,
      totalPointsScored: 0,
      totalPointsAllowed: 0,
      totalRallyHits: 0,
      totalPaddleHits: 0,
      bossSurvivals:  0,
      clutchWins:     0,
      longestRally:   0,
      dashUses:       0,
      jukeUses:       0,
      teleports:      0,
      unlockedPerks:  [],
      equippedPerks:  [],
      cosmeticsUnlocked: ["default"],
      prestigeRank:   0,
      arenaStats: {
        classic:   { matches: 0, wins: 0, losses: 0 },
        matrix:    { matches: 0, wins: 0, losses: 0 },
        construct: { matches: 0, wins: 0, losses: 0 },
        blackhole: { matches: 0, wins: 0, losses: 0 },
        penalty:   { matches: 0, wins: 0, losses: 0 },
        overflow:  { matches: 0, wins: 0, losses: 0 },
        leak:      { matches: 0, wins: 0, losses: 0 },
        defrag:    { matches: 0, wins: 0, losses: 0 },
        freefall:  { matches: 0, wins: 0, losses: 0 },
        coolant:   { matches: 0, wins: 0, losses: 0 },
        rooftop:   { matches: 0, wins: 0, losses: 0 },
        beat:      { matches: 0, wins: 0, losses: 0 },
        bricks:    { matches: 0, wins: 0, losses: 0 },
        tilt:      { matches: 0, wins: 0, losses: 0 },
        portal:    { matches: 0, wins: 0, losses: 0 },
        train:     { matches: 0, wins: 0, losses: 0 },
        echo:      { matches: 0, wins: 0, losses: 0 },
        panic:     { matches: 0, wins: 0, losses: 0 },
        archive:   { matches: 0, wins: 0, losses: 0 },
        lair:      { matches: 0, wins: 0, losses: 0 }
      }
    };
  }

  let data = defaultState();
  let pendingLevelUps = [];        // queue of levels to process
  let pendingPerkChoices = [];     // queued levels that grant perk selection
  let sessionMatchXP = 0;         // XP earned this match
  let sessionMatchBreakdown = {};  // { reason: total }

  // ─── Persistence ──────────────────────────────────────────────────────────
  function load() {
    try {
      const raw = localStorage.getItem(CFG.STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        data = Object.assign(defaultState(), parsed);
        const defaults = defaultState().arenaStats;
        data.arenaStats = Object.assign({}, defaults, parsed.arenaStats || {});
        Object.keys(defaults).forEach(id => {
          data.arenaStats[id] = Object.assign({}, defaults[id], data.arenaStats[id] || {});
        });
      }
    } catch(e) {}
  }

  function save() {
    try { localStorage.setItem(CFG.STORAGE_KEY, JSON.stringify(data)); } catch(e) {}
  }

  function reset() {
    data = defaultState();
    pendingLevelUps = [];
    pendingPerkChoices = [];
    save();
  }

  // ─── XP Calculation ───────────────────────────────────────────────────────
  function xpForLevel(lvl) {
    return Math.floor(CFG.XP_BASE * Math.pow(Math.max(1, lvl), CFG.XP_EXPONENT));
  }

  function xpToNext() { return xpForLevel(data.level); }

  function xpProgress() { return Math.min(1, data.xp / xpToNext()); }

  // Returns [earned, reason] pairs queued for floating display
  const _xpQueue = [];

  function addXP(amount, reason) {
    if (amount <= 0) return;
    const bonus = 1 + getPerkStat("xpBonus");
    const actual = Math.round(amount * bonus);
    data.xp += actual;
    data.totalXP += actual;
    sessionMatchXP += actual;
    sessionMatchBreakdown[reason] = (sessionMatchBreakdown[reason] || 0) + actual;
    _xpQueue.push({ amount: actual, reason });
    checkLevelUp();
    save();
    return actual;
  }

  function checkLevelUp() {
    while (data.level < CFG.MAX_LEVEL && data.xp >= xpForLevel(data.level)) {
      data.xp -= xpForLevel(data.level);
      data.level++;
      pendingLevelUps.push(data.level);
      if (data.level % CFG.PERK_EVERY === 0) {
        pendingPerkChoices.push(data.level);
      }
    }
  }

  // ─── Perk Helpers ─────────────────────────────────────────────────────────
  function getRandomPerks(count = 3) {
    const available = ALL_PERKS.filter(p => !data.equippedPerks.includes(p.id));
    const shuffled = available.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  function equipPerk(perkId) {
    if (!data.equippedPerks.includes(perkId)) {
      data.equippedPerks.push(perkId);
      if (!data.unlockedPerks.includes(perkId)) data.unlockedPerks.push(perkId);
      save();
    }
  }

  function getPerkStat(statName) {
    let total = 0;
    data.equippedPerks.forEach(id => {
      const perk = ALL_PERKS.find(p => p.id === id);
      if (perk && perk.stat === statName) {
        total += perk.val;
      }
    });
    if (STAT_CAPS[statName] !== undefined) total = Math.min(total, STAT_CAPS[statName]);
    return total;
  }

  function hasPerk(perkId) { return data.equippedPerks.includes(perkId); }

  // ─── Session Tracking ─────────────────────────────────────────────────────
  function beginMatch() {
    sessionMatchXP = 0;
    sessionMatchBreakdown = {};
  }

  function endMatch(isWin, isClutch, context = {}) {
    data.matchesPlayed++;
    if (isWin) {
      data.wins++;
      data.currentWinStreak++;
      data.bestWinStreak = Math.max(data.bestWinStreak, data.currentWinStreak);
    } else {
      data.losses++;
      data.currentWinStreak = 0;
    }
    if (isClutch) data.clutchWins++;
    const arenaId = context.arenaId || "classic";
    if (!data.arenaStats[arenaId]) data.arenaStats[arenaId] = { matches: 0, wins: 0, losses: 0 };
    const arena = data.arenaStats[arenaId];
    arena.matches++;
    if (isWin) arena.wins++; else arena.losses++;
    data.totalPointsScored += Math.max(0, Number(context.playerScore) || 0);
    data.totalPointsAllowed += Math.max(0, Number(context.opponentScore) || 0);
    save();
    return { totalXP: sessionMatchXP, breakdown: sessionMatchBreakdown };
  }

  function trackRally(hits) {
    data.totalPaddleHits++;
    if (hits > data.longestRally) data.longestRally = hits;
    save();
  }

  function trackBossSurvival() { data.bossSurvivals++; save(); }
  function trackDash()         { data.dashUses++;       }
  function trackJuke()         { data.jukeUses++;       }
  function trackTeleport()     { data.teleports++;      }

  // ─── Public API ───────────────────────────────────────────────────────────
  load(); // auto-load on module init

  return {
    get data()            { return data;                    },
    get level()           { return data.level;              },
    get xp()              { return data.xp;                 },
    get xpQueue()         { return _xpQueue;                },
    get pendingLevelUps() { return pendingLevelUps;         },
    get pendingPerkChoices() { return pendingPerkChoices;   },
    xpToNext, xpProgress, xpForLevel,
    addXP, checkLevelUp,
    getRandomPerks, equipPerk, getPerkStat, hasPerk,
    beginMatch, endMatch, trackRally, trackBossSurvival,
    trackDash, trackJuke, trackTeleport,
    save, load, reset,
    XP_REWARDS, ALL_PERKS, LEVEL_TITLES,
    getTitle: (lvl) => LEVEL_TITLES[Math.min(lvl - 1, LEVEL_TITLES.length - 1)] || "GLITCH LORD",
    drainXPQueue: () => _xpQueue.splice(0),
    drainLevelUps: () => pendingLevelUps.splice(0),
    drainPerkChoices: () => pendingPerkChoices.splice(0)
  };
})();


// ═══════════════════════════════════════════════════════════════════════════
// GLITCHCADE WALLET — coins for winning, spent at the arcade's prize counter
// Shared through localStorage so wins on any page count.
// ═══════════════════════════════════════════════════════════════════════════
const GlitchcadeWallet = (function() {
  const KEY = "glitchcade_wallet_v1";
  const COINS_PER_WIN = 10;

  function read() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && typeof d.coins === "number") {
        return {
          coins: Math.max(0, Math.floor(d.coins)),
          earned: Math.max(0, Math.floor(d.earned || 0)),
          wins: Math.max(0, Math.floor(d.wins || 0)),
          prizes: Array.isArray(d.prizes) ? d.prizes.filter((p) => typeof p === "string") : []
        };
      }
    } catch (e) {}
    return { coins: 0, earned: 0, wins: 0, prizes: [] };
  }

  function write(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent("glitchcade:wallet", { detail: d })); } catch (e) {}
    return d;
  }

  return {
    COINS_PER_WIN,
    get: read,
    awardWin() {
      const d = read();
      d.coins += COINS_PER_WIN;
      d.earned += COINS_PER_WIN;
      d.wins += 1;
      return write(d);
    },
    // Coins from the arcade floor (ROM fragments, the daily challenge, air hockey).
    award(n) {
      const d = read();
      n = Math.floor(Number(n) || 0);
      if (n <= 0) return d;
      d.coins += n;
      d.earned += n;
      return write(d);
    },
    // Pay for something that isn't a prize (a repair, a capsule, a record).
    // Returns the updated wallet, or null when there aren't enough coins.
    spend(n) {
      const d = read();
      n = Math.floor(Number(n) || 0);
      if (n <= 0 || d.coins < n) return null;
      d.coins -= n;
      return write(d);
    },
    // Returns the updated wallet, or null when the prize is owned or unaffordable.
    redeem(id, cost) {
      const d = read();
      if (d.prizes.includes(id) || d.coins < cost) return null;
      d.coins -= cost;
      d.prizes.push(id);
      return write(d);
    }
  };
})();
window.GlitchcadeWallet = GlitchcadeWallet;


// ═══════════════════════════════════════════════════════════════════════════
// RALLY TAPE — where the ball met each paddle during your longest rally, so
// the Glitchcade's ceiling TVs can replay it. Each hit is two numbers: the
// side (0 = left, 1 = right) and the ball's height as a percentage.
// ═══════════════════════════════════════════════════════════════════════════
const GlitchRallyTape = (function() {
  const KEY = "glitchPong_bestRally_v1";
  const MAX_HITS = 200;
  let current = [];
  let best = read();

  function sanitize(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.hits)) return { n: 0, hits: [] };
    const hits = d.hits.slice(0, MAX_HITS * 2).map((v) => Math.max(0, Math.min(100, Math.floor(Number(v) || 0))));
    if (hits.length % 2) hits.pop();
    return { n: Math.max(hits.length / 2, Math.min(1e6, Math.floor(Number(d.n) || 0))), hits };
  }

  function read() {
    try { return sanitize(JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) { return { n: 0, hits: [] }; }
  }

  return {
    KEY, sanitize,
    get best() { return best; },
    reload() { best = read(); },
    // `count` is the rally's hit count after this hit; 1 starts a new tape.
    hit(count, side, yFraction) {
      if (count <= 1) current = [];
      if (current.length < MAX_HITS * 2) {
        current.push(side === "right" ? 1 : 0, Math.max(0, Math.min(100, Math.round(yFraction * 100))));
      }
      if (count > best.n && count >= 4) {
        best = { n: count, hits: current.slice() };
        try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) {}
      }
    }
  };
})();
window.GlitchRallyTape = GlitchRallyTape;


// ═══════════════════════════════════════════════════════════════════════════
// GLITCH PONG — ACHIEVEMENTS
//
// HOW TO ADD YOUR OWN: add an entry to the ACHIEVEMENTS list below.
//   id      unique, lowercase. Never rename it after release: saves store it.
//   name    shown on the unlock pop-up and in the Achievements screen.
//   desc    how to earn it.
//   goal    the number the player has to reach.
//   stat    which number to compare against goal. Any key of the snapshot
//           built in snapshot() below works, e.g. "wins", "longestRally",
//           "bossSurvivals", "level", "hardWins", "coinsEarned".
//   secret  (optional) hides the name and description until it's unlocked.
//
// To track something new, add a counter: call GlitchAchievements.count("myCounter")
// where it happens in the game, then use stat: "myCounter" in an achievement.
// Achievements only progress in matches that also earn XP (not Custom Match
// or AI vs AI).
// ═══════════════════════════════════════════════════════════════════════════
const GlitchAchievements = (function() {
  const KEY = "glitchPong_achievements_v1";

  const ACHIEVEMENTS = [
    { id: "first_win",    name: "BOOT SEQUENCE",    desc: "Win your first match.",                          stat: "wins",            goal: 1 },
    { id: "streak_3",     name: "HAT TRICK",        desc: "Win 3 matches in a row.",                        stat: "bestWinStreak",   goal: 3 },
    { id: "streak_7",     name: "UNSTOPPABLE",      desc: "Win 7 matches in a row.",                        stat: "bestWinStreak",   goal: 7 },
    { id: "matches_25",   name: "REGULAR",          desc: "Play 25 matches.",                               stat: "matchesPlayed",   goal: 25 },
    { id: "wins_50",      name: "GLITCH LEGEND",    desc: "Win 50 matches.",                                stat: "wins",            goal: 50 },
    { id: "rally_25",     name: "LONG CONNECTION",  desc: "Keep a rally going for 25 hits.",                stat: "longestRally",    goal: 25 },
    { id: "rally_50",     name: "MARATHON SIGNAL",  desc: "Keep a rally going for 50 hits.",                stat: "longestRally",    goal: 50 },
    { id: "shutout",      name: "FLAWLESS",         desc: "Win a match without giving up a point.",         stat: "shutoutWins",     goal: 1 },
    { id: "comeback",     name: "SYSTEM REBOOT",    desc: "Win a match after trailing by 4 or more.",       stat: "comebackWins",    goal: 1 },
    { id: "clutch",       name: "ICE IN THE VEINS", desc: "Win a match that went to Clutch Mode.",          stat: "clutchWins",      goal: 1 },
    { id: "hard_win",     name: "HARD RESET",       desc: "Beat the Hard AI.",                              stat: "hardWins",        goal: 1 },
    { id: "hard_wins_10", name: "OVERCLOCKED",      desc: "Beat the Hard AI 10 times.",                     stat: "hardWins",        goal: 10 },
    { id: "world_tour",   name: "WORLD TOUR",       desc: "Win a match in all twenty arenas.",              stat: "arenasWon",       goal: 20 },
    { id: "critical",     name: "MELTDOWN",         desc: "Push a rally to Critical Heat (80%+).",          stat: "criticalHeat",    goal: 1 },
    { id: "boss",         name: "EYE CONTACT",      desc: "Survive the Eye.",                               stat: "bossSurvivals",   goal: 1 },
    { id: "boss_5",       name: "EYE OF THE STORM", desc: "Survive the Eye 5 times.",                       stat: "bossSurvivals",   goal: 5 },
    { id: "powerups_25",  name: "POWER USER",       desc: "Collect 25 power-ups.",                          stat: "powerups",        goal: 25 },
    { id: "dash_100",     name: "AFTERBURNER",      desc: "Dash 100 times.",                                stat: "dashUses",        goal: 100 },
    { id: "level_10",     name: "SIGNAL SURGE",     desc: "Reach level 10.",                                stat: "level",           goal: 10 },
    { id: "level_25",     name: "GLITCH MASTER",    desc: "Reach level 25.",                                stat: "level",           goal: 25 },
    { id: "coins_100",    name: "HIGH SCORE",       desc: "Earn 100 Glitchcade coins.",                     stat: "coinsEarned",     goal: 100 },
    { id: "prizes_3",     name: "COLLECTOR",        desc: "Redeem 3 prizes at the Glitchcade prize counter.", stat: "prizes",        goal: 3, arcade: true },
    { id: "online_win",   name: "HANDSHAKE",        desc: "Win an online match.",                           stat: "onlineWins",      goal: 1 },
    { id: "mastery_1",    name: "TRUE COLOURS",     desc: "Master a cosmetic: win 25 matches with it equipped.", stat: "cosmeticsMastered", goal: 1 },
    // These two each come with a secret cosmetic (see glitchpong-cosmetics.js).
    { id: "full_set",     name: "MATCHING OUTFIT",  desc: "Win a match wearing a complete cosmetic set.",   stat: "setWins",         goal: 1, secret: true },
    { id: "boss_10",      name: "STARING CONTEST",  desc: "Survive the Eye 10 times.",                      stat: "bossSurvivals",   goal: 10, secret: true },
    // goal = the number of prizes on the counter (PRIZES in glitchcade.js: 12 today).
    // tests/achievements-prizes.test.mjs fails if the two drift apart.
    { id: "prizes_all",   name: "SOLD OUT",         desc: "Redeem every prize at the Glitchcade prize counter.", stat: "prizes",     goal: 12, secret: true, arcade: true }
  // `arcade` marks the ones that need the prize counter. The iPhone app has no arcade, so it leaves them out.
  ].filter((a) => !(GLITCH_STANDALONE && a.arcade));

  const ID_RE = /^[a-z0-9_-]{1,40}$/i;
  let store = read();
  const listeners = [];

  function read() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || "null");
      return sanitize(d);
    } catch (e) {
      return { unlocked: {}, counters: {} };
    }
  }

  // Keeps only well-formed entries: ids → unlock timestamps, counters → whole numbers.
  function sanitize(d) {
    const out = { unlocked: {}, counters: {} };
    if (!d || typeof d !== "object") return out;
    if (d.unlocked && typeof d.unlocked === "object") {
      Object.keys(d.unlocked).slice(0, 500).forEach((id) => {
        const t = Number(d.unlocked[id]);
        if (ID_RE.test(id) && Number.isFinite(t) && t >= 0) out.unlocked[id] = Math.floor(t);
      });
    }
    if (d.counters && typeof d.counters === "object") {
      Object.keys(d.counters).slice(0, 200).forEach((k) => {
        const n = Number(d.counters[k]);
        if (ID_RE.test(k) && Number.isFinite(n) && n >= 0) out.counters[k] = Math.min(1e9, Math.floor(n));
      });
    }
    return out;
  }

  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
  }

  // Everything an achievement can measure.
  function snapshot() {
    const p = GlitchProgression.data || {};
    const w = GlitchcadeWallet.get();
    const arenas = p.arenaStats || {};
    return Object.assign({}, store.counters, {
      wins: p.wins || 0,
      matchesPlayed: p.matchesPlayed || 0,
      bestWinStreak: p.bestWinStreak || 0,
      longestRally: p.longestRally || 0,
      clutchWins: p.clutchWins || 0,
      bossSurvivals: p.bossSurvivals || 0,
      dashUses: p.dashUses || 0,
      level: p.level || 1,
      arenasWon: Object.keys(arenas).filter((id) => arenas[id] && arenas[id].wins > 0).length,
      coinsEarned: w.earned || 0,
      prizes: (w.prizes || []).length,
      cosmeticsMastered: typeof GlitchCosmetics !== "undefined" && GlitchCosmetics.masteredCount ? GlitchCosmetics.masteredCount() : 0
    });
  }

  // Unlocks anything that has reached its goal; returns the newly unlocked ones.
  function check() {
    const s = snapshot();
    const fresh = [];
    for (const a of ACHIEVEMENTS) {
      if (store.unlocked[a.id]) continue;
      if ((Number(s[a.stat]) || 0) >= a.goal) {
        store.unlocked[a.id] = Date.now();
        fresh.push(a);
      }
    }
    if (fresh.length) {
      write();
      fresh.forEach((a) => {
        listeners.forEach((fn) => { try { fn(a); } catch (e) {} });
        try { window.dispatchEvent(new CustomEvent("glitchpong:achievement", { detail: { id: a.id, name: a.name, desc: a.desc } })); } catch (e) {}
      });
    }
    return fresh;
  }

  function count(counter, by = 1) {
    if (!ID_RE.test(counter)) return;
    store.counters[counter] = (store.counters[counter] || 0) + by;
    write();
    check();
  }

  function list() {
    const s = snapshot();
    return ACHIEVEMENTS.map((a) => ({
      id: a.id, name: a.name, desc: a.desc, goal: a.goal, secret: !!a.secret,
      progress: Math.min(a.goal, Number(s[a.stat]) || 0),
      unlockedAt: store.unlocked[a.id] || null
    }));
  }

  // Coins and prizes come from the arcade; re-check whenever the wallet changes.
  try { window.addEventListener("glitchcade:wallet", () => check()); } catch (e) {}

  return {
    ACHIEVEMENTS,
    check, count, list, sanitize,
    onUnlock(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    reload() { store = read(); },
    get unlockedCount() { return ACHIEVEMENTS.filter((a) => store.unlocked[a.id]).length; },
    // For the cosmetics module: which achievements are in, and the raw counters.
    get unlocked() { return Object.assign({}, store.unlocked); },
    get counters() { return Object.assign({}, store.counters); }
  };
})();
window.GlitchAchievements = GlitchAchievements;

// Break Point keeps its own count of sectors cleared by hand (breakpoint/js/wallet.js).
function glitchBreakpointSectors() {
  try {
    const d = JSON.parse(localStorage.getItem("glitchcade_breakpoint_v1") || "null");
    return Math.max(0, Math.floor(Number(d && d.sectors) || 0));
  } catch (e) { return 0; }
}

// The longest run of Daily Glitch wins on consecutive days (the app only).
function glitchDailyBestStreak() {
  if (!DailyGlitch) return 0;
  try { return DailyGlitch.sanitize(JSON.parse(localStorage.getItem(DailyGlitch.KEY) || "null")).bestStreak || 0; }
  catch (e) { return 0; }
}

// Some cosmetics unlock from things the cosmetics module can't see for itself:
// achievements, online wins, coins earned in the arcade, sectors in Break Point,
// the Daily Glitch streak.
if (typeof GlitchCosmetics !== "undefined" && GlitchCosmetics.setContext) {
  GlitchCosmetics.setContext(() => {
    const w = GlitchcadeWallet.get();
    return {
      stats: Object.assign(GlitchAchievements.counters, {
        coinsEarned: w.earned || 0, breakpointSectors: glitchBreakpointSectors(), dailyBestStreak: glitchDailyBestStreak()
      }),
      achievements: GlitchAchievements.unlocked,
      coins: w.coins || 0
    };
  });
  try { window.addEventListener("glitchcade:wallet", () => GlitchCosmetics.refreshContext()); } catch (e) {}
  try { window.addEventListener("glitchpong:achievement", () => GlitchCosmetics.refreshContext()); } catch (e) {}
}


// ═══════════════════════════════════════════════════════════════════════════
// SAVE EXPORT / IMPORT
// Bundles everything this browser stores for Glitch Pong and the Glitchcade
// into one file or one copyable code, and restores it in another browser.
// Every value is checked on import; anything malformed is dropped.
// ═══════════════════════════════════════════════════════════════════════════
const GlitchSave = (function() {
  const CODE_PREFIX = "GLITCHPONG-SAVE-1:";
  const MAX_BYTES = 200000;
  const ID_RE = /^[a-z0-9_-]{1,40}$/i;
  const KEYCODE_RE = /^[A-Za-z0-9]{1,32}$/;
  const num = (v, lo = 0, hi = 1e9) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };

  // A cabinet's own record: a flat object of numbers, switches and short
  // settings words (a difficulty, a touch mode). Each game's js/rules.js
  // cleans it again when its page loads it.
  const CABINET_FIELDS = 80;
  const cabinetRecord = (v) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const out = {};
    Object.keys(v).slice(0, CABINET_FIELDS).forEach((k) => {
      if (!ID_RE.test(k)) return;
      if (typeof v[k] === "boolean") out[k] = v[k];
      else if (typeof v[k] === "string") { if (v[k].length <= 20 && ID_RE.test(v[k])) out[k] = v[k]; }
      else { const n = num(v[k]); if (n !== null) out[k] = Math.floor(n); }
    });
    return out;
  };

  // localStorage key → how to clean an imported value (null drops it).
  const ENTRIES = {
    glitchPong_progression_v1: (v) => {
      if (!v || typeof v !== "object") return null;
      const out = {};
      Object.keys(v).slice(0, 80).forEach((k) => {
        if (!ID_RE.test(k)) return;
        const val = v[k];
        if (typeof val === "number") { const n = num(val); if (n !== null) out[k] = Math.floor(n); }
        else if (Array.isArray(val)) out[k] = val.filter((x) => typeof x === "string" && ID_RE.test(x)).slice(0, 400);
        else if (k === "arenaStats" && val && typeof val === "object") {
          out.arenaStats = {};
          Object.keys(val).slice(0, 20).forEach((id) => {
            if (!ID_RE.test(id) || !val[id] || typeof val[id] !== "object") return;
            out.arenaStats[id] = {
              matches: Math.floor(num(val[id].matches) || 0),
              wins: Math.floor(num(val[id].wins) || 0),
              losses: Math.floor(num(val[id].losses) || 0)
            };
          });
        }
      });
      if (out.level !== undefined) out.level = Math.max(1, Math.min(50, out.level));
      return out;
    },
    glitchcade_wallet_v1: (v) => {
      if (!v || typeof v !== "object") return null;
      return {
        coins: Math.floor(num(v.coins) || 0),
        earned: Math.floor(num(v.earned) || 0),
        wins: Math.floor(num(v.wins) || 0),
        prizes: Array.isArray(v.prizes) ? [...new Set(v.prizes.filter((x) => typeof x === "string" && ID_RE.test(x)))].slice(0, 100) : []
      };
    },
    glitchPong_achievements_v1: (v) => GlitchAchievements.sanitize(v),
    glitchPong_customRules_v1: (v) => {
      if (!v || typeof v !== "object") return null;
      const out = {};
      Object.keys(v).slice(0, 40).forEach((k) => {
        if (!ID_RE.test(k)) return;
        const val = v[k];
        if (typeof val === "boolean") out[k] = val;
        else if (typeof val === "number" && Number.isFinite(val)) out[k] = val;
        else if (typeof val === "string" && /^(off|normal|frequent)$/.test(val)) out[k] = val;
      });
      return out;
    },
    glitchPong_keyBindings_v1: (v) => {
      if (!v || typeof v !== "object") return null;
      const out = {};
      ["p1Up", "p1Down", "p1Dash", "p2Up", "p2Down", "p2Dash"].forEach((k) => { if (typeof v[k] === "string" && KEYCODE_RE.test(v[k])) out[k] = v[k]; });
      return out;
    },
    // Equipped items, coin purchases, mastery wins and shuffle switches.
    // glitchpong-cosmetics.js owns the shape, so it does the cleaning.
    glitchPong_cosmetics_v1: (v) => {
      if (!v || typeof v !== "object" || typeof GlitchCosmetics === "undefined" || !GlitchCosmetics.sanitize) return null;
      return GlitchCosmetics.sanitize(v);
    },
    glitchcade_breakpoint_v1: (v) => (v && typeof v === "object" ? { sectors: Math.floor(num(v.sectors) || 0) } : null),
    // Black-Hole Nexus (cabinet 03), Signal Lost (cabinet 04) and DEFRAG
    // (cabinet 05): counts and switches only. Each game's js/rules.js cleans its record properly when
    // its page loads it.
    glitchcade_nexus_v1: (v) => cabinetRecord(v),
    glitchcade_signal_v1: (v) => cabinetRecord(v),
    glitchcade_defrag_v1: (v) => cabinetRecord(v),
    // the achievements of cabinets 03 to 05 (glitchcade-kit.js): { game: { id: unlockTime } }
    glitchcade_cabinet_achievements_v1: (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) return null;
      const out = {};
      ["nexus", "signal", "defrag"].forEach((g) => {
        out[g] = {};
        const rec = v[g];
        if (!rec || typeof rec !== "object" || Array.isArray(rec)) return;
        Object.keys(rec).slice(0, 200).forEach((id) => {
          const t = num(rec[id]);
          if (ID_RE.test(id) && t !== null) out[g][id] = Math.floor(t);
        });
      });
      return out;
    },
    // Breakpoint-only prizes bought at the counter; glitchcade-breakpoint-prizes.js owns the shape.
    glitchcade_breakpoint_prizes_v1: (v) => {
      if (!v || typeof v !== "object" || typeof GlitchBreakpointPrizes === "undefined") return null;
      return GlitchBreakpointPrizes.sanitize(v);
    },
    glitchPongPaddleColors: (v) => (v && ID_RE.test(v.blue || "") && ID_RE.test(v.red || "") ? { blue: v.blue, red: v.red } : null),
    glitchPongPerformance: (v) => (v && typeof v === "object" ? { batterySaver: !!v.batterySaver } : null),
    // The arcade floor's own record (repairs, high scores, daily challenge...).
    // glitchcade-state.js cleans it properly on load; here just bound its size
    // and shape so a hand-edited file can't smuggle anything odd into storage.
    glitchcade_floor_v1: (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) return null;
      const plain = (x, depth) => {
        if (typeof x === "number") return Number.isFinite(x) ? x : 0;
        if (typeof x === "boolean") return x;
        if (typeof x === "string") return x.slice(0, 60);
        if (depth > 3 || !x || typeof x !== "object") return null;
        if (Array.isArray(x)) return x.slice(0, 60).map((y) => plain(y, depth + 1)).filter((y) => y !== null);
        const o = {};
        Object.keys(x).slice(0, 40).forEach((k) => {
          if (!ID_RE.test(k)) return;
          const val = plain(x[k], depth + 1);
          if (val !== null) o[k] = val;
        });
        return o;
      };
      return plain(v, 0);
    },
    glitchPong_bestRally_v1: (v) => { const t = GlitchRallyTape.sanitize(v); return t.hits.length ? t : null; },
    // The iPhone app's Daily Glitch record (glitchpong-daily.js owns the shape). The
    // website doesn't play it, but keeps it so a save can go there and come back.
    glitchPong_daily_v1: (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) return null;
      if (typeof GlitchDaily !== "undefined") return GlitchDaily.sanitize(v);
      const date = (x) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : "");
      const int = (x) => Math.floor(num(x) || 0);
      return { day: date(v.day), attempts: int(v.attempts), best: int(v.best), won: v.won === true, lastWin: date(v.lastWin), streak: int(v.streak), bestStreak: int(v.bestStreak), wins: int(v.wins) };
    },
    glitchcade_muted: (v) => (v === "1" || v === "0" || v === 1 || v === 0 || v === true || v === false ? (v === "1" || v === 1 || v === true ? "1" : "0") : null)
  };
  const RAW_STRING_KEYS = new Set(["glitchcade_muted"]);

  function collect(quiet) {
    if (!quiet) GlitchAchievements.check(); // make sure everything already earned is in the export
    const data = {};
    Object.keys(ENTRIES).forEach((key) => {
      let raw = null;
      try { raw = localStorage.getItem(key); } catch (e) {}
      if (raw === null) return;
      if (RAW_STRING_KEYS.has(key)) { data[key] = raw; return; }
      try { data[key] = JSON.parse(raw); } catch (e) {}
    });
    return { game: "glitch-pong", type: "save", version: 1, exportedAt: new Date().toISOString(), data };
  }

  function toJSON() { return JSON.stringify(collect(), null, 2); }

  // The save as it stands in storage, for the app's Game Center backup. It runs in the
  // background, mid-match included, so it leaves the achievement check alone.
  function snapshot() { return JSON.stringify(collect(true)); }

  function toCode() {
    const bytes = new TextEncoder().encode(JSON.stringify(collect()));
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return CODE_PREFIX + btoa(bin);
  }

  // Accepts a save file's text or a save code. Returns { ok, save, summary } or { ok:false, error }.
  function parse(text) {
    if (typeof text !== "string" || !text.trim()) return { ok: false, error: "Nothing to import." };
    if (text.length > MAX_BYTES * 2) return { ok: false, error: "That file is too big to be a Glitch Pong save." };
    let obj = null;
    const t = text.trim();
    try {
      if (t.startsWith(CODE_PREFIX)) {
        const bin = atob(t.slice(CODE_PREFIX.length).replace(/\s+/g, ""));
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        obj = JSON.parse(new TextDecoder().decode(bytes));
      } else {
        obj = JSON.parse(t);
      }
    } catch (e) {
      return { ok: false, error: "That isn't a valid Glitch Pong save file or code." };
    }
    if (!obj || obj.game !== "glitch-pong" || obj.type !== "save" || !obj.data || typeof obj.data !== "object") {
      return { ok: false, error: "That isn't a valid Glitch Pong save file or code." };
    }
    if (Number(obj.version) > 1) return { ok: false, error: "This save is from a newer version of Glitch Pong. Update the game and try again." };
    const clean = {};
    Object.keys(ENTRIES).forEach((key) => {
      if (!(key in obj.data)) return;
      const v = ENTRIES[key](obj.data[key]);
      if (v !== null && v !== undefined) clean[key] = v;
    });
    if (!Object.keys(clean).length) return { ok: false, error: "That save doesn't contain any progress." };
    const prog = clean.glitchPong_progression_v1 || {};
    const wallet = clean.glitchcade_wallet_v1 || {};
    const ach = clean.glitchPong_achievements_v1 || { unlocked: {} };
    const known = new Set(GlitchAchievements.ACHIEVEMENTS.map((a) => a.id));
    const exported = typeof obj.exportedAt === "string" && !isNaN(Date.parse(obj.exportedAt)) ? new Date(obj.exportedAt) : null;
    return {
      ok: true,
      save: clean,
      summary: {
        level: prog.level || 1,
        wins: prog.wins || 0,
        matches: prog.matchesPlayed || 0,
        coins: wallet.coins || 0,
        prizes: (wallet.prizes || []).length,
        achievements: Object.keys(ach.unlocked || {}).filter((id) => known.has(id)).length,
        exportedAt: exported
      }
    };
  }

  // Replaces this browser's save with a parsed one. Keys missing from the save
  // are cleared, so the result matches the exported browser.
  function apply(clean) {
    Object.keys(ENTRIES).forEach((key) => {
      try {
        if (key in clean) localStorage.setItem(key, RAW_STRING_KEYS.has(key) ? clean[key] : JSON.stringify(clean[key]));
        else localStorage.removeItem(key);
      } catch (e) {}
    });
    GlitchProgression.load();
    GlitchAchievements.reload();
    GlitchRallyTape.reload();
    if (typeof GlitchCosmetics !== "undefined") GlitchCosmetics.load();
    try { window.dispatchEvent(new CustomEvent("glitchcade:wallet", { detail: GlitchcadeWallet.get() })); } catch (e) {}
  }

  function fileName() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `glitch-pong-save-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  }

  return { toJSON, toCode, snapshot, parse, apply, fileName, CODE_PREFIX };
})();
window.GlitchSave = GlitchSave;


function injectGameById(gameId, options = {}) {
  const glitchFx = !!options.glitchFx;
  const safetyMode = !!options.safetyMode;


  function commonTransition() {
    return new Promise((resolve) => {
      const oldVeil = document.getElementById("__glitchcade_transition");
      if (oldVeil) oldVeil.remove();
      const oldStyle = document.getElementById("__glitchcade_transition_style");
      if (oldStyle) oldStyle.remove();

      const style = document.createElement("style");
      style.id = "__glitchcade_transition_style";
      style.textContent = `
        @keyframes gcSiteCorrupt {
          0% { opacity: 0; transform: scale(1) translateX(0); filter: blur(0px) saturate(1) hue-rotate(0deg); }
          8% { opacity: 1; transform: scale(1.03) translateX(-10px); filter: blur(1.4px) saturate(1.45) hue-rotate(-12deg); }
          16% { opacity: .55; transform: scale(.992) translateX(14px); filter: blur(.2px) saturate(1.15) hue-rotate(8deg); }
          28% { opacity: .95; transform: scale(1.026) translateX(-8px); filter: blur(2px) saturate(1.55) hue-rotate(-18deg); }
          42% { opacity: .66; transform: scale(1.01) translateX(9px); filter: blur(.8px) saturate(1.28) hue-rotate(10deg); }
          58% { opacity: .86; transform: scale(1.018) translateX(-6px); filter: blur(1.2px) saturate(1.42) hue-rotate(-10deg); }
          78% { opacity: .34; transform: scale(1.006) translateX(4px); filter: blur(.4px) saturate(1.08) hue-rotate(6deg); }
          100% { opacity: 0; transform: scale(1) translateX(0); filter: blur(0px) saturate(1) hue-rotate(0deg); }
        }
        @keyframes gcScanSweep {
          0% { transform: translateY(-120%); opacity: 0; }
          10% { opacity: 1; }
          100% { transform: translateY(120%); opacity: 0; }
        }
        @keyframes gcChromaticShake {
          0%,100% { transform: translateX(0); }
          16% { transform: translateX(-8px); }
          32% { transform: translateX(10px); }
          48% { transform: translateX(-6px); }
          64% { transform: translateX(8px); }
          80% { transform: translateX(-4px); }
        }
        @keyframes gcSliceTravel {
          0% { transform: translateX(-12%) skewX(-14deg); opacity: 0; }
          18% { opacity: .95; }
          100% { transform: translateX(18%) skewX(10deg); opacity: 0; }
        }
        @keyframes gcNoiseFlicker {
          0%,100% { opacity: 0; }
          10% { opacity: .18; }
          11% { opacity: .02; }
          20% { opacity: .22; }
          21% { opacity: 0; }
          48% { opacity: .12; }
          49% { opacity: .01; }
          70% { opacity: .18; }
          71% { opacity: .03; }
        }
      `;
      document.documentElement.appendChild(style);

      const veil = document.createElement("div");
      veil.id = "__glitchcade_transition";
      veil.style.cssText = [
        "position:fixed","inset:0","z-index:2147483645","pointer-events:none","overflow:hidden",
        "background:linear-gradient(180deg, rgba(3,8,20,.28), rgba(3,8,20,.64), rgba(3,8,20,.24))",
        "animation:gcSiteCorrupt .96s cubic-bezier(.22,.61,.36,1) forwards"
      ].join(";");

      const lines = document.createElement("div");
      lines.style.cssText = [
        "position:absolute","inset:-10%","mix-blend-mode:screen",
        "background:repeating-linear-gradient(180deg, rgba(255,255,255,0) 0 5px, rgba(86,224,255,.10) 5px 6px, rgba(255,79,216,.07) 6px 7px, transparent 7px 12px)",
        "opacity:.9"
      ].join(";");
      veil.appendChild(lines);

      const noise = document.createElement("div");
      noise.style.cssText = [
        "position:absolute","inset:0","mix-blend-mode:screen","opacity:0",
        "background:repeating-linear-gradient(90deg, rgba(255,255,255,.06) 0 1px, transparent 1px 3px), repeating-linear-gradient(180deg, rgba(255,255,255,.04) 0 1px, transparent 1px 4px)",
        "animation:gcNoiseFlicker .96s linear forwards"
      ].join(";");
      veil.appendChild(noise);

      const sweep = document.createElement("div");
      sweep.style.cssText = [
        "position:absolute","left:0","right:0","height:36%","top:-40%",
        "background:linear-gradient(180deg, rgba(255,255,255,0), rgba(86,224,255,.25), rgba(255,79,216,.16), rgba(255,255,255,0))",
        "filter:blur(10px)","animation:gcScanSweep .92s ease forwards"
      ].join(";");
      veil.appendChild(sweep);

      const rgb = document.createElement("div");
      rgb.style.cssText = [
        "position:absolute","inset:0","mix-blend-mode:screen","opacity:.82",
        "background:linear-gradient(90deg, transparent 0 8%, rgba(255,79,216,.16) 8% 13%, transparent 13% 44%, rgba(86,224,255,.16) 44% 49%, transparent 49% 77%, rgba(255,79,216,.13) 77% 80%, transparent 80% 100%)",
        "animation:gcChromaticShake .18s steps(2,end) infinite"
      ].join(";");
      veil.appendChild(rgb);

      for (let i = 0; i < 10; i++) {
        const slice = document.createElement("div");
        const top = Math.random() * 100;
        const h = 5 + Math.random() * 14;
        slice.style.cssText = [
          "position:absolute",
          "left:-10%",
          `top:${top}%`,
          "width:120%",
          `height:${h}px`,
          "background:linear-gradient(90deg, transparent, rgba(103,239,255,.44), rgba(255,79,216,.38), transparent)",
          "mix-blend-mode:screen",
          "filter:blur(.6px)",
          `animation:gcSliceTravel ${0.18 + Math.random() * 0.18}s steps(3,end) ${i * 0.04}s forwards`
        ].join(";");
        veil.appendChild(slice);
      }

      document.documentElement.appendChild(veil);

      const root = document.documentElement;
      const body = document.body;
      const prevRootAnim = root.style.animation;
      const prevRootFilter = root.style.filter;
      const prevBodyTransform = body ? body.style.transform : "";
      root.style.animation = "gcChromaticShake .12s steps(2,end) 8";
      root.style.filter = "contrast(1.2) saturate(1.25)";
      if (body) body.style.transform = "translateX(-4px)";

      setTimeout(() => {
        root.style.animation = prevRootAnim;
        root.style.filter = prevRootFilter;
        if (body) body.style.transform = prevBodyTransform;
        veil.remove();
        style.remove();
        resolve();
      }, glitchFx ? 980 : 0);
    });
  }


  function installBaseShell(title, helpText) {
    if (window.__glitchcadeCleanup) {
      try { window.__glitchcadeCleanup(); } catch (e) { console.error(e); }
    }

    const d = document;
    const w = window;
    const state = { raf: null, timers: [], listeners: [] };

    const overlay = d.createElement("div");
    overlay.id = "__glitchcade_overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483646;pointer-events:none;overflow:hidden;overscroll-behavior:none;touch-action:none;background:rgba(4,8,18,0.10);";

    const canvas = d.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;user-select:none;-webkit-user-select:none;";
    overlay.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const _hudMobile = (navigator.maxTouchPoints > 0 || 'ontouchstart' in w) && w.innerWidth < 1200;

    const hud = d.createElement("div");
    hud.id = "gp-game-hud";
    hud.style.cssText = [
      "position:absolute","top:max(8px, env(safe-area-inset-top))","left:50%","transform:translateX(-50%)",
      _hudMobile ? "padding:5px 10px" : "padding:10px 18px",
      "border-radius:10px","background:rgba(7,14,30,0.88)",
      "border:1px solid rgba(90,220,255,0.22)","color:#e8fbff",
      _hudMobile ? "font:600 9px monospace" : "font:700 14px monospace",
      "letter-spacing:.04em","text-align:center",
      _hudMobile ? "max-width:96vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" : "min-width:420px",
      "box-shadow:0 0 24px rgba(90,220,255,0.12)"
    ].join(";");
    overlay.appendChild(hud);
    hud.style.display = "none";

    const help = d.createElement("div");
    help.style.cssText = [
      "position:absolute","bottom:16px","left:50%","transform:translateX(-50%)",
      "padding:8px 14px","border-radius:999px","background:rgba(7,14,30,0.78)",
      "border:1px solid rgba(90,220,255,0.18)","color:#9fc8d6","font:12px monospace"
    ].join(";");
    // On mobile, keyboard shortcut hints are useless — hide entirely.
    if (!_hudMobile) help.textContent = helpText + " // Esc quit // R restart";
    overlay.appendChild(help);
    help.style.display = "none";

    const closeBtn = d.createElement("button");
    closeBtn.textContent = "✕";
    closeBtn.style.cssText = [
      "position:absolute","top:max(16px, env(safe-area-inset-top))","right:max(16px, env(safe-area-inset-right))","width:40px","height:40px","border-radius:999px",
      "border:1px solid rgba(113,239,255,0.22)","background:rgba(6,10,18,0.44)",
      "backdrop-filter:blur(6px)","color:#dffcff","font:700 18px monospace","cursor:pointer","pointer-events:auto",
      "box-shadow:0 0 16px rgba(113,239,255,0.08)"
    ].join(";");
    overlay.appendChild(closeBtn);

    function sizeCanvas() {
      const viewport = w.visualViewport;
      const nextWidth = Math.max(1, Math.round(viewport ? viewport.width : w.innerWidth));
      const nextHeight = Math.max(1, Math.round(viewport ? viewport.height : w.innerHeight));
      if (viewport) {
        overlay.style.inset = "auto";
        overlay.style.left = `${Math.round(viewport.offsetLeft || 0)}px`;
        overlay.style.top = `${Math.round(viewport.offsetTop || 0)}px`;
        overlay.style.width = `${nextWidth}px`;
        overlay.style.height = `${nextHeight}px`;
      }
      // Assigning canvas dimensions clears it, so avoid doing that during the
      // duplicate resize events mobile browsers fire while toolbars animate.
      if (canvas.width !== nextWidth) canvas.width = nextWidth;
      if (canvas.height !== nextHeight) canvas.height = nextHeight;
    }
    sizeCanvas();

    function addListener(target, event, handler, options) {
      target.addEventListener(event, handler, options);
      state.listeners.push(() => target.removeEventListener(event, handler, options));
    }

    function addTimer(id) { state.timers.push(id); }

    function updateHUD(text) { hud.innerHTML = text; }

    const previousOverflow = d.documentElement.style.overflow;
    const previousBodyOverflow = d.body ? d.body.style.overflow : "";
    const previousScrollBehavior = d.documentElement.style.scrollBehavior;

    function stopInteraction(event) {
      if (overlay.contains(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }

    function stopKeys(event) {
      // Let text fields (e.g. pasting a save code) handle their own keys.
      if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      const blockedKeys = new Set([
        " ",
        "Spacebar",
        "Space",
        "PageUp",
        "PageDown",
        "Home",
        "End",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Tab"
      ]);

      if (blockedKeys.has(event.key) || blockedKeys.has(event.code)) {
        event.preventDefault();
      }
    }

    d.documentElement.style.overflow = "hidden";
    d.documentElement.style.scrollBehavior = "auto";
    if (d.body) d.body.style.overflow = "hidden";

    d.documentElement.appendChild(overlay);

    addListener(closeBtn, "click", clearScene, true);
    addListener(window, "resize", sizeCanvas, true);
    if (window.visualViewport) {
      addListener(window.visualViewport, "resize", sizeCanvas, true);
      addListener(window.visualViewport, "scroll", sizeCanvas, true);
    }

    addListener(d, "click", stopInteraction, true);
    addListener(d, "dblclick", stopInteraction, true);
    addListener(d, "mousedown", stopInteraction, true);
    addListener(d, "mouseup", stopInteraction, true);
    addListener(d, "contextmenu", stopInteraction, true);
    addListener(d, "pointerdown", stopInteraction, true);
    addListener(d, "touchstart", stopInteraction, true);
    addListener(d, "dragstart", stopInteraction, true);
    addListener(d, "selectstart", stopInteraction, true);
    addListener(w, "wheel", stopInteraction, { capture: true, passive: false });
    addListener(w, "keydown", stopKeys, true);

    function clearScene() {
      if (state.raf) cancelAnimationFrame(state.raf);
      state.timers.forEach(clearTimeout);
      state.listeners.forEach((off) => off());
      d.documentElement.style.overflow = previousOverflow;
      d.documentElement.style.scrollBehavior = previousScrollBehavior;
      if (d.body) d.body.style.overflow = previousBodyOverflow;
      try { overlay.remove(); } catch (e) {}
      const style = document.getElementById("__gc_game_style");
      if (style) style.remove();
      window.__glitchcadeCleanup = null;
    }

    window.__glitchcadeCleanup = clearScene;

    return { d, w, overlay, canvas, ctx, hud, help, closeBtn, updateHUD, clearScene, state, addListener, addTimer, sizeCanvas, title };
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }











  function startDodgeGrid() {
    const shell = installBaseShell("DODGE GRID", "DODGE GRID // WASD or mouse // Survive");
    const { d, w, overlay, canvas, ctx, updateHUD, state, addListener } = shell;

    overlay.style.pointerEvents = "auto";
    canvas.style.pointerEvents = "auto";

    const previousBodyCursor = d.body ? d.body.style.cursor : "";
    if (d.body) d.body.style.cursor = "none";
    state.listeners.push(() => { if (d.body) d.body.style.cursor = previousBodyCursor; });

    const style = d.createElement("style");
    style.id = "__gc_game_style";
    style.textContent = `html, body, * { cursor: none !important; }`;
    d.documentElement.appendChild(style);

    let player = { x: canvas.width * 0.5, y: canvas.height * 0.7, size: 18 };
    let useMouse = false;
    let keys = { w:false, a:false, s:false, d:false, up:false, left:false, down:false, right:false, shiftLeft:false, shiftRight:false };
    let obstacles = [];
    let particles = [];
    let arenaTime = 0;
    let survivalFrames = 0;
    let scoreMultiplier = 1;
    let difficulty = 1;
    let spawnTimer = 0;
    let glitchPulse = 0;
    let screenShake = 0;
    let alive = true;
    let nearMissFrames = 0;

    function snapshotDomHazards() {
      const interestingEls = Array.from(d.querySelectorAll("img, button, a, input, textarea, h1, h2, h3, p, div"))
        .filter((el) => {
          try {
            const r = el.getBoundingClientRect();
            const cs = w.getComputedStyle(el);
            return (
              cs.display !== "none" &&
              cs.visibility !== "hidden" &&
              r.width > 24 &&
              r.height > 16 &&
              r.width < 340 &&
              r.height < 220
            );
          } catch {
            return false;
          }
        })
        .slice(0, 36);

      return interestingEls.map((el) => {
        let label = "";
        let rect = { width: 48, height: 24 };
        try {
          rect = el.getBoundingClientRect();
          label = (el.innerText || el.value || el.alt || el.getAttribute("aria-label") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 12);
        } catch {}
        const tag = (el.tagName || "DIV").toUpperCase();
        let kind = "dom";
        if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "TEXTAREA") kind = "button";
        else if (tag === "IMG") kind = "image";
        return {
          w: Math.min(120, Math.max(34, rect.width * 0.22)),
          h: Math.min(58, Math.max(18, rect.height * 0.22)),
          text: label || tag,
          kind
        };
      });
    }

    let domRects = snapshotDomHazards();

    function rand(min, max) { return Math.random() * (max - min) + min; }
    function pick(arr, fallback) { return arr.length ? arr[Math.floor(Math.random() * arr.length)] : fallback; }
    function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

    function updateHUDText() {
      const secs = (survivalFrames / 60).toFixed(1);
      updateHUD(
        `DODGE GRID // TIME: <span style="color:#7ef9ff">${secs}s</span> // ` +
        `DIFF: <span style="color:#ff8feb">${difficulty.toFixed(1)}</span> // ` +
        `MULTI: <span style="color:#ffd27a">x${scoreMultiplier.toFixed(1)}</span>`
      );
    }

    function addParticleBurst(x, y, color1, color2, count=16) {
      for (let i = 0; i < count; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(1.5, 5.5);
        const life = rand(12, 26);
        particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life, maxLife: life,
          size: rand(2, 5),
          color: i % 2 ? color1 : color2
        });
      }
    }

    function createHazard(type) {
      const speedScale = 2.2 + difficulty * 0.45;

      if (type === "square-stream") {
        const size = rand(18, 34);
        const y = rand(90, canvas.height - 90);
        const fromLeft = Math.random() > 0.5;
        obstacles.push({
          type,
          x: fromLeft ? -80 : canvas.width + 80,
          y,
          w: size,
          h: size,
          vx: fromLeft ? rand(speedScale, speedScale + 2.5) : -rand(speedScale, speedScale + 2.5),
          vy: 0,
          hue: "cyan",
          life: 0
        });
      } else if (type === "diagonal") {
        const size = rand(18, 34);
        const fromLeft = Math.random() > 0.5;
        obstacles.push({
          type,
          x: fromLeft ? -40 : canvas.width + 40,
          y: rand(120, canvas.height - 120),
          w: size,
          h: size,
          vx: fromLeft ? rand(speedScale, speedScale + 1.8) : -rand(speedScale, speedScale + 1.8),
          vy: rand(-1.8, 1.8),
          hue: "pink",
          life: 0,
          rot: rand(0, Math.PI * 2)
        });
      } else if (type === "grid-burst") {
        const cols = 5 + Math.floor(difficulty * 0.3);
        const gap = 42;
        const startX = rand(80, Math.max(100, canvas.width - 80 - cols * gap));
        const fromTop = Math.random() > 0.5;
        for (let i = 0; i < cols; i++) {
          obstacles.push({
            type,
            x: startX + i * gap,
            y: fromTop ? -30 - i * 6 : canvas.height + 30 + i * 6,
            w: 24,
            h: 24,
            vx: rand(-0.25, 0.25),
            vy: fromTop ? rand(speedScale, speedScale + 1.5) : -rand(speedScale, speedScale + 1.5),
            hue: i % 2 ? "cyan" : "pink",
            life: 0
          });
        }
      } else if (type === "dom-frag") {
        const frag = pick(domRects, { w: rand(42, 90), h: rand(18, 34), text: "DOM", kind: "dom" });
        const fromLeft = Math.random() > 0.5;
        obstacles.push({
          type,
          x: fromLeft ? -frag.w - 20 : canvas.width + frag.w + 20,
          y: rand(100, canvas.height - 120),
          w: frag.w,
          h: frag.h,
          vx: fromLeft ? rand(speedScale - 0.5, speedScale + 1.8) : -rand(speedScale - 0.5, speedScale + 1.8),
          vy: rand(-0.8, 0.8),
          hue: frag.kind === "button" ? "amber" : (frag.kind === "image" ? "pink" : "amber"),
          life: 0,
          text: frag.text || "DOM",
          rot: rand(-0.35, 0.35),
          kind: frag.kind || "dom"
        });
      } else if (type === "glitch-path") {
        const count = 7;
        const startY = rand(110, canvas.height - 110);
        const fromLeft = Math.random() > 0.5;
        for (let i = 0; i < count; i++) {
          obstacles.push({
            type,
            x: fromLeft ? -40 - i * 26 : canvas.width + 40 + i * 26,
            y: startY + Math.sin(i * 0.9) * 52,
            w: 18,
            h: 18,
            vx: fromLeft ? rand(speedScale + 0.8, speedScale + 2.2) : -rand(speedScale + 0.8, speedScale + 2.2),
            vy: Math.cos(i * 0.7) * 0.5,
            hue: i % 2 ? "cyan" : "pink",
            life: i * 8
          });
        }
      }
    }

    function spawnWave() {
      const types = ["square-stream", "diagonal", "grid-burst", "dom-frag", "glitch-path"];
      createHazard(pick(types, "square-stream"));
      if (difficulty > 2.4 && Math.random() > 0.55) createHazard(pick(types, "diagonal"));
      if (difficulty > 3.2 && Math.random() > 0.6) createHazard("dom-frag");
    }

    function playerMove() {
      const speed = 6.2;
      if (!useMouse) {
        if (keys.w || keys.up) player.y -= speed;
        if (keys.s || keys.down) player.y += speed;
        if (keys.a || keys.left) player.x -= speed;
        if (keys.d || keys.right) player.x += speed;
      }
      player.x = clamp(player.x, 18, canvas.width - 18);
      player.y = clamp(player.y, 86, canvas.height - 18);
    }

    addListener(overlay, "mousemove", (e) => {
      useMouse = true;
      player.x = e.clientX;
      player.y = e.clientY;
    }, true);

    addListener(d, "keydown", (e) => {
      if (e.key === "Escape") window.__glitchcadeCleanup && window.__glitchcadeCleanup();
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        resetGame();
      }
      if (e.key === "w" || e.key === "W") { keys.w = true; useMouse = false; }
      if (e.key === "a" || e.key === "A") { keys.a = true; useMouse = false; }
      if (e.key === "s" || e.key === "S") { keys.s = true; useMouse = false; }
      if (e.key === "d" || e.key === "D") { keys.d = true; useMouse = false; }
      if (e.key === "ArrowUp") { keys.up = true; useMouse = false; }
      if (e.key === "ArrowLeft") { keys.left = true; useMouse = false; }
      if (e.key === "ArrowDown") { keys.down = true; useMouse = false; }
      if (e.key === "ArrowRight") { keys.right = true; useMouse = false; }
    }, true);

    addListener(d, "keyup", (e) => {
      if (e.key === "w" || e.key === "W") keys.w = false;
      if (e.key === "a" || e.key === "A") keys.a = false;
      if (e.key === "s" || e.key === "S") keys.s = false;
      if (e.key === "d" || e.key === "D") keys.d = false;
      if (e.key === "ArrowUp") keys.up = false;
      if (e.key === "ArrowLeft") keys.left = false;
      if (e.key === "ArrowDown") keys.down = false;
      if (e.key === "ArrowRight") keys.right = false;
    }, true);

    function collides(o) {
      const half = player.size * 0.5;
      return !(
        player.x + half < o.x ||
        player.x - half > o.x + o.w ||
        player.y + half < o.y ||
        player.y - half > o.y + o.h
      );
    }

    function nearMiss(o) {
      const pad = 18;
      const half = player.size * 0.5;
      return !(
        player.x + half + pad < o.x ||
        player.x - half - pad > o.x + o.w ||
        player.y + half + pad < o.y ||
        player.y - half - pad > o.y + o.h
      );
    }

    function drawBackground() {
      const jitterX = screenShake > 0 ? rand(-5, 5) : 0;
      const jitterY = screenShake > 0 ? rand(-3, 3) : 0;
      ctx.save();
      ctx.translate(jitterX, jitterY);

      ctx.clearRect(-20, -20, canvas.width + 40, canvas.height + 40);
      ctx.fillStyle = "rgba(4,8,18,0.14)";
      ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);

      for (let y = 0; y < canvas.height; y += 5) {
        ctx.fillStyle = "rgba(255,255,255,0.022)";
        ctx.fillRect(0, y, canvas.width, 1);
      }

      if (glitchPulse > 0) {
        const a = Math.min(0.22, glitchPulse / 100);
        for (let i = 0; i < 6; i++) {
          const gy = (arenaTime * 11 + i * 63) % canvas.height;
          ctx.fillStyle = `rgba(103,239,255,${a})`;
          ctx.fillRect(0, gy, canvas.width, 3);
          ctx.fillStyle = `rgba(255,79,216,${a * 0.95})`;
          ctx.fillRect(0, gy + 4, canvas.width, 2);
        }
      }

      ctx.restore();
    }

    function drawObstacle(o) {
      ctx.save();
      if (o.rot) {
        ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
        ctx.rotate(o.rot + Math.sin(o.life * 0.08) * 0.08);
        ctx.translate(-o.w / 2, -o.h / 2);
      } else {
        ctx.translate(o.x, o.y);
      }

      if (o.hue === "cyan") {
        ctx.shadowColor = "rgba(103,239,255,0.9)";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "rgba(18,110,138,0.72)";
        ctx.strokeStyle = "rgba(103,239,255,0.95)";
      } else if (o.hue === "pink") {
        ctx.shadowColor = "rgba(255,79,216,0.9)";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "rgba(128,24,88,0.70)";
        ctx.strokeStyle = "rgba(255,79,216,0.95)";
      } else {
        ctx.shadowColor = "rgba(255,210,122,0.8)";
        ctx.shadowBlur = 16;
        ctx.fillStyle = "rgba(132,92,24,0.72)";
        ctx.strokeStyle = "rgba(255,210,122,0.95)";
      }

      if (o.kind === "button") {
        if (ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(0, 0, o.w, o.h, 8);
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillRect(0, 0, o.w, o.h);
          ctx.lineWidth = 2;
          ctx.strokeRect(0, 0, o.w, o.h);
        }
      } else {
        ctx.fillRect(0, 0, o.w, o.h);
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, o.w, o.h);
      }

      if (o.text) {
        ctx.fillStyle = "rgba(255,255,255,0.86)";
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "center";
        ctx.fillText(o.text, o.w / 2, o.h / 2 + 3);
      }

      ctx.restore();
    }

    function drawPlayer() {
      ctx.save();
      const px = player.x - player.size / 2;
      const py = player.y - player.size / 2;
      ctx.shadowColor = nearMissFrames > 0 ? "rgba(255,210,122,0.95)" : "rgba(103,239,255,0.95)";
      ctx.shadowBlur = 28;

      ctx.fillStyle = nearMissFrames > 0 ? "rgba(255,210,122,0.98)" : "rgba(103,239,255,0.98)";
      ctx.fillRect(px, py, player.size, player.size);

      ctx.strokeStyle = "rgba(255,79,216,0.95)";
      ctx.lineWidth = 2;
      ctx.strokeRect(px, py, player.size, player.size);

      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(player.x - 10, player.y);
      ctx.lineTo(player.x + 10, player.y);
      ctx.moveTo(player.x, player.y - 10);
      ctx.lineTo(player.x, player.y + 10);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(103,239,255,0.28)";
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(player.x - 2 - i * 7, player.y - 2 + Math.sin((arenaTime + i) * 0.25) * 2, 4, 4);
      }
      ctx.restore();
    }

    function drawParticles() {
      for (const p of particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        const color = p.color.replace("0.95", a.toFixed(2)).replace("0.9", a.toFixed(2));
        ctx.fillStyle = color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }

    function renderGameOver() {
      drawBackground();
      obstacles.forEach(drawObstacle);
      drawParticles();

      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#eef7ff";
      ctx.font = "bold 48px monospace";
      ctx.textAlign = "center";
      ctx.fillText("DODGE GRID", canvas.width / 2, canvas.height / 2 - 50);
      ctx.fillStyle = "#ff8feb";
      ctx.font = "bold 22px monospace";
      ctx.fillText("SYSTEM COLLAPSE", canvas.width / 2, canvas.height / 2 - 8);
      ctx.fillStyle = "#7ef9ff";
      ctx.font = "bold 16px monospace";
      ctx.fillText(`TIME ${(survivalFrames / 60).toFixed(1)}s   //   MULTI x${scoreMultiplier.toFixed(1)}`, canvas.width / 2, canvas.height / 2 + 28);
      ctx.fillStyle = "#ffd27a";
      ctx.fillText("PRESS R TO RESTART", canvas.width / 2, canvas.height / 2 + 64);
    }

    function resetGame() {
      player.x = canvas.width * 0.5;
      player.y = canvas.height * 0.7;
      obstacles = [];
      particles = [];
      arenaTime = 0;
      survivalFrames = 0;
      scoreMultiplier = 1;
      difficulty = 1;
      spawnTimer = 0;
      glitchPulse = 0;
      screenShake = 0;
      nearMissFrames = 0;
      alive = true;
      domRects = snapshotDomHazards();
      for (let i = 0; i < 4; i++) spawnWave();
      updateHUDText();
    }

    function loop() {
      if (!alive) {
        renderGameOver();
        state.raf = requestAnimationFrame(loop);
        return;
      }

      arenaTime += 1;
      survivalFrames += 1;
      difficulty = 1 + survivalFrames / 600;
      scoreMultiplier = 1 + survivalFrames / 900;
      spawnTimer -= 1;
      if (glitchPulse > 0) glitchPulse -= 1;
      if (screenShake > 0) screenShake -= 1;
      if (nearMissFrames > 0) nearMissFrames -= 1;

      playerMove();

      if (spawnTimer <= 0) {
        spawnWave();
        spawnTimer = Math.max(10, 36 - Math.floor(difficulty * 3));
        glitchPulse = Math.min(20, glitchPulse + 6);
      }

      let nearMissFound = false;

      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        o.life += 1;
        o.x += o.vx;
        o.y += o.vy;

        if (o.type === "glitch-path") {
          o.y += Math.sin((o.life + i * 11) * 0.15) * 1.2;
        }

        if (
          o.x > canvas.width + 200 || o.x + o.w < -200 ||
          o.y > canvas.height + 200 || o.y + o.h < -200
        ) {
          obstacles.splice(i, 1);
          continue;
        }

        if (collides(o)) {
          alive = false;
          screenShake = 18;
          glitchPulse = 30;
          addParticleBurst(player.x, player.y, "rgba(103,239,255,0.95)", "rgba(255,79,216,0.95)", 30);
        } else if (nearMiss(o)) {
          nearMissFound = true;
        }
      }

      if (nearMissFound) {
        nearMissFrames = 6;
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.life -= 1;
        if (p.life <= 0) particles.splice(i, 1);
      }

      drawBackground();
      obstacles.forEach(drawObstacle);
      drawParticles();
      drawPlayer();

      updateHUDText();
      state.raf = requestAnimationFrame(loop);
    }

    resetGame();
    loop();
  }


  function startCursorArena() {
    const shell = installBaseShell("CURSOR ARENA", "CURSOR ARENA // Mouse aim // Click shoot");
    const { d, w, overlay, canvas, ctx, updateHUD, state, addListener } = shell;

    const previousBodyCursor = d.body ? d.body.style.cursor : "";
    if (d.body) d.body.style.cursor = "none";
    state.listeners.push(() => { if (d.body) d.body.style.cursor = previousBodyCursor; });

    const style = d.createElement("style");
    style.id = "__gc_game_style";
    style.textContent = `html, body, * { cursor: none !important; }`;
    d.documentElement.appendChild(style);

    overlay.style.pointerEvents = "auto";
    canvas.style.pointerEvents = "auto";

    let mouseX = canvas.width / 2;
    let mouseY = canvas.height / 2;
    let score = 0;
    let shots = 0;
    let hits = 0;
    let combo = 0;
    let comboTimer = 0;
    let glitchPulse = 0;
    let missPulse = 0;
    let spawnTimer = 0;
    let arenaTime = 0;
    let targetSpeedScale = 1;
    let shakeFrames = 0;

    const targets = [];
    const particles = [];
    const ripples = [];
    const shotsFx = [];

    function rand(min, max) { return Math.random() * (max - min) + min; }
    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function accuracy() { return shots ? Math.round((hits / shots) * 100) : 100; }

    function updateHudText() {
      updateHUD(
        `CURSOR ARENA // SCORE: <span style="color:#7ef9ff">${score}</span> // ` +
        `COMBO: <span style="color:#ff8feb">x${combo}</span> // ` +
        `ACC: <span style="color:#ffd27a">${accuracy()}%</span>`
      );
    }

    function spawnTarget() {
      const radius = rand(16, 28);
      const pad = 60;
      const x = rand(pad + radius, canvas.width - pad - radius);
      const y = rand(90 + radius, canvas.height - 90 - radius);
      const drift = rand(0.3, 1.2) * targetSpeedScale;
      targets.push({
        x, y, radius,
        vx: rand(-drift, drift),
        vy: rand(-drift, drift),
        phase: rand(0, Math.PI * 2),
        life: 0,
        hue: Math.random() > 0.5 ? "cyan" : "pink",
        hp: radius > 22 ? 2 : 1
      });
    }

    function addBurst(x, y, colorA, colorB) {
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(1.5, 6.5);
        const life = rand(16, 30);
        particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life,
          maxLife: life,
          color: i % 2 ? colorA : colorB,
          size: rand(1.5, 4.2)
        });
      }
      ripples.push({ x, y, r: 8, life: 18, maxLife: 18 });
    }

    function fireShot() {
      shots += 1;
      shotsFx.push({ x: mouseX, y: mouseY, life: 8 });

      let best = null;
      let bestDist = Infinity;
      for (const t of targets) {
        const dx = mouseX - t.x;
        const dy = mouseY - t.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= t.radius + 10 && dist < bestDist) {
          best = t;
          bestDist = dist;
        }
      }

      if (best) {
        hits += 1;
        combo += 1;
        comboTimer = 90;
        glitchPulse = 18 + Math.min(combo * 2, 26);
        best.hp -= 1;
        addBurst(best.x, best.y, "rgba(103,239,255,0.95)", "rgba(255,79,216,0.95)");

        if (best.hp <= 0) {
          const idx = targets.indexOf(best);
          if (idx >= 0) targets.splice(idx, 1);
          score += 100 + (combo - 1) * 20;
        } else {
          score += 35 + combo * 5;
        }
      } else {
        combo = 0;
        comboTimer = 0;
        missPulse = 18;
        glitchPulse = 10;
        shakeFrames = 8;
      }

      updateHudText();
    }

    function resetArena() {
      score = 0;
      shots = 0;
      hits = 0;
      combo = 0;
      comboTimer = 0;
      glitchPulse = 0;
      missPulse = 0;
      spawnTimer = 0;
      arenaTime = 0;
      targetSpeedScale = 1;
      shakeFrames = 0;
      targets.length = 0;
      particles.length = 0;
      ripples.length = 0;
      shotsFx.length = 0;
      for (let i = 0; i < 5; i++) spawnTarget();
      updateHudText();
    }

    addListener(overlay, "mousemove", (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    }, true);

    addListener(overlay, "mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      fireShot();
    }, true);

    addListener(overlay, "contextmenu", (e) => {
      e.preventDefault();
    }, true);

    addListener(d, "keydown", (e) => {
      if (e.key === "Escape") window.__glitchcadeCleanup && window.__glitchcadeCleanup();
      if (e.key === "r" || e.key === "R") resetArena();
    }, true);

    function drawBackground() {
      const jitterX = shakeFrames > 0 ? rand(-5, 5) : 0;
      const jitterY = shakeFrames > 0 ? rand(-3, 3) : 0;

      ctx.save();
      ctx.translate(jitterX, jitterY);
      ctx.clearRect(-20, -20, canvas.width + 40, canvas.height + 40);
      ctx.fillStyle = "rgba(4,8,18,0.15)";
      ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);

      for (let y = 0; y < canvas.height; y += 5) {
        ctx.fillStyle = "rgba(255,255,255,0.022)";
        ctx.fillRect(0, y, canvas.width, 1);
      }

      if (glitchPulse > 0 || missPulse > 0) {
        const a = Math.min(0.18, (glitchPulse + missPulse) / 120);
        for (let i = 0; i < 5; i++) {
          const gy = (arenaTime * 13 + i * 77) % canvas.height;
          ctx.fillStyle = `rgba(103,239,255,${a})`;
          ctx.fillRect(0, gy, canvas.width, 3);
          ctx.fillStyle = `rgba(255,79,216,${a * 0.95})`;
          ctx.fillRect(0, gy + 4, canvas.width, 2);
        }
      }

      ctx.restore();
    }

    function drawTarget(t) {
      const ringColor = t.hue === "cyan" ? "rgba(103,239,255,0.96)" : "rgba(255,79,216,0.96)";
      const fillColor = t.hue === "cyan" ? "rgba(8,50,66,0.55)" : "rgba(64,10,44,0.55)";

      ctx.save();
      ctx.translate(t.x, t.y);
      const pulse = 1 + Math.sin(t.life * 0.14 + t.phase) * 0.08;
      ctx.scale(pulse, pulse);

      ctx.shadowColor = ringColor;
      ctx.shadowBlur = 24 + (combo > 3 ? 8 : 0);

      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = ringColor;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius - 1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath();
      ctx.arc(0, 0, t.radius * 0.52, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-t.radius - 6, 0);
      ctx.lineTo(-t.radius * 0.35, 0);
      ctx.moveTo(t.radius * 0.35, 0);
      ctx.lineTo(t.radius + 6, 0);
      ctx.moveTo(0, -t.radius - 6);
      ctx.lineTo(0, -t.radius * 0.35);
      ctx.moveTo(0, t.radius * 0.35);
      ctx.lineTo(0, t.radius + 6);
      ctx.stroke();

      if (t.hp > 1) {
        ctx.fillStyle = "rgba(255,210,122,0.9)";
        ctx.font = "bold 12px monospace";
        ctx.textAlign = "center";
        ctx.fillText(String(t.hp), 0, 4);
      }

      ctx.restore();
    }

    function drawParticles() {
      for (const p of particles) {
        const a = clamp01(p.life / p.maxLife);
        const color = p.color.includes("0.95") ? p.color.replace("0.95", a.toFixed(2)) : p.color.replace("0.9", a.toFixed(2));
        ctx.fillStyle = color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }

    function drawRipples() {
      for (const r of ripples) {
        const a = clamp01(r.life / r.maxLife);
        ctx.strokeStyle = `rgba(103,239,255,${a * 0.35})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawShots() {
      for (const s of shotsFx) {
        const a = clamp01(s.life / 8);
        ctx.strokeStyle = `rgba(255,255,255,${a * 0.95})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x - 12, s.y);
        ctx.lineTo(s.x + 12, s.y);
        ctx.moveTo(s.x, s.y - 12);
        ctx.lineTo(s.x, s.y + 12);
        ctx.stroke();
      }
    }

    function drawCrosshair() {
      const aura = combo > 2 ? 20 : 14;
      ctx.save();
      ctx.shadowColor = combo > 2 ? "rgba(255,79,216,0.75)" : "rgba(103,239,255,0.75)";
      ctx.shadowBlur = 20 + combo * 2;

      ctx.strokeStyle = "rgba(103,239,255,0.95)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mouseX, mouseY, 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255,79,216,0.65)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mouseX - aura, mouseY);
      ctx.lineTo(mouseX - 5, mouseY);
      ctx.moveTo(mouseX + 5, mouseY);
      ctx.lineTo(mouseX + aura, mouseY);
      ctx.moveTo(mouseX, mouseY - aura);
      ctx.lineTo(mouseX, mouseY - 5);
      ctx.moveTo(mouseX, mouseY + 5);
      ctx.lineTo(mouseX, mouseY + aura);
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.beginPath();
      ctx.arc(mouseX, mouseY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawTrail() {
      ctx.save();
      ctx.fillStyle = combo > 2 ? "rgba(255,79,216,0.18)" : "rgba(103,239,255,0.16)";
      for (let i = 0; i < 5; i++) {
        const tx = mouseX - i * 9;
        const ty = mouseY + Math.sin((arenaTime + i) * 0.25) * 3;
        ctx.fillRect(tx - 2, ty - 2, 4, 4);
      }
      ctx.restore();
    }

    function updateWorld() {
      arenaTime += 1;
      spawnTimer -= 1;
      if (comboTimer === 0 && combo > 0) combo = 0;

      targetSpeedScale = 1 + Math.min(score / 2800, 1.4);
      const minTargets = 4 + Math.min(Math.floor(score / 1200), 4);

      if (targets.length < minTargets || spawnTimer <= 0) {
        spawnTarget();
        spawnTimer = Math.max(14, 48 - Math.floor(score / 180));
      }

      for (const t of targets) {
        t.life += 1;
        t.x += t.vx;
        t.y += t.vy + Math.sin(t.life * 0.04 + t.phase) * 0.12;
        if (t.x < t.radius + 14 || t.x > canvas.width - t.radius - 14) t.vx *= -1;
        if (t.y < t.radius + 80 || t.y > canvas.height - t.radius - 40) t.vy *= -1;
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.life -= 1;
        if (p.life <= 0) particles.splice(i, 1);
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += 3.2;
        r.life -= 1;
        if (r.life <= 0) ripples.splice(i, 1);
      }

      for (let i = shotsFx.length - 1; i >= 0; i--) {
        shotsFx[i].life -= 1;
        if (shotsFx[i].life <= 0) shotsFx.splice(i, 1);
      }

      if (glitchPulse > 0) glitchPulse -= 1;
      if (missPulse > 0) missPulse -= 1;
      if (shakeFrames > 0) shakeFrames -= 1;
    }

    function renderFrame() {
      drawBackground();
      drawRipples();
      for (const t of targets) drawTarget(t);
      drawParticles();
      drawTrail();
      drawShots();
      drawCrosshair();
      updateHudText();
    }

    function loop() {
      updateWorld();
      renderFrame();
      state.raf = requestAnimationFrame(loop);
    }

    resetArena();
    loop();
  }


  function startPong(options = {}) {
    // Hard-stop audio from any previous game instance before constructing a
    // new one. Mobile orientation changes can race delayed launch callbacks.
    if (typeof window.__glitchPongStopAudio === "function") {
      try { window.__glitchPongStopAudio(); } catch (error) {}
      window.__glitchPongStopAudio = null;
    }
    const shell = installBaseShell("TRUE DOM PONG", "TRUE DOM PONG // CHOOSE MODE");
    const { ctx, canvas, updateHUD, state, addListener, addTimer, overlay, hud, help } = shell;

    hud.style.display = "none";
    help.style.display = "none";
    help.textContent = "GLITCH PONG // W/S or ↑/↓ // Shift + direction dash // Esc back/pause // R restart";
    shell.closeBtn.style.display = "none";

    const audioUserInitiated = !!options.audioUserInitiated;
    const introVoiceDelayMs = Number.isFinite(options.introVoiceDelayMs) ? Math.max(0, options.introVoiceDelayMs) : 3000;
    const introVoiceStartAtMs = Number.isFinite(options.introVoiceStartAtMs) ? options.introVoiceStartAtMs : Date.now();
    let currentScreen = "main";
    let isPaused = false;

    const MOBILE_RENDER_ASSET_VERSION = "mobile-menu-16";
    const resolveFreshAssetPath = (path) => {
      const resolved = resolveAssetPath(path);
      return `${resolved}${resolved.includes("?") ? "&" : "?"}v=${MOBILE_RENDER_ASSET_VERSION}`;
    };
    const BLUE_PADDLE_SRC = resolveAssetPath("assets/blue_paddle.png");
    const RED_PADDLE_SRC = resolveAssetPath("assets/red_paddle.png");
    const PONG_MENU_SRC = resolveFreshAssetPath("assets/glitch_pong_menu_FINAL.png");
    const MAIN_MENU_SRC = resolveAssetPath("assets/glitch_pong_main_menu.png");
    const PAUSE_MENU_SRC = resolveAssetPath("assets/pause_menu.png");
    const COUNTDOWN_3_SRC = resolveAssetPath("assets/3.png");
    const COUNTDOWN_2_SRC = resolveAssetPath("assets/2.png");
    const COUNTDOWN_1_SRC = resolveAssetPath("assets/1.png");
    const COUNTDOWN_GO_SRC = resolveAssetPath("assets/GO.png");
    // The Eye, open and shut. glitchpong-eye.js moves his pupil, so the game no
    // longer loads the pictures of him looking left and right.
    const BOSS_EYE_NEUTRAL_SRC = resolveFreshAssetPath("assets/boss_eye_neutral.png");
    const BOSS_EYE_NEUTRAL_BLINK_SRC = resolveFreshAssetPath("assets/straight_eye_blink.png");

    // ── Mobile detection: scale ball & paddle for touch screens ──────────────
    const mobilePointer = navigator.maxTouchPoints > 0 || 'ontouchstart' in window || window.matchMedia?.('(pointer: coarse)').matches;
    const compactLandscape = Math.min(window.innerWidth, window.innerHeight) <= 500 && Math.max(window.innerWidth, window.innerHeight) <= 1024;
    const isMobileDevice = (mobilePointer && window.innerWidth < 1200) || compactLandscape;

    // Keep gameplay objects out of iPhone notches and rounded screen corners
    // while allowing the arena background to remain truly edge-to-edge.
    let safeInsetLeft = 0;
    let safeInsetRight = 0;
    let safeInsetBottom = 0;   // the home indicator's strip
    const safeAreaProbe = document.createElement("div");
    safeAreaProbe.setAttribute("aria-hidden", "true");
    safeAreaProbe.style.cssText = [
      "position:absolute", "inset:0", "visibility:hidden", "pointer-events:none",
      "padding-left:env(safe-area-inset-left, 0px)",
      "padding-right:env(safe-area-inset-right, 0px)",
      "padding-bottom:env(safe-area-inset-bottom, 0px)"
    ].join(";");
    overlay.appendChild(safeAreaProbe);

    function refreshGameplaySafeArea() {
      if (!isMobileDevice) {
        safeInsetLeft = 0;
        safeInsetRight = 0;
        safeInsetBottom = 0;
        return;
      }
      const safeStyle = getComputedStyle(safeAreaProbe);
      const maxInset = Math.max(0, canvas.width * 0.12);
      safeInsetLeft = Math.min(maxInset, Math.max(0, parseFloat(safeStyle.paddingLeft) || 0));
      safeInsetRight = Math.min(maxInset, Math.max(0, parseFloat(safeStyle.paddingRight) || 0));
      safeInsetBottom = Math.min(canvas.height * 0.1, Math.max(0, parseFloat(safeStyle.paddingBottom) || 0));
    }

    // Where the Heat and XP bars go: clear of the rounded corners and the notch
    // at the sides, and lifted off the home indicator at the bottom.
    function hudBarFrame() {
      return {
        x: 20 + safeInsetLeft,
        w: Math.max(40, canvas.width - 40 - safeInsetLeft - safeInsetRight),
        lift: Math.max(0, safeInsetBottom - 6)
      };
    }

    refreshGameplaySafeArea();

    if (isMobileDevice) {
      overlay.classList.add("gp-mobile-ui");
      const mobileUiStyle = document.createElement("style");
      mobileUiStyle.id = "__gp_mobile_ui_style";
      mobileUiStyle.textContent = `
        #__glitchcade_overlay.gp-mobile-ui { touch-action:auto !important; }
        #__glitchcade_overlay.gp-mobile-ui canvas { touch-action:none !important; }
        .gp-mobile-ui .gp-mobile-panel {
          /* Padding counts inside the size: without this the lobby panels came */
          /* out taller and wider than the screen and lost their edges. */
          box-sizing:border-box !important;
          /* Between the notch and the far edge, and above the home bar. As wide */
          /* and tall as the glass, a panel put its first tab under the notch on */
          /* the narrow iPhones and its BACK button under the home bar on all. */
          width:calc(100% - 2 * max(8px, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px))) !important;
          max-width:760px !important;
          max-height:calc(100% - 12px - env(safe-area-inset-bottom, 0px)) !important;
          top:calc(50% - env(safe-area-inset-bottom, 0px) / 2) !important;
          padding:12px 14px !important;
          border-radius:16px !important;
          overflow-x:hidden !important;
          overflow-y:auto !important;
          overscroll-behavior:contain !important;
          touch-action:pan-y !important;
          -webkit-overflow-scrolling:touch;
          scrollbar-width:thin;
        }
        .gp-mobile-ui .gp-mobile-panel button,
        .gp-mobile-ui .gp-mobile-panel input { min-height:44px; }
        .gp-mobile-ui #gp-main-menu,
        .gp-mobile-ui #gp-mode-menu,
        .gp-mobile-ui #gp-pause-menu {
          width:min(96vw, calc((100dvh - 12px) * 1.7778), 980px) !important;
          height:auto !important;
          max-height:calc(100dvh - 12px) !important;
          aspect-ratio:16 / 9 !important;
        }
        .gp-mobile-ui #gp-main-menu [aria-label="Play"],
        .gp-mobile-ui #gp-main-menu [aria-label="Settings"],
        .gp-mobile-ui #gp-mode-menu [data-mode-choice] { min-height:44px; }
        .gp-mobile-ui .gp-corner-action {
          width:44px !important;
          height:44px !important;
          min-height:44px !important;
          padding:0 !important;
          justify-content:center !important;
          border-radius:12px !important;
        }
        .gp-mobile-ui .gp-corner-action span { display:none !important; }
        .gp-mobile-ui #gp-stats-action { right:11% !important; }
        .gp-mobile-ui #gp-store-action { right:2.5% !important; }
        .gp-mobile-ui #gp-achievements-action { right:6.75% !important; top:calc(4.2% + 52px) !important; }
        .gp-mobile-ui #gp-achievements-list { grid-template-columns:1fr !important; }
        .gp-mobile-ui #gp-exit-action { left:2.5% !important; }
        /* Two short lines on a phone, so the button stays clear of the title's G. */
        .gp-mobile-ui #gp-daily-action { left:2.5% !important; flex-direction:column !important; align-items:flex-start !important; gap:3px !important; padding:6px 9px !important; font-size:10px !important; }
        .gp-mobile-ui #gp-daily-action svg { display:none !important; }
        /* The shortest iPhone screens (Display Zoom, 320 points high) draw the */
        /* title small enough for the button to touch its G again. */
        @media (max-height: 340px) {
          .gp-mobile-ui #gp-daily-action { left:0.4% !important; padding:5px 7px !important; font-size:9px !important; }
        }
        .gp-mobile-ui #gp-mode-back-action { left:2.5% !important; }
        /* Out of the middle, where it sat on top of the PLAYER 2 button. */
        .gp-mobile-ui #gp-custom-action {
          left:auto !important;
          right:2.5% !important;
          /* Lifted off the strip the home bar owns. */
          bottom:max(2.2%, calc(env(safe-area-inset-bottom, 0px) - 4px)) !important;
          transform:none !important;
          min-height:44px !important;
        }
        /* Custom Match's own choices were 34 points tall: under a thumb's width. */
        .gp-mobile-ui #gp-custom-panel [data-custom-set],
        .gp-mobile-ui #gp-custom-panel [data-custom-opponent] { min-height:44px !important; }
        /* BACK stays on screen: a phone has no Esc key, and these panels scroll */
        /* a long way (the Store lists every cosmetic) before the button. */
        .gp-mobile-ui #gp-settings-panel > button[aria-label="Back"],
        .gp-mobile-ui #gp-store-panel > button[aria-label="Store Back"],
        .gp-mobile-ui #gp-stats-panel > button[aria-label="Stats Back"],
        .gp-mobile-ui #gp-achievements-panel > button[aria-label="Achievements Back"] {
          position:sticky;
          bottom:-12px;
          z-index:5;
          width:100%;
          margin:12px 0 0 !important;
          background:rgb(9,16,30) !important;
          box-shadow:0 -10px 14px rgba(5,9,18,.92);
        }
        .gp-mobile-ui #gp-pause-menu button { min-width:44px; min-height:44px; }
        .gp-mobile-ui #gp-tab-bar {
          display:grid !important;
          /* One row on a phone held sideways: three rows of tabs left the */
          /* settings themselves less than half of the screen. */
          grid-template-columns:repeat(auto-fit,minmax(96px,1fr)) !important;
          gap:6px !important;
          position:sticky;
          top:-12px;
          z-index:4;
          padding:4px 0 8px;
          background:rgba(6,11,22,.98);
        }
        .gp-mobile-ui #gp-tab-bar button {
          min-height:44px;
          padding:7px 4px !important;
          font-size:10px !important;
          letter-spacing:.05em !important;
        }
        .gp-mobile-ui #gp-pane-controls > div:not(#gp-controls-body) { display:none !important; }
        .gp-mobile-ui #gp-settings-panel > div:first-child,
        .gp-mobile-ui #gp-stats-panel > div:first-child { font-size:19px !important; margin-bottom:8px !important; }
        .gp-mobile-ui #gp-pane-howto > div:nth-child(2),
        .gp-mobile-ui #gp-appearance-body > div:nth-child(2) {
          grid-template-columns:1fr !important;
        }
        .gp-mobile-ui .gp-stats-grid { grid-template-columns:repeat(2,minmax(0,1fr)) !important; }
        .gp-mobile-ui .gp-arena-record {
          grid-template-columns:1.5fr repeat(2,.7fr) !important;
          font-size:10px !important;
        }
        .gp-mobile-ui .gp-arena-record .gp-mobile-hide { display:none !important; }
        .gp-mobile-ui .gp-stat-insights { grid-template-columns:1fr !important; }
        .gp-mobile-ui #gp-arena-panel { touch-action:pan-x pan-y !important; }
        .gp-mobile-ui .gp-arena-title,
        .gp-mobile-ui .gp-difficulty-title { font-size:20px !important; margin-bottom:3px !important; }
        .gp-mobile-ui .gp-arena-hint { font-size:10px !important; margin-bottom:10px !important; }
        .gp-mobile-ui .gp-arena-grid {
          display:flex !important;
          gap:10px !important;
          overflow-x:auto !important;
          overflow-y:hidden !important;
          scroll-snap-type:x mandatory;
          touch-action:pan-x !important;
          padding:2px 2px 8px;
          margin-bottom:8px !important;
          -webkit-overflow-scrolling:touch;
        }
        .gp-mobile-ui .gp-arena-card {
          flex:0 0 min(68vw,250px);
          min-width:min(68vw,250px);
          scroll-snap-align:center;
          padding:12px 9px !important;
        }
        .gp-mobile-ui .gp-arena-card > div:first-child { font-size:17px !important; }
        .gp-mobile-ui .gp-mobile-sticky-actions {
          position:sticky;
          bottom:-12px;
          z-index:3;
          padding:6px 0 2px;
          background:rgb(5,9,18);
        }
        .gp-mobile-ui .gp-difficulty-grid { gap:8px !important; margin-bottom:12px !important; }
        .gp-mobile-ui .gp-difficulty-grid > button { padding:11px 6px !important; border-radius:12px !important; }
        .gp-mobile-ui .gp-difficulty-grid > button > div:first-child { font-size:17px !important; margin-bottom:6px !important; }
        .gp-mobile-ui .gp-difficulty-grid > button > div:last-child { font-size:9px !important; line-height:1.45 !important; }
        .gp-mobile-ui .gp-ai-toggle-row { grid-template-columns:1fr !important; gap:8px !important; margin:0 0 10px !important; }
        .gp-mobile-ui .gp-ai-toggle-row [data-ai-vs-ai] { grid-column:1 !important; }
        .gp-mobile-ui .gp-online-panel input { font-size:16px !important; }
        .gp-mobile-ui .gp-online-actions { gap:7px !important; }
        .gp-mobile-ui .gp-online-actions button { padding:9px 10px !important; }
        .gp-mobile-ui .gp-online-button-row { flex-wrap:wrap; }
        .gp-mobile-ui #gp-game-hud {
          left:max(8px,env(safe-area-inset-left)) !important;
          right:max(64px,calc(env(safe-area-inset-right) + 58px)) !important;
          top:max(8px,env(safe-area-inset-top)) !important;
          width:auto !important;
          max-width:none !important;
          transform:none !important;
          padding:5px 7px !important;
          white-space:normal !important;
          overflow:visible !important;
          line-height:1.25 !important;
        }
        .gp-mobile-ui .gp-mobile-hud-grid {
          display:grid;
          grid-template-columns:repeat(4,minmax(0,1fr));
          gap:4px;
          align-items:center;
        }
        .gp-mobile-ui .gp-mobile-hud-grid span { white-space:nowrap; text-align:center; }
        .gp-mobile-ui .gp-mobile-hud-status { margin-top:3px; text-align:center; font-size:8px; }
      `;
      document.head.appendChild(mobileUiStyle);
      state.listeners.push(() => mobileUiStyle.remove());
    }

    // Mobile performance controller. It only changes visual density, never
    // gameplay timing or physics, so adaptive quality cannot alter a rally.
    const PERFORMANCE_STORAGE_KEY = "glitchPongPerformance";
    let batterySaverEnabled = false;
    try {
      const savedPerformance = JSON.parse(localStorage.getItem(PERFORMANCE_STORAGE_KEY) || "null");
      batterySaverEnabled = !!(savedPerformance && savedPerformance.batterySaver);
    } catch (error) {}
    // Whether the court pulses with the music (Settings > Appearance). Its own
    // record: the arcade rewrites the one above whole when it flips battery saver.
    const BEAT_PULSE_STORAGE_KEY = "glitchPong_beatPulse_v1";
    let beatPulseEnabled = true;
    try {
      const savedPulse = JSON.parse(localStorage.getItem(BEAT_PULSE_STORAGE_KEY) || "null");
      beatPulseEnabled = !(savedPulse && savedPulse.on === false);
    } catch (error) {}
    let adaptiveQualityLevel = isMobileDevice ? 1 : 2; // 0 low, 1 balanced, 2 high
    let measuredFps = 60;
    let qualitySampleStart = 0;
    let qualitySampleFrames = 0;
    let lowFpsWindows = 0;
    let highFpsWindows = 0;

    function savePerformanceSettings() {
      try {
        localStorage.setItem(PERFORMANCE_STORAGE_KEY, JSON.stringify({ batterySaver: batterySaverEnabled }));
      } catch (error) {}
    }

    // The player's switch, or the arcade's low-battery check (glitchcade-power.js).
    function savingPower() {
      return batterySaverEnabled || !!(window.GlitchPower && window.GlitchPower.lowBattery);
    }

    function getVisualQualityScale() {
      if (savingPower()) return 0.42;
      return adaptiveQualityLevel === 2 ? 1 : adaptiveQualityLevel === 1 ? 0.72 : 0.50;
    }

    function getVisualQualityLabel() {
      if (batterySaverEnabled) return "BATTERY SAVER";
      return adaptiveQualityLevel === 2 ? "HIGH" : adaptiveQualityLevel === 1 ? "BALANCED" : "LOW";
    }

    // shadowBlur is the most expensive thing a 2D canvas draws, and the neon look
    // uses it everywhere. Shrink every glow radius when quality steps down.
    function shadowBlurScale() {
      if (savingPower()) return 0.3;
      return adaptiveQualityLevel === 2 ? 1 : adaptiveQualityLevel === 1 ? 0.6 : 0.3;
    }
    const nativeShadowBlur = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "shadowBlur");
    if (nativeShadowBlur && nativeShadowBlur.set) {
      Object.defineProperty(ctx, "shadowBlur", {
        configurable: true,
        get() { return nativeShadowBlur.get.call(this); },
        set(value) { nativeShadowBlur.set.call(this, value * shadowBlurScale()); }
      });
    }

    function sampleAdaptiveQuality(now) {
      if (savingPower() || currentScreen !== "game" || isPaused || document.hidden) {
        qualitySampleStart = now || performance.now();
        qualitySampleFrames = 0;
        return;
      }
      if (!qualitySampleStart) qualitySampleStart = now;
      qualitySampleFrames += 1;
      const elapsed = now - qualitySampleStart;
      if (elapsed < 1800) return;
      measuredFps = Math.round((qualitySampleFrames * 1000) / Math.max(1, elapsed));
      qualitySampleStart = now;
      qualitySampleFrames = 0;

      if (measuredFps < 43) {
        lowFpsWindows += 1;
        highFpsWindows = 0;
        if (lowFpsWindows >= 2 && adaptiveQualityLevel > 0) {
          adaptiveQualityLevel -= 1;
          lowFpsWindows = 0;
        }
      } else if (measuredFps > 56) {
        highFpsWindows += 1;
        lowFpsWindows = 0;
        if (highFpsWindows >= 3 && adaptiveQualityLevel < 2) {
          adaptiveQualityLevel += 1;
          highFpsWindows = 0;
        }
      } else {
        lowFpsWindows = 0;
        highFpsWindows = 0;
      }
    }

    let paddleH = isMobileDevice ? Math.round(canvas.height * 0.25) : 140;   // ~94 on 375 h
    let paddleW = isMobileDevice ? 22 : 22;
    const paddleEdgeGap = isMobileDevice ? 14 : 20;
    let leftX = paddleEdgeGap + safeInsetLeft;
    let rightX = canvas.width - paddleEdgeGap - safeInsetRight - paddleW;
    const BASE_BALL_R = isMobileDevice ? 9 : 10;
    let BALL_R = BASE_BALL_R;   // ball radius (Custom matches can resize it)

    // Heat system. Paddle hits add Heat; Heat cools as the ball TRAVELS, not as
    // time passes. Cooling is measured in court distance, so the same rally
    // builds the same Heat on any screen size and at any ball speed: a slow
    // ball can't bleed Heat away between hits. The rates match the old
    // per-frame cooling at HEAT_COOL_SPEED, which keeps a standard rally's feel
    // (30/50/80/100% Heat after about 3/6/10/12 hits).
    const HEAT_PER_HIT     = 12.5;
    const HEAT_DECAY_BASE  = 0.022;  // per court unit of travel at HEAT_COOL_SPEED
    const HEAT_DECAY_SCALE = 0.017;  // extra cooling that grows with Heat
    const HEAT_COOL_SPEED  = 8;

    let leftY  = canvas.height / 2 - paddleH / 2;
    let rightY = canvas.height / 2 - paddleH / 2;
    let ballX = canvas.width / 2;
    let ballY = canvas.height / 2;

    // ── Court scale ─────────────────────────────────────────────────────────
    // Ball speeds are tuned for a 1280px-wide screen, where the paddle faces
    // are 1196px apart. Horizontal movement is scaled to the real distance
    // between the paddles so a shot takes the same time to cross any screen.
    // Vertical speed stays in pixels, so how far a paddle has to travel while
    // the ball crosses is the same on every screen as well.
    const REFERENCE_COURT_SPAN = 1196;
    function courtSpeedScale() { return Math.max(0.2, (rightX - (leftX + paddleW)) / REFERENCE_COURT_SPAN); }
    // Where the ball was before this frame's move, so glitch walls can catch a
    // fast ball that would otherwise jump straight over a thin wall.
    let wallSweepFromX = null, wallSweepFromY = null;
    let vx = 6 * (Math.random() > 0.5 ? 1 : -1);
    let vy = (Math.random() * 4) - 2;
    let leftScore = 0;
    let rightScore = 0;
    let WIN_SCORE = 7;

    // ── Match rules ────────────────────────────────────────────────────────
    // STANDARD reproduces normal Glitch Pong exactly. A Custom match copies the
    // player's saved settings into `rules` when it starts.
    const STANDARD_RULES = Object.freeze({
      winScore: 7,
      startSpeed: 6,        // serve speed (px/frame)
      speedGain: 1,         // multiplier on per-hit speed-up (0 = constant speed)
      maxSpeed: 24,         // horizontal cap, 0 = uncapped
      ballSize: 1,
      teleport: true,       // ball blinks to a random spot
      jukes: true,          // sudden mid-court direction fakes
      pulses: true,         // short speed surges / stalls
      decoys: true,         // afterimage decoy balls at high Heat
      sentience: true,      // spite, exhaustion wobble, serve memory
      heatRate: 1,          // Heat per hit multiplier (0 = Heat never builds)
      glitchWalls: true,
      boss: true,           // the Eye at max Heat
      ownGoal: true,        // your own colour past you scores 2 (3 at Critical Heat); glitch reversals make the ball neutral
      powerups: "normal",   // "off" | "normal" | "frequent"
      fx: 1                 // screen-glitch intensity (0 = calm camera)
    });
    const CUSTOM_PRESETS = {
      clean:    { speedGain: 0.6, maxSpeed: 20, teleport: false, jukes: false, pulses: false, decoys: false, sentience: false, heatRate: 0, glitchWalls: false, boss: false, ownGoal: false, powerups: "normal", fx: 0 },
      mild:     { speedGain: 0.8, maxSpeed: 24, teleport: false, jukes: true, pulses: false, decoys: false, sentience: true, heatRate: 0.5, glitchWalls: true, boss: false, ownGoal: false, powerups: "normal", fx: 0.5 },
      standard: {},
      chaos:    { startSpeed: 8, speedGain: 1.6, maxSpeed: 0, heatRate: 1.8, powerups: "frequent", fx: 1.6 }
    };
    const CUSTOM_RULES_KEY = "glitchPong_customRules_v1";
    let customRules = (() => {
      try { return Object.assign({}, STANDARD_RULES, JSON.parse(localStorage.getItem(CUSTOM_RULES_KEY) || "{}")); }
      catch (e) { return Object.assign({}, STANDARD_RULES); }
    })();
    let customOpponent = "ai";   // "ai" | "local"
    let customMatch = false;     // the next/current match uses customRules (no coins or XP)
    // DAILY GLITCH (iPhone app): today's challenge while it is being played, as
    // GlitchDaily.challenge() returned it. Unlike a Custom match it is a normal match
    // against the AI with a few rules changed, so it earns XP, coins and achievements.
    let dailyMatch = null;
    let dailyRestore = null;      // the arena and difficulty to put back afterwards
    let dailyPanel = null, dailyBtn = null;
    let matchBestRally = 0;       // the longest rally of this match, in hits
    let matchEyeSurvivals = 0;    // times the Eye was survived in this match
    let criticalRumbleAt = 0;     // when the app last started its Critical Heat rumble
    let rules = STANDARD_RULES;
    let gameOver = false;
    let winner = null;

    let modeSelected = false;
    let twoPlayerMode = false;
    // Online games never run the local simulation. This state only holds the
    // latest server snapshot plus socket/session credentials for reconnection.
    const onlineState = { active:false, socket:null, session:null, snapshot:null, receivedAt:0, input:"stop", ended:false, reconnecting:false, statsRecorded:false };
    // The court the online referee plays on (server/authoritative-pong.js; a test
    // keeps these in step with it). Everything it sends is in these units, and
    // its speeds are per second.
    const ONLINE_COURT = { width: 960, height: 540, paddleX: 38, paddleW: 16, paddleH: 118 };
    // The referee's court is fitted between the notch insets, like a local one.
    function onlineScaleX() { return (canvas.width - safeInsetLeft - safeInsetRight) / ONLINE_COURT.width; }
    let aiDifficulty = "medium"; // "easy" | "medium" | "hard"
    let aiVsAiMode = false;       // spectator mode: both paddles use aiDifficulty
    let roundFrozen = true;
    let pendingLaunchDir = 1;

    // ── Maps that change the court ──────────────────────────────────────────
    // PENALTY BOX, STACK OVERFLOW, MEMORY LEAK and DEFRAG. Their rules live in
    // glitchpong-arenas.js; this is the glue. `arenaRules.id` is only set while
    // a local match is on one of those maps, so the menu demo, the other arenas
    // and online matches (whose host runs plain Pong) all see an ordinary court.
    const ArenaRules = window.GlitchArenas || null;
    const arenaRules = ArenaRules ? ArenaRules.createState() : { id: null };
    const arenaCourt = { width: 0, height: 0, leftFace: 0, rightFace: 0, leftWall: 0, rightWall: 0, ballR: 0, paddleH: 0, xScale: 1 };
    const arenaBall = { x: 0, y: 0, vx: 0, vy: 0 };
    function courtNow() {
      arenaCourt.width = canvas.width;
      arenaCourt.height = canvas.height;
      arenaCourt.leftFace = leftX + paddleW;
      arenaCourt.rightFace = rightX;
      arenaCourt.leftWall = leftX - 4;                  // the end walls sit just behind the paddles
      arenaCourt.rightWall = rightX + paddleW + 4;
      arenaCourt.ballR = BALL_R;
      arenaCourt.paddleH = paddleH;
      arenaCourt.xScale = courtSpeedScale();
      return arenaCourt;
    }
    function courtTopAt(x) { return arenaRules.id ? ArenaRules.topAt(arenaRules, courtNow(), x) : 0; }
    function courtBottomAt(x) { return arenaRules.id ? ArenaRules.bottomAt(arenaRules, courtNow(), x) : canvas.height; }
    // A band clear of the walls from one paddle to the other, for placing things.
    function courtBand() { return arenaRules.id ? ArenaRules.band(arenaRules, courtNow()) : { top: 0, bottom: canvas.height }; }
    function courtYAt(share) { const b = courtBand(); return b.top + (b.bottom - b.top) * share; }
    function paddleMinY() { return arenaRules.id ? ArenaRules.paddleBand(arenaRules, courtNow()).top : 0; }
    function paddleMaxY() { return (arenaRules.id ? ArenaRules.paddleBand(arenaRules, courtNow()).bottom : canvas.height) - paddleH; }
    // PENALTY BOX sets the paddles in from the edge, so there is a goal behind
    // each one to see. Every other court keeps them where they always were.
    // In an online match they are drawn where the referee's court has them (see
    // ONLINE_COURT), so the ball turns round at the paddle you can see.
    function placePaddleAnchors() {
      if (onlineState.active) {
        const sx = onlineScaleX();
        leftX = safeInsetLeft + (ONLINE_COURT.paddleX + ONLINE_COURT.paddleW) * sx - paddleW;
        rightX = safeInsetLeft + (ONLINE_COURT.width - ONLINE_COURT.paddleX - ONLINE_COURT.paddleW) * sx;
        paddleH = Math.round(ONLINE_COURT.paddleH * canvas.height / ONLINE_COURT.height);
        return;
      }
      paddleH = isMobileDevice ? Math.round(canvas.height * 0.25) : 140;
      const gap = paddleEdgeGap + (arenaRules.id === "penalty" ? (isMobileDevice ? 20 : 30) : 0);
      leftX = gap + safeInsetLeft;
      rightX = canvas.width - gap - safeInsetRight - paddleW;
    }
    function startArenaRules(id) {
      if (!ArenaRules) return;
      arenaRules.id = ArenaRules.IDS.includes(id) ? id : null;
      placePaddleAnchors();
      ArenaRules.start(arenaRules, id, courtNow());
    }
    function arenaRoundReset() {
      arenaBall.lock = -1;                              // QUANTUM SHIFT: the new ball hasn't been through a portal
      if (arenaRules.id) ArenaRules.roundReset(arenaRules, courtNow());
    }
    // BREAKPOINT CROSSOVER, TILT, QUANTUM SHIFT and LAST TRAIN put things on the
    // court. `arenaObstacles` is where power-ups and glitch walls must not go.
    const OBJECT_MAPS = { bricks: true, tilt: true, portal: true, train: true };
    const arenaSpot = { x: 0, y: 0 };
    let trainPhaseSeen = "idle";
    function arenaObstacles() { return OBJECT_MAPS[arenaRules.id] ? ArenaRules.obstacles(arenaRules, courtNow()) : []; }
    function clearOfObstacles(x, y, w, h, pad) {
      return arenaObstacles().every((o) => x + w + pad <= o.x || x - pad >= o.x + o.w || y + h + pad <= o.y || y - pad >= o.y + o.h);
    }
    // The ball against the bricks, bumpers, portals or train.
    function arenaObjects() {
      arenaBall.x = ballX; arenaBall.y = ballY; arenaBall.vx = vx; arenaBall.vy = vy;
      arenaBall.px = wallSweepFromX === null ? ballX : wallSweepFromX;
      arenaBall.py = wallSweepFromY === null ? ballY : wallSweepFromY;
      const hit = ArenaRules.objects(arenaRules, courtNow(), arenaBall);
      if (!hit) return;
      ballX = arenaBall.x; ballY = arenaBall.y; vx = arenaBall.vx; vy = arenaBall.vy;
      // Like any glitch that sends the ball back the way it came, these make it
      // neutral: worth 1 point, never an own goal.
      if (hit.reversed) ballOwner = "neutral";
      if (hit.type === "portal") {
        ballTrail = [];
        wallSweepFromX = null;                          // a jump, not a move through a glitch wall
        spawnCosmeticFx(ballOwner, "teleport", hit.from.x, hit.from.y, { to: hit.to });
        burstSparks(hit.from.x, hit.from.y, ["46,230,197", "255,255,255"], 8, 2.4);
        burstSparks(hit.to.x, hit.to.y, ["46,230,197", "255,255,255"], 8, 2.4);
        glitchPulse = Math.max(glitchPulse, 6);
        pongAudio.mapSfx("portal");
        return;
      }
      impactFreezeFrames = Math.max(impactFreezeFrames, 1);
      triggerCameraKick(Math.sign(vx) * 7, (Math.random() - 0.5) * 6, 0.006);
      if (hit.type === "brick") {
        burstSparks(hit.x, hit.y, [brickTint(hit.index), "255,255,255"], 14, 3.4);
        glitchPulse = Math.max(glitchPulse, 8);
        pongAudio.mapSfx("brick");
        // Breaking through can leave a power-up in the gap.
        const chance = rules.powerups === "off" ? 0 : ArenaRules.TUNING.dropChance[rules.powerups === "frequent" ? 1 : 0];
        if (!arenaPowerup && Math.random() < chance) {
          arenaPowerup = { type: POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)], x: hit.x, y: hit.y, r: POWERUP_RADIUS, life: 900, pulse: 0 };
        }
      } else if (hit.type === "bumper") {
        burstSparks(hit.x, hit.y, ["255,90,90", "255,236,200"], 10, 3);
        glitchPulse = Math.max(glitchPulse, 10);
        pongAudio.mapSfx("bumper");
      } else {
        burstSparks(hit.x, hit.y, ["255,200,90", "255,255,255"], 12, 3.6);
        glitchPulse = Math.max(glitchPulse, 12);
        pongAudio.mapSfx("train");
      }
    }
    // COOLANT LEAK: how far a dash moved each paddle during this frame's input.
    // A dash is a blink, so it is kept out of the slide.
    const arenaDashShift = { left: 0, right: 0 };
    // A paddle on `side` ("left" or "right") just returned the ball.
    function arenaOnReturn(side) {
      ArenaRules.onReturn(arenaRules);                                   // MEMORY LEAK narrows
      ArenaRules.echoReturn(arenaRules, courtNow(), side, getHeatRatio()); // ECHO sends out its ghosts
      ArenaRules.panicHit(arenaRules);                                   // KERNEL PANIC flashes the lights
      if (arenaRules.id === "echo") echoRipples.push({ x: side === "left" ? leftX + paddleW : rightX, y: ballY, age: 0 });
    }
    // THE EYE'S LAIR is the reward for clearing the Eye Gauntlet in the arcade
    // (cabinet 11). The arcade keeps that count in its own save.
    function eyeGauntletCleared() {
      // The iPhone app has no arcade, so there the lair is earned from the Eye itself.
      if (GLITCH_STANDALONE) return (GlitchProgression.data.bossSurvivals || 0) >= STANDALONE_LAIR_SURVIVALS;
      try {
        const floor = JSON.parse(localStorage.getItem("glitchcade_floor_v1") || "null");
        return !!(floor && floor.gauntlet && floor.gauntlet.clears > 0);
      } catch (error) { return false; }
    }
    // Heat at which the Eye turns up: 100%, or sooner in its lair.
    function eyeArrivesAt() { return HEAT_MAX * (arenaRules.id ? ArenaRules.eyeHeat(arenaRules) : 1); }
    function arenaLocked(arena) { return !!arena.eyeReward && !eyeGauntletCleared() && !adminCheats(); }
    // BEAT DROP: extra speed for a return that lands on the beat.
    function beatReturn(side) {
      const boost = ArenaRules.returnBoost(arenaRules, side);
      if (boost) { glitchPulse = Math.max(glitchPulse, 12); pongAudio.beatHit(); }
      return boost;
    }
    // The ball against the map's top and bottom walls. True when it bounced.
    function arenaWalls() {
      arenaBall.x = ballX; arenaBall.y = ballY; arenaBall.vx = vx; arenaBall.vy = vy;
      const hit = ArenaRules.walls(arenaRules, courtNow(), arenaBall);
      ballX = arenaBall.x; ballY = arenaBall.y; vy = arenaBall.vy;
      if (!hit) return false;
      if (hit.type === "wrap") {
        ballTrail = [];                                 // or the trail would streak the height of the screen
        wallSweepFromX = null;                          // a wrap is a jump, not a move through a glitch wall
        if (hit.toX !== hit.fromX) { glitchPulse = Math.max(glitchPulse, 10); pongAudio.teleport(); }
        return false;
      }
      return true;
    }
    function updateArenaRules() {
      if (!arenaRules.id) return;
      const live = !roundFrozen && !countdownActive && !bossModeActive && !preBossActive && shakeFrames === 0
        && !gameOver && !finalScoreCinematic && progScreen !== "levelUp" && progScreen !== "perkSelect";
      arenaSpot.x = ballX; arenaSpot.y = ballY; arenaSpot.vx = vx;
      ArenaRules.update(arenaRules, courtNow(), getHeatRatio(), criticalHeat, live, Math.random, arenaSpot);
      if (arenaRules.id === "train") {
        // The crossing bell while the signals flash, then the train itself.
        const train = arenaRules.train;
        if (train.phase === "warning" && live && train.timer % 15 === 0) pongAudio.mapSfx(train.timer % 30 === 0 ? "bellHigh" : "bellLow");
        if (train.phase === "passing" && trainPhaseSeen !== "passing") pongAudio.mapSfx(train.express ? "express" : "trainPass");
        trainPhaseSeen = train.phase;
      }
      // BEAT DROP makes its own music, one eighth note at a time, from the same
      // clock that decides whether a return is on the beat.
      if (arenaRules.id === "beat" && arenaRules.beat.ticked && !gameOver) pongAudio.beatStep(arenaRules.beat.step, getHeatRatio());
      if (arenaRules.id === "rooftop" && arenaRules.rooftop.struck) {
        pongAudio.thunder();
        triggerCameraKick((Math.random() - 0.5) * 10, 6, 0.01);
      }
      // Walls that move take whatever is in their way with them.
      leftY = clamp(leftY, paddleMinY(), paddleMaxY());
      rightY = clamp(rightY, paddleMinY(), paddleMaxY());
      const band = courtBand();
      if (arenaPowerup) arenaPowerup.y = clamp(arenaPowerup.y, band.top + arenaPowerup.r + 6, band.bottom - arenaPowerup.r - 6);
      for (const wall of glitchWalls) {
        if (wall.phase === "dying" || (wall.y >= band.top + 6 && wall.y + wall.h <= band.bottom - 6)) continue;
        wall.phase = "dying";
        wall.dyingTimer = wall.dyingMax;
        wall.fragments = makeWallFragments(wall);
      }
    }

    // ── Ball Sentience ─────────────────────────────────────────────────────
    // Spite: track score gap so ball develops a subtle bias toward loser
    let spiteBias       = 0;   // -1 = help left, +1 = help right, 0 = neutral
    // Exhaustion: after 30+ hits, ball wobbles as if tired
    let exhaustionPhase = 0;   // sine phase in radians
    let exhaustionAmp   = 0;   // wobble amplitude (px/frame added to vy)
    // Drowsy visuals — Z particles that float up from the ball during exhaustion
    let drowsyZs           = [];   // array of { x,y,vx,vy,size,rot,life,maxLife }
    let drowsyZSpawnTimer  = 0;
    let drowsyWarningTimer = 0;    // countdown for "DROWSY" flash banner
    let drowsyWarningShown = false;
    // Memory: last 3 Y positions where each side MISSED (ball went past paddle)
    const missMemory = { left: [], right: [] };
    // Wall-stuck detection: if wall bounce fires twice within 1 second, teleport the ball
    let lastWallBounceTime = 0;
    const STUCK_REFERENCE_HEIGHT = 720;   // the court height the one-second stuck-ball window was tuned for

    // ── Key Bindings ──────────────────────────────────────────────────────
    const KB_STORAGE = "glitchPong_keyBindings_v1";
    const KB_DEFAULTS = {
      p1Up:   "KeyW",
      p1Down: "KeyS",
      p1Dash: "ShiftLeft",
      p2Up:   "ArrowUp",
      p2Down: "ArrowDown",
      p2Dash: "ShiftRight"
    };

    let keyBindings = (() => {
      try {
        const saved = JSON.parse(localStorage.getItem(KB_STORAGE) || "{}");
        return Object.assign({}, KB_DEFAULTS, saved);
      } catch(e) { return Object.assign({}, KB_DEFAULTS); }
    })();

    function saveKeyBindings() {
      try { localStorage.setItem(KB_STORAGE, JSON.stringify(keyBindings)); } catch(e) {}
    }

    // Human-readable label for a key code
    function codeToLabel(code) {
      if (!code) return "—";
      const map = {
        ShiftLeft:"L.Shift", ShiftRight:"R.Shift",
        Space:"Space", Enter:"Enter", Escape:"Esc",
        Backspace:"Back", Tab:"Tab", CapsLock:"Caps",
        ArrowUp:"↑", ArrowDown:"↓", ArrowLeft:"←", ArrowRight:"→",
        ControlLeft:"L.Ctrl", ControlRight:"R.Ctrl",
        AltLeft:"L.Alt", AltRight:"R.Alt"
      };
      if (map[code]) return map[code];
      if (code.startsWith("Key"))    return code.slice(3);
      if (code.startsWith("Digit"))  return code.slice(5);
      if (code.startsWith("Numpad")) return "Num" + code.slice(6);
      if (code.startsWith("F") && !isNaN(code.slice(1))) return code;
      return code;
    }

    let rebindingTarget = null;  // key of keyBindings currently being captured
    let shakeFrames = 0;
    let scoreFlashFrames = 0;
    let breachFlashFrames = 0;
    let breachSide = 0;
    let glitchPulse = 0;
    let arenaJitter = 0;
    let heat = 0;
    let rallyHits = 0;
    const HEAT_MAX = 100;

    // New additive systems: combo, decoys, clutch mode.
    let combo = 0;
    let comboTimer = 0;
    const COMBO_MAX_TIME = 120;
    let decoys = [];

    // ── Color Charge & Critical Heat ─────────────────────────────────────────
    let colorCharge     = 1;     // consecutive same-paddle hits (1 = base, 6 = max)
    let lastHitSide     = null;  // 'left' | 'right' | null
    let chargeFlashT    = 0;     // brief flash timer on charge-up
    let criticalHeat    = false; // heat >= HEAT_CRITICAL
    let criticalHeatTimer = 0;   // countdown for "CRITICAL HEAT" warning display
    const HEAT_CRITICAL   = 80;  // % threshold for 3-point color-match penalty
    const MAX_COLOR_CHARGE = 6;

    // ── Glitch Wall System ────────────────────────────────────────────────
    let glitchWalls = [];
    let glitchWallSpawnCooldown = 240;
    let decoyCooldown = 300;
    let clutchMode = false;

    // Glitch behavior state.
    let ballTrail = [];
    const ghostTrailLimit = 6;
    let pulseFrames = 0;
    let pulseCooldown = 240 + Math.floor(Math.random() * 240);
    let speedMultiplier = 1;
    let teleportCooldown = 600 + Math.floor(Math.random() * 600);
    let jukeCooldown = 300 + Math.floor(Math.random() * 300);

    // Cinematic camera state.
    let cameraZoom = 1;
    let cameraTargetZoom = 1;
    let cameraKickX = 0;
    let cameraKickY = 0;
    let cameraDriftX = 0;
    let cameraDriftY = 0;
    let impactFreezeFrames = 0;

    // Paddle dash state. Human players get a short glitch burst movement.
    const DASH_DISTANCE = 76;
    const DASH_COOLDOWN_MAX = 58;
    let leftDashCooldown = 0;
    let rightDashCooldown = 0;
    let leftDashTrail = [];
    let rightDashTrail = [];
    // Cosmetic effects (glitchpong-cosmetics.js): one-shot hit/score/teleport
    // effects, when each paddle last returned the ball, and last frame's state.
    const cosmeticFx = typeof GlitchCosmetics !== "undefined" ? GlitchCosmetics.createFX() : null;
    const cosmeticHitAt = { blue: -1e9, red: -1e9 };
    const cosmeticWatch = { owner: null, left: null, right: null, x: 0, y: 0, last: 0,
      hits: { blue: 0, red: 0 },                 // returns by each paddle this match (Bad ROM, Brickwork)
      face: 0, rally: 0,                         // changes on every hit (D20); hits since the last point
      scoredAt: { blue: -1e9, red: -1e9 },       // when each side last scored, for the score displays
      introAt: -1e9 };                           // when the match started, for the name cards

    // Powerup system: only one arena pickup exists at a time. The ball color tracks
    // ownership, and whichever paddle owns the ball when it collects the pickup gets
    // the reward.
    let ballOwner = "neutral";
    let arenaPowerup = null;
    let powerupSpawnCooldown = 520;
    const POWERUP_RADIUS = 16;
    const POWERUP_TYPES = ["shield", "power", "split"];
    const powerState = {
      blue: { shieldTimer: 0, powerStrikeReady: false, splitReady: false },
      red: { shieldTimer: 0, powerStrikeReady: false, splitReady: false }
    };

    const keys = { w:false, s:false, up:false, down:false };
    let p1Touch = null; // the finger moving P1's paddle
    let p2Touch = null; // the finger moving P2's paddle in local multiplayer

    // Let go of both paddles: used when the match pauses or the app leaves the
    // screen, where the keyup or touchend that would do it may never come.
    function releaseHeldControls() {
      const wasSteering = !!p1Touch || keys.w || keys.s;
      keys.w = false; keys.s = false; keys.up = false; keys.down = false;
      p1Touch = null; p2Touch = null;
      if (wasSteering && onlineState.active) onlineSendInput("stop");
    }

    // Cosmetic-only paddle palettes. These neon values were picked to retain
    // contrast against the Classic, Matrix, and Construct arena palettes.
    const PADDLE_COLOR_OPTIONS = [
      { id:"cyan",    name:"ION CYAN",       hex:"#00d9ff", rgb:"0,217,255" },
      { id:"magenta", name:"HOT MAGENTA",    hex:"#ff4fd8", rgb:"255,79,216" },
      { id:"gold",    name:"SOLAR GOLD",     hex:"#ffd166", rgb:"255,209,102" },
      { id:"orange",  name:"EMBER ORANGE",   hex:"#ff8a3d", rgb:"255,138,61" },
      { id:"violet",  name:"ULTRAVIOLET",    hex:"#b18cff", rgb:"177,140,255" },
      { id:"white",   name:"GHOST WHITE",    hex:"#f4f7ff", rgb:"244,247,255" }
    ];
    const paddleColorSelection = { blue:"cyan", red:"magenta" };

    try {
      const savedPaddleColors = JSON.parse(localStorage.getItem("glitchPongPaddleColors") || "null");
      if (savedPaddleColors && PADDLE_COLOR_OPTIONS.some(c => c.id === savedPaddleColors.blue) && PADDLE_COLOR_OPTIONS.some(c => c.id === savedPaddleColors.red)) {
        paddleColorSelection.blue = savedPaddleColors.blue;
        paddleColorSelection.red = savedPaddleColors.red;
      }
    } catch (error) {}

    // Older saves could contain duplicate colours. Repair them once so every
    // match has instantly readable, distinct paddles.
    if (paddleColorSelection.blue === paddleColorSelection.red) {
      paddleColorSelection.red = PADDLE_COLOR_OPTIONS.find(color => color.id !== paddleColorSelection.blue).id;
      try { localStorage.setItem("glitchPongPaddleColors", JSON.stringify(paddleColorSelection)); } catch (error) {}
    }

    function getPaddleColor(owner) {
      const id = paddleColorSelection[owner];
      return PADDLE_COLOR_OPTIONS.find(color => color.id === id) || PADDLE_COLOR_OPTIONS[0];
    }

    function ownerRgb(owner) {
      return owner === "neutral" ? "255,255,255" : getPaddleColor(owner).rgb;
    }

    function ownerHex(owner) {
      return owner === "neutral" ? "#ffffff" : getPaddleColor(owner).hex;
    }

    function setPaddleColor(owner, colorId) {
      if (!PADDLE_COLOR_OPTIONS.some(color => color.id === colorId)) return;
      const otherOwner = owner === "blue" ? "red" : "blue";
      if (paddleColorSelection[otherOwner] === colorId) return;
      paddleColorSelection[owner] = colorId;
      try { localStorage.setItem("glitchPongPaddleColors", JSON.stringify(paddleColorSelection)); } catch (error) {}
    }

    const bluePaddleImage = new Image();
    const redPaddleImage = new Image();
    const countdown3Image = new Image();
    const countdown2Image = new Image();
    const countdown1Image = new Image();
    const countdownGoImage = new Image();
    const bossEyeNeutralImage = new Image();
    const bossEyeNeutralBlinkImage = new Image();
    let bossEyeNeutralReady = false;
    let bossEyeNeutralBlinkReady = false;
    let leftImageReady = false;
    let rightImageReady = false;
    let rallyHeatAudio = 0;

    // Countdown / launch staging. The ball waits until GO clears the screen.
    let countdownActive = false;
    let countdownPhaseIndex = -1;
    let countdownFrame = 0;
    const COUNTDOWN_PHASES = [
      { key: "3", duration: 34 },
      { key: "2", duration: 34 },
      { key: "1", duration: 34 },
      { key: "GO", duration: 38 }
    ];


    // ─── In-game Progression State ──────────────────────────────────────────
    // Loaded once when the game initialises; survives restarts via GlitchProgression
    let progScreen = null;   // null | 'levelUp' | 'perkSelect' | 'matchSummary'
    let progScreenTimer  = 0;
    let progLevelData    = null;   // { level, title }
    let progPerkOptions  = [];     // array of 3 perk objects
    let progSelectedPerk = 0;     // 0/1/2 keyboard choice
    let progSummaryData  = null;   // match summary object
    let progSummaryTimer = 0;
    let xpFloats         = [];    // floating "+N XP" text particles
    let xpBarGlow        = 0;     // bright flash when XP arrives
    let matchRallyHits   = 0;     // hits this match for XP tracking
    let matchMaxDeficit  = 0;     // biggest lead the opponent had this match (for comeback achievements)
    let matchHitCritical = false; // a rally reached Critical Heat this match (for the CRITICAL app icon)
    let matchBossHit     = false; // did boss hit a player this match?
    let matchStartScore  = {left:0, right:0};
    let matchStartLevel  = 1;     // level snapshot at match start for summary delta
    let matchWinner      = null;  // 'left' | 'right' | null

    // Perk hotkey labels
    const PERK_KEYS = ["[1]", "[2]", "[3]"];

    // Records newly earned cosmetics in the save and returns them for the
    // match summary.
    function syncCosmeticUnlocks() {
      if (typeof GlitchCosmetics === "undefined") return [];
      GlitchCosmetics.refreshContext();   // counters and the daily streak may have moved a moment ago
      const fresh = GlitchCosmetics.syncUnlocks(GlitchProgression.data);
      if (fresh.length) GlitchProgression.save();
      return fresh;
    }
    // Backfill silently on load so only items earned in a match get announced.
    syncCosmeticUnlocks();

    // ─── XP Award Helper ────────────────────────────────────────────────────
    function awardXP(amount, reason, x, y) {
      // AI vs AI is a spectator simulation, never a source of player progress.
      if (aiVsAiMode || customMatch) return 0;
      const earned = GlitchProgression.addXP(amount, reason);
      if (earned && x !== undefined && y !== undefined) {
        xpFloats.push({ x, y: y - 10, text: `+${earned} XP`, life: 80, maxLife: 80, vy: -0.7 });
      }
      xpBarGlow = Math.min(1, xpBarGlow + 0.6);
    }

    // ─── Process Queued Level-Ups ───────────────────────────────────────────
    function processPendingLevelUps() {
      if (progScreen) return; // already showing something
      const levels = GlitchProgression.drainLevelUps();
      const perks   = GlitchProgression.drainPerkChoices();
      if (levels.length === 0) return;
      const newLvl = levels[levels.length - 1];
      if (perks.length > 0) {
        progScreen      = "perkSelect";
        progPerkOptions = GlitchProgression.getRandomPerks(3);
        progSelectedPerk = 0;
        progScreenTimer = 0;
        progLevelData = { level: newLvl, title: GlitchProgression.getTitle(newLvl) };
      } else {
        progScreen    = "levelUp";
        progLevelData = { level: newLvl, title: GlitchProgression.getTitle(newLvl) };
        progScreenTimer = 180; // auto-dismiss after 3 s
      }
    }

    // Start match tracking
    GlitchProgression.beginMatch();
    matchStartScore = { left: leftScore, right: rightScore };


    let menuDemoResetCooldown = 0;
    // The computer players (glitchpong-ai.js): one mind for each paddle.
    const AiPlayer = window.GlitchAI || null;
    const aiMinds = { left: AiPlayer ? AiPlayer.createMind() : null, right: AiPlayer ? AiPlayer.createMind() : null };

    // Final-score cinematic: freeze-frame + effects only after the winning point is confirmed.
    let finalPointSlowMo = false;
    let finalPointSlowMoMix = 0;
    let finalScoreCinematic = false;
    let finalScoreCinematicTimer = 0;
    let finalScoreSide = null;
    let finalScoreTrailSnapshot = [];
    let finalScoreBallSnapshot = null;

    // Corruption boss fight state. This hijacks the rally at max heat without replacing the normal Pong systems.
    const BOSS_PHASES = {
      ALARM: "alarm",
      CENTER_GLITCH: "center_glitch",
      MATERIALIZE: "materialize",
      AIM: "aim",
      THROW: "throw",
      RESOLVE: "resolve",
      OUTRO: "outro"
    };
    let bossModeActive = false;
    let bossTriggeredThisRally = false;
    let bossEncounteredThisMatch = false;
    let bossPhase = BOSS_PHASES.ALARM;
    let bossPhaseTimer = 0;
    let bossOutcome = null;
    let bossData = null;
    // How he looks this frame (glitchpong-eye.js). Worked out from the fight
    // once a frame by updateEyeLook, and never read by the fight.
    let eyeLook = null;
    let eyeLookFor = null;       // the fight that look belongs to
    const eyeArt = { lids: null, shut: null, tried: false };
    // How he sounds this frame, and what he says (glitchpong-eye-sound.js).
    // Worked out from the fight once a frame by updateEyeSound, and never read by it.
    let eyeVoice = null;
    let eyeVoiceFor = null;      // the fight that sound belongs to
    let eyeLostRun = 0;          // fights in a row that ended with a shot getting through
    const eyeSaid = { text: "", frames: -1 };   // his words on the court; they outlast the fight by a moment

    // ── Pre-Boss Cinematic ──────────────────────────────────────────────────
    let preBossActive  = false;
    let preBossTimer   = 0;
    let preBossSnapX   = 0;   // where ball was when heat maxed
    let preBossSnapY   = 0;
    const PB_SPEECH    = 80;  // frames: ball frozen, speech bubble visible
    const PB_GLITCH    = 120; // frames: ball glitches to center
    const PB_MORPH     = 195; // frames: ball morphs into eye

    // ── Admin cheat hooks ───────────────────────────────────────────────────
    // glitchpong-admin.js drives these from its cheat menu and lets nobody else
    // near them. They act on a local match only: online and peer-to-peer
    // matches are never touched, and with admin mode off none of this runs.
    const adminCheats = () => !!(window.GlitchAdmin && window.GlitchAdmin.cheatsAllowed());
    const adminGod = () => !!(window.GlitchAdmin && window.GlitchAdmin.godActive());
    const adminFrozen = () => !!(window.GlitchAdmin && window.GlitchAdmin.menuOpen);
    const adminHooks = {
      online: () => onlineState.active,
      inMatch: () => currentScreen === "game" && modeSelected && !gameOver && !finalScoreCinematic && !onlineState.active,
      snapshot: () => ({ left: leftScore, right: rightScore, win: WIN_SCORE }),
      maxHeat() {
        if (!adminHooks.inMatch()) return { ok: false, msg: "NO MATCH IN PLAY" };
        heat = HEAT_MAX;
        return { ok: true, msg: "HEAT MAXED" };
      },
      // Unlike the Eye's normal once-a-match trigger, the admin can call it again.
      spawnEye() {
        if (!adminHooks.inMatch()) return { ok: false, msg: "NO MATCH IN PLAY" };
        if (!rules.boss) return { ok: false, msg: "THE EYE IS OFF IN THESE CUSTOM RULES" };
        if (bossModeActive || preBossActive) return { ok: false, msg: "THE EYE IS ALREADY HERE" };
        // Between points the 3-2-1 countdown relaunches the ball and would undo the Eye's cinematic.
        if (isPaused || roundFrozen || countdownActive) return { ok: false, msg: "WAIT FOR THE BALL TO BE IN PLAY" };
        heat = HEAT_MAX;
        bossEncounteredThisMatch = false;
        bossTriggeredThisRally = false;
        triggerPreBoss();
        return preBossActive ? { ok: true, msg: "THE EYE IS WAKING" } : { ok: false, msg: "THE EYE WOULDN'T COME" };
      },
      setScore(side, value) {
        if (!adminHooks.inMatch()) return { ok: false, msg: "NO MATCH IN PLAY" };
        const v = Math.max(0, Math.min(WIN_SCORE, Math.floor(Number(value) || 0)));
        if (v >= WIN_SCORE && (bossModeActive || preBossActive)) return { ok: false, msg: "FINISH THE EYE FIRST" };
        if (side === "left") leftScore = v; else rightScore = v;
        spiteBias = Math.sign(rightScore - leftScore) * Math.min(1, Math.abs(rightScore - leftScore) * 0.4);
        if (v >= WIN_SCORE) startFinalScoreCinematic(side === "left" ? "LEFT" : "RIGHT");
        return { ok: true, msg: `SCORE ${leftScore}–${rightScore}` };
      },
      winMatch() { return adminHooks.setScore("left", WIN_SCORE); },
      loseMatch() { return adminHooks.setScore("right", WIN_SCORE); },
      // Ends the rally as if the ball had got past the right paddle: left scores.
      skipRound() {
        if (!adminHooks.inMatch() || isPaused || roundFrozen || countdownActive || bossModeActive || preBossActive) {
          return { ok: false, msg: "WAIT FOR THE BALL TO BE IN PLAY" };
        }
        leftScore += 1;
        spiteBias = Math.sign(rightScore - leftScore) * Math.min(1, Math.abs(rightScore - leftScore) * 0.4);
        matchRallyHits = 0; exhaustionPhase = 0; exhaustionAmp = 0; lastWallBounceTime = 0; drowsyZs = []; drowsyZSpawnTimer = 0; drowsyWarningShown = false;
        colorCharge = 1; lastHitSide = null; clearGlitchWalls();
        if (leftScore >= WIN_SCORE) { leftScore = WIN_SCORE; startFinalScoreCinematic("LEFT"); }
        else triggerScoreShake(-1);
        return { ok: true, msg: `ROUND SKIPPED. SCORE ${leftScore}–${rightScore}` };
      }
    };
    if (window.GlitchAdmin) {
      window.GlitchAdmin.attachGame(adminHooks);
      state.listeners.push(() => window.GlitchAdmin.detachGame(adminHooks));
    }

    const pongAudio = (() => {
      // The menu theme is mastered about 3 dB quieter than the track it replaced and the
      // in-game music, so it plays a little higher to sit at the same loudness.
      const MENU_MUSIC_VOLUME = 0.32;
      const SOUND_FILES = {
        gameTracks: [
          "sounds/music/in_game_music1.mp3",
          "sounds/music/in_game_music2.mp3",
          "sounds/music/in_game_music3.mp3",
          "sounds/music/in_game_music4.mp3"
        ],
        // Matrix Mainframe arena tracks — drop your files into sounds/music/
        // named matrix_music1.mp3 … matrix_music6.mp3 and they auto-cycle.
        matrixTracks: [
          "sounds/music/matrix_music1.mp3",
          "sounds/music/matrix_music2.mp3",
          "sounds/music/matrix_music3.mp3",
          "sounds/music/matrix_music4.mp3",
          "sounds/music/matrix_music5.mp3",
          "sounds/music/matrix_music6.mp3"
        ],
        // The Construct has its own six-track playlist, selected once per match
        // and cycled with the same no-immediate-repeat rules as every arena.
        constructTracks: [
          "sounds/music/construct_music1.mp3",
          "sounds/music/construct_music2.mp3",
          "sounds/music/construct_music3.mp3",
          "sounds/music/construct_music4.mp3",
          "sounds/music/construct_music5.mp3",
          "sounds/music/construct_music6.mp3"
        ],
        // Black-Hole Nexus has a dedicated five-track dark-nebula playlist.
        blackholeTracks: [
          "sounds/music/blackhole_nebula1.mp3",
          "sounds/music/blackhole_nebula2.mp3",
          "sounds/music/blackhole_nebula3.mp3",
          "sounds/music/blackhole_nebula4.mp3",
          "sounds/music/blackhole_nebula5.mp3"
        ],
        // Every other arena can have its own playlist: list its files here under
        // the arena's id (see ARENA_REGISTRY) and it plays them, picking a track
        // per match. An arena with nothing listed plays the game tracks above.
        // tests/arenas.test.mjs checks that every file named here exists.
        arenaTracks: {
          penalty: ["sounds/music/penalty_music1.mp3"],
          leak: ["sounds/music/leak_music1.mp3"],
          freefall: ["sounds/music/freefall_music1.mp3"],
          coolant: ["sounds/music/coolant_music1.mp3"],
          rooftop: ["sounds/music/rooftop_music1.mp3"],
          bricks: ["sounds/music/bricks_music1.mp3"],
          train: ["sounds/music/train_music1.mp3"],
          echo: ["sounds/music/echo_music1.mp3"],
          panic: ["sounds/music/panic_music1.mp3"],
          archive: ["sounds/music/archive_music1.mp3"],
          lair: ["sounds/music/lair_music1.mp3"]
          // Not yet: overflow, defrag, tilt, portal (their tracks are made but not
          // downloaded) and beat, which plays its own synthesised music.
        },
        menuMusic: "sounds/music/menu_theme.mp3",
        paddleHit: "sounds/sfx/Paddle Hit Sound.mp3",
        wallBounce: "sounds/sfx/Wall Bounce Sound.mp3",
        score: "sounds/sfx/Score Sound.mp3",
        gameStart: "sounds/sfx/Game Start.mp3",
        glitchPulse: "sounds/sfx/Glitch Pulse.mp3",
        dashActivation: "sounds/sfx/Dash Activation.mp3",
        dashReady: "sounds/sfx/Dash Cooldown Ready.mp3",
        teleport: "sounds/sfx/Teleport Sound.mp3",
        juke: "sounds/sfx/Juke Sound.mp3",
        critical: "sounds/sfx/Critical Moment (high heat + long rally).mp3",
        buttonHover: "sounds/sfx/Button Hover.mp3",
        countdown3: "sounds/sfx/3.mp3",
        countdown2: "sounds/sfx/2.mp3",
        countdown1: "sounds/sfx/1.mp3",
        countdownGo: "sounds/sfx/GO.mp3",
        countdown: "sounds/sfx/Countdown.mp3",
        introVoice: "sounds/sfx/GLITCH PONG.mp3"
      };

      const oneShots = new Map();
      const transientAudios = new Set();
      let primed = false;
      let duckAmount = 0;
      let duckUntil = 0;
      let menuActive = false;
      let musicEnabled = true;
      let sfxEnabled = true;
      let introVoicePlayedForCurrentMenu = false;
      let introVoicePlayedOnceEver = false;
      let introVoiceTimerId = null;
      let menuSequenceToken = 0;
      let menuSequencePending = false;
      let currentMusic = null;
      let currentMusicKey = null;
      let currentMusicFile = null;      // which of SOUND_FILES is playing, for musicClock()
      let currentMatchTrackIndex = -1;
      let lastMatchTrackIndex = -1;
      let currentMatchPlaylistKey = null;
      let activeGameTracks = SOUND_FILES.gameTracks;  // set per-match based on arena
      const prewarmedFiles = new Set();
      let nexusHum = null;
      let visibilitySuspended = false;
      let musicInterrupted = false;     // the music was playing when the app went to the background
      let musicResumePending = false;   // ...and could not be restarted without a tap
      let sfxContext = null;
      const sfxBuffers = new Map();
      const sfxBufferPromises = new Map();
      const activeSfxSources = new Set();

      function soundUrl(file) {
        try {
          return resolveAssetPath(file);
        } catch (error) {
          console.warn("Glitchcade Pong sound URL fallback:", error);
          return file;
        }
      }

      function createAudio(file, { loop = false, volume = 0.45 } = {}) {
        const audio = new Audio(soundUrl(file));
        audio.loop = loop;
        audio.preload = "auto";
        audio.volume = volume;
        audio.playsInline = true;
        return audio;
      }

      function ensureSfxContext() {
        if (!isMobileDevice) return null;
        if (sfxContext && sfxContext.state !== "closed") return sfxContext;
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          const shared = window.__glitchPongAudioContext;
          sfxContext = shared && shared.state !== "closed" ? shared : new AudioCtx();
          window.__glitchPongAudioContext = sfxContext;
          return sfxContext;
        } catch (error) {
          sfxContext = null;
          return null;
        }
      }

      // iOS parks a context as "interrupted" (a call, Siri, the app switcher),
      // not "suspended", so anything that is neither running nor closed needs waking.
      function contextNeedsResume(ctx) {
        return !!ctx && ctx.state !== "running" && ctx.state !== "closed";
      }

      function unlockSfxFromGesture() {
        const ctx = ensureSfxContext();
        if (!ctx) return;
        if (contextNeedsResume(ctx)) ctx.resume().catch(() => {});
        try {
          const source = ctx.createBufferSource();
          source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
          source.connect(ctx.destination);
          source.start(0);
        } catch (error) {}
      }

      function loadSfxBuffer(key) {
        if (sfxBuffers.has(key)) return Promise.resolve(sfxBuffers.get(key));
        if (sfxBufferPromises.has(key)) return sfxBufferPromises.get(key);
        const ctx = ensureSfxContext();
        const file = SOUND_FILES[key];
        if (!ctx || !file) return Promise.reject(new Error("SFX context unavailable"));
        const pending = fetch(soundUrl(file))
          .then((response) => {
            if (!response.ok) throw new Error(`Unable to load ${file}`);
            return response.arrayBuffer();
          })
          .then((bytes) => ctx.decodeAudioData(bytes.slice(0)))
          .then((buffer) => {
            sfxBuffers.set(key, buffer);
            sfxBufferPromises.delete(key);
            return buffer;
          })
          .catch((error) => {
            sfxBufferPromises.delete(key);
            throw error;
          });
        sfxBufferPromises.set(key, pending);
        return pending;
      }

      function playMobileSfx(key, { volume = 0.45, playbackRate = 1 } = {}) {
        const ctx = ensureSfxContext();
        if (!ctx) return false;
        if (contextNeedsResume(ctx)) ctx.resume().catch(() => {});
        const launch = (buffer) => {
          if (!buffer || !sfxEnabled || ctx.state !== "running") return;
          try {
            const source = ctx.createBufferSource();
            const gain = ctx.createGain();
            source.buffer = buffer;
            source.playbackRate.value = playbackRate;
            gain.gain.value = Math.max(0, Math.min(1, volume));
            source.connect(gain);
            gain.connect(ctx.destination);
            activeSfxSources.add(source);
            source.addEventListener("ended", () => activeSfxSources.delete(source), { once: true });
            source.start(0);
          } catch (error) {}
        };
        const ready = sfxBuffers.get(key);
        if (ready) launch(ready);
        else loadSfxBuffer(key).then(launch).catch(() => {});
        return true;
      }

      function prewarmFile(file) {
        if (!file || prewarmedFiles.has(file)) return;
        prewarmedFiles.add(file);
        const audio = createAudio(file, { loop: false, volume: 0 });
        audio.muted = true;
        // Never call play() to prewarm. Some mobile browsers resolve muted
        // media promises out of order after rotation, making orphaned tracks
        // audible together. load() warms the cache without starting playback.
        try { audio.load(); } catch (error) {}
      }

      function getOneShot(key, volume = 0.45) {
        if (oneShots.has(key)) return oneShots.get(key);
        const audio = createAudio(SOUND_FILES[key], { loop: false, volume });
        oneShots.set(key, audio);
        return audio;
      }

      function duckMusic(amount = 0.45, duration = 420) {
        duckAmount = Math.max(duckAmount, Math.max(0, Math.min(0.9, amount)));
        duckUntil = Math.max(duckUntil, performance.now() + duration);
      }

      function stopCurrentMusic(resetTime = true) {
        musicInterrupted = false;
        musicResumePending = false;
        if (!currentMusic) return;
        currentMusic.pause();
        if (resetTime) {
          try { currentMusic.currentTime = 0; } catch (error) {}
        }
      }

      function stopNexusHum() {
        if (!nexusHum) return;
        try { nexusHum.osc.stop(); } catch (error) {}
        try { nexusHum.ctx.close(); } catch (error) {}
        nexusHum = null;
      }

      function ensureNexusHum() {
        if (nexusHum || !musicEnabled) return nexusHum;
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          const audioCtx = new AudioCtx();
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          const filter = audioCtx.createBiquadFilter();
          osc.type = "sawtooth";
          osc.frequency.value = 38;
          filter.type = "lowpass";
          filter.frequency.value = 115;
          filter.Q.value = 6;
          gain.gain.value = 0;
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start();
          nexusHum = { ctx: audioCtx, osc, gain, filter };
        } catch (error) {
          nexusHum = null;
        }
        return nexusHum;
      }

      function updateNexusHum(heatRatio) {
        const active = currentArenaId === "blackhole" && !menuActive && modeSelected && !gameOver && musicEnabled && !savingPower();
        if (!active) {
          stopNexusHum();
          return;
        }
        const hum = ensureNexusHum();
        if (!hum) return;
        if (contextNeedsResume(hum.ctx)) hum.ctx.resume().catch(() => {});
        const now = hum.ctx.currentTime || 0;
        const roar = Math.max(0, (heatRatio - 0.72) / 0.28);
        const pulse = 0.5 + Math.sin(performance.now() * (0.0025 + heatRatio * 0.004)) * 0.5;
        const targetGain = (0.012 + heatRatio * 0.042 + roar * 0.035) * (0.78 + pulse * heatRatio * 0.34);
        const targetFreq = 34 + heatRatio * 26 + roar * 34 + Math.sin(performance.now() * 0.003) * (1.5 + heatRatio * 4);
        try {
          hum.gain.gain.setTargetAtTime(targetGain, now, 0.12);
          hum.osc.frequency.setTargetAtTime(targetFreq, now, 0.18);
          hum.filter.frequency.setTargetAtTime(90 + heatRatio * 160 + roar * 220, now, 0.2);
        } catch (error) {}
      }

      function playMusicSource(file, key, volume = 0.22, { restart = false } = {}) {
        if (!musicEnabled || !file) return;
        visibilitySuspended = false;
        musicInterrupted = false;
        musicResumePending = false;
        if (currentMusic && currentMusicKey === key) {
          currentMusic.loop = true;
          currentMusic.volume = volume;
          if (restart) {
            try { currentMusic.currentTime = 0; } catch (error) {}
          }
          if (currentMusic.paused) currentMusic.play().catch(() => {});
          return;
        }

        stopCurrentMusic(true);
        currentMusic = createAudio(file, { loop: true, volume });
        currentMusicKey = key;
        currentMusicFile = file;
        currentMusic.play().catch(() => {});
      }

      function chooseNextMatchTrackIndex() {
        const tracks = activeGameTracks;
        if (!tracks || !tracks.length) return -1;
        if (tracks.length === 1) return 0;
        let index = Math.floor(Math.random() * tracks.length);
        if (index === lastMatchTrackIndex) {
          index = (index + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length;
        }
        return index;
      }

      function primeFromGesture() {
        if (isMobileDevice) unlockSfxFromGesture();
        if (musicResumePending && !visibilitySuspended) resumeInterruptedMusic();
        if (primed) return;
        primed = true;

        const mobileAudio = isMobileDevice;
        prewarmFile(SOUND_FILES.menuMusic);
        prewarmFile(SOUND_FILES.introVoice);
        prewarmFile(SOUND_FILES.buttonHover);
        prewarmFile(SOUND_FILES.gameStart);

        // Avoid launching dozens of simultaneous MP3 downloads on a phone.
        // Arena tracks and gameplay SFX load on demand there.
        if (mobileAudio) {
          [
            "buttonHover", "gameStart", "paddleHit", "wallBounce", "score",
            "countdown3", "countdown2", "countdown1", "countdownGo"
          ].forEach((key) => loadSfxBuffer(key).catch(() => {}));
          return;
        }

        for (const track of SOUND_FILES.gameTracks) prewarmFile(track);
        for (const track of SOUND_FILES.matrixTracks) prewarmFile(track);
        for (const track of SOUND_FILES.constructTracks) prewarmFile(track);
        for (const track of SOUND_FILES.blackholeTracks) prewarmFile(track);
        [
          SOUND_FILES.paddleHit,
          SOUND_FILES.wallBounce,
          SOUND_FILES.score,
          SOUND_FILES.glitchPulse,
          SOUND_FILES.dashActivation,
          SOUND_FILES.dashReady,
          SOUND_FILES.teleport,
          SOUND_FILES.juke,
          SOUND_FILES.critical,
          SOUND_FILES.countdown3,
          SOUND_FILES.countdown2,
          SOUND_FILES.countdown1,
          SOUND_FILES.countdownGo
        ].forEach(prewarmFile);
      }

      // Sound packs (glitchpong-cosmetics.js) are synthesised, so they need an
      // AudioContext on every device, not only the phones that already use one.
      let synthContext = null;
      let packHitCount = 0;
      const packHitAt = { blue: -1e9, red: -1e9 };
      function getSynthContext() {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          const shared = window.__glitchPongAudioContext;
          if (shared && shared.state !== "closed") synthContext = shared;
          else if (!synthContext || synthContext.state === "closed") {
            synthContext = new AudioCtx();
            window.__glitchPongAudioContext = synthContext;
          }
          if (contextNeedsResume(synthContext)) synthContext.resume().catch(() => {});
          return synthContext;
        } catch (error) {
          return null;
        }
      }

      // ── Synthesised sound for the ball maps ───────────────────────────────
      // BEAT DROP's music is made a step at a time, because its tempo follows
      // Heat and a recording can't. ROOFTOP's thunder is made here too.
      let synthNoise = null;   // { ac, buffer }: half a second of white noise
      let beatBus = null;      // { ac, gain }: everything BEAT DROP plays goes through this
      function noiseBuffer(ac) {
        if (!synthNoise || synthNoise.ac !== ac) {
          const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
          synthNoise = { ac, buffer };
        }
        return synthNoise.buffer;
      }
      function beatOut(ac) {
        if (!beatBus || beatBus.ac !== ac) {
          const gain = ac.createGain();
          gain.gain.value = 0.3;      // sits about where a recorded match track does
          gain.connect(ac.destination);
          beatBus = { ac, gain };
        }
        return beatBus.gain;
      }
      // One enveloped note. `to` slides the pitch; `lowpass` dulls it.
      function synthTone(ac, out, { type = "sine", from, to = from, at, length, level, lowpass = 0 }) {
        const osc = ac.createOscillator(), gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(from, at);
        if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(level, at + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        if (lowpass) {
          const filter = ac.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = lowpass;
          osc.connect(filter); filter.connect(gain);
        } else osc.connect(gain);
        gain.connect(out);
        osc.start(at);
        osc.stop(at + length + 0.03);
      }
      // One enveloped burst of filtered noise.
      function synthNoiseHit(ac, out, { at, length, level, filter = "highpass", freq = 6000, q = 0.7 }) {
        const src = ac.createBufferSource(), band = ac.createBiquadFilter(), gain = ac.createGain();
        src.buffer = noiseBuffer(ac);
        src.loop = true;
        band.type = filter;
        band.frequency.value = freq;
        band.Q.value = q;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(level, at + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        src.connect(band); band.connect(gain); gain.connect(out);
        src.start(at);
        src.stop(at + length + 0.03);
      }
      // Two bars of eighth notes in A minor. 0 is a rest.
      const BEAT_BASS = [55, 0, 55, 55, 0, 65.41, 0, 55, 43.65, 0, 43.65, 43.65, 0, 49, 0, 49];
      const BEAT_LEAD = [440, 523.25, 659.25, 523.25, 783.99, 659.25, 523.25, 659.25];
      function beatStep(step, heatRatio) {
        if (!musicEnabled || visibilitySuspended) return;
        const ac = getSynthContext();
        if (!ac || ac.state !== "running") return;
        const out = beatOut(ac), at = ac.currentTime + 0.012, n = ((step % 16) + 16) % 16;
        if (n % 2 === 0) synthTone(ac, out, { from: 150, to: 46, at, length: 0.22, level: 0.9 });                          // kick on every beat
        if (n % 4 === 2) synthNoiseHit(ac, out, { at, length: 0.13, level: 0.34, filter: "bandpass", freq: 1800, q: 0.8 }); // clap on 2 and 4
        synthNoiseHit(ac, out, { at, length: 0.035, level: n % 2 ? 0.16 : 0.07, freq: 7000 });                              // hat, louder off the beat
        if (BEAT_BASS[n]) synthTone(ac, out, { type: "sawtooth", from: BEAT_BASS[n], at, length: 0.17, level: 0.34, lowpass: 380 });
        // From half Heat a lead joins in; at Critical Heat it jumps an octave.
        if (heatRatio >= 0.5 && !savingPower()) {
          synthTone(ac, out, { type: "square", from: BEAT_LEAD[n % 8] * (heatRatio >= 0.8 ? 2 : 1), at, length: 0.09, level: 0.05, lowpass: 3200 });
        }
      }
      function beatHit() {
        if (!sfxEnabled || visibilitySuspended) return;
        const ac = getSynthContext();
        if (!ac || ac.state !== "running") return;
        const at = ac.currentTime + 0.005;
        synthNoiseHit(ac, ac.destination, { at, length: 0.2, level: 0.1, freq: 5200 });
        synthTone(ac, ac.destination, { type: "triangle", from: 880, to: 1320, at, length: 0.12, level: 0.07 });
      }
      function thunder() {
        if (!sfxEnabled || visibilitySuspended) return;
        const ac = getSynthContext();
        if (!ac || ac.state !== "running") return;
        const at = ac.currentTime + 0.01;
        synthNoiseHit(ac, ac.destination, { at, length: 0.09, level: 0.16, freq: 2200 });                                    // the crack
        synthNoiseHit(ac, ac.destination, { at: at + 0.04, length: 1.7, level: 0.3, filter: "lowpass", freq: 170, q: 0.4 }); // the roll
        duckMusic(0.35, 900);
      }

      // Short effects for the object maps: a brick breaking, a bumper, a portal,
      // the train and its crossing bell.
      function mapSfx(kind) {
        if (!sfxEnabled || visibilitySuspended) return;
        const ac = getSynthContext();
        if (!ac || ac.state !== "running") return;
        const out = ac.destination, at = ac.currentTime + 0.005;
        if (kind === "brick") {
          synthTone(ac, out, { type: "square", from: 620, to: 310, at, length: 0.07, level: 0.08 });
          synthNoiseHit(ac, out, { at, length: 0.05, level: 0.05, freq: 3000 });
        } else if (kind === "bumper") {
          synthTone(ac, out, { type: "triangle", from: 180, to: 540, at, length: 0.1, level: 0.15 });
          synthTone(ac, out, { type: "square", from: 1040, at, length: 0.03, level: 0.035 });
        } else if (kind === "portal") {
          synthTone(ac, out, { from: 260, to: 1040, at, length: 0.18, level: 0.08 });
        } else if (kind === "train") {
          synthTone(ac, out, { from: 95, to: 50, at, length: 0.16, level: 0.22 });
          synthNoiseHit(ac, out, { at, length: 0.18, level: 0.2, filter: "lowpass", freq: 320, q: 0.5 });
        } else if (kind === "bellHigh" || kind === "bellLow") {
          synthTone(ac, out, { type: "triangle", from: kind === "bellHigh" ? 1568 : 1245, at, length: 0.22, level: 0.06 });
        } else if (kind === "trainPass") {
          synthNoiseHit(ac, out, { at, length: 2.6, level: 0.14, filter: "lowpass", freq: 220, q: 0.4 });
        } else if (kind === "express") {
          synthNoiseHit(ac, out, { at, length: 1.3, level: 0.18, filter: "lowpass", freq: 320, q: 0.4 });
          synthTone(ac, out, { type: "sawtooth", from: 311, at, length: 0.5, level: 0.045, lowpass: 1200 });
          synthTone(ac, out, { type: "sawtooth", from: 370, at, length: 0.5, level: 0.045, lowpass: 1200 });
        }
      }

      // ── The Eye's own sound ────────────────────────────────────────────────
      // glitchpong-eye-sound.js says what to play and makes it; this decides
      // whether it may be heard. His effects and his voice follow the SFX
      // switch, the Lair's music under him follows the music switch, and on a
      // low battery he keeps his voice and his effects but not the drone.
      let eyeRig = null;
      const eyeFiles = new Map();   // file -> the decoded recording, or the promise of it
      function eyeLoad(ac, file) {
        if (eyeFiles.has(file)) return Promise.resolve(eyeFiles.get(file));
        const pending = fetch(soundUrl(file))
          .then((response) => {
            if (!response.ok) throw new Error(`Unable to load ${file}`);
            return response.arrayBuffer();
          })
          .then((bytes) => ac.decodeAudioData(bytes.slice(0)))
          .then((buffer) => { eyeFiles.set(file, buffer); return buffer; })
          .catch((error) => { eyeFiles.delete(file); throw error; });
        eyeFiles.set(file, pending);
        return pending;
      }
      // `hush` also cuts a line he is in the middle of.
      function eyeClose(fade, hush) {
        if (!eyeRig) return;
        EyeSound.close(eyeRig, fade, hush);
        eyeRig = null;
      }
      // `cues` are what began this frame; `state` is how present and how angry he is.
      function eyeSound(cues, state) {
        if (!EyeSound) return;
        if (!sfxEnabled || visibilitySuspended) { eyeClose(0.1, true); return; }
        const ac = getSynthContext();
        if (!ac || ac.state !== "running") return;
        if (eyeRig && eyeRig.ac !== ac) eyeClose(0, true);
        if (!eyeRig) eyeRig = EyeSound.open(ac);
        const rig = eyeRig, lean = savingPower();
        const lair = musicEnabled && !lean && currentArenaId !== "lair" && arenaRules.id !== "beat";
        for (const cue of cues) {
          if (cue.cue === "ready") {
            for (const file of cue.files) eyeLoad(ac, file).catch(() => {});
            if (lair) eyeLoad(ac, EyeSound.BLEED).catch(() => {});
          } else if (cue.cue === "say") {
            const asked = ac.currentTime;
            eyeLoad(ac, cue.line.file).then((buffer) => {
              const late = ac.currentTime - asked;
              // A line that took too long to fetch is not worth saying late; its words are on the court.
              if (eyeRig === rig && sfxEnabled && late < 0.6) EyeSound.speak(rig, buffer, ac.currentTime + Math.max(0.012, cue.after - late));
            }).catch(() => {});
            duckMusic(0.6, 1500);
          } else EyeSound.play(rig, cue);
        }
        // The Lair's music comes in once his lids are open. Asked for here and
        // not on the cue, so it comes back after a hidden tab or a switch flipped.
        if (!lair) EyeSound.unbleed(rig);
        else if (state.here && !rig.lair) {
          rig.lair = true;
          eyeLoad(ac, EyeSound.BLEED).then((buffer) => { if (eyeRig === rig && rig.lair) EyeSound.bleed(rig, buffer); }).catch(() => {});
        }
        EyeSound.hold(rig, lean ? 0 : state.level, state.rage);
        if (state.level > 0.3) duckMusic(EyeSound.TUNING.duck, 300);
      }

      // Plays `owner`'s equipped sound pack in place of a recording. Returns
      // true when it did, so the caller can skip the recording.
      function playPackSound(owner, kind, options) {
        if ((owner !== "blue" && owner !== "red") || typeof GlitchCosmetics === "undefined") return false;
        const pack = GlitchCosmetics.getEquipped(owner, "sound", GlitchProgression.data);
        if (pack === "default") return false;
        if (!sfxEnabled || visibilitySuspended) return true;       // muted: the recording stays quiet too
        const ac = getSynthContext();
        if (!ac || ac.state !== "running") return false;
        if (kind === "hit") {
          // One return can ask for its hit sound twice in the same frame.
          const now = performance.now();
          if (now - packHitAt[owner] < 40) return true;
          packHitAt[owner] = now;
        }
        const played = GlitchCosmetics.playSound(ac, pack, kind, Object.assign({ n: packHitCount++ }, options));
        if (played) duckMusic(kind === "score" ? 0.55 : 0.12, kind === "score" ? 800 : 120);
        return played;
      }

      function playOneShot(key, { volume = 0.45, playbackRate = 1, duck = 0, duckDuration = 0 } = {}) {
        const file = SOUND_FILES[key];
        if (!file || !sfxEnabled) return;
        if (duck > 0 && duckDuration > 0) duckMusic(duck, duckDuration);
        if (isMobileDevice && playMobileSfx(key, { volume, playbackRate })) return;
        const audio = createAudio(file, { loop: false, volume });
        audio.playbackRate = playbackRate;
        transientAudios.add(audio);
        const release = () => transientAudios.delete(audio);
        audio.addEventListener("ended", release, { once: true });
        audio.addEventListener("error", release, { once: true });
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => release());
        }
      }

      function startMusic() {
        menuActive = false;
        menuSequencePending = false;
        introVoicePlayedForCurrentMenu = false;
        if (introVoiceTimerId) {
          clearTimeout(introVoiceTimerId);
          introVoiceTimerId = null;
        }
        const introVoice = getOneShot("introVoice", 0.88);
        introVoice.pause();
        try { introVoice.currentTime = 0; } catch (error) {}
        // BEAT DROP makes its own music (beatStep), in time with its beat. Online
        // it is only a backdrop, so the usual playlist plays there.
        if (arenaRules.id === "beat") { stopGameMusic(); return; }
        // Select an arena-specific playlist when one is available.
        const matrixTks = SOUND_FILES.matrixTracks.filter(Boolean);
        const constructTks = SOUND_FILES.constructTracks.filter(Boolean);
        const blackholeTks = SOUND_FILES.blackholeTracks.filter(Boolean);
        const ownTks = (SOUND_FILES.arenaTracks[currentArenaId] || []).filter(Boolean);
        const nextPlaylistKey = currentArenaId === "matrix" && matrixTks.length > 0
          ? "matrix"
          : currentArenaId === "construct" && constructTks.length > 0
            ? "construct"
            : currentArenaId === "blackhole" && blackholeTks.length > 0
              ? "blackhole"
              : ownTks.length > 0
                ? currentArenaId
                : "default";
        activeGameTracks = nextPlaylistKey === "matrix"
          ? matrixTks
          : nextPlaylistKey === "construct"
            ? constructTks
            : nextPlaylistKey === "blackhole"
              ? blackholeTks
              : nextPlaylistKey === "default"
                ? SOUND_FILES.gameTracks
                : ownTks;

        // A track is selected once per match. launchBallToPlayer() calls this
        // again after every countdown, so restarting here made short mobile
        // rallies repeatedly replay the opening of a song.
        if (currentMusic && currentMusicKey && String(currentMusicKey).startsWith("match-") &&
            currentMatchPlaylistKey === nextPlaylistKey && currentMatchTrackIndex >= 0 &&
            activeGameTracks[currentMatchTrackIndex]) {
          playMusicSource(
            activeGameTracks[currentMatchTrackIndex],
            `match-${currentMatchPlaylistKey}-${currentMatchTrackIndex}`,
            0.22,
            { restart: false }
          );
          return;
        }

        currentMatchTrackIndex = chooseNextMatchTrackIndex();
        if (currentMatchTrackIndex < 0) return;
        lastMatchTrackIndex = currentMatchTrackIndex;
        currentMatchPlaylistKey = nextPlaylistKey;
        playMusicSource(activeGameTracks[currentMatchTrackIndex], `match-${currentMatchPlaylistKey}-${currentMatchTrackIndex}`, 0.22, { restart: true });
      }

      function stopGameMusic() {
        if (currentMusicKey && String(currentMusicKey).startsWith("match-")) {
          stopCurrentMusic(true);
          currentMusic = null;
          currentMusicKey = null;
          currentMatchTrackIndex = -1;
          currentMatchPlaylistKey = null;
        }
        stopNexusHum();
        eyeClose(0.1, true);
      }

      function stopAll() {
        menuActive = false;
        menuSequencePending = false;
        visibilitySuspended = false;
        stopCurrentMusic(true);
        stopNexusHum();
        eyeClose(0, true);
        currentMusic = null;
        currentMusicKey = null;
        currentMatchTrackIndex = -1;
        currentMatchPlaylistKey = null;
        if (introVoiceTimerId) {
          clearTimeout(introVoiceTimerId);
          introVoiceTimerId = null;
        }
        oneShots.forEach((audio) => {
          audio.pause();
          try { audio.currentTime = 0; } catch (error) {}
          audio.muted = false;
        });
        transientAudios.forEach((audio) => {
          audio.pause();
          try { audio.currentTime = 0; } catch (error) {}
        });
        transientAudios.clear();
        activeSfxSources.forEach((source) => {
          try { source.stop(0); } catch (error) {}
        });
        activeSfxSources.clear();
        introVoicePlayedForCurrentMenu = false;
      }

      function suspendForVisibility() {
        if (!visibilitySuspended) musicInterrupted = !!(currentMusic && !currentMusic.paused);
        visibilitySuspended = true;
        musicResumePending = false;
        if (currentMusic) currentMusic.pause();
        transientAudios.forEach((audio) => {
          audio.pause();
          try { audio.currentTime = 0; } catch (error) {}
        });
        transientAudios.clear();
        eyeClose(0.05, true);
        if (nexusHum && nexusHum.ctx && nexusHum.ctx.state === "running") {
          nexusHum.ctx.suspend().catch(() => {});
        }
        if (sfxContext && sfxContext.state === "running") {
          sfxContext.suspend().catch(() => {});
        }
      }

      // Restart the music the background interrupted. A phone may refuse without
      // a tap; then the next tap (primeFromGesture) tries again.
      function resumeInterruptedMusic() {
        musicResumePending = false;
        if (!musicInterrupted) return;
        musicInterrupted = false;
        const audio = currentMusic;
        if (!audio || !musicEnabled || !audio.paused) return;
        const attempt = audio.play();
        if (attempt && attempt.catch) {
          attempt.catch(() => {
            if (currentMusic === audio && audio.paused && musicEnabled) {
              musicInterrupted = true;
              musicResumePending = true;
            }
          });
        }
      }

      function resumeFromVisibility() {
        if (!visibilitySuspended) return;
        visibilitySuspended = false;
        resumeInterruptedMusic();
        if (nexusHum && contextNeedsResume(nexusHum.ctx)) {
          nexusHum.ctx.resume().catch(() => {});
        }
        if (contextNeedsResume(sfxContext)) {
          sfxContext.resume().catch(() => {});
        }
      }

      function setIntensity(v) {
        const now = performance.now();
        if (duckUntil > now) {
          duckAmount += (Math.max(duckAmount, 0.45) - duckAmount) * 0.18;
        } else {
          duckAmount += (0 - duckAmount) * 0.08;
        }
        const duckScale = 1 - Math.max(0, Math.min(0.85, duckAmount));
        if (currentMusic && musicEnabled) {
          const baseTarget = menuActive ? 0.18 : 0.22;
          currentMusic.volume += ((baseTarget * duckScale) - currentMusic.volume) * 0.08;
        }
        updateNexusHum(Math.max(0, Math.min(1, v || 0)));
      }

      function beginMenuSequence() {
        if (!musicEnabled) return;
        // A mobile tap can surface as touchstart and pointerdown. Do not let
        // those duplicate events restart the intro or menu track.
        if (menuActive && (menuSequencePending ||
            (currentMusicKey === "menu" && currentMusic && !currentMusic.paused))) return;
        const token = ++menuSequenceToken;
        menuActive = true;
        stopGameMusic();
        if (introVoiceTimerId) {
          clearTimeout(introVoiceTimerId);
          introVoiceTimerId = null;
        }

        const shouldPlayIntro = !introVoicePlayedOnceEver;
        if (!shouldPlayIntro) {
          introVoicePlayedForCurrentMenu = false;
          playMusicSource(SOUND_FILES.menuMusic, "menu", MENU_MUSIC_VOLUME, { restart: false });
          return;
        }

        if (currentMusicKey === "menu") {
          stopCurrentMusic(true);
          currentMusic = null;
          currentMusicKey = null;
        }

        const introVoice = getOneShot("introVoice", 0.88);
        introVoice.pause();
        try { introVoice.currentTime = 0; } catch (error) {}
        introVoicePlayedForCurrentMenu = false;
        introVoicePlayedOnceEver = true;
        menuSequencePending = true;

        let menuStartCommitted = false;

        const startMenuAfterIntro = () => {
          if (token !== menuSequenceToken || !menuActive || !musicEnabled) return;
          if (menuStartCommitted) return;
          menuStartCommitted = true;
          menuSequencePending = false;
          playMusicSource(SOUND_FILES.menuMusic, "menu", MENU_MUSIC_VOLUME, { restart: true });
        };

        const introPlay = introVoice.play();
        if (introPlay && typeof introPlay.then === "function") {
          introPlay.then(() => {
            introVoicePlayedForCurrentMenu = true;
            const scheduleMenuStart = () => {
              if (token !== menuSequenceToken || !menuActive || !musicEnabled) return;
              introVoiceTimerId = setTimeout(startMenuAfterIntro, 60);
            };
            if (Number.isFinite(introVoice.duration) && introVoice.duration > 0) {
              const remainingMs = Math.max(0, (introVoice.duration - (introVoice.currentTime || 0)) * 1000);
              introVoiceTimerId = setTimeout(startMenuAfterIntro, remainingMs + 60);
            } else {
              introVoice.addEventListener("ended", scheduleMenuStart, { once: true });
              introVoiceTimerId = setTimeout(startMenuAfterIntro, 1900);
            }
          }).catch(() => {
            introVoicePlayedOnceEver = false;
            menuSequencePending = false;
            playMusicSource(SOUND_FILES.menuMusic, "menu", MENU_MUSIC_VOLUME, { restart: true });
          });
        } else {
          introVoicePlayedOnceEver = false;
          menuSequencePending = false;
          playMusicSource(SOUND_FILES.menuMusic, "menu", MENU_MUSIC_VOLUME, { restart: true });
        }
      }

      return {
        primeFromGesture,
        startMusic,
        stopGameMusic,
        stopAll,
        suspendForVisibility,
        resumeFromVisibility,
        setIntensity,
        startMenuMusic() {
          beginMenuSequence();
        },
        playIntroVoice() {
          beginMenuSequence();
        },
        stopMenuMusic() {
          menuActive = false;
          menuSequencePending = false;
          menuSequenceToken += 1;
          if (introVoiceTimerId) {
            clearTimeout(introVoiceTimerId);
            introVoiceTimerId = null;
          }
          const introVoice = getOneShot("introVoice", 0.88);
          introVoice.pause();
          try { introVoice.currentTime = 0; } catch (error) {}
          introVoicePlayedForCurrentMenu = false;
          if (currentMusicKey === "menu") {
            stopCurrentMusic(true);
            currentMusic = null;
            currentMusicKey = null;
          }
        },
        buttonHover() { playOneShot("buttonHover", { volume: 0.22, playbackRate: 0.98 + Math.random() * 0.04 }); },
        gameStart() { playOneShot("gameStart", { volume: 0.4, duck: 0.45, duckDuration: 900 }); },
        // `owner` ("blue" | "red") is the side whose sound pack should play.
        // Without one, or with the standard pack, the recording plays.
        paddleHit(owner) {
          if (playPackSound(owner, "hit", { charge: 1 })) return;
          playOneShot("paddleHit", { volume: 0.42, playbackRate: 0.96 + Math.random() * 0.1, duck: 0.12, duckDuration: 120 });
        },
        paddleHitCharged(charge, owner) {
          if (playPackSound(owner, "hit", { charge })) return;
          const rate = (0.96 + Math.random() * 0.1) * (1 + (charge - 1) * 0.07);
          const vol  = Math.min(0.75, 0.42 + (charge - 1) * 0.06);
          playOneShot("paddleHit", { volume: vol, playbackRate: rate, duck: 0.12, duckDuration: 120 });
        },
        wallBounce() { playOneShot("wallBounce", { volume: 0.24, playbackRate: 0.98 + Math.random() * 0.05 }); },
        score(owner) {
          if (playPackSound(owner, "score", {})) return;
          playOneShot("score", { volume: 0.46, duck: 0.55, duckDuration: 800 });
        },
        // For the Store: hear a pack without equipping it. Returns false when
        // sound is off or the browser has no Web Audio.
        previewPack(packId, kind) {
          if (!sfxEnabled || typeof GlitchCosmetics === "undefined") return false;
          const ac = getSynthContext();
          return !!ac && GlitchCosmetics.playSound(ac, packId, kind, { charge: 1 + (packHitCount % 4), n: packHitCount++ });
        },
        glitch() { playOneShot("glitchPulse", { volume: 0.2, playbackRate: 0.97 + Math.random() * 0.06, duck: 0.18, duckDuration: 220 }); },
        dash() { playOneShot("dashActivation", { volume: 0.28, playbackRate: 0.98 + Math.random() * 0.06, duck: 0.14, duckDuration: 160 }); },
        dashReady() { playOneShot("dashReady", { volume: 0.16 }); },
        achievement() { playOneShot("dashReady", { volume: 0.55, playbackRate: 1.12, duck: 0.3, duckDuration: 500 }); },
        teleport() { playOneShot("teleport", { volume: 0.32, playbackRate: 0.98 + Math.random() * 0.08, duck: 0.4, duckDuration: 360 }); },
        juke() { playOneShot("juke", { volume: 0.2, playbackRate: 0.98 + Math.random() * 0.08, duck: 0.16, duckDuration: 180 }); },
        critical() { playOneShot("critical", { volume: 0.24, duck: 0.5, duckDuration: 1200 }); },
        countdown() { playOneShot("countdown", { volume: 0.34, duck: 0.20, duckDuration: 180 }); },
        countdown3() { playOneShot("countdown3", { volume: 0.5, duck: 0.20, duckDuration: 180 }); },
        countdown2() { playOneShot("countdown2", { volume: 0.5, duck: 0.20, duckDuration: 180 }); },
        countdown1() { playOneShot("countdown1", { volume: 0.5, duck: 0.20, duckDuration: 180 }); },
        countdownGo() { playOneShot("countdownGo", { volume: 0.62, duck: 0.28, duckDuration: 260 }); },
        beatStep, beatHit, thunder, mapSfx,
        // The Eye: this frame's cues and how he stands, then the end of his fight.
        eye(cues, state) { eyeSound(cues, state); },
        eyeGone() { eyeClose(0.5, false); },
        isMusicEnabled() { return musicEnabled; },
        // Which track is playing and how far in, for the maps that move with it
        // (updateMusicSignal). Null when nothing is.
        musicClock() {
          if (!currentMusic || !musicEnabled || visibilitySuspended || currentMusic.paused) return null;
          return { file: currentMusicFile, time: currentMusic.currentTime || 0, rate: currentMusic.playbackRate || 1 };
        },
        isSfxEnabled() { return sfxEnabled; },
        setMusicEnabled(enabled) {
          musicEnabled = !!enabled;
          if (!musicEnabled) {
            this.stopAll();
          } else if (menuActive) {
            beginMenuSequence();
          } else if (modeSelected && !gameOver) {
            startMusic();
          }
        },
        setSfxEnabled(enabled) {
          sfxEnabled = !!enabled;
          if (!sfxEnabled) {
            activeSfxSources.forEach((source) => {
              try { source.stop(0); } catch (error) {}
            });
            activeSfxSources.clear();
            eyeClose(0, true);
          } else if (isMobileDevice) {
            unlockSfxFromGesture();
          }
        }
      };
    })();

    bluePaddleImage.onload = () => { leftImageReady = true; };
    redPaddleImage.onload = () => { rightImageReady = true; };
    bluePaddleImage.src = BLUE_PADDLE_SRC;
    redPaddleImage.src = RED_PADDLE_SRC;
    bossEyeNeutralImage.onload = () => { bossEyeNeutralReady = true; };
    bossEyeNeutralBlinkImage.onload = () => { bossEyeNeutralBlinkReady = true; };
    let countdownAssetsRequested = false;
    let bossAssetsRequested = false;

    function ensureCountdownAssets() {
      if (countdownAssetsRequested) return;
      countdownAssetsRequested = true;
      countdown3Image.src = COUNTDOWN_3_SRC;
      countdown2Image.src = COUNTDOWN_2_SRC;
      countdown1Image.src = COUNTDOWN_1_SRC;
      countdownGoImage.src = COUNTDOWN_GO_SRC;
    }

    function ensureBossAssets() {
      if (bossAssetsRequested) return;
      bossAssetsRequested = true;
      const requestEyeAsset = (image, src, markReady) => {
        image.src = src;
        if (image.complete && image.naturalWidth > 0) markReady();
        if (typeof image.decode === "function") {
          image.decode().then(markReady).catch(() => {});
        }
      };
      requestEyeAsset(bossEyeNeutralImage, BOSS_EYE_NEUTRAL_SRC, () => { bossEyeNeutralReady = true; });
      requestEyeAsset(bossEyeNeutralBlinkImage, BOSS_EYE_NEUTRAL_BLINK_SRC, () => { bossEyeNeutralBlinkReady = true; });
    }
    // iOS can defer images requested for the first time during a busy canvas
    // sequence. Warm the eye frames while the player is still in the menus.
    if (isMobileDevice) state.timers.push(setTimeout(ensureBossAssets, 200));
    const stopOwnedPongAudio = () => pongAudio.stopAll();
    window.__glitchPongStopAudio = stopOwnedPongAudio;
    state.listeners.push(() => {
      stopOwnedPongAudio();
      if (window.__glitchPongStopAudio === stopOwnedPongAudio) {
        window.__glitchPongStopAudio = null;
      }
    });
    if (audioUserInitiated) pongAudio.primeFromGesture();

    function getHeatRatio() {
      return Math.max(0, Math.min(1, heat / HEAT_MAX));
    }

    function ownerColor(owner, alpha = 1) {
      return `rgba(${ownerRgb(owner)},${alpha})`;
    }

    // Online play has two transports behind the same two calls. With a socket.io server
    // running (npm start) the client uses it as before. Without one, for instance on
    // GitHub Pages, it plays peer-to-peer: the host's browser runs the game and the
    // guest dials it by code (glitchpong-p2p.js, docs/multiplayer.md).
    // ?net=p2p forces peer-to-peer; ?net=server forces the server.
    function usePeerToPeer() {
      if (!window.GlitchP2P) return false;
      if (/[?&]net=server\b/.test(location.search)) return false;
      if (/[?&]net=p2p\b/.test(location.search)) return true;
      return typeof window.io !== "function";
    }

    // Anything that arrives over the network is checked before it touches the game or
    // the page. In a peer-to-peer game the other end is a stranger's browser, so this
    // matters: see "Everything a host sends a guest is untrusted" in glitchpong-p2p.js.
    const escapeHtml = value => String(value).replace(/[&<>"'`]/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;", "`":"&#96;" }[ch]));
    const vettedSnapshots = new WeakSet();
    function vetSnapshot(snapshot) {
      if (!snapshot || typeof snapshot !== "object") return null;
      if (vettedSnapshots.has(snapshot)) return snapshot;
      const rules = window.GlitchP2P && window.GlitchP2P.clean;
      // Without the validators (glitchpong-p2p.js didn't load) only a socket.io server can be
      // on the other end, and that one is ours: trust it. A peer-to-peer game always has them.
      const vetted = rules ? rules.snapshot(snapshot) : (onlineState.session && onlineState.session.p2p ? null : snapshot);
      if (vetted) vettedSnapshots.add(vetted);
      return vetted;
    }

    async function onlineApi(path, body) {
      if (usePeerToPeer()) return window.GlitchP2P.api(path, body);
      const response = await fetch(path, { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(body || {}) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to reach the multiplayer server.");
      return payload;
    }

    // A snapshot arrived from the referee.
    function receiveOnlineSnapshot(snapshot) {
      snapshot = vetSnapshot(snapshot);
      if (!snapshot) return;
      const previous = onlineState.snapshot;
      onlineState.snapshot = snapshot;
      onlineState.receivedAt = performance.now();
      if (previous && onlineState.active) onlineReact(previous, snapshot);
      drawOnlineSnapshot();
    }

    // The referee sends positions, not events. Work out what just happened from
    // two snapshots in a row, so an online match has the same sounds and flashes
    // as a local one.
    function onlineReact(before, now) {
      const scored = now.scores.left !== before.scores.left ? "left" : now.scores.right !== before.scores.right ? "right" : null;
      if (scored) {
        scoreFlashFrames = 22;
        breachFlashFrames = 34;
        breachSide = scored === "left" ? -1 : 1;      // the same flash a local point gets
        glitchPulse = Math.max(glitchPulse, 26);
        ballTrail = [];
        pongAudio.score(scored === "left" ? "blue" : "red");
        hapticPoint(scored);
        return;
      }
      const a = before.ball, b = now.ball;
      if (a.vx === 0 && b.vx !== 0) { ballTrail = []; pongAudio.gameStart(); return; }      // the serve
      if (a.vx !== 0 && b.vx !== 0 && Math.sign(a.vx) !== Math.sign(b.vx)) {
        const owner = b.vx > 0 ? "blue" : "red";
        glitchPulse = Math.max(glitchPulse, 8);
        triggerCameraKick(b.vx > 0 ? 10 : -10, 0, 0.008);
        pongAudio.paddleHit(owner);
        hapticHit(owner === "blue" ? "left" : "right", 0.3, false);
      } else if (a.vy !== 0 && b.vy !== 0 && Math.sign(a.vy) !== Math.sign(b.vy) && b.vx !== 0) {
        pongAudio.wallBounce();
      }
    }

    // Puts the latest snapshot on screen. Called every frame: between snapshots
    // the ball is carried on at its own speed, so a late or bunched-up snapshot
    // doesn't show as a stutter.
    function drawOnlineSnapshot() {
      const snapshot = onlineState.snapshot;
      if (!snapshot || !canvas.width || !canvas.height) return;
      const sx = onlineScaleX(), sy = canvas.height / snapshot.height;
      const ahead = snapshot.status === "playing" ? Math.min(0.1, Math.max(0, (performance.now() - onlineState.receivedAt) / 1000)) : 0;
      // paddles ease to where the referee has them, which hides small jumps
      const wantLeft = snapshot.paddles.left.y * sy, wantRight = snapshot.paddles.right.y * sy;
      leftY += (wantLeft - leftY) * 0.6;
      rightY += (wantRight - rightY) * 0.6;
      ballX = safeInsetLeft + (snapshot.ball.x + snapshot.ball.vx * ahead) * sx;
      ballY = clamp((snapshot.ball.y + snapshot.ball.vy * ahead) * sy, BALL_R, canvas.height - BALL_R);
      // the game's own units: a frame's travel, with horizontal speed in court units
      vx = snapshot.ball.vx / 60 * sx / courtSpeedScale();
      vy = snapshot.ball.vy / 60 * sy;
      leftScore = snapshot.scores.left;
      rightScore = snapshot.scores.right;
      heat = snapshot.heat || 0;
      ballOwner = snapshot.lastHit === "left" ? "blue" : snapshot.lastHit === "right" ? "red" : "neutral";
      roundFrozen = snapshot.status !== "playing";
      if (snapshot.status === "ended") { gameOver = true; winner = snapshot.winner === "left" ? "LEFT" : "RIGHT"; }
    }

    function onlineSendInput(direction) {
      if (!onlineState.active || !onlineState.socket || onlineState.input === direction) return;
      onlineState.input = direction;
      onlineState.socket.emit("input:move", { direction });
    }

    function disconnectOnline() {
      if (onlineState.socket) onlineState.socket.disconnect();
      onlineState.active = false;
      placePaddleAnchors();                             // back to this screen's own paddle size and place
      onlineState.socket = null;
      onlineState.session = null;
      onlineState.snapshot = null;
      onlineState.input = "stop";
      onlineState.ended = false;
      onlineState.reconnecting = false;
      onlineState.statsRecorded = false;
    }

    function connectOnline(response) {
      const p2p = Boolean((response && response.p2p) || usePeerToPeer());
      if (!p2p && !window.io) throw new Error("Online play isn't available in this browser.");
      if (onlineState.socket) onlineState.socket.disconnect();
      onlineState.session = response;
      try { localStorage.setItem("glitchPongResume", JSON.stringify({ code:response.joinCode, resumeToken:response.resumeToken })); } catch (error) {}
      const socket = p2p
        ? window.GlitchP2P.io({ auth:{ joinTicket:response.joinTicket } })
        : window.io({ auth:{ joinTicket:response.joinTicket }, transports:["websocket", "polling"], reconnection:false });
      onlineState.socket = socket;
      socket.on("connect_error", error => showOnlineError(error.message || "Connection failed."));
      socket.on("error:message", message => showOnlineError(message));
      // (A socket that has been hung up on can still deliver what was already on its way.)
      const current = () => onlineState.socket === socket && !!onlineState.session;
      socket.on("lobby:joined", payload => { if (!current()) return; onlineState.session.lobbyState = payload.lobbyState; showOnlineLobby(payload.lobbyState); });
      socket.on("lobby:player_list", lobby => { if (!current()) return; onlineState.session.lobbyState = lobby; refreshOnlineLobby(lobby); });
      socket.on("lobby:locked", lobby => { if (!current()) return; onlineState.session.lobbyState = lobby; refreshOnlineLobby(lobby); });
      socket.on("state:snapshot", receiveOnlineSnapshot);
      socket.on("match:start", payload => { if (current()) beginOnlineMatch(payload && payload.state); });
      socket.on("match:end", payload => {
        const state = vetSnapshot(payload && payload.state);
        if (!state) return;
        receiveOnlineSnapshot(state); recordOnlineMatchStats(state); onlineState.ended = true;
        showOnlineError(`${state.winner === "left" ? "LEFT" : "RIGHT"} PLAYER WINS`);
      });
      socket.on("player:disconnected", () => showOnlineError("Opponent disconnected. Waiting for reconnection..."));
      socket.on("player:reconnected", () => showOnlineError("Opponent reconnected."));
      socket.on("disconnect", async reason => {
        if (!onlineState.active || onlineState.reconnecting || reason === "io client disconnect") return;
        onlineState.reconnecting = true;
        showOnlineError("Connection interrupted. Restoring session...");
        try {
          const restored = await onlineApi("/api/rejoin", { code:response.joinCode, resumeToken:response.resumeToken });
          onlineState.reconnecting = false;
          connectOnline(restored);
        } catch (error) {
          onlineState.reconnecting = false;
          showOnlineError("Reconnect failed. Return to the lobby and join again.");
        }
      });
    }

    function beginOnlineMatch(snapshot) {
      snapshot = vetSnapshot(snapshot);
      if (!snapshot) return;
      ensureCountdownAssets();
      onlineState.active = true;
      onlineState.ended = false;
      onlineState.statsRecorded = false;
      twoPlayerMode = true;
      aiVsAiMode = false;
      bossEncounteredThisMatch = false;
      modeSelected = true;
      currentScreen = "game";
      isPaused = false;
      gameOver = false;
      countdownActive = false;
      roundFrozen = false;
      clearGlitchWalls();
      startArenaRules(null);   // the online host runs plain Pong, so no court rules here (this also places the paddles)
      // Nothing left over from the menu's demo rally or a match before this one.
      ballTrail = []; decoys = []; arenaPowerup = null; glitchPulse = 0; scoreFlashFrames = 0; shakeFrames = 0;
      keys.w = keys.s = keys.up = keys.down = false;
      p1Touch = null; p2Touch = null;
      // A text box that still has the cursor (the join code, a nickname) would swallow the movement keys.
      if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) document.activeElement.blur();
      onlineState.snapshot = null;
      onlineState.input = "stop";
      receiveOnlineSnapshot(snapshot);
      leftY = snapshot.paddles.left.y * canvas.height / snapshot.height;
      rightY = snapshot.paddles.right.y * canvas.height / snapshot.height;
      const arena = getArena();
      if (arena.cleanup) arena.cleanup();
      if (arena.init) arena.init();
      pongAudio.stopMenuMusic();
      pongAudio.startMusic();
      GlitchProgression.beginMatch();
      beginCosmeticMatch();
      matchMaxDeficit = 0;
      matchHitCritical = false;
      matchStartLevel = GlitchProgression.level;
      syncUiForScreen();
    }

    // In a peer-to-peer game the host's own browser referees, and one browser can be
    // both players, so wins there pay coins only for the first few a day. Wins in a
    // game on the socket.io server pay as before.
    const P2P_PAID_WINS_PER_DAY = 3;
    function onlineWinPays() {
      if (!(onlineState.session && onlineState.session.p2p)) return true;
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      let record = { date: today, paid: 0 };
      try {
        const saved = JSON.parse(localStorage.getItem("glitchPong_p2pCoins_v1") || "null");
        if (saved && saved.date === today && Number.isFinite(saved.paid)) record = { date: today, paid: Math.max(0, Math.floor(saved.paid)) };
      } catch (error) {}
      if (record.paid >= P2P_PAID_WINS_PER_DAY) return false;
      record.paid += 1;
      try { localStorage.setItem("glitchPong_p2pCoins_v1", JSON.stringify(record)); } catch (error) {}
      return true;
    }

    function recordOnlineMatchStats(snapshot) {
      snapshot = vetSnapshot(snapshot);
      if (onlineState.statsRecorded || !onlineState.session || !snapshot || !snapshot.scores) return;
      const side = onlineState.session.side;
      const playerScore = side === "left" ? snapshot.scores.left : snapshot.scores.right;
      const opponentScore = side === "left" ? snapshot.scores.right : snapshot.scores.left;
      GlitchProgression.endMatch(snapshot.winner === side, false, { arenaId: currentArenaId, playerScore, opponentScore });
      if (snapshot.winner === side) {
        GlitchAchievements.count("onlineWins");
        creditCosmeticWin(side === "left" ? "blue" : "red");
      }
      GlitchAchievements.check();
      syncCosmeticUnlocks(); // new items show a NEW badge in the Store
      if (snapshot.winner === side && onlineWinPays()) showCoinReward(GlitchcadeWallet.awardWin());
      onlineState.statsRecorded = true;
    }

    // ── End-of-match notices on a small screen ───────────────────────────────
    // The "+10 COINS" banner and the achievement pop-ups were placed for a tall
    // window: top centre. A phone's match summary starts at the very top of the
    // screen, so they landed on the result, the XP total and the table. While
    // that summary is up they go in the empty column to its right instead.
    function summaryIsCompact() { return isMobileDevice || canvas.height < 560 || canvas.width < 840; }
    // The summary's side margin: clear of the notch and the Dynamic Island.
    function summarySafeX() {
      return Math.max(18, Math.min(42, canvas.width * 0.045), safeInsetLeft + 8, safeInsetRight + 8);
    }
    function summaryNoticeColumn() {
      if (progScreen !== "matchSummary" || !progSummaryData || !summaryIsCompact()) return null;
      const safeX = summarySafeX();
      const tableHalfW = Math.min(120, canvas.width / 2 - safeX);
      const width = Math.min(280, canvas.width / 2 - tableHalfW - 14 - safeX);
      if (width < 110) return null;   // no column to speak of: leave them where they were
      return { right: Math.round(safeX), top: Math.round(Math.max(42, canvas.height * 0.105) + 26), width: Math.floor(width) };
    }
    function placeCoinReward(el, shown) {
      const col = summaryNoticeColumn();
      el.style.left = col ? "auto" : "50%";
      el.style.right = col ? `${col.right}px` : "auto";
      el.style.top = col ? `${col.top}px` : "max(64px, calc(env(safe-area-inset-top) + 56px))";
      el.style.width = col ? `${col.width}px` : "";
      const narrow = !!col && col.width < 150;   // the smallest iPhone screens
      el.style.padding = col ? "8px 10px" : "10px 18px";
      el.style.fontSize = narrow ? "9px" : col ? "10px" : "12px";
      el.firstChild.style.fontSize = narrow ? "14px" : col ? "17px" : "22px";
      el.style.transform = `translate(${col ? "0" : "-50%"},${shown ? "0" : "-12px"})`;
    }
    // Called every frame. When the small summary comes up the notices move beside
    // it; when it goes, the coin banner goes with it (it was about that screen)
    // and a pop-up still showing returns to the top.
    let noticesDocked = false;
    function dockMatchEndNotices() {
      const docked = !!summaryNoticeColumn();
      if (docked === noticesDocked) return;
      noticesDocked = docked;
      overlay.querySelectorAll(".gp-coin-reward").forEach((el) => {
        if (docked) placeCoinReward(el, true);
        else el.remove();
      });
      placeAchievementToast(achievementToast.style.opacity === "1");
    }

    // A short "+10 COINS" banner over the match summary.
    // `custom` is { coins, detail } for a payout that isn't a plain win (Daily Glitch).
    function showCoinReward(wallet, custom) {
      const el = document.createElement("div");
      el.className = "gp-coin-reward";
      el.innerHTML = `<b>+${custom ? custom.coins : GlitchcadeWallet.COINS_PER_WIN} COINS</b><span>${custom ? custom.detail : `${wallet.coins} total // ${GLITCH_STANDALONE ? "spend them in the cosmetic locker" : "redeem prizes at the Glitchcade prize counter"}`}</span>`;
      el.style.cssText = [
        "position:absolute", "left:50%", "top:max(64px, calc(env(safe-area-inset-top) + 56px))",
        "transform:translate(-50%,-12px)", "z-index:2147483647", "pointer-events:none",
        "display:flex", "flex-direction:column", "align-items:center", "gap:4px", "box-sizing:border-box",
        "padding:10px 18px", "border:1px solid rgba(255,210,122,.7)", "border-radius:12px",
        "background:rgba(14,10,4,.88)", "box-shadow:0 0 26px rgba(255,210,122,.35)",
        "color:#ffd27a", "font:700 12px monospace", "letter-spacing:.08em", "text-align:center",
        "opacity:0", "transition:opacity .35s, transform .35s"
      ].join(";");
      el.firstChild.style.cssText = "font:900 22px monospace;letter-spacing:.14em;text-shadow:0 0 14px rgba(255,210,122,.8)";
      el.lastChild.style.cssText = "color:#c9b48a;font-weight:400";
      placeCoinReward(el, false);
      overlay.appendChild(el);
      requestAnimationFrame(() => { el.style.opacity = "1"; placeCoinReward(el, true); });
      addTimer(setTimeout(() => { el.style.opacity = "0"; }, 4200));
      addTimer(setTimeout(() => el.remove(), 4700));
      try { pongAudio.buttonHover(); } catch (e) {}
    }

    function getOwnerState(owner) {
      return owner === "blue" ? powerState.blue : powerState.red;
    }

    function clearPowerStates() {
      powerState.blue.shieldTimer = 0;
      powerState.blue.powerStrikeReady = false;
      powerState.blue.splitReady = false;
      powerState.red.shieldTimer = 0;
      powerState.red.powerStrikeReady = false;
      powerState.red.splitReady = false;
      arenaPowerup = null;
      powerupSpawnCooldown = 520 + Math.floor(Math.random() * 220);
      ballOwner = "neutral";
    }

    function grantPowerup(owner, type) {
      if (owner !== "blue" && owner !== "red") return;
      const state = getOwnerState(owner);
      if (type === "shield") {
        state.shieldTimer = 9999;
      } else if (type === "power") {
        state.powerStrikeReady = true;
      } else if (type === "split") {
        state.splitReady = true;
      }
      glitchPulse = Math.max(glitchPulse, 14);
      triggerCameraKick(owner === "blue" ? -8 : 8, 0, 0.012);
      pongAudio.glitch();
      if (mySide(owner === "blue" ? "left" : "right")) haptic("powerup");
      awardXP(GlitchProgression.XP_REWARDS.powerupPickup, "powerupPickup", owner === "blue" ? leftX + 40 : rightX - 40, canvas.height * 0.5);
      if (owner === "blue" && achievementsCount()) GlitchAchievements.count("powerups");
      // Quantum Cache perk: chance to immediately spawn another powerup
      if (GlitchProgression.hasPerk("quantum") && Math.random() < GlitchProgression.getPerkStat("quantumCache")) {
        powerupSpawnCooldown = Math.floor(Math.random() * 90) + 30;
      }
    }

    function spawnArenaPowerup() {
      if (arenaPowerup || roundFrozen || !modeSelected) return;
      // Not on top of a bumper, a portal or the track.
      let x = 0, y = 0;
      for (let attempt = 0; attempt < 12; attempt++) {
        x = canvas.width * (0.33 + Math.random() * 0.34);
        y = courtYAt(0.22 + Math.random() * 0.56);
        if (clearOfObstacles(x - POWERUP_RADIUS, y - POWERUP_RADIUS, POWERUP_RADIUS * 2, POWERUP_RADIUS * 2, 10)) break;
      }
      arenaPowerup = {
        type: POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)],
        x,
        y,
        r: POWERUP_RADIUS,
        life: 900,
        pulse: Math.random() * Math.PI * 2
      };
    }

    function updateArenaPowerup() {
      if (powerState.blue.shieldTimer > 0) powerState.blue.shieldTimer--;
      if (powerState.red.shieldTimer > 0) powerState.red.shieldTimer--;
      if (bossModeActive) {
        arenaPowerup = null;
        return;
      }

      if (arenaPowerup) {
        arenaPowerup.life--;
        arenaPowerup.pulse += 0.08;
        if (arenaPowerup.life <= 0) {
          arenaPowerup = null;
          powerupSpawnCooldown = 380 + Math.floor(Math.random() * 260);
        }
        return;
      }

      // On BREAKPOINT CROSSOVER power-ups only come out of broken bricks.
      if (roundFrozen || !modeSelected || rules.powerups === "off" || arenaRules.id === "bricks") return;
      if (arenaRules.id === "archive" && ArenaRules.archiveQuiet(arenaRules)) return;   // the prototype had no power-ups
      powerupSpawnCooldown -= rules.powerups === "frequent" ? 3 : 1;
      if (powerupSpawnCooldown <= 0) {
        spawnArenaPowerup();
      }
    }

    function checkPowerupCollection() {
      if (!arenaPowerup || (ballOwner !== "blue" && ballOwner !== "red")) return;
      const dx = ballX - arenaPowerup.x;
      const dy = ballY - arenaPowerup.y;
      const rr = (10 + arenaPowerup.r) * (10 + arenaPowerup.r);
      if (dx * dx + dy * dy <= rr) {
        grantPowerup(ballOwner, arenaPowerup.type);
        arenaPowerup = null;
        powerupSpawnCooldown = 520 + Math.floor(Math.random() * 260);
      }
    }

    function spawnSplitDecoys(direction) {
      const speed = Math.max(5.2, Math.hypot(vx, vy));
      const baseAngle = Math.atan2(vy, vx);
      const origBallY = ballY;
      const lanes = [
        { y: -24, angle: -0.27 },
        { y:   0, angle:  0    },
        { y:  24, angle:  0.27 }
      ];
      // Randomly pick which lane the real ball takes (not always middle)
      const realLane = Math.floor(Math.random() * 3);
      const real = lanes[realLane];

      // Move the real ball to its chosen lane
      ballX += direction * 10;
      ballY = clamp(origBallY + real.y, courtTopAt(ballX) + BALL_R + 4, courtBottomAt(ballX) - BALL_R - 4);
      vx = Math.cos(baseAngle + real.angle) * speed;
      vy = Math.sin(baseAngle + real.angle) * speed;

      // Spawn solid-looking decoys at the other two lanes
      lanes.forEach((lane, i) => {
        if (i === realLane) return;
        decoys.push({
          x: ballX,
          y: clamp(origBallY + lane.y, courtTopAt(ballX) + BALL_R + 4, courtBottomAt(ballX) - BALL_R - 4),
          vx: Math.cos(baseAngle + lane.angle) * speed * 0.97,
          vy: Math.sin(baseAngle + lane.angle) * speed * 0.97,
          life: 400,
          maxLife: 400
        });
      });
      while (decoys.length > 5) decoys.shift();
    }

    function resetGlitchState() {
      ballTrail = [];
      pulseFrames = 0;
      speedMultiplier = 1;
      pulseCooldown = 240 + Math.floor(Math.random() * 240);
      teleportCooldown = 600 + Math.floor(Math.random() * 600);
      jukeCooldown = 300 + Math.floor(Math.random() * 300);
      heat = 0;
      rallyHits = 0;
      combo = 0;
      comboTimer = 0;
      decoys = [];
      decoyCooldown = 300;
      clutchMode = false;
      cameraZoom = 1;
      cameraTargetZoom = 1;
      cameraKickX = 0;
      cameraKickY = 0;
      cameraDriftX = 0;
      cameraDriftY = 0;
      impactFreezeFrames = 0;
      leftDashCooldown = 0;
      rightDashCooldown = 0;
      leftDashTrail = [];
      rightDashTrail = [];
      rallyHeatAudio = 0;
      bossModeActive = false;
      bossTriggeredThisRally = false;
      bossPhase = BOSS_PHASES.ALARM;
      bossPhaseTimer = 0;
      bossOutcome = null;
      bossData = null;
      eyeLook = null;
      eyeLookFor = null;
      eyeVoice = null;
      eyeVoiceFor = null;
      eyeSaid.frames = -1;
      pongAudio.eyeGone();
      clearPowerStates();
      resetBlackHoleNexusGameplay();
      arenaRoundReset();
      if (AiPlayer) { AiPlayer.newPoint(aiMinds.left); AiPlayer.newPoint(aiMinds.right); }   // a new ball; they keep their mood
      pongAudio.setIntensity(0);
    }

    function dashCooldownRatio(frames) {
      return Math.max(0, Math.min(1, frames / DASH_COOLDOWN_MAX));
    }

    function getPaddleMoveStep() {
      return Math.round(8 * (1 + GlitchProgression.getPerkStat("paddleSpeedBonus")));
    }

    function performPaddleDash(side, direction) {
      if (!direction) return;
      const heatRatio = getHeatRatio();
      // Above 50% Heat the arena overclocks dashes. The boost is deliberately
      // modest: 76px at/below 50%, rising smoothly to 90px at maximum Heat.
      const highHeatDash = Math.max(0, (heatRatio - 0.5) * 2);
      const dashDistance = DASH_DISTANCE + highHeatDash * 14;
      const dashKick = 8 + highHeatDash * 8;
      const dashCooldown = Math.max(
        24,
        Math.round(DASH_COOLDOWN_MAX * (1 - GlitchProgression.getPerkStat("dashCooldownMult"))) - Math.floor(highHeatDash * 8)
      );
      const trailScale = dashDistance / DASH_DISTANCE;
      if (side === "left") {
        if (leftDashCooldown > 0) return;
        arenaDashShift.left -= leftY;
        leftY = clamp(leftY + direction * dashDistance, paddleMinY(), paddleMaxY());
        arenaDashShift.left += leftY;
        leftDashCooldown = dashCooldown;
        leftDashTrail = [
          { x: leftX, y: leftY - direction * 18 * trailScale, life: 8 },
          { x: leftX, y: leftY - direction * 40 * trailScale, life: 12 },
          { x: leftX, y: leftY - direction * 62 * trailScale, life: 16 }
        ];
        glitchPulse = Math.max(glitchPulse, 8 + Math.floor(highHeatDash * 10));
        triggerCameraKick(6 + highHeatDash * 7, direction * dashKick * 0.45, 0.006 + highHeatDash * 0.010);
        impactFreezeFrames = Math.max(impactFreezeFrames, 1);
        if (modeSelected) pongAudio.dash();
        if (mySide("left")) haptic("dash");
        awardXP(GlitchProgression.XP_REWARDS.dashUse, "dashUse", leftX + 30, leftY);
        if (!aiVsAiMode) GlitchProgression.trackDash();
        return;
      }

      if (side !== "right" || rightDashCooldown > 0) return;
      arenaDashShift.right -= rightY;
      rightY = clamp(rightY + direction * dashDistance, paddleMinY(), paddleMaxY());
      arenaDashShift.right += rightY;
      rightDashCooldown = dashCooldown;
      rightDashTrail = [
        { x: rightX, y: rightY - direction * 18 * trailScale, life: 8 },
        { x: rightX, y: rightY - direction * 40 * trailScale, life: 12 },
        { x: rightX, y: rightY - direction * 62 * trailScale, life: 16 }
      ];
      glitchPulse = Math.max(glitchPulse, 8 + Math.floor(highHeatDash * 10));
      triggerCameraKick(-(6 + highHeatDash * 7), direction * dashKick * 0.45, 0.006 + highHeatDash * 0.010);
      impactFreezeFrames = Math.max(impactFreezeFrames, 1);
      if (modeSelected) pongAudio.dash();
      if (mySide("right")) haptic("dash");
      awardXP(GlitchProgression.XP_REWARDS.dashUse, "dashUse", rightX - 30, rightY);
      if (!aiVsAiMode) GlitchProgression.trackDash();
    }

    // The computer's paddles. How they play (reactions, misjudgements, nerves,
    // being fooled) is in glitchpong-ai.js; see docs/ai.md. This only describes
    // the court to it and moves the paddle the way it asks. `options` carries
    // one of the Eye's throws in place of the ball, or marks the menu's demo.
    function updateAiPaddle(side = "right", options = {}) {
      const isMenuDemo = !!options.isMenuDemo, left = side === "left";
      const eyeShot = typeof options.ballY === "number";
      // During the Eye's fight only its throws matter; the real ball is frozen.
      if (bossModeActive && !eyeShot) return;
      const bx = eyeShot ? options.ballX : ballX, by = eyeShot ? options.ballY : ballY;
      const bvx = eyeShot ? options.vx : vx, bvy = eyeShot ? options.vy : vy;
      // The ball's horizontal speed is in court units; the Eye's throws are already in pixels.
      const xScale = typeof options.xScale === "number" ? options.xScale : courtSpeedScale();
      if (!AiPlayer) {
        // No AI file (it failed to load): just follow the ball.
        const off = by - ((left ? leftY : rightY) + paddleH / 2), step = getPaddleMoveStep();
        if (left) leftY += clamp(off, -step, step); else rightY += clamp(off, -step, step);
        return;
      }
      // The real ball obeys the map (wind, gravity, wrapping, moved walls); the Eye's throws don't.
      const mapBall = !!arenaRules.id && !eyeShot;
      const wraps = mapBall && arenaRules.id === "overflow";
      const band = mapBall ? courtBand() : { top: 0, bottom: canvas.height };
      // Fake balls heading this way: afterimages, split balls and ECHO's ghosts.
      const fakes = [];
      if (!eyeShot && !isMenuDemo) {
        decoys.forEach((d) => { if (left ? d.vx < 0 : d.vx > 0) fakes.push({ ref: d, x: d.x, y: d.y, vx: d.vx * xScale, vy: d.vy, weight: 1 }); });
        if (arenaRules.id === "echo") {
          // the more solid the ghosts look, the more often it falls for one
          const weight = 0.5 + 0.5 * ArenaRules.ghostAlpha(getHeatRatio());
          arenaRules.echo.ghosts.forEach((g) => { if (g.side !== side) fakes.push({ ref: g, x: g.x, y: g.y, vx: bvx * xScale, vy: 0, weight }); });
        }
      }
      const act = AiPlayer.think(aiMinds[side], AiPlayer.PROFILES[isMenuDemo ? "demo" : aiDifficulty] || AiPlayer.PROFILES.medium, {
        side,
        ballX: bx, ballY: by, vx: (bvx + (mapBall ? ArenaRules.drift(arenaRules, bvx) : 0)) * xScale, vy: bvy,
        faceX: left ? leftX + paddleW : rightX, span: rightX - (leftX + paddleW),
        paddleY: left ? leftY : rightY, paddleH, step: getPaddleMoveStep(),
        top: paddleMinY(), bottom: paddleMaxY() + paddleH,
        ballTop: wraps ? 0 : band.top + BALL_R, ballBottom: wraps ? canvas.height : band.bottom - BALL_R, height: canvas.height,
        wrap: wraps, gravity: mapBall ? ArenaRules.gravity(arenaRules, courtNow()) : 0, fallMax: ArenaRules ? ArenaRules.TUNING.fallMax : 10,
        dashReady: (left ? leftDashCooldown : rightDashCooldown) <= 0,
        // The Eye's fight is a break in the rally: it comes to it fresh.
        rally: eyeShot ? 0 : rallyHits, critical: criticalHeat, matchPoint: !isMenuDemo && isMatchPoint(),
        myScore: left ? leftScore : rightScore, theirScore: left ? rightScore : leftScore,
        opponentY: (left ? rightY : leftY) + paddleH / 2,
        decoys: fakes,
        telegraphed: eyeShot,     // the Eye looks at its target before it throws
        // Medium gets a little sharper as the player levels up, as it always has.
        sharp: aiDifficulty === "medium" && !isMenuDemo ? 1 - Math.min(0.2, GlitchProgression.level * 0.004) : 1
      });
      if (left) leftY += act.move; else rightY += act.move;
      if (act.dash) performPaddleDash(side, act.dash);
    }

    function resetMenuDemo() {
      leftY = canvas.height / 2 - paddleH / 2;
      rightY = canvas.height / 2 - paddleH / 2;
      leftScore = 0;
      rightScore = 0;
      winner = null;
      gameOver = false;
      finalScoreCinematic = false;
      finalScoreCinematicTimer = 0;
      countdownActive = false;
      countdownPhaseIndex = -1;
      countdownFrame = 0;
      roundFrozen = false;
      pendingLaunchDir = Math.random() > 0.5 ? 1 : -1;
      ballX = canvas.width / 2;
      ballY = canvas.height * (0.34 + Math.random() * 0.32);
      vx = (Math.random() > 0.5 ? 1 : -1) * (5.2 + Math.random() * 0.8);
      vy = (Math.random() * 3.6) - 1.8;
      if (Math.abs(vy) < 0.9) vy = vy < 0 ? -1.1 : 1.1;
      menuDemoResetCooldown = 0;
      resetGlitchState();
    }

    function updateMenuDemo() {
      if (menuDemoResetCooldown > 0) {
        menuDemoResetCooldown -= 1;
        if (menuDemoResetCooldown === 0) resetMenuDemo();
      }

      if (leftDashCooldown > 0) leftDashCooldown -= 1;
      if (rightDashCooldown > 0) rightDashCooldown -= 1;
      leftDashTrail = leftDashTrail.map((trail) => ({ ...trail, life: trail.life - 1 })).filter((trail) => trail.life > 0);
      rightDashTrail = rightDashTrail.map((trail) => ({ ...trail, life: trail.life - 1 })).filter((trail) => trail.life > 0);

      updateAiPaddle("left", { isMenuDemo: true });
      updateAiPaddle("right", { isMenuDemo: true });

      leftY = clamp(leftY, 0, canvas.height - paddleH);
      rightY = clamp(rightY, 0, canvas.height - paddleH);

      if (menuDemoResetCooldown > 0) return;

      heat = Math.min(HEAT_MAX, Math.max(10, heat * 0.992 + 0.18));
      ballX += vx * courtSpeedScale();
      ballY += vy;

      ballTrail.unshift({ x: ballX, y: ballY });
      if (ballTrail.length > ghostTrailLimit) ballTrail.pop();

      if (ballY <= BALL_R || ballY >= canvas.height - BALL_R) {
        vy *= -1;
        ballY = clamp(ballY, BALL_R, canvas.height - BALL_R);
        glitchPulse = Math.max(glitchPulse, 4);
      }

      if (ballX <= leftX + paddleW && ballY >= leftY - 6 && ballY <= leftY + paddleH + 6 && vx < 0) {
        vx = Math.abs(vx) * (1.01 + Math.random() * 0.04);
        vy += (ballY - (leftY + paddleH / 2)) * 0.035;
        ballOwner = "blue";
        combo = Math.min(combo + 1, 12);
        comboTimer = COMBO_MAX_TIME;
        rallyHits += 1;
        glitchPulse = Math.max(glitchPulse, 6);
        impactFreezeFrames = 0;
      }

      if (ballX >= rightX && ballY >= rightY - 6 && ballY <= rightY + paddleH + 6 && vx > 0) {
        vx = -Math.abs(vx) * (1.01 + Math.random() * 0.04);
        vy += (ballY - (rightY + paddleH / 2)) * 0.035;
        ballOwner = "red";
        combo = Math.min(combo + 1, 12);
        comboTimer = COMBO_MAX_TIME;
        rallyHits += 1;
        glitchPulse = Math.max(glitchPulse, 6);
        impactFreezeFrames = 0;
      }

      if (ballX < -24 || ballX > canvas.width + 24) {
        menuDemoResetCooldown = 18;
        ballTrail = [];
        glitchPulse = Math.max(glitchPulse, 10);
      }

      if (comboTimer > 0) comboTimer -= 1;
      else combo = 0;
      glitchPulse = Math.max(0, glitchPulse - 1);
      pulseFrames = 0;
      speedMultiplier = 1;
      decoys = [];
      arenaPowerup = null;
    }

    function getCountdownImage(key) {
      if (key === "3") return countdown3Image;
      if (key === "2") return countdown2Image;
      if (key === "1") return countdown1Image;
      return countdownGoImage;
    }

    function isMatchPoint() {
      return !gameOver && (leftScore >= WIN_SCORE - 1 || rightScore >= WIN_SCORE - 1);
    }

    function startRoundCountdown() {
      ensureCountdownAssets();
      countdownActive = true;
      countdownPhaseIndex = 0;
      countdownFrame = 0;
      roundFrozen = true;
      vx = 0;
      vy = 0;
      const phase = COUNTDOWN_PHASES[countdownPhaseIndex];
      if (phase.key === "3") pongAudio.countdown3();
      else if (phase.key === "2") pongAudio.countdown2();
      else if (phase.key === "1") pongAudio.countdown1();
      else if (phase.key === "GO") pongAudio.countdownGo();
      haptic(phase.key === "GO" ? "go" : "count");
    }

    function advanceCountdownPhase() {
      countdownPhaseIndex += 1;
      countdownFrame = 0;
      if (countdownPhaseIndex < COUNTDOWN_PHASES.length) {
        const phase = COUNTDOWN_PHASES[countdownPhaseIndex];
        if (phase.key === "3") pongAudio.countdown3();
        else if (phase.key === "2") pongAudio.countdown2();
        else if (phase.key === "1") pongAudio.countdown1();
        else if (phase.key === "GO") pongAudio.countdownGo();
        haptic(phase.key === "GO" ? "go" : "count");
      } else {
        launchBallToPlayer();
      }
    }

    function updateCountdown() {
      if (!countdownActive || countdownPhaseIndex < 0 || countdownPhaseIndex >= COUNTDOWN_PHASES.length) return;
      countdownFrame += 1;
      const phase = COUNTDOWN_PHASES[countdownPhaseIndex];
      if (countdownFrame >= phase.duration) {
        advanceCountdownPhase();
      }
    }

    function resetPositions() {
      leftY = canvas.height / 2 - paddleH / 2;
      rightY = canvas.height / 2 - paddleH / 2;
      ballX = canvas.width / 2;
      ballY = canvas.height / 2;
      vx = 6 * (Math.random() > 0.5 ? 1 : -1);
      vy = (Math.random() * 4) - 2;
      roundFrozen = true;
      resetGlitchState();
    }

    // ── Game resize handler: recalculate rightX and clamp everything ────────
    // The shell's sizeCanvas already updates canvas.width/height; we then
    // re-derive rightX and nudge paddles/ball so they stay inside the new court.
    function onGameResize() {
      // Recalculate both paddle anchors when rotation swaps the notched edge.
      refreshGameplaySafeArea();
      placePaddleAnchors();     // also sets the paddle height for this screen

      // Clamp paddle Y positions so they're still fully on-screen
      leftY  = clamp(leftY,  0, canvas.height - paddleH);
      rightY = clamp(rightY, 0, canvas.height - paddleH);

      // Keep ball inside the new court bounds
      ballX = clamp(ballX, BALL_R, canvas.width  - BALL_R);
      ballY = clamp(ballY, BALL_R, canvas.height - BALL_R);
    }

    addListener(window, "resize", onGameResize, true);
    if (window.visualViewport) {
      addListener(window.visualViewport, "resize", onGameResize, true);
      addListener(window.visualViewport, "scroll", onGameResize, true);
    }

    function resetBall(dir = 1) {
      ballX = canvas.width / 2;
      ballY = canvas.height / 2;
      pendingLaunchDir = dir;
      vx = 0;
      vy = 0;
      roundFrozen = true;
      resetGlitchState();
    }

    function launchBallToPlayer() {
      vx = rules.startSpeed * pendingLaunchDir;
      // Memory: bias vy toward a remembered miss on the side we're serving toward
      const targetMemory = pendingLaunchDir > 0 ? missMemory.right : missMemory.left;
      if (targetMemory.length > 0 && rules.sentience) {
        const rememberY = targetMemory[Math.floor(Math.random() * targetMemory.length)];
        const centerY   = canvas.height / 2;
        // Nudge vy toward the remembered gap (subtle — not a guarantee)
        const memoryPull = clamp((rememberY - centerY) / canvas.height, -0.5, 0.5) * 3.2;
        vy = clamp((Math.random() * 4) - 2 + memoryPull, -3.8, 3.8);
      } else {
        vy = (Math.random() * 4) - 2;
      }
      if (Math.abs(vy) < 1.2) vy = vy < 0 ? -1.8 : 1.8;
      countdownActive = false;
      countdownPhaseIndex = -1;
      countdownFrame = 0;
      roundFrozen = false;
      pongAudio.startMusic();
      pongAudio.gameStart();
    }

    function triggerScoreShake(dir) {
      pendingLaunchDir = dir;
      shakeFrames = 24;
      scoreFlashFrames = 22;
      breachFlashFrames = 34;
      breachSide = dir;
      glitchPulse = 26;
      roundFrozen = true;
      ballX = canvas.width / 2;
      ballY = canvas.height / 2;
      vx = 0;
      vy = 0;
      resetGlitchState();
      cameraKickX = dir * 22;
      cameraKickY = 0;
      cameraZoom = 1.035;
      cameraTargetZoom = 1.055;
      impactFreezeFrames = 2;
      pongAudio.score(dir > 0 ? "red" : "blue");     // dir points at the side that conceded
      pongAudio.glitch();
      hapticPoint(dir > 0 ? "right" : "left");      // ...so the other side scored
    }

    function startFinalScoreCinematic(side) {
      finalScoreCinematic = true;
      finalScoreCinematicTimer = 58;
      finalScoreSide = side;
      finalScoreTrailSnapshot = ballTrail.slice(0, 8).map((trail) => ({ ...trail }));
      finalScoreBallSnapshot = {
        x: ballX,
        y: ballY,
        vx,
        vy,
        owner: ballOwner
      };
      winner = side === "LEFT" ? "LEFT" : "RIGHT";
      roundFrozen = true;
      countdownActive = false;
      countdownPhaseIndex = -1;
      countdownFrame = 0;
      vx = 0;
      vy = 0;
      shakeFrames = 0;
      impactFreezeFrames = 0;
      scoreFlashFrames = 40;
      breachFlashFrames = 52;
      breachSide = side === "LEFT" ? -1 : 1;
      glitchPulse = Math.max(glitchPulse, 34);
      cameraKickX = side === "LEFT" ? -18 : 18;
      cameraKickY = -4;
      cameraZoom = 1.05;
      cameraTargetZoom = 1.12;
      // The winner's victory effect plays over the final point, which is held
      // a little longer so there is time to see it.
      const victor = side === "LEFT" ? "blue" : "red";
      const victoryId = equippedCosmetic(victor, "victory");
      if (cosmeticFx && victoryId !== "default") {
        const spawned = cosmeticFx.spawn("victory", victoryId,
          (side === "LEFT" ? leftX : rightX) + paddleW / 2, (side === "LEFT" ? leftY : rightY) + paddleH / 2, {
            rgb: ownerRgb(victor), rgb2: ownerRgb(side === "LEFT" ? "red" : "blue"),
            w: canvas.width, h: canvas.height, ph: paddleH, dir: side === "LEFT" ? 1 : -1,
            gilded: cosmeticGilded(victor, "victory")
          });
        if (spawned) finalScoreCinematicTimer = 140;
      }
      pongAudio.score(victor);
      pongAudio.critical();
      pongAudio.stopMenuMusic();
      stopRumble();
      // Local 2P shares one phone, so whoever wins, it is a win.
      haptic(twoPlayerMode && !onlineState.active || mySide(side === "LEFT" ? "left" : "right") ? "win" : "lose");
    }

    function createOrbitBall(angle, radius = 78) {
      return {
        angle,
        radius,
        x: canvas.width / 2 + Math.cos(angle) * radius,
        y: canvas.height / 2 + Math.sin(angle) * radius,
        active: true
      };
    }

    function refreshBossOrbitPositions(orbitSpeed = 0.028) {
      if (!bossData || !Array.isArray(bossData.orbitBalls)) return;
      for (const orb of bossData.orbitBalls) {
        if (!orb.active) continue;
        orb.angle += orbitSpeed;
        orb.x = bossData.centerX + Math.cos(orb.angle) * orb.radius;
        orb.y = bossData.centerY + Math.sin(orb.angle) * orb.radius;
      }
    }

    function chooseBossTarget() {
      if (!bossData) return Math.random() < 0.5 ? "left" : "right";
      const leftNeeds = bossData.leftHits < 3;
      const rightNeeds = bossData.rightHits < 3;
      if (leftNeeds && rightNeeds) return Math.random() < 0.5 ? "left" : "right";
      if (leftNeeds) return "left";
      if (rightNeeds) return "right";
      return Math.random() < 0.5 ? "left" : "right";
    }
    function chooseBossAimY(targetSide) {
      const topMargin = 64;
      const bottomMargin = canvas.height - 64;
      const targetPaddleY = targetSide === "left" ? leftY : rightY;
      const targetCenterY = targetPaddleY + paddleH / 2;
      const spread = Math.max(52, paddleH * 0.9);
      const bias = (Math.random() - 0.5) * spread * 1.7;
      return clamp(targetCenterY + bias, topMargin, bottomMargin);
    }

    function setBossEyeState(nextState, forceGlitch = false) {
      if (!bossData) return;
      const changed = bossData.eyeState !== nextState;
      bossData.eyeState = nextState;
      if (changed || forceGlitch) bossData.eyeGlitchFrames = 10;
    }

    // ── Pre-Boss cinematic: speech bubble → glitch → morph → boss ──────────
    function triggerPreBoss() {
      if (!rules.boss) return;
      if (preBossActive || bossModeActive || bossTriggeredThisRally || bossEncounteredThisMatch) return;
      if (!modeSelected || gameOver || finalScoreCinematic) return;
      ensureBossAssets();
      bossEncounteredThisMatch = true;
      stopRumble();
      haptic("eyeWake");
      if (arenaRules.id) ArenaRules.openCourt(arenaRules);   // MEMORY LEAK: the Eye's shots use the full height
      preBossActive = true;
      preBossTimer  = 0;
      preBossSnapX  = ballX;
      preBossSnapY  = ballY;
      bossTriggeredThisRally = true;
      roundFrozen = true;
      vx = 0; vy = 0;
      decoys = [];
      ballTrail = [];
      impactFreezeFrames = 0;
      pongAudio.glitch();
    }

    function updatePreBoss() {
      if (!preBossActive) return;
      preBossTimer++;
      if (preBossTimer <= PB_GLITCH && preBossTimer > PB_SPEECH) {
        if (preBossTimer % 4 === 0)
          triggerCameraKick((Math.random()-0.5)*14, (Math.random()-0.5)*8, 0.012);
        glitchPulse = Math.max(glitchPulse, 22);
      }
      if (preBossTimer >= PB_MORPH) {
        // Move ball to center so startBossFight has the right anchor
        ballX = canvas.width / 2;
        ballY = canvas.height / 2;
        preBossActive = false;
        // Reset this flag so startBossFight()'s own guard doesn't block it
        bossTriggeredThisRally = false;
        startBossFight();
      }
    }

    // Canvas pixel-art angry face inside a speech bubble
    function drawPreBossSpeechBubble(bx, by, alpha) {
      if (alpha <= 0) return;
      const PX  = 5;   // size of one pixel-art "pixel"
      const BW  = 18 * PX;  // bubble width
      const BH  = 13 * PX;  // bubble height
      const R   = 10;  // corner radius
      // Position bubble upper-right of ball
      const ox = bx + 14;
      const oy = by - BH - 18;
      ctx.save();
      ctx.globalAlpha = alpha;

      // Shadow + white background
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(ox + R, oy);
      ctx.lineTo(ox + BW - R, oy);
      ctx.quadraticCurveTo(ox + BW, oy, ox + BW, oy + R);
      ctx.lineTo(ox + BW, oy + BH - R);
      ctx.quadraticCurveTo(ox + BW, oy + BH, ox + BW - R, oy + BH);
      ctx.lineTo(ox + R, oy + BH);
      ctx.quadraticCurveTo(ox, oy + BH, ox, oy + BH - R);
      ctx.lineTo(ox, oy + R);
      ctx.quadraticCurveTo(ox, oy, ox + R, oy);
      ctx.closePath();
      ctx.fill();

      // Bubble tail → points left-down toward ball
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(ox + 4, oy + BH);
      ctx.lineTo(bx + 2, by);
      ctx.lineTo(ox + 22, oy + BH);
      ctx.fill();

      // Pixel-art angry face in black
      ctx.fillStyle = "#111";
      // Left eyebrow: steps down toward center-right
      [[1,1],[1,2],[2,2],[2,3],[3,3],[3,4],[4,4],[5,4]].forEach(([c,r]) =>
        ctx.fillRect(ox + PX + c*PX, oy + PX + r*PX, PX, PX));
      // Right eyebrow: mirror
      [[16,1],[16,2],[15,2],[15,3],[14,3],[14,4],[13,4],[12,4]].forEach(([c,r]) =>
        ctx.fillRect(ox + c*PX, oy + PX + r*PX, PX, PX));
      // Mouth: flat stern bar
      for (let c = 4; c <= 13; c++)
        ctx.fillRect(ox + c*PX, oy + 9*PX, PX, PX);

      ctx.restore();
    }

    function drawBlackHoleBossCinematic(t, cx, cy) {
      const pullEnd = PB_GLITCH;
      const morphStart = PB_GLITCH;
      const f = blackHoleState.frame + t;
      ctx.save();

      if (t <= pullEnd) {
        const p = Math.min(1, t / pullEnd);
        const ease = 1 - Math.pow(1 - p, 2.4);
        const bx = preBossSnapX + (cx - preBossSnapX) * ease + Math.sin(f * 0.22) * 8 * (1 - p);
        const by = preBossSnapY + (cy - preBossSnapY) * ease + Math.cos(f * 0.18) * 6 * (1 - p);
        const ringR = 54 + p * Math.min(canvas.width, canvas.height) * 0.22;

        ctx.strokeStyle = `rgba(177,0,211,${0.28 + p * 0.34})`;
        ctx.lineWidth = 2 + p * 3;
        ctx.shadowColor = "rgba(177,0,211,0.9)";
        ctx.shadowBlur = 22 + p * 28;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;

        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + f * 0.045;
          const r1 = 38 + p * 38;
          const r2 = ringR * (0.8 + Math.random() * 0.22);
          ctx.strokeStyle = i % 2 ? `rgba(225,120,255,${0.12 + p * 0.16})` : `rgba(177,0,211,${0.14 + p * 0.18})`;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
          ctx.stroke();
        }

        ctx.globalAlpha = 1 - p * 0.35;
        ctx.beginPath();
        ctx.arc(bx, by, BALL_R + 2 + p * 3, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(177,0,211,0.95)";
        ctx.shadowBlur = 28;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      } else {
        const p = Math.min(1, (t - morphStart) / (PB_MORPH - morphStart));
        const eject = Math.sin(Math.min(1, p * 1.15) * Math.PI);
        const eyeScale = 1.1 + p * 4.8 + eject * 0.45;
        const burstR = 70 + p * Math.min(canvas.width, canvas.height) * 0.26;

        ctx.fillStyle = `rgba(0,0,0,${0.58 + p * 0.22})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 56 + p * 36, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255,255,255,${0.22 * (1 - p) + 0.10})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, burstR, 0, Math.PI * 2);
        ctx.stroke();

        if (EyeLook) {
          // The rip he comes through opens over the hole (glitchpong-eye.js).
          EyeLook.drawRip(ctx, { x: cx, y: cy, length: 0.6 * (1 - Math.pow(1 - p, 2)), frames: t, calm: calmFlashes });
        } else if (bossEyeNeutralReady) {
          const ew = BALL_R * 2 * eyeScale * 2.25;
          const eh = ew * 0.52;
          ctx.globalAlpha = Math.min(1, p * 1.8);
          ctx.shadowColor = `rgba(177,0,211,${0.65 + p * 0.35})`;
          ctx.shadowBlur = 44 + p * 34;
          ctx.drawImage(bossEyeNeutralImage, cx - ew / 2, cy - eh / 2, ew, eh);
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        }
      }

      ctx.restore();
    }

    function drawPreBoss() {
      if (!preBossActive) return;
      const t   = preBossTimer;
      const cx  = canvas.width  / 2;
      const cy  = canvas.height / 2;
      ctx.save();

      if (currentArenaId === "blackhole") {
        drawBlackHoleBossCinematic(t, cx, cy);
        ctx.restore();
        return;
      }

      /* ── Phase 1: Ball frozen + speech bubble (0 → PB_SPEECH) ── */
      if (t <= PB_SPEECH) {
        const p = t / PB_SPEECH;
        // Ball glow at frozen position
        ctx.beginPath();
        ctx.arc(preBossSnapX, preBossSnapY, BALL_R + 2, 0, Math.PI * 2);
        ctx.fillStyle = "#67efff";
        ctx.shadowColor = "rgba(103,239,255,0.9)";
        ctx.shadowBlur = 22;
        ctx.fill();
        ctx.shadowBlur = 0;
        // Speech bubble fades in fast, stays
        drawPreBossSpeechBubble(preBossSnapX, preBossSnapY, Math.min(1, p * 3));
      }

      /* ── Phase 2: Ball glitches to center (PB_SPEECH → PB_GLITCH) ── */
      else if (t <= PB_GLITCH) {
        const p  = (t - PB_SPEECH) / (PB_GLITCH - PB_SPEECH);
        const bx = preBossSnapX + (cx - preBossSnapX) * p + (Math.random()-0.5)*30*(1-p);
        const by = preBossSnapY + (cy - preBossSnapY) * p + (Math.random()-0.5)*30*(1-p);
        // RGB split ghost
        const off = 5 * (1-p);
        ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.arc(bx-off, by, BALL_R+2, 0, Math.PI*2);
        ctx.fillStyle = "rgba(255,0,100,0.9)"; ctx.fill();
        ctx.beginPath(); ctx.arc(bx+off, by, BALL_R+2, 0, Math.PI*2);
        ctx.fillStyle = "rgba(0,255,255,0.9)"; ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(bx, by, BALL_R+2, 0, Math.PI*2);
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = 28;
        ctx.fill(); ctx.shadowBlur = 0;
        // Bubble fades out quickly as ball leaves
        drawPreBossSpeechBubble(preBossSnapX, preBossSnapY, Math.max(0, 1 - p*3));
      }

      /* ── Phase 3: Ball splits into a rip across centre court (PB_GLITCH → PB_MORPH).
            His lids force it open once the fight begins (glitchpong-eye.js). ── */
      else {
        const p = (t - PB_GLITCH) / (PB_MORPH - PB_GLITCH);
        const ballAlpha = Math.max(0, 1 - p * 2.2);
        const eyeAlpha  = Math.min(1, (p - 0.1) * 1.6);
        const eyeScale  = 1 + p * 4.5;

        // Expanding red corona
        ctx.beginPath();
        ctx.arc(cx, cy, BALL_R * eyeScale * 1.4, 0, Math.PI*2);
        if (EyeLook) {
          // Soft at the edge: there is no art in front of it any more.
          const corona = ctx.createRadialGradient(cx, cy, 0, cx, cy, BALL_R * eyeScale * 1.4);
          corona.addColorStop(0, `rgba(200,30,30,${0.3 * p})`);
          corona.addColorStop(1, "rgba(200,30,30,0)");
          ctx.fillStyle = corona;
        } else {
          ctx.fillStyle = `rgba(200,30,30,${0.18 * p})`;
        }
        ctx.fill();

        if (EyeLook) {
          // The fight's alarm picks the rip up at this length.
          EyeLook.drawRip(ctx, { x: cx, y: cy, length: 0.6 * (1 - Math.pow(1 - p, 2)), frames: t, calm: calmFlashes });
        } else if (bossEyeNeutralReady && eyeAlpha > 0) {
          // No glitchpong-eye.js on this page: his art fades in, as it used to.
          const ew = BALL_R * 2 * eyeScale * 2.2;
          const eh = ew * 0.52;
          ctx.globalAlpha = eyeAlpha;
          ctx.shadowColor = `rgba(255,30,30,${eyeAlpha})`;
          ctx.shadowBlur  = 50 * eyeAlpha;
          ctx.drawImage(bossEyeNeutralImage, cx - ew/2, cy - eh/2, ew, eh);
          ctx.shadowBlur  = 0;
          ctx.globalAlpha = 1;
        }

        // Ball fades out at center
        if (ballAlpha > 0) {
          ctx.globalAlpha = ballAlpha;
          ctx.beginPath(); ctx.arc(cx, cy, BALL_R+2, 0, Math.PI*2);
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = 24;
          ctx.fill(); ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    function startBossFight() {
      if (bossModeActive || bossTriggeredThisRally || !modeSelected || gameOver || finalScoreCinematic) return;
      bossModeActive = true;
      bossTriggeredThisRally = true;
      bossPhase = BOSS_PHASES.ALARM;
      bossPhaseTimer = 96;
      bossOutcome = null;
      roundFrozen = true;
      countdownActive = false;
      countdownPhaseIndex = -1;
      countdownFrame = 0;
      arenaPowerup = null;
      decoys = [];
      pulseFrames = 0;
      speedMultiplier = 1;
      vx = 0;
      vy = 0;
      impactFreezeFrames = 0;
      shakeFrames = 0;
      glitchPulse = Math.max(glitchPulse, 26);
      triggerCameraKick((Math.random() - 0.5) * 10, -4, 0.04);

      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const orbitBalls = [];
      for (let i = 0; i < 6; i++) {
        orbitBalls.push(createOrbitBall((Math.PI * 2 * i) / 6));
      }

      bossData = {
        introBallX: ballX,
        introBallY: ballY,
        centerX,
        centerY,
        eyeState: "neutral",
        eyeGlitchFrames: 12,
        // Use wall-clock time so lower mobile frame rates do not stretch a
        // natural blink into several seconds or postpone it past the fight.
        blinkUntil: 0,
        nextBlinkAt: performance.now() + 700 + Math.random() * 900,
        leftHits: 0,
        rightHits: 0,
        successfulReturns: 0,
        throwsResolved: 0,
        orbitBalls,
        projectile: null,
        currentTarget: null,
        currentAimY: centerY,
        currentOrbitIndex: -1,
        failedSide: null,
        hitFlash: 0,
        alarmFlash: 0,
        outroBallGrow: 0
      };

      ballTrail = [{ x: ballX, y: ballY }];
      pongAudio.critical();
      pongAudio.glitch();
    }

    function finishBossFightWithScore() {
      if (!bossModeActive || !bossOutcome) return;
      const awardSide = bossOutcome && bossOutcome.awardSide ? bossOutcome.awardSide : "right";
      // God mode: the Eye can't take points off the left side either.
      if (bossOutcome.type === "fail" && awardSide === "right" && adminGod()) bossOutcome = Object.assign({}, bossOutcome, { type: "success" });

      const freezeAtCenter = () => {
        ballX = canvas.width / 2;
        ballY = canvas.height / 2;
        vx = 0;
        vy = 0;
        ballOwner = "neutral";
        ballTrail = [];
        decoys = [];
        arenaPowerup = null;
        pulseFrames = 0;
        speedMultiplier = 1;
        heat = 0;
        rallyHits = 0;
        combo = 0;
        comboTimer = 0;
        pongAudio.setIntensity(0);
        arenaRoundReset();
      };

      if (bossOutcome.type === "fail") {
        if (awardSide === "left") {
          leftScore += 2;
          if (leftScore >= WIN_SCORE) {
            leftScore = Math.max(leftScore, WIN_SCORE);
            bossModeActive = false;
            bossData = null;
            bossOutcome = null;
            startFinalScoreCinematic("LEFT");
            return;
          }
        } else {
          rightScore += 2;
          if (rightScore >= WIN_SCORE) {
            rightScore = Math.max(rightScore, WIN_SCORE);
            bossModeActive = false;
            bossData = null;
            bossOutcome = null;
            startFinalScoreCinematic("RIGHT");
            return;
          }
        }

        freezeAtCenter();
        bossModeActive = false;
        bossData = null;
        bossOutcome = null;
        scoreFlashFrames = Math.max(scoreFlashFrames, 20);
        breachFlashFrames = Math.max(breachFlashFrames, 22);
        breachSide = awardSide === "left" ? -1 : 1;
        pongAudio.score();
        startRoundCountdown();
        return;
      }

      if (bossOutcome.type === "success") {
        // A full six-fireball defense is a draw: it ends the boss phase without
        // changing either score. The reward is survival/X P, not free points.
        awardXP(GlitchProgression.XP_REWARDS.bossSurvival, "bossSurvival", canvas.width / 2, canvas.height * 0.3);
        if (!aiVsAiMode) GlitchProgression.trackBossSurvival();
        matchEyeSurvivals += 1;
        haptic("eyeSurvived");
        if (achievementsCount()) GlitchAchievements.check();
        // Emergency Restore perk: boss survival refreshes Dash
        if (GlitchProgression.hasPerk("emergency")) {
          leftDashCooldown  = 0;
          rightDashCooldown = 0;
        }

        freezeAtCenter();
        bossModeActive = false;
        bossData = null;
        bossOutcome = null;
        scoreFlashFrames = Math.max(scoreFlashFrames, 16);
        breachFlashFrames = Math.max(breachFlashFrames, 18);
        clearGlitchWalls();
        breachSide = 0;
        pongAudio.score();
        startRoundCountdown();
      }
    }

    function updateBossFight() {
      if (!bossModeActive || !bossData) return;

      const heatRatio = getHeatRatio();
      bossData.alarmFlash += 0.14;
      if (bossData.hitFlash > 0) bossData.hitFlash -= 1;
      if (bossData.eyeGlitchFrames > 0) bossData.eyeGlitchFrames -= 1;
      if (bossPhase !== BOSS_PHASES.ALARM) {
        const blinkNow = performance.now();
        if (blinkNow >= bossData.nextBlinkAt) {
          // Blink even if the PNG has not decoded; drawBossFight has a
          // procedural closed-eye fallback that guarantees visible motion.
          bossData.blinkUntil = blinkNow + 140 + Math.random() * 180;
          bossData.nextBlinkAt = bossData.blinkUntil + 1500 + Math.random() * 2300;
        }
      }
      refreshBossOrbitPositions(bossPhase === BOSS_PHASES.THROW ? 0.05 : 0.03);

      if (bossPhase === BOSS_PHASES.ALARM) {
        bossPhaseTimer -= 1;
        scoreFlashFrames = Math.max(scoreFlashFrames, 1);
        breachFlashFrames = Math.max(breachFlashFrames, 2);
        breachSide = Math.sin(bossData.alarmFlash) >= 0 ? -1 : 1;
        triggerCameraKick((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6, 0.002);
        if (bossPhaseTimer % 24 === 0) pongAudio.critical();
        if (bossPhaseTimer <= 0) {
          bossPhase = BOSS_PHASES.CENTER_GLITCH;
          bossPhaseTimer = 28;
          pongAudio.glitch();
        }
        return;
      }

      if (bossPhase === BOSS_PHASES.CENTER_GLITCH) {
        bossPhaseTimer -= 1;
        const t = 1 - Math.max(0, bossPhaseTimer) / 28;
        const snap = bossPhaseTimer % 3 === 0 ? 1 : 0;
        ballX += (bossData.centerX - ballX) * (0.16 + t * 0.32);
        ballY += (bossData.centerY - ballY) * (0.16 + t * 0.32);
        if (snap) {
          ballX += (Math.random() - 0.5) * (10 + heatRatio * 6);
          ballY += (Math.random() - 0.5) * (8 + heatRatio * 4);
        }
        glitchPulse = Math.max(glitchPulse, 18);
        if (bossPhaseTimer <= 0) {
          ballX = bossData.centerX;
          ballY = bossData.centerY;
          bossPhase = BOSS_PHASES.MATERIALIZE;
          bossPhaseTimer = 26;
          pongAudio.glitch();
        }
        return;
      }

      if (bossPhase === BOSS_PHASES.MATERIALIZE) {
        bossPhaseTimer -= 1;
        ballX = bossData.centerX;
        ballY = bossData.centerY;
        glitchPulse = Math.max(glitchPulse, 12);
        if (bossPhaseTimer <= 0) {
          bossPhase = BOSS_PHASES.AIM;
          bossPhaseTimer = 36;
          bossData.currentTarget = chooseBossTarget();
          bossData.currentAimY = chooseBossAimY(bossData.currentTarget);
          setBossEyeState("neutral", true);
        }
        return;
      }

      if (bossPhase === BOSS_PHASES.AIM) {
        bossPhaseTimer -= 1;
        if (bossPhaseTimer > 16) {
          setBossEyeState("neutral");
        } else {
          setBossEyeState(bossData.currentTarget);
        }
        if (bossPhaseTimer <= 0) {
          let orbitIndex = bossData.orbitBalls.findIndex((orb) => orb.active);
          if (orbitIndex < 0) {
            bossData.orbitBalls = [];
            for (let i = 0; i < 6; i++) bossData.orbitBalls.push(createOrbitBall((Math.PI * 2 * i) / 6));
            orbitIndex = 0;
          }
          const source = bossData.orbitBalls[orbitIndex];
          source.active = false;
          // Scaled as a whole (not just horizontally) so the shot keeps its aimed line.
          const speed = (9.2 + heatRatio * 2.4) * courtSpeedScale();
          const towardLeft = bossData.currentTarget === "left";
          const targetX = towardLeft ? leftX + paddleW : rightX;
          // Each throw has an intentional, but non-perfect, random line. It is
          // still aimed at the selected side so a player can react to it.
          const targetY = clamp(
            chooseBossAimY(bossData.currentTarget) + (Math.random() - 0.5) * (90 + heatRatio * 70),
            42, canvas.height - 42
          );
          bossData.currentAimY = targetY;
          const aimAngle = Math.atan2(targetY - source.y, targetX - source.x);
          const randomThrowOffset = (Math.random() - 0.5) * (0.34 + heatRatio * 0.24);
          const angle = aimAngle + randomThrowOffset;
          bossData.projectile = {
            x: source.x,
            y: source.y,
            r: 11,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            target: bossData.currentTarget,
            targetY,
            jukeCooldown: 18 + Math.floor(Math.random() * 28),
            jukesRemaining: 1 + (Math.random() < 0.28 + heatRatio * 0.34 ? 1 : 0)
          };
          bossData.currentOrbitIndex = orbitIndex;
          bossPhase = BOSS_PHASES.THROW;
          bossPhaseTimer = 0;
          pongAudio.critical();
          if (mySide(bossData.currentTarget)) haptic("eyeShot");
        }
        return;
      }

      if (bossPhase === BOSS_PHASES.THROW) {
        const projectile = bossData.projectile;
        if (!projectile) {
          bossPhase = BOSS_PHASES.AIM;
          bossPhaseTimer = 24;
          bossData.currentTarget = chooseBossTarget();
          return;
        }

        projectile.x += projectile.vx;
        projectile.y += projectile.vy;

        // Sentient-ball-style juke: a brief, readable mid-flight direction
        // change. It only alters the fireball's vertical path and never changes
        // hitboxes or paddle logic.
        if (projectile.jukesRemaining > 0) {
          projectile.jukeCooldown -= 1;
          const inJukeZone = projectile.x > canvas.width * 0.22 && projectile.x < canvas.width * 0.78;
          if (projectile.jukeCooldown <= 0 && inJukeZone) {
            const speed = Math.hypot(projectile.vx, projectile.vy);
            const horizontalSign = Math.sign(projectile.vx) || (projectile.target === "left" ? -1 : 1);
            const verticalAngle = Math.atan2(projectile.vy, projectile.vx) + (Math.random() < 0.5 ? -1 : 1) * (0.22 + Math.random() * 0.26);
            projectile.vx = Math.abs(Math.cos(verticalAngle) * speed) * horizontalSign;
            projectile.vy = Math.sin(verticalAngle) * speed;
            projectile.jukesRemaining -= 1;
            projectile.jukeCooldown = 9999;
            glitchPulse = Math.max(glitchPulse, 14);
            triggerCameraKick((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, 0.006);
            pongAudio.juke();
          }
        }

        if (projectile.y <= 10 || projectile.y >= canvas.height - 10) {
          projectile.vy *= -1;
          projectile.y = clamp(projectile.y, 10, canvas.height - 10);
          pongAudio.wallBounce();
          glitchPulse = Math.max(glitchPulse, 10);
        }

        const leftShieldPad = powerState.blue.shieldTimer > 0 ? 18 : 0;
        const rightShieldPad = powerState.red.shieldTimer > 0 ? 18 : 0;

        if (projectile.target === "left" &&
            projectile.x - projectile.r <= leftX + paddleW &&
            projectile.y >= leftY - leftShieldPad &&
            projectile.y <= leftY + paddleH + leftShieldPad &&
            projectile.vx < 0) {
          bossData.leftHits += 1;
          bossData.successfulReturns += 1;
          bossData.throwsResolved += 1;
          bossData.projectile = null;
          setBossEyeState("neutral", true);
          bossData.hitFlash = 12;
          glitchPulse = Math.max(glitchPulse, 20);
          triggerCameraKick(10, (Math.random() - 0.5) * 8, 0.016);
          impactFreezeFrames = Math.max(impactFreezeFrames, 1);
          pongAudio.paddleHit();
          haptic(mySide("left") ? "eyeBlock" : "rival", 1);
          pongAudio.glitch();
          if (bossData.currentOrbitIndex >= 0 && bossData.currentOrbitIndex < bossData.orbitBalls.length) {
            bossData.orbitBalls.splice(bossData.currentOrbitIndex, 1);
          }
          if (bossData.successfulReturns >= 6) {
            bossOutcome = { type: "success" };
            bossPhase = BOSS_PHASES.OUTRO;
            bossPhaseTimer = 46;
          } else {
            bossPhase = BOSS_PHASES.RESOLVE;
            bossPhaseTimer = 18;
          }
          return;
        }

        if (projectile.target === "right" &&
            projectile.x + projectile.r >= rightX &&
            projectile.y >= rightY - rightShieldPad &&
            projectile.y <= rightY + paddleH + rightShieldPad &&
            projectile.vx > 0) {
          bossData.rightHits += 1;
          bossData.successfulReturns += 1;
          bossData.throwsResolved += 1;
          bossData.projectile = null;
          setBossEyeState("neutral", true);
          bossData.hitFlash = 12;
          glitchPulse = Math.max(glitchPulse, 20);
          triggerCameraKick(-10, (Math.random() - 0.5) * 8, 0.016);
          impactFreezeFrames = Math.max(impactFreezeFrames, 1);
          pongAudio.paddleHit();
          haptic(mySide("right") ? "eyeBlock" : "rival", 1);
          pongAudio.glitch();
          if (bossData.currentOrbitIndex >= 0 && bossData.currentOrbitIndex < bossData.orbitBalls.length) {
            bossData.orbitBalls.splice(bossData.currentOrbitIndex, 1);
          }
          if (bossData.successfulReturns >= 6) {
            bossOutcome = { type: "success" };
            bossPhase = BOSS_PHASES.OUTRO;
            bossPhaseTimer = 46;
          } else {
            bossPhase = BOSS_PHASES.RESOLVE;
            bossPhaseTimer = 18;
          }
          return;
        }

        if (projectile.x < -projectile.r * 2) {
          bossData.throwsResolved += 1;
          bossOutcome = { type: "fail", failedSide: "left", awardSide: "right" };
          bossPhase = BOSS_PHASES.OUTRO;
          bossPhaseTimer = 46;
          pongAudio.score();
          haptic(mySide("left") ? "eyeHit" : "scored");
          pongAudio.glitch();
          return;
        }

        if (projectile.x > canvas.width + projectile.r * 2) {
          bossData.throwsResolved += 1;
          bossOutcome = { type: "fail", failedSide: "right", awardSide: "left" };
          bossPhase = BOSS_PHASES.OUTRO;
          bossPhaseTimer = 46;
          pongAudio.score();
          haptic(mySide("right") ? "eyeHit" : "scored");
          pongAudio.glitch();
          return;
        }

        return;
      }

      if (bossPhase === BOSS_PHASES.RESOLVE) {
        bossPhaseTimer -= 1;
        if (bossPhaseTimer <= 0) {
          bossData.currentTarget = chooseBossTarget();
          setBossEyeState("neutral", true);
          bossPhase = BOSS_PHASES.AIM;
          bossPhaseTimer = 34;
        }
        return;
      }

      if (bossPhase === BOSS_PHASES.OUTRO) {
        bossPhaseTimer -= 1;
        bossData.outroBallGrow = Math.min(1, bossData.outroBallGrow + 0.08);
        setBossEyeState("neutral", true);
        if (bossPhaseTimer <= 0) {
          finishBossFightWithScore();
        }
      }
    }

    // ── How the Eye looks ─────────────────────────────────────────────────────
    // From here to the end of drawBossFight is drawing. It reads the fight above
    // and changes none of it. His pupil only goes to a side when
    // bossData.eyeState says so, which is when his old art used to turn, so the
    // tell is the one it always was. The look itself is in glitchpong-eye.js.
    function updateEyeLook() {
      if (!EyeLook || !bossModeActive || !bossData) return;
      if (eyeLookFor !== bossData) { eyeLook = EyeLook.create(); eyeLookFor = bossData; }
      const side = bossData.eyeState;
      const paddleMid = (side === "left" ? leftY : rightY) + paddleH / 2;
      const shot = bossData.projectile;
      const beat = mapAccent.beat;   // he breathes with the song, as the courts do
      EyeLook.step(eyeLook, {
        phase: bossPhase,
        timer: bossPhaseTimer,
        look: side,
        aimY: (paddleMid - bossData.centerY) / (canvas.height / 2),
        shot: shot ? { x: (shot.x - bossData.centerX) / (canvas.width / 2), y: (shot.y - bossData.centerY) / (canvas.height / 2) } : null,
        returns: bossData.successfulReturns,
        leftHits: bossData.leftHits,
        rightHits: bossData.rightHits,
        outcome: bossOutcome ? bossOutcome.type : null,
        failedSide: bossOutcome ? bossOutcome.failedSide : null,
        blinking: performance.now() < bossData.blinkUntil,
        beat,
        calm: calmFlashes,
        fx: Math.min(1, rules.fx)
      });
      if (eyeLook.arrived) {
        // His lids burst open.
        haptic("eyeArrive");
        if (!calmFlashes) triggerCameraKick(0, -6, 0.05);
      }
    }

    // ── How the Eye sounds ────────────────────────────────────────────────
    // The same rule as his look: this reads the fight and changes none of it.
    // The charge is asked for on the frame bossData.eyeState first names a side,
    // so the tell a player hears is the tell a player sees. The sound itself,
    // and his lines, are in glitchpong-eye-sound.js.
    function updateEyeSound() {
      if (!EyeSound || !bossModeActive || !bossData) return;
      if (eyeVoiceFor !== bossData) { eyeVoice = EyeSound.create(); eyeVoiceFor = bossData; }
      const cues = EyeSound.step(eyeVoice, {
        phase: bossPhase,
        timer: bossPhaseTimer,
        look: bossData.eyeState,
        shot: bossData.projectile,
        returns: bossData.successfulReturns,
        leftHits: bossData.leftHits,
        outcome: bossOutcome ? bossOutcome.type : null,
        failedSide: bossOutcome ? bossOutcome.failedSide : null
      }, {
        survived: GlitchProgression.data.bossSurvivals,
        lost: eyeLostRun,
        left: mySide("left"),
        right: mySide("right")
      });
      for (const cue of cues) {
        if (cue.cue === "say") { eyeSaid.text = cue.line.text; eyeSaid.frames = 0; }
        else if (cue.cue === "fail") eyeLostRun += 1;
        else if (cue.cue === "leave") eyeLostRun = 0;
      }
      pongAudio.eye(cues, eyeVoice);
    }

    // His words, and the end of his sound. Both outlast the fight by a moment,
    // so this runs every time the court is drawn, not only while he is out.
    function drawEyeWords() {
      if (!EyeSound) return;
      if (eyeVoiceFor && (!bossModeActive || eyeVoiceFor !== bossData)) {
        eyeVoice = null;
        eyeVoiceFor = null;
        pongAudio.eyeGone();
      }
      // Paused: his drone waits with the game, and so do his words.
      const waiting = isPaused || adminFrozen();
      if (waiting && eyeVoice) pongAudio.eye([], { level: 0, rage: eyeVoice.rage, here: eyeVoice.here });
      if (eyeSaid.frames < 0) return;
      EyeSound.drawCaption(ctx, canvas.width, canvas.height, eyeSaid.text, eyeSaid.frames, { calm: calmFlashes });
      if (!waiting) eyeSaid.frames = eyeSaid.frames + 1 < EyeSound.TUNING.captionFrames ? eyeSaid.frames + 1 : -1;
    }

    function drawBossFight() {
      if (!bossModeActive || !bossData) return;
      const W = canvas.width, H = canvas.height;
      const look = EyeLook && eyeLookFor === bossData ? eyeLook : null;
      const alarm = bossPhase === BOSS_PHASES.ALARM;
      const alarmStrength = alarm
        ? (0.18 + (Math.sin(bossData.alarmFlash) * 0.5 + 0.5) * 0.18)
        : 0.08;

      ctx.save();
      if (look && alarm) {
        // The alarm closes in from the edges: the rip in the middle is the thing to watch.
        ctx.fillStyle = "rgba(255,24,44,0.08)";
        ctx.fillRect(0, 0, W, H);
        EyeLook.drawAlarm(ctx, W, H, alarmStrength * 1.5);
      } else {
        ctx.fillStyle = `rgba(255,24,44,${alarmStrength})`;
        ctx.fillRect(0, 0, W, H);
      }

      for (let i = 0; i < 5; i++) {
        const y = 50 + ((performance.now() * 0.05 + i * 61) % Math.max(60, H - 100));
        ctx.fillStyle = `rgba(255,90,110,${0.05 + alarmStrength * 0.18})`;
        ctx.fillRect(0, y, W, 2);
      }

      if (alarm || bossPhase === BOSS_PHASES.CENTER_GLITCH) {
        ctx.fillStyle = "rgba(255,180,180,0.92)";
        ctx.font = "bold 28px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const warning = alarm ? "SYSTEM CORRUPTED" : "CORRUPTION BREACH";
        ctx.fillText(warning, W / 2, H * 0.18);
        ctx.font = "bold 14px monospace";
        ctx.fillStyle = "rgba(255,240,240,0.82)";
        ctx.fillText("MAX HEAT // CORE ENTITY DETECTED", W / 2, H * 0.18 + 32);
      }

      if (look) {
        if (!eyeArt.lids && !eyeArt.tried && bossEyeNeutralReady) {
          eyeArt.tried = true;
          eyeArt.lids = EyeLook.lids(bossEyeNeutralImage);
        }
        eyeArt.shut = bossEyeNeutralBlinkReady ? bossEyeNeutralBlinkImage : null;
        const at = { x: bossData.centerX, y: bossData.centerY, quality: getVisualQualityScale(), calm: calmFlashes };
        const beaten = bossPhase === BOSS_PHASES.OUTRO && bossOutcome && bossOutcome.type === "fail";
        EyeLook.draw(ctx, look, eyeArt, Object.assign({
          ghost: bossData.eyeGlitchFrames > 0,
          // A shot got through: he shrinks away, as he always has.
          shrink: beaten ? 1 - Math.min(0.68, bossData.outroBallGrow * 0.68) : 1
        }, at));
        EyeLook.drawOrbs(ctx, look, bossData.orbitBalls, Object.assign({
          // The one he throws next is the first he still holds (see the AIM phase above).
          next: bossPhase === BOSS_PHASES.AIM ? bossData.orbitBalls.findIndex((orb) => orb.active) : -1,
          hit: bossData.hitFlash > 0
        }, at));
        EyeLook.drawShock(ctx, at.x, at.y, look.shock, Math.hypot(W, H) * 0.62, { width: W, height: H, calm: calmFlashes, fx: Math.min(1, rules.fx) });
        EyeLook.drawNameCard(ctx, W, H, look.card, { calm: calmFlashes });
      } else {
        // No glitchpong-eye.js on this page: his art as it is, and what he holds.
        for (const orb of bossData.orbitBalls) {
          if (!orb.active) continue;
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, 8, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255,0.8)";
          ctx.fill();
        }
        if (bossEyeNeutralReady && !alarm) ctx.drawImage(bossEyeNeutralImage, bossData.centerX - 131, bossData.centerY - 131, 262, 262);
      }

      if (bossData.projectile) {
        const traceBoost = GlitchProgression.hasPerk("bosstrace") ? 1 : 0;
        ctx.beginPath();
        ctx.arc(bossData.projectile.x, bossData.projectile.y, bossData.projectile.r * (1 + traceBoost * 0.3), 0, Math.PI * 2);
        ctx.fillStyle = traceBoost ? "rgba(255,220,80,0.98)" : "rgba(255,255,255,0.96)";
        ctx.shadowColor = traceBoost ? "rgba(255,200,0,0.95)" : "rgba(255,64,64,0.86)";
        ctx.shadowBlur = 18 + traceBoost * 20;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      if (look) {
        // Three pips a side: one fills each time that side blocks a shot.
        EyeLook.drawPips(ctx, W, H, {
          left: bossData.leftHits, right: bossData.rightHits,
          leftRgb: ownerRgb("blue"), rightRgb: ownerRgb("red"),
          popL: look.popL, popR: look.popR
        });
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.88)";
        ctx.font = "bold 14px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`BOSS RETURNS // BLUE ${bossData.leftHits}/3 // RED ${bossData.rightHits}/3`, W / 2, H - 30);
      }
      ctx.restore();
    }

    // Equipped cosmetics for a paddle side. Locked or unknown items fall back
    // to the default look, so a progression reset never leaves a stale skin.
    function equippedCosmetic(owner, slot) {
      if (typeof GlitchCosmetics === "undefined") return "default";
      return GlitchCosmetics.getEquipped(owner, slot, GlitchProgression.data);
    }

    // Whether to draw the gold mastery trim on what this side wears in `slot`.
    function cosmeticGilded(owner, slot) {
      if (typeof GlitchCosmetics === "undefined" || (owner !== "blue" && owner !== "red")) return false;
      return GlitchCosmetics.isGilded(owner, slot, GlitchProgression.data);
    }

    function drawPaddle(x, y, img, isReady, glowColor, fillColor, owner) {
      const skinId = owner ? equippedCosmetic(owner, "paddle") : "default";
      if (typeof GlitchCosmetics !== "undefined") {
        GlitchCosmetics.drawPaddleSkin(ctx, skinId, x, y, paddleW, paddleH, {
          rgb: ownerRgb(owner || "blue"),
          hex: fillColor,
          t: performance.now() / 1000,
          heat: getHeatRatio(),
          pulse: glitchPulse,
          quality: getVisualQualityScale(),
          img,
          imgReady: isReady,
          ballY,
          hitFlash: owner ? Math.max(0, 1 - (performance.now() - cosmeticHitAt[owner]) / 350) : 0,
          hits: owner ? cosmeticWatch.hits[owner] : 0,
          cracks: owner === "blue" ? rightScore : owner === "red" ? leftScore : 0,
          gilded: cosmeticGilded(owner, "paddle")
        });
        return;
      }
      ctx.save();
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 30 + Math.max(0, glitchPulse * 0.35);

      ctx.fillStyle = fillColor;
      ctx.fillRect(x, y, paddleW, paddleH);

      if (isReady) {
        // Preserve the paddle texture while tinting it to the selected cosmetic.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, paddleW, paddleH);
        ctx.clip();
        ctx.globalAlpha = 0.24;
        ctx.drawImage(img, x, y, paddleW, paddleH);
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.56;
        ctx.fillStyle = fillColor;
        ctx.fillRect(x, y, paddleW, paddleH);
        ctx.restore();
      }

      ctx.strokeStyle = glowColor;
      ctx.globalAlpha = 0.82;
      ctx.lineWidth = 1.75;
      ctx.strokeRect(x + 0.5, y + 0.5, paddleW - 1, paddleH - 1);
      ctx.restore();
    }

    // Ball trail in the style equipped by the side that owns the ball. A
    // neutral (unhit) ball always uses the default Ghost Echo trail.
    function drawBallTrailFX(heatRatio) {
      const trailId = ballOwner === "neutral" ? "default" : equippedCosmetic(ballOwner, "trail");
      const rgb = ballOwner === "neutral" ? null : ownerRgb(ballOwner);
      if (typeof GlitchCosmetics !== "undefined") {
        GlitchCosmetics.drawBallTrail(ctx, trailId, ballTrail, {
          r: BALL_R,
          heat: heatRatio,
          rgb,
          charge: colorCharge,
          t: performance.now() / 1000,
          quality: getVisualQualityScale(),
          speed: Math.hypot(vx, vy),
          rally: Math.max(rallyHits, cosmeticWatch.rally),
          gilded: cosmeticGilded(ballOwner, "trail")
        });
        return;
      }
      const trailScale = Math.min(3, 1 + (colorCharge - 1) * 0.45);
      for (let i = ballTrail.length - 1; i >= 0; i--) {
        const t = ballTrail[i];
        const progress = (ballTrail.length - i) / (ballTrail.length + 1);
        ctx.beginPath();
        ctx.arc(t.x, t.y, (BALL_R + heatRatio * 0.8) * (1 - progress * 0.25), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${(0.05 + progress * 0.15) * (1 + heatRatio * 0.35) * trailScale})`;
        ctx.fill();
      }
    }

    // ── Equipped ball skin, dash style and one-shot effects ─────────────────
    // Ball, decoys and effects are all purely visual: the hitbox stays the
    // plain BALL_R circle. Split decoys always wear the same skin as the real
    // ball so the cosmetic can never give the real one away.

    function drawSkinnedBall(x, y, r, glowBlur, glowAlpha) {
      if (typeof GlitchCosmetics === "undefined") {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = ownerHex(ballOwner);
        ctx.shadowColor = ownerColor(ballOwner, glowAlpha);
        ctx.shadowBlur = glowBlur;
        ctx.fill();
        ctx.shadowBlur = 0;
        return;
      }
      const skin = ballOwner === "neutral" ? "default" : equippedCosmetic(ballOwner, "ball");
      GlitchCosmetics.drawBallSkin(ctx, skin, x, y, r, {
        rgb: ownerRgb(ballOwner), hex: ownerHex(ballOwner), glowBlur, glowAlpha,
        t: performance.now() / 1000, vx, vy, quality: getVisualQualityScale(),
        heat: getHeatRatio(), face: cosmeticWatch.face, gilded: cosmeticGilded(ballOwner, "ball")
      });
    }

    function spawnCosmeticFx(owner, slot, x, y, extra) {
      if (!cosmeticFx || owner === "neutral" || !owner) return;
      const id = equippedCosmetic(owner, slot);
      if (id === "default") return;
      cosmeticFx.spawn(slot, id, x, y, Object.assign({
        rgb: ownerRgb(owner), r: BALL_R, w: canvas.width, h: canvas.height,
        rally: Math.max(rallyHits, cosmeticWatch.rally), gilded: cosmeticGilded(owner, slot)
      }, extra));
    }

    // Start of a match: roll Shuffle Loadout, clear last match's effects and
    // counters, and start the clock for the name cards.
    function beginCosmeticMatch() {
      if (typeof GlitchCosmetics !== "undefined") GlitchCosmetics.rollShuffle(GlitchProgression.data);
      if (cosmeticFx) cosmeticFx.clear();
      cosmeticWatch.hits.blue = 0;
      cosmeticWatch.hits.red = 0;
      cosmeticWatch.rally = 0;
      cosmeticWatch.left = null;
      cosmeticWatch.scoredAt.blue = cosmeticWatch.scoredAt.red = -1e9;
      cosmeticWatch.introAt = performance.now();
    }

    // A win that counts: one step toward the gold trim on everything the winner
    // wore, and the set achievement if they wore a full set. Returns the items
    // that just reached mastery, for the match summary.
    function creditCosmeticWin(owner) {
      if (typeof GlitchCosmetics === "undefined") return [];
      const data = GlitchProgression.data;
      if (GlitchCosmetics.activeSet(owner, data)) GlitchAchievements.count("setWins");
      const mastered = GlitchCosmetics.recordWin(owner, data).map(c => Object.assign({ mastered: true }, c));
      GlitchAchievements.check();
      return mastered;
    }

    // The net, the score displays and any set bonus sit behind the ball, in
    // world space. Returns true when an equipped net replaced the arena's own
    // centre line.
    function drawCourtCosmetics(heatRatio) {
      if (typeof GlitchCosmetics === "undefined") return false;
      const t = performance.now() / 1000;
      const quality = getVisualQualityScale();
      const data = GlitchProgression.data;
      const netDrawn = GlitchCosmetics.drawNet(ctx, equippedCosmetic("blue", "net"), {
        x: canvas.width / 2, h: canvas.height, t, heat: heatRatio,
        rgbL: ownerRgb("blue"), rgbR: ownerRgb("red"), quality, gilded: cosmeticGilded("blue", "net")
      });
      const now = performance.now();
      const size = Math.min(canvas.height * 0.2, canvas.width * 0.11);
      [["blue", leftScore, 0.28], ["red", rightScore, 0.72]].forEach(([owner, value, fx]) => {
        const set = GlitchCosmetics.activeSet(owner, data);
        if (set) {
          GlitchCosmetics.drawSetBonus(ctx, set.id, {
            side: owner === "blue" ? -1 : 1, w: canvas.width, h: canvas.height, t,
            rgb: ownerRgb(owner), ballX, ballY, quality
          });
        }
        // Score displays are for matches only: not the menu demo, not the boss.
        if (!modeSelected || bossModeActive || preBossActive) return;
        GlitchCosmetics.drawScoreboard(ctx, equippedCosmetic(owner, "board"), value, {
          x: canvas.width * fx, y: canvas.height * 0.21, size, rgb: ownerRgb(owner), t, quality,
          flash: 1 - (now - cosmeticWatch.scoredAt[owner]) / 900, alpha: 0.42,
          gilded: cosmeticGilded(owner, "board")
        });
      });
      return netDrawn;
    }

    // An equipped countdown replaces the 3-2-1-GO artwork. Returns false for
    // the default, so the caller draws the original images.
    function drawCountdownCosmetic(key, progress) {
      if (typeof GlitchCosmetics === "undefined") return false;
      return GlitchCosmetics.drawCountdown(ctx, equippedCosmetic("blue", "countdown"), key, progress, {
        w: canvas.width, h: canvas.height, t: performance.now() / 1000,
        rgbL: ownerRgb("blue"), rgbR: ownerRgb("red"), quality: getVisualQualityScale()
      });
    }

    // Who is on each side, and the title and nameplate they wear. Online, each
    // player's card arrives as item ids and is looked up in our own catalog.
    function matchCards() {
      const data = GlitchProgression.data;
      if (onlineState.active && onlineState.session) {
        const players = (onlineState.session.lobbyState && onlineState.session.lobbyState.players) || [];
        const pick = (side) => {
          const player = players.find(item => item && item.side === side);
          return Object.assign({ name: (player && player.nickname) || (side === "left" ? "LEFT" : "RIGHT") }, GlitchCosmetics.cleanCard(player && player.card));
        };
        return { blue: pick("left"), red: pick("right") };
      }
      const blue = Object.assign({ name: aiVsAiMode ? "CPU 1" : "PLAYER 1" }, GlitchCosmetics.card("blue", data));
      const red = Object.assign({ name: aiVsAiMode ? "CPU 2" : twoPlayerMode ? "PLAYER 2" : "CPU" }, GlitchCosmetics.card("red", data));
      // Nothing to show off: skip the cards entirely.
      if ([blue, red].every(c => c.title === "default" && c.plate === "default")) return null;
      return { blue, red };
    }

    // Name cards for the first few seconds of a match.
    function drawMatchCards() {
      if (typeof GlitchCosmetics === "undefined" || currentScreen !== "game" || !modeSelected || gameOver) return;
      const age = (performance.now() - cosmeticWatch.introAt) / 1000;
      if (age < 0 || age > 4.6) return;
      const cards = matchCards();
      if (!cards) return;
      const alpha = Math.min(1, age / 0.3) * Math.min(1, (4.6 - age) / 0.7);
      const y = Math.max(58, canvas.height * 0.1);
      [["blue", leftX + paddleW + 20, "left"], ["red", rightX - 20, "right"]].forEach(([owner, x, align]) => {
        const c = cards[owner];
        GlitchCosmetics.drawNameplate(ctx, c.plate, x, y, {
          name: c.name, title: GlitchCosmetics.titleText(c.title), rgb: ownerRgb(owner), align,
          t: performance.now() / 1000, alpha
        });
      });
    }

    // Watches the match state each frame, so hit and score effects fire the
    // same way in local play, AI vs AI, the menu demo, and online matches.
    function updateCosmeticEvents() {
      const w = cosmeticWatch;
      if (w.left === null) { w.owner = ballOwner; w.left = leftScore; w.right = rightScore; }
      if (ballOwner !== w.owner && (ballOwner === "blue" || ballOwner === "red")) {
        cosmeticHitAt[ballOwner] = performance.now();
        w.hits[ballOwner] += 1;
        w.face += 1;
        w.rally += 1;
        spawnCosmeticFx(ballOwner, "hit", ballX, ballY, { dir: ballOwner === "blue" ? 1 : -1 });
      }
      if (leftScore > w.left) { w.scoredAt.blue = performance.now(); w.rally = 0; spawnCosmeticFx("blue", "score", canvas.width, w.y, { dir: -1 }); }
      if (rightScore > w.right) { w.scoredAt.red = performance.now(); w.rally = 0; spawnCosmeticFx("red", "score", 0, w.y, { dir: 1 }); }
      w.owner = ballOwner; w.left = leftScore; w.right = rightScore;
      w.x = ballX; w.y = ballY;
    }

    // Called where the ball is drawn (world space), after the ball.
    function drawCosmeticFX() {
      if (!cosmeticFx) return;
      updateCosmeticEvents();
      const now = performance.now();
      const dt = cosmeticWatch.last ? Math.min(0.05, Math.max(0, (now - cosmeticWatch.last) / 1000)) : 1 / 60;
      cosmeticWatch.last = now;
      cosmeticFx.draw(ctx, dt);
    }

    function drawDashFX(trail, owner, x, curY) {
      const legacyRgb = owner === "blue" ? "103,239,255" : "255,79,216";
      const heat = getHeatRatio();
      if (typeof GlitchCosmetics === "undefined") {
        for (const tr of trail) {
          const alpha = Math.max(0, tr.life / 16) * (0.18 + heat * 0.14);
          ctx.fillStyle = `rgba(${legacyRgb},${alpha})`;
          ctx.fillRect(tr.x, tr.y, paddleW, paddleH);
        }
        return;
      }
      GlitchCosmetics.drawDash(ctx, equippedCosmetic(owner, "dash"), trail, {
        w: paddleW, h: paddleH, rgb: ownerRgb(owner), legacyRgb, heat,
        t: performance.now() / 1000, curY, quality: getVisualQualityScale(),
        gilded: cosmeticGilded(owner, "dash")
      });
    }

    // The regular arenas use a moving/zooming camera. Keep their paddles in
    // screen space, as Matrix already does, so neither can slip beyond an edge.
    function drawScreenSpacePaddles() {
      const heatRatio = getHeatRatio();
      ctx.save();

      drawDashFX(leftDashTrail, "blue", leftX, leftY);
      drawDashFX(rightDashTrail, "red", rightX, rightY);

      if (powerState.blue.shieldTimer > 0) {
        ctx.fillStyle = "rgba(103,239,255,0.10)";
        ctx.fillRect(0, 0, leftX + paddleW + 4, canvas.height);
        ctx.fillStyle = "rgba(103,239,255,0.22)";
        ctx.fillRect(leftX + paddleW, 0, 4, canvas.height);
      }
      if (powerState.red.shieldTimer > 0) {
        ctx.fillStyle = "rgba(255,79,216,0.10)";
        ctx.fillRect(rightX - 4, 0, canvas.width - rightX + 4, canvas.height);
        ctx.fillStyle = "rgba(255,79,216,0.22)";
        ctx.fillRect(rightX - 4, 0, 4, canvas.height);
      }

      drawPaddle(leftX, leftY, bluePaddleImage, leftImageReady, ownerColor("blue"), ownerHex("blue"), "blue");
      drawPaddle(rightX, rightY, redPaddleImage, rightImageReady, ownerColor("red"), ownerHex("red"), "red");

      if (heatRatio > 0.15) {
        ctx.strokeStyle = `rgba(255,79,216,${0.18 + heatRatio * 0.22})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(leftX - 2, leftY - 2, paddleW + 4, paddleH + 4);
        ctx.strokeRect(rightX - 2, rightY - 2, paddleW + 4, paddleH + 4);
      }
      ctx.restore();
    }

    function drawGlitchOverlay() {
      if (glitchPulse <= 0) return;

      const alpha = Math.min(0.18, glitchPulse / 120);
      for (let i = 0; i < 4; i++) {
        const gy = 40 + ((glitchPulse * 17 + i * 73) % Math.max(60, canvas.height - 80));
        ctx.fillStyle = `rgba(103,239,255,${alpha})`;
        ctx.fillRect(0, gy, canvas.width, 3);
        ctx.fillStyle = `rgba(255,79,216,${alpha * 0.9})`;
        ctx.fillRect(0, gy + 4, canvas.width, 2);
      }

      ctx.fillStyle = `rgba(255,255,255,${alpha * 0.45})`;
      for (let y = 0; y < canvas.height; y += 5) {
        ctx.fillRect(0, y, canvas.width, 1);
      }
    }

    function applyBallInstability() {
      if (vx === 0 && vy === 0) return;
      const speed = Math.hypot(vx, vy);
      const angle = Math.atan2(vy, vx);
      const heatRatio = getHeatRatio();
      const angleShift = (Math.random() - 0.5) * (Math.PI / 90) * (1 + heatRatio * 0.65);
      const speedFactorAdjust = 1 + ((Math.random() - 0.5) * 0.04 * (1 + heatRatio * 0.4));
      const newSpeed = speed * speedFactorAdjust;
      vx = Math.cos(angle + angleShift) * newSpeed;
      vy = Math.sin(angle + angleShift) * newSpeed;
    }

    function updateBlackHoleNexusGameplay(heatRatio) {
      if (currentArenaId !== "blackhole" || bossModeActive || preBossActive || roundFrozen) return;
      const W = canvas.width, H = canvas.height;
      const cx = W / 2, cy = H / 2;
      const dx = cx - ballX;
      const dy = cy - ballY;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const gravityZone = Math.min(W, H) * (0.27 + heatRatio * 0.055);

      // Subtle curve only inside the Nexus gravity zone. It nudges trajectory;
      // it does not overwrite core Pong movement or paddle reads.
      if (dist < gravityZone && Math.abs(vx) + Math.abs(vy) > 0.1) {
        const pull = Math.pow(1 - dist / gravityZone, 1.35) * (0.012 + heatRatio * 0.020);
        vx += (dx / dist) * pull;
        vy += (dy / dist) * pull;
      }

      blackHoleState.anomalies = blackHoleState.anomalies
        .map(a => ({ ...a, life: a.life - 1, spin: a.spin + 0.01 * a.dir }))
        .filter(a => a.life > 0);
      blackHoleState.microHoles = blackHoleState.microHoles
        .map(h => ({ ...h, life: h.life - 1 }))
        .filter(h => h.life > 0);

      if (heatRatio >= 0.2) {
        blackHoleState.anomalyCooldown--;
        if (blackHoleState.anomalyCooldown <= 0) {
          const marginX = W * 0.22;
          const marginY = 80;
          blackHoleState.anomalies.push({
            x: marginX + Math.random() * (W - marginX * 2),
            y: marginY + Math.random() * (H - marginY * 2),
            r: 22 + Math.random() * (18 + heatRatio * 18),
            kind: Math.random() < 0.52 ? "boost" : "drag",
            life: 170 + Math.floor(Math.random() * 90),
            maxLife: 250,
            spin: Math.random() * Math.PI * 2,
            dir: Math.random() < 0.5 ? -1 : 1,
            used: false
          });
          if (blackHoleState.anomalies.length > 3) blackHoleState.anomalies.shift();
          blackHoleState.anomalyCooldown = Math.max(95, 230 - Math.floor(heatRatio * 70)) + Math.floor(Math.random() * 150);
        }
      }

      for (const anomaly of blackHoleState.anomalies) {
        if (anomaly.used) continue;
        const ad = Math.hypot(ballX - anomaly.x, ballY - anomaly.y);
        if (ad <= anomaly.r + BALL_R) {
          const factor = anomaly.kind === "boost" ? (1.12 + heatRatio * 0.10) : Math.max(0.90, 0.96 - heatRatio * 0.04);
          vx *= factor;
          vy *= factor;
          anomaly.used = true;
          anomaly.life = Math.min(anomaly.life, 28);
          glitchPulse = Math.max(glitchPulse, 10 + Math.floor(heatRatio * 12));
          triggerCameraKick((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 5, 0.01);
          pongAudio.juke();
        }
      }

      if (heatRatio >= 0.8) {
        blackHoleState.microCooldown--;
        if (blackHoleState.microCooldown <= 0) {
          blackHoleState.microHoles.push({
            x: W * 0.26 + Math.random() * W * 0.48,
            y: H * 0.16 + Math.random() * H * 0.68,
            r: 14 + Math.random() * 10,
            life: 95 + Math.floor(Math.random() * 60),
            maxLife: 150,
            spin: Math.random() * Math.PI * 2,
            triggered: false
          });
          if (blackHoleState.microHoles.length > 2) blackHoleState.microHoles.shift();
          blackHoleState.microCooldown = 210 + Math.floor(Math.random() * 210);
        }
      }

      for (const hole of blackHoleState.microHoles) {
        if (hole.triggered) continue;
        if (Math.hypot(ballX - hole.x, ballY - hole.y) <= hole.r + BALL_R) {
          const speed = clamp(Math.hypot(vx, vy) * (0.92 + Math.random() * 0.28), 6.2, 14.5);
          let angle = Math.atan2(vy, vx) + (Math.random() - 0.5) * Math.PI * 0.92;
          if (Math.abs(Math.cos(angle)) < 0.28) angle += Math.sign(Math.cos(angle) || 1) * 0.35;
          ballX = hole.x + Math.cos(angle) * (hole.r + BALL_R + 8);
          ballY = clamp(hole.y + Math.sin(angle) * (hole.r + BALL_R + 8), BALL_R + 4, H - BALL_R - 4);
          const holeVx = Math.cos(angle) * speed;
          if (Math.sign(holeVx) !== Math.sign(vx)) ballOwner = "neutral";
          vx = holeVx;
          vy = Math.sin(angle) * speed;
          hole.triggered = true;
          hole.life = Math.min(hole.life, 20);
          ballTrail = [];
          glitchPulse = Math.max(glitchPulse, 22);
          triggerCameraKick((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 12, 0.02);
          pongAudio.teleport();
        }
      }
    }

    function triggerCameraKick(strengthX = 0, strengthY = 0, zoomBoost = 0) {
      cameraKickX += strengthX * rules.fx;
      cameraKickY += strengthY * rules.fx;
      cameraTargetZoom = Math.max(cameraTargetZoom, 1 + zoomBoost * rules.fx);
    }

    function getComboRatio() {
      return Math.max(0, Math.min(1, combo / 12));
    }

    function updateClutchMode() {
      const shouldClutch = Math.abs(leftScore - rightScore) <= 1 && (leftScore >= WIN_SCORE - 1 || rightScore >= WIN_SCORE - 1);
      if (shouldClutch && !clutchMode) {
        clutchMode = true;
        glitchPulse = Math.max(glitchPulse, 18);
        triggerCameraKick((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 8, 0.02);
        pongAudio.critical();
      } else if (!shouldClutch) {
        clutchMode = false;
      }
    }

    function drawSystemBackdrop(alpha = 0.18) {
      const heatRatio = getHeatRatio();
      const t = performance.now() * 0.0012;

      const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
      bg.addColorStop(0, `rgba(4,10,20,${0.98 * alpha + 0.02})`);
      bg.addColorStop(0.48, `rgba(2,8,18,${0.94 * alpha + 0.02})`);
      bg.addColorStop(1, `rgba(1,4,10,${alpha + 0.04})`);
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);

      const leftGlow = ctx.createRadialGradient(canvas.width * 0.14, canvas.height * 0.5, 20, canvas.width * 0.14, canvas.height * 0.5, canvas.width * 0.44);
      leftGlow.addColorStop(0, `rgba(103,239,255,${0.10 + heatRatio * 0.05})`);
      leftGlow.addColorStop(1, 'rgba(103,239,255,0)');
      ctx.fillStyle = leftGlow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const rightGlow = ctx.createRadialGradient(canvas.width * 0.86, canvas.height * 0.5, 20, canvas.width * 0.86, canvas.height * 0.5, canvas.width * 0.44);
      rightGlow.addColorStop(0, `rgba(255,79,216,${0.08 + heatRatio * 0.04})`);
      rightGlow.addColorStop(1, 'rgba(255,79,216,0)');
      ctx.fillStyle = rightGlow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const topFade = ctx.createLinearGradient(0, 0, 0, canvas.height * 0.18);
      topFade.addColorStop(0, 'rgba(14,32,44,0.18)');
      topFade.addColorStop(1, 'rgba(14,32,44,0)');
      ctx.fillStyle = topFade;
      ctx.fillRect(0, 0, canvas.width, canvas.height * 0.18);

      const bottomFade = ctx.createLinearGradient(0, canvas.height, 0, canvas.height * 0.8);
      bottomFade.addColorStop(0, 'rgba(8,18,28,0.22)');
      bottomFade.addColorStop(1, 'rgba(8,18,28,0)');
      ctx.fillStyle = bottomFade;
      ctx.fillRect(0, canvas.height * 0.8, canvas.width, canvas.height * 0.2);

      const laneXs = [canvas.width * 0.1, canvas.width * 0.18, canvas.width * 0.82, canvas.width * 0.9];
      laneXs.forEach((x, i) => {
        ctx.fillStyle = i < 2 ? 'rgba(103,239,255,0.05)' : 'rgba(255,79,216,0.05)';
        ctx.fillRect(x, 0, 2, canvas.height);
        ctx.fillStyle = i < 2 ? 'rgba(103,239,255,0.09)' : 'rgba(255,79,216,0.09)';
        for (let y = ((t * 120) + i * 80) % (canvas.height + 120) - 120; y < canvas.height + 120; y += 140) {
          ctx.fillRect(x - 4, y, 10, 26);
        }
      });


      const packetStreams = [
        { x1: canvas.width * 0.18, y1: canvas.height * 0.18, x2: canvas.width * 0.46, y2: canvas.height * 0.32, color: '103,239,255', phase: 0 },
        { x1: canvas.width * 0.14, y1: canvas.height * 0.78, x2: canvas.width * 0.42, y2: canvas.height * 0.62, color: '103,239,255', phase: 0.35 },
        { x1: canvas.width * 0.82, y1: canvas.height * 0.22, x2: canvas.width * 0.54, y2: canvas.height * 0.36, color: '255,79,216', phase: 0.2 },
        { x1: canvas.width * 0.86, y1: canvas.height * 0.74, x2: canvas.width * 0.58, y2: canvas.height * 0.58, color: '255,79,216', phase: 0.55 }
      ];

      packetStreams.forEach((stream) => {
        ctx.strokeStyle = `rgba(${stream.color},0.11)`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(stream.x1, stream.y1);
        ctx.lineTo(stream.x2, stream.y2);
        ctx.stroke();

        for (let i = 0; i < 4; i++) {
          const progress = ((t * 0.42) + stream.phase + i * 0.26) % 1;
          const px = stream.x1 + (stream.x2 - stream.x1) * progress;
          const py = stream.y1 + (stream.y2 - stream.y1) * progress;
          const packetW = 18;
          const packetH = 4;
          const angle = Math.atan2(stream.y2 - stream.y1, stream.x2 - stream.x1);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(angle);
          ctx.shadowColor = `rgba(${stream.color},0.45)`;
          ctx.shadowBlur = 12;
          ctx.fillStyle = `rgba(${stream.color},0.72)`;
          ctx.fillRect(-packetW / 2, -packetH / 2, packetW, packetH);
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.fillRect(packetW / 2 - 5, -packetH / 2, 5, packetH);
          ctx.restore();
        }
      });

      for (let lane = 0; lane < 10; lane++) {
        const x = ((lane + 1) / 11) * canvas.width;
        const travel = ((t * (90 + lane * 7)) + lane * 57) % (canvas.height + 120) - 60;
        const color = lane < 5 ? '103,239,255' : '255,79,216';
        // The arena's accent (from 50% Heat): the data lanes flare on the beat,
        // the cyan side and the magenta side taking turns.
        const flare = (mapAccent.count + (lane < 5 ? 0 : 1)) % 2 === 0 ? mapAccent.beat : mapAccent.bar * 0.5;
        ctx.fillStyle = `rgba(${color},${0.12 + flare * 0.34})`;
        ctx.fillRect(x - 1 - flare, 0, 2 + flare * 2, canvas.height);
        ctx.fillStyle = `rgba(${color},0.58)`;
        ctx.shadowColor = `rgba(${color},0.4)`;
        ctx.shadowBlur = 12;
        ctx.fillRect(x - 4, travel, 8, 28);
        ctx.shadowBlur = 0;
      }

      ctx.strokeStyle = 'rgba(120,210,220,0.07)';
      ctx.lineWidth = 1;
      for (let y = 54; y < canvas.height - 54; y += 64) {
        ctx.beginPath();
        ctx.moveTo(34, y);
        ctx.lineTo(74, y);
        ctx.lineTo(96, y + 14);
        ctx.lineTo(canvas.width * 0.22, y + 14);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(canvas.width - 34, y);
        ctx.lineTo(canvas.width - 74, y);
        ctx.lineTo(canvas.width - 96, y + 14);
        ctx.lineTo(canvas.width * 0.78, y + 14);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255,255,255,0.018)';
      for (let y = 0; y < canvas.height; y += 6) {
        ctx.fillRect(0, y, canvas.width, 1);
      }

      ctx.strokeStyle = 'rgba(103,239,255,0.12)';
      ctx.lineWidth = 1;
      const m = 26;
      const c = 34;
      ctx.beginPath();
      ctx.moveTo(m, c + m); ctx.lineTo(m, m); ctx.lineTo(c + m, m);
      ctx.moveTo(canvas.width - m - c, m); ctx.lineTo(canvas.width - m, m); ctx.lineTo(canvas.width - m, c + m);
      ctx.moveTo(m, canvas.height - m - c); ctx.lineTo(m, canvas.height - m); ctx.lineTo(c + m, canvas.height - m);
      ctx.moveTo(canvas.width - m - c, canvas.height - m); ctx.lineTo(canvas.width - m, canvas.height - m); ctx.lineTo(canvas.width - m, canvas.height - m - c);
      ctx.stroke();

      const vignette = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.18, canvas.width / 2, canvas.height / 2, canvas.width * 0.68);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Clutch Mode and the combo clock used to be updated in the middle of the
    // paddle drawing, so MATRIX (which draws its own paddles) never entered Clutch
    // Mode and never timed a combo out, and a paused match kept draining the combo.
    function tickRallyState() {
      if (isPaused || adminFrozen() || progScreen === "levelUp" || progScreen === "perkSelect") return;
      updateClutchMode();
      if (comboTimer > 0) {
        comboTimer -= 1;
      } else if (combo !== 0) {
        combo = 0;
      }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // THE MAPS MOVE WITH THE MUSIC (docs/music-reactive.md)
    // One signal for every map: the beat of the song that is playing, how much
    // is going on in it, and Heat. The music decides when the court pulses and
    // Heat decides how hard: a faint breath at no Heat, each map's own accent
    // from 50%, and the whole court on every beat at Critical Heat. Looks only:
    // nothing here may move the ball, because online each player hears a
    // different track.
    // ═══════════════════════════════════════════════════════════════════════
    const MUSIC_LOOK = {
      rest: 0.35,           // share of full strength at no Heat; Critical Heat is full
      quiet: 0.55,          // ...and in the quietest passage of a song
      standIn: 0.6,         // ...and on the stand-in clock, when no song is being followed
      calm: 0.3,            // ...and for someone who asked their device for less motion
      ease: 0.12,           // how fast the strength moves towards where it should be
      accentFrom: 0.5,      // the Heat at which each map's own accent joins in
      accentFull: 0.8,      // ...and at which it is all there (Critical Heat)
      corners: [0.02, 0.12, 0.08],   // corner glow: always on, added by a beat, added by a bar
      centre: [0.04, 0.30, 0.12],    // centre band
      walls: [0.05, 0.32, 0.14],     // top and bottom walls
      centreWidth: [5, 20, 14],      // half-width of the centre band in pixels, the same three
      wallDepth: [4, 18, 14]         // how far the wall glow reaches into the court
    };
    let musicSignal = MusicSignal ? MusicSignal.quiet() : null;
    let musicAmp = 0;                // how hard the court is pulsing right now, 0 to 1
    let musicSignalAt = 0;
    const musicFollow = { time: null, file: null };
    const musicFree = { phase: 0 };
    let musicTint = "113,239,255", musicTintFor = null;

    // What each map's own accent draws with. Every arena has one thing in its
    // backdrop that hits on the beat (the list is in docs/music-reactive.md), and
    // this is all it may read. It is all zeros under 50% Heat, so a backdrop can
    // add these in without asking whether the accent is on.
    //   on     how far the accent has joined in, 0 to 1
    //   beat   `on` on the beat, easing to 0 before the next
    //   bar    the same, on the first beat of a bar only
    //   count  which beat the pulse is for, 0 to 239, for anything that takes turns
    //   phase  how far through the beat we are, 0 to 1, for anything that travels
    // An accent goes in the backdrop, never on something the ball can touch or
    // that tells the player a rule: ROOFTOP's lightning, a lit bumper on TILT
    // and LAST TRAIN's signals all mean something.
    const mapAccent = { on: 0, beat: 0, bar: 0, count: 0, phase: 0 };

    // Once a frame, before anything is drawn.
    function updateMusicSignal() {
      if (!MusicSignal) return;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0, (now - musicSignalAt) / 1000));
      musicSignalAt = now;
      const hr = getHeatRatio();
      const playing = pongAudio.musicClock();
      const entry = playing && MusicBeats ? MusicBeats.tracks[playing.file] : null;
      if (currentArenaId === "beat") {
        // BEAT DROP keeps its own beat (and makes its own music to it).
        musicSignal = MusicSignal.fromPhase(beatClock(), arenaRules.id === "beat" ? arenaRules.beat.bpm : MusicSignal.freeBpm(0), 0.45 + 0.55 * hr);
      } else if (entry) {
        if (musicFollow.file !== playing.file) { musicFollow.file = playing.file; musicFollow.time = null; }
        musicSignal = MusicSignal.at(MusicSignal.track(entry, MusicBeats.energyStep), MusicSignal.follow(musicFollow, playing.time, dt, playing.rate));
      } else {
        // Music off, or a track nobody has run scripts/make-beats.mjs on.
        musicFollow.file = null;
        musicSignal = MusicSignal.free(musicFree, hr, dt);
      }

      // Everything that holds the pulse back, apart from Heat.
      let allowed = 0;
      if (beatPulseEnabled && !savingPower() && modeSelected && currentScreen === "game" && !isPaused && !gameOver && !progScreen) {
        allowed = Math.min(1, rules.fx) * (calmFlashes ? MUSIC_LOOK.calm : 1)
          * (MUSIC_LOOK.quiet + (1 - MUSIC_LOOK.quiet) * musicSignal.energy)
          * (musicSignal.live ? 1 : MUSIC_LOOK.standIn);
      }
      musicAmp += (allowed * (MUSIC_LOOK.rest + (1 - MUSIC_LOOK.rest) * hr) - musicAmp) * MUSIC_LOOK.ease;
      if (musicAmp < 0.004) musicAmp = 0;

      // Each map's own accent joins in at 50% Heat. In THE EYE'S LAIR the Eye
      // comes at 70%, not 100%, so the accent is counted towards that and joins
      // at 35%: otherwise the Eye would arrive before the accent had.
      const sooner = eyeArrivesAt() / HEAT_MAX;
      mapAccent.on += (allowed * MusicSignal.joined(hr, MUSIC_LOOK.accentFrom * sooner, MUSIC_LOOK.accentFull * sooner) - mapAccent.on) * MUSIC_LOOK.ease;
      if (mapAccent.on < 0.004) mapAccent.on = 0;
      mapAccent.beat = musicSignal.beat * mapAccent.on;
      mapAccent.bar = musicSignal.bar * mapAccent.on;
      mapAccent.count = ((MusicSignal.pulsed(musicSignal) % 240) + 240) % 240;
      mapAccent.phase = musicSignal.phase;
    }

    // [always, on a beat, on the first beat of a bar] -> how much right now.
    function musicLevel(parts) {
      return (parts[0] + parts[1] * musicSignal.beat + parts[2] * musicSignal.bar) * musicAmp;
    }

    function musicRgb() {
      if (musicTintFor !== currentArenaId) {
        const value = parseInt(getArena().accent.replace("#", ""), 16);
        musicTint = `${(value >> 16) & 255},${(value >> 8) & 255},${value & 255}`;
        musicTintFor = currentArenaId;
      }
      return musicTint;
    }

    // Under the ball and the paddles, inside the camera: the corners take the
    // arena's colour on the beat, and a band of light swells down the centre line.
    function drawMusicCourt() {
      if (!musicAmp) return;
      const W = canvas.width, H = canvas.height, rgb = musicRgb();
      if (adaptiveQualityLevel > 0) {
        const glow = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
        glow.addColorStop(0, `rgba(${rgb},0)`);
        glow.addColorStop(1, `rgba(${rgb},${musicLevel(MUSIC_LOOK.corners)})`);
        ctx.fillStyle = glow;
        ctx.fillRect(-60, -60, W + 120, H + 120);
      }
      const half = Math.max(2, musicLevel(MUSIC_LOOK.centreWidth) * Math.max(0.6, Math.min(1.5, H / 620)));
      const band = ctx.createLinearGradient(W / 2 - half, 0, W / 2 + half, 0);
      band.addColorStop(0, `rgba(${rgb},0)`);
      band.addColorStop(0.5, `rgba(${rgb},${musicLevel(MUSIC_LOOK.centre)})`);
      band.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = band;
      ctx.fillRect(W / 2 - half, -60, half * 2, H + 120);
    }

    // The top and bottom walls. These are drawn on the screen itself, after the
    // camera: it zooms in as Heat rises and would push them out of sight.
    function drawMusicWalls() {
      if (!musicAmp) return;
      const W = canvas.width, H = canvas.height, rgb = musicRgb();
      const depth = Math.max(2, musicLevel(MUSIC_LOOK.wallDepth) * Math.max(0.6, Math.min(1.5, H / 620)));
      const alpha = musicLevel(MUSIC_LOOK.walls);
      for (const edge of [0, H]) {
        const inner = edge === 0 ? depth : H - depth;
        const glow = ctx.createLinearGradient(0, edge, 0, inner);
        glow.addColorStop(0, `rgba(${rgb},${alpha})`);
        glow.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, Math.min(edge, inner), W, depth);
      }
    }

    function drawArenaBase(alpha = 0.18, showPaddles = true) {
      tickRallyState();
      ctx.save();

      const heatRatio = getHeatRatio();
      let jitterX = 0;
      let jitterY = 0;
      if (shakeFrames > 0) {
        jitterX = (Math.random() * 16) - 8;
        jitterY = (Math.random() * 10) - 5;
      } else if (glitchPulse > 0) {
        jitterX = (Math.random() * (4 + heatRatio * 2)) - (2 + heatRatio);
      }
      arenaJitter = jitterX;

      const ballPanX = ((ballX / Math.max(1, canvas.width)) - 0.5) * (8 + heatRatio * 12);
      const ballPanY = ((ballY / Math.max(1, canvas.height)) - 0.5) * (5 + heatRatio * 8);
      cameraDriftX += (ballPanX - cameraDriftX) * 0.08;
      cameraDriftY += (ballPanY - cameraDriftY) * 0.08;
      cameraKickX *= 0.82;
      cameraKickY *= 0.82;
      cameraTargetZoom = 1 + heatRatio * 0.035 + Math.min(0.018, rallyHits * 0.0015);
      cameraZoom += (cameraTargetZoom - cameraZoom) * 0.12;

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(cameraZoom, cameraZoom);
      ctx.translate(
        -canvas.width / 2 + jitterX + cameraDriftX + cameraKickX,
        -canvas.height / 2 + jitterY + cameraDriftY + cameraKickY
      );

      ctx.clearRect(-60, -60, canvas.width + 120, canvas.height + 120);
      if (currentArenaId === "construct") {
        drawConstructBackdrop(heatRatio);
      } else if (currentArenaId === "blackhole") {
        drawBlackHoleBackdrop(heatRatio);
      } else if (!drawCourtMapBackdrop(heatRatio)) {
        drawSystemBackdrop(alpha);
      }

      // Matrix paints its own backdrop later, so it draws these itself.
      const customNet = currentArenaId !== "matrix" && drawCourtCosmetics(heatRatio);
      if (customNet) {
        // the equipped net stands in for the arena's own centre line
      } else if (currentArenaId === "construct") {
        drawConstructCenterConduit(heatRatio);
      } else if (currentArenaId === "blackhole") {
        ctx.strokeStyle = `rgba(177,0,211,${0.18 + heatRatio * 0.16})`;
        ctx.setLineDash([10, 14]);
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2, 0);
        ctx.lineTo(canvas.width / 2, canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = COURT_MAP_NET[currentArenaId] || "rgba(86,224,255,0.18)";
        ctx.setLineDash([12, 12]);
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2, 0);
        ctx.lineTo(canvas.width / 2, canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // The court's pulse sits under everything that is in play. (Matrix paints
      // over all of this later, and draws its own.)
      if (currentArenaId !== "matrix") drawMusicCourt();

      // MEMORY LEAK and DEFRAG walls reach into the court, so they sit under the ball.
      if (arenaRules.id) drawCourtMapRules(heatRatio);

      if (showPaddles) {
        for (const trail of leftDashTrail) {
          const dashAlpha = Math.max(0, trail.life / 16) * (0.18 + heatRatio * 0.14);
          ctx.fillStyle = `rgba(103,239,255,${dashAlpha})`;
          ctx.shadowColor = `rgba(103,239,255,${dashAlpha * 1.4})`;
          ctx.shadowBlur = 16;
          ctx.fillRect(trail.x, trail.y, paddleW, paddleH);
          ctx.shadowBlur = 0;
        }

        for (const trail of rightDashTrail) {
          const dashAlpha = Math.max(0, trail.life / 16) * (0.18 + heatRatio * 0.14);
          ctx.fillStyle = `rgba(255,79,216,${dashAlpha})`;
          ctx.shadowColor = `rgba(255,79,216,${dashAlpha * 1.4})`;
          ctx.shadowBlur = 16;
          ctx.fillRect(trail.x, trail.y, paddleW, paddleH);
          ctx.shadowBlur = 0;
        }

        if (powerState.blue.shieldTimer > 0) {
          // Full wall shield — covers entire left side
          const shieldAlpha = 0.22;
          const glowAlpha = 0.10;
          ctx.fillStyle = `rgba(103,239,255,${glowAlpha})`;
          ctx.fillRect(0, 0, leftX + paddleW + 4, canvas.height);
          ctx.fillStyle = `rgba(103,239,255,${shieldAlpha})`;
          ctx.fillRect(leftX + paddleW, 0, 4, canvas.height);
          ctx.shadowColor = "rgba(103,239,255,0.8)";
          ctx.shadowBlur = 18;
          ctx.fillRect(leftX + paddleW, 0, 4, canvas.height);
          ctx.shadowBlur = 0;
        }
        if (powerState.red.shieldTimer > 0) {
          // Full wall shield — covers entire right side
          const shieldAlpha = 0.22;
          const glowAlpha = 0.10;
          ctx.fillStyle = `rgba(255,79,216,${glowAlpha})`;
          ctx.fillRect(rightX - 4, 0, canvas.width - rightX + 4, canvas.height);
          ctx.fillStyle = `rgba(255,79,216,${shieldAlpha})`;
          ctx.fillRect(rightX - 4, 0, 4, canvas.height);
          ctx.shadowColor = "rgba(255,79,216,0.8)";
          ctx.shadowBlur = 18;
          ctx.fillRect(rightX - 4, 0, 4, canvas.height);
          ctx.shadowBlur = 0;
        }

        // Paddles are rendered after the camera pass in screen space.

      if (leftDashCooldown > 0) {
          ctx.fillStyle = `rgba(103,239,255,${0.16 + dashCooldownRatio(leftDashCooldown) * 0.16})`;
          ctx.fillRect(leftX - 6, leftY, 3, paddleH * (leftDashCooldown / DASH_COOLDOWN_MAX));
        }
        if (twoPlayerMode && rightDashCooldown > 0) {
          ctx.fillStyle = `rgba(255,79,216,${0.16 + dashCooldownRatio(rightDashCooldown) * 0.16})`;
          ctx.fillRect(rightX + paddleW + 3, rightY, 3, paddleH * (rightDashCooldown / DASH_COOLDOWN_MAX));
        }

        if (!bossModeActive) {
        // Trail — longer and more saturated at higher charge. The style
        // follows whoever last hit the ball (their equipped trail).
        drawBallTrailFX(heatRatio);

        for (let i = 0; i < decoys.length; i++) {
          const decoy = decoys[i];
          const lifeRatio = Math.max(0, decoy.life / decoy.maxLife);
          drawSkinnedBall(decoy.x, decoy.y, (8 + heatRatio * 0.6) * (0.92 + lifeRatio * 0.18), 22 + heatRatio * 12, 0.75 + heatRatio * 0.2);
        }
        if (arenaRules.id === "echo") drawEchoGhosts(heatRatio);

        if (arenaPowerup) {
          const pulse = 1 + Math.sin(arenaPowerup.pulse) * 0.12;
          const r = arenaPowerup.r * pulse;
          const typeColor = arenaPowerup.type === "shield" ? "rgba(103,239,255,0.95)" : arenaPowerup.type === "power" ? "rgba(255,209,102,0.95)" : "rgba(255,79,216,0.95)";
          ctx.beginPath();
          ctx.arc(arenaPowerup.x, arenaPowerup.y, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = typeColor.replace('0.95', '0.10');
          ctx.fill();
          ctx.beginPath();
          ctx.arc(arenaPowerup.x, arenaPowerup.y, r, 0, Math.PI * 2);
          ctx.fillStyle = typeColor.replace('0.95', '0.20');
          ctx.shadowColor = typeColor;
          ctx.shadowBlur = 18;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = typeColor;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.font = "bold 14px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(arenaPowerup.type === "shield" ? "S" : arenaPowerup.type === "power" ? "P" : "X", arenaPowerup.x, arenaPowerup.y + 1);
        }

        // ── Ball — glow + size scale with colorCharge ──────────────────
        const chargeGlow  = (colorCharge - 1) * 9;
        const chargeSize  = (colorCharge - 1) * 0.5;
        drawColorChargeFX(ballX, ballY);   // extra effects below/around ball
        drawSkinnedBall(ballX, ballY, BALL_R + heatRatio * 1.2 + chargeSize, 22 + heatRatio * 12 + chargeGlow, 0.75 + heatRatio * 0.2 + (colorCharge - 1) * 0.05);
        // STACK OVERFLOW: a ball crossing the seam shows on both sides of it.
        if (arenaRules.id === "overflow" && !roundFrozen) {
          const seamReach = (BALL_R + 4) * 3;
          const wrapTo = ballY < seamReach ? 1 : ballY > canvas.height - seamReach ? -1 : 0;
          if (wrapTo) drawSkinnedBall(ballX - wrapTo * arenaRules.overflow.shift, ballY + wrapTo * canvas.height, BALL_R + heatRatio * 1.2 + chargeSize, 22 + heatRatio * 12 + chargeGlow, 0.75 + heatRatio * 0.2);
        }
        drawCosmeticFX();

        // Drowsy Z particles — float up from the ball during exhaustion
        drawDrowsyFX(heatRatio);
        }

        if (heatRatio > 0.15 && currentArenaId === "matrix") {
          ctx.strokeStyle = `rgba(255,79,216,${0.18 + heatRatio * 0.22})`;
          ctx.lineWidth = 2;
          ctx.strokeRect(leftX - 2, leftY - 2, paddleW + 4, paddleH + 4);
          ctx.strokeRect(rightX - 2, rightY - 2, paddleW + 4, paddleH + 4);
        }
      }

      if (scoreFlashFrames > 0) {
        const flashAlpha = scoreFlashFrames / 28;
        ctx.fillStyle = `rgba(255,255,255,${flashAlpha * 0.20})`;
        ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);
        ctx.fillStyle = `rgba(255,79,216,${flashAlpha * 0.10})`;
        ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);
      }


      if (breachFlashFrames > 0) {
        const breachRatio = breachFlashFrames / 52;
        const sideX = breachSide < 0 ? 0 : canvas.width;
        const breachColor = breachSide < 0 ? '103,239,255' : '255,79,216';

        const wave = ctx.createRadialGradient(sideX, canvas.height / 2, 20, sideX, canvas.height / 2, canvas.width * 0.85);
        wave.addColorStop(0, `rgba(${breachColor},${0.26 * breachRatio})`);
        wave.addColorStop(0.25, `rgba(${breachColor},${0.12 * breachRatio})`);
        wave.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = wave;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < 7; i++) {
          const lineY = (canvas.height * 0.12) + (((52 - breachFlashFrames) * 17) + i * 58) % (canvas.height * 0.76);
          ctx.fillStyle = `rgba(${breachColor},${0.22 * breachRatio})`;
          ctx.fillRect(0, lineY, canvas.width, 2);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(0, lineY + 3, canvas.width, 1);
        }

        ctx.save();
        ctx.strokeStyle = `rgba(${breachColor},${0.34 * breachRatio})`;
        ctx.lineWidth = 4;
        const edgeX = breachSide < 0 ? 10 : canvas.width - 10;
        ctx.beginPath();
        ctx.moveTo(edgeX, 14);
        ctx.lineTo(edgeX, canvas.height - 14);
        ctx.stroke();
        ctx.restore();
      }

      drawGlitchOverlay();

      if (combo > 2) {
        const comboRatio = getComboRatio();
        ctx.fillStyle = `rgba(255,79,216,${0.04 + comboRatio * 0.08})`;
        ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);
      }

      if (clutchMode) {
        ctx.strokeStyle = `rgba(255,70,110,${0.16 + heatRatio * 0.16})`;
        ctx.lineWidth = 6;
        ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
      }

      ctx.restore();
    }


    function updateColorCharge(side) {
      if (lastHitSide === side) {
        colorCharge = Math.min(colorCharge + 1, MAX_COLOR_CHARGE);
      } else {
        colorCharge = 1;
      }
      lastHitSide = side;
      chargeFlashT = 10 + colorCharge * 2;
    }

    // Extra effects layered ON TOP of the base ball draw — scaled by colorCharge
    function drawColorChargeFX(bx, by) {
      if (colorCharge < 2 || bossModeActive) return;
      const t   = Date.now();
      const c   = colorCharge;
        const col = ownerRgb(ballOwner).split(",").map(Number);
      const [r, g, b] = col;
      ctx.save();

      // ── Charge 2: soft outer glow ring ────────────────────────────────
      if (c >= 2) {
        const pulse = 0.7 + Math.sin(t * 0.008) * 0.3;
        ctx.beginPath();
        ctx.arc(bx, by, BALL_R + 6 + c * 2, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${r},${g},${b},${0.25 * pulse * (c - 1) * 0.5})`;
        ctx.lineWidth   = 2 + c;
        ctx.shadowColor = `rgba(${r},${g},${b},0.6)`;
        ctx.shadowBlur  = 10 + c * 4;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // ── Charge 3: animated pixel-particle orbit ring ───────────────────
      if (c >= 3) {
        const numDots = 6 + c * 2;
        const orbitR  = BALL_R + 10 + c * 3;
        for (let i = 0; i < numDots; i++) {
          const angle = (t * 0.003 + i * (Math.PI * 2 / numDots));
          const dx = bx + Math.cos(angle) * orbitR;
          const dy = by + Math.sin(angle) * orbitR;
          const sz = 2 + (c - 2) * 1.5;
          ctx.globalAlpha = 0.6 + Math.sin(t * 0.01 + i) * 0.3;
          ctx.fillStyle   = `rgb(${r},${g},${b})`;
          ctx.shadowColor = `rgba(${r},${g},${b},0.9)`;
          ctx.shadowBlur  = 6;
          ctx.fillRect(dx - sz / 2, dy - sz / 2, sz, sz);
        }
        ctx.globalAlpha = 1;
        ctx.shadowBlur  = 0;
      }

      // ── Charge 4+: RGB split + pulsing corruption ring + pixel noise ───
      if (c >= 4) {
        const splitOff = 2 + (c - 3) * 2;
        const r2 = BALL_R + getHeatRatio() * 1.2;

        // RGB channel split ghosts
        ctx.globalAlpha = 0.35;
        ctx.beginPath(); ctx.arc(bx - splitOff, by, r2, 0, Math.PI * 2);
        ctx.fillStyle = "#ff0040"; ctx.fill();
        ctx.beginPath(); ctx.arc(bx + splitOff, by, r2, 0, Math.PI * 2);
        ctx.fillStyle = "#00ffff"; ctx.fill();
        ctx.globalAlpha = 1;

        // Corrupted pixel noise burst
        const noiseCount = 4 + (c - 3) * 3;
        for (let i = 0; i < noiseCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist  = BALL_R + 2 + Math.random() * 18;
          const nx = bx + Math.cos(angle) * dist;
          const ny = by + Math.sin(angle) * dist;
          const nw = 2 + Math.floor(Math.random() * 4);
          ctx.fillStyle = Math.random() > 0.5
            ? `rgb(${r},${g},${b})`
            : `rgba(255,255,255,0.8)`;
          ctx.fillRect(nx, ny, nw, nw);
        }

        // Pulsing double-outline
        const pulseA = 0.4 + Math.sin(t * 0.02) * 0.3;
        const pulseB = 0.4 + Math.sin(t * 0.02 + Math.PI) * 0.3;
        ctx.strokeStyle = `rgba(${r},${g},${b},${pulseA})`;
        ctx.lineWidth   = 2;
        ctx.shadowColor = `rgba(${r},${g},${b},0.9)`;
        ctx.shadowBlur  = 18;
        ctx.beginPath(); ctx.arc(bx, by, r2 + 9 + (c - 3) * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${pulseB * 0.5})`;
        ctx.beginPath(); ctx.arc(bx, by, r2 + 14 + (c - 3) * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Screen-space corner distortion flash at max charge
        if (c >= 5) {
          const distA = 0.04 * (c - 4) * Math.abs(Math.sin(t * 0.025));
          ctx.fillStyle = `rgba(${r},${g},${b},${distA})`;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      }

      // Charge-up flash
      if (chargeFlashT > 0) {
        chargeFlashT--;
        const fa = chargeFlashT / (10 + colorCharge * 2) * 0.3;
        ctx.fillStyle = `rgba(${r},${g},${b},${fa})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.restore();
    }

    function drawCriticalHeatWarning() {
      if (criticalHeatTimer > 0) {
        const p     = criticalHeatTimer / 160;
        const alpha = Math.min(1, p * 4) * Math.min(1, (1 - p) * 4 + 0.1);
        if (alpha > 0) {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.textAlign   = "center";
          ctx.shadowColor = "rgba(255,40,40,0.95)";
          ctx.shadowBlur  = 30;
          ctx.font        = "bold 30px monospace";
          ctx.fillStyle   = "#ff3333";
          ctx.fillText("⚠  CRITICAL HEAT", canvas.width / 2, canvas.height / 2 - 50);
          ctx.font        = "bold 14px monospace";
          ctx.fillStyle   = "#ff8888";
          ctx.shadowBlur  = 12;
          ctx.fillText(`COLOR MATCH NOW SCORES ×3`, canvas.width / 2, canvas.height / 2 - 20);
          ctx.restore();
        }
        criticalHeatTimer--;
      }
    }

    // Floating Z's that drift up from the ball when exhaustion kicks in (rallyHits >= 30)
    function drawDrowsyFX(hr) {
      if (!drowsyZs.length) return;
      const fade = Math.min(1, (rallyHits - 30) / 10);
      ctx.save();
      ctx.textAlign   = "center";
      ctx.textBaseline = "middle";
      for (const z of drowsyZs) {
        const t = z.life / z.maxLife;
        // Fade in quickly, hold, then fade out
        const alpha = fade * Math.min(1, t * 6) * Math.min(1, (1 - t) * 3 + 0.2);
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha;
        ctx.font        = `bold ${Math.round(z.size)}px monospace`;
        ctx.shadowColor = "rgba(140,210,255,0.85)";
        ctx.shadowBlur  = 10;
        ctx.fillStyle   = "#c8e8ff";
        ctx.save();
        ctx.translate(z.x, z.y);
        ctx.rotate(z.rot);
        ctx.fillText("Z", 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur  = 0;
      ctx.restore();
    }

    // Screen-space warning banner that flashes once when exhaustion first triggers,
    // plus a subtle persistent pulse while the ball stays drowsy.
    function drawDrowsyWarning() {
      if (rallyHits < 30 || bossModeActive || preBossActive || gameOver) return;
      ctx.save();
      ctx.textAlign = "center";

      // One-shot flash banner (same style as CRITICAL HEAT)
      if (drowsyWarningTimer > 0) {
        const p     = drowsyWarningTimer / 210;
        const alpha = Math.min(1, p * 5) * Math.min(1, (1 - p) * 4 + 0.05);
        ctx.globalAlpha = alpha;
        ctx.font        = "bold 28px monospace";
        ctx.fillStyle   = "#99d6ff";
        ctx.shadowColor = "rgba(100,190,255,0.95)";
        ctx.shadowBlur  = 28;
        ctx.fillText("💤  BALL DROWSY", canvas.width / 2, canvas.height / 2 - 46);
        ctx.font        = "bold 13px monospace";
        ctx.fillStyle   = "#77aacc";
        ctx.shadowBlur  = 10;
        ctx.fillText("EXHAUSTION RISING — WOBBLE INCREASING", canvas.width / 2, canvas.height / 2 - 18);
        ctx.globalAlpha = 1;
        ctx.shadowBlur  = 0;
      }

      // Persistent ambient pulse in the corner while still drowsy
      const persistAlpha = Math.min(0.7, (rallyHits - 30) / 15) *
                           (0.45 + 0.35 * Math.sin(Date.now() * 0.0035));
      if (persistAlpha > 0.05) {
        ctx.globalAlpha = persistAlpha;
        ctx.font        = "bold 13px monospace";
        ctx.fillStyle   = "#aad8ff";
        ctx.shadowColor = "rgba(100,190,255,0.7)";
        ctx.shadowBlur  = 10;
        ctx.textAlign   = "left";
        // With the Heat bar: in from the notch and the rounded corner, and up
        // with it off the home bar (it used to sit on the bar's own label there).
        const drowsyFrame = hudBarFrame();
        ctx.fillText(`💤 DROWSY  ×${rallyHits - 29}`, drowsyFrame.x - 2, canvas.height - 54 - drowsyFrame.lift);
        ctx.shadowBlur  = 0;
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // ═══════════════════════════════════════════════════════════════════════
    // PROGRESSION RENDERING — XP Bar, Floats, Level-Up, Perk Select, Summary
    // ═══════════════════════════════════════════════════════════════════════
    function drawHeatBar() {
      if (currentScreen !== "game" || progScreen || !modeSelected || gameOver) return;
      const W     = canvas.width;
      const H     = canvas.height;
      const barH  = 5;
      const frame = hudBarFrame();
      const barX  = frame.x;
      const barW  = frame.w;
      // Sit just above the XP bar (XP bar is at H-7, labels at H-12)
      const barY  = H - 26 - frame.lift;
      const lblY  = H - 30 - frame.lift;

      // Use the EXACT same rounded value the HUD text shows so they are always identical
      const heatPct = Math.round(heat);   // 0-100, matches "HEAT: N%" in HUD
      const pct     = heatPct / 100;      // 0-1 for fill
      const fillW   = barW * pct;
      const nexusHeat = currentArenaId === "blackhole";

      ctx.save();

      // Track (full width, dim)
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(barX, barY, barW, barH);

      // Filled — full-width gradient CLIPPED to fillW so colour is always proportional
      if (fillW > 0) {
        const g = ctx.createLinearGradient(barX, 0, barX + barW, 0); // full width
        if (nexusHeat) {
          g.addColorStop(0,    "#2a0038");
          g.addColorStop(0.45, "#b100d3");
          g.addColorStop(1,    "#f1a6ff");
        } else {
          g.addColorStop(0,    "#67efff");
          g.addColorStop(0.55, "#c084fc");
          g.addColorStop(1,    "#ff58d9");
        }
        const critPulse = criticalHeat ? (0.6 + Math.abs(Math.sin(Date.now()*0.008)) * 0.4) : 0;
        ctx.shadowColor = criticalHeat
          ? `rgba(255,40,40,${critPulse})`
          : pct > 0.8 ? `rgba(255,88,217,${0.5 + pct * 0.4})`
          : `rgba(103,239,255,${0.3 + pct * 0.4})`;
        ctx.shadowBlur = criticalHeat ? (14 + critPulse * 10) : (6 + pct * 8);
        ctx.fillStyle   = g;
        ctx.fillRect(barX, barY, fillW, barH);
        ctx.shadowBlur  = 0;
      }

      // "HEAT" label left
      ctx.font      = "bold 10px monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = pct > 0.85
        ? (nexusHeat ? `rgba(177,0,211,${0.75 + pct * 0.25})` : `rgba(255,88,217,${0.75 + pct * 0.25})`)
        : (nexusHeat ? "rgba(177,0,211,0.76)" : "rgba(255,88,217,0.7)");
      ctx.fillText("HEAT", barX, lblY);

      // Percentage right — identical to HUD text value
      ctx.textAlign = "right";
      ctx.fillStyle = nexusHeat ? "rgba(177,0,211,0.68)" : "rgba(255,88,217,0.55)";
      ctx.font      = "9px monospace";
      ctx.fillText(`${heatPct}%`, barX + barW, lblY);

      ctx.restore();
    }

    function drawXPBar() {
      if (currentScreen !== "game" || progScreen) return;
      const W = canvas.width;
      const H = canvas.height;
      const barH = 5;
      const frame = hudBarFrame();
      const barY = H - barH - 2 - frame.lift;
      const barW = frame.w;
      const barX = frame.x;
      const prog = GlitchProgression.xpProgress();
      const lvl  = GlitchProgression.level;

      // track glow decay
      xpBarGlow = Math.max(0, xpBarGlow - 0.025);

      // Background track
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(barX, barY, barW, barH);

      // Filled portion
      const fillW = barW * prog;
      const glowAlpha = 0.55 + xpBarGlow * 0.45;
      ctx.shadowColor = `rgba(103,239,255,${glowAlpha})`;
      ctx.shadowBlur  = 8 + xpBarGlow * 12;
      const grad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
      grad.addColorStop(0,   "rgba(103,239,255,0.7)");
      grad.addColorStop(0.6, "rgba(103,239,255,0.9)");
      grad.addColorStop(1,   "rgba(200,255,255,1.0)");
      ctx.fillStyle = grad;
      ctx.fillRect(barX, barY, fillW, barH);
      ctx.shadowBlur = 0;

      // Level label
      ctx.font = "bold 10px monospace";
      ctx.fillStyle = `rgba(103,239,255,${0.65 + xpBarGlow * 0.35})`;
      ctx.textAlign = "left";
      ctx.fillText(`LVL ${lvl}`, barX, barY - 7);

      // XP numbers
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(103,239,255,0.45)";
      ctx.font = "9px monospace";
      ctx.fillText(`${GlitchProgression.xp} / ${GlitchProgression.xpToNext()} XP`, barX + barW, barY - 7);
      ctx.restore();
    }

    function drawXPFloats() {
      ctx.save();
      ctx.textAlign = "center";
      ctx.font = "bold 13px monospace";
      for (let i = xpFloats.length - 1; i >= 0; i--) {
        const f = xpFloats[i];
        f.y += f.vy;
        f.life--;
        if (f.life <= 0) { xpFloats.splice(i, 1); continue; }
        const alpha = Math.min(1, f.life / 20) * 0.9;
        ctx.shadowColor = "rgba(103,239,255,0.8)";
        ctx.shadowBlur  = 6;
        ctx.fillStyle   = `rgba(103,239,255,${alpha})`;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    function drawLevelUpScreen() {
      if (progScreen !== "levelUp") return;
      progScreenTimer--;
      const t = Math.max(0, 180 - progScreenTimer) / 180;
      const alpha = Math.min(1, t * 3);

      ctx.save();
      // dark overlay
      ctx.fillStyle = `rgba(0,0,0,${alpha * 0.78})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // scanlines
      for (let i = 0; i < canvas.height; i += 4) {
        ctx.fillStyle = `rgba(0,0,0,${0.08 * alpha})`;
        ctx.fillRect(0, i, canvas.width, 2);
      }

      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const compact = isMobileDevice || canvas.height < 560 || canvas.width < 840;
      const panelHalfW = Math.min(160, canvas.width / 2 - 24);

      // Glitch chromatic shift
      const glitchOff = Math.sin(Date.now() * 0.03) * 3 * alpha;

      ctx.shadowBlur = 40;
      ctx.shadowColor = "rgba(103,239,255,0.9)";

      // Top line
      ctx.fillStyle = `rgba(103,239,255,${alpha * 0.6})`;
      ctx.fillRect(cx - panelHalfW, cy - 90, panelHalfW * 2, 1);
      ctx.fillRect(cx - panelHalfW, cy + 90, panelHalfW * 2, 1);

      // Main header
      ctx.font = `bold ${Math.round(13 * alpha + 2)}px monospace`;
      ctx.fillStyle = `rgba(103,239,255,${alpha})`;
      ctx.textAlign = "center";
      ctx.fillText("SYSTEM UPGRADE COMPLETE", cx + glitchOff, cy - 60);

      // Level number — big
      ctx.shadowColor = "rgba(255,255,255,0.8)";
      ctx.font = `bold ${compact ? 40 : 52}px monospace`;
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fillText(`LEVEL ${progLevelData.level}`, cx - glitchOff * 2, cy);

      // Title
      ctx.font = `bold 14px monospace`;
      ctx.fillStyle = `rgba(255,209,102,${alpha * 0.9})`;
      ctx.shadowColor = "rgba(255,209,102,0.7)";
      ctx.fillText(GlitchProgression.getTitle(progLevelData.level), cx + glitchOff, cy + 30);

      // Subtext
      ctx.font = "12px monospace";
      ctx.fillStyle = `rgba(200,255,255,${alpha * 0.6})`;
      ctx.shadowBlur = 0;
      ctx.fillText("NEW COMBAT MODULE INSTALLED", cx, cy + 58);
      ctx.fillText(compact ? "TAP  TO  CONTINUE" : "PRESS  ENTER  TO  CONTINUE", cx, cy + 76);

      // XP bar progress
      const barW = Math.min(280, canvas.width - 60), barH = 4;
      const barX = cx - barW / 2, barY = cy + 94;
      ctx.fillStyle = `rgba(255,255,255,0.1)`;
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = `rgba(103,239,255,${alpha * 0.85})`;
      ctx.shadowColor = "rgba(103,239,255,0.8)";
      ctx.shadowBlur  = 8;
      ctx.fillRect(barX, barY, barW * GlitchProgression.xpProgress(), barH);
      ctx.shadowBlur  = 0;

      ctx.restore();

      if (progScreenTimer <= 0) {
        // Check if perk selection is queued
        const perkLevels = GlitchProgression.drainPerkChoices();
        if (perkLevels.length > 0) {
          progScreen      = "perkSelect";
          progPerkOptions = GlitchProgression.getRandomPerks(3);
          progSelectedPerk = 0;
          progScreenTimer = 0;
        } else {
          progScreen = null;
          processPendingLevelUps();
        }
      }
    }

    // Where the three perk cards go. The drawing and the touch test share it, so
    // a tap always lands on the card it looks like it is on. The row keeps clear
    // of the notch and the Dynamic Island, which used to cover the first card's edge.
    function perkCardLayout() {
      const compact = isMobileDevice || canvas.height < 560 || canvas.width < 840;
      const gap = compact ? 8 : 18;
      const edge = Math.max(40, safeInsetLeft + 8 + gap, safeInsetRight + 8 + gap);
      const cardW = Math.min(260, (canvas.width - edge * 2) / 3);
      // Shorter on the shortest screens, so the prompt under the cards clears the home bar.
      const cardH = compact ? Math.max(118, Math.min(160, canvas.height - 158 - safeInsetBottom)) : 180;
      const totalW = cardW * 3 + gap * 2;
      return {
        compact, gap, cardW, cardH,
        startX: canvas.width / 2 - totalW / 2,
        cardY: compact ? 112 : canvas.height / 2 - cardH / 2 + 20
      };
    }

    function drawPerkSelectScreen() {
      if (progScreen !== "perkSelect") return;
      const t = Math.min(1, (progScreenTimer / 30));
      progScreenTimer++;
      const alpha = Math.min(1, progScreenTimer / 20);

      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${0.88 * alpha})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // scanlines
      for (let i = 0; i < canvas.height; i += 4) {
        ctx.fillStyle = `rgba(0,0,0,${0.10 * alpha})`;
        ctx.fillRect(0, i, canvas.width, 2);
      }

      const cx = canvas.width / 2;
      const lvl = progLevelData ? progLevelData.level : GlitchProgression.level;
      const { compact, gap, cardW, cardH, startX, cardY } = perkCardLayout();

      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(255,79,216,0.9)";
      ctx.shadowBlur  = 24;
      ctx.font = "bold 12px monospace";
      ctx.fillStyle = `rgba(255,79,216,${alpha * 0.8})`;
      ctx.fillText(`LEVEL ${lvl} — NEW COMBAT MODULES AVAILABLE`, cx, 56);

      ctx.font = "bold 22px monospace";
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.shadowColor = "rgba(103,239,255,0.7)";
      ctx.fillText("SELECT AN UPGRADE", cx, 84);

      ctx.shadowBlur = 0;
      ctx.font = "10px monospace";
      ctx.fillStyle = `rgba(200,255,255,${alpha * 0.5})`;
      ctx.fillText(compact ? "TAP A MODULE TO INSTALL" : "USE [1] [2] [3] TO SELECT  //  ENTER TO CONFIRM", cx, 102);

      progPerkOptions.forEach((perk, i) => {
        const x = startX + i * (cardW + gap);
        const selected = progSelectedPerk === i;
        const borderC = selected ? "rgba(103,239,255,0.9)" : "rgba(103,239,255,0.25)";
        const bgC     = selected ? "rgba(103,239,255,0.12)" : "rgba(103,239,255,0.04)";
        const glowB   = selected ? 18 : 0;

        ctx.save();
        ctx.shadowColor = "rgba(103,239,255,0.7)";
        ctx.shadowBlur  = glowB;
        ctx.fillStyle   = bgC;
        ctx.strokeStyle = borderC;
        ctx.lineWidth   = selected ? 2 : 1;
        roundRect(ctx, x, cardY, cardW, cardH, 10);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Key label
        ctx.font = "bold 13px monospace";
        ctx.fillStyle = selected ? "rgba(255,209,102,1)" : "rgba(255,209,102,0.5)";
        ctx.textAlign = "center";
        ctx.fillText(PERK_KEYS[i], x + cardW / 2, cardY + 22);

        // Perk name
        ctx.font = "bold 12px monospace";
        ctx.fillStyle = selected ? "rgba(103,239,255,1)" : "rgba(103,239,255,0.65)";
        wrapText(ctx, perk.name, x + cardW / 2, cardY + 46, cardW - 20, 15);

        // Separator
        ctx.fillStyle = selected ? "rgba(103,239,255,0.4)" : "rgba(103,239,255,0.15)";
        ctx.fillRect(x + 16, cardY + 74, cardW - 32, 1);

        // Description
        ctx.font = `${compact ? 9 : 11}px monospace`;
        ctx.fillStyle = selected ? "rgba(220,255,255,0.85)" : "rgba(160,200,200,0.55)";
        wrapText(ctx, perk.desc, x + cardW / 2, cardY + 96, cardW - 20, compact ? 13 : 16);
        ctx.restore();
      });

      // Confirm prompt
      ctx.textAlign = "center";
      ctx.font = "bold 11px monospace";
      ctx.fillStyle = `rgba(103,239,255,${alpha * 0.6 + Math.sin(Date.now()*0.004)*0.2})`;
      ctx.fillText(compact ? "TAP TO CHOOSE" : "PRESS  ENTER  TO  INSTALL  MODULE", cx, Math.min(canvas.height - 14, cardY + cardH + 32));

      ctx.restore();
    }

    function drawMatchSummary() {
      if (progScreen !== "matchSummary" || !progSummaryData) return;
      progSummaryTimer++;
      const alpha  = Math.min(1, progSummaryTimer / 20);
      const reveal = Math.min(1, Math.max(0, (progSummaryTimer - 18) / 40));
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const d  = progSummaryData;
      const compact = summaryIsCompact();
      const safeX = summarySafeX();
      // The touch buttons sit above the strip the home bar owns.
      const buttonLift = compact ? Math.max(0, safeInsetBottom - 12) : 0;

      ctx.save();

      // Dark full-screen backdrop
      ctx.fillStyle = `rgba(0,0,0,${0.90 * alpha})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Scanlines
      for (let i = 0; i < canvas.height; i += 4) {
        ctx.fillStyle = "rgba(0,0,0,0.07)";
        ctx.fillRect(0, i, canvas.width, 2);
      }

      const winnerLabel = matchWinner === "left" ? "LEFT PLAYER WINS" : "RIGHT PLAYER WINS";
      const winnerColor = matchWinner === "left" ? "#67efff" : "#ff8fab";
      const winnerGlow  = matchWinner === "left" ? "rgba(103,239,255,0.8)" : "rgba(255,79,216,0.8)";

      // ── 1. WINNER ─────────────────────────────────────────────────────────
      ctx.textAlign = "center";
      ctx.shadowColor = winnerGlow;
      ctx.shadowBlur  = 32 * alpha;
      const winnerSize = compact
        ? Math.round(Math.min(34, Math.max(22, canvas.width * 0.047)) * alpha + 2)
        : Math.round(42 * alpha + 4);
      const winnerY = compact ? Math.max(42, canvas.height * 0.105) : cy - 118;
      ctx.font = `bold ${winnerSize}px monospace`;
      ctx.fillStyle = winnerColor;
      ctx.fillText(winnerLabel, cx, winnerY, canvas.width - safeX * 2);
      ctx.shadowBlur = 0;

      // Thin separator under winner
      ctx.fillStyle = `rgba(255,255,255,${0.12 * alpha})`;
      const separatorY = compact ? winnerY + 16 : cy - 98;
      const separatorW = Math.min(320, canvas.width - safeX * 2);
      ctx.fillRect(cx - separatorW / 2, separatorY, separatorW, 1);

      // ── 2. XP TOTAL ───────────────────────────────────────────────────────
      const xpCount  = Math.round((d.totalXP || 0) * Math.min(1, Math.max(0, (progSummaryTimer - 20) / 50)));
      ctx.shadowColor = "rgba(103,239,255,0.7)";
      ctx.shadowBlur  = 16 * reveal;
      ctx.font = `bold ${compact ? 24 : 30}px monospace`;
      ctx.fillStyle = `rgba(103,239,255,${reveal})`;
      const xpY = compact ? separatorY + 38 : cy - 66;
      ctx.fillText(`+${xpCount} XP`, cx, xpY);
      ctx.shadowBlur = 0;

      // ── 3. BREAKDOWN ──────────────────────────────────────────────────────
      const tableHalfW = Math.min(120, canvas.width / 2 - safeX);
      // What was unlocked. On a small screen the columns either side of the table
      // belong to the Daily Glitch card and to the coin and achievement notices,
      // so a line too long for the middle gives each item a line of its own.
      const newCosmetics = d.newCosmetics || [];
      const cosmeticNames = newCosmetics.length > 3
        ? [`${newCosmetics.length} NEW COSMETICS`]
        : newCosmetics.map(c => `${c.item.name} ${GlitchCosmetics.SLOT_INFO[c.slot].noun}${c.mastered ? " GOLD TRIM" : ""}`);
      const cosmeticMaxW = compact ? tableHalfW * 2 + 16 : canvas.width - safeX * 2;
      let cosmeticLines = cosmeticNames.length ? [`UNLOCKED: ${cosmeticNames.join("  ·  ")}`] : [];
      ctx.font = `bold ${compact ? 11 : 13}px monospace`;
      if (compact && cosmeticNames.length > 1 && ctx.measureText(cosmeticLines[0]).width > cosmeticMaxW) {
        cosmeticLines = cosmeticNames.map((name, i) => (i === 0 ? `UNLOCKED: ${name}` : name));
      }
      ctx.font = `${compact ? 10 : 11}px monospace`;
      let reasons = Object.entries(d.breakdown || {});
      const promptReserve = compact ? 76 + buttonLift : 60;
      const cosmeticReserve = cosmeticLines.length ? 36 + (cosmeticLines.length - 1) * 13 : 0;
      const dailyReserve = d.daily && !compact ? 38 : 0;   // on a phone it goes beside the table, not under it
      const levelReserve = (d.levelBefore !== d.levelAfter ? (compact ? 48 : 50) : 12) + cosmeticReserve + dailyReserve;
      const rowsRoom = canvas.height - (xpY + 24) - promptReserve - levelReserve;
      if (compact) {
        // A full match earns XP ten different ways. Where that many rows would run
        // into the buttons, the biggest stay and the rest share one line.
        const maxRows = Math.max(2, Math.floor(rowsRoom / 13));
        if (reasons.length > maxRows) {
          const kept = reasons.map((entry, i) => ({ entry, i }))
            .sort((a, b) => b.entry[1] - a.entry[1] || a.i - b.i)
            .slice(0, maxRows - 1)
            .sort((a, b) => a.i - b.i)
            .map((x) => x.entry);
          const rest = reasons.filter((entry) => !kept.includes(entry));
          reasons = kept.concat([[`${rest.length} more`, rest.reduce((sum, entry) => sum + entry[1], 0)]]);
        }
      }
      const rowH = compact
        ? Math.max(13, Math.min(19, rowsRoom / Math.max(1, reasons.length)))
        : 21;
      const tableTop = compact ? xpY + 25 : cy - 40;
      reasons.forEach(([reason, amt], i) => {
        const ra = Math.min(1, Math.max(0, (progSummaryTimer - 28 - i * 5) / 18));
        if (ra <= 0) return;
        const rowY = tableTop + i * rowH;
        const label = reason.replace(/([A-Z])/g, " $1").toUpperCase().trim();
        ctx.textAlign = "left";
        ctx.fillStyle = `rgba(160,220,220,${ra * 0.65})`;
        ctx.fillText(label, cx - tableHalfW, rowY);
        ctx.textAlign = "right";
        ctx.fillStyle = `rgba(103,239,255,${ra * 0.90})`;
        ctx.fillText(`+${amt}`, cx + tableHalfW, rowY);
      });

      // Thin separator above level line
      const afterTable = tableTop + reasons.length * rowH + 8;
      if (reveal > 0.2) {
        ctx.fillStyle = `rgba(255,255,255,${0.10 * reveal})`;
        ctx.fillRect(cx - tableHalfW, afterTable, tableHalfW * 2, 1);
      }

      // ── 4. LEVEL CHANGE (if any) ──────────────────────────────────────────
      if (d.levelBefore !== d.levelAfter) {
        const la = Math.min(1, Math.max(0, (progSummaryTimer - 50 - reasons.length * 5) / 20));
        ctx.textAlign = "center";
        ctx.shadowColor = "rgba(255,209,102,0.9)";
        ctx.shadowBlur  = 12 * la;
        ctx.font = `bold ${compact ? 12 : 14}px monospace`;
        ctx.fillStyle = `rgba(255,209,102,${la})`;
        ctx.fillText(`LEVEL ${d.levelBefore}  →  LEVEL ${d.levelAfter}`, cx, afterTable + 22);
        ctx.shadowBlur = 0;
        ctx.font = `${compact ? 10 : 11}px monospace`;
        ctx.fillStyle = `rgba(200,255,200,${la * 0.7})`;
        ctx.fillText(GlitchProgression.getTitle(d.levelAfter), cx, afterTable + 40);
      }

      // ── 4b. NEW COSMETICS (if any) ────────────────────────────────────────
      if (cosmeticLines.length) {
        const ca = Math.min(1, Math.max(0, (progSummaryTimer - 58 - reasons.length * 5) / 20));
        const cosY = afterTable + (d.levelBefore !== d.levelAfter ? 64 : 22);
        ctx.textAlign = "center";
        ctx.shadowColor = "rgba(255,79,216,0.9)";
        ctx.shadowBlur = 10 * ca;
        ctx.font = `bold ${compact ? 11 : 13}px monospace`;
        ctx.fillStyle = `rgba(255,143,216,${ca})`;
        cosmeticLines.forEach((line, i) => ctx.fillText(line, cx, cosY + i * 13, cosmeticMaxW));
        ctx.shadowBlur = 0;
        ctx.font = `${compact ? 9 : 10}px monospace`;
        ctx.fillStyle = `rgba(255,225,160,${ca * 0.7})`;
        // The hint is the first thing to go where the shortest screens run out of room.
        const hintY = cosY + 16 + (cosmeticLines.length - 1) * 13;
        if (!compact || hintY < canvas.height - 54 - buttonLift - 6) ctx.fillText("EQUIP IT FROM THE STORE", cx, hintY);
      }

      // ── 4c. DAILY GLITCH (iPhone app) ─────────────────────────────────────
      if (d.daily) {
        const da = Math.min(1, Math.max(0, (progSummaryTimer - 62 - reasons.length * 5) / 20));
        const best = d.daily.newBest ? "YOUR BEST TODAY" : `BEST TODAY ${d.daily.best}`;
        ctx.textAlign = "center";
        if (compact) {
          // A phone has no room left under the table, so the result gets the column to its left.
          const colW = Math.min(170, cx - tableHalfW - 14 - safeX);
          const colX = safeX + colW / 2;
          const top = tableTop + 22;
          ctx.globalAlpha = da;
          ctx.fillStyle = "rgba(255,209,102,0.06)";
          ctx.strokeStyle = "rgba(255,209,102,0.45)";
          ctx.lineWidth = 1;
          roundRect(ctx, safeX, top, colW, 106, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ffd166";
          ctx.font = "bold 11px monospace";
          ctx.fillText("DAILY GLITCH", colX, top + 20, colW - 12);
          ctx.shadowColor = "rgba(255,209,102,0.9)";
          ctx.shadowBlur = 10;
          ctx.font = "bold 24px monospace";
          ctx.fillText(String(d.daily.score), colX, top + 48, colW - 12);
          ctx.shadowBlur = 0;
          ctx.font = "9px monospace";
          ctx.fillStyle = "rgba(255,225,160,0.85)";
          ctx.fillText(best, colX, top + 64, colW - 12);
          ctx.fillStyle = "rgba(225,240,255,0.7)";
          d.daily.notes.forEach((line, i) => ctx.fillText(line, colX, top + 82 + i * 13, colW - 12));
          ctx.globalAlpha = 1;
        } else {
          const dailyY = afterTable + (d.levelBefore !== d.levelAfter ? 64 : 22) + (newCosmetics.length ? 38 : 0);
          ctx.shadowColor = "rgba(255,209,102,0.9)";
          ctx.shadowBlur = 10 * da;
          ctx.font = "bold 14px monospace";
          ctx.fillStyle = `rgba(255,209,102,${da})`;
          ctx.fillText(`DAILY GLITCH  ${d.daily.score}  //  ${best}`, cx, dailyY, canvas.width - safeX * 2);
          ctx.shadowBlur = 0;
          ctx.font = "10px monospace";
          ctx.fillStyle = `rgba(255,225,160,${da * 0.75})`;
          ctx.fillText(d.daily.notes.join("  //  "), cx, dailyY + 16, canvas.width - safeX * 2);
        }
      }

      // ── 5. PRESS R ────────────────────────────────────────────────────────
      const showPrompt = progSummaryTimer > 55;
      if (showPrompt) {
        const pa = Math.min(1, (progSummaryTimer - 55) / 18) * (0.65 + Math.sin(Date.now() * 0.004) * 0.28);
        ctx.textAlign = "center";
        if (compact) {
          const gap = 10;
          const buttonY = canvas.height - 54 - buttonLift;
          const buttonH = 38;
          const buttonW = (canvas.width - safeX * 2 - gap) / 2;
          const drawTouchButton = (x, label, color, fill) => {
            ctx.shadowColor = color;
            ctx.shadowBlur = 7;
            ctx.fillStyle = fill;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1;
            roundRect(ctx, x, buttonY, buttonW, buttonH, 8);
            ctx.fill();
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.fillStyle = color;
            ctx.font = "bold 11px monospace";
            ctx.fillText(label, x + buttonW / 2, buttonY + 24);
          };
          ctx.globalAlpha = pa;
          drawTouchButton(safeX, "MENU", "#ffd27a", "rgba(255,209,102,0.09)");
          drawTouchButton(safeX + buttonW + gap, "LEVEL DETAILS", "#67efff", "rgba(103,239,255,0.09)");
          ctx.globalAlpha = 1;
          ctx.restore();
          return;
        }
        ctx.shadowColor = "rgba(255,209,102,0.6)";
        ctx.shadowBlur  = 8;
        ctx.font = "bold 13px monospace";
        ctx.fillStyle = `rgba(255,209,102,${pa})`;
        ctx.fillText("PRESS  R  —  RETURN  TO  MENU", cx, canvas.height - 38);
        ctx.shadowBlur = 0;
        ctx.font = "10px monospace";
        ctx.fillStyle = `rgba(103,239,255,${pa * 0.5})`;
        ctx.fillText("ENTER  —  VIEW  LEVEL  DETAILS", cx, canvas.height - 20);
      }

      ctx.restore();
    }

    // Helper: rounded rect
    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    // Helper: wrapped text
    function wrapText(ctx, text, cx, y, maxW, lineH) {
      const words = text.split(" ");
      let line = "";
      words.forEach(word => {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test).width > maxW) {
          ctx.fillText(line, cx, y);
          line = word;
          y += lineH;
        } else {
          line = test;
        }
      });
      if (line) ctx.fillText(line, cx, y);
    }


    // ═══════════════════════════════════════════════════════════════════════
    // GLITCH WALL SYSTEM — Sentient Arena Corruption
    // ═══════════════════════════════════════════════════════════════════════
    const WALL_CHUNK = 9; // base pixel-chunk size

    function makeWallChunks(w, h) {
      const chunks = [];
      for (let py = 0; py < h; py += WALL_CHUNK) {
        for (let px = 0; px < w; px += WALL_CHUNK) {
          if (Math.random() < 0.78) {
            const jx = (Math.random() - 0.5) * 3;
            const jy = (Math.random() - 0.5) * 3;
            const cw = WALL_CHUNK - 1 + Math.floor(Math.random() * 3);
            const ch = WALL_CHUNK - 1 + Math.floor(Math.random() * 3);
            const r = Math.random();
            chunks.push({
              ox: px + jx, oy: py + jy, w: cw, h: ch,
              color: r < 0.52 ? "#00c4d4" : r < 0.80 ? "#ff4fd8" : "#ffffff",
              base:  0.70 + Math.random() * 0.30,
              spd:   0.07 + Math.random() * 0.14,
              phase: Math.random() * Math.PI * 2
            });
          }
        }
      }
      return chunks;
    }

    function makeWallFragments(wall) {
      const frags = [];
      for (const c of wall.chunks) {
        if (Math.random() < 0.65) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.5 + Math.random() * 3.5;
          const life = 22 + Math.floor(Math.random() * 24);
          frags.push({
            x: wall.x + c.ox + c.w / 2,
            y: wall.y + c.oy + c.h / 2,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
            w: c.w, h: c.h,
            color: c.color,
            alpha: 1, life, maxLife: life,
            rot: (Math.random() - 0.5) * 0.28, angle: 0
          });
        }
      }
      return frags;
    }

    function wallSpawnOK(wx, wy, ww, wh) {
      // Keep away from goal edges
      if (wx < leftX + paddleW + 52) return false;
      if (wx + ww > rightX - 52)     return false;
      const band = courtBand();
      if (wy < band.top + 24 || wy + wh > band.bottom - 24) return false;

      // Generous padding around each paddle (so they never trap a paddle)
      const PAD = 64;
      const lOverlap = wx < leftX + paddleW + PAD && wx + ww > leftX - PAD &&
                       wy < leftY + paddleH + PAD && wy + wh > leftY - PAD;
      const rOverlap = wx < rightX + paddleW + PAD && wx + ww > rightX - PAD &&
                       wy < rightY + paddleH + PAD && wy + wh > rightY - PAD;
      if (lOverlap || rOverlap) return false;

      // Safe distance from ball
      const bSafe = 110;
      if (Math.abs(ballX - (wx + ww / 2)) < bSafe &&
          Math.abs(ballY - (wy + wh / 2)) < bSafe) return false;

      // Don't spawn directly in ball's immediate path
      const LOOK = 160;
      if (vx < 0 && wx < ballX && wx + ww > ballX - LOOK &&
          wy < ballY + 28 && wy + wh > ballY - 28) return false;
      if (vx > 0 && wx + ww > ballX && wx < ballX + LOOK &&
          wy < ballY + 28 && wy + wh > ballY - 28) return false;

      // Not on top of anything the map has put on the court
      if (!clearOfObstacles(wx, wy, ww, wh, 16)) return false;

      // No overlap with existing walls
      for (const e of glitchWalls) {
        if (e.phase === 'dying') continue;
        if (wx < e.x + e.w + 18 && wx + ww > e.x - 18 &&
            wy < e.y + e.h + 18 && wy + wh > e.y - 18) return false;
      }
      return true;
    }

    function trySpawnGlitchWall() {
      if (!rules.glitchWalls || roundFrozen || !modeSelected || gameOver || bossModeActive || finalScoreCinematic) return;
      if (arenaRules.id === "archive" && ArenaRules.archiveQuiet(arenaRules)) return;   // nor glitch walls
      const hr = getHeatRatio();
      if (hr < 0.30) return;

      const maxWalls = hr < 0.50 ? 1 : hr < 0.65 ? 2 : hr < 0.80 ? 3 : 5;
      const active = glitchWalls.filter(w => w.phase !== 'dying').length;
      if (active >= maxWalls) return;

      const safeX1 = leftX + paddleW + 55;
      const safeX2 = rightX - 55;
      const safeY1 = courtBand().top + 28;
      const safeY2 = courtBand().bottom - 28;

      for (let attempt = 0; attempt < 14; attempt++) {
        const horiz = Math.random() < 0.55;
        const ww = horiz ? 44 + Math.floor(Math.random() * 72) : 18 + Math.floor(Math.random() * 26);
        const wh = horiz ? 16 + Math.floor(Math.random() * 22) : 40 + Math.floor(Math.random() * 68);
        const wx = safeX1 + Math.floor(Math.random() * Math.max(1, safeX2 - safeX1 - ww));
        const wy = safeY1 + Math.floor(Math.random() * Math.max(1, safeY2 - safeY1 - wh));
        if (!wallSpawnOK(wx, wy, ww, wh)) continue;

        const warnDur  = 28 + Math.floor(Math.random() * 32);
        const solidDur = 200 + Math.floor(hr * 180 + Math.random() * 120);
        glitchWalls.push({
          x: wx, y: wy, w: ww, h: wh,
          phase: 'warning',
          warningTimer: warnDur, warningMax: warnDur,
          solidTimer: solidDur,
          dyingTimer: 0, dyingMax: 52,
          chunks: makeWallChunks(ww, wh),
          fragments: [],
          rgbOff: 1 + Math.floor(Math.random() * 3),
          scanOff: Math.floor(Math.random() * 8)
        });
        return;
      }
    }

    function updateGlitchWalls() {
      for (let i = glitchWalls.length - 1; i >= 0; i--) {
        const wall = glitchWalls[i];
        if (wall.phase === 'warning') {
          if (--wall.warningTimer <= 0) wall.phase = 'solid';
        } else if (wall.phase === 'solid') {
          if (--wall.solidTimer <= 0) {
            wall.phase = 'dying';
            wall.dyingTimer = wall.dyingMax;
            wall.fragments = makeWallFragments(wall);
          }
        } else { // dying
          for (let j = wall.fragments.length - 1; j >= 0; j--) {
            const f = wall.fragments[j];
            f.x += f.vx; f.y += f.vy;
            f.vy += 0.11; f.vx *= 0.96;
            f.angle += f.rot;
            f.alpha = f.life / f.maxLife;
            if (--f.life <= 0) wall.fragments.splice(j, 1);
          }
          if (--wall.dyingTimer <= 0 && wall.fragments.length === 0) {
            glitchWalls.splice(i, 1);
          }
        }
      }
    }

    // Did the ball's path this frame enter the wall from outside? Returns where
    // it first touched and which face it came through, or null.
    function sweptWallEntry(wall) {
      if (wallSweepFromX === null) return null;
      const x0 = wallSweepFromX, y0 = wallSweepFromY;
      const dx = ballX - x0, dy = ballY - y0;
      if (Math.hypot(dx, dy) > 400) return null; // a teleport or reset, not a move
      const minX = wall.x - BALL_R, maxX = wall.x + wall.w + BALL_R;
      const minY = wall.y - BALL_R, maxY = wall.y + wall.h + BALL_R;
      if (x0 > minX && x0 < maxX && y0 > minY && y0 < maxY) return null; // started inside
      let tEnter = 0, tExit = 1, axis = null;
      for (const [p, d, lo, hi, name] of [[x0, dx, minX, maxX, "x"], [y0, dy, minY, maxY, "y"]]) {
        if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return null; continue; }
        let t1 = (lo - p) / d, t2 = (hi - p) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        if (t1 > tEnter) { tEnter = t1; axis = name; }
        tExit = Math.min(tExit, t2);
        if (tEnter >= tExit) return null;
      }
      if (!axis) return null;
      const face = axis === "x" ? (dx > 0 ? "L" : "R") : (dy > 0 ? "T" : "B");
      return { x: x0 + dx * tEnter, y: y0 + dy * tEnter, face };
    }

    function checkGlitchWallCollisions() {
      for (const wall of glitchWalls) {
        if (wall.phase !== 'solid') continue;
        const wL = wall.x, wR = wall.x + wall.w;
        const wT = wall.y, wB = wall.y + wall.h;
        // Bounce off the face the ball actually came through. Judging by the
        // shallowest overlap alone sends a fast ball out the back of a thin wall.
        const entry = sweptWallEntry(wall);
        let face;
        if (entry) {
          ballX = entry.x; ballY = entry.y;
          face = entry.face;
        } else {
          const bL = ballX - BALL_R, bR = ballX + BALL_R;
          const bT = ballY - BALL_R, bB = ballY + BALL_R;
          if (bR <= wL || bL >= wR || bB <= wT || bT >= wB) continue;
          const dL = bR - wL, dR = wR - bL, dT = bB - wT, dB = wB - bT;
          const mn = Math.min(dL, dR, dT, dB);
          face = mn === dL ? "L" : mn === dR ? "R" : mn === dT ? "T" : "B";
        }
        if      (face === "L") { if (vx > 0) ballOwner = "neutral"; vx = -Math.abs(vx); ballX = wL - BALL_R - 1; }
        else if (face === "R") { if (vx < 0) ballOwner = "neutral"; vx =  Math.abs(vx); ballX = wR + BALL_R + 1; }
        else if (face === "T") { vy = -Math.abs(vy); ballY = wT - BALL_R - 1; }
        else                { vy =  Math.abs(vy); ballY = wB + BALL_R + 1; }

        // Shatter on ball contact
        wall.phase = 'dying';
        wall.dyingTimer = wall.dyingMax;
        wall.fragments = makeWallFragments(wall);
        glitchPulse = Math.max(glitchPulse, 16);
        triggerCameraKick((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, 0.009);
        pongAudio.glitch();
        break;
      }
      wallSweepFromX = null; // only this frame's move is swept
    }

    function drawGlitchWalls() {
      if (!glitchWalls.length) return;
      const now = Date.now();
      ctx.save();

      for (const wall of glitchWalls) {

        if (wall.phase === 'warning') {
          const prog = 1 - wall.warningTimer / wall.warningMax;
          // Rapid flicker — sin wave at high frequency
          const flicker = Math.sin(now * 0.045 + prog * 22) > 0.15;
          if (!flicker) continue;
          const alpha = 0.12 + prog * 0.38;
          const ro = wall.rgbOff * (1.4 - prog);

          for (const c of wall.chunks) {
            if (Math.sin(now * 0.09 + c.phase) < 0) continue;
            // RGB split ghost
            ctx.globalAlpha = alpha * 0.55;
            ctx.fillStyle = "#ff0040";
            ctx.fillRect(wall.x + c.ox - ro, wall.y + c.oy, c.w, c.h);
            ctx.fillStyle = "#00ffff";
            ctx.fillRect(wall.x + c.ox + ro, wall.y + c.oy, c.w, c.h);
            // Main chunk
            ctx.globalAlpha = alpha;
            ctx.fillStyle = c.color;
            ctx.fillRect(wall.x + c.ox, wall.y + c.oy, c.w, c.h);
          }

          // Animated scanlines
          ctx.globalAlpha = 0.20 * alpha;
          ctx.fillStyle = "#ffffff";
          const scanStart = (now * 0.06 + wall.scanOff) % 6;
          for (let sy = wall.y + scanStart; sy < wall.y + wall.h; sy += 6) {
            ctx.fillRect(wall.x, sy, wall.w, 1);
          }
          // Pixel static noise
          ctx.globalAlpha = 0.12 * alpha;
          for (let n = 0; n < 6; n++) {
            ctx.fillStyle = Math.random() > 0.5 ? "#00c4d4" : "#ff4fd8";
            ctx.fillRect(
              wall.x + Math.random() * wall.w,
              wall.y + Math.random() * wall.h,
              Math.random() * 4 + 1, Math.random() * 4 + 1
            );
          }
          ctx.globalAlpha = 1;

        } else if (wall.phase === 'solid') {
          for (const c of wall.chunks) {
            const flicker = Math.sin(now * c.spd + c.phase);
            const alpha = c.base * (0.82 + flicker * 0.18);
            if (alpha < 0.08) continue;
            ctx.globalAlpha = alpha;

            // Occasional per-chunk RGB split
            if (flicker > 0.72 && wall.rgbOff >= 2) {
              ctx.fillStyle = "rgba(255,0,64,0.55)";
              ctx.fillRect(wall.x + c.ox - wall.rgbOff, wall.y + c.oy, c.w, c.h);
              ctx.fillStyle = "rgba(0,255,255,0.55)";
              ctx.fillRect(wall.x + c.ox + wall.rgbOff, wall.y + c.oy, c.w, c.h);
            }
            ctx.shadowColor = c.color === "#ff4fd8" ? "rgba(255,79,216,0.75)" : "rgba(103,239,255,0.75)";
            ctx.shadowBlur = 5;
            ctx.fillStyle = c.color;
            ctx.fillRect(wall.x + c.ox, wall.y + c.oy, c.w, c.h);
          }
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;

          // Moving scanline through wall body
          const scanY = wall.y + (now * 0.055 + wall.scanOff) % (wall.h + 6);
          ctx.globalAlpha = 0.20;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(wall.x, scanY, wall.w, 2);
          ctx.globalAlpha = 1;

          // Jagged live edges (top/bottom corruption fringe)
          ctx.globalAlpha = 0.30;
          ctx.fillStyle = "#00c4d4";
          for (let ex = wall.x; ex < wall.x + wall.w; ex += 4) {
            const n = Math.sin(now * 0.018 + ex * 0.35) * 3;
            ctx.fillRect(ex, wall.y + n, 3, 2);
            ctx.fillRect(ex, wall.y + wall.h + n - 2, 3, 2);
          }
          ctx.globalAlpha = 1;

        } else { // dying — scattered fragments
          for (const f of wall.fragments) {
            ctx.save();
            ctx.translate(f.x, f.y);
            ctx.rotate(f.angle);
            ctx.globalAlpha = f.alpha;
            ctx.shadowColor = f.color;
            ctx.shadowBlur = 5;
            ctx.fillStyle = f.color;
            ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
            ctx.restore();
          }
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    function clearGlitchWalls() {
      glitchWalls = [];
      glitchWallSpawnCooldown = 240;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // ARENA SYSTEM — Registry, State, Matrix Mainframe Renderer
    // ═══════════════════════════════════════════════════════════════════════

    // ── Registry: add new arenas here ──────────────────────────────────────
    const ARENA_REGISTRY = [
      {
        id:       "classic",
        name:     "GLITCH ARENA",
        subtitle: "Standard // Default",
        desc:     "The original corrupted battleground. Pure pong. Maximum chaos.",
        tags:     ["Classic", "Balanced"],
        accent:   "#71efff",
        gradient: "linear-gradient(135deg,rgba(3,14,20,0.9) 0%,rgba(0,30,40,0.7) 100%)",
        hasOverlay: false,
        init:     null,
        cleanup:  null
      },
      {
        id:       "matrix",
        name:     "MATRIX MAINFRAME",
        subtitle: "Digital Simulation // Unstable",
        desc:     "Inside the code. Reality becomes suspect. The simulation is aware of you.",
        tags:     ["Digital Rain", "Data Streams", "Heat Unstable"],
        accent:   "#50fa7b",
        gradient: "linear-gradient(135deg,rgba(0,8,0,0.95) 0%,rgba(0,24,8,0.8) 100%)",
        hasOverlay: true,
        init:     initMatrixArena,
        cleanup:  cleanupMatrixArena
      },
      {
        id:       "construct",
        name:     "THE CONSTRUCT",
        subtitle: "Energy Grid // Corrupting",
        desc:     "A flawless neon simulation slowly breaking apart under the pressure of the rally.",
        tags:     ["Energy Grid", "Cyan Void", "Heat Reactive"],
        accent:   "#58ecff",
        gradient: "linear-gradient(135deg,rgba(0,9,18,0.96) 0%,rgba(0,36,55,0.78) 100%)",
        hasOverlay: true,
        init:     initConstructArena,
        cleanup:  cleanupConstructArena
      },
      {
        id:       "blackhole",
        name:     "BLACK-HOLE NEXUS",
        subtitle: "Deep Space // Gravity Corrupt",
        desc:     "A cosmic convergence point where corrupted data meets astronomical chaos.",
        tags:     ["Gravity Zone", "Cosmic Glitch", "Heat Anomalies"],
        accent:   "#b100d3",
        gradient: "linear-gradient(135deg,rgba(0,18,51,0.96) 0%,rgba(28,0,48,0.82) 100%)",
        hasOverlay: true,
        init:     initBlackHoleNexusArena,
        cleanup:  cleanupBlackHoleNexusArena
      },
      // The four court maps change the walls. `courtRules` marks an arena whose
      // rules are in glitchpong-arenas.js; its drawing is under COURT MAPS below.
      {
        id:       "penalty",
        name:     "PENALTY BOX",
        subtitle: "Goal Mouths // Solid Posts",
        desc:     "Only the middle of each end wall is a goal. Hit the post and your own shot comes back for you.",
        tags:     ["Goal Posts", "Own-Goal Risk", "Critical Drift"],
        accent:   "#ffe066",
        gradient: "linear-gradient(135deg,rgba(4,18,12,0.96) 0%,rgba(18,40,20,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "overflow",
        name:     "STACK OVERFLOW",
        subtitle: "No Ceiling // No Floor",
        desc:     "The top and bottom edges wrap. The ball leaves one and comes back through the other.",
        tags:     ["Wraparound", "Seam Shift", "Heat Reactive"],
        accent:   "#ff9d3c",
        gradient: "linear-gradient(135deg,rgba(20,10,3,0.96) 0%,rgba(48,22,4,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "leak",
        name:     "MEMORY LEAK",
        subtitle: "Closing Walls // Per Return",
        desc:     "Every return costs the court a little height. Score and it is all freed at once.",
        tags:     ["Shrinking Court", "Long Rallies", "Corridor"],
        accent:   "#ff6b6b",
        gradient: "linear-gradient(135deg,rgba(11,6,18,0.96) 0%,rgba(46,10,22,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "defrag",
        name:     "DEFRAG",
        subtitle: "Jagged Walls // Rearranging",
        desc:     "Slanted blocks line the top and bottom and move between points. No two serves bounce the same.",
        tags:     ["Slanted Blocks", "New Angles", "Heat Shifts"],
        accent:   "#5aa9ff",
        gradient: "linear-gradient(135deg,rgba(3,10,22,0.96) 0%,rgba(6,24,56,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      // The four ball maps leave the walls alone and change the ball, or the
      // paddles that meet it. Their rules are in glitchpong-arenas.js too.
      {
        id:       "freefall",
        name:     "FREEFALL",
        subtitle: "Gravity On // Until It Flips",
        desc:     "The ball falls, arcs and bounces off the floor. At Critical Heat the floor becomes the ceiling.",
        tags:     ["Gravity", "Arcing Shots", "Critical Flip"],
        accent:   "#c9a7ff",
        gradient: "linear-gradient(135deg,rgba(10,6,24,0.96) 0%,rgba(30,16,62,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "coolant",
        name:     "COOLANT LEAK",
        subtitle: "Frozen Floor // Melting",
        desc:     "Paddles slide on ice and keep going when you let go. Heat melts it, but the ball is faster by then.",
        tags:     ["Sliding Paddles", "Momentum", "Heat Melts Ice"],
        accent:   "#a8ecff",
        gradient: "linear-gradient(135deg,rgba(4,18,26,0.96) 0%,rgba(10,44,58,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "rooftop",
        name:     "ROOFTOP",
        subtitle: "Night Storm // Gusting",
        desc:     "Wind carries the ball along the court. Watch the rain: it leans the way the wind is blowing.",
        tags:     ["Wind Gusts", "Read The Rain", "Lightning"],
        accent:   "#aab8d6",
        gradient: "linear-gradient(135deg,rgba(7,11,22,0.96) 0%,rgba(22,30,52,0.8) 100%)",
        hasOverlay: true,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "beat",
        name:     "BEAT DROP",
        subtitle: "On The Beat // Faster",
        desc:     "The court pulses in time. A return that lands on the beat comes off faster, and Heat speeds the tempo up.",
        tags:     ["Rhythm", "Beat Boost", "Tempo Rises"],
        accent:   "#c6ff3d",
        gradient: "linear-gradient(135deg,rgba(7,6,13,0.96) 0%,rgba(28,36,8,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      // The four object maps put something solid in the middle of the court.
      {
        id:       "bricks",
        name:     "BREAKPOINT CROSSOVER",
        subtitle: "Brick Wall // Centre Line",
        desc:     "A column of bricks splits the court. Hit one and it breaks, and the ball comes back. The gap it leaves may hold a power-up.",
        tags:     ["Bricks", "Power-Up Drops", "Heat Regrows"],
        accent:   "#ff4f7b",
        gradient: "linear-gradient(135deg,rgba(14,6,16,0.96) 0%,rgba(52,10,30,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "tilt",
        name:     "TILT",
        subtitle: "Pinball Table // Bumpers",
        desc:     "Lit bumpers kick the ball away faster than it arrived. Heat lights more of them.",
        tags:     ["Bumpers", "Faster Kicks", "Heat Lights More"],
        accent:   "#f2f4ff",
        gradient: "linear-gradient(135deg,rgba(16,6,12,0.96) 0%,rgba(48,12,26,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "portal",
        name:     "QUANTUM SHIFT",
        subtitle: "Linked Portals // In One, Out The Other",
        desc:     "The ball goes into one portal and comes out of the other at the same speed. At high Heat the portals start to roam.",
        tags:     ["Portals", "Same Speed", "Heat Moves Them"],
        accent:   "#2ee6c5",
        gradient: "linear-gradient(135deg,rgba(3,14,16,0.96) 0%,rgba(6,44,44,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "train",
        name:     "LAST TRAIN",
        subtitle: "Centre Track // On A Schedule",
        desc:     "A train runs down the middle of the court. The signals flash before it comes. Heat brings expresses: faster and more often.",
        tags:     ["Train", "Signals", "Heat Express"],
        accent:   "#8f9bff",
        gradient: "linear-gradient(135deg,rgba(8,9,20,0.96) 0%,rgba(22,24,58,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      // Two maps change what the players can see, and two tell a story.
      {
        id:       "echo",
        name:     "ECHO",
        subtitle: "Ghost Balls // Which Is Real",
        desc:     "Every return sends out ghosts that replay earlier shots. They are faint at first and nearly solid at Critical Heat.",
        tags:     ["Decoys", "Replayed Shots", "Heat Solidifies"],
        accent:   "#b79bff",
        gradient: "linear-gradient(135deg,rgba(9,7,22,0.96) 0%,rgba(26,18,60,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "panic",
        name:     "KERNEL PANIC",
        subtitle: "Lights Out // Ball Light Only",
        desc:     "The court is dark. The ball lights a small circle round itself, and every hit flashes the lights on for a moment.",
        tags:     ["Blackout", "Hit Flashes", "Heat Dims"],
        accent:   "#ff5b5b",
        gradient: "linear-gradient(135deg,rgba(6,3,5,0.98) 0%,rgba(34,6,10,0.85) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "archive",
        name:     "ARCHIVE BUILD 0.1",
        subtitle: "The Prototype // Amber Screen",
        desc:     "The first build: a square ball, two bars and nothing else. As Heat rises, the game it became breaks through.",
        tags:     ["Monochrome", "No Glitches", "Heat Bleeds In"],
        accent:   "#ffb000",
        gradient: "linear-gradient(135deg,rgba(12,8,0,0.97) 0%,rgba(44,28,0,0.8) 100%)",
        hasOverlay: false,
        courtRules: true,
        init:     null,
        cleanup:  null
      },
      {
        id:       "lair",
        name:     "THE EYE'S LAIR",
        subtitle: "It Is Always Watching // It Comes Sooner",
        desc:     "The Eye fills the court and follows the ball all match. Here it arrives at 70% Heat.",
        tags:     ["The Eye", "Early Arrival", GLITCH_STANDALONE ? "Survivor Reward" : "Gauntlet Reward"],
        accent:   "#d06bff",
        gradient: "linear-gradient(135deg,rgba(14,4,18,0.97) 0%,rgba(48,8,52,0.82) 100%)",
        hasOverlay: false,
        courtRules: true,
        eyeReward: true,      // locked until the Eye Gauntlet (arcade cabinet 11) has been cleared
        init:     null,
        cleanup:  null
      }
    ].filter(arena => !arena.courtRules || ArenaRules);   // no rules file, none of these maps

    let currentArenaId = "classic";
    let pendingTwoPlayer = false;

    function getArena() {
      return ARENA_REGISTRY.find(a => a.id === currentArenaId) || ARENA_REGISTRY[0];
    }

    const blackHoleState = {
      frame: 0,
      initialized: false,
      stars: [],
      anomalies: [],
      microHoles: [],
      anomalyCooldown: 120,
      microCooldown: 260,
      radialGlitchFrames: 0,
      radialGlitchTier: 0
    };

    function initBlackHoleNexusArena() {
      blackHoleState.frame = 0;
      blackHoleState.stars = [];
      blackHoleState.anomalies = [];
      blackHoleState.microHoles = [];
      blackHoleState.anomalyCooldown = 120;
      blackHoleState.microCooldown = 260;
      blackHoleState.radialGlitchFrames = 0;
      blackHoleState.radialGlitchTier = 0;
      const W = Math.max(1, canvas.width || 1920);
      const H = Math.max(1, canvas.height || 1080);
      for (let i = 0; i < 170; i++) {
        blackHoleState.stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          depth: 0.35 + Math.random() * 1.65,
          size: 0.7 + Math.random() * 1.8,
          twinkle: Math.random() * Math.PI * 2,
          tint: Math.random() < 0.55 ? "177,0,211" : Math.random() < 0.82 ? "225,120,255" : "225,232,255"
        });
      }
      blackHoleState.initialized = true;
    }

    function cleanupBlackHoleNexusArena() {
      blackHoleState.initialized = false;
      blackHoleState.stars = [];
      blackHoleState.anomalies = [];
      blackHoleState.microHoles = [];
      blackHoleState.radialGlitchFrames = 0;
    }

    function resetBlackHoleNexusGameplay() {
      blackHoleState.anomalies = [];
      blackHoleState.microHoles = [];
      blackHoleState.anomalyCooldown = 110 + Math.floor(Math.random() * 120);
      blackHoleState.microCooldown = 260 + Math.floor(Math.random() * 180);
      blackHoleState.radialGlitchFrames = 0;
      blackHoleState.radialGlitchTier = 0;
    }

    function drawBlackHoleBackdrop(hr) {
      if (!blackHoleState.initialized) initBlackHoleNexusArena();
      const W = canvas.width, H = canvas.height;
      const cx = W / 2, cy = H / 2;
      const f = ++blackHoleState.frame;
      const quality = getVisualQualityScale();
      const maxR = Math.hypot(W, H) * 0.58;
      const coreR = Math.min(W, H) * (0.060 + hr * 0.026 + (preBossActive ? 0.035 : 0));
      const spin = f * (0.0048 + hr * 0.0032); // positive canvas rotation = clockwise

      // The Nexus is now the inside of the black hole: near-total black with
      // purple structure, not a space scene with a black hole sitting in it.
      const voidGrad = ctx.createRadialGradient(cx, cy, coreR * 0.5, cx, cy, maxR);
      voidGrad.addColorStop(0, "rgba(0,0,0,1)");
      voidGrad.addColorStop(0.34, "rgba(2,0,8,0.99)");
      voidGrad.addColorStop(0.68, "rgba(5,0,13,0.98)");
      voidGrad.addColorStop(1, "rgba(0,0,0,1)");
      ctx.fillStyle = voidGrad;
      ctx.fillRect(-80, -80, W + 160, H + 160);

      // Very faint purple fog so the arena feels deep but stays readable.
      const purpleFog = ctx.createRadialGradient(cx, cy, coreR, cx, cy, maxR * 0.92);
      purpleFog.addColorStop(0, `rgba(0,0,0,0.10)`);
      purpleFog.addColorStop(0.45, `rgba(177,0,211,${0.035 + hr * 0.030})`);
      purpleFog.addColorStop(0.78, `rgba(72,0,100,${0.050 + hr * 0.035})`);
      purpleFog.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = purpleFog;
      ctx.fillRect(0, 0, W, H);

      // A handful of dim particles are dragged around the vortex, like debris
      // already inside the singularity rather than normal stars in open space.
      const starStride = quality < 0.55 ? 12 : quality < 0.85 ? 8 : 6;
      for (let i = 0; i < blackHoleState.stars.length; i++) {
        if (i % starStride !== 0) continue;
        const star = blackHoleState.stars[i];
        const sx0 = star.x - cx;
        const sy0 = star.y - cy;
        const baseR = Math.max(coreR * 1.4, Math.hypot(sx0, sy0));
        const baseA = Math.atan2(sy0, sx0) + spin * (0.25 + star.depth * 0.34);
        const spiralR = ((baseR + f * 0.18 * star.depth) % maxR) + coreR * 1.3;
        const sx = cx + Math.cos(baseA + spiralR * 0.002) * spiralR;
        const sy = cy + Math.sin(baseA + spiralR * 0.002) * spiralR;
        const fade = Math.max(0, Math.min(1, (spiralR - coreR) / (maxR * 0.55)));
        ctx.fillStyle = `rgba(177,0,211,${0.045 * fade})`;
        ctx.fillRect(sx, sy, star.size, star.size);
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(spin);

      // Rotating purple vortex lines. These span most of the playfield so the
      // whole arena reads as the inside wall of a rotating black hole.
      ctx.lineCap = "round";
      const armCount = Math.max(4, Math.round(10 * quality));
      const armSteps = Math.max(34, Math.round(76 * quality));
      for (let arm = 0; arm < armCount; arm++) {
        const armOffset = (Math.PI * 2 * arm) / armCount;
        const bright = arm % 3 === 0;
        ctx.beginPath();
        for (let step = 0; step <= armSteps; step++) {
          const t = step / armSteps;
          const r = coreR * 1.35 + t * maxR * 0.95;
          const twist = t * (Math.PI * (2.9 + hr * 1.15));
          const wobble = Math.sin(t * 14 + f * 0.032 + arm) * (0.030 + hr * 0.018);
          const a = armOffset + twist + wobble;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r * (0.80 + 0.06 * Math.sin(arm));
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = bright
          ? `rgba(177,0,211,${0.28 + hr * 0.16})`
          : `rgba(96,0,150,${0.12 + hr * 0.11})`;
        ctx.lineWidth = bright ? (1.35 + hr * 0.85) : (0.75 + hr * 0.45);
        ctx.shadowColor = "rgba(177,0,211,0.58)";
        ctx.shadowBlur = bright ? 8 + hr * 8 : 0;
        ctx.stroke();
      }

      // Nested event-horizon rings rotating with the spiral wall.
      const ringCount = Math.max(3, Math.round(7 * quality));
      for (let i = 0; i < ringCount; i++) {
        const r = coreR * (2.1 + i * 1.55);
        if (r > maxR * 0.98) break;
        // The arena's accent (from 50% Heat): on the beat a pulse runs out
        // through the rings from the core, reaching the last one as the next
        // beat lands. (The core itself stays as it is: its size shows the pull.)
        const wave = Math.max(0, 1 - Math.abs(mapAccent.phase * (ringCount + 1) - i) / 1.6) * (1 - mapAccent.phase * 0.6) * mapAccent.on;
        const alpha = (0.12 + hr * 0.08) * (1 - i / 14) + wave * 0.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * (0.76 + Math.sin(f * 0.018 + i) * 0.035), i * 0.23, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${Math.round(177 + wave * 60)},${Math.round(wave * 130)},${Math.round(211 + wave * 44)},${alpha})`;
        ctx.lineWidth = 0.9 + hr * 0.9 + wave * 2.2;
        ctx.shadowColor = "rgba(177,0,211,0.42)";
        ctx.shadowBlur = i < 2 ? 7 + hr * 8 : 0;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.restore();

      // Core singularity: the center stays truly black while the purple rim
      // makes the pull readable.
      const coreGlow = ctx.createRadialGradient(cx, cy, coreR * 0.4, cx, cy, coreR * 3.0);
      coreGlow.addColorStop(0, "rgba(0,0,0,1)");
      coreGlow.addColorStop(0.36, "rgba(0,0,0,1)");
      coreGlow.addColorStop(0.50, `rgba(177,0,211,${0.36 + hr * 0.20})`);
      coreGlow.addColorStop(0.62, `rgba(76,0,110,${0.18 + hr * 0.14})`);
      coreGlow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 3.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,1)";
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      // Thin court readability lines, bent by the vortex and kept purple.
      const rippleAmp = 1.0 + hr * 8;
      ctx.strokeStyle = `rgba(177,0,211,${0.055 + hr * 0.055})`;
      ctx.lineWidth = 1;
      for (let y = 46; y < H - 34; y += 34) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 30) {
          const d = Math.hypot(x - cx, y - cy);
          const ripple = Math.sin(d * 0.042 - f * 0.070) * rippleAmp * Math.max(0, 1 - d / (W * 0.70));
          if (x === 0) ctx.moveTo(x, y + ripple);
          else ctx.lineTo(x, y + ripple);
        }
        ctx.stroke();
      }

      if (hr > 0.2) {
        const edge = Math.max(0, (hr - 0.2) / 0.8);
        const edgeFragments = Math.max(3, Math.ceil((8 + edge * 16) * quality));
        for (let i = 0; i < edgeFragments; i++) {
          const y = Math.random() * H;
          const x = Math.random() < 0.5 ? Math.random() * 90 : W - 90 + Math.random() * 90;
          ctx.fillStyle = `rgba(177,0,211,${0.035 + edge * 0.070})`;
          ctx.fillRect(x, y, 18 + Math.random() * 90 * edge, 2 + Math.random() * 3);
        }
      }
    }

    function drawBlackHoleNexusOverlay(hr) {
      if (!blackHoleState.initialized) initBlackHoleNexusArena();
      const W = canvas.width, H = canvas.height;
      const cx = W / 2, cy = H / 2;
      const f = blackHoleState.frame;
      const quality = getVisualQualityScale();

      for (const anomaly of blackHoleState.anomalies) {
        const p = anomaly.life / anomaly.maxLife;
        ctx.save();
        ctx.translate(anomaly.x, anomaly.y);
        ctx.rotate(anomaly.spin + f * 0.035 * anomaly.dir);
        ctx.globalAlpha = Math.min(0.65, p * 1.4);
        for (let i = 0; i < Math.max(1, Math.round(3 * quality)); i++) {
          ctx.beginPath();
          ctx.arc(0, 0, anomaly.r * (0.55 + i * 0.22), i * 0.8, Math.PI * 1.55 + i * 0.8);
          ctx.strokeStyle = anomaly.kind === "boost" ? "rgba(225,120,255,0.58)" : "rgba(177,0,211,0.52)";
          ctx.lineWidth = 1.4;
          ctx.shadowColor = ctx.strokeStyle;
          ctx.shadowBlur = i === 0 ? 7 : 0;
          ctx.stroke();
        }
        ctx.restore();
      }

      for (const hole of blackHoleState.microHoles) {
        const p = Math.min(1, hole.life / 30) * Math.min(1, (hole.maxLife - hole.life + 18) / 32);
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate(hole.x, hole.y);
        ctx.rotate(f * 0.05 + hole.spin);
        ctx.fillStyle = "rgba(0,0,0,0.9)";
        ctx.shadowColor = "rgba(177,0,211,0.82)";
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(0, 0, hole.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(225,120,255,0.72)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, hole.r * 1.9, hole.r * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const distToBall = Math.hypot(ballX - cx, ballY - cy);
      const near = Math.max(0, 1 - distToBall / (Math.min(W, H) * 0.23));
      if (near > 0 && !bossModeActive && !preBossActive) {
        ctx.beginPath();
        ctx.arc(ballX, ballY, BALL_R + 13 + near * 10, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(225,120,255,${0.18 + near * 0.36})`;
        ctx.shadowColor = "rgba(177,0,211,0.85)";
        ctx.shadowBlur = 8 + near * 8;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      if ((hr >= 0.5 && blackHoleState.radialGlitchTier < 1) || (hr >= 0.75 && blackHoleState.radialGlitchTier < 2)) {
        blackHoleState.radialGlitchFrames = 28;
        blackHoleState.radialGlitchTier = hr >= 0.75 ? 2 : 1;
        pongAudio.glitch();
      }
      if (hr < 0.45) blackHoleState.radialGlitchTier = 0;
      if (blackHoleState.radialGlitchFrames > 0) {
        const a = blackHoleState.radialGlitchFrames / 28;
        blackHoleState.radialGlitchFrames--;
        const radialRays = Math.max(8, Math.round(18 * quality));
        for (let i = 0; i < radialRays; i++) {
          const ang = (Math.PI * 2 * i) / radialRays + f * 0.018;
          const len = W * (0.08 + Math.random() * 0.34) * a;
          ctx.strokeStyle = i % 2 ? `rgba(177,0,211,${0.18 * a})` : `rgba(225,120,255,${0.15 * a})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * 55, cy + Math.sin(ang) * 55);
          ctx.lineTo(cx + Math.cos(ang) * (55 + len), cy + Math.sin(ang) * (55 + len));
          ctx.stroke();
        }
      }

      if (hr > 0.45) {
        const split = (hr - 0.45) * 6;
        ctx.strokeStyle = `rgba(177,0,211,${0.08 + hr * 0.08})`;
        ctx.strokeRect(10 - split, 10, W - 20, H - 20);
        ctx.strokeStyle = `rgba(225,120,255,${0.05 + hr * 0.05})`;
        ctx.strokeRect(10 + split, 10, W - 20, H - 20);
      }

      if (heat >= HEAT_MAX || preBossActive) {
        const pulse = 0.5 + Math.sin(f * 0.18) * 0.5;
        ctx.strokeStyle = `rgba(255,255,255,${0.15 + pulse * 0.15})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(W, H) * (0.16 + pulse * 0.12), 0, Math.PI * 2);
        ctx.stroke();
      }

      const vignette = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.15, cx, cy, W * 0.72);
      vignette.addColorStop(0, "rgba(0,0,0,0.05)");
      vignette.addColorStop(1, `rgba(0,0,0,${0.36 + hr * 0.18})`);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);
    }

    // The Construct is deliberately visual-only: it never changes the playfield,
    // collision geometry, paddle dimensions, ball state, or camera values.
    const constructState = {
      frame: 0,
      initialized: false,
      glitchFrames: 0,
      glitchX: 0,
      glitchY: 0,
      glitchWidth: 0
    };

    function initConstructArena() {
      constructState.frame = 0;
      constructState.glitchFrames = 0;
      constructState.glitchX = 0;
      constructState.glitchY = 0;
      constructState.glitchWidth = 0;
      constructState.initialized = true;
    }

    function cleanupConstructArena() {
      constructState.initialized = false;
      constructState.glitchFrames = 0;
    }

    function drawConstructBackdrop(hr) {
      if (!constructState.initialized) initConstructArena();
      const W = canvas.width, H = canvas.height;
      const f = ++constructState.frame;
      const quality = getVisualQualityScale();
      const horizon = H * 0.26;
      const cx = W * 0.5;
      // Nothing destabilises at low Heat. Escalation begins just above 20%, then
      // ramps quickly enough to be unmistakable during a sustained rally.
      const corruption = Math.max(0, (hr - 0.20) / 0.80);

      // Polished black simulation floor and deep digital void.
      ctx.fillStyle = "#01050a";
      ctx.fillRect(-60, -60, W + 120, H + 120);
      const atmosphere = ctx.createRadialGradient(cx, horizon, 0, cx, horizon, Math.max(W, H) * 0.76);
      atmosphere.addColorStop(0, `rgba(0,151,210,${0.10 + hr * 0.08})`);
      atmosphere.addColorStop(0.5, "rgba(0,38,62,0.08)");
      atmosphere.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = atmosphere;
      ctx.fillRect(-60, -60, W + 120, H + 120);
      const violetBloom = ctx.createRadialGradient(cx, horizon + H * 0.12, 0, cx, horizon + H * 0.12, W * 0.56);
      violetBloom.addColorStop(0, `rgba(140,72,255,${0.055 + hr * 0.045})`);
      violetBloom.addColorStop(0.55, "rgba(84,34,164,0.018)");
      violetBloom.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = violetBloom;
      ctx.fillRect(-60, -60, W + 120, H + 120);

      // The Construct's signature: a luminous aperture and mirrored monoliths.
      // These strong silhouettes make the map read differently at a glance, even
      // before Heat introduces any corruption.
      ctx.save();
      const apertureY = horizon - 66;
      ctx.translate(cx, apertureY);
      ctx.rotate(Math.sin(f * 0.004) * 0.025);
      ctx.shadowColor = "rgba(77,238,255,0.88)";
      ctx.shadowBlur = 20;
      ctx.strokeStyle = "rgba(80,237,255,0.48)";
      ctx.lineWidth = 2;
      [56, 37].forEach((radius, ring) => {
        ctx.beginPath();
        for (let p = 0; p <= 6; p++) {
          const a = Math.PI / 3 * p - Math.PI / 6;
          const px = Math.cos(a) * radius;
          const py = Math.sin(a) * radius;
          p ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
        if (!ring) {
          ctx.strokeStyle = "rgba(255,67,183,0.32)";
          ctx.stroke();
          ctx.strokeStyle = "rgba(80,237,255,0.48)";
        }
      });
      ctx.fillStyle = "rgba(220,255,255,0.68)";
      ctx.fillRect(-2, -2, 4, 4);
      // The arena's accent (from 50% Heat) starts here: the aperture's core
      // flares on the beat. The rest of it is the monoliths and the floor, below.
      if (mapAccent.on) {
        const core = 2 + mapAccent.beat * 5;
        ctx.fillStyle = `rgba(235,255,255,${0.68 + mapAccent.beat * 0.3})`;
        ctx.fillRect(-core, -core, core * 2, core * 2);
      }
      ctx.restore();

      ctx.save();
      [[-1, "77,235,255"], [1, "255,69,179"]].forEach(([side, color]) => {
        const x = cx + side * W * 0.33;
        const top = horizon - 112;
        const bottom = horizon + 10;
        ctx.strokeStyle = `rgba(${color},0.28)`;
        ctx.shadowColor = `rgba(${color},0.52)`;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 18, bottom); ctx.lineTo(x - 11, top + 20); ctx.lineTo(x, top);
        ctx.lineTo(x + 11, top + 20); ctx.lineTo(x + 18, bottom); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = `rgba(${color},${0.12 + ((mapAccent.count + (side > 0 ? 1 : 0)) % 2 === 0 ? mapAccent.beat : 0) * 0.36})`;
        ctx.fill();
        ctx.fillStyle = "rgba(240,255,255,0.72)";
        ctx.fillRect(x - 1, top + 28 + (f * 0.6) % 48, 2, 14);
      });
      ctx.restore();

      const horizonBeam = ctx.createLinearGradient(0, horizon, W, horizon);
      horizonBeam.addColorStop(0, "rgba(77,232,255,0)");
      horizonBeam.addColorStop(0.18, "rgba(77,232,255,0.34)");
      horizonBeam.addColorStop(0.50, "rgba(245,255,255,0.78)");
      horizonBeam.addColorStop(0.82, "rgba(255,68,182,0.32)");
      horizonBeam.addColorStop(1, "rgba(255,68,182,0)");
      ctx.fillStyle = horizonBeam;
      ctx.shadowColor = "rgba(86,236,255,0.72)";
      ctx.shadowBlur = 14;
      ctx.fillRect(0, horizon - 1, W, 3);
      ctx.shadowBlur = 0;

      // Distant architecture stays intentionally dim so the ball and paddles read first.
      ctx.save();
      ctx.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        const architectureColor = i % 4 === 3 ? "255,66,178" : i % 6 === 5 ? "255,74,86" : "83,234,255";
        ctx.strokeStyle = `rgba(${architectureColor},${0.055 + hr * 0.045})`;
        const x = (i + 0.5) * W / 7 + Math.sin(f * 0.006 + i) * 10;
        const y = horizon - 18 - (i % 3) * 18;
        const s = 14 + (i % 4) * 8;
        ctx.strokeRect(x - s, y - s, s * 2, s * 2);
        ctx.beginPath();
        ctx.moveTo(x - s, y - s); ctx.lineTo(x - s * 0.58, y - s * 1.38);
        ctx.lineTo(x + s * 1.42, y - s * 1.38); ctx.lineTo(x + s, y - s);
        ctx.moveTo(x + s, y - s); ctx.lineTo(x + s * 1.42, y - s * 1.38);
        ctx.lineTo(x + s * 1.42, y + s * 0.62); ctx.lineTo(x + s, y + s);
        ctx.stroke();
      }
      // Sparse energy towers and hexagonal frames fade into the void.
      for (let i = 0; i < 5; i++) {
        const x = W * (0.12 + i * 0.19);
        const top = horizon - 52 - (i % 2) * 26;
        ctx.beginPath(); ctx.moveTo(x, horizon + 8); ctx.lineTo(x, top); ctx.stroke();
        ctx.beginPath();
        for (let p = 0; p <= 6; p++) {
          const a = Math.PI / 3 * p + Math.PI / 6;
          const px = x + Math.cos(a) * 11;
          const py = top + Math.sin(a) * 11;
          p ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Perspective wireframe floor: thin cyan lines with breathing intersections.
      ctx.save();
      ctx.strokeStyle = `rgba(77,235,255,${0.20 + hr * 0.10})`;
      ctx.lineWidth = 1;
      const rays = Math.max(10, Math.round(20 * quality));
      for (let i = 0; i <= rays; i++) {
        const bottomX = W * i / rays;
        ctx.beginPath(); ctx.moveTo(cx + (bottomX - cx) * 0.10, horizon); ctx.lineTo(bottomX, H); ctx.stroke();
      }
      const floorRows = Math.max(7, Math.round(13 * quality));
      for (let row = 0; row < floorRows; row++) {
        const t = row / Math.max(1, floorRows - 1);
        const y = horizon + (H - horizon) * t * t;
        const pulse = 0.14 + Math.abs(Math.sin(f * 0.026 + row * 0.7)) * 0.08 + hr * 0.065;
        ctx.strokeStyle = `rgba(77,235,255,${pulse})`;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      // The arena's accent (from 50% Heat): on the beat the aperture fires a
      // line of light down the floor towards you, and the two monoliths light
      // in turn. (The aperture itself is under the score bar on a phone.)
      if (mapAccent.on) {
        const y = horizon + (H - horizon) * mapAccent.phase * mapAccent.phase;
        ctx.strokeStyle = `rgba(190,248,255,${Math.pow(1 - mapAccent.phase, 1.5) * mapAccent.on * 0.7})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      // The construct occasionally loses tiny grid fragments; secondary colours
      // make the corruption recognizably Glitch Pong without muddying play.
      if (corruption > 0 && Math.random() < 0.025 + corruption * 0.18) {
        const row = 2 + Math.floor(Math.random() * 10);
        const t = row / 12;
        const y = horizon + (H - horizon) * t * t;
        const x = Math.random() * (W - 80);
        ctx.fillStyle = Math.random() < 0.62 ? "rgba(93,241,255,0.66)" : "rgba(255,70,187,0.54)";
        ctx.fillRect(x, y - 1, 20 + Math.random() * 60, 2);
      }
      ctx.restore();

      // Nearly invisible scanlines keep the void electronic while preserving clarity.
      ctx.fillStyle = `rgba(183,220,255,${0.012 + hr * 0.012})`;
      const scanlineStep = quality < 0.55 ? 13 : quality < 0.85 ? 9 : 7;
      for (let y = 0; y < H; y += scanlineStep) ctx.fillRect(0, y, W, 1);

      // Controlled corruption: starts at medium Heat and becomes increasingly
      // frequent, longer, and more saturated as the simulation destabilises.
      if (constructState.glitchFrames > 0) {
        constructState.glitchFrames--;
        const gy = constructState.glitchY;
        const gx = constructState.glitchX;
        const gw = constructState.glitchWidth;
        // Cyan/magenta/red layers deliberately separate by a few pixels: a fast,
        // rare RGB channel split rather than a persistent noisy filter.
        ctx.fillStyle = `rgba(255,62,86,${0.05 + corruption * 0.15})`;
        ctx.fillRect(gx - 3, gy - 1, gw * 0.72, 2);
        ctx.fillStyle = `rgba(255,70,188,${0.07 + corruption * 0.18})`;
        ctx.fillRect(gx, gy, gw, 2);
        ctx.fillStyle = `rgba(78,241,255,${0.08 + corruption * 0.20})`;
        ctx.fillRect(Math.min(W - gw, gx + 5), gy + 3, gw * 0.55, 1);
        ctx.fillStyle = `rgba(255,255,255,${0.12 + corruption * 0.20})`;
        ctx.fillRect(gx + gw * 0.38, gy - 4, 3, 9);
      } else if (corruption > 0 && Math.random() < 0.008 + corruption * 0.105) {
        constructState.glitchFrames = 2 + Math.floor(corruption * 5);
        constructState.glitchY = horizon + Math.random() * (H - horizon);
        constructState.glitchX = Math.random() * W * 0.78;
        constructState.glitchWidth = 36 + Math.random() * (130 + corruption * 220);
      }
    }

    function drawConstructCenterConduit(hr) {
      const W = canvas.width, H = canvas.height;
      const f = constructState.frame;
      const x = W * 0.5;
      ctx.save();
      ctx.shadowColor = "rgba(82,238,255,0.75)";
      ctx.shadowBlur = 15 + hr * 10;
      ctx.fillStyle = `rgba(75,229,255,${0.13 + hr * 0.10})`;
      ctx.fillRect(x - 4, 0, 8, H);
      for (let y = -22, n = 0; y < H + 24; y += 30, n++) {
        const offset = (f * (0.82 + hr * 0.85)) % 30;
        const py = y + offset;
        const alpha = 0.38 + 0.34 * Math.abs(Math.sin(f * 0.05 + n * 0.55));
        ctx.fillStyle = `rgba(90,242,255,${alpha})`;
        ctx.fillRect(x - 3, py, 6, 17);
        ctx.fillStyle = `rgba(245,255,255,${alpha * 0.95})`;
        ctx.fillRect(x - 1, py + 3, 2, 10);
        if ((n + Math.floor(f / 20)) % 7 === 0) {
          ctx.fillStyle = `rgba(255,69,183,${0.20 + hr * 0.14})`;
          ctx.fillRect(x + 5, py + 7, 8, 2);
        }
      }
      ctx.restore();
    }

    function drawConstructHeatCorruption(hr) {
      const intensity = Math.max(0, (hr - 0.20) / 0.80);
      if (intensity <= 0) return;

      const W = canvas.width, H = canvas.height;
      const quality = getVisualQualityScale();
      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // A coherent scan tear is triggered by the same event that breaks the grid.
      if (constructState.glitchFrames > 0) {
        const y = constructState.glitchY;
        const width = Math.min(W, constructState.glitchWidth * (1.4 + intensity));
        const left = Math.max(0, Math.min(W - width, constructState.glitchX - 12));
        ctx.fillStyle = `rgba(70,236,255,${0.045 + intensity * 0.10})`;
        ctx.fillRect(left + 7, y - 5, width, 11);
        ctx.fillStyle = `rgba(255,58,181,${0.035 + intensity * 0.10})`;
        ctx.fillRect(left, y - 2, width * 0.74, 3);
        ctx.fillStyle = `rgba(255,71,80,${0.03 + intensity * 0.08})`;
        ctx.fillRect(left + 14, y + 4, width * 0.48, 2);
      }

      // Pixel fragments stay sparse at medium Heat, then build into a controlled
      // data storm near maximum Heat without hiding the ball or paddle positions.
      const fragments = Math.max(1, Math.round((1 + intensity * 7) * quality));
      for (let i = 0; i < fragments; i++) {
        const x = Math.random() * W;
        const y = Math.random() * H;
        const size = 1 + Math.floor(Math.random() * (1 + intensity * 4));
        const color = i % 3 === 0 ? "255,62,180" : i % 3 === 1 ? "76,238,255" : "255,72,82";
        ctx.fillStyle = `rgba(${color},${0.10 + intensity * 0.19})`;
        ctx.fillRect(x, y, size * 3, size);
      }

      // At high Heat, violet/red edge flicker signals that the arena is failing.
      if (intensity > 0.48) {
        const edgeAlpha = (intensity - 0.48) * 0.15;
        ctx.fillStyle = `rgba(151,70,255,${edgeAlpha})`;
        ctx.fillRect(0, 0, 14, H);
        ctx.fillStyle = `rgba(255,58,86,${edgeAlpha})`;
        ctx.fillRect(W - 14, 0, 14, H);
      }
      ctx.restore();
    }

    function drawConstructOverlay(hr) {
      const W = canvas.width, H = canvas.height;
      const f = constructState.frame;
      ctx.save();

      // Translucent energy barriers; the ball's proximity gives a lightweight impact ripple.
      [[10, 1], [W - 10, -1]].forEach(([x, dir]) => {
        const near = Math.max(0, 1 - Math.abs(ballX - x) / 115);
        const flow = (f * (0.9 + hr) + (dir < 0 ? 28 : 0)) % 26;
        ctx.fillStyle = `rgba(138,68,255,${0.025 + hr * 0.035 + near * 0.04})`;
        ctx.fillRect(x - 10, 0, 20, H);
        ctx.strokeStyle = `rgba(74,228,255,${0.20 + hr * 0.13 + near * 0.24})`;
        ctx.shadowColor = "rgba(58,223,255,0.78)";
        ctx.shadowBlur = 8 + near * 18;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = `rgba(87,235,255,${0.16 + hr * 0.1})`;
        for (let y = -26 + flow; y < H; y += 26) ctx.fillRect(x - 2, y, 4, 10);
        if (near > 0.12) {
          ctx.beginPath(); ctx.arc(x, ballY, 12 + near * 26, -Math.PI / 2, Math.PI / 2); ctx.stroke();
        }
      });

      // Subtle floor reflections under the readable cyan/magenta paddles and ball.
      ctx.fillStyle = ownerColor("blue", 0.035 + hr * 0.025);
      ctx.fillRect(leftX, leftY + paddleH + 7, paddleW, 25);
      ctx.fillStyle = ownerColor("red", 0.035 + hr * 0.025);
      ctx.fillRect(rightX, rightY + paddleH + 7, paddleW, 25);
      const ballReflection = Math.min(0.15, 0.04 + hr * 0.08);
      ctx.fillStyle = ownerColor(ballOwner, ballReflection);
      ctx.beginPath(); ctx.ellipse(ballX, Math.min(H - 8, ballY + 22), BALL_R * 1.7, BALL_R * 0.45, 0, 0, Math.PI * 2); ctx.fill();

      // Very small data shards are map-specific ball accents, scaled by Heat.
      if (Math.random() < 0.08 + hr * 0.16) {
        const a = Math.random() * Math.PI * 2;
        const d = 13 + Math.random() * (18 + hr * 22);
        ctx.fillStyle = Math.random() < 0.18 ? "rgba(255,76,190,0.58)" : "rgba(105,242,255,0.60)";
        ctx.fillRect(ballX + Math.cos(a) * d, ballY + Math.sin(a) * d, 2, 2);
      }

      // Paddles retain their player colours, with a thin moving energy vein.
      const veinY = (f * (0.7 + hr)) % Math.max(1, paddleH);
      ctx.fillStyle = "rgba(245,255,255,0.62)";
      ctx.fillRect(leftX + 2, leftY + veinY, Math.max(1, paddleW - 4), 1);
      ctx.fillStyle = "rgba(255,235,249,0.62)";
      ctx.fillRect(rightX + 2, rightY + (paddleH - veinY), Math.max(1, paddleW - 4), 1);
      drawConstructHeatCorruption(hr);
      ctx.restore();
    }

    // ── Matrix Mainframe State ──────────────────────────────────────────────
    const matrixState = {
      rain:    [],
      packets: [],
      scan:    { active: false, y: 0, timer: 220 },
      glitchF: 0,
      frame:   0,
      initialized: false
    };

    const MX_CHARS = "ｦｧｨｩｪｫｬｭｮｯｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ01234567890アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン!#$%&<>[]{}|ΔΨΩ∑∫";
    function randMxChar() { return MX_CHARS[Math.floor(Math.random() * MX_CHARS.length)]; }

    function initMatrixArena() {
      if (matrixState.initialized) return;
      const W = canvas.width, H = canvas.height;
      matrixState.rain = [];
      const colW = 14;
      const cols = Math.floor(W / colW);
      for (let i = 0; i < cols; i++) {
        const len = 10 + Math.floor(Math.random() * 22);
        const highlight = Math.random() < 0.14;
        matrixState.rain.push({
          x:        i * colW + colW / 2,
          y:        -Math.random() * H * 2.2,
          spd:      1.4 + Math.random() * 3.6,
          len,
          chars:    Array.from({ length: len + 4 }, randMxChar),
          tick:     0,
          tickRate: 3 + Math.floor(Math.random() * 7),
          op:       highlight ? (0.14 + Math.random() * 0.14) : (0.055 + Math.random() * 0.07),
          highlight
        });
      }
      matrixState.packets = [];
      for (let i = 0; i < 12; i++) {
        const gridStep = Math.floor(H / 10);
        matrixState.packets.push({
          x:    Math.random() * W,
          y:    gridStep * (1 + Math.floor(Math.random() * 8)),
          w:    8 + Math.floor(Math.random() * 20),
          spd:  1.0 + Math.random() * 2.2
        });
      }
      matrixState.scan.timer = 220 + Math.floor(Math.random() * 180);
      matrixState.frame = 0;
      matrixState.initialized = true;
    }

    function cleanupMatrixArena() {
      matrixState.initialized = false;
      matrixState.rain = [];
      matrixState.packets = [];
    }

    function drawMatrixArena(hr) {
      if (!matrixState.initialized) initMatrixArena();
      const W = canvas.width, H = canvas.height;
      const f = ++matrixState.frame;
      const quality = getVisualQualityScale();
      // Rain colour: classic green, or corrupted red during boss alarm
      const isBossAlarm = bossModeActive && bossPhase === BOSS_PHASES.ALARM;
      const isBossActive = bossModeActive || preBossActive;
      const MG = isBossAlarm ? "255,40,40" : "0,255,65"; // Matrix green RGB

      // ── WORLD SPACE: apply same camera transform as drawArenaBase ─────────
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(cameraZoom, cameraZoom);
      ctx.translate(
        -canvas.width / 2 + arenaJitter + cameraDriftX + cameraKickX,
        -canvas.height / 2 + cameraDriftY + cameraKickY
      );

      // Solid black background — completely replaces the teal arena
      ctx.fillStyle = "#000000";
      ctx.fillRect(-20, -20, W + 40, H + 40);

      // ── Matrix green/red atmosphere ───────────────────────────────────────
      const atmosColor = isBossAlarm ? "60,0,0" : "0,35,10";
      const atmosColor2 = isBossAlarm ? "30,0,0" : "0,18,4";
      const atmosGrd = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
      atmosGrd.addColorStop(0, `rgba(${atmosColor},${0.22 + hr * 0.14})`);
      atmosGrd.addColorStop(0.55, `rgba(${atmosColor2},${0.12 + hr * 0.06})`);
      atmosGrd.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = atmosGrd;
      ctx.fillRect(-20, -20, W + 40, H + 40);

      // ── Black/Green Grid ─────────────────────────────────────────────────
      const gridCols = 12, gridRows = 8;
      const gcW = W / gridCols, gcH = H / gridRows;
      ctx.strokeStyle = `rgba(${MG},0.055)`;
      ctx.lineWidth = 1;
      for (let c = 1; c < gridCols; c++) {
        const pulse = 0.055 + 0.025 * Math.abs(Math.sin(f * 0.015 + c * 0.4)) * (1 + hr);
        ctx.strokeStyle = `rgba(${MG},${pulse})`;
        ctx.beginPath(); ctx.moveTo(c * gcW, 0); ctx.lineTo(c * gcW, H); ctx.stroke();
      }
      for (let r = 1; r < gridRows; r++) {
        const pulse = 0.055 + 0.025 * Math.abs(Math.sin(f * 0.012 + r * 0.6)) * (1 + hr);
        ctx.strokeStyle = `rgba(${MG},${pulse})`;
        ctx.beginPath(); ctx.moveTo(0, r * gcH); ctx.lineTo(W, r * gcH); ctx.stroke();
      }

      // Occasional bright segment flicker
      if (f % 20 < 3) {
        const fRow = Math.floor(Math.random() * gridRows);
        ctx.strokeStyle = `rgba(${MG},${0.18 + hr * 0.12})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, fRow * gcH); ctx.lineTo(W, fRow * gcH); ctx.stroke();
        ctx.lineWidth = 1;
      }

      // ── Data Packets along grid rows ─────────────────────────────────────
      const visiblePackets = Math.max(4, Math.round(matrixState.packets.length * quality));
      matrixState.packets.forEach((pk, packetIndex) => {
        if (packetIndex >= visiblePackets) return;
        pk.x += pk.spd * (1 + hr * 0.8);
        if (pk.x > W + 30) {
          pk.x = -pk.w;
          pk.y = Math.floor(H / 10) * (1 + Math.floor(Math.random() * 8));
          pk.spd = 1.0 + Math.random() * 2.2;
          pk.w   = 8 + Math.floor(Math.random() * 20);
        }
        ctx.shadowColor = `rgba(${MG},0.8)`;
        ctx.shadowBlur  = 5;
        ctx.fillStyle   = `rgba(${MG},0.5)`;
        ctx.fillRect(pk.x, pk.y - 1, pk.w, 2);
        ctx.fillStyle   = `rgba(255,255,255,0.7)`;
        ctx.fillRect(pk.x + pk.w - 2, pk.y - 1.5, 3, 3);
        ctx.shadowBlur  = 0;
      });

      // ── Animated Center Divider (data bus) ───────────────────────────────
      const cx = W / 2;
      const segH = 16, segGap = 5;
      const segTotal = Math.ceil(H / (segH + segGap));
      const segOffset = (f * 0.55) % (segH + segGap);
      for (let s = -1; s <= segTotal + 1; s++) {
        const sy = s * (segH + segGap) + segOffset;
        if (sy < -segH || sy > H + segH) continue;
        const pulse = 0.3 + 0.35 * Math.abs(Math.sin(f * 0.04 + s * 0.45));
        ctx.fillStyle   = `rgba(${MG},${pulse * (0.45 + hr * 0.15)})`;
        ctx.shadowColor = `rgba(${MG},0.6)`;
        ctx.shadowBlur  = 5;
        ctx.fillRect(cx - 1, sy, 2, segH);
      }
      ctx.shadowBlur = 0;

      // ── Side Rails ───────────────────────────────────────────────────────
      const rOp = 0.07 + hr * 0.06;
      ctx.strokeStyle = `rgba(${MG},${rOp})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(16, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W - 16, 0); ctx.lineTo(W - 16, H); ctx.stroke();
      // Small scrolling binary along sides
      ctx.font = "7px monospace";
      ctx.textAlign = "center";
      const binScroll = (f * 0.3) % 12;
      for (let y = -binScroll; y < H + 14; y += 12) {
        ctx.fillStyle = `rgba(${MG},${0.05 + hr * 0.04})`;
        ctx.fillText(Math.random() > 0.5 ? "1" : "0", 9, y);
        ctx.fillText(Math.random() > 0.5 ? "1" : "0", W - 9, y);
      }

      // ── Corner Scanner Brackets ──────────────────────────────────────────
      const bLen = 20, bOp = 0.09 + 0.03 * Math.sin(f * 0.025);
      ctx.strokeStyle = `rgba(${MG},${bOp})`;
      ctx.lineWidth = 1.5;
      [[4,4,1,1],[W-4,4,-1,1],[4,H-4,1,-1],[W-4,H-4,-1,-1]].forEach(([x,y,sx,sy]) => {
        ctx.beginPath(); ctx.moveTo(x, y + sy * bLen); ctx.lineTo(x, y); ctx.lineTo(x + sx * bLen, y); ctx.stroke();
      });

      // Equipped net, score displays and set bonuses, behind the ball
      drawCourtCosmetics(hr);
      drawMusicCourt();

      // ── Ball + trail + powerup in Matrix world-space ──────────────────────
      // Skip during boss/pre-boss — those phases own ball rendering themselves
      if (!bossModeActive && !preBossActive) {
        // Arena powerup — give it a Matrix-green outer halo, keep type colours
        if (arenaPowerup) {
          const pulse = 1 + Math.sin(arenaPowerup.pulse) * 0.12;
          const r = arenaPowerup.r * pulse;
          const typeColor = arenaPowerup.type === "shield"
            ? "rgba(103,239,255,0.95)"
            : arenaPowerup.type === "power"
              ? "rgba(255,209,102,0.95)"
              : "rgba(255,79,216,0.95)";
          // Outer Matrix-green scan ring
          ctx.beginPath();
          ctx.arc(arenaPowerup.x, arenaPowerup.y, r + 10, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${MG},${0.30 + 0.15 * Math.sin(arenaPowerup.pulse * 1.5)})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          // Soft halo
          ctx.beginPath();
          ctx.arc(arenaPowerup.x, arenaPowerup.y, r + 6, 0, Math.PI * 2);
          ctx.fillStyle = typeColor.replace("0.95", "0.12");
          ctx.fill();
          // Core fill
          ctx.beginPath();
          ctx.arc(arenaPowerup.x, arenaPowerup.y, r, 0, Math.PI * 2);
          ctx.fillStyle = typeColor.replace("0.95", "0.22");
          ctx.shadowColor = typeColor;
          ctx.shadowBlur = 22;
          ctx.fill();
          ctx.shadowBlur = 0;
          // Rim
          ctx.strokeStyle = typeColor;
          ctx.lineWidth = 2;
          ctx.stroke();
          // Letter label
          ctx.fillStyle = "rgba(255,255,255,0.95)";
          ctx.font = "bold 14px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            arenaPowerup.type === "shield" ? "S" : arenaPowerup.type === "power" ? "P" : "X",
            arenaPowerup.x, arenaPowerup.y + 1
          );
        }
        // Trail
        drawBallTrailFX(hr);
        // Decoy balls (split power-up)
        for (let i = 0; i < decoys.length; i++) {
          const decoy = decoys[i];
          const lifeRatio = Math.max(0, decoy.life / decoy.maxLife);
          drawSkinnedBall(decoy.x, decoy.y, (8 + hr * 0.6) * (0.92 + lifeRatio * 0.18), 22 + hr * 12, 0.75 + hr * 0.2);
        }
        // Ball — keep original cyan/magenta glow so it pops against the green
        const chargeGlow = (colorCharge - 1) * 9;
        const chargeSize = (colorCharge - 1) * 0.5;
        drawColorChargeFX(ballX, ballY);
        drawSkinnedBall(ballX, ballY, BALL_R + hr * 1.2 + chargeSize, 22 + hr * 12 + chargeGlow, 0.75 + hr * 0.2 + (colorCharge - 1) * 0.05);
        drawCosmeticFX();

        // Drowsy Z particles
        drawDrowsyFX(hr);
      }

      ctx.restore(); // end world space

      // ── Paddles in screen-space ───────────────────────────────────────────
      // Drawing OUTSIDE the camera-transform context means leftX/rightX are
      // always their true pixel positions — camera drift can never push them
      // off-screen toward the goal walls.
      ctx.save();
      // Dash trails (raw game coords match screen coords here)
      drawDashFX(leftDashTrail, "blue", leftX, leftY);
      drawDashFX(rightDashTrail, "red", rightX, rightY);
      if (powerState.blue.shieldTimer > 0) {
        ctx.fillStyle = "rgba(103,239,255,0.10)"; ctx.fillRect(0, 0, leftX + paddleW + 4, canvas.height);
        ctx.fillStyle = "rgba(103,239,255,0.22)"; ctx.fillRect(leftX + paddleW, 0, 4, canvas.height);
        ctx.shadowColor = "rgba(103,239,255,0.8)"; ctx.shadowBlur = 18;
        ctx.fillRect(leftX + paddleW, 0, 4, canvas.height); ctx.shadowBlur = 0;
      }
      if (powerState.red.shieldTimer > 0) {
        ctx.fillStyle = "rgba(255,79,216,0.10)"; ctx.fillRect(rightX - 4, 0, canvas.width - rightX + 4, canvas.height);
        ctx.fillStyle = "rgba(255,79,216,0.22)"; ctx.fillRect(rightX - 4, 0, 4, canvas.height);
        ctx.shadowColor = "rgba(255,79,216,0.8)"; ctx.shadowBlur = 18;
        ctx.fillRect(rightX - 4, 0, 4, canvas.height); ctx.shadowBlur = 0;
      }
      drawPaddle(leftX,  leftY,  bluePaddleImage, leftImageReady,  ownerColor("blue"), ownerHex("blue"), "blue");
      drawPaddle(rightX, rightY, redPaddleImage,  rightImageReady, ownerColor("red"), ownerHex("red"), "red");
      ctx.restore();

      // ── SCREEN SPACE: Digital Rain ───────────────────────────────────────
      ctx.save();
      ctx.font = "14px monospace";
      ctx.textAlign = "center";
      const rainMult = 1 + hr * 2.8;
      const charH = 16;
      const rainStride = quality < 0.55 ? 3 : quality < 0.85 ? 2 : 1;
      const charStride = quality < 0.55 ? 2 : 1;
      matrixState.rain.forEach((col, columnIndex) => {
        if (columnIndex % rainStride !== 0) return;
        col.y += col.spd * rainMult;
        if (col.y - col.len * charH > H) {
          col.y = -charH * 2 - Math.random() * H * 0.6;
          col.spd = 1.4 + Math.random() * 3.6;
          col.len = 10 + Math.floor(Math.random() * 22);
          col.highlight = Math.random() < 0.14;
          col.op = col.highlight ? (0.14 + Math.random() * 0.14) : (0.055 + Math.random() * 0.07);
        }
        if (++col.tick > (col.tickRate || 6)) {
          col.tick = 0;
          col.chars[Math.floor(Math.random() * col.chars.length)] = randMxChar();
        }
        // The arena's accent (from 50% Heat): on the beat one column of code in
        // four flares, a different four each time.
        const flare = (Math.floor(columnIndex / rainStride) + mapAccent.count) % 4 === 0 ? mapAccent.beat : 0;
        const baseOp = col.op * (1 + hr * 1.0) * (1 + flare * 2.2);
        if (flare) {
          ctx.fillStyle = `rgba(${MG},${flare * 0.11})`;
          ctx.fillRect(col.x - 6, col.y - col.len * charH, 12, col.len * charH);
        }
        for (let j = 0; j < col.len; j += charStride) {
          const cy = col.y - j * charH;
          if (cy < -charH || cy > H + charH) continue;
          const fade = Math.pow(1 - j / col.len, 0.55);
          if (j === 0) {
            // Head — bright white/green with glow
            ctx.shadowColor = `rgba(${MG},1)`;
            ctx.shadowBlur = quality < 0.55 ? 4 : 10;
            ctx.fillStyle = `rgba(230,255,230,${Math.min(0.98, baseOp * 7)})`;
            ctx.fillText(col.chars[0], col.x, cy);
            ctx.shadowBlur = 0;
          } else if (j <= 2) {
            // Near-head — bright green
            const op = Math.min(0.85, baseOp * fade * 5);
            ctx.fillStyle = `rgba(160,255,160,${op})`;
            ctx.fillText(col.chars[j % col.chars.length], col.x, cy);
          } else {
            // Tail — standard matrix green with highlight boost
            const op = Math.min(0.65, baseOp * fade * (col.highlight ? 2.0 : 1.0));
            ctx.fillStyle = `rgba(${MG},${op})`;
            ctx.fillText(col.chars[j % col.chars.length], col.x, cy);
          }
        }
      });

      // ── Horizontal scan sweep ─────────────────────────────────────────────
      const sc = matrixState.scan;
      if (--sc.timer <= 0 && !sc.active) {
        sc.active = true; sc.y = -10;
        sc.timer = 200 + Math.floor(Math.random() * 280 / (1 + hr));
      }
      if (sc.active) {
        sc.y += 3.5 + hr * 3;
        const grd = ctx.createLinearGradient(0, sc.y - 12, 0, sc.y + 12);
        grd.addColorStop(0, `rgba(${MG},0)`);
        grd.addColorStop(0.5, `rgba(${MG},${0.04 + hr * 0.04})`);
        grd.addColorStop(1, `rgba(${MG},0)`);
        ctx.fillStyle = grd;
        ctx.fillRect(0, sc.y - 12, W, 24);
        if (sc.y > H + 12) sc.active = false;
      }

      // ── Ambient glitch lines ─────────────────────────────────────────────
      if (matrixState.glitchF > 0) {
        matrixState.glitchF--;
        const gy = Math.floor(Math.random() * H);
        const gw = 30 + Math.floor(Math.random() * 160);
        const gx = Math.floor(Math.random() * (W - gw));
        ctx.fillStyle = `rgba(${MG},${0.04 + hr * 0.04})`;
        ctx.fillRect(gx, gy, gw, 2);
      } else if (Math.random() < 0.005 + hr * 0.008) {
        matrixState.glitchF = 1 + Math.floor(Math.random() * 2);
      }

      // Overall vignette — green normally, deepens to dark red during boss
      const vigColor = isBossAlarm ? "20,0,0" : "0,10,2";
      const vigGrd = ctx.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, W * 0.65);
      vigGrd.addColorStop(0, "rgba(0,0,0,0)");
      vigGrd.addColorStop(1, `rgba(${vigColor},${0.28 + hr * 0.18})`);
      ctx.fillStyle = vigGrd;
      ctx.fillRect(0, 0, W, H);
      // Heat intensity tint
      if (hr > 0.3) {
        ctx.fillStyle = `rgba(${MG},${(hr - 0.3) * 0.06})`;
        ctx.fillRect(0, 0, W, H);
      }

      ctx.restore();
    }
    // called from render() — dispatches to correct arena overlay
    // ═══════════════════════════════════════════════════════════════════════
    // COURT MAPS — PENALTY BOX, STACK OVERFLOW, MEMORY LEAK, DEFRAG
    // Drawing only. The rules are in glitchpong-arenas.js (docs/arenas.md);
    // nothing in this section moves the ball or a paddle.
    // ═══════════════════════════════════════════════════════════════════════
    const COURT_MAP_NET = {
      penalty: "rgba(214,255,226,0.20)",
      overflow: "rgba(255,157,60,0.22)",
      leak: "rgba(255,107,107,0.20)",
      defrag: "rgba(90,169,255,0.22)",
      freefall: "rgba(201,167,255,0.22)",
      coolant: "rgba(168,236,255,0.22)",
      rooftop: "rgba(170,184,214,0.20)",
      beat: "rgba(198,255,61,0.20)",
      bricks: "rgba(255,79,123,0.16)",
      tilt: "rgba(242,244,255,0.16)",
      portal: "rgba(46,230,197,0.20)",
      train: "rgba(143,155,255,0.14)",
      echo: "rgba(183,155,255,0.20)",
      panic: "rgba(255,91,91,0.18)",
      lair: "rgba(208,107,255,0.16)"
    };

    // Walls are filled with a small repeating tile, painted once, instead of
    // hundreds of little rectangles a frame.
    const courtMapPatterns = {};
    function courtMapPattern(key, size, paint) {
      if (!courtMapPatterns[key]) {
        const tile = document.createElement("canvas");
        tile.width = tile.height = size;
        paint(tile.getContext("2d"), size);
        courtMapPatterns[key] = ctx.createPattern(tile, "repeat");
      }
      return courtMapPatterns[key];
    }

    // Labels at the top of the court have to clear the HUD bar.
    function courtMapLabelY(y) { return Math.max(y, isMobileDevice ? 50 : 84); }

    // A cheap repeatable 0..1 value, so scattered details stay put between frames.
    function courtMapNoise(i) {
      const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    }

    function courtMapFill(top, bottom) {
      const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
      bg.addColorStop(0, top);
      bg.addColorStop(1, bottom);
      ctx.fillStyle = bg;
      ctx.fillRect(-60, -60, canvas.width + 120, canvas.height + 120);
    }

    function courtMapFinish() {
      const W = canvas.width, H = canvas.height;
      if (!savingPower()) {
        ctx.fillStyle = "rgba(255,255,255,0.016)";
        for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);
      }
      const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
      vignette.addColorStop(0, "rgba(0,0,0,0)");
      vignette.addColorStop(1, "rgba(0,0,0,0.38)");
      ctx.fillStyle = vignette;
      ctx.fillRect(-60, -60, W + 120, H + 120);
    }

    // Returns false when the current arena isn't a court map.
    function drawCourtMapBackdrop(hr) {
      const draw = {
        penalty: drawPenaltyBackdrop, overflow: drawOverflowBackdrop, leak: drawLeakBackdrop, defrag: drawDefragBackdrop,
        freefall: drawFreefallBackdrop, coolant: drawCoolantBackdrop, rooftop: drawRooftopBackdrop, beat: drawBeatBackdrop,
        bricks: drawBricksBackdrop, tilt: drawTiltBackdrop, portal: drawPortalBackdrop, train: drawTrainBackdrop,
        echo: drawEchoBackdrop, panic: drawPanicBackdrop, lair: drawLairBackdrop
        // (ARCHIVE BUILD 0.1 has none: under the prototype is the ordinary Glitch Arena)
      }[currentArenaId];
      if (!draw) return false;
      ctx.save();
      draw(hr);
      courtMapFinish();
      ctx.restore();
      return true;
    }

    // Walls that reach into the court are drawn with it, under the camera, so
    // they line up with the ball.
    function drawCourtMapRules(hr) {
      ctx.save();
      if (arenaRules.id === "leak") drawLeakWalls(hr);
      else if (arenaRules.id === "defrag") drawDefragWalls(hr);
      else if (arenaRules.id === "coolant") drawCoolantIce(hr);
      else if (arenaRules.id === "beat") drawBeatWindow(hr);
      else if (OBJECT_MAPS[arenaRules.id] && !bossModeActive && !preBossActive) {
        // The Eye takes the middle of the court, so these step aside for it.
        if (arenaRules.id === "bricks") drawBricks(hr);
        else if (arenaRules.id === "tilt") drawBumpers(hr);
        else if (arenaRules.id === "portal") drawPortals(hr);
        else drawTrain(hr);
      }
      drawSparks();
      ctx.restore();
    }

    // PENALTY BOX's posts, STACK OVERFLOW's seam and FREEFALL's lit floor sit on
    // the screen edge (COOLANT LEAK's skid marks sit on the paddles). They
    // are drawn with the paddles, after the camera: it zooms in as Heat rises
    // and would push anything out there off the screen just when it matters.
    function drawCourtMapEdges(hr) {
      const draw = { penalty: drawPenaltyPosts, overflow: drawOverflowSeam, freefall: drawFreefallGravity, coolant: drawCoolantSkids }[arenaRules.id];
      if (!draw) return;
      ctx.save();
      draw(hr);
      ctx.restore();
    }

    // ── PENALTY BOX: a pitch under floodlights ──────────────────────────────
    function drawPenaltyBackdrop(hr) {
      const W = canvas.width, H = canvas.height;
      courtMapFill("#04140d", "#020b07");

      const stripes = 10, stripeW = W / stripes;
      // The arena's accent (from 50% Heat): the mown stripes of the pitch light in
      // turn on the beat, and the floodlights flare on the first beat of a bar.
      for (let i = 0; i < stripes; i++) {
        const lit = i % 2 === mapAccent.count % 2 ? mapAccent.beat * 0.12 : 0;
        if (i % 2 && !lit) continue;
        ctx.fillStyle = `rgba(70,170,100,${(i % 2 ? 0 : 0.05) + lit})`;
        ctx.fillRect(i * stripeW, -60, stripeW, H + 120);
      }

      [[0, 0], [W, 0]].forEach(([x, y]) => {
        const lamp = ctx.createRadialGradient(x, y, 10, x, y, W * 0.5);
        lamp.addColorStop(0, `rgba(255,236,160,${0.10 + hr * 0.05 + mapAccent.bar * 0.12})`);
        lamp.addColorStop(1, "rgba(255,236,160,0)");
        ctx.fillStyle = lamp;
        ctx.fillRect(-60, -60, W + 120, H + 120);
      });

      const chalk = `rgba(214,255,226,${0.13 + hr * 0.05})`;
      const wallL = leftX - 4, wallR = rightX + paddleW + 4;
      ctx.strokeStyle = chalk;
      ctx.fillStyle = chalk;
      ctx.lineWidth = 2;
      ctx.strokeRect(wallL, 8, wallR - wallL, H - 16);
      const circleR = Math.min(H * 0.2, W * 0.12);
      ctx.beginPath(); ctx.arc(W / 2, H / 2, circleR, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(W / 2, H / 2, 4, 0, Math.PI * 2); ctx.fill();
      [[wallL, 1], [wallR, -1]].forEach(([x, dir]) => {
        const boxW = W * 0.15, boxH = H * 0.74, sixW = W * 0.055, sixH = H * 0.4;
        ctx.strokeRect(dir > 0 ? x : x - boxW, (H - boxH) / 2, boxW, boxH);
        ctx.strokeRect(dir > 0 ? x : x - sixW, (H - sixH) / 2, sixW, sixH);
        const spotX = x + dir * W * 0.105, arcR = circleR * 0.8;
        ctx.beginPath(); ctx.arc(spotX, H / 2, 3, 0, Math.PI * 2); ctx.fill();
        const half = Math.acos(Math.min(1, (boxW - W * 0.105) / arcR));
        ctx.beginPath();
        ctx.arc(spotX, H / 2, arcR, (dir > 0 ? 0 : Math.PI) - half, (dir > 0 ? 0 : Math.PI) + half);
        ctx.stroke();
      });
    }

    function drawPenaltyPosts(hr) {
      const W = canvas.width, H = canvas.height, c = courtNow(), state = arenaRules.penalty;
      const post = courtMapPattern("penaltyPost", 24, (g, n) => {
        g.fillStyle = "#121a12";
        g.fillRect(0, 0, n, n);
        g.strokeStyle = "rgba(255,224,102,0.55)";
        g.lineWidth = 5;
        for (let o = -n; o <= n; o += n / 2) { g.beginPath(); g.moveTo(o, n); g.lineTo(o + n, 0); g.stroke(); }
      });
      const net = courtMapPattern("penaltyNet", 12, (g, n) => {
        g.strokeStyle = "rgba(255,255,255,0.30)";
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(n, n); g.moveTo(n, 0); g.lineTo(0, n); g.stroke();
      });
      [["left", c.leftWall, -1, "103,239,255"], ["right", c.rightWall, 1, "255,79,216"]].forEach(([side, face, dir, rgb]) => {
        const m = ArenaRules.mouth(arenaRules, c, side), flash = state.flash[side];
        const x0 = dir < 0 ? -60 : face, w = dir < 0 ? face + 60 : W + 60 - face;
        const parts = [[-60, m.top + 60], [m.bottom, H + 60 - m.bottom]];

        // the goal: a lit net in the defender's colour
        ctx.fillStyle = `rgba(${rgb},0.16)`;
        ctx.fillRect(x0, m.top, w, m.bottom - m.top);
        ctx.fillStyle = net;
        ctx.fillRect(x0, m.top, w, m.bottom - m.top);
        ctx.fillStyle = `rgba(${rgb},0.05)`;
        ctx.fillRect(dir < 0 ? face : face - 70, m.top, 70, m.bottom - m.top);

        // the posts: everything else on the end wall
        parts.forEach(([y, h]) => {
          ctx.fillStyle = post;
          ctx.fillRect(x0, y, w, h);
          ctx.fillStyle = "rgba(255,224,102,0.035)";
          ctx.fillRect(dir < 0 ? face : face - 26, y, 26, h);
          if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.55})`; ctx.fillRect(x0, y, w, h); }
        });
        ctx.shadowColor = "rgba(255,224,102,0.85)";
        ctx.shadowBlur = 10 + flash * 16;
        ctx.fillStyle = `rgba(255,238,160,${0.8 + flash * 0.2})`;
        parts.forEach(([y, h]) => ctx.fillRect(dir < 0 ? face - 3 : face, y, 3, h));
        ctx.shadowColor = `rgba(${rgb},0.9)`;
        ctx.fillStyle = `rgba(${rgb},0.95)`;
        [m.top - 4, m.bottom].forEach((y) => ctx.fillRect(x0, y, w, 4));
        ctx.shadowBlur = 0;

        // at Critical Heat the mouths start to move: say which way
        if (state.amount > 0.02) {
          const phase = state.phase + (side === "right" ? ArenaRules.TUNING.driftOffset : 0);
          const up = Math.cos(phase) < 0, ax = face - dir * 20;
          const ay = up ? m.top + 16 : m.bottom - 16, s = up ? -1 : 1;
          ctx.fillStyle = `rgba(${rgb},${0.35 + state.amount * 0.55})`;
          ctx.beginPath();
          ctx.moveTo(ax, ay + s * 9); ctx.lineTo(ax - 7, ay - s * 4); ctx.lineTo(ax + 7, ay - s * 4);
          ctx.closePath(); ctx.fill();
        }
      });
    }

    // ── STACK OVERFLOW: stack frames that scroll for ever ───────────────────
    function drawOverflowBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#150b03", "#0a0502");

      // Everything drifts up and comes back in at the bottom, like the ball will.
      const rowH = 56, travel = t * (16 + hr * 30), scroll = travel % rowH, first = Math.floor(travel / rowH);
      ctx.font = "10px monospace";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      for (let y = -scroll, i = 0; y < H + rowH; y += rowH, i++) {
        ctx.fillStyle = "rgba(255,157,60,0.08)";
        ctx.fillRect(-60, y, W + 120, 1);
        if ((first + i) % 2 === 0) { ctx.fillStyle = "rgba(255,157,60,0.02)"; ctx.fillRect(-60, y, W + 120, rowH); }
        if (!savingPower()) {
          const address = "0x" + ((0x7ff0 - (first + i) * 0x10) & 0xffff).toString(16).toUpperCase().padStart(4, "0");
          ctx.fillStyle = "rgba(255,180,100,0.16)";
          ctx.fillText(address, W * 0.27, y + rowH / 2);
          ctx.fillText(address, W * 0.73, y + rowH / 2);
        }
      }
      // The arena's accent (from 50% Heat): a frame is pushed on every beat. A
      // lit band steps up the stack, one slot a beat.
      if (mapAccent.on) {
        const slots = 6, slotH = H / slots, slotY = H - (mapAccent.count % slots + 1) * slotH;
        ctx.fillStyle = `rgba(255,157,60,${mapAccent.beat * 0.13})`;
        ctx.fillRect(-60, slotY, W + 120, slotH);
        ctx.fillStyle = `rgba(255,206,140,${mapAccent.beat * 0.55})`;
        ctx.fillRect(-60, slotY, W + 120, 2);
      }
      ctx.fillStyle = "rgba(255,157,60,0.035)";
      for (let i = 1; i < 8; i++) ctx.fillRect(W * i / 8, -60, 1, H + 120);
    }

    function drawOverflowSeam(hr) {
      const W = canvas.width, H = canvas.height, c = courtNow(), state = arenaRules.overflow;
      const glow = 0.16 + hr * 0.08 + state.flash * 0.3;
      [[0, 1], [H, -1]].forEach(([y, dir]) => {
        const fade = ctx.createLinearGradient(0, y, 0, y + dir * 34);
        fade.addColorStop(0, `rgba(255,157,60,${glow})`);
        fade.addColorStop(1, "rgba(255,157,60,0)");
        ctx.fillStyle = fade;
        ctx.fillRect(0, dir > 0 ? 0 : H - 34, W, 34);
      });
      ctx.strokeStyle = `rgba(255,200,130,${0.65 + state.flash * 0.35})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -performance.now() * 0.03;
      ctx.beginPath();
      ctx.moveTo(0, 1.5); ctx.lineTo(W, 1.5);
      ctx.moveTo(0, H - 1.5); ctx.lineTo(W, H - 1.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Matching markers on both edges: leave through one and you come back at
      // its twin. When the seam shifts, the top row slides against the bottom.
      const marks = 8, span = c.rightFace - c.leftFace;
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let k = 0; k < marks; k++) {
        const bottomX = c.leftFace + span * (k + 0.5) / marks;
        const topX = clamp(bottomX + state.shift, c.leftFace + 8, c.rightFace - 8);
        const tint = k % 2 ? "255,157,60" : "255,224,150";
        [[topX, 1], [bottomX, -1]].forEach(([x, dir]) => {
          const y = dir > 0 ? 4 : H - 4;
          ctx.fillStyle = `rgba(${tint},0.85)`;
          ctx.beginPath();
          ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + dir * 9);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = `rgba(${tint},0.7)`;
          ctx.fillText(k.toString(16).toUpperCase(), x, y + dir * 18);
        });
      }

      if (state.amount > 0.02) {
        const offset = Math.round(Math.abs(state.shift));
        ctx.fillStyle = `rgba(255,200,130,${0.35 + state.amount * 0.6})`;
        ctx.fillText(`SEAM SHIFT ${state.shift < 0 ? "<<" : ">>"} 0x${offset.toString(16).toUpperCase().padStart(2, "0")}`, W / 2, courtMapLabelY(0));
      }
    }

    // ── MEMORY LEAK: a heap that fills from both ends ───────────────────────
    function drawLeakBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#0c0613", "#07040c");
      const cell = 34;
      ctx.fillStyle = "rgba(255,107,107,0.04)";
      for (let x = 0; x < W; x += cell) ctx.fillRect(x, -60, 1, H + 120);
      for (let y = 0; y < H; y += cell) ctx.fillRect(-60, y, W + 120, 1);

      // Allocated blocks that nobody freed. More of them as the court fills.
      const used = arenaRules.id === "leak" ? arenaRules.leak.inset / Math.max(1, ArenaRules.leakMaxInset(courtNow())) : 0;
      const blocks = Math.round((14 + used * 40 + hr * 14) * (savingPower() ? 0.5 : 1));
      const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
      for (let i = 0; i < blocks; i++) {
        const x = Math.floor(courtMapNoise(i) * cols) * cell, y = Math.floor(courtMapNoise(i + 400) * rows) * cell;
        // The arena's accent (from 50% Heat): every block nobody freed throbs on
        // the beat, all together.
        const alpha = 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.7)) + mapAccent.beat * 0.17 + mapAccent.bar * 0.08;
        ctx.fillStyle = i % 5 === 0 ? `rgba(180,130,255,${alpha})` : `rgba(255,107,107,${alpha})`;
        ctx.fillRect(x + 2, y + 2, cell - 3, cell - 3);
      }
    }

    function drawLeakWalls(hr) {
      const W = canvas.width, H = canvas.height, state = arenaRules.leak, inset = state.inset;
      const t = performance.now() * 0.001;
      const heap = courtMapPattern("leakHeap", 34, (g, n) => {
        g.fillStyle = "#1d0812";
        g.fillRect(0, 0, n, n);
        g.fillStyle = "rgba(255,107,107,0.34)";
        g.fillRect(2, 2, n - 3, n - 3);
        g.fillStyle = "rgba(29,8,18,0.55)";
        g.fillRect(7, 7, n - 13, n - 13);
      });
      const edge = 0.55 + hr * 0.3 + state.snap * 0.4;
      [[-60, inset + 60, inset - 3, 1], [H - inset, inset + 60, H - inset, -1]].forEach(([y, h, lineY, dir]) => {
        if (inset > 0.5) {
          ctx.fillStyle = heap;
          ctx.fillRect(-60, y, W + 120, h);
          // drips reaching into the court
          ctx.fillStyle = "rgba(255,107,107,0.5)";
          for (let i = 0; i < 9; i++) {
            const x = courtMapNoise(i + (dir > 0 ? 0 : 50)) * W;
            const len = 5 + 9 * (0.5 + 0.5 * Math.sin(t * 2.1 + i * 2.3));
            ctx.fillRect(x, dir > 0 ? inset : H - inset - len, 3, len);
          }
        }
        ctx.shadowColor = "rgba(255,107,107,0.9)";
        ctx.shadowBlur = 12;
        ctx.fillStyle = `rgba(255,${Math.round(140 + state.snap * 115)},${Math.round(140 + state.snap * 115)},${Math.min(1, edge)})`;
        ctx.fillRect(-60, lineY, W + 120, 3);
        ctx.shadowBlur = 0;
      });

      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const used = Math.round(100 * inset / Math.max(1, ArenaRules.leakMaxInset(courtNow())));
      if (state.snap > 0.05) {
        ctx.fillStyle = `rgba(255,235,235,${state.snap})`;
        ctx.fillText("MEMORY FREED", W / 2, courtMapLabelY(inset + 22));
      } else if (used > 0) {
        ctx.fillStyle = `rgba(255,150,150,${0.45 + (used / 100) * 0.45})`;
        ctx.fillText(`LEAKED ${used}%`, W / 2, courtMapLabelY(inset + 22));
      }
    }

    // ── DEFRAG: a disk map mid-defragment ───────────────────────────────────
    const DEFRAG_COLORS = ["47,107,255", "77,226,255", "255,79,109", "240,246,255"];
    function drawDefragBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#030b18", "#02060e");
      const cell = 44;
      ctx.fillStyle = "rgba(90,169,255,0.04)";
      for (let x = 0; x < W; x += cell) ctx.fillRect(x, -60, 1, H + 120);
      for (let y = 0; y < H; y += cell) ctx.fillRect(-60, y, W + 120, 1);

      // Loose clusters waiting to be moved, and the read head working along them.
      const clusters = savingPower() ? 18 : 40, cols = Math.ceil(W / 22), rows = Math.ceil(H / 22);
      const head = Math.floor(t * (5 + hr * 8)) % clusters;
      for (let i = 0; i < clusters; i++) {
        const x = Math.floor(courtMapNoise(i + 90) * cols) * 22, y = Math.floor(courtMapNoise(i + 700) * rows) * 22;
        // The arena's accent (from 50% Heat): the loose clusters light one colour
        // at a time, a colour a beat.
        const lit = i % 3 === mapAccent.count % 3 ? mapAccent.beat * 0.36 : 0;
        ctx.fillStyle = `rgba(${i === head ? DEFRAG_COLORS[3] : DEFRAG_COLORS[i % 3]},${i === head ? 0.5 : 0.11 + lit})`;
        ctx.fillRect(x + 2, y + 2, 18, 18);
      }
      ctx.font = "10px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(140,190,255,0.16)";
      ctx.fillText(`DEFRAGMENTING DRIVE C:  ${Math.floor((t * 2.5) % 100)}%`, W / 2, H * 0.5 + Math.min(H * 0.2, W * 0.12) + 18);
    }

    function drawDefragWalls(hr) {
      const W = canvas.width, H = canvas.height, c = courtNow(), state = arenaRules.defrag;
      const n = state.top.length - 1;
      if (n < 1) return;
      const cells = courtMapPattern("defragCells", 48, (g, size) => {
        g.fillStyle = "#04112a";
        g.fillRect(0, 0, size, size);
        const order = [0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 3, 0, 1];
        order.forEach((colour, i) => {
          g.fillStyle = `rgba(${DEFRAG_COLORS[colour]},${colour === 0 ? 0.55 : 0.8})`;
          g.fillRect((i % 4) * 12 + 1, Math.floor(i / 4) * 12 + 1, 10, 10);
        });
      });
      const xAt = (i) => c.leftFace + (c.rightFace - c.leftFace) * i / n;
      const trace = (profile, top, close) => {
        const y = (d) => top ? d : H - d;
        ctx.beginPath();
        if (close) { ctx.moveTo(-60, top ? -60 : H + 60); ctx.lineTo(-60, y(profile[0])); }
        else ctx.moveTo(-60, y(profile[0]));
        for (let i = 0; i <= n; i++) ctx.lineTo(xAt(i), y(profile[i]));
        ctx.lineTo(W + 60, y(profile[n]));
        if (close) { ctx.lineTo(W + 60, top ? -60 : H + 60); ctx.closePath(); }
      };
      ["top", "bottom"].forEach((wall) => {
        const top = wall === "top";
        trace(state[wall], top, true);
        ctx.fillStyle = cells;
        ctx.fill();
        if (state.moved > 0) { ctx.fillStyle = `rgba(170,215,255,${state.moved * 0.3})`; ctx.fill(); }
        trace(state[wall], top, false);
        ctx.strokeStyle = `rgba(150,205,255,${0.8 + hr * 0.2})`;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = "round";
        ctx.shadowColor = "rgba(90,169,255,0.9)";
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.shadowBlur = 0;
      });

      // At high Heat a wall is about to move: outline where it is going first.
      if (state.pending) {
        const top = state.pending.wall === "top", blink = 0.45 + 0.45 * Math.sin(performance.now() * 0.03);
        trace(state.pending.profile, top, false);
        ctx.strokeStyle = `rgba(255,209,102,${blink})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "bold 11px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(255,209,102,${0.5 + blink * 0.5})`;
        const band = courtBand();
        ctx.fillText("MOVING CLUSTERS", W / 2, top ? courtMapLabelY(band.top + 16) : band.bottom - 16);
      }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // BALL MAPS — FREEFALL, COOLANT LEAK, ROOFTOP, BEAT DROP
    // Drawing only, like the court maps above. Each backdrop also has to look
    // right with no rules running (an online match), so it falls back to a
    // resting state: gravity down, solid ice, calm air, the slowest tempo.
    // ═══════════════════════════════════════════════════════════════════════
    const calmFlashes = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    // ── FREEFALL: everything in the room is falling too ─────────────────────
    let freefallDrift = 0;   // how far the dust has fallen, so a flip turns it round smoothly
    function drawFreefallBackdrop(hr) {
      const W = canvas.width, H = canvas.height;
      const dir = arenaRules.id === "freefall" ? arenaRules.freefall.dir : 1;
      courtMapFill("#0b0719", "#06040f");
      ctx.fillStyle = "rgba(201,167,255,0.035)";
      for (let i = 1; i < 12; i++) ctx.fillRect(W * i / 12, -60, 1, H + 120);

      // Dust streaks fall the way gravity points. They are the quickest read of it.
      freefallDrift += dir * (2.4 + hr * 2.6);
      const motes = savingPower() ? 22 : 48;
      for (let i = 0; i < motes; i++) {
        // The arena's accent (from 50% Heat): the dust streaks stretch and
        // brighten on the beat. They still fall the way gravity points.
        const depth = 0.45 + courtMapNoise(i + 30) * 0.9, len = (10 + depth * 16) * (1 + mapAccent.beat * 1.3);
        const x = courtMapNoise(i) * W;
        const y = (((courtMapNoise(i + 200) * (H + 80) + freefallDrift * depth) % (H + 80)) + H + 80) % (H + 80) - 40;
        ctx.fillStyle = `rgba(201,167,255,${0.07 + depth * 0.1 + mapAccent.beat * 0.24})`;
        ctx.fillRect(x, y - (dir > 0 ? len : 0), 1.5, len);
      }
    }

    function drawFreefallGravity(hr) {
      const W = canvas.width, H = canvas.height, state = arenaRules.freefall;
      const down = state.dir > 0, pull = Math.abs(state.dir), t = performance.now() * 0.001;

      // The surface the ball is falling towards is lit; the other one is dark.
      const edge = down ? H : 0, into = down ? -1 : 1;
      const pad = ctx.createLinearGradient(0, edge, 0, edge + into * 70);
      pad.addColorStop(0, `rgba(201,167,255,${0.30 * pull})`);
      pad.addColorStop(1, "rgba(201,167,255,0)");
      ctx.fillStyle = pad;
      ctx.fillRect(0, down ? H - 70 : 0, W, 70);
      ctx.shadowColor = "rgba(201,167,255,0.9)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = `rgba(226,205,255,${0.25 + 0.6 * pull})`;
      ctx.fillRect(0, down ? H - 4 : 0, W, 4);
      ctx.shadowBlur = 0;

      // Chevrons sliding the way things fall.
      const slide = (t * 46) % 34;
      ctx.strokeStyle = `rgba(201,167,255,${0.16 * pull})`;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      [0.25, 0.75].forEach((share) => {
        const x = W * share;
        for (let k = -1; k < 3; k++) {
          const y = H / 2 + (down ? 1 : -1) * (k * 34 + slide - 34);
          ctx.beginPath();
          ctx.moveTo(x - 16, y - (down ? 9 : -9)); ctx.lineTo(x, y); ctx.lineTo(x + 16, y - (down ? 9 : -9));
          ctx.stroke();
        }
      });

      if (state.flip > 0.02) {
        ctx.font = "bold 13px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(236,222,255,${Math.min(1, state.flip * 1.4)})`;
        ctx.fillText(state.want < 0 ? "GRAVITY FLIP  ▲" : "GRAVITY RESTORED  ▼", W / 2, courtMapLabelY(0));
      }
    }

    // ── COOLANT LEAK: a server hall frozen over ─────────────────────────────
    // 1 on solid ice, 0 once Heat has melted it.
    function coolantIce() {
      if (arenaRules.id !== "coolant") return 1;
      const cold = ArenaRules.TUNING.gripCold;
      return 1 - (arenaRules.coolant.grip - cold) / (1 - cold);
    }

    function drawCoolantBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001, ice = coolantIce();
      courtMapFill("#05141d", "#020a10");

      // Reflections on the ice: long pale streaks that fade as it melts.
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.42);
      for (let i = 0; i < 9; i++) {
        const y = (courtMapNoise(i + 11) - 0.5) * H * 1.6, w = 2 + courtMapNoise(i + 60) * 26;
        ctx.fillStyle = `rgba(190,240,255,${(0.015 + courtMapNoise(i + 5) * 0.03) * (0.25 + ice * 0.75)})`;
        ctx.fillRect(-W, y, W * 2, w);
      }
      ctx.restore();

      // Coolant pipes along the top and bottom, and the joints that are leaking.
      [[18, 1], [H - 30, -1]].forEach(([y, dir], row) => {
        ctx.fillStyle = "rgba(120,200,230,0.10)";
        ctx.fillRect(-60, y, W + 120, 12);
        ctx.fillStyle = "rgba(190,240,255,0.14)";
        ctx.fillRect(-60, y + 2, W + 120, 2);
        for (let i = 0; i < 7; i++) {
          const x = W * (i + 0.5) / 7 + (row ? W / 14 : 0);
          ctx.fillStyle = "rgba(150,220,245,0.22)";
          ctx.fillRect(x - 9, y - 3, 18, 18);
          if (dir > 0 && i % 2 === 0) {
            // drips from the upper pipe
            const fall = ((t * (0.55 + courtMapNoise(i) * 0.4) + courtMapNoise(i + 9)) % 1);
            ctx.fillStyle = `rgba(168,236,255,${0.5 * (1 - fall)})`;
            ctx.fillRect(x - 1.5, y + 16 + fall * H * 0.22, 3, 9);
            // The arena's accent (from 50% Heat): every leaking joint lets a drop
            // go on the beat. It lands on the next one and leaves a ring.
            if (mapAccent.on) {
              const drop = H * 0.22, landY = y + 16 + drop;
              ctx.fillStyle = `rgba(206,246,255,${0.8 * mapAccent.on})`;
              ctx.fillRect(x - 2.5, y + 16 + mapAccent.phase * mapAccent.phase * drop - 16, 5, 16);
              ctx.strokeStyle = `rgba(190,240,255,${Math.pow(1 - mapAccent.phase, 1.5) * mapAccent.on * 0.85})`;
              ctx.lineWidth = 2;
              ctx.beginPath(); ctx.ellipse(x, landY, 8 + mapAccent.phase * 56, 3 + mapAccent.phase * 15, 0, 0, Math.PI * 2); ctx.stroke();
            }
          }
        }
      });

      // Frost crystals.
      const flakes = savingPower() ? 12 : 26;
      ctx.strokeStyle = `rgba(210,245,255,${0.05 + ice * 0.10})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < flakes; i++) {
        const x = courtMapNoise(i + 300) * W, y = courtMapNoise(i + 340) * H, r = 5 + courtMapNoise(i + 380) * 9;
        for (let a = 0; a < 3; a++) {
          const ang = a * Math.PI / 3 + courtMapNoise(i) * 0.6;
          ctx.moveTo(x - Math.cos(ang) * r, y - Math.sin(ang) * r);
          ctx.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
        }
      }
      ctx.stroke();
    }

    function drawCoolantIce(hr) {
      const W = canvas.width, H = canvas.height, ice = coolantIce();
      // Frost creeping in from the top and bottom; it retreats as the ice melts.
      [[0, 1], [H, -1]].forEach(([y, dir]) => {
        const reach = 30 + ice * 70;
        const frost = ctx.createLinearGradient(0, y, 0, y + dir * reach);
        frost.addColorStop(0, `rgba(205,245,255,${0.05 + ice * 0.22})`);
        frost.addColorStop(1, "rgba(205,245,255,0)");
        ctx.fillStyle = frost;
        ctx.fillRect(-60, dir > 0 ? 0 : H - reach, W + 120, reach);
      });
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const grip = Math.round(arenaRules.coolant.grip * 100);
      ctx.fillStyle = grip >= 100 ? "rgba(255,190,130,0.75)" : `rgba(190,240,255,${0.5 + (grip / 100) * 0.3})`;
      ctx.fillText(grip >= 100 ? "ICE MELTED  //  FULL GRIP" : `GRIP ${grip}%`, W / 2, courtMapLabelY(0));
    }

    // Skid marks behind a sliding paddle. Drawn with the paddles, after the camera.
    function drawCoolantSkids() {
      [["left", leftX, leftY, "168,236,255"], ["right", rightX, rightY, "255,190,236"]].forEach(([side, x, y, rgb]) => {
        const v = arenaRules.coolant.v[side], speed = Math.abs(v);
        if (speed < 0.8) return;
        for (let k = 1; k <= 3; k++) {
          ctx.fillStyle = `rgba(${rgb},${Math.min(0.2, speed * 0.03) / k})`;
          ctx.fillRect(x, y - v * k * 2.6, paddleW, paddleH);
        }
        // ice thrown up off the leading edge
        ctx.fillStyle = `rgba(230,250,255,${Math.min(0.7, speed * 0.09)})`;
        const lead = v > 0 ? y + paddleH : y;
        for (let k = 0; k < 4; k++) {
          const spray = courtMapNoise(k + Math.floor(performance.now() / 50));
          ctx.fillRect(x - 6 + spray * (paddleW + 12), lead + Math.sign(v) * (2 + courtMapNoise(k + 7) * 9), 2, 2);
        }
      });
    }

    // ── ROOFTOP: a storm over the city ──────────────────────────────────────
    function drawRooftopBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#080c18", "#0c1322");

      // Storm cloud along the top.
      for (let i = 0; i < 6; i++) {
        const cx = courtMapNoise(i + 20) * W + Math.sin(t * 0.05 + i) * 30, cy = courtMapNoise(i + 40) * H * 0.16;
        const cloud = ctx.createRadialGradient(cx, cy, 10, cx, cy, W * 0.24);
        cloud.addColorStop(0, "rgba(120,136,170,0.10)");
        cloud.addColorStop(1, "rgba(120,136,170,0)");
        ctx.fillStyle = cloud;
        ctx.fillRect(-60, -60, W + 120, H * 0.5 + 60);
      }

      // Two rows of skyline behind the roof, far then near.
      [[0.40, 0.22, "#0d1424", 70, 0.10], [0.30, 0.14, "#090e1a", 0, 0.20]].forEach(([tall, low, colour, seed, lit]) => {
        let x = -20, i = 0;
        while (x < W + 20) {
          const w = 46 + courtMapNoise(seed + i) * 74, h = H * (low + courtMapNoise(seed + i + 31) * (tall - low));
          ctx.fillStyle = colour;
          ctx.fillRect(x, H - h, w, h + 60);
          for (let k = 0; k < 7; k++) {
            if (courtMapNoise(seed + i * 9 + k) > 0.55) continue;
            // The arena's accent (from 50% Heat): the city's windows light in
            // time, half of them on each beat, and the aerial's lamp blinks with
            // them. (Not lightning: here a strike turns the wind round.)
            const glow = (i + k + mapAccent.count) % 2 === 0 ? mapAccent.beat : 0;
            ctx.fillStyle = `rgba(255,214,140,${lit * (0.5 + courtMapNoise(seed + i + k * 3) * 0.5) + glow * 0.8})`;
            ctx.fillRect(x + 6 + courtMapNoise(seed + i * 5 + k) * (w - 14), H - h + 8 + courtMapNoise(seed + i * 7 + k) * (h - 16), 3 + glow * 3, 4 + glow * 3);
          }
          x += w + 3;
          i++;
        }
      });

      // An aerial with a warning light, and the roof's wet edge.
      const mastX = W * 0.86;
      ctx.fillStyle = "#070b14";
      ctx.fillRect(mastX, H * 0.34, 3, H * 0.66);
      ctx.fillRect(mastX - 12, H * 0.42, 27, 2);
      ctx.fillStyle = `rgba(255,70,70,${0.25 + 0.6 * (Math.sin(t * 2.2) > 0.4 ? 1 : 0) * (1 - mapAccent.on) + 0.7 * mapAccent.beat})`;
      ctx.beginPath(); ctx.arc(mastX + 1.5, H * 0.34, 3 + mapAccent.beat * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(170,184,214,0.06)";
      for (let i = 0; i < 5; i++) ctx.fillRect(courtMapNoise(i + 3) * W * 0.8, H * (0.2 + courtMapNoise(i + 13) * 0.6), W * 0.2, 1);
    }

    // Rain, the wind readout and lightning go over the court, ball included.
    let rainFall = 0, rainSlide = 0;
    function drawRooftopStorm(hr) {
      const W = canvas.width, H = canvas.height, live = arenaRules.id === "rooftop";
      const state = live ? arenaRules.rooftop : { wind: 0, flash: 0, bolt: 0 };
      // The ball's speed is in court units; turn the wind into pixels a frame.
      const gust = state.wind * courtSpeedScale();
      ctx.save();

      // Rain leans the way the wind blows, and leans further the harder it blows.
      const speed = 11 + hr * 5, lean = gust * 2.4;
      rainFall += speed;
      rainSlide += lean;
      const drops = savingPower() ? 40 : 96, spanX = W + 240, spanY = H + 60;
      ctx.strokeStyle = "rgba(176,196,236,0.30)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < drops; i++) {
        const depth = 0.6 + courtMapNoise(i + 500) * 0.8;
        const x = (((courtMapNoise(i + 520) * spanX + rainSlide * depth) % spanX) + spanX) % spanX - 120;
        const y = ((courtMapNoise(i + 560) * spanY + rainFall * depth) % spanY) - 30;
        ctx.moveTo(x, y);
        ctx.lineTo(x - lean * depth * 1.5, y - speed * depth * 1.5);
      }
      ctx.stroke();

      if (live) {
        // Say it in words as well: arrows for strength, pointing the way the ball is pushed.
        const strongest = ArenaRules.TUNING.windCalm + ArenaRules.TUNING.windHeat;
        const bars = Math.min(4, Math.round(Math.abs(state.wind) / strongest * 5));
        const arrows = bars ? (state.wind > 0 ? "›" : "‹").repeat(bars) : "";
        ctx.font = "bold 12px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(200,214,244,${bars ? 0.55 + bars * 0.1 : 0.4})`;
        ctx.fillText(bars ? (state.wind > 0 ? `WIND ${arrows}` : `${arrows} WIND`) : "CALM", W / 2, courtMapLabelY(0));
      }

      if (state.flash > 0.01) {
        const strength = (calmFlashes ? 0.25 : 1) * Math.min(1, rules.fx);
        if (state.flash > 0.55 && strength > 0) {
          // the bolt: a jagged line from the cloud, there for a few frames
          let x = W * (0.12 + state.bolt * 0.76), y = 0;
          ctx.strokeStyle = `rgba(240,246,255,${0.9 * strength})`;
          ctx.shadowColor = "rgba(190,210,255,0.9)";
          ctx.shadowBlur = 18;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let k = 0; k < 9; k++) {
            x += (courtMapNoise(state.bolt * 97 + k) - 0.5) * 70;
            y += H * 0.065;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        ctx.fillStyle = `rgba(214,226,255,${state.flash * state.flash * 0.30 * strength})`;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }

    // ── BEAT DROP: a dance floor ────────────────────────────────────────────
    // The beat clock. With no rules running it ticks at the slowest tempo.
    function beatClock() {
      if (arenaRules.id === "beat") return arenaRules.beat.phase;
      return performance.now() / 60000 * (ArenaRules ? ArenaRules.TUNING.bpm[0] : 104);
    }

    function drawBeatBackdrop(hr) {
      const W = canvas.width, H = canvas.height;
      const phase = beatClock(), beat = Math.floor(phase), part = phase - beat;
      const pulse = Math.pow(1 - part, 3);          // 1 on the beat, fading to the next one
      const tints = ["198,255,61", "255,79,216", "103,239,255"];
      courtMapFill("#08070f", "#050409");

      // Floor tiles: every other one lights on each beat, then they swap.
      const cols = 8, rows = 4, tw = W / cols, th = H / rows;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const on = (c + r + beat) % 2 === 0;
          ctx.fillStyle = `rgba(${tints[(c + r * 2 + beat) % 3]},${on ? 0.04 + pulse * 0.12 : 0.018})`;
          ctx.fillRect(c * tw + 2, r * th + 2, tw - 4, th - 4);
        }
      }

      // The arena's accent (from 50% Heat): the club lights come on. Two beams
      // from the top corners swing to a new spot on the floor on every beat.
      if (mapAccent.on) {
        [[0, "255,79,216"], [W, "103,239,255"]].forEach(([x, tint], side) => {
          const aim = W * (0.22 + 0.56 * courtMapNoise(mapAccent.count * 7 + side * 31)), half = W * 0.07;
          const beam = ctx.createLinearGradient(x, 0, aim, H);
          beam.addColorStop(0, `rgba(${tint},${0.05 * mapAccent.on + 0.17 * mapAccent.beat})`);
          beam.addColorStop(1, `rgba(${tint},0)`);
          ctx.fillStyle = beam;
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(aim - half, H); ctx.lineTo(aim + half, H); ctx.closePath(); ctx.fill();
        });
      }

      // Level meters along the top and bottom edges.
      const bars = savingPower() ? 20 : 40, bw = W / bars;
      ctx.fillStyle = `rgba(198,255,61,${0.10 + pulse * 0.14})`;
      for (let i = 0; i < bars; i++) {
        const level = (0.2 + 0.8 * courtMapNoise(i + beat * 13)) * (0.45 + 0.55 * pulse) * H * 0.09;
        ctx.fillRect(i * bw + 2, H - level, bw - 4, level);
        ctx.fillRect(i * bw + 2, 0, bw - 4, level * 0.7);
      }

      // A ring that closes on the centre spot exactly on the beat.
      const inner = Math.min(H * 0.12, W * 0.07), outer = inner * 3.2;
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(198,255,61,${0.16 + pulse * 0.4})`;
      ctx.beginPath(); ctx.arc(W / 2, H / 2, inner * (1 + pulse * 0.08), 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(198,255,61,${0.06 + part * 0.3})`;
      ctx.beginPath(); ctx.arc(W / 2, H / 2, inner + (outer - inner) * (1 - part), 0, Math.PI * 2); ctx.stroke();
    }

    function drawBeatWindow(hr) {
      const W = canvas.width, H = canvas.height, state = arenaRules.beat;
      // The frame lights for as long as a return would count as on the beat.
      if (ArenaRules.onBeat(arenaRules)) {
        const near = 1 - ArenaRules.beatDistance(arenaRules) / (ArenaRules.TUNING.beatWindow + 1);
        ctx.strokeStyle = `rgba(198,255,61,${0.25 + near * 0.5})`;
        ctx.lineWidth = 5;
        ctx.strokeRect(6, 6, W - 12, H - 12);
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 11px monospace";
      ctx.fillStyle = "rgba(198,255,61,0.55)";
      ctx.fillText(`${Math.round(state.bpm)} BPM`, W / 2, courtMapLabelY(0));
      if (state.hit > 0.02) {
        ctx.font = "bold 20px monospace";
        ctx.fillStyle = `rgba(226,255,150,${Math.min(1, state.hit * 1.5)})`;
        ctx.fillText("ON BEAT", W * (state.hitSide === "left" ? 0.2 : 0.8), H * 0.5 - 40 - (1 - state.hit) * 26);
      }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // OBJECT MAPS — BREAKPOINT CROSSOVER, TILT, QUANTUM SHIFT, LAST TRAIN
    // Drawing only. With no rules running (an online match) only the backdrop
    // is drawn: no bricks, bumpers, portals or train.
    // ═══════════════════════════════════════════════════════════════════════

    // Sparks thrown off whatever the ball just hit.
    const courtSparks = [];
    function burstSparks(x, y, tints, count, speed) {
      const n = savingPower() ? Math.ceil(count / 2) : count;
      for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2, pace = speed * (0.4 + Math.random() * 0.9), life = 16 + Math.floor(Math.random() * 16);
        courtSparks.push({ x, y, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, life, max: life, tint: tints[i % tints.length], size: 2 + Math.random() * 3 });
      }
      while (courtSparks.length > 90) courtSparks.shift();
    }
    function drawSparks() {
      for (let i = courtSparks.length - 1; i >= 0; i--) {
        const spark = courtSparks[i];
        spark.x += spark.vx; spark.y += spark.vy;
        spark.vy += 0.09; spark.vx *= 0.96;
        if (--spark.life <= 0) { courtSparks.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(${spark.tint},${spark.life / spark.max})`;
        ctx.fillRect(spark.x - spark.size / 2, spark.y - spark.size / 2, spark.size, spark.size);
      }
    }

    // ── BREAKPOINT CROSSOVER: the other cabinet's bricks ────────────────────
    const BRICK_TINTS = ["255,79,123", "255,138,61", "255,209,102", "140,255,140", "103,239,255", "120,150,255", "190,130,255"];
    function brickTint(i) { return BRICK_TINTS[((i % BRICK_TINTS.length) + BRICK_TINTS.length) % BRICK_TINTS.length]; }

    function drawBricksBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#0d0612", "#07040b");
      // A faint brick bond across the whole court, as if the wall went on for ever.
      const bw = 96, bh = 40;
      ctx.strokeStyle = "rgba(255,79,123,0.045)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let row = 0, y = 0; y < H; y += bh, row++) {
        ctx.moveTo(-60, y); ctx.lineTo(W + 60, y);
        for (let x = (row % 2 ? bw / 2 : 0); x < W; x += bw) { ctx.moveTo(x, y); ctx.lineTo(x, y + bh); }
      }
      ctx.stroke();
      // Now and then one of them lights, in a brick colour.
      const lit = savingPower() ? 6 : 14;
      for (let i = 0; i < lit; i++) {
        const row = Math.floor(courtMapNoise(i + 800) * Math.ceil(H / bh)), col = Math.floor(courtMapNoise(i + 830) * Math.ceil(W / bw));
        const glow = Math.max(0, Math.sin(t * (0.5 + courtMapNoise(i) * 0.8) + i * 2.1));
        ctx.fillStyle = `rgba(${brickTint(i)},${0.02 + glow * (0.05 + hr * 0.05)})`;
        ctx.fillRect(col * bw + (row % 2 ? bw / 2 : 0) + 2, row * bh + 2, bw - 4, bh - 4);
      }
      // The arena's accent (from 50% Heat): a fresh handful of the wall behind
      // lights on every beat, in the brick colours. Never next to the centre
      // line, where the real bricks are.
      if (mapAccent.on) {
        const rows = Math.ceil(H / bh), cols = Math.ceil(W / bw);
        for (let i = 0; i < 10; i++) {
          const row = Math.floor(courtMapNoise(i * 3 + mapAccent.count * 13 + 860) * rows), col = Math.floor(courtMapNoise(i * 5 + mapAccent.count * 7 + 890) * cols);
          const x = col * bw + (row % 2 ? bw / 2 : 0);
          if (Math.abs(x + bw / 2 - W / 2) < bw * 1.2) continue;
          ctx.fillStyle = `rgba(${brickTint(i + mapAccent.count)},${mapAccent.beat * 0.26})`;
          ctx.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4);
        }
      }
    }

    function drawBricks(hr) {
      const c = courtNow(), state = arenaRules.bricks, blink = 0.5 + 0.5 * Math.sin(performance.now() * 0.025);
      state.list.forEach((brick, i) => {
        const box = ArenaRules.brickBox(arenaRules, c, i), tint = brickTint(i);
        const x = box.x, y = box.y + 2, w = box.w, h = box.h - 4;
        if (brick.on) {
          ctx.shadowColor = `rgba(${tint},0.8)`;
          ctx.shadowBlur = 10;
          ctx.fillStyle = `rgba(${tint},0.92)`;
          ctx.fillRect(x, y, w, h);
          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.fillRect(x, y, w, 3);
          ctx.fillRect(x, y, 3, h);
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.fillRect(x + w - 3, y, 3, h);
          ctx.fillRect(x, y + h - 3, w, 3);
        } else if (brick.warn > 0) {
          // coming back: an outline first, so nobody is walled in by surprise
          ctx.strokeStyle = `rgba(${tint},${0.35 + blink * 0.5})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
          ctx.setLineDash([]);
          ctx.fillStyle = `rgba(${tint},${0.08 + blink * 0.1})`;
          ctx.fillRect(x, y, w, h);
        } else {
          ctx.strokeStyle = `rgba(${tint},0.10)`;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        }
      });
    }

    // ── TILT: a pinball playfield ───────────────────────────────────────────
    function drawTiltBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#12060c", "#080308");
      // Playfield art: rings, lane guides and a chase of insert lights.
      ctx.lineWidth = 2;
      [0.18, 0.31, 0.44].forEach((share, k) => {
        ctx.strokeStyle = `rgba(255,90,90,${0.07 - k * 0.015 + mapAccent.bar * 0.14})`;
        ctx.beginPath(); ctx.arc(W / 2, H / 2, H * share, 0, Math.PI * 2); ctx.stroke();
      });
      ctx.strokeStyle = "rgba(242,244,255,0.05)";
      [[0.12, 1], [0.88, -1]].forEach(([share, dir]) => {
        for (let k = 0; k < 3; k++) {
          const x = W * share + dir * k * 22;
          ctx.beginPath(); ctx.moveTo(x, H * 0.2); ctx.lineTo(x + dir * 40, H * 0.5); ctx.lineTo(x, H * 0.8); ctx.stroke();
        }
      });
      const inserts = savingPower() ? 12 : 24, chase = Math.floor(t * (5 + hr * 9)) % inserts;
      for (let i = 0; i < inserts; i++) {
        const angle = (i / inserts) * Math.PI * 2, rx = W * 0.36, ry = H * 0.4;
        const on = i === chase || i === (chase + inserts / 2) % inserts;
        // The arena's accent (from 50% Heat): the insert lights flash on the beat,
        // odd ones then even ones, and the playfield's rings light on the bar.
        // (Not the bumpers: whether a bumper is lit is a rule.)
        const flash = (i + mapAccent.count) % 2 === 0 ? mapAccent.beat : 0;
        ctx.fillStyle = on ? "rgba(255,236,200,0.55)" : `rgba(255,${Math.round(90 + flash * 130)},${Math.round(90 + flash * 90)},${0.10 + hr * 0.06 + flash * 0.55})`;
        ctx.beginPath();
        ctx.arc(W / 2 + Math.cos(angle) * rx, H / 2 + Math.sin(angle) * ry, on ? 5 : 3.5 + flash * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawBumpers(hr) {
      const c = courtNow(), state = arenaRules.tilt;
      ArenaRules.TUNING.bumperSlots.forEach((unused, i) => {
        const b = ArenaRules.bumperAt(c, i), flash = state.flash[i];
        if (!state.lit[i]) {
          // dark: the ball goes straight over it
          ctx.strokeStyle = "rgba(242,244,255,0.13)";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 6]);
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          return;
        }
        const r = b.r * (1 + flash * 0.16);
        ctx.shadowColor = "rgba(255,70,70,0.9)";
        ctx.shadowBlur = 14 + flash * 18;
        ctx.fillStyle = `rgb(${Math.round(190 + flash * 65)},${Math.round(40 + flash * 190)},${Math.round(52 + flash * 170)})`;
        ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(242,244,255,0.95)";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(b.x, b.y, r - 1.5, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "rgba(255,236,200,0.9)";
        ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(160,30,44,0.95)";
        ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.2, 0, Math.PI * 2); ctx.fill();
        if (flash > 0.05) {
          ctx.strokeStyle = `rgba(255,236,200,${flash * 0.8})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1.2 + (1 - flash) * 0.9), 0, Math.PI * 2); ctx.stroke();
        }
      });
    }

    // ── QUANTUM SHIFT: a field that can't decide where things are ───────────
    function drawPortalBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#04100f", "#020908");
      // Two sets of waves crossing: an interference pattern.
      const lines = savingPower() ? 6 : 11, steps = 36;
      ctx.lineWidth = 1;
      for (let k = 0; k < lines; k++) {
        const y0 = H * (k + 0.5) / lines;
        ctx.strokeStyle = `rgba(46,230,197,${0.05 + 0.03 * Math.sin(t + k) + mapAccent.beat * 0.08})`;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const x = W * i / steps;
          const y = y0 + Math.sin(x * 0.012 + t * 1.1 + k * 0.7) * (8 + hr * 8 + mapAccent.beat * 7) + Math.sin(x * 0.027 - t * 0.8 + k) * 5;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(160,255,240,0.10)";
      const dots = savingPower() ? 20 : 44;
      for (let i = 0; i < dots; i++) {
        const blink = Math.sin(t * (1 + courtMapNoise(i) * 2) + i) > 0.2;
        if (blink) ctx.fillRect(courtMapNoise(i + 900) * W, courtMapNoise(i + 940) * H, 2, 2);
      }
      // The arena's accent (from 50% Heat): on the beat the wave field kicks
      // (above), and a ring spreads out through it from each portal. The ring
      // starts clear of the portal's rim, which is where the ball goes in.
      if (mapAccent.on && arenaRules.id === "portal" && !bossModeActive && !preBossActive) {
        const c = courtNow();
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgba(120,255,232,${Math.pow(1 - mapAccent.phase, 2) * mapAccent.on * 0.55})`;
        for (let i = 0; i < 2; i++) {
          const p = ArenaRules.portalAt(arenaRules, c, i);
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.25 + mapAccent.phase * 2.4), 0, Math.PI * 2); ctx.stroke();
        }
      }
    }

    function drawPortals(hr) {
      const c = courtNow(), state = arenaRules.portal, t = performance.now() * 0.001;
      const a = ArenaRules.portalAt(arenaRules, c, 0), b = ArenaRules.portalAt(arenaRules, c, 1);
      // the link between them
      ctx.strokeStyle = `rgba(46,230,197,${0.10 + state.flash * 0.5})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 9]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
      [a, b].forEach((p, i) => {
        const core = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
        core.addColorStop(0, "rgba(0,0,0,0.92)");
        core.addColorStop(0.7, "rgba(4,40,40,0.75)");
        core.addColorStop(1, "rgba(46,230,197,0.20)");
        ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowColor = "rgba(46,230,197,0.9)";
        ctx.shadowBlur = 14 + state.flash * 18;
        ctx.strokeStyle = `rgba(${Math.round(120 + state.flash * 135)},255,${Math.round(230 + state.flash * 25)},0.95)`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
        // arcs turning opposite ways in the two portals
        ctx.strokeStyle = "rgba(190,255,245,0.55)";
        ctx.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          const start = (i ? -1 : 1) * t * 2.4 + k * (Math.PI * 2 / 3);
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.34 + k * 0.2), start, start + 1.3); ctx.stroke();
        }
      });
      if (state.amount > 0.05) {
        ctx.font = "bold 11px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(160,255,240,${0.3 + state.amount * 0.5})`;
        ctx.fillText("PORTALS UNSTABLE", canvas.width / 2, courtMapLabelY(0));
      }
    }

    // ── LAST TRAIN: a station after midnight ────────────────────────────────
    function drawTrainBackdrop(hr) {
      const W = canvas.width, H = canvas.height;
      const laneW = Math.max(30, Math.min(46, W * 0.036)), laneX = W / 2 - laneW / 2;
      courtMapFill("#0a0b16", "#06070e");
      // Platform tiles either side.
      ctx.fillStyle = "rgba(143,155,255,0.03)";
      for (let x = 0; x < W; x += 64) ctx.fillRect(x, -60, 1, H + 120);
      for (let y = 0; y < H; y += 64) ctx.fillRect(-60, y, W + 120, 1);
      // The track bed, sleepers and rails.
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(laneX - 8, -60, laneW + 16, H + 120);
      ctx.fillStyle = "rgba(120,104,90,0.22)";
      for (let y = 6; y < H; y += 22) ctx.fillRect(laneX - 4, y, laneW + 8, 6);
      ctx.fillStyle = "rgba(190,198,220,0.40)";
      ctx.fillRect(laneX + laneW * 0.2, -60, 2, H + 120);
      ctx.fillRect(laneX + laneW * 0.8 - 2, -60, 2, H + 120);
      // The yellow line you stand behind.
      ctx.fillStyle = "rgba(255,200,60,0.30)";
      for (let y = 0; y < H; y += 26) {
        ctx.fillRect(laneX - 16, y, 4, 14);
        ctx.fillRect(laneX + laneW + 12, y, 4, 14);
      }
      // Platform lamps.
      [0.2, 0.8].forEach((share) => {
        // The arena's accent (from 50% Heat): the platform lamps flare on the
        // beat, both together, and their light reaches further down the
        // platform. (The signals by the track flash in turn, and that means a
        // train is coming.)
        const lamp = ctx.createRadialGradient(W * share, 0, 8, W * share, 0, H * (0.7 + mapAccent.beat * 0.18 + mapAccent.bar * 0.12));
        lamp.addColorStop(0, `rgba(255,220,160,${0.07 + hr * 0.03 + mapAccent.beat * 0.13 + mapAccent.bar * 0.12})`);
        lamp.addColorStop(1, "rgba(255,220,160,0)");
        ctx.fillStyle = lamp;
        ctx.fillRect(-60, -60, W + 120, H + 120);
      });
    }

    function drawTrain(hr) {
      const W = canvas.width, H = canvas.height, c = courtNow(), state = arenaRules.train;
      const lane = ArenaRules.trainLane(c), cx = lane.x + lane.w / 2, t = performance.now() * 0.001;
      const warning = state.phase === "warning", passing = state.phase === "passing";

      if (warning) {
        // Chevrons run down the track the way the train will come.
        const tint = state.express ? "255,90,90" : "255,200,60", slide = (t * (state.express ? 260 : 160)) % 40;
        ctx.strokeStyle = `rgba(${tint},0.55)`;
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        for (let y = -40; y < H + 40; y += 40) {
          const at = state.dir > 0 ? y + slide : y - slide, tip = state.dir > 0 ? 8 : -8;
          ctx.beginPath();
          ctx.moveTo(cx - lane.w * 0.3, at - tip); ctx.lineTo(cx, at); ctx.lineTo(cx + lane.w * 0.3, at - tip);
          ctx.stroke();
        }
      }

      const box = ArenaRules.trainBox(arenaRules, c);
      if (box) {
        const body = state.express ? "168,50,62" : "57,80,122", trim = state.express ? "255,214,150" : "190,214,255";
        const car = H * 0.2, top = Math.max(box.y, -60), bottom = Math.min(box.y + box.h, H + 60);
        ctx.fillStyle = `rgb(${body})`;
        ctx.fillRect(box.x, top, box.w, bottom - top);
        if (state.hit > 0) { ctx.fillStyle = `rgba(255,255,255,${state.hit * 0.5})`; ctx.fillRect(box.x, top, box.w, bottom - top); }
        ctx.fillStyle = `rgba(${trim},0.9)`;
        ctx.fillRect(box.x, top, 3, bottom - top);
        ctx.fillRect(box.x + box.w - 3, top, 3, bottom - top);
        // carriage gaps and lit windows, fixed to the train as it moves
        for (let y = box.y; y < box.y + box.h; y += car) {
          if (y > H + 20 || y + car < -20) continue;
          ctx.fillStyle = "rgba(0,0,0,0.6)";
          ctx.fillRect(box.x, y - 2, box.w, 4);
          ctx.fillStyle = "rgba(255,236,170,0.85)";
          for (let k = 0; k < 4; k++) ctx.fillRect(box.x + box.w * 0.3, y + car * (0.14 + k * 0.2), box.w * 0.4, car * 0.11);
        }
        // headlight
        const beam = ctx.createRadialGradient(cx, state.head, 4, cx, state.head, 120);
        beam.addColorStop(0, "rgba(255,244,200,0.55)");
        beam.addColorStop(1, "rgba(255,244,200,0)");
        ctx.fillStyle = beam;
        ctx.fillRect(cx - 120, state.head - 120, 240, 240);
      }

      // Signals at both ends of the track: green when clear, flashing red before
      // a train, red while it passes.
      const flashOn = Math.floor(t * 4) % 2 === 0;
      [H * 0.16, H * 0.84].forEach((y) => {                // clear of the HUD and the help bar
        ctx.fillStyle = "rgba(8,9,16,0.92)";
        ctx.fillRect(lane.x - 34, y - 12, 22, 24);
        ctx.fillRect(lane.x + lane.w + 12, y - 12, 22, 24);
        [[lane.x - 23, 0], [lane.x + lane.w + 23, 1]].forEach(([x, side]) => {
          const red = passing || (warning && (flashOn ? side === 0 : side === 1));
          ctx.shadowColor = red ? "rgba(255,60,60,0.95)" : "rgba(90,255,150,0.6)";
          ctx.shadowBlur = red ? 16 : (warning ? 0 : 6);
          ctx.fillStyle = red ? "rgba(255,80,80,1)" : warning ? "rgba(90,30,30,0.9)" : "rgba(90,255,150,0.55)";
          ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
          ctx.shadowBlur = 0;
        });
      });

      // The departures board.
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const clock = (frames) => `0:${String(Math.max(0, Math.ceil(frames / 60))).padStart(2, "0")}`;
      let board, tint = "190,198,255", alpha = 0.5;
      if (passing) { board = state.express ? "EXPRESS PASSING" : "TRAIN PASSING"; tint = "255,120,120"; alpha = 0.85; }
      else if (warning) { board = `${state.express ? "EXPRESS" : "TRAIN"} APPROACHING  ${clock(state.timer)}`; tint = state.express ? "255,120,120" : "255,210,110"; alpha = 0.9; }
      else board = `NEXT TRAIN  ${clock(state.timer + ArenaRules.TUNING.trainWarn[hr >= ArenaRules.TUNING.expressHeat ? 1 : 0])}`;
      const boardX = W / 2 + lane.w / 2 + 110;
      ctx.fillStyle = `rgba(${tint},${alpha})`;
      ctx.fillText(board, boardX, courtMapLabelY(0));
    }

    // ═══════════════════════════════════════════════════════════════════════
    // SIGHT AND STORY MAPS — ECHO, KERNEL PANIC, ARCHIVE BUILD 0.1, THE EYE'S LAIR
    // Drawing only. Online (no rules running) ECHO has no ghosts, KERNEL PANIC
    // keeps its lights on, ARCHIVE BUILD 0.1 is the plain Glitch Arena, and
    // the Eye in the lair watches the ball without closing.
    // ═══════════════════════════════════════════════════════════════════════

    // ── ECHO: a room where everything comes back ────────────────────────────
    const echoRipples = [];   // one per return, spreading from where the paddle met the ball
    function drawEchoBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001;
      courtMapFill("#0a0818", "#05040d");
      // The centre line, repeated outwards and fading: the look of an echo.
      for (let k = 1; k <= 5; k++) {
        const off = k * W * 0.075 + Math.sin(t * 0.6 + k) * 6;
        // The arena's accent (from 50% Heat): the beat echoes. The repeated
        // lines light one after another, outwards from the centre.
        const since = mapAccent.phase - (k - 1) * 0.14;
        const ring = Math.pow(1 - (since < 0 ? since + 1 : since), 3) * mapAccent.on;
        ctx.strokeStyle = `rgba(183,155,255,${0.10 / k + ring * 0.55 / Math.sqrt(k)})`;
        ctx.lineWidth = 1.5 + ring * 1.5;
        ctx.setLineDash([12, 12]);
        ctx.beginPath();
        ctx.moveTo(W / 2 - off, 0); ctx.lineTo(W / 2 - off, H);
        ctx.moveTo(W / 2 + off, 0); ctx.lineTo(W / 2 + off, H);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      while (echoRipples.length > 8) echoRipples.shift();
      for (let i = echoRipples.length - 1; i >= 0; i--) {
        const ripple = echoRipples[i];
        ripple.age += 1;
        if (ripple.age > 120) { echoRipples.splice(i, 1); continue; }
        for (let k = 0; k < 3; k++) {
          const r = (ripple.age - k * 14) * 5;
          if (r <= 0) continue;
          ctx.strokeStyle = `rgba(183,155,255,${(1 - ripple.age / 120) * (0.22 - k * 0.06)})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(ripple.x, ripple.y, r, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }

    // Ghosts wear the ball's own skin, so the only tell is how solid they look.
    function drawEchoGhosts(hr) {
      const alpha = ArenaRules.ghostAlpha(hr), span = rightX - (leftX + paddleW);
      ctx.save();
      arenaRules.echo.ghosts.forEach((ghost) => {
        // a short trail, like the real ball's
        for (let k = 6; k >= 1; k--) {
          const p = ghost.p - k * 0.011;
          if (p <= 0) continue;
          const x = (ghost.side === "left" ? leftX + paddleW + p * span : rightX - p * span);
          const y = ghostPathY(ghost.path, p) * canvas.height;
          ctx.globalAlpha = 1;
          ctx.fillStyle = `rgba(255,255,255,${alpha * 0.16 * (1 - k / 7)})`;
          ctx.beginPath(); ctx.arc(x, y, BALL_R * (1 - k * 0.04), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = alpha;
        drawSkinnedBall(ghost.x, ghost.y, BALL_R + hr * 1.2, (22 + hr * 12) * alpha, 0.75 + hr * 0.2);
      });
      ctx.restore();
    }
    function ghostPathY(path, p) {
      let i = 0;
      while (i < path.length - 2 && path[i + 1].p < p) i++;
      const a = path[i], b = path[i + 1] || a;
      return b.p === a.p ? a.y : a.y + (b.y - a.y) * Math.max(0, Math.min(1, (p - a.p) / (b.p - a.p)));
    }

    // ── KERNEL PANIC: the machine has crashed and taken the lights with it ──
    const PANIC_LOG = [
      "Kernel panic - not syncing: Fatal exception in interrupt",
      "CPU: 0 PID: 1 Comm: glitchd Tainted: G      D",
      "Hardware name: GLITCHCADE CABINET 01",
      "Call Trace:",
      " ? ball_update+0x4e/0x90",
      " ? paddle_hit+0x1c/0x40",
      " ? heat_overflow+0x7a/0x120",
      " ? eye_wake+0x33/0x60",
      " ? court_render+0x12/0x30",
      "RIP: 0010:glitch_pulse+0x2b/0x50",
      "Code: 48 89 e5 0f 0b 66 90 55 48 8b 05 e1 13 00 00",
      "RSP: 0018:ffffb3c7c0013e58 EFLAGS: 00010246",
      "---[ end Kernel panic - not syncing ]---"
    ];
    function drawPanicBackdrop(hr) {
      const W = canvas.width, H = canvas.height;
      courtMapFill("#12060a", "#0a0306");
      // The crash log fills the screen. You only ever see it by the ball's light.
      ctx.font = "12px monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const rows = savingPower() ? 14 : Math.ceil(H / 20);
      for (let i = 0; i < rows; i++) {
        const line = PANIC_LOG[i % PANIC_LOG.length];
        // The arena's accent (from 50% Heat): one line of the log in four flares
        // on the beat, and the flare steps down the screen. It is under the dark
        // like the rest of the log: a flared line shows faintly through, and it
        // lights nothing else (power-ups and walls stay as dark as they were).
        const flare = (i + 240 - mapAccent.count) % 4 === 0 ? mapAccent.beat : 0;
        ctx.fillStyle = i % PANIC_LOG.length === 0 || /end Kernel/.test(line) ? `rgba(255,110,110,${0.34 + flare * 0.5})` : `rgba(230,214,214,${0.20 + flare * 0.55})`;
        ctx.fillText(`[ ${(4.2 + i * 0.013).toFixed(6)}] ${line}`, 30 + (i % 3) * 14, 14 + i * (H / rows));
        ctx.fillText(line, W * 0.56, 14 + ((i + 5) % rows) * (H / rows));
      }
    }

    // The dark is painted on a second canvas with holes cut where there is
    // light, then laid over the finished court.
    let panicShade = null;
    function drawPanicDarkness(hr) {
      // The Eye brings its own light; and the scoreboard at the end is lit.
      if (bossModeActive || preBossActive || gameOver || finalScoreCinematic) return;
      const W = canvas.width, H = canvas.height, state = arenaRules.panic, tuning = ArenaRules.TUNING;
      if (!panicShade || panicShade.width !== W || panicShade.height !== H) {
        panicShade = document.createElement("canvas");
        panicShade.width = W; panicShade.height = H;
      }
      const shade = panicShade.getContext("2d");
      // Reduced motion: no whole-court flash. The dark is shallower, and a hit
      // swells the ball's light instead.
      const flash = calmFlashes ? 0 : state.flash * Math.min(1, rules.fx);
      const dark = calmFlashes ? 0.76 : tuning.panicDark * (1 - flash * 0.9);
      const flicker = criticalHeat && !calmFlashes ? 0.86 + Math.random() * 0.14 : 1;
      const radius = H * state.light * flicker * (calmFlashes ? 1.3 + state.flash * 0.9 : 1 + state.flash * 0.25);
      shade.setTransform(1, 0, 0, 1, 0, 0);
      shade.globalCompositeOperation = "source-over";
      shade.clearRect(0, 0, W, H);
      shade.fillStyle = `rgba(2,3,8,${dark})`;
      shade.fillRect(0, 0, W, H);
      // Line the holes up with the ball as the camera draws it.
      shade.translate(W / 2, H / 2);
      shade.scale(cameraZoom, cameraZoom);
      shade.translate(-W / 2 + arenaJitter + cameraDriftX + cameraKickX, -H / 2 + cameraDriftY + cameraKickY);
      shade.globalCompositeOperation = "destination-out";
      const light = (x, y, r) => {
        const hole = shade.createRadialGradient(x, y, r * 0.15, x, y, r);
        hole.addColorStop(0, "rgba(0,0,0,1)");
        hole.addColorStop(0.55, "rgba(0,0,0,0.8)");
        hole.addColorStop(1, "rgba(0,0,0,0)");
        shade.fillStyle = hole;
        shade.beginPath(); shade.arc(x, y, r, 0, Math.PI * 2); shade.fill();
      };
      light(ballX, ballY, radius);
      decoys.forEach((decoy) => light(decoy.x, decoy.y, radius));   // a decoy with no light would give itself away
      ctx.save();
      ctx.drawImage(panicShade, 0, 0);
      // Paddles are neon: you can always just make out where yours is.
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(${ownerRgb("blue")},0.42)`;
      ctx.strokeRect(leftX, leftY, paddleW, paddleH);
      ctx.strokeStyle = `rgba(${ownerRgb("red")},0.42)`;
      ctx.strokeRect(rightX, rightY, paddleW, paddleH);
      ctx.restore();
    }

    // ── ARCHIVE BUILD 0.1: the prototype, drawn over the modern game ────────
    // The screen is cut into bands. Each band shows the prototype until Heat
    // passes its threshold, then it shows the modern game underneath.
    const ARCHIVE_BANDS = 30;
    const AMBER = "255,176,0";
    function archiveDigit(n, x, y, size) {
      // seven segments: top, top-left, top-right, middle, bottom-left, bottom-right, bottom
      const on = ["1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011"][n % 10];
      const w = size * 0.6, t = size * 0.14, h = size;
      const seg = [[x, y, w, t], [x, y, t, h / 2], [x + w - t, y, t, h / 2], [x, y + h / 2 - t / 2, w, t], [x, y + h / 2, t, h / 2], [x + w - t, y + h / 2, t, h / 2], [x, y + h - t, w, t]];
      seg.forEach((r, i) => { if (on[i] === "1") ctx.fillRect(r[0], r[1], r[2], r[3]); });
    }
    function archiveScore(value, centreX, y, size) {
      const digits = String(Math.max(0, value)), step = size * 0.78;
      for (let i = 0; i < digits.length; i++) archiveDigit(Number(digits[i]), centreX - (digits.length * step) / 2 + i * step, y, size);
    }
    function drawArchiveBuild(hr) {
      const bleed = arenaRules.archive.bleed;
      if (bossModeActive || preBossActive || bleed >= 0.999) return;
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001, bandH = H / ARCHIVE_BANDS;
      // Which bands still belong to the prototype.
      const old = [];
      for (let i = 0; i < ARCHIVE_BANDS; i++) {
        const waver = bleed > 0 && bleed < 1 && !calmFlashes ? Math.sin(t * 7 + i * 2.4) * 0.035 : 0;
        if (courtMapNoise(i + 1200) >= bleed + waver) old.push(i);
      }
      if (!old.length) return;
      ctx.save();
      ctx.beginPath();
      old.forEach((i) => ctx.rect(0, Math.floor(i * bandH), W, Math.ceil(bandH) + 1));
      ctx.clip();

      ctx.fillStyle = "#0b0700";
      ctx.fillRect(0, 0, W, H);
      const amber = (alpha) => `rgba(${AMBER},${alpha})`;
      // net and score, the way the first build had them
      // The arena's accent (from 50% Heat): the prototype's net brightens on the
      // beat, and so do the seams where the old build meets the new (below).
      ctx.fillStyle = amber(0.55 + mapAccent.beat * 0.45);
      for (let y = 6; y < H; y += 26) ctx.fillRect(W / 2 - 4, y, 8, 13);
      const size = Math.min(64, H * 0.12);
      ctx.fillStyle = amber(0.7);
      archiveScore(leftScore, W / 2 - size * 2, isMobileDevice ? 46 : 84, size);
      archiveScore(rightScore, W / 2 + size * 2, isMobileDevice ? 46 : 84, size);
      // two bars and a square ball: no glow, no trail, no shake
      ctx.fillStyle = amber(1);
      ctx.fillRect(leftX, leftY, paddleW, paddleH);
      ctx.fillRect(rightX, rightY, paddleW, paddleH);
      if (!roundFrozen || countdownActive) ctx.fillRect(ballX - BALL_R, ballY - BALL_R, BALL_R * 2, BALL_R * 2);
      decoys.forEach((decoy) => ctx.fillRect(decoy.x - BALL_R, decoy.y - BALL_R, BALL_R * 2, BALL_R * 2));
      // anything from the modern game that can affect play still has to be seen
      ctx.strokeStyle = amber(0.9);
      ctx.lineWidth = 2;
      glitchWalls.forEach((wall) => {
        if (wall.phase === "dying") return;
        ctx.setLineDash(wall.phase === "warning" ? [5, 5] : []);
        ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
      });
      ctx.setLineDash([]);
      if (arenaPowerup) {
        ctx.beginPath(); ctx.arc(arenaPowerup.x, arenaPowerup.y, arenaPowerup.r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = amber(0.9);
        ctx.font = "bold 14px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(arenaPowerup.type === "shield" ? "S" : arenaPowerup.type === "power" ? "P" : "X", arenaPowerup.x, arenaPowerup.y + 1);
      }
      ctx.font = "11px monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = amber(0.5);
      ctx.fillText("GLITCH PONG  BUILD 0.1", leftX + paddleW + 16, H - (isMobileDevice ? 14 : 54));
      if (bleed > 0.02) {
        ctx.textAlign = "right";
        ctx.fillStyle = amber(0.5 + 0.4 * Math.abs(Math.sin(t * 5)));
        ctx.fillText(`WARNING: UNKNOWN CODE ${Math.round(bleed * 100)}%`, rightX - 16, H - (isMobileDevice ? 14 : 54));
      }
      // amber phosphor lines
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
      ctx.restore();

      // a bright seam wherever old meets new
      if (bleed > 0) {
        const seam = 1 + Math.round(mapAccent.beat * 3);
        ctx.fillStyle = `rgba(${AMBER},${0.5 + mapAccent.beat * 0.5})`;
        old.forEach((i) => {
          if (!old.includes(i - 1) && i > 0) ctx.fillRect(0, Math.floor(i * bandH) - (seam >> 1), W, seam);
          if (!old.includes(i + 1) && i < ARCHIVE_BANDS - 1) ctx.fillRect(0, Math.floor((i + 1) * bandH) - (seam >> 1), W, seam);
        });
      }
    }

    // ── THE EYE'S LAIR: it has been behind the court the whole time ─────────
    function drawLairBackdrop(hr) {
      const W = canvas.width, H = canvas.height, t = performance.now() * 0.001, live = arenaRules.id === "lair";
      const look = live ? arenaRules.lair.look
        : { x: Math.max(-1, Math.min(1, (ballX - W / 2) / (W / 2))), y: Math.max(-1, Math.min(1, (ballY - H / 2) / (H / 2))) };
      // It blinks now and then, and shuts while the real Eye is out on the court.
      const beat = (t % 7.3), blink = beat < 0.24 ? Math.abs(Math.cos(beat / 0.24 * Math.PI)) : 1;
      const lid = (live ? arenaRules.lair.lid : 1) * blink * (1 - hr * 0.22);    // it narrows as Heat rises
      courtMapFill("#10041a", "#07020c");
      const cx = W / 2, cy = H / 2, half = W * 0.36, open = H * 0.34 * Math.max(0.02, lid);

      // veins reaching in from the corners, redder with Heat
      // The arena's accent (from 50% Heat): the veins pulse on the beat, and the
      // pupil (below) dilates with them.
      ctx.strokeStyle = `rgba(255,70,120,${0.05 + hr * 0.10 + mapAccent.beat * 0.22})`;
      ctx.lineWidth = 1.5 + mapAccent.beat * 1.2;
      for (let i = 0; i < 10; i++) {
        const fromLeft = i % 2 === 0, x0 = fromLeft ? cx - half * 1.25 : cx + half * 1.25, y0 = cy + (courtMapNoise(i + 70) - 0.5) * H * 0.9;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        for (let k = 1; k <= 5; k++) {
          ctx.lineTo(x0 + (fromLeft ? 1 : -1) * k * half * 0.16, y0 + (cy - y0) * (k / 6) + Math.sin(i * 3 + k * 1.7) * 14);
        }
        ctx.stroke();
      }

      const almond = () => {
        ctx.beginPath();
        ctx.moveTo(cx - half, cy);
        ctx.quadraticCurveTo(cx, cy - open * 2, cx + half, cy);
        ctx.quadraticCurveTo(cx, cy + open * 2, cx - half, cy);
        ctx.closePath();
      };
      ctx.save();
      almond();
      ctx.clip();
      const white = ctx.createRadialGradient(cx, cy, 20, cx, cy, half);
      white.addColorStop(0, "rgba(70,30,80,0.55)");
      white.addColorStop(1, "rgba(20,6,28,0.75)");
      ctx.fillStyle = white;
      ctx.fillRect(cx - half, cy - H, half * 2, H * 2);

      // iris and pupil, turned towards the ball
      const irisR = H * 0.21, ix = cx + look.x * half * 0.42, iy = cy + look.y * H * 0.09;
      const iris = ctx.createRadialGradient(ix, iy, irisR * 0.2, ix, iy, irisR);
      iris.addColorStop(0, `rgba(${Math.round(120 + hr * 120)},70,255,0.55)`);
      iris.addColorStop(0.6, `rgba(${Math.round(70 + hr * 150)},40,200,0.45)`);
      iris.addColorStop(1, "rgba(20,8,60,0.6)");
      ctx.fillStyle = iris;
      ctx.beginPath(); ctx.arc(ix, iy, irisR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(200,150,255,0.10)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const spokes = savingPower() ? 18 : 36;
      for (let k = 0; k < spokes; k++) {
        const a = (k / spokes) * Math.PI * 2 + t * 0.05;
        ctx.moveTo(ix + Math.cos(a) * irisR * 0.42, iy + Math.sin(a) * irisR * 0.42);
        ctx.lineTo(ix + Math.cos(a) * irisR * 0.96, iy + Math.sin(a) * irisR * 0.96);
      }
      ctx.stroke();
      const pupilR = irisR * (0.44 - hr * 0.14) * (1 + mapAccent.beat * 0.28);      // it tightens as Heat rises
      ctx.fillStyle = "rgba(0,0,0,0.9)";
      ctx.beginPath(); ctx.arc(ix + look.x * irisR * 0.12, iy + look.y * irisR * 0.12, pupilR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath(); ctx.arc(ix - irisR * 0.3, iy - irisR * 0.34, irisR * 0.09, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // the lids
      almond();
      ctx.shadowColor = "rgba(208,107,255,0.8)";
      ctx.shadowBlur = 14;
      ctx.strokeStyle = `rgba(${Math.round(208 + hr * 47)},${Math.round(107 - hr * 40)},255,${0.35 + hr * 0.3})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    function drawArenaOverlay() {
      if (currentArenaId === "matrix") {
        drawMatrixArena(getHeatRatio());
      } else if (currentArenaId === "construct") {
        drawConstructOverlay(getHeatRatio());
      } else if (currentArenaId === "blackhole") {
        drawBlackHoleNexusOverlay(getHeatRatio());
      } else if (currentArenaId === "rooftop") {
        drawRooftopStorm(getHeatRatio());
      }
    }

    // tracks whether paddles were drawn by drawArenaBase this frame
    let showPaddlesThisFrame = true;

    function render() {
      dockMatchEndNotices();
      const isMatrix = currentArenaId === "matrix";
      const showGameplayHud = currentScreen === "game" && !isPaused && !gameOver && !progScreen;
      hud.style.display = showGameplayHud ? "block" : "none";
      help.style.display = !isMobileDevice && showGameplayHud ? "block" : "none";
      mobilePauseBtn.style.display = isMobileDevice && showGameplayHud ? "grid" : "none";
      showPaddlesThisFrame = !isMatrix;
      updateMusicSignal();
      drawArenaBase(0.18, !isMatrix);  // skip paddles in base for Matrix (overlay redraws them)
      drawArenaOverlay();
      drawMusicWalls();
      drawCourtMapEdges(getHeatRatio());
      if (!isMatrix) drawScreenSpacePaddles();
      drawGlitchWalls();
      if (arenaRules.id === "panic") drawPanicDarkness(getHeatRatio());
      else if (arenaRules.id === "archive") drawArchiveBuild(getHeatRatio());
      drawBossFight();
      drawEyeWords();
      let status = twoPlayerMode ? "2P" : "1P";
      if (customMatch) status += ' // <span style="color:#ffd27a">CUSTOM</span>';
      if (dailyMatch) status += ` // <span style="color:#ffd27a">DAILY: ${dailyMatch.twist.name}</span>`;
      if (gameOver) status += " // MATCH OVER";
      else if (bossModeActive) status += ' // <span style="color:#ff5a6e">SYSTEM CORRUPTED</span>';
      else if (roundFrozen && modeSelected) status += " // RELAUNCH";
      const heatDisplay = Math.round(heat);
      const comboDisplay = combo > 1 ? ` // COMBO: <span style="color:#ff8feb">x${combo}</span>` : "";
      const clutchDisplay = clutchMode ? ' // <span style="color:#ff637d">CLUTCH MODE</span>' : "";
      const ownerDisplay = ballOwner === "neutral"
        ? '<span style="color:#f3f6ff">NEUTRAL</span>'
        : `<span style="color:${ownerHex(ballOwner)}">${ballOwner === "blue" ? "BLUE" : "RED"}</span>`;
      const powerupLabel = arenaPowerup ? (arenaPowerup.type === "shield" ? "PHASE SHIELD" : arenaPowerup.type === "power" ? "POWER STRIKE" : "SPLIT BALL") : "NONE";
      const leftFx = `${powerState.blue.shieldTimer > 0 ? 'SHIELD ' : ''}${powerState.blue.powerStrikeReady ? 'STRIKE ' : ''}${powerState.blue.splitReady ? 'SPLIT' : ''}`.trim() || 'NONE';
      const rightFx = `${powerState.red.shieldTimer > 0 ? 'SHIELD ' : ''}${powerState.red.powerStrikeReady ? 'STRIKE ' : ''}${powerState.red.splitReady ? 'SPLIT' : ''}`.trim() || 'NONE';
      const leftDashReady = leftDashCooldown <= 0 ? "READY" : `${Math.ceil(leftDashCooldown / 60 * 10) / 10}s`;
      const rightDashReady = rightDashCooldown <= 0 ? "READY" : `${Math.ceil(rightDashCooldown / 60 * 10) / 10}s`;
      const nexusUi = currentArenaId === "blackhole";
      const leftScoreColor = nexusUi ? "#b100d3" : "#7ef9ff";
      const rightScoreColor = nexusUi ? "#b100d3" : "#ff8fab";
      const heatColor = nexusUi ? "#b100d3" : "#ffd27a";
      const dashText = twoPlayerMode
        ? ` // L-DASH: <span style="color:#7ef9ff">${leftDashReady}</span> // R-DASH: <span style="color:#ff8fab">${rightDashReady}</span>`
        : ` // DASH: <span style="color:#7ef9ff">${leftDashReady}</span>`;
      const slowMoDisplay = finalScoreCinematic ? ' // <span style="color:#ffd27a">FINAL SCORE CAM</span>' : '';
      rallyHeatAudio += (getHeatRatio() - rallyHeatAudio) * 0.08;
      pongAudio.setIntensity(rallyHeatAudio);
      updateHUD(isMobileDevice
        ? `L:<span style="color:#7ef9ff">${leftScore}</span> &nbsp; R:<span style="color:#ff8fab">${rightScore}</span> &nbsp; 🔥${heatDisplay}%${combo > 1 ? ` &nbsp; x${combo}` : ''} &nbsp; DASH:<span style="color:#7ef9ff">${leftDashReady}</span>${clutchMode ? ' &nbsp; <span style="color:#ff637d">CLUTCH</span>' : ''}`
        : `LVL <span style="color:#67efff">${GlitchProgression.level}</span> // LEFT: <span style="color:#7ef9ff">${leftScore}</span> // RIGHT: <span style="color:#ff8fab">${rightScore}</span> // HEAT: <span style="color:#ffd27a">${heatDisplay}%</span> // OWNER: ${ownerDisplay} // ORB: <span style="color:#ffd27a">${powerupLabel}</span>${comboDisplay}${dashText} // L-FX: <span style="color:#67efff">${leftFx}</span> // R-FX: <span style="color:#ff8fab">${rightFx}</span>${clutchDisplay}${slowMoDisplay} // ${status}`);

      if (isMobileDevice) {
        const mobileDash = twoPlayerMode ? `${leftDashReady}/${rightDashReady}` : leftDashReady;
        const mobileNotes = [
          dailyMatch ? `<span style="color:#ffd27a">DAILY: ${dailyMatch.twist.name}</span>` : "",
          combo > 1 ? `<span style="color:#ff8feb">COMBO x${combo}</span>` : "",
          clutchMode ? `<span style="color:#ff637d">CLUTCH MODE</span>` : ""
        ].filter(Boolean);
        const mobileStatus = mobileNotes.length ? `<div class="gp-mobile-hud-status">${mobileNotes.join(" // ")}</div>` : "";
        updateHUD(`<div class="gp-mobile-hud-grid"><span>L <b style="color:#7ef9ff">${leftScore}</b></span><span>R <b style="color:#ff8fab">${rightScore}</b></span><span style="color:#ffd27a">HEAT ${heatDisplay}%</span><span>DASH <b style="color:#7ef9ff">${mobileDash}</b></span></div>${mobileStatus}`);
      }

      if (countdownActive && countdownPhaseIndex >= 0 && countdownPhaseIndex < COUNTDOWN_PHASES.length) {
        const phase = COUNTDOWN_PHASES[countdownPhaseIndex];
        const countdownImage = getCountdownImage(phase.key);
        const phaseProgress = Math.max(0, Math.min(1, countdownFrame / phase.duration));
        const alpha = phase.key === "GO" ? 1 - Math.max(0, (phaseProgress - 0.45) / 0.55) : 1 - Math.max(0, (phaseProgress - 0.72) / 0.28);
        const scale = phase.key === "GO" ? (0.84 + phaseProgress * 0.26) : (0.72 + phaseProgress * 0.2);
        const w = Math.min(canvas.width * 0.78, (countdownImage.naturalWidth || 900) * scale);
        const aspect = (countdownImage.naturalWidth && countdownImage.naturalHeight) ? (countdownImage.naturalHeight / countdownImage.naturalWidth) : 0.6;
        const h = w * aspect;
        if (!drawCountdownCosmetic(phase.key, phaseProgress)) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.shadowColor = phase.key === "GO" ? "rgba(255,209,102,0.9)" : "rgba(255,79,216,0.9)";
          ctx.shadowBlur = phase.key === "GO" ? 36 : 24;
          if (countdownImage.complete && countdownImage.naturalWidth) {
            ctx.drawImage(countdownImage, canvas.width / 2 - w / 2, canvas.height / 2 - h / 2, w, h);
          }
          ctx.restore();
        }
      }

      drawMatchCards();

      if (finalScoreCinematic) {
        const cinematicColor = finalScoreSide === "LEFT" ? "#67efff" : "#ff8fab";
        ctx.save();
        ctx.fillStyle = finalScoreSide === "LEFT" ? "rgba(103,239,255,0.12)" : "rgba(255,79,216,0.12)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (finalScoreTrailSnapshot.length) {
          finalScoreTrailSnapshot.forEach((trail, index) => {
            const alpha = Math.max(0.08, 0.34 - index * 0.035);
            const size = Math.max(10, 18 - index * 1.1);
            ctx.globalAlpha = alpha;
            ctx.shadowColor = cinematicColor;
            ctx.shadowBlur = 18;
            ctx.fillStyle = cinematicColor;
            ctx.fillRect(trail.x - size / 2, trail.y - size / 2, size, size);
          });
          ctx.globalAlpha = 1;
        }

        if (finalScoreBallSnapshot) {
          const snapOwner = finalScoreBallSnapshot.owner;
          const snapSkin = snapOwner === "blue" || snapOwner === "red" ? equippedCosmetic(snapOwner, "ball") : "default";
          if (snapSkin !== "default" && typeof GlitchCosmetics !== "undefined") {
            // The winning ball in its own skin, held just inside the goal it
            // went through (the D20 always shows a 20 here).
            const snapR = BALL_R * 1.7;
            GlitchCosmetics.drawBallSkin(ctx, snapSkin,
              Math.max(snapR + 10, Math.min(canvas.width - snapR - 10, finalScoreBallSnapshot.x)),
              Math.max(snapR + 10, Math.min(canvas.height - snapR - 10, finalScoreBallSnapshot.y)), snapR, {
                rgb: ownerRgb(snapOwner), hex: ownerHex(snapOwner), glowBlur: 26, glowAlpha: 0.9,
                t: performance.now() / 1000, vx: finalScoreBallSnapshot.vx, vy: finalScoreBallSnapshot.vy,
                quality: getVisualQualityScale(), face: cosmeticWatch.face, final: true,
                gilded: cosmeticGilded(snapOwner, "ball")
              });
          } else {
            ctx.shadowColor = cinematicColor;
            ctx.shadowBlur = 26;
            ctx.fillStyle = cinematicColor;
            ctx.fillRect(finalScoreBallSnapshot.x - 11, finalScoreBallSnapshot.y - 11, 22, 22);
          }
        }

        const flashAlpha = Math.max(0, Math.min(1, finalScoreCinematicTimer / 58));
        ctx.globalAlpha = 0.82;
        ctx.textAlign = "center";
        ctx.shadowColor = cinematicColor;
        ctx.shadowBlur = 24;
        ctx.fillStyle = cinematicColor;
        ctx.font = "bold 44px monospace";
        ctx.fillText("FINAL POINT", canvas.width / 2, canvas.height * 0.26);
        ctx.globalAlpha = 0.35 + flashAlpha * 0.25;
        ctx.font = "bold 18px monospace";
        ctx.fillStyle = "#f4fbff";
        ctx.fillText(`${winner} TAKES THE MATCH`, canvas.width / 2, canvas.height * 0.26 + 34);
        ctx.restore();
      }

      if (gameOver) {
        ctx.save();

        if (progScreen === "matchSummary") {
          // Match summary IS the game-over screen — draw it fullscreen
          ctx.fillStyle = "rgba(0,0,0,0.80)";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
          drawMatchSummary();
          drawHeatBar();
        drawXPBar();
          drawXPFloats();
        } else if (progScreen === "levelUp" || progScreen === "perkSelect") {
          // Level-up / perk select on top of a dimmed arena
          ctx.fillStyle = "rgba(0,0,0,0.70)";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
          if (progScreen === "levelUp") drawLevelUpScreen();
          else drawPerkSelectScreen();
          drawHeatBar();
        drawXPBar();
          drawXPFloats();
        } else {
          // Normal game-over screen (shown after summary is dismissed)
          ctx.fillStyle = "rgba(0,0,0,0.62)";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          const winnerColor = winner === "LEFT" ? "#67efff" : "#ff8fab";
          ctx.textAlign = "center";
          ctx.shadowColor = winnerColor;
          ctx.shadowBlur = 28;
          ctx.fillStyle = winnerColor;
          ctx.font = `bold ${isMobileDevice ? 34 : 56}px monospace`;
          ctx.fillText(`${winner} PLAYER WINS`, canvas.width / 2, canvas.height / 2 - 18, canvas.width - 48);
          ctx.shadowBlur = 0;
          ctx.fillStyle = "#f4fbff";
          ctx.font = "bold 22px monospace";
          ctx.fillText(`FIRST TO ${WIN_SCORE}`, canvas.width / 2, canvas.height / 2 + 22);
          ctx.fillStyle = "#ffd27a";
          ctx.font = `bold ${isMobileDevice ? 14 : 18}px monospace`;
          ctx.fillText(isMobileDevice ? "TAP TO RETURN TO MENU" : "PRESS R TO RESTART", canvas.width / 2, canvas.height / 2 + 58);
          ctx.restore();
          drawHeatBar();
        drawXPBar();
        }
      }
    }

    const settingsPanel = document.createElement("div");
    settingsPanel.id = "gp-settings-panel";
    settingsPanel.classList.add("gp-mobile-panel");
    settingsPanel.style.cssText = [
      "position:absolute",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:2147483648",
      "width:min(720px, 88vw)",
      "max-height:calc(100vh - 28px)",
      "box-sizing:border-box",
      "overflow-y:auto",
      "padding:28px 30px",
      "border:1px solid rgba(103,239,255,0.28)",
      "border-radius:24px",
      "background:linear-gradient(180deg, rgba(8,15,28,0.96), rgba(5,9,18,0.96))",
      "box-shadow:0 0 34px rgba(103,239,255,0.12), 0 0 60px rgba(255,79,216,0.08)",
      "color:#eafcff",
      "font:16px/1.55 monospace",
      "pointer-events:auto",
      "display:none"
    ].join(";");
    settingsPanel.innerHTML = `
      <div style="text-align:center;font:bold 24px/1.1 monospace;letter-spacing:.14em;color:#71efff;margin-bottom:14px;text-shadow:0 0 18px rgba(113,239,255,.15);">SETTINGS</div>

      <!-- Tab bar -->
      <div id="gp-tab-bar" style="display:flex;gap:8px;margin-bottom:16px;">
        <button id="gp-tab-controls" type="button" style="flex:1;padding:9px 0;border-radius:10px;border:1px solid rgba(103,239,255,0.5);background:rgba(103,239,255,0.12);color:#71efff;font:bold 12px monospace;letter-spacing:.10em;cursor:pointer;">CONTROLS</button>
        <button id="gp-tab-appearance" type="button" style="flex:1;padding:9px 0;border-radius:10px;border:1px solid rgba(103,239,255,0.18);background:rgba(103,239,255,0.03);color:rgba(113,239,255,0.5);font:bold 12px monospace;letter-spacing:.10em;cursor:pointer;">APPEARANCE</button>
        <button id="gp-tab-howto" type="button" style="flex:1;padding:9px 0;border-radius:10px;border:1px solid rgba(103,239,255,0.18);background:rgba(103,239,255,0.03);color:rgba(113,239,255,0.5);font:bold 12px monospace;letter-spacing:.10em;cursor:pointer;">HOW TO PLAY</button>
        <button id="gp-tab-levels" type="button" style="flex:1;padding:9px 0;border-radius:10px;border:1px solid rgba(103,239,255,0.18);background:rgba(103,239,255,0.03);color:rgba(113,239,255,0.5);font:bold 12px monospace;letter-spacing:.10em;cursor:pointer;">LEVEL SYSTEM</button>
        <button id="gp-tab-save" type="button" style="flex:1;padding:9px 0;border-radius:10px;border:1px solid rgba(103,239,255,0.18);background:rgba(103,239,255,0.03);color:rgba(113,239,255,0.5);font:bold 12px monospace;letter-spacing:.10em;cursor:pointer;">SAVE DATA</button>
      </div>

      <!-- Controls tab -->
      <div id="gp-pane-controls">
        <div id="gp-controls-body"></div>
        <div style="margin-top:12px;padding:10px 12px;border:1px solid rgba(255,255,255,.10);border-radius:12px;background:rgba(255,255,255,.03);font:12px/1.8 monospace;color:rgba(220,220,220,0.7);">
          <span style="color:#ffd27a;">Esc</span> = Back / Pause &nbsp;·&nbsp;
          <span style="color:#ffd27a;">R</span> = Return to Menu
        </div>
        <div style="margin-top:8px;font:10px monospace;color:rgba(103,239,255,0.35);text-align:center;">Click REBIND then press any key &nbsp;·&nbsp; Esc cancels</div>
      </div>

      <!-- Level System tab -->
      <div id="gp-pane-levels" style="display:none;">
        <div id="gp-level-header" style="margin-bottom:12px;padding:12px 14px;border:1px solid rgba(103,239,255,0.22);border-radius:12px;background:rgba(103,239,255,0.06);">
          <!-- filled by JS -->
        </div>
        <div style="font:bold 10px monospace;color:rgba(103,239,255,0.45);letter-spacing:.10em;margin-bottom:6px;">LEVEL PROGRESSION</div>
        <div id="gp-level-list" style="max-height:320px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;padding-right:4px;scrollbar-width:thin;scrollbar-color:rgba(103,239,255,0.3) transparent;">
          <!-- filled by JS -->
        </div>
      </div>

      <!-- Appearance tab -->
      <div id="gp-pane-appearance" style="display:none;">
        <div id="gp-appearance-body"></div>
      </div>

      <!-- How to Play tab -->
      <div id="gp-pane-howto" style="display:none;">
        <div style="padding:11px 13px;margin-bottom:12px;border-left:2px solid #71efff;background:rgba(103,239,255,.05);font:11px/1.65 monospace;color:rgba(232,244,255,.72);">MASTER THE RALLY, MANAGE THE HEAT, AND SURVIVE THE SYSTEM.</div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
          <div style="padding:12px;border:1px solid rgba(103,239,255,.20);border-radius:12px;background:rgba(103,239,255,.035);"><div style="font:bold 11px monospace;letter-spacing:.1em;color:#71efff;">WIN THE MATCH</div><div style="margin-top:6px;font:11px/1.65 monospace;color:rgba(230,241,255,.68);">Send the ball past the other paddle. The first side to <span style="color:#ffd166;">7 points</span> wins.</div></div>
          <div style="padding:12px;border:1px solid rgba(255,79,216,.20);border-radius:12px;background:rgba(255,79,216,.035);"><div style="font:bold 11px monospace;letter-spacing:.1em;color:#ff8fab;">MOVE &amp; DASH</div><div style="margin-top:6px;font:11px/1.65 monospace;color:rgba(230,241,255,.68);">${isMobileDevice
            ? 'Hold the <span style="color:#71efff;">upper half</span> of the screen to move up and the <span style="color:#ff8fab;">lower half</span> to move down. Swipe fast to Dash. Dashes recharge.'
            : 'P1 uses <span style="color:#71efff;">W / S</span>; P2 uses <span style="color:#ff8fab;">↑ / ↓</span>. Hold Shift with a direction to Dash. Dashes recharge.'}</div></div>
          <div style="padding:12px;border:1px solid rgba(255,209,102,.20);border-radius:12px;background:rgba(255,209,102,.035);"><div style="font:bold 11px monospace;letter-spacing:.1em;color:#ffd166;">HEAT &amp; CLUTCH</div><div style="margin-top:6px;font:11px/1.65 monospace;color:rgba(230,241,255,.68);">Long rallies raise Heat and destabilize the arena. At match point, Clutch Mode speeds everything up.</div></div>
          <div style="padding:12px;border:1px solid rgba(177,140,255,.22);border-radius:12px;background:rgba(177,140,255,.035);"><div style="font:bold 11px monospace;letter-spacing:.1em;color:#c7a6ff;">POWER-UPS</div><div style="margin-top:6px;font:11px/1.65 monospace;color:rgba(230,241,255,.68);">Shield protects your goal, Power Strike boosts a return, and Split creates decoy balls. The real ball is random.</div></div>
          <div style="padding:12px;border:1px solid rgba(255,92,112,.24);border-radius:12px;background:rgba(255,92,112,.035);"><div style="font:bold 11px monospace;letter-spacing:.1em;color:#ff9ba8;">THE BOSS</div><div style="margin-top:6px;font:11px/1.65 monospace;color:rgba(230,241,255,.68);">At maximum Heat, the Eye appears <span style="color:#ffd166;">once per match</span>. Return all six fireballs to survive; miss one and the other side gains two points.</div></div>
          <div style="padding:12px;border:1px solid rgba(80,250,123,.20);border-radius:12px;background:rgba(80,250,123,.035);"><div style="font:bold 11px monospace;letter-spacing:.1em;color:#8ff5b1;">MODES &amp; PROGRESS</div><div style="margin-top:6px;font:11px/1.65 monospace;color:rgba(230,241,255,.68);">Play 1P, local 2P, or watch AI vs AI. Player matches earn XP, levels, perks, and Stats; AI vs AI is spectator-only.</div></div>
        </div>
      </div>

      <!-- Save data tab -->
      <div id="gp-pane-save" style="display:none;">
        <div id="gp-save-body"></div>
      </div>

      <button type="button" aria-label="Back" style="margin:18px auto 0;display:block;padding:10px 28px;border-radius:12px;border:1px solid rgba(103,239,255,0.28);background:rgba(9,18,34,0.94);color:#eafcff;font:bold 14px monospace;letter-spacing:.12em;cursor:pointer;">BACK</button>
    `;
    const settingsBackBtn = settingsPanel.querySelector("button[aria-label='Back']");

    // Store: cosmetic locker for paddle skins and ball trails. Items unlock
    // through levels, arena wins, and boss survivals (see glitchpong-cosmetics.js).
    const storePanel = document.createElement("div");
    storePanel.id = "gp-store-panel";
    storePanel.classList.add("gp-mobile-panel");
    storePanel.style.cssText = [
      "position:absolute", "left:50%", "top:50%", "transform:translate(-50%,-50%)",
      "z-index:2147483648", "width:min(780px,92vw)", "max-height:calc(100vh - 28px)",
      "box-sizing:border-box", "overflow-y:auto", "padding:26px 28px",
      "border:1px solid rgba(255,209,102,.32)", "border-radius:24px",
      "background:linear-gradient(180deg,rgba(18,15,25,.97),rgba(7,9,18,.97))",
      "box-shadow:0 0 38px rgba(255,209,102,.10),0 0 70px rgba(255,79,216,.08)",
      "color:#eafcff", "font:15px/1.55 monospace", "text-align:left",
      "pointer-events:auto", "display:none"
    ].join(";");
    storePanel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;gap:10px;color:#ffd166;text-shadow:0 0 16px rgba(255,209,102,.22);">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 8h16l-1.1 11H5.1L4 8Z"/><path d="M8 8a4 4 0 0 1 8 0"/><path d="M9 13h.01M15 13h.01"/></svg>
        <div style="font:bold 24px/1.1 monospace;letter-spacing:.14em;">STORE</div>
      </div>
      <div id="gp-store-sub" style="text-align:center;margin:4px 0 16px;font:10px monospace;letter-spacing:.12em;color:rgba(255,225,160,.55);">COSMETIC LOCKER</div>
      <div id="gp-store-body"></div>
      <button type="button" aria-label="Store Back" style="margin:18px auto 0;display:block;padding:10px 28px;border-radius:12px;border:1px solid rgba(255,209,102,.32);background:rgba(255,209,102,.08);color:#ffe1a0;font:bold 13px monospace;letter-spacing:.1em;cursor:pointer;">BACK</button>`;

    const STORE_SLOT_NOTES = {
      paddle: "Hitboxes never change. Each side keeps its own skin.",
      trail: "The ball shows the trail of whoever hit it last. An unhit ball always uses Ghost Echo.",
      ball: "The ball wears the skin of whoever hit it last. Split decoys always match the real ball.",
      hit: "Plays where the ball meets your paddle.",
      score: "Plays at the goal when you score.",
      dash: "Replaces the afterimages your paddle leaves when you dash.",
      teleport: "Plays when a ball you hit glitch-teleports across the arena.",
      net: "One net for the whole court, so both sides share it. It replaces the arena's own centre line.",
      board: "Big digits behind the play, over your half. The HUD line stays where it is.",
      countdown: "The 3-2-1-GO before every serve. Both sides share it.",
      victory: "Plays over the match-winning point when you are the one who wins it.",
      sound: "Replaces your paddle-hit and score sounds. Tap a card to hear it.",
      title: "Shown under your name on the match intro card and in online lobbies. Online, your opponent sees your Player 1 title.",
      plate: "The frame around your name on the match intro card and in online lobbies. Online, your opponent sees your Player 1 nameplate.",
      icon: "The Glitch Pong icon on your Home Screen. There is one for the whole phone, and iOS shows its own short notice each time it changes."
    };
    let storeSide = "blue";      // which paddle the locker is editing
    let storeSlot = "paddle";    // one of GlitchCosmetics.SLOTS
    let storeConfirm = null;     // id of the coin item waiting for a second click
    let storeSetsOpen = false;
    let storePreviewRaf = 0;
    const storePreviewTrails = new WeakMap();

    // The app's Home Screen icon (the APP ICONS tab, which only the iPhone app has).
    // The phone decides which icon is on, so this holds what it last said and the
    // Store shows that, not what the save remembers.
    const appIcon = { supported: false, icon: "default", busy: "", note: "" };
    const appIconImage = new Image();     // the standard icon's own picture, for its card
    let appIconImageReady = false;
    appIconImage.onload = () => { appIconImageReady = true; };
    function refreshAppIcon() {
      if (!NativeAppIcon || typeof GlitchCosmetics === "undefined") return Promise.resolve(appIcon);
      return NativeAppIcon.get().then((now) => {
        appIcon.supported = !!now.supported;
        appIcon.icon = GlitchCosmetics.find("icon", now.icon) ? now.icon : "default";
        // Keep the save in step, e.g. after a save from another phone was loaded.
        if (GlitchCosmetics.getSaved("blue", "icon") !== appIcon.icon) GlitchCosmetics.equip("blue", "icon", appIcon.icon);
        return appIcon;
      });
    }
    function useAppIcon(id) {
      if (appIcon.busy || !GlitchCosmetics.isUnlocked("icon", id, GlitchProgression.data)) return;
      if (!NativeAppIcon || !appIcon.supported) return;
      appIcon.busy = id;
      appIcon.note = "";
      buildStorePane();
      NativeAppIcon.set(id).then((now) => {
        appIcon.icon = GlitchCosmetics.find("icon", now.icon) ? now.icon : "default";
        GlitchCosmetics.equip("blue", "icon", appIcon.icon);
        triggerMenuGlitch();
      }, () => {
        appIcon.note = "iOS did not change the icon. Nothing was changed: try again.";
      }).then(() => {
        appIcon.busy = "";
        if (currentScreen === "store") buildStorePane();
      });
    }
    refreshAppIcon();   // ask once at the start, so the tab is right the first time it opens

    function escapeStoreText(text) {
      return String(text).replace(/[&<>"]/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;" }[ch]));
    }

    function buildStorePane() {
      const body = storePanel.querySelector("#gp-store-body");
      if (!body) return;
      if (typeof GlitchCosmetics === "undefined") {
        body.innerHTML = `<div style="padding:14px;border:1px dashed rgba(255,255,255,.16);border-radius:12px;text-align:center;color:rgba(232,242,255,.68);font-size:12px;">COSMETIC MODULE FAILED TO LOAD. REFRESH THE PAGE.</div>`;
        return;
      }
      const data = GlitchProgression.data;
      const info = GlitchCosmetics.SLOT_INFO[storeSlot];
      const items = GlitchCosmetics.CATALOG[storeSlot];
      const iconTab = storeSlot === "icon";
      if (iconTab && !appIconImage.src) appIconImage.src = "assets/app_icon.png";
      const equipped = iconTab ? appIcon.icon : GlitchCosmetics.getSaved(storeSide, storeSlot, data);
      const sideColor = getPaddleColor(storeSide);
      const coins = GlitchcadeWallet.get().coins;
      const shuffling = GlitchCosmetics.getShuffle(info.shared ? "blue" : storeSide) && info.shuffle !== false;
      const allItems = GlitchCosmetics.SLOTS.reduce((n, slot) => n + GlitchCosmetics.CATALOG[slot].length, 0);
      const unlockedCount = GlitchCosmetics.SLOTS.reduce((n, slot) =>
        n + GlitchCosmetics.CATALOG[slot].filter(item => GlitchCosmetics.progressFor(item, data).unlocked).length, 0);
      const newIn = slot => GlitchCosmetics.CATALOG[slot].filter(item => GlitchCosmetics.isNew(slot, item.id, data)).length;

      storePanel.querySelector("#gp-store-sub").textContent =
        `COSMETIC LOCKER // LEVEL ${GlitchProgression.level} // ${unlockedCount}/${allItems} UNLOCKED // ◎ ${coins} COINS`;

      const sideBtn = (owner, label) => {
        const c = getPaddleColor(owner);
        const on = owner === storeSide;
        return `<button type="button" data-store-side="${owner}" aria-pressed="${on}" style="flex:1 1 150px;padding:9px 0;border-radius:10px;cursor:pointer;font:bold 12px monospace;letter-spacing:.08em;color:${on ? c.hex : "rgba(235,245,255,.5)"};border:1px solid ${on ? c.hex : "rgba(255,255,255,.14)"};background:${on ? `${c.hex}1f` : "rgba(255,255,255,.03)"};box-shadow:${on ? `0 0 12px ${c.hex}55` : "none"};">${label}</button>`;
      };
      const shuffleOn = GlitchCosmetics.getShuffle(storeSide);
      const shuffleBtn = `<button type="button" data-store-shuffle aria-pressed="${shuffleOn}" title="Wear a random unlocked item in every slot, re-rolled each match" style="flex:0 1 150px;padding:9px 10px;border-radius:10px;cursor:pointer;font:bold 11px monospace;letter-spacing:.08em;color:${shuffleOn ? "#8ff5b1" : "rgba(235,245,255,.5)"};border:1px solid ${shuffleOn ? "rgba(143,245,177,.7)" : "rgba(255,255,255,.14)"};background:${shuffleOn ? "rgba(143,245,177,.10)" : "rgba(255,255,255,.03)"};">SHUFFLE: ${shuffleOn ? "ON" : "OFF"}</button>`;
      const slotBtn = (slot, label) => {
        const on = slot === storeSlot;
        const n = newIn(slot);
        return `<button type="button" data-store-slot="${slot}" aria-pressed="${on}" style="padding:8px 4px;border-radius:10px;cursor:pointer;font:bold 10px/1.3 monospace;letter-spacing:.08em;color:${on ? "#ffd166" : "rgba(255,209,102,.55)"};border:1px solid ${on ? "rgba(255,209,102,.6)" : "rgba(255,209,102,.18)"};background:${on ? "rgba(255,209,102,.12)" : "rgba(255,209,102,.03)"};">${label}${n ? `<br><span style="color:#ff8fab;">● ${n} NEW</span>` : ""}</button>`;
      };
      const plainBtn = "width:100%;padding:8px 0;border-radius:9px;cursor:pointer;font:bold 11px monospace;letter-spacing:.1em;";

      const cards = items.map(item => {
        const prog = GlitchCosmetics.progressFor(item, data);
        const rarity = GlitchCosmetics.RARITY[item.rarity] || GlitchCosmetics.RARITY.common;
        const isOn = item.id === equipped;
        const fresh = GlitchCosmetics.isNew(storeSlot, item.id, data);
        const hidden = !!item.secret && !prog.unlocked;     // a secret keeps its name and look until earned
        let action;
        if (!prog.unlocked && item.unlock.type === "coins") {
          const cost = item.unlock.cost;
          if (storeConfirm === item.id) {
            action = `<div style="display:flex;gap:6px;">
              <button type="button" data-store-buy="${item.id}" style="${plainBtn}flex:2;color:#1a1200;border:1px solid #ffd166;background:#ffd166;">PAY ◎ ${cost}</button>
              <button type="button" data-store-cancel style="${plainBtn}flex:1;color:#eafcff;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.05);">NO</button>
            </div>`;
          } else if (coins >= cost) {
            action = `<button type="button" data-store-ask="${item.id}" style="${plainBtn}color:#ffe1a0;border:1px solid rgba(255,209,102,.6);background:rgba(255,209,102,.10);">BUY ◎ ${cost}</button>`;
          } else {
            action = `
              <div style="font:bold 10px/1.45 monospace;letter-spacing:.04em;color:rgba(255,225,160,.8);">◎ ${cost} COINS · YOU NEED ${cost - coins} MORE</div>
              <div style="height:4px;margin-top:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;"><div style="height:100%;width:${Math.max(3, Math.round((coins / cost) * 100))}%;background:rgba(255,209,102,.75);"></div></div>`;
          }
        } else if (!prog.unlocked) {
          const pct = Math.round((prog.current / Math.max(1, prog.target)) * 100);
          action = `
            <div style="font:bold 10px/1.45 monospace;letter-spacing:.04em;color:rgba(255,190,200,.8);">🔒 ${hidden ? "A SECRET ACHIEVEMENT" : escapeStoreText(prog.label)}</div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:6px;">
              <div style="flex:1;height:4px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;"><div style="height:100%;width:${Math.max(3, pct)}%;background:rgba(255,143,171,.75);"></div></div>
              <span style="font:10px monospace;color:rgba(235,245,255,.5);">${prog.current}/${prog.target}</span>
            </div>`;
        } else if (isOn) {
          action = `<div style="padding:8px 0;border-radius:9px;text-align:center;font:bold 11px monospace;letter-spacing:.1em;color:${sideColor.hex};border:1px solid ${sideColor.hex};background:${sideColor.hex}1a;">✓ ${iconTab ? "ON YOUR HOME SCREEN" : "EQUIPPED"}</div>`;
        } else if (iconTab && !appIcon.supported) {
          action = `<div style="padding:8px 0;text-align:center;font:bold 10px monospace;letter-spacing:.06em;color:rgba(235,245,255,.45);">UNLOCKED</div>`;
        } else if (iconTab) {
          const changing = appIcon.busy === item.id;
          action = `<button type="button" data-store-equip="${item.id}" ${appIcon.busy ? "disabled" : ""} style="${plainBtn}color:#eafcff;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.05);${appIcon.busy && !changing ? "opacity:.45;" : ""}">${changing ? "CHANGING…" : "USE THIS ICON"}</button>`;
        } else {
          action = `<button type="button" data-store-equip="${item.id}" style="${plainBtn}color:#eafcff;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.05);">EQUIP</button>`;
        }
        // Mastery: a gold trim after 25 wins with the item equipped.
        let mastery = "";
        if (prog.unlocked && item.id !== "default" && info.mastery !== false) {
          const m = GlitchCosmetics.masteryFor(storeSlot, item.id);
          mastery = m.mastered
            ? `<button type="button" data-store-trim="${item.id}" aria-pressed="${m.trim}" style="padding:5px 0;border-radius:8px;cursor:pointer;font:bold 9px monospace;letter-spacing:.1em;color:${m.trim ? "#1a1200" : "#ffd166"};border:1px solid #ffd166;background:${m.trim ? "#ffd166" : "transparent"};">★ GOLD TRIM: ${m.trim ? "ON" : "OFF"}</button>`
            : `<div style="display:flex;align-items:center;gap:8px;" title="Win ${m.target} matches with this equipped to earn its gold trim">
                 <span style="font:9px monospace;letter-spacing:.08em;color:rgba(255,209,102,.6);">MASTERY</span>
                 <div style="flex:1;height:3px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;"><div style="height:100%;width:${Math.round((m.wins / m.target) * 100)}%;background:rgba(255,209,102,.8);"></div></div>
                 <span style="font:9px monospace;color:rgba(235,245,255,.5);">${m.wins}/${m.target}</span>
               </div>`;
        }
        return `
          <div style="position:relative;display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:14px;border:1px solid ${isOn ? sideColor.hex : prog.unlocked ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.07)"};background:${isOn ? `${sideColor.hex}10` : "rgba(255,255,255,.025)"};${isOn ? `box-shadow:0 0 16px ${sideColor.hex}33;` : ""}">
            ${fresh ? `<span style="position:absolute;top:8px;right:8px;z-index:1;padding:2px 6px;border-radius:6px;background:#ff4fd8;color:#fff;font:bold 9px monospace;letter-spacing:.08em;">NEW</span>` : ""}
            <canvas data-store-preview="${item.id}" data-locked="${prog.unlocked ? 0 : 1}" data-hidden="${hidden ? 1 : 0}" data-lock-label="${item.unlock.type === "coins" ? "FOR SALE" : "LOCKED"}" style="display:block;width:100%;height:112px;border-radius:10px;background:#050811;${storeSlot === "sound" ? "cursor:pointer;" : ""}"></canvas>
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:6px;">
              <span style="font:bold 13px monospace;letter-spacing:.06em;color:${prog.unlocked ? "#eafcff" : "rgba(235,245,255,.55)"};">${hidden ? "? ? ?" : escapeStoreText(item.name)}</span>
              <span style="font:bold 9px monospace;letter-spacing:.08em;color:${rarity.color};">${rarity.label}</span>
            </div>
            <div style="flex:1;font:10px/1.5 monospace;color:rgba(225,238,255,.58);">${hidden ? "A secret. Something out there in the Glitchcade unlocks it." : escapeStoreText(item.desc)}</div>
            ${action}
            ${mastery}
          </div>`;
      }).join("");

      // Matching sets: every piece on one side earns that side a bonus effect.
      const sets = GlitchCosmetics.setStatus(storeSide, data);
      const setsActive = sets.filter(st => st.active).length;
      const setRows = !storeSetsOpen ? "" : sets.map(st => `
        <div style="padding:10px 12px;border-radius:10px;border:1px solid ${st.active ? sideColor.hex : "rgba(255,255,255,.10)"};background:${st.active ? `${sideColor.hex}10` : "rgba(255,255,255,.02)"};">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font:bold 12px monospace;letter-spacing:.08em;color:#eafcff;">${escapeStoreText(st.set.name)}</span>
            ${st.active
              ? `<span style="font:bold 9px monospace;letter-spacing:.1em;color:${sideColor.hex};">✓ BONUS ACTIVE</span>`
              : st.ready
                ? `<button type="button" data-store-set="${st.set.id}" style="padding:5px 10px;border-radius:8px;cursor:pointer;font:bold 10px monospace;letter-spacing:.08em;color:#eafcff;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.05);">EQUIP SET</button>`
                : `<span style="font:bold 9px monospace;letter-spacing:.1em;color:rgba(255,190,200,.7);">${st.pieces.filter(pc => pc.unlocked).length}/${st.pieces.length} UNLOCKED</span>`}
          </div>
          <div style="margin:4px 0 7px;font:10px/1.5 monospace;color:rgba(225,238,255,.58);">BONUS: ${escapeStoreText(st.set.bonus)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">${st.pieces.map(pc => {
            const secret = !!pc.item.secret && !pc.unlocked;
            return `<span style="padding:3px 7px;border-radius:6px;font:9px monospace;letter-spacing:.04em;color:${pc.equipped ? sideColor.hex : pc.unlocked ? "rgba(235,245,255,.75)" : "rgba(235,245,255,.38)"};border:1px solid ${pc.equipped ? sideColor.hex : "rgba(255,255,255,.12)"};">${pc.equipped ? "✓" : pc.unlocked ? "○" : "🔒"} ${secret ? "? ? ?" : escapeStoreText(pc.item.name)} · ${GlitchCosmetics.SLOT_INFO[pc.slot].noun}</span>`;
          }).join("")}</div>
        </div>`).join("");

      body.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;">${sideBtn("blue", "PLAYER 1 // LEFT")}${sideBtn("red", "PLAYER 2 // RIGHT")}${shuffleBtn}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:6px;margin-bottom:12px;">${GlitchCosmetics.SLOTS.map(slot => slotBtn(slot, GlitchCosmetics.SLOT_INFO[slot].label)).join("")}</div>
        <div style="padding:9px 12px;margin-bottom:10px;border-left:2px solid ${sideColor.hex};background:rgba(255,255,255,.03);font:10px/1.6 monospace;color:rgba(235,245,255,.62);">
          ${STORE_SLOT_NOTES[storeSlot] || ""}
          ${iconTab ? "" : "Everything here is cosmetic only. Colours are set in Settings → Appearance."}
          ${iconTab && !appIcon.supported ? `<div style="margin-top:4px;color:#ffd166;">THIS DEVICE CAN'T CHANGE THE APP'S ICON. What you unlock here is kept for an iPhone that can.</div>` : ""}
          ${iconTab && appIcon.note ? `<div style="margin-top:4px;color:#ff8fab;">${escapeStoreText(appIcon.note)}</div>` : ""}
          ${shuffling ? `<div style="margin-top:4px;color:#8ff5b1;">SHUFFLE IS ON: each match picks a random unlocked item for this slot. What you equip here comes back when you turn it off.</div>` : ""}
        </div>
        <div style="margin-bottom:12px;">
          <button type="button" data-store-sets aria-expanded="${storeSetsOpen}" style="width:100%;padding:8px 12px;border-radius:10px;cursor:pointer;text-align:left;font:bold 11px monospace;letter-spacing:.1em;color:#c7a6ff;border:1px solid rgba(199,166,255,.3);background:rgba(199,166,255,.05);">${storeSetsOpen ? "▾" : "▸"} MATCHING SETS // ${setsActive ? `${setsActive} ACTIVE ON THIS SIDE` : `${sets.length} TO COLLECT`}</button>
          ${storeSetsOpen ? `<div style="display:grid;gap:8px;margin-top:8px;">${setRows}</div>` : ""}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;">${cards}</div>`;

      const on = (selector, handler) => body.querySelectorAll(selector).forEach(btn => btn.addEventListener("click", () => handler(btn)));
      on("[data-store-side]", btn => { storeSide = btn.getAttribute("data-store-side"); storeConfirm = null; buildStorePane(); });
      on("[data-store-slot]", btn => { storeSlot = btn.getAttribute("data-store-slot"); storeConfirm = null; buildStorePane(); });
      on("[data-store-shuffle]", () => {
        GlitchCosmetics.setShuffle(storeSide, !GlitchCosmetics.getShuffle(storeSide));
        triggerMenuGlitch();
        buildStorePane();
      });
      on("[data-store-sets]", () => { storeSetsOpen = !storeSetsOpen; buildStorePane(); });
      on("[data-store-set]", btn => {
        if (GlitchCosmetics.equipSet(storeSide, btn.getAttribute("data-store-set"), GlitchProgression.data)) {
          triggerMenuGlitch();
          buildStorePane();
        }
      });
      on("[data-store-equip]", btn => {
        if (storeSlot === "icon") { useAppIcon(btn.getAttribute("data-store-equip")); return; }
        if (GlitchCosmetics.equip(storeSide, storeSlot, btn.getAttribute("data-store-equip"), GlitchProgression.data)) {
          triggerMenuGlitch();
          buildStorePane();
        }
      });
      on("[data-store-trim]", btn => {
        const id = btn.getAttribute("data-store-trim");
        GlitchCosmetics.setTrim(storeSlot, id, !GlitchCosmetics.masteryFor(storeSlot, id).trim);
        buildStorePane();
      });
      // Buying takes two clicks, so a stray tap never spends coins.
      on("[data-store-ask]", btn => { storeConfirm = btn.getAttribute("data-store-ask"); buildStorePane(); });
      on("[data-store-cancel]", () => { storeConfirm = null; buildStorePane(); });
      on("[data-store-buy]", btn => {
        const result = GlitchCosmetics.buy(storeSlot, btn.getAttribute("data-store-buy"), GlitchcadeWallet, GlitchProgression.data);
        storeConfirm = null;
        if (result === "ok") {
          GlitchProgression.save();
          pongAudio.achievement();
          triggerMenuGlitch();
        }
        buildStorePane();
      });
      if (storeSlot === "sound") {
        // Tap a sound pack's card to hear it: a hit, then a score, and so on.
        body.querySelectorAll("canvas[data-store-preview]").forEach(el => el.addEventListener("click", () => {
          const id = el.getAttribute("data-store-preview");
          const sim = storePreviewTrails.get(el);
          const kind = sim && sim.plays % 3 === 2 ? "score" : "hit";
          if (sim) { sim.plays += 1; sim.timer = 0; sim.kind = kind; }
          pongAudio.primeFromGesture();
          if (id === "default") { if (kind === "score") pongAudio.score(); else pongAudio.paddleHit(); }
          else pongAudio.previewPack(id, kind);
        }));
      }

      // Badges show once: anything unlocked in the tab being viewed is now seen.
      GlitchCosmetics.markSeen(storeSlot, data);
      startStorePreviews();
    }

    function drawStorePreview(canvasEl, t) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvasEl.clientWidth;
      const ch = canvasEl.clientHeight;
      if (!cw || !ch) return;
      const pw = Math.round(cw * dpr);
      const ph = Math.round(ch * dpr);
      if (canvasEl.width !== pw || canvasEl.height !== ph) { canvasEl.width = pw; canvasEl.height = ph; }
      const pctx = canvasEl.getContext("2d");
      pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pctx.clearRect(0, 0, cw, ch);

      // Small arena backdrop
      pctx.fillStyle = "#050811";
      pctx.fillRect(0, 0, cw, ch);
      pctx.strokeStyle = "rgba(103,239,255,0.06)";
      pctx.lineWidth = 1;
      pctx.beginPath();
      for (let gx = 0; gx <= cw; gx += 16) { pctx.moveTo(gx + 0.5, 0); pctx.lineTo(gx + 0.5, ch); }
      for (let gy = 0; gy <= ch; gy += 16) { pctx.moveTo(0, gy + 0.5); pctx.lineTo(cw, gy + 0.5); }
      pctx.stroke();

      const id = canvasEl.getAttribute("data-store-preview");
      const locked = canvasEl.getAttribute("data-locked") === "1";
      const color = getPaddleColor(storeSide);
      const otherColor = getPaddleColor(storeSide === "blue" ? "red" : "blue");
      const heat = 0.5 + Math.sin(t * 0.7) * 0.5;   // sweeps so heat-reactive items show it
      if (canvasEl.getAttribute("data-hidden") === "1") {
        // A secret item gives nothing away until it is earned.
        pctx.font = "bold 44px monospace";
        pctx.textAlign = "center";
        pctx.textBaseline = "middle";
        pctx.fillStyle = `rgba(255,209,102,${0.35 + 0.2 * Math.sin(t * 2)})`;
        pctx.fillText("?", cw / 2, ch / 2 + 2);
        return;
      }
      // The gold trim shows on the card once the item has been mastered.
      const gilded = id !== "default" && GlitchCosmetics.masteryFor(storeSlot, id).trim;
      pctx.save();
      if (locked) pctx.globalAlpha = 0.45;

      if (storeSlot === "paddle") {
        const w = 18;
        const h = Math.min(86, ch - 22);
        const x = cw / 2 - w / 2;
        const y = ch / 2 - h / 2 + Math.sin(t * 1.4) * 5;
        const beat = (t * 0.8) % 1;                 // a pretend return every so often
        GlitchCosmetics.drawPaddleSkin(pctx, id, x, y, w, h, {
          rgb: color.rgb, hex: color.hex, t, heat, pulse: 0, quality: 1,
          img: storeSide === "blue" ? bluePaddleImage : redPaddleImage,
          imgReady: storeSide === "blue" ? leftImageReady : rightImageReady,
          hitFlash: Math.max(0, 1 - beat / 0.45), ballY: y + h * (0.2 + 0.6 * ((Math.floor(t * 0.8) * 0.37) % 1)),
          hits: Math.floor(t * 0.8) % 36, cracks: Math.floor(t * 0.6) % 8, gilded
        });
      } else if (storeSlot === "net") {
        GlitchCosmetics.drawNet(pctx, id, { x: cw / 2, h: ch, t, heat, rgbL: color.rgb, rgbR: otherColor.rgb, quality: 1, gilded });
        if (id === "default") {
          pctx.strokeStyle = "rgba(86,224,255,0.3)";
          pctx.setLineDash([8, 8]);
          pctx.beginPath(); pctx.moveTo(cw / 2, 0); pctx.lineTo(cw / 2, ch); pctx.stroke();
          pctx.setLineDash([]);
        }
        const bx = cw / 2 + Math.sin(t * 1.5) * (cw * 0.36);
        GlitchCosmetics.drawBallSkin(pctx, "default", bx, ch / 2 + Math.sin(t * 2.3) * ch * 0.25, 6,
          { rgb: bx < cw / 2 ? color.rgb : otherColor.rgb, hex: bx < cw / 2 ? color.hex : otherColor.hex, glowBlur: 12, t });
      } else if (storeSlot === "board") {
        const beat = t / 1.3;
        const drawn = GlitchCosmetics.drawScoreboard(pctx, id, Math.floor(beat) % 8, {
          x: cw / 2, y: ch / 2, size: Math.min(64, ch * 0.56), rgb: color.rgb, t, quality: 1,
          flash: 1 - (beat % 1) / 0.6, alpha: 0.95, gilded
        });
        if (!drawn) {
          pctx.font = "bold 11px monospace";
          pctx.textAlign = "center";
          pctx.fillStyle = "rgba(235,245,255,0.55)";
          pctx.fillText(`LEFT: ${Math.floor(beat) % 8} // RIGHT: 0`, cw / 2, ch / 2 + 4);
        }
      } else if (storeSlot === "countdown") {
        const beat = (t / 0.85) % 4;
        const key = ["3", "2", "1", "GO"][Math.floor(beat)];
        const drawn = GlitchCosmetics.drawCountdown(pctx, id, key, beat % 1, { w: cw, h: ch, t, rgbL: color.rgb, rgbR: otherColor.rgb, quality: 1 });
        if (!drawn) {
          const img = getCountdownImage(key);
          ensureCountdownAssets();
          if (img.complete && img.naturalWidth) {
            const ih = ch * 0.8, iw = ih * (img.naturalWidth / img.naturalHeight);
            pctx.globalAlpha *= 1 - Math.max(0, ((beat % 1) - 0.7) / 0.3);
            pctx.drawImage(img, cw / 2 - iw / 2, ch / 2 - ih / 2, iw, ih);
          }
        }
      } else if (storeSlot === "title" || storeSlot === "plate") {
        const data = GlitchProgression.data;
        const plate = storeSlot === "plate" ? id : GlitchCosmetics.getSaved(storeSide, "plate", data);
        const title = GlitchCosmetics.titleText(storeSlot === "title" ? id : GlitchCosmetics.getSaved(storeSide, "title", data));
        GlitchCosmetics.drawNameplate(pctx, plate, cw / 2, ch / 2 - (title ? 20 : 14), {
          name: storeSide === "blue" ? "PLAYER 1" : "PLAYER 2", title, rgb: color.rgb, align: "center", t
        });
      } else if (storeSlot === "icon") {
        // The icon as the Home Screen shows it. It is a still: nothing to animate.
        const size = Math.min(92, ch - 16);
        GlitchCosmetics.drawAppIconTile(pctx, id, cw / 2 - size / 2, ch / 2 - size / 2, size,
          { dpr, img: appIconImageReady ? appIconImage : null });
      } else if (storeSlot === "sound") {
        let sim = storePreviewTrails.get(canvasEl);
        if (!sim) { sim = { timer: 9, last: t, plays: 0, kind: "hit" }; storePreviewTrails.set(canvasEl, sim); }
        sim.timer += Math.min(0.05, Math.max(0, t - sim.last));
        sim.last = t;
        // a row of level meters that jump when the card is tapped
        const ring = Math.max(0, 1 - sim.timer / (sim.kind === "score" ? 0.9 : 0.35));
        const bars = 11, bw = 8, gap = 4;
        const x0 = cw / 2 - (bars * (bw + gap) - gap) / 2;
        for (let i = 0; i < bars; i++) {
          const idle = 0.12 + 0.06 * Math.sin(t * 3 + i * 0.9);
          const lvl = Math.min(1, idle + ring * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + sim.plays * 2.3))));
          const bh = lvl * (ch - 46);
          pctx.fillStyle = `rgba(${color.rgb},${0.35 + lvl * 0.6})`;
          pctx.fillRect(x0 + i * (bw + gap), ch / 2 + 16 - bh, bw, bh);
        }
        pctx.font = "bold 10px monospace";
        pctx.textAlign = "center";
        pctx.fillStyle = "rgba(235,245,255,0.6)";
        pctx.fillText(ring > 0 ? (sim.kind === "score" ? "♪ SCORE" : "♪ HIT") : "TAP TO HEAR", cw / 2, ch - 12);
      } else {
        // A tiny Pong scene per card, driven by its own little simulation.
        let sim = storePreviewTrails.get(canvasEl);
        if (!sim) {
          sim = { x: cw * 0.3, y: ch * 0.4, vx: 4.4, vy: 2.6, trail: [], fx: GlitchCosmetics.createFX(), last: t, timer: 0,
                  padY: ch / 2 - 22, dash: [], dashDir: 1, hits: 0 };
          storePreviewTrails.set(canvasEl, sim);
        }
        const dt = Math.min(0.05, Math.max(0, t - sim.last));
        sim.last = t;
        sim.timer += dt;
        const data = GlitchProgression.data;
        const r = storeSlot === "ball" ? 10 : 7;
        const padW = 10, padH = 44;
        const fxOpts = (extra) => Object.assign({ rgb: color.rgb, rgb2: otherColor.rgb, r, w: cw, h: ch, gilded, rally: sim.hits }, extra);
        const ballSkin = storeSlot === "ball" ? id : GlitchCosmetics.getEquipped(storeSide, "ball", data);
        const paddleSkin = GlitchCosmetics.getEquipped(storeSide, "paddle", data);
        const drawPreviewBall = () => GlitchCosmetics.drawBallSkin(pctx, ballSkin, sim.x, sim.y, r,
          { rgb: color.rgb, hex: color.hex, glowBlur: 16, glowAlpha: 0.85, t, vx: sim.vx, vy: sim.vy, quality: 1,
            heat, face: sim.hits, gilded: storeSlot === "ball" && gilded });
        const drawPreviewPaddle = (x, y) => GlitchCosmetics.drawPaddleSkin(pctx, paddleSkin, x, y, padW, padH,
          { rgb: color.rgb, hex: color.hex, t, heat, quality: 1, ballY: sim.y, hitFlash: Math.max(0, 1 - sim.timer * 3) });
        const bounceY = () => { if (sim.y < r || sim.y > ch - r) { sim.vy *= -1; sim.y = Math.max(r, Math.min(ch - r, sim.y)); } };
        const pushTrail = () => { sim.trail.unshift({ x: sim.x, y: sim.y }); if (sim.trail.length > 12) sim.trail.pop(); };

        if (storeSlot === "trail" || storeSlot === "ball") {
          sim.x += sim.vx; sim.y += sim.vy;
          if (sim.x < r || sim.x > cw - r) { sim.vx *= -1; sim.x = Math.max(r, Math.min(cw - r, sim.x)); sim.hits = (sim.hits + 1) % 30; }
          bounceY();
          pushTrail();
          GlitchCosmetics.drawBallTrail(pctx, storeSlot === "trail" ? id : "default", sim.trail, { r, heat, rgb: color.rgb, charge: 2.2, t, quality: 1,
            speed: 4 + heat * 8, rally: sim.hits, gilded: storeSlot === "trail" && gilded });
          drawPreviewBall();
        } else if (storeSlot === "hit") {
          // the ball keeps coming back to the paddle on the left
          const face = 14 + padW;
          sim.x += sim.vx; sim.y += sim.vy;
          bounceY();
          if (sim.x > cw - r) { sim.vx = -Math.abs(sim.vx); }
          if (sim.x < face + r && sim.vx < 0) {
            sim.vx = Math.abs(sim.vx);
            sim.x = face + r;
            sim.timer = 0;
            sim.hits = (sim.hits % 30) + 1;
            sim.fx.spawn("hit", id, sim.x - r * 0.6, sim.y, fxOpts({ dir: 1 }));
          }
          sim.padY += ((sim.y - padH / 2) - sim.padY) * 0.25;
          pushTrail();
          GlitchCosmetics.drawBallTrail(pctx, "default", sim.trail, { r, heat: 0.2, rgb: color.rgb, charge: 2, t, quality: 1 });
          drawPreviewPaddle(14, Math.max(0, Math.min(ch - padH, sim.padY)));
          drawPreviewBall();
          sim.fx.draw(pctx, dt);
        } else if (storeSlot === "score") {
          // the ball flies into the right-hand goal, then serves again
          if (sim.x <= cw + r) {
            sim.x += Math.abs(sim.vx) * 1.2; sim.y += sim.vy; bounceY();
            if (sim.x > cw + r) { sim.fx.spawn("score", id, cw, Math.max(ch * 0.55, Math.min(ch - 12, sim.y)), fxOpts({ dir: -1 })); sim.timer = 0; }
            pushTrail();
            GlitchCosmetics.drawBallTrail(pctx, "default", sim.trail, { r, heat: 0.2, rgb: color.rgb, charge: 2, t, quality: 1 });
            drawPreviewBall();
          } else if (sim.timer > 1.7) {
            sim.x = cw * 0.15; sim.y = ch * (0.3 + Math.random() * 0.4); sim.trail = [];
          }
          sim.fx.draw(pctx, dt);
        } else if (storeSlot === "dash") {
          // the paddle dashes up and down the card
          if (sim.timer > 0.85) {
            sim.timer = 0;
            const span = ch - padH - 8;
            const next = sim.dashDir > 0 ? 4 + span : 4;
            const dir = next > sim.padY ? 1 : -1;
            const dist = Math.abs(next - sim.padY);
            sim.dash = [
              { x: cw / 2 - padW / 2, y: next - dir * dist * 0.24, life: 8 },
              { x: cw / 2 - padW / 2, y: next - dir * dist * 0.53, life: 12 },
              { x: cw / 2 - padW / 2, y: next - dir * dist * 0.82, life: 16 }
            ];
            sim.padY = next;
            sim.dashDir *= -1;
          }
          sim.dash.forEach((d) => { d.life -= dt * 60; });
          sim.dash = sim.dash.filter((d) => d.life > 0);
          GlitchCosmetics.drawDash(pctx, id, sim.dash, { w: padW, h: padH, rgb: color.rgb,
            legacyRgb: storeSide === "blue" ? "103,239,255" : "255,79,216", heat, t, curY: sim.padY, quality: 1, gilded });
          drawPreviewPaddle(cw / 2 - padW / 2, sim.padY);
        } else if (storeSlot === "teleport") {
          // the ball blinks to a new spot every second or so
          sim.x += sim.vx * 0.6; sim.y += sim.vy * 0.6;
          if (sim.x < r || sim.x > cw - r) { sim.vx *= -1; sim.x = Math.max(r, Math.min(cw - r, sim.x)); }
          bounceY();
          if (sim.timer > 1.25) {
            sim.timer = 0;
            const to = { x: cw * (0.15 + Math.random() * 0.7), y: ch * (0.2 + Math.random() * 0.6) };
            sim.fx.spawn("teleport", id, sim.x, sim.y, fxOpts({ to }));
            sim.x = to.x; sim.y = to.y; sim.trail = [];
          }
          pushTrail();
          GlitchCosmetics.drawBallTrail(pctx, "default", sim.trail, { r, heat: 0.2, rgb: color.rgb, charge: 2, t, quality: 1 });
          drawPreviewBall();
          sim.fx.draw(pctx, dt);
        } else if (storeSlot === "victory") {
          // the paddle on the left wins the match every few seconds
          const padX = 16, padY = ch / 2 - padH / 2;
          if (sim.timer > 3 || !sim.started) {
            sim.started = true;
            sim.timer = 0;
            sim.fx.clear();
            sim.fx.spawn("victory", id, padX + padW / 2, ch / 2, fxOpts({ dir: 1, ph: padH }));
          }
          drawPreviewPaddle(padX, padY);
          sim.fx.draw(pctx, dt);
        }
      }
      pctx.restore();

      if (locked) {
        pctx.fillStyle = "rgba(5,8,17,0.35)";
        pctx.fillRect(0, 0, cw, ch);
        pctx.font = "bold 10px monospace";
        pctx.textAlign = "left";
        const forSale = canvasEl.getAttribute("data-lock-label") === "FOR SALE";
        pctx.fillStyle = forSale ? "rgba(255,225,160,0.9)" : "rgba(255,190,200,0.8)";
        pctx.fillText(forSale ? "FOR SALE" : "LOCKED", 8, 16);
      }
    }

    function startStorePreviews() {
      if (storePreviewRaf) return;
      const tick = () => {
        if (currentScreen !== "store" || !storePanel.isConnected || storePanel.style.display === "none") {
          storePreviewRaf = 0;
          return;
        }
        const t = performance.now() / 1000;
        storePanel.querySelectorAll("canvas[data-store-preview]").forEach(el => drawStorePreview(el, t));
        storePreviewRaf = requestAnimationFrame(tick);
      };
      storePreviewRaf = requestAnimationFrame(tick);
    }

    const storeBackBtn = storePanel.querySelector("button[aria-label='Store Back']");

    // Dedicated profile screen — reachable from the main menu beside Store.
    const statsPanel = document.createElement("div");
    statsPanel.id = "gp-stats-panel";
    statsPanel.classList.add("gp-mobile-panel");
    statsPanel.style.cssText = [
      "position:absolute", "left:50%", "top:50%", "transform:translate(-50%,-50%)",
      "z-index:2147483648", "width:min(720px,88vw)", "max-height:calc(100vh - 28px)",
      "box-sizing:border-box", "overflow-y:auto", "padding:28px 30px",
      "border:1px solid rgba(113,239,255,.32)", "border-radius:24px",
      "background:linear-gradient(180deg,rgba(6,17,31,.97),rgba(8,7,20,.97))",
      "box-shadow:0 0 38px rgba(103,239,255,.13),0 0 70px rgba(255,79,216,.09)",
      "color:#eafcff", "font:16px/1.55 monospace", "pointer-events:auto", "display:none"
    ].join(";");
    statsPanel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:3px;color:#71efff;text-shadow:0 0 18px rgba(113,239,255,.18);">
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>
        <div style="font:bold 24px/1.1 monospace;letter-spacing:.14em;">STATS</div>
      </div>
      <div style="text-align:center;margin:0 0 17px;font:10px monospace;letter-spacing:.12em;color:rgba(154,210,231,.55);">PLAYER PROFILE // PERSISTENT RECORD</div>
      <div id="gp-quick-stats-body"></div>
      <button type="button" aria-label="Stats Back" style="margin:18px auto 0;display:block;padding:10px 28px;border-radius:12px;border:1px solid rgba(103,239,255,0.28);background:rgba(9,18,34,0.94);color:#eafcff;font:bold 14px monospace;letter-spacing:.12em;cursor:pointer;">BACK</button>`;
    const statsBackBtn = statsPanel.querySelector("button[aria-label='Stats Back']");

    // Achievements screen — reachable from the main menu beside Stats.
    const achievementsPanel = document.createElement("div");
    achievementsPanel.id = "gp-achievements-panel";
    achievementsPanel.classList.add("gp-mobile-panel");
    achievementsPanel.style.cssText = [
      "position:absolute", "left:50%", "top:50%", "transform:translate(-50%,-50%)",
      "z-index:2147483648", "width:min(760px,90vw)", "max-height:calc(100vh - 28px)",
      "box-sizing:border-box", "overflow-y:auto", "padding:26px 28px",
      "border:1px solid rgba(255,209,102,.34)", "border-radius:24px",
      "background:linear-gradient(180deg,rgba(20,15,26,.97),rgba(8,7,20,.97))",
      "box-shadow:0 0 38px rgba(255,209,102,.10),0 0 70px rgba(255,79,216,.08)",
      "color:#eafcff", "font:16px/1.55 monospace", "pointer-events:auto", "display:none"
    ].join(";");
    achievementsPanel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:3px;color:#ffd166;text-shadow:0 0 18px rgba(255,209,102,.2);">
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>
        <div style="font:bold 24px/1.1 monospace;letter-spacing:.14em;">ACHIEVEMENTS</div>
      </div>
      <div id="gp-achievements-count" style="text-align:center;margin:0 0 6px;font:10px monospace;letter-spacing:.12em;color:rgba(255,225,160,.6);"></div>
      <div style="height:6px;margin:0 auto 16px;max-width:360px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;"><div id="gp-achievements-bar" style="height:100%;width:0;background:linear-gradient(90deg,#ffd166,#ff58d9);"></div></div>
      <div id="gp-achievements-list" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;"></div>
      <div style="margin-top:12px;text-align:center;font:10px/1.5 monospace;color:rgba(225,240,255,.45);">Achievements count in matches that earn XP: not Custom Match or AI vs AI.</div>
      <button type="button" aria-label="Achievements Back" style="margin:16px auto 0;display:block;padding:10px 28px;border-radius:12px;border:1px solid rgba(255,209,102,.32);background:rgba(255,209,102,.08);color:#ffe1a0;font:bold 14px monospace;letter-spacing:.12em;cursor:pointer;">BACK</button>`;
    const achievementsBackBtn = achievementsPanel.querySelector("button[aria-label='Achievements Back']");

    function buildAchievementsPane() {
      const items = GlitchAchievements.list();
      const done = items.filter((a) => a.unlockedAt).length;
      achievementsPanel.querySelector("#gp-achievements-count").textContent = `${done} / ${items.length} UNLOCKED`;
      achievementsPanel.querySelector("#gp-achievements-bar").style.width = `${Math.round(done / Math.max(1, items.length) * 100)}%`;
      const list = achievementsPanel.querySelector("#gp-achievements-list");
      list.textContent = "";
      // Unlocked first (newest first), then locked ones by how close they are.
      items.sort((a, b) => (b.unlockedAt ? 1 : 0) - (a.unlockedAt ? 1 : 0) || (b.unlockedAt || 0) - (a.unlockedAt || 0) || (b.progress / b.goal) - (a.progress / a.goal));
      for (const a of items) {
        const hidden = a.secret && !a.unlockedAt;
        const card = document.createElement("div");
        card.className = "gp-achievement-card";
        card.style.cssText = `padding:10px 12px;border-radius:11px;border:1px solid ${a.unlockedAt ? "rgba(255,209,102,.55)" : "rgba(255,255,255,.10)"};background:${a.unlockedAt ? "rgba(255,209,102,.07)" : "rgba(255,255,255,.02)"};`;
        const title = document.createElement("div");
        title.style.cssText = `display:flex;justify-content:space-between;gap:8px;font:bold 12px monospace;letter-spacing:.07em;color:${a.unlockedAt ? "#ffd166" : "rgba(225,240,255,.55)"};`;
        const name = document.createElement("span");
        name.textContent = hidden ? "??? SECRET" : a.name;
        const mark = document.createElement("span");
        mark.textContent = a.unlockedAt ? "✓" : hidden ? "?" : `${a.progress}/${a.goal}`;
        mark.style.color = a.unlockedAt ? "#8ff5b1" : "rgba(225,240,255,.45)";
        title.append(name, mark);
        const desc = document.createElement("div");
        desc.style.cssText = "margin-top:3px;font:10.5px/1.5 monospace;color:rgba(225,240,255,.62);";
        desc.textContent = hidden ? "Keep playing to reveal this one." : a.desc;
        card.append(title, desc);
        if (a.unlockedAt) {
          const when = document.createElement("div");
          when.style.cssText = "margin-top:3px;font:9px monospace;letter-spacing:.06em;color:rgba(255,225,160,.5);";
          when.textContent = "UNLOCKED " + new Date(a.unlockedAt).toLocaleDateString();
          card.append(when);
        } else if (!hidden && a.goal > 1) {
          const bar = document.createElement("div");
          bar.style.cssText = "margin-top:6px;height:3px;border-radius:9px;background:rgba(255,255,255,.08);overflow:hidden;";
          const fill = document.createElement("div");
          fill.style.cssText = `height:100%;width:${Math.round(a.progress / a.goal * 100)}%;background:#71efff;`;
          bar.append(fill);
          card.append(bar);
        }
        list.append(card);
      }
    }

    // Unlock pop-up shown over the game and menus.
    const achievementToast = document.createElement("div");
    achievementToast.id = "gp-achievement-toast";
    achievementToast.setAttribute("role", "status");
    achievementToast.style.cssText = [
      "position:absolute", "left:50%", "top:max(18px, env(safe-area-inset-top))", "z-index:2147483649",
      "transform:translate(-50%,-140%)", "transition:transform .35s cubic-bezier(.2,.9,.3,1.2), opacity .35s",
      "opacity:0", "pointer-events:none", "display:flex", "align-items:center", "gap:12px",
      "padding:10px 18px 10px 12px", "max-width:min(460px,90vw)", "box-sizing:border-box",
      "border:1px solid rgba(255,209,102,.7)", "border-radius:14px",
      "background:linear-gradient(180deg,rgba(28,20,8,.96),rgba(12,9,20,.96))",
      "box-shadow:0 0 26px rgba(255,209,102,.28)", "color:#fff"
    ].join(";");
    achievementToast.innerHTML = `<div style="flex:none;width:38px;height:38px;display:grid;place-items:center;border-radius:10px;background:rgba(255,209,102,.14);color:#ffd166;"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg></div><div style="min-width:0;"><div style="font:bold 9px monospace;letter-spacing:.2em;color:#ffd166;">ACHIEVEMENT UNLOCKED</div><div class="gp-ach-name" style="font:bold 15px monospace;letter-spacing:.06em;"></div><div class="gp-ach-desc" style="font:10.5px/1.4 monospace;color:rgba(235,245,255,.7);"></div></div>`;
    // Top centre, under the coin banner when there is one; beside the match
    // summary on a small screen (see summaryNoticeColumn).
    function placeAchievementToast(shown) {
      const col = summaryNoticeColumn();
      const coin = overlay.querySelector(".gp-coin-reward");
      const coinRect = coin && coin.getBoundingClientRect();
      const overlayTop = overlay.getBoundingClientRect().top;
      // Beside the summary the card is measured where it rests, not mid-slide.
      const below = !coinRect || !coinRect.height ? 0
        : col ? coin.offsetTop + coin.offsetHeight + 8
        : Math.round(coinRect.bottom - overlayTop + 10);
      const narrow = !!col && col.width < 150;   // the smallest iPhone screens
      const words = achievementToast.lastChild;
      const t = achievementToast.style;
      t.left = col ? "auto" : "50%";
      t.right = col ? `${col.right}px` : "auto";
      t.width = col ? `${col.width}px` : "";
      t.maxWidth = col ? "none" : "min(460px,90vw)";
      t.padding = col ? "8px 10px 8px 8px" : "10px 18px 10px 12px";
      t.gap = col ? "8px" : "12px";
      t.top = below ? `${below}px` : col ? `${col.top}px` : "max(18px, env(safe-area-inset-top))";
      t.transform = `translate(${col ? "0" : "-50%"},${shown ? "0" : "-140%"})`;
      achievementToast.firstChild.style.display = col && col.width < 190 ? "none" : "grid";
      words.firstChild.style.font = narrow ? "bold 7.5px monospace" : "bold 9px monospace";
      words.firstChild.style.letterSpacing = narrow ? ".06em" : ".2em";
      words.children[1].style.fontSize = narrow ? "11px" : col ? "12px" : "15px";
      words.children[2].style.font = narrow ? "9px/1.3 monospace" : "10.5px/1.4 monospace";
    }
    const achievementQueue = [];
    let achievementToastBusy = false;
    function showNextAchievement() {
      if (achievementToastBusy || !achievementQueue.length) return;
      // Several at once (e.g. the first launch with existing progress): one combined pop-up.
      const batch = achievementQueue.length >= 3 ? achievementQueue.splice(0) : [achievementQueue.shift()];
      achievementToastBusy = true;
      if (batch.length === 1) {
        achievementToast.querySelector(".gp-ach-name").textContent = batch[0].name;
        achievementToast.querySelector(".gp-ach-desc").textContent = batch[0].desc;
      } else {
        achievementToast.querySelector(".gp-ach-name").textContent = `${batch.length} ACHIEVEMENTS UNLOCKED`;
        const names = batch.map((x) => x.name);
        achievementToast.querySelector(".gp-ach-desc").textContent = names.slice(0, 3).join(" · ") + (names.length > 3 ? ` + ${names.length - 3} more` : "");
      }
      // Sit below the "+10 COINS" banner when it's on screen.
      achievementToast.style.opacity = "1";
      placeAchievementToast(true);
      try { pongAudio.achievement(); } catch (e) {}
      if (NativeHaptics) NativeHaptics.play("unlock");
      addTimer(setTimeout(() => {
        achievementToast.style.opacity = "0";
        placeAchievementToast(false);
        addTimer(setTimeout(() => { achievementToastBusy = false; showNextAchievement(); }, 420));
      }, 3600));
    }
    state.listeners.push(GlitchAchievements.onUnlock((a) => {
      achievementQueue.push(a);
      addTimer(setTimeout(showNextAchievement, 0)); // let one check()'s unlocks collect first
      addTimer(setTimeout(syncGameCenter, 60));
      if (currentScreen === "achievements") buildAchievementsPane();
    }));
    // Award anything already earned (e.g. progress from before achievements existed).
    addTimer(setTimeout(() => GlitchAchievements.check(), 1800));
    // Whether this match counts toward achievements (same rule as XP).
    function achievementsCount() { return !aiVsAiMode && !customMatch && !onlineState.active; }

    // ── Settings tab switching ────────────────────────────────────────────
    const tabControls = settingsPanel.querySelector("#gp-tab-controls");
    const tabAppearance = settingsPanel.querySelector("#gp-tab-appearance");
    const tabHowTo = settingsPanel.querySelector("#gp-tab-howto");
    const tabLevels   = settingsPanel.querySelector("#gp-tab-levels");
    const paneControls = settingsPanel.querySelector("#gp-pane-controls");
    const paneAppearance = settingsPanel.querySelector("#gp-pane-appearance");
    const paneHowTo = settingsPanel.querySelector("#gp-pane-howto");
    const paneLevels   = settingsPanel.querySelector("#gp-pane-levels");

    const activeTabStyle   = "flex:1;padding:9px 0;border-radius:10px;border:1px solid rgba(103,239,255,0.5);background:rgba(103,239,255,0.12);color:#71efff;font:bold 12px monospace;letter-spacing:.10em;cursor:pointer;";
    const inactiveTabStyle = "flex:1;padding:9px 0;border-radius:10px;border:1px solid rgba(103,239,255,0.18);background:rgba(103,239,255,0.03);color:rgba(113,239,255,0.5);font:bold 12px monospace;letter-spacing:.10em;cursor:pointer;";

    const tabSave  = settingsPanel.querySelector("#gp-tab-save");
    const paneSave = settingsPanel.querySelector("#gp-pane-save");
    const SETTINGS_TABS = {
      controls:   { tab: tabControls,   pane: paneControls,   onShow: () => rebuildControlsPane() },
      appearance: { tab: tabAppearance, pane: paneAppearance, onShow: () => buildAppearancePane() },
      howto:      { tab: tabHowTo,      pane: paneHowTo },
      levels:     { tab: tabLevels,     pane: paneLevels,     onShow: () => buildLevelList() },
      save:       { tab: tabSave,       pane: paneSave,       onShow: () => buildSavePane() }
    };

    function switchSettingsTab(tab) {
      rebindingTarget = null; // cancel any active rebind when switching tabs
      if (!SETTINGS_TABS[tab]) tab = "appearance";
      Object.keys(SETTINGS_TABS).forEach((name) => {
        const t = SETTINGS_TABS[name];
        t.tab.style.cssText = name === tab ? activeTabStyle : inactiveTabStyle;
        t.pane.style.display = name === tab ? "block" : "none";
      });
      if (SETTINGS_TABS[tab].onShow) SETTINGS_TABS[tab].onShow();
    }

    tabControls.addEventListener("click", () => switchSettingsTab("controls"));
    tabAppearance.addEventListener("click", () => switchSettingsTab("appearance"));
    tabHowTo.addEventListener("click",      () => switchSettingsTab("howto"));
    tabLevels.addEventListener("click",   () => switchSettingsTab("levels"));
    tabSave.addEventListener("click",     () => switchSettingsTab("save"));

    // ── Save data pane: export / import ──────────────────────────────────
    let savePaneBuilt = false;
    let pendingImport = null;
    function buildSavePane() {
      const body = settingsPanel.querySelector("#gp-save-body");
      if (!body) return;
      if (savePaneBuilt) { setSaveStatus("", ""); renderCloudBox(); return; }
      savePaneBuilt = true;
      const btn = (id, label, color) => `<button type="button" id="${id}" style="flex:1;min-width:150px;padding:11px 12px;border-radius:10px;border:1px solid ${color}88;background:${color}14;color:${color};font:bold 12px monospace;letter-spacing:.08em;cursor:pointer;">${label}</button>`;
      const box = "width:100%;box-sizing:border-box;min-height:74px;margin-top:10px;padding:9px 10px;border-radius:10px;border:1px solid rgba(103,239,255,.25);background:rgba(2,6,14,.85);color:#cfefff;font:11px/1.45 monospace;resize:vertical;word-break:break-all;";
      body.innerHTML = `
        ${cloud ? `<div id="gp-cloud-box" style="display:none;padding:11px 13px;margin-bottom:14px;border:1px solid rgba(255,209,102,.35);border-radius:12px;background:rgba(255,209,102,.05);"></div>` : ""}
        <div style="padding:11px 13px;margin-bottom:14px;border-left:2px solid #71efff;background:rgba(103,239,255,.05);font:11px/1.65 monospace;color:rgba(232,244,255,.75);">
          Move your progress to another ${GLITCH_STANDALONE ? "device or to the website" : "browser or device"}. A save holds your level, XP, perks, stats, achievements, ${GLITCH_STANDALONE ? "coins" : "Glitchcade coins and prizes"}, and your settings.
        </div>
        <div style="font:bold 11px monospace;letter-spacing:.11em;color:#71efff;margin-bottom:8px;">EXPORT</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">${GLITCH_STANDALONE ? "" : btn("gp-save-download", "DOWNLOAD SAVE FILE", "#71efff")}${btn("gp-save-copy", "COPY SAVE CODE", "#71efff")}</div>
        <textarea id="gp-save-code-out" readonly aria-label="Your save code" style="${box}display:none;"></textarea>
        <div style="font:bold 11px monospace;letter-spacing:.11em;color:#ffd166;margin:18px 0 8px;">IMPORT</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">${btn("gp-save-load", "LOAD SAVE FILE", "#ffd166")}${btn("gp-save-import-code", "IMPORT PASTED CODE", "#ffd166")}</div>
        <input type="file" id="gp-save-file" accept=".json,application/json,text/plain" style="display:none;">
        <textarea id="gp-save-code-in" aria-label="Paste a save code" placeholder="Paste a save code here, then press IMPORT PASTED CODE." spellcheck="false" style="${box}"></textarea>
        <div id="gp-save-confirm" style="display:none;margin-top:12px;padding:12px 13px;border:1px solid rgba(255,143,171,.45);border-radius:12px;background:rgba(255,79,216,.06);">
          <div style="font:bold 11px monospace;letter-spacing:.1em;color:#ff8fab;">REPLACE THE SAVE ${GLITCH_STANDALONE ? "ON THIS DEVICE" : "IN THIS BROWSER"}?</div>
          <div id="gp-save-summary" style="margin-top:6px;font:11px/1.6 monospace;color:rgba(235,245,255,.8);"></div>
          <div style="margin-top:4px;font:10px/1.5 monospace;color:rgba(235,245,255,.55);">Your current progress here will be overwritten. Export it first if you want to keep it.</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">${btn("gp-save-confirm-yes", "REPLACE MY SAVE", "#ff8fab")}${btn("gp-save-confirm-no", "CANCEL", "#9fb4c6")}</div>
        </div>
        <div id="gp-save-status" role="status" aria-live="polite" style="min-height:18px;margin-top:10px;font:11px/1.5 monospace;"></div>`;

      const $ = (id) => body.querySelector("#" + id);
      // The app's web view can't save a download, so the app offers the save code only.
      if (!GLITCH_STANDALONE) $("gp-save-download").addEventListener("click", () => {
        try {
          const blob = new Blob([GlitchSave.toJSON()], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = GlitchSave.fileName();
          // Inside the game overlay: clicks outside it are blocked while the game is open.
          a.style.display = "none";
          settingsPanel.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          setSaveStatus("Save file downloaded. Open Glitch Pong in the other browser and use LOAD SAVE FILE.", "ok");
        } catch (e) { setSaveStatus("Couldn't create the save file in this browser. Use COPY SAVE CODE instead.", "error"); }
      });
      $("gp-save-copy").addEventListener("click", async () => {
        const code = GlitchSave.toCode();
        const out = $("gp-save-code-out");
        out.value = code; out.style.display = "block";
        let copied = false;
        try { await navigator.clipboard.writeText(code); copied = true; } catch (e) {}
        if (!copied) { out.focus(); out.select(); }
        const other = GLITCH_STANDALONE ? "device" : "browser";
        setSaveStatus(copied ? `Save code copied. Paste it into IMPORT on the other ${other}.` : `Select the code below and copy it, then paste it into IMPORT on the other ${other}.`, "ok");
      });
      $("gp-save-load").addEventListener("click", () => $("gp-save-file").click());
      $("gp-save-file").addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = "";
        if (!file) return;
        if (file.size > 400000) { setSaveStatus("That file is too big to be a Glitch Pong save.", "error"); return; }
        const reader = new FileReader();
        reader.onload = () => reviewImport(String(reader.result || ""));
        reader.onerror = () => setSaveStatus("Couldn't read that file.", "error");
        reader.readAsText(file);
      });
      $("gp-save-import-code").addEventListener("click", () => reviewImport($("gp-save-code-in").value));
      $("gp-save-confirm-no").addEventListener("click", () => { pendingImport = null; $("gp-save-confirm").style.display = "none"; setSaveStatus("Import cancelled. Nothing was changed.", ""); });
      $("gp-save-confirm-yes").addEventListener("click", () => {
        if (!pendingImport) return;
        GlitchSave.apply(pendingImport);
        pendingImport = null;
        $("gp-save-confirm").style.display = "none";
        setSaveStatus("Save imported. Restarting Glitch Pong with your progress…", "ok");
        setTimeout(() => window.location.reload(), 900);
      });
      renderCloudBox();
    }

    // The app's Game Center backup: who is signed in, when it last saved, and the
    // choice between two saves when this iPhone and Game Center disagree.
    function renderCloudBox() {
      const box = settingsPanel.querySelector("#gp-cloud-box");
      if (!box || !cloud) return;
      const st = cloud.status();
      box.style.display = st.phase === "off" ? "none" : "block";
      if (st.phase === "off") return;
      const lines = [];
      let buttons = "";
      if (st.phase === "signed-out") {
        lines.push("Not signed in. Sign in to Game Center in the Settings app and your progress is saved to your account automatically.");
      } else if (st.phase === "synced") {
        const when = st.savedAt ? ` Last saved ${new Date(st.savedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}.` : "";
        lines.push(`Signed in${st.player ? " as " + st.player : ""}. Your progress is saved to your Game Center account automatically, and comes back if you reinstall the game or sign in on another iPhone.${when}`);
        buttons = cloudButton("gp-cloud-sync", "SAVE NOW", "#ffd166");
      } else if (st.phase === "waiting") {
        lines.push("A newer save from another device is ready. It loads the next time you are on the main menu.");
      } else if (st.phase === "conflict") {
        lines.push("This iPhone and your Game Center account hold different progress. Choose the one to keep. The other is replaced.");
        lines.push("THIS IPHONE:  " + cloudSaveLine(st.device));
        lines.push("GAME CENTER:  " + cloudSaveLine(st.cloud));
        buttons = cloudButton("gp-cloud-keep", "KEEP THIS IPHONE'S", "#71efff") + cloudButton("gp-cloud-use", "USE GAME CENTER'S", "#ffd166");
      } else if (st.phase === "restoring") {
        lines.push("Restoring your progress…");
      } else if (st.phase === "error") {
        lines.push(st.newer
          ? "The save in your Game Center account is from a newer version of Glitch Pong. Update the game to use it."
          : "Couldn't reach Game Center just now. Your progress is safe on this iPhone and is saved to your account once the connection is back.");
        buttons = cloudButton("gp-cloud-sync", "TRY AGAIN", "#ffd166");
      } else {
        lines.push("Checking your Game Center save…");
      }
      box.innerHTML = `<div style="font:bold 11px monospace;letter-spacing:.11em;color:#ffd166;margin-bottom:6px;">GAME CENTER</div>
        <div id="gp-cloud-lines" style="font:11px/1.65 monospace;color:rgba(232,244,255,.8);"></div>
        ${buttons ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">${buttons}</div>` : ""}`;
      // As text, never as markup: the player's Game Center name is theirs to choose.
      const holder = box.querySelector("#gp-cloud-lines");
      lines.forEach((line) => { const row = document.createElement("div"); row.textContent = line; holder.appendChild(row); });
      const on = (id, fn) => { const el = box.querySelector("#" + id); if (el) el.addEventListener("click", fn); };
      on("gp-cloud-sync", () => cloud.sync());
      on("gp-cloud-keep", () => cloud.keepDevice());
      on("gp-cloud-use", () => cloud.useCloud());
    }

    function reviewImport(text) {
      const body = settingsPanel.querySelector("#gp-save-body");
      const result = GlitchSave.parse(text);
      const confirmBox = body.querySelector("#gp-save-confirm");
      if (!result.ok) { pendingImport = null; confirmBox.style.display = "none"; setSaveStatus(result.error, "error"); return; }
      pendingImport = result.save;
      const sm = result.summary;
      const parts = [`LEVEL ${sm.level}`, `${sm.wins} WINS / ${sm.matches} MATCHES`, `${sm.coins} COINS`, `${sm.prizes} PRIZES`, `${sm.achievements} ACHIEVEMENTS`];
      if (GLITCH_STANDALONE) parts.splice(3, 1);   // no prize counter in the app
      if (sm.exportedAt) parts.push(`EXPORTED ${sm.exportedAt.toLocaleDateString()}`);
      body.querySelector("#gp-save-summary").textContent = parts.join("  ·  ");
      confirmBox.style.display = "block";
      setSaveStatus("", "");
    }

    function setSaveStatus(text, kind) {
      const el = settingsPanel.querySelector("#gp-save-status");
      if (!el) return;
      el.textContent = text;
      el.style.color = kind === "error" ? "#ff8fab" : kind === "ok" ? "#8ff5b1" : "rgba(225,240,255,.6)";
    }

    // ── Rebindable controls pane builder ─────────────────────────────────
    const ACTIONS = [
      { key:"p1Up",   label:"Move Up",        player:1 },
      { key:"p1Down", label:"Move Down",       player:1 },
      { key:"p1Dash", label:"Dash Modifier",   player:1 },
      { key:"p2Up",   label:"Move Up",         player:2 },
      { key:"p2Down", label:"Move Down",       player:2 },
      { key:"p2Dash", label:"Dash Modifier",   player:2 }
    ];

    function rebuildControlsPane() {
      const body = settingsPanel.querySelector("#gp-controls-body");
      if (!body) return;

      if (isMobileDevice) {
        body.innerHTML = `
          <div style="padding:12px;border:1px solid rgba(113,239,255,.22);border-radius:12px;background:rgba(113,239,255,.05);">
            <div style="font:bold 13px monospace;color:#71efff;letter-spacing:.08em;">TOUCH CONTROLS</div>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px;font:11px/1.55 monospace;color:rgba(230,241,255,.72);">
              <div style="padding:10px;border-radius:9px;background:rgba(103,239,255,.05);"><span style="color:#71efff;">UPPER HALF</span><br>Move paddle up</div>
              <div style="padding:10px;border-radius:9px;background:rgba(255,143,171,.05);"><span style="color:#ff8fab;">LOWER HALF</span><br>Move paddle down</div>
              <div style="padding:10px;border-radius:9px;background:rgba(255,209,102,.05);"><span style="color:#ffd166;">FAST SWIPE</span><br>Dash in swipe direction</div>
              <div style="padding:10px;border-radius:9px;background:rgba(177,140,255,.05);"><span style="color:#c7a6ff;">PAUSE BUTTON</span><br>Open audio and match controls</div>
            </div>
          </div>
          <div style="margin-top:9px;padding:10px;border:1px solid rgba(255,255,255,.10);border-radius:10px;font:10px/1.55 monospace;color:rgba(225,240,255,.55);">1P: touch anywhere on the screen. LOCAL 2P: Player 1 uses the left side and Player 2 uses the right side. Keyboard rebinding remains available on desktop.</div>`;
        addHapticsSetting(body);
        return;
      }

      const p1 = ACTIONS.filter(a => a.player === 1);
      const p2 = ACTIONS.filter(a => a.player === 2);

      function rowsHtml(actions) {
        return actions.map(a => {
          const isWaiting = rebindingTarget === a.key;
          const lbl = codeToLabel(keyBindings[a.key]);
          const btnStyle = isWaiting
            ? "padding:3px 10px;border-radius:6px;border:1px solid rgba(255,209,102,0.9);background:rgba(255,209,102,0.18);color:#ffd27a;font:bold 11px monospace;cursor:pointer;animation:gpBlink 0.7s infinite;"
            : "padding:3px 10px;border-radius:6px;border:1px solid rgba(103,239,255,0.3);background:rgba(103,239,255,0.07);color:#71efff;font:bold 11px monospace;cursor:pointer;";
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.05);">
              <span style="font:12px monospace;color:rgba(220,220,220,0.75);">${a.label}</span>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font:bold 13px monospace;color:#ffd27a;min-width:70px;text-align:right;">${isWaiting ? "PRESS KEY…" : lbl}</span>
                <button data-rebind="${a.key}" style="${btnStyle}">${isWaiting ? "CANCEL" : "REBIND"}</button>
              </div>
            </div>`;
        }).join("");
      }

      body.innerHTML = `
        <style>@keyframes gpBlink{0%,100%{opacity:1}50%{opacity:0.4}}</style>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;">
          <div style="padding:12px;border:1px solid rgba(113,239,255,.18);border-radius:12px;background:rgba(113,239,255,.05);">
            <div style="font:bold 13px monospace;color:#71efff;margin-bottom:10px;letter-spacing:.08em;">PLAYER 1</div>
            ${rowsHtml(p1)}
          </div>
          <div style="padding:12px;border:1px solid rgba(255,143,171,.18);border-radius:12px;background:rgba(255,143,171,.05);">
            <div style="font:bold 13px monospace;color:#ff8fab;margin-bottom:10px;letter-spacing:.08em;">PLAYER 2</div>
            ${rowsHtml(p2)}
          </div>
        </div>`;

      // Attach rebind button listeners
      body.querySelectorAll("[data-rebind]").forEach(btn => {
        btn.addEventListener("click", () => {
          const action = btn.getAttribute("data-rebind");
          rebindingTarget = rebindingTarget === action ? null : action;
          rebuildControlsPane();
        });
      });
    }

    // ── Level list builder ───────────────────────────────────────────────
    function buildStatsPane(body = statsPanel.querySelector("#gp-quick-stats-body")) {
      if (!body) return;
      const data = GlitchProgression.data;
      const matches = data.matchesPlayed || 0;
      const wins = data.wins || 0;
      const losses = data.losses || 0;
      const winRate = matches ? Math.round(wins / matches * 100) : 0;
      const card = (label, value, color = "#eafcff") => `<div class="gp-stat-card" style="padding:10px;border:1px solid ${color}33;border-radius:10px;background:${color}0d;text-align:center;"><div style="font:9px monospace;letter-spacing:.08em;color:rgba(225,240,255,.48);">${label}</div><div style="margin-top:3px;font:bold 20px monospace;color:${color};">${value}</div></div>`;
      const arenaRecords = ARENA_REGISTRY.map(arena => ({
        arena,
        record: (data.arenaStats || {})[arena.id] || { matches: 0, wins: 0, losses: 0 }
      }));
      const bestArena = arenaRecords.reduce((best, current) => current.record.wins > best.record.wins ? current : best, arenaRecords[0]);
      const toughestArena = arenaRecords.reduce((toughest, current) => current.record.losses > toughest.record.losses ? current : toughest, arenaRecords[0]);
      const arenaRows = arenaRecords.map(({ arena, record }) => {
        const rate = record.matches ? Math.round(record.wins / record.matches * 100) : 0;
        return `<div class="gp-arena-record" style="display:grid;grid-template-columns:1.5fr repeat(4,.7fr);gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);font:11px monospace;"><span style="color:${arena.accent};">${arena.name}</span><span class="gp-mobile-hide" style="color:#d8e9f5;text-align:center;">${record.matches}</span><span style="color:#8ff5b1;text-align:center;">${record.wins}</span><span style="color:#ff9bad;text-align:center;">${record.losses}</span><span class="gp-mobile-hide" style="color:#ffd166;text-align:center;">${rate}%</span></div>`;
      }).join("");
      body.innerHTML = `
        <div style="font:bold 11px monospace;letter-spacing:.11em;color:#71efff;margin-bottom:8px;">PLAYER RECORD</div>
        <div class="gp-stats-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:15px;">${card("MATCHES", matches, "#71efff")}${card("WINS", wins, "#8ff5b1")}${card("LOSSES", losses, "#ff8fab")}${card("WIN RATE", `${winRate}%`, "#ffd166")}</div>
        <div class="gp-stats-grid" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:16px;">${card("WIN STREAK", data.currentWinStreak || 0, "#c7a6ff")}${card("BEST STREAK", data.bestWinStreak || 0, "#c7a6ff")}${card("POINTS FOR", data.totalPointsScored || 0, "#71efff")}${card("POINTS AGAINST", data.totalPointsAllowed || 0, "#ff8fab")}</div>
        <div style="font:bold 11px monospace;letter-spacing:.11em;color:#71efff;margin-bottom:7px;">ARENA RECORDS</div>
        <div style="border:1px solid rgba(103,239,255,.18);border-radius:11px;overflow:hidden;background:rgba(255,255,255,.02);">
          <div class="gp-arena-record" style="display:grid;grid-template-columns:1.5fr repeat(4,.7fr);gap:6px;padding:7px 10px;background:rgba(103,239,255,.06);font:bold 9px monospace;color:rgba(190,230,245,.56);"><span>ARENA</span><span class="gp-mobile-hide" style="text-align:center;">MATCH</span><span style="text-align:center;">W</span><span style="text-align:center;">L</span><span class="gp-mobile-hide" style="text-align:center;">RATE</span></div>${arenaRows}
        </div>
        <div class="gp-stat-insights" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;font:10px/1.45 monospace;letter-spacing:.035em;">
          <div style="padding:8px 10px;border-left:2px solid ${bestArena.arena.accent};background:rgba(103,239,255,.045);color:rgba(225,240,255,.72);">BEST ARENA<br><span style="color:${bestArena.arena.accent};">${bestArena.arena.name} // ${bestArena.record.wins} WINS</span></div>
          <div style="padding:8px 10px;border-left:2px solid #ff8fab;background:rgba(255,143,171,.045);color:rgba(225,240,255,.72);">TOUGHEST ARENA<br><span style="color:#ff9bad;">${toughestArena.arena.name} // ${toughestArena.record.losses} LOSSES</span></div>
        </div>
        <div class="gp-stats-grid" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:15px;">${card("PADDLE HITS", data.totalPaddleHits || 0, "#71efff")}${card("LONGEST RALLY", data.longestRally || 0, "#ffd166")}${card("BOSS SURVIVALS", data.bossSurvivals || 0, "#ff8fab")}</div>`;
    }

    function buildAppearancePane() {
      const body = settingsPanel.querySelector("#gp-appearance-body");
      if (!body) return;

      const paletteHtml = (owner, label) => {
        const selected = getPaddleColor(owner).id;
        const reserved = getPaddleColor(owner === "blue" ? "red" : "blue").id;
        return `
          <div style="padding:14px;border:1px solid ${owner === "blue" ? "rgba(103,239,255,.22)" : "rgba(255,143,171,.22)"};border-radius:14px;background:rgba(255,255,255,.025);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <span style="font:bold 13px monospace;letter-spacing:.08em;color:${getPaddleColor(owner).hex};">${label}</span>
              <span style="font:10px monospace;color:rgba(235,245,255,.48);">BALL MATCHES ON HIT</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">
              ${PADDLE_COLOR_OPTIONS.map(color => {
                const isSelected = color.id === selected;
                const isReserved = color.id === reserved;
                return `<button type="button" data-paddle-owner="${owner}" data-paddle-color="${color.id}" ${isReserved ? "disabled" : ""} title="${isReserved ? "Used by the other player" : color.name}" style="padding:9px 5px;border-radius:9px;cursor:${isReserved ? "not-allowed" : "pointer"};opacity:${isReserved ? ".32" : "1"};font:bold 9px/1.3 monospace;letter-spacing:.04em;color:${color.hex};background:${isSelected ? `${color.hex}22` : "rgba(255,255,255,.025)"};border:1px solid ${isSelected ? color.hex : "rgba(255,255,255,.12)"};box-shadow:${isSelected ? `0 0 13px ${color.hex}88` : "none"};">
                  <span style="display:block;width:20px;height:20px;border-radius:50%;margin:0 auto 5px;background:${color.hex};box-shadow:0 0 10px ${color.hex};"></span>${color.name}
                </button>`;
              }).join("")}
            </div>
          </div>`;
      };

      body.innerHTML = `
        <div style="padding:10px 12px;margin-bottom:12px;border-left:2px solid #ffd166;background:rgba(255,209,102,.05);font:11px/1.65 monospace;color:rgba(238,245,255,.70);">
          Choose from the high-contrast neon palette. Your paddle and the ball after your hit always share the selected color. A color in use by the other player is locked.
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;">
          ${paletteHtml("blue", "PLAYER 1 COLOR")}
          ${paletteHtml("red", "PLAYER 2 COLOR")}
        </div>
        <div style="margin-top:12px;padding:14px;border:1px solid rgba(103,239,255,.20);border-radius:14px;background:rgba(103,239,255,.035);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div style="font:bold 12px monospace;letter-spacing:.09em;color:#71efff;">MOBILE PERFORMANCE</div>
              <div style="margin-top:4px;font:10px/1.5 monospace;color:rgba(225,240,255,.55);">AUTO GRAPHICS: <span style="color:#ffd166;">${getVisualQualityLabel()}</span>${isMobileDevice ? ` // ${measuredFps} FPS` : " // MOBILE ONLY"}</div>
            </div>
            <button type="button" data-battery-saver aria-pressed="${batterySaverEnabled}" style="min-width:132px;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid ${batterySaverEnabled ? "rgba(143,245,177,.72)" : "rgba(255,255,255,.18)"};background:${batterySaverEnabled ? "rgba(143,245,177,.12)" : "rgba(255,255,255,.04)"};color:${batterySaverEnabled ? "#8ff5b1" : "rgba(225,240,255,.62)"};font:bold 10px monospace;letter-spacing:.06em;cursor:pointer;">BATTERY SAVER<br>${batterySaverEnabled ? "ON" : "OFF"}</button>
          </div>
          <div style="margin-top:9px;font:10px/1.55 monospace;color:rgba(225,240,255,.48);">Adaptive graphics lowers particles, rain, vortex detail, bloom, and corruption effects when frame rate drops. Battery Saver keeps the lowest visual-cost profile active.</div>
        </div>
        ${MusicSignal ? `<div style="margin-top:12px;padding:14px;border:1px solid rgba(255,88,217,.22);border-radius:14px;background:rgba(255,88,217,.035);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div style="font:bold 12px monospace;letter-spacing:.09em;color:#ff9de3;">BEAT PULSE</div>
              <div style="margin-top:4px;font:10px/1.5 monospace;color:rgba(225,240,255,.55);">The court's walls, corners and centre line pulse with the music, harder as Heat rises.${savingPower() ? ' <span style="color:#ffd166;">PAUSED WHILE SAVING POWER.</span>' : ""}</div>
            </div>
            <button type="button" data-beat-pulse aria-pressed="${beatPulseEnabled}" style="min-width:132px;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid ${beatPulseEnabled ? "rgba(255,157,227,.72)" : "rgba(255,255,255,.18)"};background:${beatPulseEnabled ? "rgba(255,88,217,.12)" : "rgba(255,255,255,.04)"};color:${beatPulseEnabled ? "#ff9de3" : "rgba(225,240,255,.62)"};font:bold 10px monospace;letter-spacing:.06em;cursor:pointer;">BEAT PULSE<br>${beatPulseEnabled ? "ON" : "OFF"}</button>
          </div>
        </div>` : ""}`;

      body.querySelectorAll("[data-paddle-color]").forEach(button => {
        button.addEventListener("click", () => {
          setPaddleColor(button.getAttribute("data-paddle-owner"), button.getAttribute("data-paddle-color"));
          buildAppearancePane();
        });
      });
      const batteryButton = body.querySelector("[data-battery-saver]");
      if (batteryButton) {
        batteryButton.addEventListener("click", () => {
          batterySaverEnabled = !batterySaverEnabled;
          if (!batterySaverEnabled && isMobileDevice) adaptiveQualityLevel = 1;
          savePerformanceSettings();
          buildAppearancePane();
        });
      }
      const beatButton = body.querySelector("[data-beat-pulse]");
      if (beatButton) {
        beatButton.addEventListener("click", () => {
          beatPulseEnabled = !beatPulseEnabled;
          try { localStorage.setItem(BEAT_PULSE_STORAGE_KEY, JSON.stringify({ on: beatPulseEnabled })); } catch (error) {}
          buildAppearancePane();
        });
      }
    }

    function buildLevelList() {
      const prog = GlitchProgression;
      const curLvl = prog.level;
      const xpToNext = prog.xpToNext();

      // Header — current status
      const headerEl = settingsPanel.querySelector("#gp-level-header");
      const pct = Math.round(prog.xpProgress() * 100);
      const barFill = Math.max(2, pct);
      headerEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">
          <span style="font:bold 18px monospace;color:#71efff;">LEVEL ${curLvl}</span>
          <span style="font:11px monospace;color:rgba(103,239,255,0.55);">${prog.xp} / ${xpToNext} XP</span>
        </div>
        <div style="height:5px;background:rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;">
          <div style="height:100%;width:${barFill}%;background:linear-gradient(90deg,rgba(103,239,255,0.7),rgba(200,255,255,1));border-radius:3px;box-shadow:0 0 8px rgba(103,239,255,0.6);"></div>
        </div>
        <div style="margin-top:6px;font:10px monospace;color:rgba(103,239,255,0.4);">
          TITLE: <span style="color:rgba(255,209,102,0.85);">${prog.getTitle(curLvl)}</span>
          &nbsp;·&nbsp; PERKS EQUIPPED: <span style="color:rgba(103,239,255,0.85);">${prog.data.equippedPerks.length}</span>
          &nbsp;·&nbsp; XP BONUS: <span style="color:rgba(103,239,255,0.85);">+${Math.round(prog.getPerkStat("xpBonus")*100)}%</span>
        </div>`;

      // Row for each level 1→50
      const listEl = settingsPanel.querySelector("#gp-level-list");
      const MAX = 50;
      const PERK_EVERY = 3;
      const rows = [];

      for (let lvl = 1; lvl <= MAX; lvl++) {
        const isCurrent  = lvl === curLvl;
        const isPast     = lvl < curLvl;
        const isFuture   = lvl > curLvl;
        const hasPerk    = lvl % PERK_EVERY === 0;
        const xpNeeded   = prog.xpForLevel(lvl);
        const title      = prog.getTitle(lvl);

        const borderC = isCurrent ? "rgba(103,239,255,0.6)"
                      : isPast    ? "rgba(103,239,255,0.15)"
                      :             "rgba(255,255,255,0.06)";
        const bgC     = isCurrent ? "rgba(103,239,255,0.10)"
                      : isPast    ? "rgba(103,239,255,0.04)"
                      :             "rgba(0,0,0,0)";
        const lvlColor = isCurrent ? "#71efff"
                       : isPast    ? "rgba(103,239,255,0.5)"
                       :             "rgba(255,255,255,0.25)";
        const textColor = isCurrent ? "rgba(220,255,255,0.9)"
                        : isPast    ? "rgba(160,200,200,0.6)"
                        :             "rgba(120,150,150,0.4)";

        // Rewards for this level
        const rewards = [];
        rewards.push(`<span style="color:rgba(255,209,102,${isPast||isCurrent?0.85:0.35});">${title}</span>`);
        if (hasPerk) {
          rewards.push(`<span style="color:rgba(255,79,216,${isPast||isCurrent?0.9:0.35});">▶ PERK CHOICE</span>`);
        }
        if (typeof GlitchCosmetics !== "undefined") {
          GlitchCosmetics.SLOTS.forEach(slot => {
            GlitchCosmetics.CATALOG[slot]
              .filter(item => item.unlock.type === "level" && item.unlock.level === lvl)
              .forEach(item => rewards.push(`<span style="color:rgba(143,245,177,${isPast||isCurrent?0.9:0.35});">◆ ${item.name} ${GlitchCosmetics.SLOT_INFO[slot].noun}</span>`));
          });
        }
        const checkmark = isPast ? `<span style="color:rgba(103,239,255,0.5);margin-right:6px;">✓</span>` : "";

        rows.push(`
          <div style="display:flex;align-items:center;padding:7px 10px;border:1px solid ${borderC};border-radius:8px;background:${bgC};${isCurrent?"box-shadow:0 0 10px rgba(103,239,255,0.1);":""}">
            <div style="width:52px;font:bold 13px monospace;color:${lvlColor};flex-shrink:0;">${checkmark}${isCurrent ? `▶ ${lvl}` : `${lvl}`}</div>
            <div style="flex:1;min-width:0;">
              <div style="font:11px monospace;color:${textColor};">${rewards.join(" &nbsp;·&nbsp; ")}</div>
            </div>
            <div style="font:10px monospace;color:rgba(103,239,255,${isPast||isCurrent?0.35:0.18});flex-shrink:0;margin-left:8px;">${xpNeeded.toLocaleString()} XP</div>
          </div>`);
      }
      listEl.innerHTML = rows.join("");

      // Scroll current level into view
      const currentRow = listEl.children[curLvl - 1];
      if (currentRow) currentRow.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    const pauseMenu = document.createElement("div");
    pauseMenu.id = "gp-pause-menu";
    pauseMenu.style.cssText = [
      "position:absolute",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:2147483649",
      "width:min(980px, 96vw)",
      "aspect-ratio:16 / 9",
      "background:rgba(0,0,0,.92)",
      "pointer-events:auto",
      "overflow:hidden",
      "display:none"
    ].join(";");

    const pauseResumeBtn = document.createElement("button");
    pauseResumeBtn.type = "button";
    pauseResumeBtn.setAttribute("aria-label", "Resume");
    pauseResumeBtn.style.cssText = [
      "position:absolute","left:36.15%","top:55.37%","width:27.71%","height:15.28%",
      "background:transparent","border:none","cursor:pointer","pointer-events:auto"
    ].join(";");

    const pauseQuitBtn = document.createElement("button");
    pauseQuitBtn.type = "button";
    pauseQuitBtn.setAttribute("aria-label", "Quit");
    pauseQuitBtn.style.cssText = [
      "position:absolute","left:36.15%","top:76.02%","width:27.71%","height:15.28%",
      "background:transparent","border:none","cursor:pointer","pointer-events:auto"
    ].join(";");

    const pauseMusicBtn = document.createElement("button");
    pauseMusicBtn.type = "button";
    pauseMusicBtn.setAttribute("aria-label", "Toggle Music");
    pauseMusicBtn.style.cssText = [
      "position:absolute","left:7.0%","top:72.5%","width:7.5%","height:11.5%",
      "background:transparent","border:none","cursor:pointer","pointer-events:auto"
    ].join(";");

    const pauseSfxBtn = document.createElement("button");
    pauseSfxBtn.type = "button";
    pauseSfxBtn.setAttribute("aria-label", "Toggle Sound Effects");
    pauseSfxBtn.style.cssText = [
      "position:absolute","left:15.0%","top:72.5%","width:8.5%","height:11.5%",
      "background:transparent","border:none","cursor:pointer","pointer-events:auto"
    ].join(";");

    const pauseMusicState = document.createElement("div");
    pauseMusicState.style.cssText = "position:absolute;left:7.2%;top:85.8%;width:7%;text-align:center;font:bold 14px monospace;color:#eafcff;text-shadow:0 0 10px rgba(113,239,255,.35);pointer-events:none;";
    const pauseSfxState = document.createElement("div");
    pauseSfxState.style.cssText = "position:absolute;left:15.5%;top:85.8%;width:8%;text-align:center;font:bold 14px monospace;color:#eafcff;text-shadow:0 0 10px rgba(255,143,171,.35);pointer-events:none;";

    pauseMenu.appendChild(pauseResumeBtn);
    pauseMenu.appendChild(pauseQuitBtn);
    pauseMenu.appendChild(pauseMusicBtn);
    pauseMenu.appendChild(pauseSfxBtn);
    pauseMenu.appendChild(pauseMusicState);
    pauseMenu.appendChild(pauseSfxState);
    overlay.appendChild(pauseMenu);
    pauseMenu.style.display = "none";
    let pauseAssetLoaded = false;

    function refreshPauseAudioIndicators() {
      pauseMusicState.textContent = pongAudio.isMusicEnabled() ? "ON" : "OFF";
      pauseSfxState.textContent = pongAudio.isSfxEnabled() ? "ON" : "OFF";
      pauseMusicState.style.opacity = pongAudio.isMusicEnabled() ? "1" : "0.62";
      pauseSfxState.style.opacity = pongAudio.isSfxEnabled() ? "1" : "0.62";
    }

    function showPauseMenu() {
      if (currentScreen !== "game" || gameOver) return;
      if (!pauseAssetLoaded) {
        pauseAssetLoaded = true;
        pauseMenu.style.background = "url('" + PAUSE_MENU_SRC + "') center/100% 100% no-repeat";
      }
      isPaused = true;
      releaseHeldControls();
      stopRumble();
      refreshPauseAudioIndicators();
      syncUiForScreen();
    }

    function hidePauseMenu() {
      if (currentScreen === "game") {
        isPaused = false;
        pongAudio.resumeFromVisibility();
        syncUiForScreen();
      }
    }

    const mobilePauseBtn = document.createElement("button");
    mobilePauseBtn.type = "button";
    mobilePauseBtn.setAttribute("aria-label", "Pause game");
    mobilePauseBtn.textContent = "Ⅱ";
    mobilePauseBtn.style.cssText = [
      "position:absolute",
      "top:max(10px, env(safe-area-inset-top))",
      "right:max(10px, env(safe-area-inset-right))",
      "z-index:9000",
      "width:46px",
      "height:46px",
      "display:none",
      "place-items:center",
      "border:1px solid rgba(113,239,255,.52)",
      "border-radius:12px",
      "background:rgba(5,12,24,.82)",
      "box-shadow:0 0 18px rgba(113,239,255,.16)",
      "color:#71efff",
      "font:bold 20px monospace",
      "pointer-events:auto",
      "touch-action:manipulation"
    ].join(";");
    mobilePauseBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      pongAudio.primeFromGesture();
      showPauseMenu();
    });
    overlay.appendChild(mobilePauseBtn);

    let pausedByVisibility = false;
    addListener(document, "visibilitychange", () => {
      if (document.hidden) {
        pongAudio.suspendForVisibility();
        // A finger still on the glass never sends its touchend once the app is in
        // the background, so let go of the paddles for it.
        releaseHeldControls();
        if (onlineState.active) onlineSendInput("stop");
        if (currentScreen === "game" && !gameOver && !isPaused && !onlineState.active) {
          pausedByVisibility = true;
          showPauseMenu();
        }
      } else if (pausedByVisibility) {
        // Keep the game safely paused. The visible Resume button supplies the
        // user gesture mobile browsers require before audio can continue.
        pausedByVisibility = false;
        syncUiForScreen();
      } else if (!(currentScreen === "game" && isPaused)) {
        // Nothing was paused (a menu, an online match, the result screen), so
        // there is no Resume button to bring the sound back: do it here.
        pongAudio.resumeFromVisibility();
      }
    }, true);

    // A phone can take the screen away without hiding the page: Control Centre,
    // a call banner, the app switcher. Pause a local match there too.
    if (isMobileDevice) {
      addListener(window, "blur", () => {
        releaseHeldControls();
        if (currentScreen === "game" && !gameOver && !isPaused && !onlineState.active && modeSelected) showPauseMenu();
      });
    }

    const mainMenu = document.createElement("div");
    mainMenu.id = "gp-main-menu";
    mainMenu.style.cssText = [
      "position:absolute",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:2147483647",
      "width:min(980px, 96vw)",
      "height:min(calc(96vw * 9 / 16), calc(980px * 9 / 16), 86vh)",
      "background:transparent",
      "pointer-events:auto",
      "overflow:visible",
      "display:none"
    ].join(";");

    const modeMenu = document.createElement("div");
    modeMenu.id = "gp-mode-menu";
    modeMenu.style.cssText = [
      "position:absolute",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:2147483647",
      "width:min(980px, 96vw)",
      "height:min(calc(96vw * 9 / 16), calc(980px * 9 / 16), 86vh)",
      "background:url('" + PONG_MENU_SRC + "') center/100% 100% no-repeat",
      
      "pointer-events:auto",
      "overflow:hidden",
      "display:none"
    ].join(";");

    const glitchLayer = document.createElement("div");
    glitchLayer.style.cssText = [
      "position:absolute",
      "inset:0",
      "pointer-events:none",
      "mix-blend-mode:screen"
    ].join(";");
    glitchLayer.innerHTML = '<div style="position:absolute;inset:0;background:repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 4px);opacity:.28;"></div>';

    const mainMenuImg = document.createElement("img");
    mainMenuImg.src = MAIN_MENU_SRC;
    mainMenuImg.alt = "Glitch Pong Main Menu";
    mainMenuImg.draggable = false;
    mainMenuImg.style.cssText = [
      "position:absolute",
      "inset:0",
      "width:100%",
      "height:100%",
      "object-fit:fill",
      "pointer-events:none",
      "user-select:none",
      "mix-blend-mode:screen",
      "z-index:0"
    ].join(";");

    const modeMenuImg = document.createElement("img");
    modeMenuImg.src = PONG_MENU_SRC;
    modeMenuImg.alt = "Glitch Pong Mode Menu";
    modeMenuImg.draggable = false;
    modeMenuImg.style.cssText = [
      "position:absolute",
      "inset:0",
      "width:100%",
      "height:100%",
      "object-fit:fill",
      "pointer-events:none",
      "user-select:none",
      "z-index:0"
    ].join(";");

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.setAttribute("aria-label", "Play");
    playBtn.style.cssText = [
      "position:absolute",
      "left:36.2%",
      "top:60.4%",
      "width:27.8%",
      "height:12.2%",
      "background:transparent",
      "border:none",
      "cursor:pointer",
      "pointer-events:auto"
    ].join(";");

    const settingsBtn = document.createElement("button");
    settingsBtn.type = "button";
    settingsBtn.setAttribute("aria-label", "Settings");
    settingsBtn.style.cssText = [
      "position:absolute",
      "left:36.2%",
      "top:80.1%",
      "width:27.8%",
      "height:12.2%",
      "background:transparent",
      "border:none",
      "cursor:pointer",
      "pointer-events:auto"
    ].join(";");

    const storeBtn = document.createElement("button");
    storeBtn.id = "gp-store-action";
    storeBtn.classList.add("gp-corner-action");
    storeBtn.type = "button";
    storeBtn.setAttribute("aria-label", "Store");
    storeBtn.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h16l-1.1 11H5.1L4 8Z"/><path d="M8 8a4 4 0 0 1 8 0"/></svg><span>STORE</span>';
    storeBtn.style.cssText = [
      "position:absolute", "right:3.2%", "top:4.2%", "z-index:4",
      "display:flex", "align-items:center", "gap:7px", "padding:9px 12px",
      "border:1px solid rgba(255,209,102,.52)", "border-radius:10px",
      "background:rgba(9,14,26,.84)", "color:#ffd166",
      "font:bold 11px monospace", "letter-spacing:.10em", "cursor:pointer",
      "box-shadow:0 0 14px rgba(255,209,102,.12)", "pointer-events:auto"
    ].join(";");

    const statsBtn = document.createElement("button");
    statsBtn.id = "gp-stats-action";
    statsBtn.classList.add("gp-corner-action");
    statsBtn.type = "button";
    statsBtn.setAttribute("aria-label", "Stats");
    statsBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg><span>STATS</span>';
    statsBtn.style.cssText = [
      "position:absolute", "right:12.2%", "top:4.2%", "z-index:4",
      "display:flex", "align-items:center", "gap:7px", "padding:9px 12px",
      "border:1px solid rgba(113,239,255,.52)", "border-radius:10px",
      "background:rgba(9,14,26,.84)", "color:#71efff",
      "font:bold 11px monospace", "letter-spacing:.10em", "cursor:pointer",
      "box-shadow:0 0 14px rgba(103,239,255,.12)", "pointer-events:auto"
    ].join(";");

    const achievementsBtn = document.createElement("button");
    achievementsBtn.id = "gp-achievements-action";
    achievementsBtn.classList.add("gp-corner-action");
    achievementsBtn.type = "button";
    achievementsBtn.setAttribute("aria-label", "Achievements");
    achievementsBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg><span>ACHIEVEMENTS</span>';
    achievementsBtn.style.cssText = [
      "position:absolute", "right:3.2%", "top:calc(4.2% + 46px)", "z-index:4", "box-sizing:border-box", "width:calc(9% + 89px)", "justify-content:center",
      "display:flex", "align-items:center", "gap:7px", "padding:9px 12px",
      "border:1px solid rgba(255,209,102,.52)", "border-radius:10px",
      "background:rgba(9,14,26,.84)", "color:#ffd166",
      "font:bold 11px monospace", "letter-spacing:.10em", "cursor:pointer",
      "box-shadow:0 0 14px rgba(255,209,102,.12)", "pointer-events:auto"
    ].join(";");

    // Hosted inside the Glitchcade: give the main menu a way back out to the arcade floor.
    const onExit = typeof options.onExit === "function" ? options.onExit : null;
    let exitBtn = null;
    if (onExit) {
      exitBtn = document.createElement("button");
      exitBtn.id = "gp-exit-action";
      exitBtn.classList.add("gp-corner-action");
      exitBtn.type = "button";
      exitBtn.setAttribute("aria-label", "Exit to arcade");
      exitBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 6l-6 6 6 6"/><path d="M21 4v16"/></svg><span>EXIT TO ARCADE</span>';
      exitBtn.style.cssText = [
        "position:absolute", "left:3.2%", "top:4.2%", "z-index:4",
        "display:flex", "align-items:center", "gap:7px", "padding:9px 12px",
        "border:1px solid rgba(255,88,217,.52)", "border-radius:10px",
        "background:rgba(9,14,26,.84)", "color:#ff58d9",
        "font:bold 11px monospace", "letter-spacing:.10em", "cursor:pointer",
        "box-shadow:0 0 14px rgba(255,88,217,.12)", "pointer-events:auto"
      ].join(";");
    }

    mainMenuImg.style.zIndex = "1";
    playBtn.style.zIndex = "3";
    settingsBtn.style.zIndex = "3";
    mainMenu.appendChild(mainMenuImg);
    mainMenu.appendChild(glitchLayer);
    mainMenu.appendChild(playBtn);
    mainMenu.appendChild(settingsBtn);
    mainMenu.appendChild(statsBtn);
    mainMenu.appendChild(achievementsBtn);
    mainMenu.appendChild(storeBtn);
    if (exitBtn) mainMenu.appendChild(exitBtn);
    overlay.appendChild(mainMenu);
    overlay.appendChild(settingsPanel);
    overlay.appendChild(storePanel);
    overlay.appendChild(statsPanel);
    overlay.appendChild(achievementsPanel);
    overlay.appendChild(achievementToast);

    // ── Game Center save (the iPhone app, glitchpong-cloud.js) ───────────
    // A card over the main menu when this iPhone and Game Center hold different
    // saves and the player has to pick one, and while a restored save loads.
    const cloud = GLITCH_STANDALONE && window.GlitchCloud ? window.GlitchCloud : null;
    const cloudCard = document.createElement("div");
    cloudCard.id = "gp-cloud-card";
    cloudCard.classList.add("gp-mobile-panel");
    cloudCard.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483649;width:min(540px,88vw);max-height:calc(100vh - 28px);box-sizing:border-box;overflow-y:auto;padding:20px 22px;border:1px solid rgba(255,209,102,.45);border-radius:20px;background:linear-gradient(180deg,rgba(8,15,28,.98),rgba(5,9,18,.98));box-shadow:0 0 40px rgba(255,209,102,.10);color:#eafcff;font:12px/1.6 monospace;pointer-events:auto;display:none;";
    overlay.appendChild(cloudCard);
    let cloudCardLater = false;   // DECIDE LATER: stay out of the way until the saves change again
    let cloudCardShown = "";
    const cloudSaveLine = (sm) => (sm
      ? `LEVEL ${sm.level}  ·  ${sm.wins} WINS / ${sm.matches} MATCHES  ·  ${sm.coins} COINS  ·  ${sm.achievements} ACHIEVEMENTS`
      : "NO PROGRESS YET");
    const cloudButton = (id, label, color) => `<button type="button" id="${id}" style="flex:1;min-width:150px;padding:11px 12px;border-radius:10px;border:1px solid ${color}88;background:${color}14;color:${color};font:bold 12px monospace;letter-spacing:.08em;cursor:pointer;">${label}</button>`;

    function syncCloudCard() {
      if (!cloud) return;
      const st = cloud.status();
      if (st.phase !== "conflict") cloudCardLater = false;
      const show = currentScreen === "main" && (st.phase === "restoring" || (st.phase === "conflict" && !cloudCardLater));
      cloudCard.style.display = show ? "block" : "none";
      const shown = show ? st.phase + "|" + cloudSaveLine(st.device) + "|" + cloudSaveLine(st.cloud) : "";
      if (shown === cloudCardShown) return;
      cloudCardShown = shown;
      if (!show) { cloudCard.innerHTML = ""; return; }
      if (st.phase === "restoring") {
        cloudCard.innerHTML = `<div style="text-align:center;font:bold 13px monospace;letter-spacing:.12em;color:#ffd166;">GAME CENTER</div>
          <div style="text-align:center;margin-top:6px;color:rgba(235,245,255,.8);">Restoring your progress…</div>`;
        return;
      }
      cloudCard.innerHTML = `
        <div style="font:bold 13px monospace;letter-spacing:.12em;color:#ffd166;">GAME CENTER: TWO SAVES</div>
        <div style="margin-top:6px;color:rgba(235,245,255,.8);">This iPhone and your Game Center account hold different progress. Choose the one to keep. The other is replaced.</div>
        <div style="margin-top:10px;font:bold 10px monospace;letter-spacing:.1em;color:#71efff;">THIS IPHONE</div>
        <div id="gp-cloud-card-device" style="font:11px/1.5 monospace;color:rgba(235,245,255,.85);"></div>
        <div style="margin-top:8px;font:bold 10px monospace;letter-spacing:.1em;color:#ffd166;">GAME CENTER</div>
        <div id="gp-cloud-card-cloud" style="font:11px/1.5 monospace;color:rgba(235,245,255,.85);"></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">${cloudButton("gp-cloud-card-keep", "KEEP THIS IPHONE'S", "#71efff")}${cloudButton("gp-cloud-card-use", "USE GAME CENTER'S", "#ffd166")}${cloudButton("gp-cloud-card-later", "DECIDE LATER", "#9fb4c6")}</div>`;
      cloudCard.querySelector("#gp-cloud-card-device").textContent = cloudSaveLine(st.device);
      cloudCard.querySelector("#gp-cloud-card-cloud").textContent = cloudSaveLine(st.cloud);
      cloudCard.querySelector("#gp-cloud-card-keep").addEventListener("click", () => cloud.keepDevice());
      cloudCard.querySelector("#gp-cloud-card-use").addEventListener("click", () => cloud.useCloud());
      cloudCard.querySelector("#gp-cloud-card-later").addEventListener("click", () => { cloudCardLater = true; syncCloudCard(); });
    }

    if (cloud) {
      addListener(window, "glitchpong:cloud", () => { syncCloudCard(); renderCloudBox(); });
      // Restoring a save reloads the game, so it only happens on the main menu.
      cloud.attach({ isIdle: () => currentScreen === "main" });
    }

    const multiplayerPanel = document.createElement("div");
    const joinPanel = document.createElement("div");
    const onlineLobbyPanel = document.createElement("div");
    multiplayerPanel.id = "gp-multiplayer-panel";
    joinPanel.id = "gp-join-panel";
    onlineLobbyPanel.id = "gp-online-lobby-panel";
    [multiplayerPanel, joinPanel, onlineLobbyPanel].forEach(panel => panel.classList.add("gp-mobile-panel", "gp-online-panel"));
    const onlinePanelStyle = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483648;width:min(530px,90vw);padding:28px;border:1px solid rgba(103,239,255,.30);border-radius:24px;background:linear-gradient(180deg,rgba(5,13,24,.98),rgba(8,5,18,.98));box-shadow:0 0 42px rgba(103,239,255,.13),0 0 80px rgba(255,79,216,.09);color:#eafcff;font:14px/1.5 monospace;pointer-events:auto;display:none;";
    [multiplayerPanel, joinPanel, onlineLobbyPanel].forEach(panel => { panel.style.cssText = onlinePanelStyle; overlay.appendChild(panel); });

    multiplayerPanel.innerHTML = `
      <div style="text-align:center;font:bold 25px monospace;letter-spacing:.14em;color:#71efff;text-shadow:0 0 18px rgba(113,239,255,.24);">${isMobileDevice ? "MULTIPLAYER" : "PLAYER 2"}</div>
      <div style="text-align:center;margin:5px 0 20px;font:11px monospace;color:#8aa9bd;letter-spacing:.08em;">MULTIPLAYER PROTOCOL</div>
      <label style="display:block;font:10px monospace;color:#8aa9bd;margin-bottom:6px;">HOST NICKNAME</label>
      <input id="gp-host-name" maxlength="20" value="Host" style="box-sizing:border-box;width:100%;padding:11px 12px;margin-bottom:14px;border:1px solid rgba(103,239,255,.26);border-radius:9px;background:#070c17;color:#eafcff;font:14px monospace;outline:none;" />
      <div class="gp-online-actions" style="display:grid;gap:10px;">
        <button data-online-action="local" style="padding:13px;border:1px solid rgba(255,209,102,.42);border-radius:10px;background:rgba(255,209,102,.07);color:#ffe1a0;font:bold 14px monospace;cursor:pointer;">LOCAL GAME <span style="font-size:10px;color:#bda96c;">// ${isMobileDevice ? "SHARED SCREEN" : "SHARED KEYBOARD"}</span></button>
        <button data-online-action="host" style="padding:13px;border:1px solid rgba(103,239,255,.42);border-radius:10px;background:rgba(103,239,255,.08);color:#8ff5ff;font:bold 14px monospace;cursor:pointer;">HOST A GAME <span style="font-size:10px;color:#6caab0;">// CREATE JOIN CODE</span></button>
        <button data-online-action="join" style="padding:13px;border:1px solid rgba(255,79,216,.42);border-radius:10px;background:rgba(255,79,216,.08);color:#ff9de3;font:bold 14px monospace;cursor:pointer;">JOIN GAME <span style="font-size:10px;color:#b86d9f;">// ENTER CODE</span></button>
        <button data-online-action="resume" style="padding:10px;border:1px solid rgba(177,140,255,.35);border-radius:10px;background:rgba(177,140,255,.06);color:#cfb9ff;font:bold 11px monospace;cursor:pointer;">RESUME LAST SESSION</button>
        <button data-online-action="back" style="padding:10px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(255,255,255,.03);color:#9ab2c4;font:bold 12px monospace;cursor:pointer;">← BACK</button>
      </div>
      <div id="gp-online-error" style="min-height:18px;margin-top:12px;text-align:center;color:#ff8fab;font:11px monospace;"></div>`;

    joinPanel.innerHTML = `
      <div style="text-align:center;font:bold 24px monospace;letter-spacing:.14em;color:#ff8fab;text-shadow:0 0 18px rgba(255,79,216,.22);">JOIN GAME</div>
      <div style="margin:16px 0 8px;font:10px monospace;color:#8aa9bd;">6-DIGIT JOIN CODE</div>
      <input id="gp-join-code" inputmode="numeric" maxlength="6" placeholder="000000" style="box-sizing:border-box;width:100%;padding:13px;text-align:center;letter-spacing:.24em;border:1px solid rgba(255,79,216,.4);border-radius:10px;background:#080912;color:#fff;font:bold 22px monospace;outline:none;" />
      <div style="margin:14px 0 8px;font:10px monospace;color:#8aa9bd;">NICKNAME</div>
      <input id="gp-join-name" maxlength="20" value="Player" style="box-sizing:border-box;width:100%;padding:11px 12px;border:1px solid rgba(103,239,255,.26);border-radius:9px;background:#070c17;color:#eafcff;font:14px monospace;outline:none;" />
      <div class="gp-online-button-row" style="display:flex;gap:10px;margin-top:18px;"><button data-join-submit style="flex:1;padding:12px;border:1px solid rgba(255,79,216,.45);border-radius:10px;background:rgba(255,79,216,.10);color:#ffb1e8;font:bold 13px monospace;cursor:pointer;">CONNECT</button><button data-join-back style="padding:12px 18px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(255,255,255,.03);color:#9ab2c4;font:bold 12px monospace;cursor:pointer;">BACK</button></div>
      <div id="gp-join-error" style="min-height:18px;margin-top:12px;text-align:center;color:#ff8fab;font:11px monospace;"></div>`;

    onlineLobbyPanel.innerHTML = `<div id="gp-lobby-content"></div>`;

    function showOnlineError(message) {
      const text = String(message || "");
      [multiplayerPanel.querySelector("#gp-online-error"), joinPanel.querySelector("#gp-join-error")].forEach(node => { if (node) node.textContent = text; });
      const status = onlineLobbyPanel.querySelector("#gp-lobby-status"); if (status) status.textContent = text;
    }

    // Your title and nameplate, as shown to an online opponent. They come from
    // the Player 1 locker whichever side of the court you end up on.
    function myOnlineCard() {
      return typeof GlitchCosmetics !== "undefined" ? GlitchCosmetics.card("blue", GlitchProgression.data) : undefined;
    }

    // Draws each lobby player's nameplate and title into their box.
    function drawLobbyPlates(lobby) {
      if (typeof GlitchCosmetics === "undefined") return;
      onlineLobbyPanel.querySelectorAll("canvas[data-lobby-plate]").forEach(el => {
        const side = el.getAttribute("data-lobby-plate");
        const player = lobby.players.find(item => item.side === side);
        if (!player) return;
        const card = GlitchCosmetics.cleanCard(player.card);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cw = el.clientWidth || 200, ch = el.clientHeight || 46;
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
        const pctx = el.getContext("2d");
        pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        pctx.clearRect(0, 0, cw, ch);
        const title = GlitchCosmetics.titleText(card.title);
        GlitchCosmetics.drawNameplate(pctx, card.plate, cw / 2, title ? 3 : 9, {
          name: player.nickname, title, rgb: ownerRgb(side === "left" ? "blue" : "red"),
          align: "center", t: performance.now() / 1000
        });
      });
    }

    function refreshOnlineLobby(lobby) {
      const rules = window.GlitchP2P && window.GlitchP2P.clean;
      lobby = rules ? rules.lobby(lobby) : lobby;
      if (!lobby || !Array.isArray(lobby.players)) return;
      const host = onlineState.session && onlineState.session.side === "left";
      const hasOpponent = lobby.players.length === 2 && lobby.players.every(player => player.connected);
      onlineLobbyPanel.querySelector("#gp-lobby-content").innerHTML = `
        <div style="text-align:center;font:bold 23px monospace;letter-spacing:.12em;color:#71efff;">ONLINE LOBBY</div>
        <div style="text-align:center;margin:6px 0;font:10px monospace;color:#8aa9bd;">${lobby.joinLocked ? "LOBBY LOCKED" : "WAITING FOR OPPONENT"}</div>
        <div style="margin:18px auto;padding:12px;border:1px solid rgba(255,209,102,.52);border-radius:12px;background:rgba(255,209,102,.07);text-align:center;">
          <div style="font:10px monospace;color:#d4b96d;letter-spacing:.12em;">JOIN CODE</div><div style="font:bold 34px monospace;letter-spacing:.20em;color:#ffe39a;text-shadow:0 0 18px rgba(255,209,102,.45);">${escapeHtml(lobby.code)}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">${["left","right"].map(side => { const player = lobby.players.find(item => item.side === side); const color = side === "left" ? "#71efff" : "#ff8fab"; return `<div style="padding:12px;border:1px solid ${color}55;border-radius:11px;background:${color}12;text-align:center;"><div style="font:10px monospace;color:${color};">${side.toUpperCase()} PLAYER</div>${player ? `<canvas data-lobby-plate="${side}" role="img" aria-label="${escapeHtml(player.nickname)}" style="display:block;width:100%;height:46px;margin-top:5px;"></canvas>` : `<div style="margin-top:5px;font:bold 14px monospace;color:#eafcff;">WAITING...</div>`}<div style="margin-top:3px;font:9px monospace;color:${player && player.connected ? "#8ff5b1" : "#ffb0ba"};">${player && player.connected ? "CONNECTED" : "OFFLINE"}</div></div>`; }).join("")}</div>
        <div id="gp-lobby-status" style="min-height:18px;margin:13px 0 4px;text-align:center;color:#ffb1c5;font:10px monospace;">${hasOpponent ? "OPPONENT CONNECTED // HOST MAY START" : "WAITING FOR OPPONENT..."}</div>
        ${host && onlineState.session.p2p ? `<div style="margin:0 0 6px;text-align:center;color:#8aa9bd;font:10px monospace;letter-spacing:.04em;">${GLITCH_STANDALONE ? "YOUR PHONE IS RUNNING THIS GAME // KEEP THE APP OPEN AND THE SCREEN ON" : "YOUR BROWSER IS RUNNING THIS GAME // KEEP THIS TAB OPEN AND IN FRONT"}</div>` : ""}
        <div class="gp-online-button-row" style="display:flex;gap:9px;margin-top:10px;">${host ? `<button data-lobby-start ${hasOpponent ? "" : "disabled"} style="flex:1;padding:12px;border:1px solid rgba(103,239,255,.50);border-radius:10px;background:rgba(103,239,255,.10);color:#8ff5ff;font:bold 12px monospace;cursor:${hasOpponent ? "pointer" : "not-allowed"};opacity:${hasOpponent ? 1 : .4};">START MATCH</button><button data-lobby-lock style="padding:12px;border:1px solid rgba(255,209,102,.42);border-radius:10px;background:rgba(255,209,102,.07);color:#ffe1a0;font:bold 11px monospace;cursor:pointer;">LOCK</button>` : ""}<button data-lobby-back style="padding:12px 17px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(255,255,255,.03);color:#9ab2c4;font:bold 11px monospace;cursor:pointer;">BACK</button></div>`;
      drawLobbyPlates(lobby);
      const start = onlineLobbyPanel.querySelector("[data-lobby-start]"); if (start) start.addEventListener("click", () => onlineState.socket.emit("host:start"));
      const lock = onlineLobbyPanel.querySelector("[data-lobby-lock]"); if (lock) lock.addEventListener("click", () => onlineState.socket.emit("host:lock"));
      onlineLobbyPanel.querySelector("[data-lobby-back]").addEventListener("click", () => { disconnectOnline(); showModeMenu(); });
    }

    function showOnlineLobby(lobby) { currentScreen = "online-lobby"; refreshOnlineLobby(lobby); syncUiForScreen(); }

    // A lobby is asked for over the network and the answer can take seconds. If
    // the player has gone somewhere else by then (even into a match), the game
    // is hung up on rather than pulling them out of what they are doing.
    function adoptOnlineSession(response, askedFrom) {
      if (currentScreen !== askedFrom) {
        // (Unless they are in another online game already: then this one is just dropped.)
        if (!onlineState.socket) { try { connectOnline(response); } catch (error) {} disconnectOnline(); }
        return;
      }
      connectOnline(response);
      showOnlineLobby(response.lobbyState);
    }

    multiplayerPanel.querySelectorAll("[data-online-action]").forEach(button => button.addEventListener("click", async () => {
      const action = button.getAttribute("data-online-action");
      if (action === "local") { pendingTwoPlayer = true; showArenaMenu(); return; }
      if (action === "join") { currentScreen = "online-join"; syncUiForScreen(); return; }
      if (action === "back") { showModeMenu(); return; }
      try {
        if (action === "resume") {
          const saved = JSON.parse(localStorage.getItem("glitchPongResume") || "null");
          if (!saved) throw new Error("No resumable session found on this device.");
          showOnlineError("RESTORING SESSION...");
          const response = await onlineApi("/api/rejoin", saved); adoptOnlineSession(response, "multiplayer"); return;
        }
        showOnlineError("CREATING LOBBY..."); const response = await onlineApi("/api/sessions", { nickname: multiplayerPanel.querySelector("#gp-host-name").value, card: myOnlineCard() }); adoptOnlineSession(response, "multiplayer");
      } catch (error) { showOnlineError(error.message); }
    }));
    joinPanel.querySelector("[data-join-back]").addEventListener("click", () => { currentScreen = "multiplayer"; syncUiForScreen(); });
    joinPanel.querySelector("[data-join-submit]").addEventListener("click", async () => {
      try { const response = await onlineApi("/api/join", { code: joinPanel.querySelector("#gp-join-code").value.trim(), nickname: joinPanel.querySelector("#gp-join-name").value, card: myOnlineCard() }); adoptOnlineSession(response, "online-join"); } catch (error) { showOnlineError(error.message); }
    });

    // ── CUSTOM MATCH PANEL ──────────────────────────────────────────────────
    // Pick what the ball can do and how glitchy the arena gets. Settings persist.
    const customPanel = document.createElement("div");
    customPanel.id = "gp-custom-panel";
    customPanel.classList.add("gp-mobile-panel");
    customPanel.style.cssText = [
      "position:absolute", "left:50%", "top:50%", "transform:translate(-50%,-50%)",
      "z-index:2147483648", "width:min(820px,96vw)", "max-height:calc(100vh - 24px)",
      "box-sizing:border-box", "overflow-y:auto", "padding:24px 24px 20px",
      "border:1px solid rgba(255,209,102,0.32)", "border-radius:24px",
      "background:linear-gradient(180deg,rgba(14,11,24,0.98),rgba(6,8,18,0.98))",
      "box-shadow:0 0 40px rgba(255,209,102,0.12),0 0 70px rgba(255,79,216,0.08)",
      "color:#eafcff", "font:13px/1.45 monospace", "pointer-events:auto", "display:none"
    ].join(";");
    overlay.appendChild(customPanel);

    const CUSTOM_CHOICES = {
      winScore:   [[3, "3"], [5, "5"], [7, "7"], [11, "11"]],
      startSpeed: [[4, "SLOW"], [6, "NORMAL"], [8, "FAST"], [10, "BLAZING"]],
      speedGain:  [[0, "NONE"], [0.5, "LOW"], [1, "NORMAL"], [1.8, "HIGH"]],
      maxSpeed:   [[14, "CHILL"], [20, "QUICK"], [24, "NORMAL"], [28, "INSANE"], [0, "NO LIMIT"]],
      ballSize:   [[0.7, "SMALL"], [1, "NORMAL"], [1.5, "LARGE"]],
      heatRate:   [[0, "OFF"], [0.5, "SLOW"], [1, "NORMAL"], [1.8, "FAST"]],
      powerups:   [["off", "OFF"], ["normal", "NORMAL"], ["frequent", "FREQUENT"]],
      fx:         [[0, "OFF"], [0.5, "LOW"], [1, "NORMAL"], [1.6, "MAX"]]
    };
    const CUSTOM_TOGGLES = {
      teleport: "TELEPORT", jukes: "JUKES", pulses: "SPEED PULSES", decoys: "DECOYS", sentience: "SENTIENCE",
      glitchWalls: "GLITCH WALLS", boss: "THE EYE (BOSS)", ownGoal: "OWN-GOAL PENALTY"
    };
    const CUSTOM_HINTS = {
      teleport: "Blinks to a random spot, sometimes reversing",
      jukes: "Fakes a sudden vertical direction change",
      pulses: "Short bursts of speed or slow-motion",
      decoys: "Afterimage balls appear at high Heat",
      sentience: "Helps the losing side, gets tired in long rallies, remembers where you missed",
      glitchWalls: "Blocks that spawn mid-court as Heat rises and bounce the ball",
      boss: "At max Heat the Eye fires six shots; a miss gives your opponent 2 points",
      ownGoal: "Your own colour getting past you scores 2 for the opponent (3 at Critical Heat). A glitch that sends the ball back turns it neutral (1 point)"
    };

    function matchingPreset() {
      return Object.keys(CUSTOM_PRESETS).find((name) => {
        const target = Object.assign({}, STANDARD_RULES, CUSTOM_PRESETS[name]);
        return Object.keys(target).every((k) => k === "winScore" || k === "ballSize" || target[k] === customRules[k]);
      }) || null;
    }

    function buildCustomPanel() {
      const preset = matchingPreset();
      const seg = (key, label) => `
        <div class="gp-custom-row" style="display:grid;grid-template-columns:150px 1fr;align-items:center;gap:10px;margin:7px 0;">
          <div style="color:#a9bccc;font-size:11px;letter-spacing:.08em;">${label}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">${CUSTOM_CHOICES[key].map(([value, text]) => {
            const on = customRules[key] === value;
            return `<button type="button" data-custom-set="${key}" data-value="${value}" aria-pressed="${on}" style="flex:1;min-width:64px;min-height:34px;padding:6px 8px;border-radius:9px;border:1px solid ${on ? "rgba(255,209,102,.85)" : "rgba(255,255,255,.14)"};background:${on ? "rgba(255,209,102,.16)" : "rgba(255,255,255,.03)"};color:${on ? "#ffe39a" : "#9fb4c6"};font:bold 11px monospace;letter-spacing:.06em;cursor:pointer;">${text}</button>`;
          }).join("")}</div>
        </div>`;
      const toggle = (key) => {
        const on = !!customRules[key];
        return `<button type="button" data-custom-toggle="${key}" aria-pressed="${on}" title="${CUSTOM_HINTS[key]}" style="min-height:52px;padding:7px 9px;border-radius:11px;border:1px solid ${on ? "rgba(103,239,255,.7)" : "rgba(255,255,255,.12)"};background:${on ? "rgba(103,239,255,.10)" : "rgba(255,255,255,.02)"};color:${on ? "#8ff5ff" : "#6f8597"};text-align:left;cursor:pointer;">
          <div style="font:bold 11px monospace;letter-spacing:.08em;">${on ? "■" : "□"} ${CUSTOM_TOGGLES[key]}</div>
          <div style="font:10px/1.3 monospace;color:${on ? "#7fa7b4" : "#55687a"};margin-top:2px;">${CUSTOM_HINTS[key]}</div>
        </button>`;
      };
      const section = (title, color) => `<div style="margin:16px 0 6px;font:bold 12px monospace;letter-spacing:.18em;color:${color};border-bottom:1px solid ${color}33;padding-bottom:4px;">${title}</div>`;
      customPanel.innerHTML = `
        <div style="text-align:center;font:bold 25px/1.1 monospace;letter-spacing:.16em;color:#ffd166;text-shadow:0 0 20px rgba(255,209,102,.25);">CUSTOM MATCH</div>
        <div style="text-align:center;margin:5px 0 14px;font:11px monospace;color:#8a8070;letter-spacing:.08em;">BUILD YOUR OWN GLITCH // PRACTICE: NO COINS OR XP</div>

        ${section("GLITCH LEVEL", "#ff8fdb")}
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">${[["clean", "CLEAN", "Plain pong. No glitches."], ["mild", "MILD", "A little chaos, no boss."], ["standard", "STANDARD", "Glitch Pong as designed."], ["chaos", "CHAOS", "Faster, hotter, louder."]].map(([id, name, desc]) => {
          const on = preset === id;
          return `<button type="button" data-custom-preset="${id}" aria-pressed="${on}" style="min-height:58px;padding:8px;border-radius:12px;border:1px solid ${on ? "rgba(255,79,216,.85)" : "rgba(255,255,255,.14)"};background:${on ? "rgba(255,79,216,.14)" : "rgba(255,255,255,.03)"};color:${on ? "#ffc4f0" : "#a99bb3"};cursor:pointer;"><div style="font:bold 13px monospace;letter-spacing:.1em;">${name}</div><div style="font:10px monospace;opacity:.8;margin-top:3px;">${desc}</div></button>`;
        }).join("")}</div>
        <div style="text-align:center;margin-top:6px;font:10px monospace;color:#6f6680;">${preset ? "PRESET: " + preset.toUpperCase() : "CUSTOMISED — tweak anything below"}</div>

        ${section("MATCH", "#ffd166")}
        <div class="gp-custom-row" style="display:grid;grid-template-columns:150px 1fr;align-items:center;gap:10px;margin:7px 0;">
          <div style="color:#a9bccc;font-size:11px;letter-spacing:.08em;">OPPONENT</div>
          <div style="display:flex;gap:6px;">${[["ai", "VS AI"], ["local", isMobileDevice ? "LOCAL 2P" : "LOCAL 2P (SHARED KEYS)"]].map(([value, text]) => {
            const on = customOpponent === value;
            return `<button type="button" data-custom-opponent="${value}" aria-pressed="${on}" style="flex:1;min-height:34px;padding:6px 8px;border-radius:9px;border:1px solid ${on ? "rgba(255,209,102,.85)" : "rgba(255,255,255,.14)"};background:${on ? "rgba(255,209,102,.16)" : "rgba(255,255,255,.03)"};color:${on ? "#ffe39a" : "#9fb4c6"};font:bold 11px monospace;cursor:pointer;">${text}</button>`;
          }).join("")}</div>
        </div>
        ${seg("winScore", "POINTS TO WIN")}

        ${section("THE BALL", "#71efff")}
        ${seg("startSpeed", "SERVE SPEED")}
        ${seg("speedGain", "SPEED-UP PER HIT")}
        ${seg("maxSpeed", "TOP SPEED")}
        ${seg("ballSize", "BALL SIZE")}
        <div class="gp-custom-toggles" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:7px;margin-top:8px;">${["teleport", "jukes", "pulses", "decoys", "sentience"].map(toggle).join("")}</div>

        ${section("THE GLITCH", "#ff8fab")}
        ${seg("heatRate", "HEAT BUILD-UP")}
        ${seg("powerups", "POWER-UPS")}
        ${seg("fx", "SCREEN GLITCH FX")}
        <div class="gp-custom-toggles" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:7px;margin-top:8px;">${["glitchWalls", "boss", "ownGoal"].map(toggle).join("")}</div>
        ${customRules.heatRate === 0 && (customRules.glitchWalls || customRules.boss) ? `<div style="margin-top:6px;font:10px monospace;color:#c9a35a;">Heat is off, so glitch walls and the Eye will never appear.</div>` : ""}

        <div class="gp-online-button-row gp-mobile-sticky-actions" style="display:flex;gap:10px;margin-top:18px;">
          <button type="button" data-custom-action="back" style="padding:12px 16px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(255,255,255,.03);color:#9ab2c4;font:bold 12px monospace;cursor:pointer;">← BACK</button>
          <button type="button" data-custom-action="reset" style="padding:12px 16px;border:1px solid rgba(177,140,255,.35);border-radius:10px;background:rgba(177,140,255,.06);color:#cfb9ff;font:bold 12px monospace;cursor:pointer;">RESET</button>
          <button type="button" data-custom-action="go" style="flex:1;padding:12px;border:1px solid rgba(255,209,102,.6);border-radius:10px;background:rgba(255,209,102,.12);color:#ffe39a;font:bold 14px monospace;letter-spacing:.1em;cursor:pointer;">CHOOSE ARENA →</button>
        </div>`;

      const save = () => { try { localStorage.setItem(CUSTOM_RULES_KEY, JSON.stringify(customRules)); } catch (e) {} };
      customPanel.querySelectorAll("[data-custom-set]").forEach((btn) => btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-custom-set");
        const choice = CUSTOM_CHOICES[key].find(([value]) => String(value) === btn.getAttribute("data-value"));
        customRules[key] = choice[0];
        save(); pongAudio.buttonHover(); buildCustomPanel();
      }));
      customPanel.querySelectorAll("[data-custom-toggle]").forEach((btn) => btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-custom-toggle");
        customRules[key] = !customRules[key];
        save(); pongAudio.buttonHover(); buildCustomPanel();
      }));
      customPanel.querySelectorAll("[data-custom-preset]").forEach((btn) => btn.addEventListener("click", () => {
        const keep = { winScore: customRules.winScore, ballSize: customRules.ballSize };
        customRules = Object.assign({}, STANDARD_RULES, CUSTOM_PRESETS[btn.getAttribute("data-custom-preset")], keep);
        save(); triggerMenuGlitch(); pongAudio.buttonHover(); buildCustomPanel();
      }));
      customPanel.querySelectorAll("[data-custom-opponent]").forEach((btn) => btn.addEventListener("click", () => {
        customOpponent = btn.getAttribute("data-custom-opponent");
        pongAudio.buttonHover(); buildCustomPanel();
      }));
      customPanel.querySelector('[data-custom-action="back"]').addEventListener("click", () => { triggerMenuGlitch(); showModeMenu(); });
      customPanel.querySelector('[data-custom-action="reset"]').addEventListener("click", () => {
        customRules = Object.assign({}, STANDARD_RULES);
        save(); triggerMenuGlitch(); buildCustomPanel();
      });
      customPanel.querySelector('[data-custom-action="go"]').addEventListener("click", () => {
        triggerMenuGlitch();
        customMatch = true;
        pendingTwoPlayer = customOpponent === "local";
        showArenaMenu();
      });
    }

    function showCustomMenu() {
      currentScreen = "custom";
      buildCustomPanel();
      syncUiForScreen();
      customPanel.scrollTop = 0;
    }

    // ── DIFFICULTY PANEL ────────────────────────────────────────────────────
    const difficultyPanel = document.createElement("div");
    difficultyPanel.id = "gp-difficulty-panel";
    difficultyPanel.classList.add("gp-mobile-panel");
    difficultyPanel.style.cssText = [
      "position:absolute",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:2147483648",
      "width:min(760px,94vw)",
      "max-height:calc(100vh - 28px)",
      "box-sizing:border-box",
      "overflow-y:auto",
      "padding:28px 26px 24px",
      "border:1px solid rgba(103,239,255,0.28)",
      "border-radius:24px",
      "background:linear-gradient(180deg,rgba(8,15,28,0.97),rgba(5,9,18,0.97))",
      "box-shadow:0 0 40px rgba(103,239,255,0.13),0 0 70px rgba(255,79,216,0.08)",
      "color:#eafcff",
      "font:15px/1.5 monospace",
      "pointer-events:auto",
      "display:none"
    ].join(";");

    difficultyPanel.innerHTML = `
      <div class="gp-difficulty-title" style="text-align:center;font:bold 26px/1.1 monospace;letter-spacing:.16em;color:#71efff;margin-bottom:6px;text-shadow:0 0 20px rgba(113,239,255,.2);">SELECT DIFFICULTY</div>
      <div id="gp-difficulty-mode-label" style="text-align:center;font:12px monospace;color:#5a7a8a;letter-spacing:.1em;margin-bottom:22px;">1P VS AI</div>
      <div class="gp-difficulty-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:22px;">

        <button type="button" data-diff="easy" style="
          background:rgba(60,220,120,0.07);
          border:1px solid rgba(60,220,120,0.35);
          border-radius:16px;
          padding:18px 10px 16px;
          cursor:pointer;
          color:#eafcff;
          font:14px monospace;
          text-align:center;
          transition:background .15s,box-shadow .15s;
          pointer-events:auto;
        ">
          <div style="font:bold 22px/1 monospace;letter-spacing:.1em;color:#3ddc84;margin-bottom:10px;text-shadow:0 0 14px rgba(61,220,132,.3);">EASY</div>
          <div style="font-size:11px;line-height:1.6;color:#8fbfa0;">
            Beginner reactions<br>
            Rare panic dashes<br>
            Tries to correct misreads
          </div>
        </button>

        <button type="button" data-diff="medium" style="
          background:rgba(255,209,102,0.07);
          border:1px solid rgba(255,209,102,0.38);
          border-radius:16px;
          padding:18px 10px 16px;
          cursor:pointer;
          color:#eafcff;
          font:14px monospace;
          text-align:center;
          transition:background .15s,box-shadow .15s;
          pointer-events:auto;
        ">
          <div style="font:bold 22px/1 monospace;letter-spacing:.1em;color:#ffd166;margin-bottom:10px;text-shadow:0 0 14px rgba(255,209,102,.3);">MEDIUM</div>
          <div style="font-size:11px;line-height:1.6;color:#b8a87a;">
            Experienced tracking<br>
            Selective dash use<br>
            Occasional mistakes
          </div>
        </button>

        <button type="button" data-diff="hard" style="
          background:rgba(255,79,137,0.07);
          border:1px solid rgba(255,79,137,0.35);
          border-radius:16px;
          padding:18px 10px 16px;
          cursor:pointer;
          color:#eafcff;
          font:14px monospace;
          text-align:center;
          transition:background .15s,box-shadow .15s;
          pointer-events:auto;
        ">
          <div style="font:bold 22px/1 monospace;letter-spacing:.1em;color:#ff4f89;margin-bottom:10px;text-shadow:0 0 14px rgba(255,79,137,.3);">HARD</div>
          <div style="font-size:11px;line-height:1.6;color:#bf8898;">
            Strategic prediction<br>
            Confident dash control<br>
            Rare human errors
          </div>
        </button>

      </div>
      <div class="gp-ai-toggle-row" style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:-10px;margin-bottom:18px;">
        <button type="button" data-ai-vs-ai aria-pressed="false" style="grid-column:1;padding:10px 12px;border:1px solid rgba(113,239,255,.34);border-radius:12px;background:rgba(103,239,255,.055);color:#a8f5ff;font:11px/1.35 monospace;letter-spacing:.06em;cursor:pointer;pointer-events:auto;transition:background .15s,box-shadow .15s,border-color .15s;">
          <span style="display:block;font:bold 12px monospace;letter-spacing:.1em;">AI VS AI</span>
          <span data-ai-vs-ai-status style="display:block;margin-top:3px;color:#668e9f;font-size:9px;">OFF // 1P VS AI</span>
        </button>
      </div>
      <div class="gp-mobile-sticky-actions" style="text-align:center;">
        <button type="button" data-diff="back" style="
          padding:10px 28px;
          border-radius:12px;
          border:1px solid rgba(103,239,255,0.22);
          background:rgba(9,18,34,0.88);
          color:#8fb8cc;
          font:13px monospace;
          letter-spacing:.1em;
          cursor:pointer;
          pointer-events:auto;
        ">← BACK</button>
      </div>
    `;
    overlay.appendChild(difficultyPanel);

    const aiVsAiToggle = difficultyPanel.querySelector("[data-ai-vs-ai]");
    const aiVsAiStatus = difficultyPanel.querySelector("[data-ai-vs-ai-status]");
    const difficultyModeLabel = difficultyPanel.querySelector("#gp-difficulty-mode-label");
    function refreshAiVsAiToggle() {
      const on = aiVsAiMode;
      aiVsAiToggle.setAttribute("aria-pressed", String(on));
      aiVsAiToggle.style.borderColor = on ? "rgba(103,239,255,.82)" : "rgba(113,239,255,.34)";
      aiVsAiToggle.style.background = on ? "rgba(103,239,255,.16)" : "rgba(103,239,255,.055)";
      aiVsAiToggle.style.boxShadow = on ? "0 0 20px rgba(103,239,255,.22)" : "none";
      aiVsAiStatus.textContent = on ? "ON // BOTH PADDLES AI" : "OFF // 1P VS AI";
      aiVsAiStatus.style.color = on ? "#71efff" : "#668e9f";
      difficultyModeLabel.textContent = on ? "AI VS AI // SELECT A SHARED DIFFICULTY" : "1P VS AI";
    }
    aiVsAiToggle.addEventListener("click", () => {
      pongAudio.primeFromGesture();
      pongAudio.buttonHover();
      aiVsAiMode = !aiVsAiMode;
      refreshAiVsAiToggle();
      triggerMenuGlitch();
    });
    refreshAiVsAiToggle();

    // Hover glow for difficulty cards
    difficultyPanel.querySelectorAll("button[data-diff]").forEach(btn => {
      const diff = btn.getAttribute("data-diff");
      const glowColor = diff === "easy" ? "rgba(61,220,132,.18)" : diff === "medium" ? "rgba(255,209,102,.18)" : diff === "hard" ? "rgba(255,79,137,.18)" : "transparent";
      btn.addEventListener("mouseenter", () => { if(diff !== "back") btn.style.boxShadow = `0 0 22px ${glowColor}`; });
      btn.addEventListener("mouseleave", () => { btn.style.boxShadow = ""; });
      btn.addEventListener("pointerdown", () => { pongAudio.primeFromGesture(); pongAudio.buttonHover(); triggerMenuGlitch(); });
      btn.addEventListener("click", () => {
        if (diff === "back") { showArenaMenu(); return; }
        aiDifficulty = diff;
        beginMode(false);
      });
    });
    // ── END DIFFICULTY PANEL ────────────────────────────────────────────────

    const bars = [];
    for (let i = 0; i < 3; i++) {
      const bar = document.createElement("div");
      bar.style.cssText = [
        "position:absolute",
        "left:-15%",
        "top:" + (18 + i * 22) + "%",
        "width:130%",
        "height:" + (6 + i * 2) + "px",
        "background:linear-gradient(90deg, transparent, rgba(103,239,255,0.28), rgba(255,79,216,0.24), transparent)",
        "opacity:0",
        "pointer-events:none",
        "filter:blur(1px)"
      ].join(";");
      modeMenu.appendChild(bar);
      bars.push(bar);
    }

    const rgbGhost = document.createElement("div");
    rgbGhost.style.cssText = [
      "position:absolute",
      "inset:0",
      "background:url('" + PONG_MENU_SRC + "') center/100% 100% no-repeat",
      "mix-blend-mode:screen",
      "opacity:0",
      "pointer-events:none"
    ].join(";");
    modeMenu.appendChild(rgbGhost);

    function triggerMenuGlitch() {
      modeMenu.style.filter = "drop-shadow(0 0 18px rgba(103,239,255,0.26))";
      rgbGhost.style.opacity = "0.18";
      rgbGhost.style.transform = "translateX(4px)";
      setTimeout(() => {
        rgbGhost.style.opacity = "0.12";
        rgbGhost.style.transform = "translateX(-4px)";
      }, 50);
      setTimeout(() => {
        rgbGhost.style.opacity = "0";
        rgbGhost.style.transform = "translateX(0)";
        modeMenu.style.filter = "none";
      }, 180);

      bars.forEach((bar, i) => {
        bar.style.transition = "none";
        bar.style.opacity = (0.75 - i * 0.15).toString();
        bar.style.transform = "translateX(-6%)";
        void bar.offsetWidth;
        bar.style.transition = "transform 190ms linear, opacity 220ms ease";
        bar.style.transform = "translateX(18%)";
        bar.style.opacity = "0";
      });
    }

    function scheduleAmbientMenuGlitch() {
      const t = 1200 + Math.floor(Math.random() * 1800);
      state.timers.push(setTimeout(() => {
        if (!modeSelected && currentScreen === "mode" && modeMenu.style.display !== "none") {
          triggerMenuGlitch();
          scheduleAmbientMenuGlitch();
        }
      }, t));
    }

    const player1Btn = document.createElement("button");
    player1Btn.type = "button";
    player1Btn.setAttribute("aria-label", isMobileDevice ? "Single Player" : "Player 1");
    player1Btn.setAttribute("data-mode-choice", "single-player");
    player1Btn.style.cssText = [
      "position:absolute",
      "left:35.2%",
      "top:56.4%",
      "width:30.2%",
      "height:12.6%",
      "background:transparent",
      "border:none",
      "cursor:pointer",
      "pointer-events:auto"
    ].join(";");

    const customBtn = document.createElement("button");
    customBtn.type = "button";
    customBtn.id = "gp-custom-action";
    customBtn.setAttribute("aria-label", "Custom match");
    customBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg><span>CUSTOM MATCH</span>';
    customBtn.style.cssText = [
      "position:absolute", "left:50%", "bottom:2.2%", "transform:translateX(-50%)", "z-index:4",
      "display:flex", "align-items:center", "gap:8px", "padding:8px 16px", "min-height:36px",
      "border:1px solid rgba(255,209,102,.6)", "border-radius:10px",
      "background:rgba(9,14,26,.88)", "color:#ffd166",
      "font:bold 11px monospace", "letter-spacing:.12em", "cursor:pointer",
      "box-shadow:0 0 14px rgba(255,209,102,.16)", "pointer-events:auto"
    ].join(";");

    // Esc goes back from here, but a phone has no Esc key: without this the only
    // ways off the mode menu were to start a match or a custom match.
    const modeBackBtn = document.createElement("button");
    modeBackBtn.type = "button";
    modeBackBtn.id = "gp-mode-back-action";
    modeBackBtn.classList.add("gp-corner-action");
    modeBackBtn.setAttribute("aria-label", "Back to main menu");
    modeBackBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg><span>BACK</span>';
    modeBackBtn.style.cssText = [
      "position:absolute", "left:3.2%", "top:4.2%", "z-index:4",
      "display:flex", "align-items:center", "gap:7px", "padding:9px 12px",
      "border:1px solid rgba(113,239,255,.52)", "border-radius:10px",
      "background:rgba(9,14,26,.84)", "color:#71efff",
      "font:bold 11px monospace", "letter-spacing:.10em", "cursor:pointer",
      "box-shadow:0 0 14px rgba(113,239,255,.12)", "pointer-events:auto"
    ].join(";");

    const player2Btn = document.createElement("button");
    player2Btn.type = "button";
    player2Btn.setAttribute("aria-label", isMobileDevice ? "Multiplayer" : "Player 2");
    player2Btn.setAttribute("data-mode-choice", "multiplayer");
    player2Btn.style.cssText = [
      "position:absolute",
      "left:35.2%",
      "top:74.4%",
      "width:30.2%",
      "height:12.6%",
      "background:transparent",
      "border:none",
      "cursor:pointer",
      "pointer-events:auto"
    ].join(";");

    [playBtn, settingsBtn, statsBtn, achievementsBtn, storeBtn, settingsBackBtn, statsBackBtn, achievementsBackBtn, storeBackBtn, player1Btn, player2Btn, pauseResumeBtn, pauseQuitBtn, pauseMusicBtn, pauseSfxBtn].forEach((btn) => {
      btn.addEventListener("mouseenter", () => {
        triggerMenuGlitch();
      });
      btn.addEventListener("pointerdown", () => {
        triggerMenuGlitch();
        pongAudio.primeFromGesture();
        pongAudio.buttonHover();
      }, { capture: true });
      btn.addEventListener("keydown", () => {
        triggerMenuGlitch();
        pongAudio.primeFromGesture();
        pongAudio.buttonHover();
      }, { capture: true });
      btn.addEventListener("mousedown", triggerMenuGlitch);
    });

    modeMenuImg.style.zIndex = "1";
    player1Btn.style.zIndex = "3";
    player2Btn.style.zIndex = "3";
    modeMenu.appendChild(modeMenuImg);
    modeMenu.appendChild(player1Btn);
    modeMenu.appendChild(player2Btn);
    modeMenu.appendChild(customBtn);
    modeMenu.appendChild(modeBackBtn);
    overlay.appendChild(modeMenu);

    let menuAudioRevived = false;
    let menuAudioUnlockBound = false;

    function unlockAppAudio() {
      pongAudio.primeFromGesture();
      if (!menuAudioRevived) menuAudioRevived = true;
      if (currentScreen === "main" || currentScreen === "mode" || currentScreen === "arena" || currentScreen === "settings" || currentScreen === "stats" || currentScreen === "store") {
        pongAudio.startMenuMusic();
      }
    }

    function bindMenuAudioUnlock() {
      if (menuAudioUnlockBound) return;
      menuAudioUnlockBound = true;
      // Modern mobile browsers emit pointer events for touch. Listening for
      // both pointerdown and touchstart caused one tap to unlock/start audio
      // several times. Use touchstart only as a legacy fallback.
      if (window.PointerEvent) {
        addListener(document, "pointerdown", unlockAppAudio, { capture: true });
      } else {
        addListener(document, "touchstart", unlockAppAudio, { capture: true, passive: true });
      }
      addListener(document, "keydown", unlockAppAudio, { capture: true });
    }

    bindMenuAudioUnlock();

    function syncUiForScreen() {
      mainMenu.style.display        = currentScreen === "main"       ? "block" : "none";
      settingsPanel.style.display   = currentScreen === "settings"   ? "block" : "none";
      statsPanel.style.display      = currentScreen === "stats"      ? "block" : "none";
      achievementsPanel.style.display = currentScreen === "achievements" ? "block" : "none";
      storePanel.style.display      = currentScreen === "store"      ? "block" : "none";
      multiplayerPanel.style.display = currentScreen === "multiplayer" ? "block" : "none";
      joinPanel.style.display       = currentScreen === "online-join" ? "block" : "none";
      onlineLobbyPanel.style.display = currentScreen === "online-lobby" ? "block" : "none";
      modeMenu.style.display        = currentScreen === "mode"       ? "block" : "none";
      arenaPanel.style.display      = currentScreen === "arena"      ? "block" : "none";
      difficultyPanel.style.display = currentScreen === "difficulty" ? "block" : "none";
      customPanel.style.display     = currentScreen === "custom"     ? "block" : "none";
      if (dailyPanel) dailyPanel.style.display = currentScreen === "daily" ? "block" : "none";
      pauseMenu.style.display       = currentScreen === "game" && isPaused ? "block" : "none";
      const hudDisplay = currentScreen === "game" && !isPaused ? "block" : "none";
      hud.style.display  = hudDisplay;
      help.style.display = isMobileDevice ? "none" : hudDisplay;
      mobilePauseBtn.style.display = isMobileDevice && currentScreen === "game" && !isPaused && !gameOver && !progScreen ? "grid" : "none";
      syncCloudCard();
    }

    function showMainMenu() {
      currentScreen = "main";
      isPaused = false;
      mainMenu.style.background = "transparent";
      if (typeof mainMenuImg !== "undefined") mainMenuImg.src = MAIN_MENU_SRC;
      resetMenuDemo();
      triggerMenuGlitch();
      scheduleAmbientMenuGlitch();
      refreshDailyButton();
      syncUiForScreen();
      pongAudio.startMenuMusic();
      if (cloud) cloud.nudge();   // back from a match: save it to Game Center
    }

    function hideMainMenu() {
      if (currentScreen === "main") currentScreen = "mode";
      syncUiForScreen();
    }

    function showModeMenu() {
      currentScreen = "mode";
      isPaused = false;
      modeMenu.style.backgroundImage = "url('" + PONG_MENU_SRC + "')";
      if (typeof modeMenuImg !== "undefined") modeMenuImg.src = PONG_MENU_SRC;
      resetMenuDemo();
      triggerMenuGlitch();
      scheduleAmbientMenuGlitch();
      syncUiForScreen();
      pongAudio.startMenuMusic();
    }

    function hideModeMenu() {
      if (currentScreen === "mode") currentScreen = "main";
      syncUiForScreen();
    }

    function showDifficultyMenu() {
      refreshAiVsAiToggle();
      currentScreen = "difficulty";
      syncUiForScreen();
    }

    function beginMode(twoPlayers) {
      rules = dailyMatch ? Object.freeze(Object.assign({}, STANDARD_RULES, dailyMatch.rules))
        : customMatch ? Object.freeze(Object.assign({}, STANDARD_RULES, customRules)) : STANDARD_RULES;
      WIN_SCORE = rules.winScore;
      BALL_R = Math.round(BASE_BALL_R * rules.ballSize);
      pongAudio.primeFromGesture();
      ensureCountdownAssets();
      twoPlayerMode = !!twoPlayers;
      if (twoPlayerMode) aiVsAiMode = false;
      bossEncounteredThisMatch = false;
      modeSelected = true;
      currentScreen = "game";
      isPaused = false;
      syncUiForScreen();
      pongAudio.stopMenuMusic();
      leftScore = 0;
      rightScore = 0;
      winner = null;
      gameOver = false;
      finalScoreCinematic = false;
      finalScoreCinematicTimer = 0;
      finalScoreSide = null;
      finalScoreTrailSnapshot = [];
      finalScoreBallSnapshot = null;
      shakeFrames = 0;
      scoreFlashFrames = 0;
      glitchPulse = 0;
      heat = 0;
      rallyHits = 0;
      keys.w = false;
      keys.s = false;
      keys.up = false;
      keys.down = false;
      keys.shiftLeft = false;
      keys.shiftRight = false;
      resetPositions();
      resetBall(Math.random() > 0.5 ? 1 : -1);
      syncUiForScreen();
      startRoundCountdown();
      // Reset per-match progression tracking
      GlitchProgression.beginMatch();
      beginCosmeticMatch();
      matchMaxDeficit = 0;
      matchHitCritical = false;
      matchStartLevel  = GlitchProgression.level;
      matchRallyHits = 0;
      matchBestRally = 0;
      matchEyeSurvivals = 0;
      progScreen = null;
      xpFloats = [];
      matchWinner = null;
      progSummaryData = null;
      progSummaryTimer = 0;
      clearGlitchWalls();
      if (AiPlayer) { aiMinds.left = AiPlayer.createMind(); aiMinds.right = AiPlayer.createMind(); }
      startArenaRules(currentArenaId);
      // Init/reinit arena overlay
      const _startArena = getArena();
      if (_startArena.cleanup) _startArena.cleanup();
      if (_startArena.init)    _startArena.init();
    }

    function returnToMainMenu() {
      disconnectOnline();
      stopRumble();
      if (dailyMatch) {
        // Put back the arena and difficulty the player had before the daily.
        const played = getArena();
        if (played.cleanup) played.cleanup();
        if (dailyRestore) { currentArenaId = dailyRestore.arenaId; aiDifficulty = dailyRestore.difficulty; aiVsAiMode = dailyRestore.aiVsAi; }
        dailyMatch = null;
        dailyRestore = null;
      }
      rules = STANDARD_RULES;
      WIN_SCORE = STANDARD_RULES.winScore;
      BALL_R = BASE_BALL_R;
      isPaused = false;
      modeSelected = false;
      twoPlayerMode = false;
      bossEncounteredThisMatch = false;
      gameOver = false;
      winner = null;
      finalScoreCinematic = false;
      finalScoreCinematicTimer = 0;
      finalScoreSide = null;
      finalScoreTrailSnapshot = [];
      finalScoreBallSnapshot = null;
      leftScore = 0;
      rightScore = 0;
      roundFrozen = true;
      countdownActive = false;
      countdownPhaseIndex = -1;
      countdownFrame = 0;
      shakeFrames = 0;
      scoreFlashFrames = 0;
      glitchPulse = 0;
      heat = 0;
      rallyHits = 0;
      keys.w = false;
      keys.s = false;
      keys.up = false;
      keys.down = false;
      keys.shiftLeft = false;
      keys.shiftRight = false;
      progScreen = null;
      xpFloats = [];
      progSummaryData = null;
      progSummaryTimer = 0;
      clearGlitchWalls();
      startArenaRules(null);
      resetPositions();
      pongAudio.stopGameMusic();
      currentScreen = "main";
      syncUiForScreen();
      showMainMenu();
    }

    function exitToHost() {
      if (!onExit) return;
      disconnectOnline();
      const arena = getArena();
      if (arena.cleanup) arena.cleanup();
      pongAudio.stopAll();
      shell.clearScene();
      onExit();
    }

    if (exitBtn) {
      exitBtn.addEventListener("click", () => {
        pongAudio.primeFromGesture();
        exitToHost();
      });
    }

    playBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      hideMainMenu();
      showModeMenu();
    });

    settingsBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      currentScreen = "settings";
      switchSettingsTab("controls"); // reset to controls tab each open
      syncUiForScreen();
    });

    storeBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      currentScreen = "store";
      syncUiForScreen();
      buildStorePane();
      // The icon can be changed back from outside the game (a reinstall, a restore).
      const before = `${appIcon.supported}:${appIcon.icon}`;
      refreshAppIcon().then(() => {
        if (currentScreen === "store" && storeSlot === "icon" && before !== `${appIcon.supported}:${appIcon.icon}`) buildStorePane();
      });
    });

    statsBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      buildStatsPane();
      currentScreen = "stats";
      syncUiForScreen();
    });

    settingsBackBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      showMainMenu();
    });

    storeBackBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      showMainMenu();
    });

    statsBackBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      showMainMenu();
    });

    achievementsBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      GlitchAchievements.check();
      buildAchievementsPane();
      currentScreen = "achievements";
      syncUiForScreen();
    });

    achievementsBackBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      showMainMenu();
    });

    pauseResumeBtn.addEventListener("click", () => {
      pongAudio.primeFromGesture();
      hidePauseMenu();
    });

    pauseQuitBtn.addEventListener("click", () => {
      pongAudio.primeFromGesture();
      pongAudio.stopMenuMusic();
      returnToMainMenu();
    });

    pauseMusicBtn.addEventListener("click", () => {
      pongAudio.primeFromGesture();
      const nextValue = !pongAudio.isMusicEnabled();
      pongAudio.setMusicEnabled(nextValue);
      refreshPauseAudioIndicators();
      if (pongAudio.isSfxEnabled()) pongAudio.buttonHover();
    });

    pauseSfxBtn.addEventListener("click", () => {
      const nextValue = !pongAudio.isSfxEnabled();
      pongAudio.setSfxEnabled(nextValue);
      refreshPauseAudioIndicators();
      if (nextValue) pongAudio.buttonHover();
    });

    player1Btn.addEventListener("click", () => {
      triggerMenuGlitch();
      customMatch = false;
      pendingTwoPlayer = false;
      showArenaMenu();
    });
    customBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      pongAudio.primeFromGesture();
      pongAudio.buttonHover();
      showCustomMenu();
    });
    modeBackBtn.addEventListener("click", () => {
      triggerMenuGlitch();
      pongAudio.primeFromGesture();
      pongAudio.buttonHover();
      showMainMenu();
    });
    player2Btn.addEventListener("click", () => {
      triggerMenuGlitch();
      customMatch = false;
      currentScreen = "multiplayer";
      syncUiForScreen();
    });

    // ── Arena Select Panel ────────────────────────────────────────────────
    const arenaPanel = document.createElement("div");
    arenaPanel.id = "gp-arena-panel";
    arenaPanel.classList.add("gp-mobile-panel");
    arenaPanel.style.cssText = [
      "position:absolute",
      "left:50%",
      "top:50%",
      "transform:translate(-50%,-50%)",
      "z-index:2147483648",
      "width:min(1180px,94vw)",       // seven cards across on a wide desktop: twenty arenas in three rows
      "max-height:calc(100% - 24px)",
      "overflow-y:auto",
      "box-sizing:border-box",
      "padding:22px 26px 18px",
      "border:1px solid rgba(103,239,255,0.28)",
      "border-radius:24px",
      "background:linear-gradient(180deg,rgba(8,15,28,0.97),rgba(5,9,18,0.97))",
      "box-shadow:0 0 40px rgba(103,239,255,0.13),0 0 70px rgba(255,79,216,0.08)",
      "color:#eafcff",
      "font:15px/1.5 monospace",
      "pointer-events:auto",
      "display:none"
    ].join(";");

    let _arenaSelectedIdx = 0;

    function arenaRgba(arena, alpha) {
      const hex = arena.accent.replace("#", "");
      const value = parseInt(hex, 16);
      return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
    }

    function buildArenaPanel() {
      _arenaSelectedIdx = Math.max(0, ARENA_REGISTRY.findIndex(a => a.id === currentArenaId));
      const sel = _arenaSelectedIdx;

      const makeCard = (a, i) => {
        const isSel = i === sel;
        const locked = arenaLocked(a);
        const accentSolid = a.accent;
        const textSub = arenaRgba(a, 0.50);
        const bg = isSel
          ? `background:${arenaRgba(a, 0.12)};border:1px solid ${arenaRgba(a, 0.65)};box-shadow:0 0 22px ${arenaRgba(a, 0.20)};`
          : `background:${arenaRgba(a, 0.05)};border:1px solid ${arenaRgba(a, 0.28)};`;
        return `
          <button type="button" class="gp-arena-card" data-arena-i="${i}" style="
            ${bg}
            border-radius:16px;
            padding:14px 10px 12px;
            cursor:pointer;
            color:#eafcff;
            font:14px monospace;
            text-align:center;
            transition:background .15s,box-shadow .15s;
            pointer-events:auto;
            ${locked ? "opacity:.55;filter:saturate(.45);cursor:not-allowed;" : ""}
          ">
            <div style="font:bold 17px/1.05 monospace;letter-spacing:.06em;
              color:${accentSolid};margin-bottom:10px;
              text-shadow:0 0 14px ${arenaRgba(a, 0.4)};">${a.name}</div>
            <div style="font-size:10px;line-height:1.7;color:${textSub};letter-spacing:.04em;">
              ${locked ? (GLITCH_STANDALONE ? `LOCKED<br>SURVIVE THE EYE ${STANDALONE_LAIR_SURVIVALS} TIMES` : "LOCKED<br>CLEAR THE EYE GAUNTLET") : a.subtitle.replace(" // ", "<br>")}
            </div>
            ${isSel ? `<div style="font-size:10px;line-height:1.6;margin-top:10px;
              color:rgba(200,240,220,0.55);letter-spacing:.02em;">${a.desc}</div>` : ""}
            ${isSel ? `<div style="margin-top:10px;">
              ${a.tags.map(t => `<span style="display:inline-block;font:8px monospace;
                padding:2px 7px;border-radius:4px;margin:2px;
                background:${arenaRgba(a, 0.10)};color:${accentSolid};
                letter-spacing:.06em;">${t}</span>`).join("")}
            </div>` : ""}
          </button>`;
      };

      arenaPanel.innerHTML = `
        <div class="gp-arena-title" style="text-align:center;font:bold 26px/1.1 monospace;letter-spacing:.16em;
          color:#71efff;margin-bottom:6px;text-shadow:0 0 20px rgba(113,239,255,.2);">
          SELECT ARENA
        </div>
        <div class="gp-arena-hint" style="text-align:center;font:12px monospace;color:#5a7a8a;
          letter-spacing:.1em;margin-bottom:16px;">
          ← → NAVIGATE &nbsp;·&nbsp; ENTER CONFIRM &nbsp;·&nbsp; ESC BACK
        </div>
        <div class="gp-arena-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
          gap:12px;margin-bottom:14px;">
          ${ARENA_REGISTRY.map((a, i) => makeCard(a, i)).join("")}
        </div>
        <div class="gp-mobile-sticky-actions" style="text-align:center;position:sticky;bottom:-18px;
          padding:8px 0 4px;background:linear-gradient(180deg,rgba(5,9,18,0),rgba(5,9,18,0.97) 40%);">
          <button type="button" data-arena-i="back" style="
            padding:10px 28px;border-radius:12px;
            border:1px solid rgba(103,239,255,0.22);
            background:rgba(9,18,34,0.88);color:#8fb8cc;
            font:13px monospace;letter-spacing:.1em;
            cursor:pointer;pointer-events:auto;">← BACK</button>
        </div>`;

      if (isMobileDevice) {
        const mobileHint = arenaPanel.querySelector(".gp-arena-hint");
        if (mobileHint) mobileHint.textContent = "SWIPE OR TAP AN ARENA";
      }

      // Card hover glow
      arenaPanel.querySelectorAll("[data-arena-i]").forEach(btn => {
        const idx = btn.getAttribute("data-arena-i");
        if (idx === "back") {
          btn.addEventListener("click", () => { triggerMenuGlitch(); showModeMenu(); });
          return;
        }
        const i = parseInt(idx);
        const accent = arenaRgba(ARENA_REGISTRY[i], 0.16);
        btn.addEventListener("mouseenter", () => { if (i !== _arenaSelectedIdx) btn.style.boxShadow = `0 0 14px ${accent}`; });
        btn.addEventListener("mouseleave", () => { if (i !== _arenaSelectedIdx) btn.style.boxShadow = ""; });
        btn.addEventListener("click", () => {
          if (arenaLocked(ARENA_REGISTRY[i])) {
            // Say how to open it, rather than doing nothing.
            triggerMenuGlitch();
            const hint = arenaPanel.querySelector(".gp-arena-hint");
            if (hint) {
              hint.textContent = GLITCH_STANDALONE
                ? `THE EYE'S LAIR OPENS WHEN YOU HAVE SURVIVED THE EYE ${STANDALONE_LAIR_SURVIVALS} TIMES (${Math.min(STANDALONE_LAIR_SURVIVALS, GlitchProgression.data.bossSurvivals || 0)}/${STANDALONE_LAIR_SURVIVALS})`
                : "THE EYE'S LAIR OPENS WHEN YOU CLEAR THE EYE GAUNTLET: ARCADE, STAFF ONLY ROOM, CABINET 11";
              hint.style.color = "#d06bff";
            }
            return;
          }
          _arenaSelectedIdx = i;
          currentArenaId    = ARENA_REGISTRY[i].id;
          confirmArena(); // single click = confirm and start
        });
      });
      if (isMobileDevice) {
        requestAnimationFrame(() => {
          const selectedCard = arenaPanel.querySelector(`.gp-arena-card[data-arena-i="${sel}"]`);
          if (selectedCard) selectedCard.scrollIntoView({ block: "nearest", inline: "center" });
        });
      }
    }

    function confirmArena() {
      triggerMenuGlitch();
      if (arenaLocked(ARENA_REGISTRY[_arenaSelectedIdx])) return;
      currentArenaId = ARENA_REGISTRY[_arenaSelectedIdx].id;
      const arena = getArena();
      if (arena.cleanup) arena.cleanup();
      if (arena.init)    arena.init();
      pendingTwoPlayer ? beginMode(true) : showDifficultyMenu();
    }

    arenaPanel.addEventListener("keydown", e => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" ||
          e.key === "ArrowUp"   || e.key === "ArrowDown") {
        e.preventDefault();
        const dir = (e.key === "ArrowRight" || e.key === "ArrowDown") ? 1 : -1;
        _arenaSelectedIdx = Math.max(0, Math.min(ARENA_REGISTRY.length - 1, _arenaSelectedIdx + dir));
        if (!arenaLocked(ARENA_REGISTRY[_arenaSelectedIdx])) currentArenaId = ARENA_REGISTRY[_arenaSelectedIdx].id;
        buildArenaPanel();
      }
      if (e.key === "Enter")  confirmArena();
      if (e.key === "Escape") { triggerMenuGlitch(); showModeMenu(); }
    });

    function showArenaMenu() {
      currentScreen = "arena";
      buildArenaPanel();
      syncUiForScreen();
      setTimeout(() => arenaPanel.focus(), 30);
    }

    overlay.appendChild(arenaPanel);

    // ═══════════════════════════════════════════════════════════════════════
    // THE IPHONE APP: haptics, Game Center and Daily Glitch.
    // All three do nothing on the website, where their files aren't loaded.
    // ═══════════════════════════════════════════════════════════════════════

    // ── Haptics (glitchpong-native.js has the patterns; docs/haptics.md) ────
    // Is this paddle the person holding the phone? Against the AI that is the
    // left one, in local 2P both, online whichever side you were given, and in
    // AI vs AI neither.
    function mySide(side) {
      if (aiVsAiMode) return false;
      if (onlineState.active) return !!onlineState.session && onlineState.session.side === side;
      return twoPlayerMode || side === "left";
    }
    // Only in a match: the menu's demo rally plays through the same code.
    // Returns true if the app played it.
    function haptic(name, heat) {
      return !!NativeHaptics && modeSelected && currentScreen === "game" && !aiVsAiMode && NativeHaptics.play(name, heat);
    }
    // A return. Your own is a tap that hardens with Heat; the other paddle's is faint.
    function hapticHit(side, heat, strike) {
      haptic(mySide(side) ? (strike ? "strike" : "hit") : "rival", heat);
    }
    function hapticPoint(scorer) {
      stopRumble();
      haptic((twoPlayerMode && !onlineState.active) || mySide(scorer) ? "scored" : "conceded");
    }
    function stopRumble() {
      if (!criticalRumbleAt) return;
      criticalRumbleAt = 0;
      if (NativeHaptics) NativeHaptics.stop();
    }
    // A light tick under every menu button. (The haptics setting plays a sample instead.)
    addListener(overlay, "click", (event) => {
      const button = NativeHaptics && event.target && event.target.closest ? event.target.closest("button") : null;
      if (button && !button.hasAttribute("data-haptics-level")) NativeHaptics.play("ui");
    }, true);

    // The setting, on a phone's Settings → Controls tab.
    function addHapticsSetting(body) {
      if (!NativeHaptics || !NativeHaptics.available) return;
      const card = document.createElement("div");
      card.style.cssText = "margin-top:9px;padding:12px;border:1px solid rgba(255,209,102,.24);border-radius:12px;background:rgba(255,209,102,.04);";
      card.innerHTML = `
        <div style="font:bold 13px monospace;color:#ffd166;letter-spacing:.08em;">HAPTICS</div>
        <div style="display:flex;gap:6px;margin-top:9px;">${[["off", "OFF"], ["light", "LIGHT"], ["full", "FULL"]].map(([value, text]) => {
          const on = NativeHaptics.level === value;
          return `<button type="button" data-haptics-level="${value}" aria-pressed="${on}" style="flex:1;padding:6px 8px;border-radius:9px;border:1px solid ${on ? "rgba(255,209,102,.85)" : "rgba(255,255,255,.14)"};background:${on ? "rgba(255,209,102,.16)" : "rgba(255,255,255,.03)"};color:${on ? "#ffe39a" : "#9fb1c4"};font:bold 12px monospace;cursor:pointer;">${text}</button>`;
        }).join("")}</div>
        <div style="margin-top:8px;font:10px/1.55 monospace;color:rgba(225,240,255,.55);">A tap on each of your returns that gets harder with Heat, a thud when you dash, a rumble through Critical Heat and a double tick when the Eye throws at you.</div>`;
      card.querySelectorAll("[data-haptics-level]").forEach((btn) => btn.addEventListener("click", () => {
        NativeHaptics.level = btn.getAttribute("data-haptics-level");
        NativeHaptics.play("hit", 0.6);
        rebuildControlsPane();
      }));
      body.appendChild(card);
    }

    // ── Game Center (docs/game-center.md) ───────────────────────────────────
    // Sends whatever has moved since the last call: the two all-time
    // leaderboards and every achievement's progress.
    function syncGameCenter() {
      if (!NativeGameCenter || !NativeGameCenter.available) return;
      const p = GlitchProgression.data || {};
      NativeGameCenter.sync({ rally: p.longestRally || 0, eye: p.bossSurvivals || 0, achievements: GlitchAchievements.list() });
    }
    // Opens Game Center over the menu. iOS shows its own sign-in sheet only once,
    // at launch; after that a signed-out player has to use the Settings app.
    function openGameCenter(view, board, note) {
      if (!NativeGameCenter) return;
      const open = () => NativeGameCenter.show(view, board);
      if (NativeGameCenter.state.signedIn) { open(); return; }
      NativeGameCenter.signIn().then((signedIn) => {
        if (signedIn) open();
        else if (note) note.textContent = "GAME CENTER IS SIGNED OUT. SIGN IN FROM THE SETTINGS APP, THEN COME BACK.";
      });
    }
    function gameCenterButton(label, view, color) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "margin-top:14px;text-align:center;";
      wrap.innerHTML = `<button type="button" style="padding:10px 18px;border-radius:12px;border:1px solid ${color}66;background:${color}14;color:${color};font:bold 12px monospace;letter-spacing:.1em;cursor:pointer;">${label}</button><div style="min-height:0;margin-top:6px;font:10px/1.5 monospace;color:#ffb3c7;"></div>`;
      wrap.firstChild.addEventListener("click", () => { triggerMenuGlitch(); openGameCenter(view, null, wrap.lastChild); });
      return wrap;
    }
    if (NativeGameCenter && NativeGameCenter.available) {
      achievementsBackBtn.before(gameCenterButton("GAME CENTER ACHIEVEMENTS", "achievements", "#ffd166"));
      statsBackBtn.before(gameCenterButton("GAME CENTER LEADERBOARDS", "leaderboards", "#71efff"));
      state.listeners.push(NativeGameCenter.onChange(() => syncGameCenter()));
      NativeGameCenter.signIn();
    }

    // ── Daily Glitch (glitchpong-daily.js has the rules; docs/daily-glitch.md) ─
    function readDaily() {
      try { return DailyGlitch.sanitize(JSON.parse(localStorage.getItem(DailyGlitch.KEY) || "null")); }
      catch (e) { return DailyGlitch.fresh(); }
    }
    function dailyArena(today) {
      return ARENA_REGISTRY.find((a) => a.id === today.arena && !arenaLocked(a)) || ARENA_REGISTRY[0];
    }

    function startDailyMatch() {
      const today = DailyGlitch && DailyGlitch.challenge();
      if (!today) return;
      dailyRestore = { arenaId: currentArenaId, difficulty: aiDifficulty, aiVsAi: aiVsAiMode };
      dailyMatch = today;
      customMatch = false;
      aiVsAiMode = false;
      aiDifficulty = today.difficulty;
      currentArenaId = dailyArena(today).id;
      beginMode(false);
    }

    // Scores a finished daily match, keeps the streak and pays today's first win.
    // Returns what the summary screen shows.
    function finishDailyMatch(won, playerScore, opponentScore, paidForWin) {
      const out = DailyGlitch.record(readDaily(), dailyMatch.date, {
        won, playerScore, opponentScore, bestRally: matchBestRally, eyeSurvivals: matchEyeSurvivals
      });
      try { localStorage.setItem(DailyGlitch.KEY, JSON.stringify(out.state)); } catch (e) {}
      const days = `${out.streak} DAY${out.streak === 1 ? "" : "S"}`;
      if (out.firstWin) {
        const wallet = GlitchcadeWallet.award(out.coins);
        showCoinReward(wallet, {
          coins: out.coins + (paidForWin ? GlitchcadeWallet.COINS_PER_WIN : 0),
          detail: `${GlitchcadeWallet.COINS_PER_WIN} FOR THE WIN + ${out.coins} DAILY GLITCH // STREAK ${days}`
        });
      } else if (paidForWin) showCoinReward(GlitchcadeWallet.get());
      // The leaderboard is today's, so a match that ran past the reset isn't sent.
      if (out.newBest && out.score > 0 && NativeGameCenter && DailyGlitch.dayKey() === dailyMatch.date) NativeGameCenter.submit("daily", out.score);
      const now = DailyGlitch.view(out.state, dailyMatch.date);
      // Two short lines for the summary screen.
      const notes = out.firstWin ? [`STREAK ${days}`, `+${out.coins} DAILY COINS`]
        : now.wonToday ? ["TODAY'S WIN IS ALREADY IN", `STREAK ${days}`]
        : now.streak > 0 ? ["WIN BEFORE THE RESET", `TO KEEP YOUR ${now.streak}-DAY STREAK`]
        : ["WIN BEFORE THE RESET", `FOR +${now.reward} COINS`];
      return { score: out.score, best: out.state.best, newBest: out.newBest, notes };
    }

    function refreshDailyButton() {
      if (!dailyBtn) return;
      const now = DailyGlitch.view(readDaily());
      const chip = now.wonToday ? `✓ ${now.streak} DAY${now.streak === 1 ? "" : "S"}` : `+${now.reward} COINS`;
      dailyBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/></svg><span>DAILY GLITCH</span><span style="padding:2px 7px;border-radius:7px;background:${now.wonToday ? "rgba(143,245,177,.14)" : "rgba(255,209,102,.16)"};color:${now.wonToday ? "#8ff5b1" : "#ffd166"};letter-spacing:.04em;">${chip}</span>`;
    }

    let dailyTicker = 0;
    let dailyShownDate = "";
    function buildDailyPanel() {
      const today = DailyGlitch.challenge();
      dailyShownDate = today.date;
      const now = DailyGlitch.view(readDaily(), today.date);
      const arena = dailyArena(today);
      const S = DailyGlitch.SCORE;
      const winScore = today.rules.winScore || STANDARD_RULES.winScore;
      const [, month, day] = today.date.split("-").map(Number);
      const dateLabel = `${day} ${["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][month - 1]}`;
      const box = (label, value, color) => `<div style="flex:1;min-width:0;padding:7px 6px;border-radius:10px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.03);text-align:center;"><div style="font:9px monospace;letter-spacing:.1em;color:#7d8fa3;">${label}</div><div style="margin-top:2px;font:bold 13px monospace;color:${color};">${value}</div></div>`;
      dailyPanel.innerHTML = `
        <div class="gp-arena-title" style="text-align:center;font:bold 25px/1.1 monospace;letter-spacing:.16em;color:#ff9de3;text-shadow:0 0 20px rgba(255,88,217,.25);">DAILY GLITCH</div>
        <div style="text-align:center;margin:4px 0 12px;font:11px monospace;color:#8a7f9c;letter-spacing:.08em;">${dateLabel} // ONE CHALLENGE, THE SAME FOR EVERYONE // NEXT IN <span data-daily-countdown style="color:#ffd166;"></span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div style="padding:11px 12px;border-radius:14px;border:1px solid ${arenaRgba(arena, 0.6)};background:${arenaRgba(arena, 0.09)};">
            <div style="font:9px monospace;letter-spacing:.14em;color:${arenaRgba(arena, 0.7)};">ARENA</div>
            <div style="margin-top:3px;font:bold 16px/1.15 monospace;letter-spacing:.05em;color:${arena.accent};">${arena.name}</div>
            <div style="margin-top:5px;font:10px/1.5 monospace;color:rgba(225,240,255,.6);">${arena.desc}</div>
          </div>
          <div style="padding:11px 12px;border-radius:14px;border:1px solid rgba(255,209,102,.55);background:rgba(255,209,102,.07);">
            <div style="font:9px monospace;letter-spacing:.14em;color:rgba(255,209,102,.7);">TODAY'S TWIST</div>
            <div style="margin-top:3px;font:bold 16px/1.15 monospace;letter-spacing:.05em;color:#ffd166;">${today.twist.name}</div>
            <div style="margin-top:5px;font:10px/1.5 monospace;color:rgba(225,240,255,.6);">${today.twist.desc}</div>
          </div>
        </div>
        <div style="display:flex;gap:7px;margin-top:10px;">
          ${box("STREAK", `${now.streak} DAY${now.streak === 1 ? "" : "S"}`, now.streak ? "#ff9de3" : "#9fb1c4")}
          ${box("TODAY", now.wonToday ? "WON ✓" : `WIN FOR +${now.reward}`, now.wonToday ? "#8ff5b1" : "#ffd166")}
          ${box("BEST TODAY", now.attempts ? String(now.best) : "—", "#71efff")}
          ${box("BEST STREAK", String(now.bestStreak), "#9fb1c4")}
        </div>
        <div style="margin-top:9px;font:10px/1.6 monospace;color:rgba(225,240,255,.5);text-align:center;">VS THE ${today.difficulty.toUpperCase()} AI, FIRST TO ${winScore}. XP, COINS AND ACHIEVEMENTS COUNT AS USUAL. PLAY AS OFTEN AS YOU LIKE: YOUR BEST SCORE STANDS.<br>SCORE: ${S.win} FOR THE WIN · ${S.point} A POINT · ${S.conceded} A POINT CONCEDED · ${S.rallyHit} A HIT IN YOUR LONGEST RALLY (UP TO ${S.rallyCap}) · ${S.eye} FOR SURVIVING THE EYE</div>
        <div data-daily-note style="margin-top:4px;text-align:center;font:10px/1.5 monospace;color:#ffb3c7;"></div>
        <div class="gp-online-button-row gp-mobile-sticky-actions" style="display:flex;gap:10px;margin-top:10px;">
          <button type="button" data-daily-action="back" style="padding:12px 16px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(255,255,255,.03);color:#9ab2c4;font:bold 12px monospace;cursor:pointer;">← BACK</button>
          ${NativeGameCenter && NativeGameCenter.available ? `<button type="button" data-daily-action="board" style="padding:12px 16px;border:1px solid rgba(113,239,255,.4);border-radius:10px;background:rgba(113,239,255,.06);color:#8ff5ff;font:bold 12px monospace;cursor:pointer;">LEADERBOARD</button>` : ""}
          <button type="button" data-daily-action="play" style="flex:1;padding:12px;border:1px solid rgba(255,88,217,.65);border-radius:10px;background:rgba(255,88,217,.14);color:#ffc4f0;font:bold 14px monospace;letter-spacing:.1em;cursor:pointer;">${now.attempts ? "PLAY AGAIN" : "PLAY"} →</button>
        </div>`;
      dailyPanel.querySelector('[data-daily-action="back"]').addEventListener("click", () => { triggerMenuGlitch(); showMainMenu(); });
      dailyPanel.querySelector('[data-daily-action="play"]').addEventListener("click", () => {
        pongAudio.primeFromGesture();
        triggerMenuGlitch();
        startDailyMatch();
      });
      const board = dailyPanel.querySelector('[data-daily-action="board"]');
      if (board) board.addEventListener("click", () => { triggerMenuGlitch(); openGameCenter("leaderboards", "daily", dailyPanel.querySelector("[data-daily-note]")); });
      tickDailyPanel();
    }

    // The countdown to the next challenge. When it runs out with the panel open,
    // the panel is rebuilt for the new day.
    function tickDailyPanel() {
      if (DailyGlitch.dayKey() !== dailyShownDate) { buildDailyPanel(); return; }
      const el = dailyPanel.querySelector("[data-daily-countdown]");
      if (!el) return;
      const left = Math.ceil(DailyGlitch.msUntilNext() / 1000);
      const two = (n) => String(n).padStart(2, "0");
      el.textContent = `${two(Math.floor(left / 3600))}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`;
    }

    function showDailyMenu() {
      currentScreen = "daily";
      buildDailyPanel();
      syncUiForScreen();
      dailyPanel.scrollTop = 0;
      clearInterval(dailyTicker);
      dailyTicker = setInterval(() => {
        if (currentScreen !== "daily") { clearInterval(dailyTicker); return; }
        tickDailyPanel();
      }, 1000);
    }

    if (DailyGlitch) {
      dailyPanel = document.createElement("div");
      dailyPanel.id = "gp-daily-panel";
      dailyPanel.classList.add("gp-mobile-panel");
      dailyPanel.style.cssText = [
        "position:absolute", "left:50%", "top:50%", "transform:translate(-50%,-50%)",
        "z-index:2147483648", "width:min(760px,94vw)", "max-height:calc(100% - 24px)",
        "overflow-y:auto", "box-sizing:border-box", "padding:22px 26px 18px",
        "border:1px solid rgba(255,88,217,.34)", "border-radius:24px",
        "background:linear-gradient(180deg,rgba(16,9,24,.97),rgba(6,7,18,.97))",
        "box-shadow:0 0 40px rgba(255,88,217,.13),0 0 70px rgba(103,239,255,.07)",
        "color:#eafcff", "font:15px/1.5 monospace", "pointer-events:auto", "display:none"
      ].join(";");
      overlay.appendChild(dailyPanel);

      // On the main menu's top-left corner, where the website has EXIT TO ARCADE.
      dailyBtn = document.createElement("button");
      dailyBtn.id = "gp-daily-action";
      dailyBtn.type = "button";
      dailyBtn.setAttribute("aria-label", "Daily Glitch");
      dailyBtn.style.cssText = [
        "position:absolute", "left:3.2%", "top:4.2%", "z-index:4",
        "display:flex", "align-items:center", "gap:8px", "padding:9px 12px", "min-height:44px", "box-sizing:border-box",
        "border:1px solid rgba(255,88,217,.6)", "border-radius:12px",
        "background:rgba(9,14,26,.86)", "color:#ff9de3",
        "font:bold 11px monospace", "letter-spacing:.10em", "cursor:pointer",
        "box-shadow:0 0 16px rgba(255,88,217,.18)", "pointer-events:auto"
      ].join(";");
      dailyBtn.addEventListener("click", () => {
        pongAudio.primeFromGesture();
        triggerMenuGlitch();
        showDailyMenu();
      });
      mainMenu.appendChild(dailyBtn);
      state.listeners.push(() => clearInterval(dailyTicker));
      refreshDailyButton();
    }

    // ── Menu attract-mode renderer ─────────────────────────────────────────
    // Runs every frame while modeSelected is false (main menu, mode select,
    // settings, difficulty screens). Always renders the CLASSIC arena so the
    // main menu background is always the default map regardless of which arena
    // the player last selected.
    function renderWaitingScreen() {
      updateMenuDemo();
      updateMusicSignal();          // the menu's court doesn't pulse: this lets a match's pulse die away
      const savedArenaId = currentArenaId;
      currentArenaId = "classic";   // force classic for the menu background
      drawArenaBase(0.18, true);
      drawArenaOverlay();           // no-op for classic (hasOverlay:false)
      drawScreenSpacePaddles();
      currentArenaId = savedArenaId;
    }

    // Gameplay here is counted in frames (the ball moves `vx` a frame, cooldowns tick
    // down by one a frame), so it is built for 60 a second. Holding it there keeps a
    // 90, 120 or 144 Hz display from running the game faster than designed while doing
    // twice the work; a 60 Hz display is untouched. A paused game is a still picture.
    const loopPacer = window.GlitchPower ? window.GlitchPower.createPacer() : null;
    function loopFps() {
      if (isPaused && modeSelected) return 20;
      if (!modeSelected && savingPower()) return 30;
      return 60;
    }
    // ── Half-rate screens ────────────────────────────────────────────────────
    // The match is counted in frames, sixty to the second. An iPhone in Low Power
    // Mode draws thirty, which used to play the whole match at half speed. When
    // the screen has settled at that slower rate (and the phone is not simply
    // struggling), each drawn frame plays two frames of the match instead.
    const FRAME_MS = 1000 / 60;
    const frameCatchUp = { last: 0, slow: 0, fast: 0, on: false, owed: 0, work: 0 };
    let catchUpPass = false;   // the extra pass of a doubled frame: it must not ask for another frame
    function scheduleFrame() {
      if (!catchUpPass) state.raf = requestAnimationFrame(loop);
    }
    function frameStepsFor(now) {
      const c = frameCatchUp;
      const gap = now - c.last;
      c.last = now;
      // Only a local match in play is timed. Menus and the pause screen draw
      // slowly on purpose, and an online match follows the referee's clock.
      const live = modeSelected && currentScreen === "game" && !isPaused && !adminFrozen() && !onlineState.active;
      if (!live || !(gap > 0) || gap > 250) {
        c.slow = 0; c.fast = 0; c.owed = 0;
        if (!live) c.on = false;
        return 1;
      }
      if (gap > 25) { c.slow += 1; c.fast = 0; }
      else if (gap < 21) { c.fast += 1; c.slow = 0; }
      // (Two passes have to fit the 33ms a half-rate frame lasts: 10ms each to
      // start, and it gives up if they grow past 14.)
      if (!c.on && c.slow >= 30 && c.work < 10) { c.on = true; c.owed = 0; }
      else if (c.on && (c.fast >= 3 || c.work > 14)) { c.on = false; c.slow = 0; }
      if (!c.on) return 1;
      // Pay the match the time that has really passed: one frame's worth at
      // least, two at most, with the remainder carried to the next frame.
      c.owed += Math.min(gap, 50);
      const steps = c.owed >= FRAME_MS * 2 - 2 ? 2 : 1;
      c.owed = Math.max(-FRAME_MS, Math.min(FRAME_MS, c.owed - steps * FRAME_MS));
      return steps;
    }

    function loop(now = performance.now()) {
      if (loopPacer && !loopPacer.due(now, loopFps())) { state.raf = requestAnimationFrame(loop); return; }
      sampleAdaptiveQuality(now);
      const steps = frameStepsFor(now);
      const workStart = performance.now();
      if (steps > 1) {
        catchUpPass = true;
        try { runFrame(); } finally { catchUpPass = false; }
      }
      runFrame();
      // How long one pass takes, smoothed: a phone that is slow because the game
      // is too much for it must not be handed twice the work.
      frameCatchUp.work += ((performance.now() - workStart) / steps - frameCatchUp.work) * 0.1;
    }

    function runFrame() {
      // Always clear canvas first — prevents old content from bleeding through
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      breachFlashFrames = Math.max(0, breachFlashFrames - 1);

      if (!modeSelected) {
        renderWaitingScreen();
        scheduleFrame();
        return;
      }

      // Online snapshots are authoritative. Rendering reuses the existing arena,
      // particle, HUD, and audio presentation, but never advances local physics.
      if (onlineState.active) {
        if (onlineState.snapshot) {
          const lastX = ballX, lastY = ballY;
          drawOnlineSnapshot();
          // the trail, as in a local match; a jump (the ball going back to the middle) starts it again
          if (Math.hypot(ballX - lastX, ballY - lastY) > 160) ballTrail = [];
          if (!roundFrozen && vx !== 0) {
            ballTrail.unshift({ x: ballX, y: ballY });
            if (ballTrail.length > ghostTrailLimit) ballTrail.pop();
          }
          glitchPulse = Math.max(0, glitchPulse - 1);
          scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
        }
        render();
        scheduleFrame();
        return;
      }

      // The admin cheat menu freezes a local match while it is open.
      if (isPaused || adminFrozen()) {
        render();
        scheduleFrame();
        return;
      }

      updateArenaRules();   // every frame, so walls can settle between points

      if (gameOver) {
        scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
        glitchPulse = Math.max(0, glitchPulse - 1);
        render();
        scheduleFrame();
        return;
      }

      if (finalScoreCinematic) {
        finalPointSlowMo = false;
        finalPointSlowMoMix += (0 - finalPointSlowMoMix) * 0.18;
        finalScoreCinematicTimer -= 1;
        scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
        glitchPulse = Math.max(0, glitchPulse - 1);
        cameraTargetZoom = Math.max(cameraTargetZoom, 1.1);
        render();
        if (finalScoreCinematicTimer <= 0) {
          finalScoreCinematic = false;
          gameOver = true;
          pongAudio.stopGameMusic();
          cameraTargetZoom = 1.06;

          // ── Build match summary ───────────────────────────────────────────
          matchWinner = finalScoreSide === "LEFT" ? "left" : "right";
          const profileSide = onlineState.active && onlineState.session ? onlineState.session.side : "left";
          const playerWon = matchWinner === profileSide;
          const playerScore = profileSide === "left" ? leftScore : rightScore;
          const opponentScore = profileSide === "left" ? rightScore : leftScore;
          // Beating the AI pays out arcade coins (local 2P and AI vs AI don't).
          const winWallet = playerWon && !aiVsAiMode && !twoPlayerMode && !customMatch ? GlitchcadeWallet.awardWin() : null;
          if (winWallet && !dailyMatch) showCoinReward(winWallet);   // a daily match shows its own banner below
          const summaryResult = (aiVsAiMode || customMatch)
            ? { totalXP: 0, breakdown: {} }
            : GlitchProgression.endMatch(playerWon, clutchMode, {
                arenaId: currentArenaId,
                playerScore,
                opponentScore
              });
          if (achievementsCount()) {
            if (playerWon && opponentScore === 0) GlitchAchievements.count("shutoutWins");
            if (playerWon && matchMaxDeficit >= 4) GlitchAchievements.count("comebackWins");
            if (playerWon && matchHitCritical) GlitchAchievements.count("criticalWins");
            if (playerWon && !twoPlayerMode && aiDifficulty === "hard") GlitchAchievements.count("hardWins");
            GlitchAchievements.check();
          }
          // In local 2P either side can earn mastery; against the AI only you can.
          const masteredNow = (!aiVsAiMode && !customMatch && (twoPlayerMode || playerWon))
            ? creditCosmeticWin(matchWinner === "left" ? "blue" : "red") : [];
          // The daily result goes in first: a streak can unlock something in the Store.
          const dailyResult = dailyMatch ? finishDailyMatch(playerWon, playerScore, opponentScore, !!winWallet) : null;
          const newCosmetics = (aiVsAiMode || customMatch) ? [] : masteredNow.concat(syncCosmeticUnlocks());
          progSummaryData = {
            totalXP:     summaryResult.totalXP    || 0,
            breakdown:   summaryResult.breakdown  || {},
            levelBefore: matchStartLevel,
            levelAfter:  GlitchProgression.level,
            newCosmetics,
            daily: dailyResult
          };
          progSummaryTimer = 0;
          progScreen = "matchSummary";
          syncGameCenter();
        }
        scheduleFrame();
        return;
      }

      if (countdownActive) {
        updateCountdown();
        scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
        glitchPulse = Math.max(0, glitchPulse - 1);
        finalPointSlowMo = false;
        finalPointSlowMoMix += (0 - finalPointSlowMoMix) * 0.18;
        render();
        scheduleFrame();
        return;
      }

      // Level-up and perk screens are true gameplay pauses. Render the frozen
      // arena behind the overlay, but do not advance paddles, ball, Heat, AI,
      // boss logic, or power-ups until the player dismisses the screen.
      if (progScreen === "levelUp" || progScreen === "perkSelect") {
        render();
        if (progScreen === "levelUp") drawLevelUpScreen();
        else drawPerkSelectScreen();
        scheduleFrame();
        return;
      }

      if (leftDashCooldown > 0) {
        leftDashCooldown -= 1;
        if (leftDashCooldown === 0) pongAudio.dashReady();
      }
      if (rightDashCooldown > 0) {
        rightDashCooldown -= 1;
        if (rightDashCooldown === 0) pongAudio.dashReady();
      }
      leftDashTrail = leftDashTrail.map((trail) => ({ ...trail, life: trail.life - 1 })).filter((trail) => trail.life > 0);
      rightDashTrail = rightDashTrail.map((trail) => ({ ...trail, life: trail.life - 1 })).filter((trail) => trail.life > 0);
      updateArenaPowerup();

      // COOLANT LEAK turns this frame's paddle movement into a push on a
      // sliding paddle, whoever asked for it: keys, touch or the AI.
      const leftFromY = leftY, rightFromY = rightY;
      arenaDashShift.left = 0; arenaDashShift.right = 0;

      if (aiVsAiMode) {
        updateAiPaddle("left");
      } else {
        if (keys.w) leftY -= getPaddleMoveStep();
        if (keys.s) leftY += getPaddleMoveStep();
      }

      if (twoPlayerMode) {
        if (keys.up)   rightY -= getPaddleMoveStep();
        if (keys.down) rightY += getPaddleMoveStep();
      } else {
        updateAiPaddle("right");
      }

      if (arenaRules.id === "coolant") {
        leftY = ArenaRules.slide(arenaRules, "left", leftFromY, leftY, arenaDashShift.left, paddleMinY(), paddleMaxY());
        rightY = ArenaRules.slide(arenaRules, "right", rightFromY, rightY, arenaDashShift.right, paddleMinY(), paddleMaxY());
      }
      leftY = clamp(leftY, paddleMinY(), paddleMaxY());
      rightY = clamp(rightY, paddleMinY(), paddleMaxY());

      if (bossModeActive) {
        finalPointSlowMo = false;
        finalPointSlowMoMix += (0 - finalPointSlowMoMix) * 0.18;
        const bossAiTarget = bossData && bossData.projectile && bossData.projectile.target;
        if (!twoPlayerMode && bossAiTarget && (bossAiTarget === "right" || aiVsAiMode)) {
          updateAiPaddle(bossAiTarget, {
            ballX: bossData.projectile.x,
            ballY: bossData.projectile.y,
            vx: bossData.projectile.vx,
            vy: bossData.projectile.vy,
            xScale: 1
          });
          if (bossAiTarget === "left") leftY = clamp(leftY, 0, canvas.height - paddleH);
          else rightY = clamp(rightY, 0, canvas.height - paddleH);
        }
        updateBossFight();
        updateEyeLook();
        updateEyeSound();
        scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
        glitchPulse = Math.max(0, glitchPulse - 1);
        render();
        scheduleFrame();
        return;
      }

      if (shakeFrames > 0) {
        shakeFrames -= 1;
        scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
        glitchPulse = Math.max(0, glitchPulse - 1);
        cameraTargetZoom = Math.max(cameraTargetZoom, 1.02);
        render();
        if (shakeFrames === 0) {
          launchBallToPlayer();
        }
        scheduleFrame();
        return;
      }

      if (impactFreezeFrames > 0) {
        impactFreezeFrames -= 1;
        scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
        glitchPulse = Math.max(0, glitchPulse - 1);
        render();
        scheduleFrame();
        return;
      }

      finalPointSlowMo = false;
      finalPointSlowMoMix += (0 - finalPointSlowMoMix) * 0.12;

      if (!roundFrozen) {
        const clutchBoost = clutchMode ? 0.22 * rules.heatRate : 0;
        const heatRatio = getHeatRatio();
        // Scaled by how far the ball moved this frame (in court units), so Heat
        // per rally doesn't depend on ball speed or screen size.
        const heatTravel = Math.min(4, Math.abs(vx) / HEAT_COOL_SPEED);
        heat = Math.max(0, Math.min(HEAT_MAX, heat + (clutchBoost - (HEAT_DECAY_BASE + heatRatio * HEAT_DECAY_SCALE)) * heatTravel));

        decoyCooldown -= 1;
        if (decoyCooldown <= 0 && heat > 40 && rules.decoys) {
          decoyCooldown = Math.max(150, 300 - Math.floor(heatRatio * 100)) + Math.floor(Math.random() * 180);
          decoys.push({
            x: ballX,
            y: ballY,
            vx: vx * (1 + (Math.random() - 0.5) * 0.3),
            vy: vy * (1 + (Math.random() - 0.5) * 0.3),
            life: 45 + Math.floor(Math.random() * 20),
            maxLife: 64
          });
          if (decoys.length > 3) decoys.shift();
        }

        for (let i = decoys.length - 1; i >= 0; i--) {
          const decoy = decoys[i];
          const decoyTimeScale = 1;
          // Decoys fall and blow about like the real ball, or they would give themselves away.
          if (arenaRules.id === "freefall") decoy.vy = ArenaRules.fall(arenaRules, courtNow(), decoy.vy);
          decoy.x += (decoy.vx + (arenaRules.id === "rooftop" ? ArenaRules.drift(arenaRules, decoy.vx) : 0)) * decoyTimeScale * courtSpeedScale();
          decoy.y += decoy.vy * decoyTimeScale;
          decoy.life -= 1;
          if (arenaRules.id === "overflow") decoy.y = ((decoy.y % canvas.height) + canvas.height) % canvas.height;
          else if (arenaRules.id) {
            if (decoy.y <= courtTopAt(decoy.x) + 10) decoy.vy = Math.abs(decoy.vy);
            else if (decoy.y >= courtBottomAt(decoy.x) - 10) decoy.vy = -Math.abs(decoy.vy);
          } else if (decoy.y <= 10 || decoy.y >= canvas.height - 10) decoy.vy *= -1;
          // A decoy goes through a portal like the real ball, and fizzles on anything solid.
          if (arenaRules.id === "portal") ArenaRules.hitPortals(arenaRules, courtNow(), decoy);
          else if (OBJECT_MAPS[arenaRules.id] && ArenaRules.blocked(arenaRules, courtNow(), decoy.x, decoy.y, 8)) decoy.life = 0;
          if (decoy.life <= 0 || decoy.x < -40 || decoy.x > canvas.width + 40) {
            decoys.splice(i, 1);
          }
        }

        // Custom matches can switch individual ball tricks off.
        // So can ARCHIVE BUILD 0.1, until Heat lets the modern game in.
        const prototype = arenaRules.id === "archive" && ArenaRules.archiveQuiet(arenaRules);
        if (!rules.pulses || prototype) pulseCooldown = Math.max(pulseCooldown, 60);
        if (!rules.teleport || prototype) teleportCooldown = Math.max(teleportCooldown, 60);
        if (!rules.jukes || prototype) jukeCooldown = Math.max(jukeCooldown, 60);

        if (pulseFrames > 0) {
          pulseFrames--;
          if (pulseFrames === 0) {
            if (speedMultiplier !== 1) {
              vx /= speedMultiplier;
              vy /= speedMultiplier;
              speedMultiplier = 1;
            }
            pulseCooldown = Math.max(90, 240 - Math.floor(heatRatio * 90)) + Math.floor(Math.random() * 220);
          }
        } else if (pulseCooldown > 0) {
          pulseCooldown--;
        } else {
          pulseFrames = 30 + Math.floor(Math.random() * (40 + heatRatio * 18));
          speedMultiplier = Math.random() < 0.5 ? (1.22 + heatRatio * 0.2) : Math.max(0.7, 0.72 - heatRatio * 0.06);
          vx *= speedMultiplier;
          vy *= speedMultiplier;
          glitchPulse = Math.max(glitchPulse, 6 + Math.floor(heatRatio * 8));
        }

        if (teleportCooldown > 0) {
          teleportCooldown--;
        } else {
          const teleportFrom = { x: ballX, y: ballY, owner: ballOwner };
          ballX = canvas.width * (0.2 + Math.random() * 0.6);
          ballY = courtYAt(0.15 + Math.random() * 0.7);
          spawnCosmeticFx(teleportFrom.owner, "teleport", teleportFrom.x, teleportFrom.y, { to: { x: ballX, y: ballY } });
          // A glitch that sends the ball back the way it came makes it neutral (1 point), never an own goal.
          if (Math.random() < 0.5 + heatRatio * 0.15) { vx = -vx; ballOwner = "neutral"; }
          if (Math.random() < 0.35 + heatRatio * 0.2) vy = -vy;
          glitchPulse = Math.max(glitchPulse, 8 + Math.floor(heatRatio * 10));
          triggerCameraKick((Math.random() - 0.5) * (14 + heatRatio * 10), (Math.random() - 0.5) * (10 + heatRatio * 8), 0.012 + heatRatio * 0.01);
          if (speedMultiplier !== 1) {
            vx /= speedMultiplier;
            vy /= speedMultiplier;
            speedMultiplier = 1;
          }
          pulseFrames = 0;
          pulseCooldown = Math.max(90, 240 - Math.floor(heatRatio * 90)) + Math.floor(Math.random() * 220);
          teleportCooldown = Math.max(220, 600 - Math.floor(heatRatio * 180)) + Math.floor(Math.random() * 500);
          ballTrail = [];
          pongAudio.teleport();
        }

        if (jukeCooldown > 0) {
          jukeCooldown--;
        } else if (ballX > canvas.width * 0.25 && ballX < canvas.width * 0.75 && ballY > courtBand().top + 50 && ballY < courtBand().bottom - 50) {
          const jukeChance = 0.01 + heatRatio * 0.018 + (clutchMode ? 0.008 : 0);
          if (Math.random() < jukeChance) {
            vy = -vy * (1 + heatRatio * 0.08);
            glitchPulse = Math.max(glitchPulse, 4 + Math.floor(heatRatio * 8));
            jukeCooldown = Math.max(100, 300 - Math.floor(heatRatio * 120)) + Math.floor(Math.random() * 220);
            pongAudio.juke();
          }
        }

        const clutchVelocityScale = clutchMode ? (1.08 + GlitchProgression.getPerkStat("clutchBoost")) : 1;
        const roundTimeScale = 1;
        updateBlackHoleNexusGameplay(heatRatio);
        // FREEFALL pulls the ball down (or up); ROOFTOP's wind carries it along
        // the court without changing its speed.
        if (arenaRules.id === "freefall") vy = ArenaRules.fall(arenaRules, courtNow(), vy);
        const ballDrift = arenaRules.id === "rooftop" ? ArenaRules.drift(arenaRules, vx) : 0;
        wallSweepFromX = ballX; wallSweepFromY = ballY;
        ballX += (vx * clutchVelocityScale * roundTimeScale + ballDrift) * courtSpeedScale();
        ballY += vy * clutchVelocityScale * roundTimeScale;

        // ── Ball Sentience ─────────────────────────────────────────────────
        if (rallyHits >= 30 && rules.sentience) {
          exhaustionPhase += 0.09;
          exhaustionAmp = Math.min(0.55, (rallyHits - 30) * 0.018);
          vy += Math.sin(exhaustionPhase) * exhaustionAmp;

          // First time crossing the threshold — trigger the warning flash
          if (!drowsyWarningShown) {
            drowsyWarningTimer = 210;
            drowsyWarningShown = true;
          }
          // Spawn a new Z every ~24 frames
          drowsyZSpawnTimer--;
          if (drowsyZSpawnTimer <= 0) {
            drowsyZSpawnTimer = 22 + Math.floor(Math.random() * 14);
            const startSize = 9 + Math.random() * 7;
            drowsyZs.push({
              x:       ballX + (Math.random() - 0.5) * 16,
              y:       ballY - BALL_R - 4,
              vx:      (Math.random() - 0.5) * 0.45,
              vy:      -(0.7 + Math.random() * 0.7),
              size:    startSize,
              rot:     (Math.random() - 0.5) * 0.5,
              life:    70 + Math.floor(Math.random() * 55),
              maxLife: 70 + Math.floor(Math.random() * 55)
            });
          }
          // Advance existing Z particles
          for (let i = drowsyZs.length - 1; i >= 0; i--) {
            const z = drowsyZs[i];
            z.x    += z.vx;
            z.y    += z.vy;
            z.size  = Math.min(22, z.size + 0.07);
            z.life--;
            if (z.life <= 0) drowsyZs.splice(i, 1);
          }
        } else {
          exhaustionPhase   = 0;
          exhaustionAmp     = 0;
          drowsyZs          = [];
          drowsyZSpawnTimer = 0;
          drowsyWarningShown = false;
        }
        if (drowsyWarningTimer > 0) drowsyWarningTimer--;

        if (rules.maxSpeed && Math.abs(vx) > rules.maxSpeed) vx = Math.sign(vx) * rules.maxSpeed;
        // Speed cap — only reduce vy, never erode vx
        // FREEFALL is left out: at top speed this would flatten the ball's arc.
        const _spd = Math.hypot(vx, vy);
        if (_spd > 22 && arenaRules.id !== "freefall") {
          const maxVy = Math.sqrt(Math.max(0, 22 * 22 - vx * vx));
          if (Math.abs(vy) > maxVy) vy = Math.sign(vy) * maxVy;
        }

        const trailScale = Math.min(3, 1 + (colorCharge - 1) * 0.45);
        ballTrail.unshift({ x: ballX, y: ballY });
        if (ballTrail.length > ghostTrailLimit * trailScale) ballTrail.pop();

        // The four court maps own their top and bottom walls (they wrap, slant
        // or move); everywhere else the ball just turns round at the edge.
        let wallBounced;
        if (arenaRules.id) {
          wallBounced = arenaWalls();
        } else {
          // Turn the ball round only if it is still heading into the wall, and put
          // it back on the edge. Flipping on position alone turned a ball that
          // had not cleared the wall yet (its speed dropped between frames) back
          // into it, where it rattled until the stuck-ball rescue teleported it.
          const wallTop = BALL_R, wallBottom = canvas.height - BALL_R;
          wallBounced = false;
          if (ballY <= wallTop) {
            ballY = wallTop;
            if (vy <= 0) { vy = -vy; wallBounced = true; }
          } else if (ballY >= wallBottom) {
            ballY = wallBottom;
            if (vy >= 0) { vy = -vy; wallBounced = true; }
          }
        }
        if (wallBounced) {
          // Slanted DEFRAG blocks set the angle themselves; spite would undo it.
          if (spiteBias !== 0 && rules.sentience && arenaRules.id !== "defrag") {
            const losingCenterY = spiteBias > 0 ? rightY + paddleH / 2 : leftY + paddleH / 2;
            const pull = (losingCenterY - ballY) / canvas.height * spiteBias * 0.6;
            vy = clamp(vy + pull, -8, 8);
          }
          pongAudio.wallBounce();
          const now = Date.now();
          // Two bounces inside a second means the ball is stuck going up and down.
          // A narrowed court is crossed sooner, so the window narrows with it.
          // So does a short screen: the ball's up-and-down speed does not shrink with
          // the court, so on a phone an ordinary steep shot crosses it in under a
          // second. Scaled to a 720px court, only a truly trapped ball is that quick.
          const stuckWindow = 1000 * (courtBand().bottom - courtBand().top) / canvas.height
            * Math.min(1, canvas.height / STUCK_REFERENCE_HEIGHT);
          // (Not on FREEFALL: gravity bounces the ball off the floor all the time.)
          if (arenaRules.id === "freefall") lastWallBounceTime = 0;
          else if (now - lastWallBounceTime < stuckWindow) {
            lastWallBounceTime = 0;
            ballX = canvas.width * (0.28 + Math.random() * 0.44);
            ballY = courtYAt(0.22 + Math.random() * 0.56);
            vy = (Math.random() < 0.5 ? 1 : -1) * (3 + Math.random() * 2.5);
            if (Math.abs(vx) < 4) vx = Math.sign(vx) * 4;
            ballTrail = [];
            glitchPulse = Math.max(glitchPulse, 16);
            triggerCameraKick((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 8, 0.010);
            pongAudio.teleport();
          } else { lastWallBounceTime = now; }
        }

        if (OBJECT_MAPS[arenaRules.id]) arenaObjects();
        checkPowerupCollection();

        const leftShieldPad = powerState.blue.shieldTimer > 0 ? 18 : 0;
        const rightShieldPad = powerState.red.shieldTimer > 0 ? 18 : 0;

        // PENALTY BOX has room behind the paddles. A shot coming back off a post
        // passes its own defender (it is the shooter's problem now), and a ball
        // that was already behind a paddle is in the net, not there to be saved.
        const goalBehind = arenaRules.id === "penalty";
        const cameFromX = wallSweepFromX === null ? ballX : wallSweepFromX;
        if (ballX <= leftX + paddleW && ballY >= leftY - leftShieldPad && ballY <= leftY + paddleH + leftShieldPad && !(goalBehind && (vx > 0 || cameFromX < leftX))) {
          const returnHeat = getHeatRatio();
          const leftState = powerState.blue;
          const strikeBoost = (leftState.powerStrikeReady ? 0.22 : 0) + (arenaRules.id === "beat" ? beatReturn("left") : 0);
          vx = Math.max(4.0, Math.abs(vx)) * (1 + (returnHeat * 0.035 + Math.min(combo * 0.01, 0.08)) * rules.speedGain + strikeBoost);
          // A fast ball can be behind the paddle face when it's caught. Put it back in
          // front so this same frame can't also count the return as a goal.
          ballX = leftX + paddleW + BALL_R;
          vy += (ballY - (leftY + paddleH / 2)) * 0.04;
          vy = clamp(vy, -9, 9);
          if (leftState.shieldTimer > 0) { vx *= 0.96; vy *= 0.98; }
          heat = Math.min(HEAT_MAX, heat + HEAT_PER_HIT * rules.heatRate * (1 - GlitchProgression.getPerkStat("heatResistance")));
          rallyHits += 1; matchRallyHits++; combo += 1; comboTimer = COMBO_MAX_TIME;
          if (matchRallyHits > matchBestRally) matchBestRally = matchRallyHits;
          if (arenaRules.id) arenaOnReturn("left");
          ballOwner = "blue";
          awardXP(GlitchProgression.XP_REWARDS.paddleHit, "paddleHit", leftX + paddleW + 20, ballY);
          if (rallyHits > 0 && rallyHits % 10 === 0) {
            awardXP(GlitchProgression.XP_REWARDS.longRally, "longRally", canvas.width / 2, 40);
            if (GlitchProgression.hasPerk("packet")) { vx *= 1.10; vy *= 1.10; }
          }
          if (!aiVsAiMode) GlitchProgression.trackRally(matchRallyHits);
          if (!aiVsAiMode) GlitchRallyTape.hit(matchRallyHits, "left", ballY / canvas.height);
          if (matchRallyHits % 5 === 0 && achievementsCount()) GlitchAchievements.check();
          updateColorCharge("left"); pongAudio.paddleHitCharged(colorCharge, "blue");
          hapticHit("left", returnHeat, leftState.powerStrikeReady);
          glitchPulse = Math.max(glitchPulse, 8 + Math.min(10, Math.floor(returnHeat * 10)));
          triggerCameraKick(10 + returnHeat * 10, (Math.random() - 0.5) * (6 + returnHeat * 6), 0.008 + returnHeat * 0.012);
          impactFreezeFrames = Math.max(impactFreezeFrames, 1);
          if (leftState.powerStrikeReady) { leftState.powerStrikeReady = false; glitchPulse = Math.max(glitchPulse, 18); pongAudio.critical(); }
          if (leftState.splitReady) { leftState.splitReady = false; spawnSplitDecoys(1); }
          if (heat >= 72 && rallyHits % 4 === 0) pongAudio.critical();
          if (!bossModeActive && !bossTriggeredThisRally && !preBossActive && heat >= eyeArrivesAt()) triggerPreBoss();
          if (!bossModeActive) applyBallInstability();
        }

        if (ballX >= rightX && ballY >= rightY - rightShieldPad && ballY <= rightY + paddleH + rightShieldPad && !(goalBehind && (vx < 0 || cameFromX > rightX + paddleW))) {
          const returnHeat = getHeatRatio();
          const rightState = powerState.red;
          const strikeBoost = (rightState.powerStrikeReady ? 0.22 : 0) + (arenaRules.id === "beat" ? beatReturn("right") : 0);   // same as the left paddle
          vx = -Math.max(4.0, Math.abs(vx)) * (1 + (returnHeat * 0.035 + Math.min(combo * 0.01, 0.08)) * rules.speedGain + strikeBoost);
          ballX = rightX - BALL_R;
          vy += (ballY - (rightY + paddleH / 2)) * 0.04;
          vy = clamp(vy, -9, 9);
          if (rightState.shieldTimer > 0) { vx *= 0.96; vy *= 0.98; }
          heat = Math.min(HEAT_MAX, heat + HEAT_PER_HIT * rules.heatRate * (1 - GlitchProgression.getPerkStat("heatResistance")));
          rallyHits += 1; matchRallyHits++; combo += 1; comboTimer = COMBO_MAX_TIME;
          if (matchRallyHits > matchBestRally) matchBestRally = matchRallyHits;
          if (arenaRules.id) arenaOnReturn("right");
          ballOwner = "red";
          awardXP(GlitchProgression.XP_REWARDS.paddleHit, "paddleHit", rightX - 20, ballY);
          if (rallyHits > 0 && rallyHits % 10 === 0) awardXP(GlitchProgression.XP_REWARDS.longRally, "longRally", canvas.width / 2, 40);
          if (!aiVsAiMode) GlitchProgression.trackRally(matchRallyHits);
          if (!aiVsAiMode) GlitchRallyTape.hit(matchRallyHits, "right", ballY / canvas.height);
          if (matchRallyHits % 5 === 0 && achievementsCount()) GlitchAchievements.check();
          updateColorCharge("right"); pongAudio.paddleHitCharged(colorCharge, "red");
          hapticHit("right", returnHeat, rightState.powerStrikeReady);
          glitchPulse = Math.max(glitchPulse, 8 + Math.min(10, Math.floor(returnHeat * 10)));
          triggerCameraKick(-(10 + returnHeat * 10), (Math.random() - 0.5) * (6 + returnHeat * 6), 0.008 + returnHeat * 0.012);
          impactFreezeFrames = Math.max(impactFreezeFrames, 1);
          pongAudio.paddleHit("red");
          if (rightState.powerStrikeReady) {
            rightState.powerStrikeReady = false;
            glitchPulse = Math.max(glitchPulse, 18);
            pongAudio.critical();
          }
          if (rightState.splitReady) {
            rightState.splitReady = false;
            spawnSplitDecoys(-1);
          }
          if (heat >= 72 && rallyHits % 4 === 0) pongAudio.critical();
          if (!bossModeActive && !bossTriggeredThisRally && !preBossActive && heat >= eyeArrivesAt()) triggerPreBoss();
          if (!bossModeActive) applyBallInstability();
        }

        // ── PENALTY BOX posts ──────────────────────────────────────────────
        // Outside the goal mouth the end wall is solid. The ball keeps its colour
        // when it comes back, so a shot off the post is an own goal waiting to
        // happen for whoever hit it.
        if (arenaRules.id === "penalty" && !bossModeActive) {
          arenaBall.x = ballX; arenaBall.y = ballY; arenaBall.vx = vx; arenaBall.vy = vy;
          arenaBall.px = wallSweepFromX === null ? ballX : wallSweepFromX;
          const post = ArenaRules.posts(arenaRules, courtNow(), arenaBall);
          ballY = arenaBall.y; vy = arenaBall.vy;        // a ball in the net stays between the posts
          if (post) {
            ballX = arenaBall.x; vx = arenaBall.vx;
            glitchPulse = Math.max(glitchPulse, 12);
            triggerCameraKick(post === "left" ? 9 : -9, (Math.random() - 0.5) * 6, 0.008);
            impactFreezeFrames = Math.max(impactFreezeFrames, 1);
            pongAudio.wallBounce();
          }
        }

        // ── Scoring ────────────────────────────────────────────────────────
        if (!bossModeActive && ballX < 0) {
          const nearMissThreshold = 28;
          const missedClose = ballY > leftY - nearMissThreshold && ballY < leftY + paddleH + nearMissThreshold && (ballY < leftY || ballY > leftY + paddleH);
          if (missedClose) awardXP(GlitchProgression.XP_REWARDS.nearMiss, "nearMiss", leftX + 20, ballY);
          if (powerState.blue.shieldTimer > 0 || adminGod()) {
            powerState.blue.shieldTimer = 0;
            vx = Math.abs(vx) * 0.92; vy += (ballY - canvas.height / 2) * 0.022;
            ballX = leftX + paddleW + BALL_R + 2;
            glitchPulse = Math.max(glitchPulse, 24);
            triggerCameraKick(14, (Math.random() - 0.5) * 10, 0.014);
            impactFreezeFrames = Math.max(impactFreezeFrames, 2);
            pongAudio.paddleHit();
            hapticHit("left", 1, false);
          } else {
            const colorMatchBonusL = !rules.ownGoal ? 1 : criticalHeat ? 3 : 2;
            rightScore += ballOwner === "blue" ? colorMatchBonusL : 1;
            missMemory.left.push(ballY); if (missMemory.left.length > 3) missMemory.left.shift();
            spiteBias = Math.sign(rightScore - leftScore) * Math.min(1, Math.abs(rightScore - leftScore) * 0.4);
            awardXP(GlitchProgression.XP_REWARDS.scorePoint, "scorePoint", canvas.width * 0.75, canvas.height * 0.5);
            if (clutchMode) awardXP(GlitchProgression.XP_REWARDS.clutchPoint, "clutchPoint", canvas.width * 0.75, canvas.height * 0.4);
            matchRallyHits = 0; exhaustionPhase = 0; exhaustionAmp = 0; lastWallBounceTime = 0; drowsyZs = []; drowsyZSpawnTimer = 0; drowsyWarningShown = false;
            colorCharge = 1; lastHitSide = null; clearGlitchWalls();
            if (rightScore >= WIN_SCORE) { rightScore = Math.max(rightScore, WIN_SCORE); startFinalScoreCinematic("RIGHT"); }
            else triggerScoreShake(1);
          }
        } else if (ballX > canvas.width) {
          const nearMissThreshold = 28;
          const missedClose = ballY > rightY - nearMissThreshold && ballY < rightY + paddleH + nearMissThreshold && (ballY < rightY || ballY > rightY + paddleH);
          if (missedClose) awardXP(GlitchProgression.XP_REWARDS.nearMiss, "nearMiss", rightX - 20, ballY);
          if (powerState.red.shieldTimer > 0) {
            powerState.red.shieldTimer = 0;
            vx = -Math.abs(vx) * 0.92; vy += (ballY - canvas.height / 2) * 0.022;
            ballX = rightX - BALL_R - 2;
            glitchPulse = Math.max(glitchPulse, 24);
            triggerCameraKick(-14, (Math.random() - 0.5) * 10, 0.014);
            impactFreezeFrames = Math.max(impactFreezeFrames, 2);
            pongAudio.paddleHit();
            hapticHit("right", 1, false);
          } else {
            const colorMatchBonusR = !rules.ownGoal ? 1 : criticalHeat ? 3 : 2;
            leftScore += ballOwner === "red" ? colorMatchBonusR : 1;
            missMemory.right.push(ballY); if (missMemory.right.length > 3) missMemory.right.shift();
            spiteBias = Math.sign(rightScore - leftScore) * Math.min(1, Math.abs(rightScore - leftScore) * 0.4);
            awardXP(GlitchProgression.XP_REWARDS.scorePoint, "scorePoint", canvas.width * 0.25, canvas.height * 0.5);
            if (clutchMode) awardXP(GlitchProgression.XP_REWARDS.clutchPoint, "clutchPoint", canvas.width * 0.25, canvas.height * 0.4);
            matchRallyHits = 0; exhaustionPhase = 0; exhaustionAmp = 0; lastWallBounceTime = 0; drowsyZs = []; drowsyZSpawnTimer = 0; drowsyWarningShown = false;
            colorCharge = 1; lastHitSide = null; clearGlitchWalls();
            if (leftScore >= WIN_SCORE) { leftScore = Math.max(leftScore, WIN_SCORE); startFinalScoreCinematic("LEFT"); }
            else triggerScoreShake(-1);
          }
        }
      }

      // ── Critical Heat ──────────────────────────────────────────────────
      const wasCritical = criticalHeat;
      criticalHeat = (heat >= HEAT_CRITICAL && !bossModeActive && !roundFrozen);
      if (criticalHeat && !wasCritical) {
        criticalHeatTimer = 160; glitchPulse = Math.max(glitchPulse, 20);
        matchHitCritical = true;
        if (achievementsCount()) GlitchAchievements.count("criticalHeat");
      }
      // The app rumbles for as long as Critical Heat lasts: one pattern a second,
      // each a little over a second long (PATTERNS.critical in glitchpong-native.js).
      if (criticalHeat) {
        if (Date.now() - criticalRumbleAt >= 1000 && haptic("critical")) criticalRumbleAt = Date.now();
      } else if (wasCritical) stopRumble();
      // Track the biggest deficit the player (left side) faced this match.
      if (rightScore - leftScore > matchMaxDeficit) matchMaxDeficit = rightScore - leftScore;

      // ── Glitch Walls ───────────────────────────────────────────────────
      if (--glitchWallSpawnCooldown <= 0) {
        const hr = getHeatRatio();
        glitchWallSpawnCooldown = hr < 0.50 ? 260 + Math.floor(Math.random() * 180)
                                : hr < 0.70 ? 130 + Math.floor(Math.random() * 110)
                                :              60 + Math.floor(Math.random() * 70);
        trySpawnGlitchWall();
      }
      updateGlitchWalls();
      if (!roundFrozen) checkGlitchWallCollisions();

      // ── Pre-boss cinematic update ──────────────────────────────────────
      updatePreBoss();

      scoreFlashFrames = Math.max(0, scoreFlashFrames - 1);
      glitchPulse = Math.max(0, glitchPulse - 1);
      if (rules.fx < 1) glitchPulse = Math.min(glitchPulse, Math.round(26 * rules.fx));

      render();

      // ── Progression overlays ───────────────────────────────────────────
      if (currentScreen === "game") {
        drawHeatBar();
        drawXPBar();
        drawXPFloats();
        GlitchProgression.drainXPQueue();
        processPendingLevelUps();
        if (progScreen === "levelUp")          drawLevelUpScreen();
        else if (progScreen === "perkSelect")  drawPerkSelectScreen();
        else if (progScreen === "matchSummary") drawMatchSummary();
        drawPreBoss();
        drawCriticalHeatWarning();
        drawDrowsyWarning();
      }

      scheduleFrame();
    }

    function handleEscapeAction() {
      if (currentScreen === "game") {
        if (gameOver) { returnToMainMenu(); return; }
        if (isPaused) hidePauseMenu();
        else showPauseMenu();
        return;
      }
      if (currentScreen === "arena")      { showModeMenu();    return; }
      if (currentScreen === "difficulty") { showArenaMenu();   return; }
      if (currentScreen === "online-lobby") { disconnectOnline(); showModeMenu(); return; }
      if (currentScreen === "multiplayer" || currentScreen === "online-join") { showModeMenu(); return; }
      if (currentScreen === "custom") { showModeMenu(); return; }
      if (currentScreen === "daily") { showMainMenu(); return; }
      if (currentScreen === "settings" || currentScreen === "stats" || currentScreen === "achievements" || currentScreen === "store" || currentScreen === "mode") { showMainMenu(); return; }
      if (currentScreen === "main") exitToHost();
    }

    addListener(document, "keydown", (e) => {
      pongAudio.primeFromGesture();
      const code = e.code || "";
      // Typing in a text field (e.g. pasting a save code) shouldn't trigger game keys.
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.key !== "Escape") return;

      if ((e.key === "q" || e.key === "Q") && currentScreen === "game") {
        // The old public debug key (max Heat + summon the Eye) is now an admin
        // cheat: it does nothing unless admin mode is on (see glitchpong-admin.js).
        e.preventDefault();
        if (adminCheats()) adminHooks.spawnEye();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        if (rebindingTarget) { rebindingTarget = null; rebuildControlsPane && rebuildControlsPane(); return; }
        if (progScreen === "levelUp")      { progScreen = null; processPendingLevelUps(); return; }
        if (progScreen === "matchSummary") { progScreen = null; return; }
        if (progScreen === "perkSelect")   { return; }
        handleEscapeAction();
        return;
      }

      // ── Rebind capture ──────────────────────────────────────────────────
      if (rebindingTarget) {
        e.preventDefault();
        const reserved = ["Escape","KeyR","KeyQ","Enter"];
        if (!reserved.includes(code)) {
          keyBindings[rebindingTarget] = code;
          saveKeyBindings();
          rebindingTarget = null;
          rebuildControlsPane && rebuildControlsPane();
        }
        return;
      }

      // ── Progression screen input ────────────────────────────────────────
      if (progScreen === "perkSelect") {
        e.preventDefault();
        if (e.key === "1") { progSelectedPerk = 0; return; }
        if (e.key === "2") { progSelectedPerk = Math.min(1, progPerkOptions.length - 1); return; }
        if (e.key === "3") { progSelectedPerk = Math.min(2, progPerkOptions.length - 1); return; }
        if (e.key === "ArrowLeft"  || e.key === "a" || e.key === "A") { progSelectedPerk = Math.max(0, progSelectedPerk - 1); return; }
        if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { progSelectedPerk = Math.min(progPerkOptions.length - 1, progSelectedPerk + 1); return; }
        if (e.key === "Enter" || e.key === " ") {
          const chosen = progPerkOptions[progSelectedPerk];
          if (chosen) GlitchProgression.equipPerk(chosen.id);
          progScreen = null; processPendingLevelUps(); return;
        }
        return;
      }
      if (progScreen === "levelUp") {
        if (e.key === "Enter" || e.key === " " || e.key === "r" || e.key === "R") { progScreen = null; processPendingLevelUps(); return; }
        return;
      }
      if (progScreen === "matchSummary") {
        e.preventDefault();
        if (e.key === "Enter" || e.key === " ") { progScreen = null; processPendingLevelUps(); return; }
        if (e.key === "r" || e.key === "R") { progScreen = null; returnToMainMenu(); return; }
        return;
      }

      if (currentScreen !== "game" || isPaused) return;

      // Online you only have one paddle, so either set of movement keys moves it.
      if (onlineState.active) {
        if (code === keyBindings.p1Up || code === keyBindings.p2Up) { e.preventDefault(); onlineSendInput("up"); }
        if (code === keyBindings.p1Down || code === keyBindings.p2Down) { e.preventDefault(); onlineSendInput("down"); }
        return;
      }

      // Key bindings
      if (code === keyBindings.p1Up)   keys.w = true;
      if (code === keyBindings.p1Down) keys.s = true;
      if (code === keyBindings.p1Dash) keys.shiftLeft = true;
      if (code === keyBindings.p2Up)   keys.up = true;
      if (code === keyBindings.p2Down) keys.down = true;
      if (code === keyBindings.p2Dash) keys.shiftRight = true;

      if (!e.repeat && !aiVsAiMode) {
        if ((code === keyBindings.p1Up   && keys.shiftLeft)  || (code === keyBindings.p1Dash && keys.w)) performPaddleDash("left",  -1);
        if ((code === keyBindings.p1Down && keys.shiftLeft)  || (code === keyBindings.p1Dash && keys.s)) performPaddleDash("left",   1);
        if (twoPlayerMode && ((code === keyBindings.p2Up   && keys.shiftRight) || (code === keyBindings.p2Dash && keys.up)))   performPaddleDash("right", -1);
        if (twoPlayerMode && ((code === keyBindings.p2Down && keys.shiftRight) || (code === keyBindings.p2Dash && keys.down))) performPaddleDash("right",  1);
      }

      if (e.key === "r" || e.key === "R") {
        if (gameOver) {
          if (progScreen === "matchSummary") { progScreen = null; }
          returnToMainMenu();
        }
      }
    }, true);

    addListener(document, "keyup", (e) => {
      const code = e.code || "";
      if (onlineState.active && currentScreen === "game" && [keyBindings.p1Up, keyBindings.p1Down, keyBindings.p2Up, keyBindings.p2Down].includes(code)) {
        // letting go of "up" while "down" is still held shouldn't stop the paddle
        const wasUp = code === keyBindings.p1Up || code === keyBindings.p2Up;
        if ((onlineState.input === "up") === wasUp) onlineSendInput("stop");
        return;
      }
      // Always clear standard defaults
      if (e.key === "w" || e.key === "W") keys.w = false;
      if (e.key === "s" || e.key === "S") keys.s = false;
      if (e.key === "ArrowUp")   keys.up = false;
      if (e.key === "ArrowDown") keys.down = false;
      if (code === "ShiftLeft")  keys.shiftLeft = false;
      if (code === "ShiftRight") keys.shiftRight = false;
      // Custom bindings
      if (code === keyBindings.p1Up)   keys.w = false;
      if (code === keyBindings.p1Down) keys.s = false;
      if (code === keyBindings.p1Dash) keys.shiftLeft = false;
      if (code === keyBindings.p2Up)   keys.up = false;
      if (code === keyBindings.p2Down) keys.down = false;
      if (code === keyBindings.p2Dash) keys.shiftRight = false;
    }, true);

    // ── TOUCH CONTROLS: PLAYER 1 (left/blue paddle) ──────────────────────────
    // Activate pointer events so the canvas receives touch input.
    overlay.style.pointerEvents = "auto";
    canvas.style.pointerEvents = "auto";

    // Touch zone: in local 2P the left 48% of the screen is P1's and the right 48%
    // is P2's. With one human player the whole screen moves their paddle.
    const P1_ZONE_X = 0.48;
    const P2_ZONE_X = 0.52;
    // Swipe-to-dash: 55 px vertical in under 260 ms.
    const SWIPE_DIST = 55;
    const SWIPE_MS   = 260;

    // Create a subtle visual touch-zone hint that fades in when the game starts.
    const p1HintEl = document.createElement("div");
    p1HintEl.style.cssText = [
      "position:absolute",
      "left:0","top:0",
      "width:" + Math.round(P1_ZONE_X * 100) + "%",
      "height:100%",
      "pointer-events:none",
      "border-right:1px solid rgba(0,255,255,0.08)",
      "background:linear-gradient(90deg,rgba(0,200,255,0.04) 0%,transparent 100%)",
      "opacity:0",
      "transition:opacity 0.6s ease",
      "z-index:1"
    ].join(";");
    overlay.appendChild(p1HintEl);

    // Show the hint when game mode is selected (1P game starts).
    let p1HintVisible = false;
    function showP1Hint() {
      if (p1HintVisible) return;
      p1HintVisible = true;
      // The glow marks where a touch moves the blue paddle.
      p1HintEl.style.width = twoPlayerMode ? Math.round(P1_ZONE_X * 100) + "%" : "100%";
      p1HintEl.style.borderRight = twoPlayerMode ? "1px solid rgba(0,255,255,0.08)" : "none";
      p1HintEl.style.opacity = "1";
      // Fade hint out after 3 s so it's not distracting during play.
      setTimeout(() => { p1HintEl.style.opacity = "0"; }, 3000);
    }

    // Poll via RAF: show hint once game screen becomes active.
    let p1HintShown = false;
    function watchForGameScreen() {
      if (!p1HintShown && currentScreen === "game" && modeSelected) {
        p1HintShown = true;
        showP1Hint();
      }
      if (overlay.isConnected) requestAnimationFrame(watchForGameScreen);
    }
    requestAnimationFrame(watchForGameScreen);

    // ── Touch helpers ──
    function p1Dir(clientY) {
      // Upper half → move up (-1); lower half → move down (+1)
      return clientY < canvas.height * 0.5 ? -1 : 1;
    }

    function applyP1Dir(dir) {
      keys.w = dir < 0;
      keys.s = dir > 0;
      // Online, the paddle is moved by the referee, so tell it.
      if (onlineState.active) onlineSendInput(dir < 0 ? "up" : dir > 0 ? "down" : "stop");
    }

    function applyP2Dir(dir) {
      keys.up = dir < 0;
      keys.down = dir > 0;
    }

    // A touch whose touchend never arrived (the app was sent to the background, a
    // system gesture took the finger over) would otherwise hold its paddle for
    // good and lock every later touch out. Anything not on the glass is let go.
    function dropStaleTouches(liveTouches) {
      const live = (id) => {
        for (let i = 0; i < liveTouches.length; i++) if (liveTouches[i].identifier === id) return true;
        return false;
      };
      if (p1Touch && !live(p1Touch.id)) { applyP1Dir(0); p1Touch = null; }
      if (p2Touch && !live(p2Touch.id)) { applyP2Dir(0); p2Touch = null; }
    }

    // ── touchstart ──
    addListener(canvas, "touchstart", function(e) {
      pongAudio.primeFromGesture();
      dropStaleTouches(e.touches);
      if (currentScreen !== "game" || isPaused) return;

      // Progression overlays need real touch controls; keyboard-only prompts
      // left mobile players trapped on the match summary and level-up screens.
      if (isMobileDevice && progScreen && e.changedTouches.length) {
        const touch = e.changedTouches[0];
        const rect = canvas.getBoundingClientRect();
        const tx = (touch.clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
        const ty = (touch.clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
        e.preventDefault();

        if (progScreen === "matchSummary") {
          if (ty < canvas.height - 76) return;
          if (tx < canvas.width / 2) {
            progScreen = null;
            returnToMainMenu();
          } else {
            progScreen = null;
            processPendingLevelUps();
          }
          return;
        }

        if (progScreen === "levelUp") {
          progScreen = null;
          processPendingLevelUps();
          return;
        }

        if (progScreen === "perkSelect") {
          const { gap, cardW, cardH, startX, cardY } = perkCardLayout();
          if (ty >= cardY && ty <= cardY + cardH) {
            const index = Math.floor((tx - startX) / (cardW + gap));
            const cardX = startX + index * (cardW + gap);
            if (index >= 0 && index < progPerkOptions.length && tx >= cardX && tx <= cardX + cardW) {
              const chosen = progPerkOptions[index];
              if (chosen) GlitchProgression.equipPerk(chosen.id);
              progSelectedPerk = index;
              progScreen = null;
              processPendingLevelUps();
            }
          }
          return;
        }
      }

      if (isMobileDevice && gameOver) {
        e.preventDefault();
        returnToMainMenu();
        return;
      }

      if (gameOver || aiVsAiMode) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        // Online or against the AI you have one paddle, so the whole screen moves it.
        if ((onlineState.active || !twoPlayerMode || t.clientX < canvas.width * P1_ZONE_X) && !p1Touch) {
          e.preventDefault();
          p1Touch = {
            id: t.identifier,
            startY: t.clientY,
            startTime: Date.now()
          };
          applyP1Dir(p1Dir(t.clientY));
        } else if (twoPlayerMode && t.clientX > canvas.width * P2_ZONE_X && !p2Touch) {
          e.preventDefault();
          p2Touch = {
            id: t.identifier,
            startY: t.clientY,
            startTime: Date.now()
          };
          applyP2Dir(p1Dir(t.clientY));
        }
      }
    }, { capture: true, passive: false });

    // ── touchmove ──
    addListener(canvas, "touchmove", function(e) {
      if ((!p1Touch && !p2Touch) || currentScreen !== "game" || isPaused || gameOver || aiVsAiMode) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (p1Touch && t.identifier === p1Touch.id) {
          e.preventDefault();
          applyP1Dir(p1Dir(t.clientY));
          const dy = t.clientY - p1Touch.startY;
          const dt = Date.now() - p1Touch.startTime;
          // (no dash online: the referee's game has none)
          if (!onlineState.active && Math.abs(dy) >= SWIPE_DIST && dt <= SWIPE_MS && leftDashCooldown === 0) {
            performPaddleDash("left", dy < 0 ? -1 : 1);
            p1Touch.startY = t.clientY;
            p1Touch.startTime = Date.now();
          }
        } else if (p2Touch && t.identifier === p2Touch.id) {
          e.preventDefault();
          applyP2Dir(p1Dir(t.clientY));
          const dy = t.clientY - p2Touch.startY;
          const dt = Date.now() - p2Touch.startTime;
          if (Math.abs(dy) >= SWIPE_DIST && dt <= SWIPE_MS && rightDashCooldown === 0) {
            performPaddleDash("right", dy < 0 ? -1 : 1);
            p2Touch.startY = t.clientY;
            p2Touch.startTime = Date.now();
          }
        }
      }
    }, { capture: true, passive: false });

    // ── touchend / touchcancel ──
    function p1TouchRelease(e) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const id = e.changedTouches[i].identifier;
        if (p1Touch && id === p1Touch.id) {
          applyP1Dir(0);
          p1Touch = null;
        }
        if (p2Touch && id === p2Touch.id) {
          keys.up = false;
          keys.down = false;
          p2Touch = null;
        }
      }
    }
    addListener(canvas, "touchend",    p1TouchRelease, { capture: true, passive: true });
    addListener(canvas, "touchcancel", p1TouchRelease, { capture: true, passive: true });

    // Also release P1 touch state when player hits Escape to pause.
    addListener(document, "keydown", (e) => {
      if (e.key === "Escape" && currentScreen === "game") {
        keys.w = false; keys.s = false; keys.up = false; keys.down = false;
        p1Touch = null; p2Touch = null;
      }
    }, true);

    // Portrait-mode overlay inside the game canvas (shown when device is rotated wrong).
    const portraitWarnEl = document.createElement("div");
    portraitWarnEl.style.cssText = [
      "position:absolute","inset:0","z-index:9999",
      "background:#05060d",
      "display:none",
      "flex-direction:column",
      "align-items:center",
      "justify-content:center",
      "gap:20px",
      "color:#71efff",
      "font-family:monospace",
      "font-size:18px",
      "letter-spacing:3px",
      "text-align:center",
      "padding:32px",
      "pointer-events:none"
    ].join(";");
    portraitWarnEl.innerHTML = [
      "<div style='font-size:52px'>&#8635;</div>",
      "<div style='font-family:VT323,monospace;font-size:36px;color:#71efff;letter-spacing:4px'>ROTATE DEVICE</div>",
      "<div style='font-size:12px;color:#8fb1c9;letter-spacing:2px'>GLITCH PONG REQUIRES LANDSCAPE</div>"
    ].join("");
    overlay.appendChild(portraitWarnEl);

    function checkOrientation() {
      const isPortrait = window.innerHeight > window.innerWidth;
      portraitWarnEl.style.display = isPortrait ? "flex" : "none";
    }
    checkOrientation();
    addListener(window, "resize", checkOrientation, true);
    addListener(window, "orientationchange", checkOrientation, true);

    refreshPauseAudioIndicators();
    showMainMenu();
    resetPositions();
    loop();
  }


  function startBreakout() {
    const shell = installBaseShell("DOM BREAKOUT", "DOM BREAKOUT // Mouse or ← →");
    const { d, w, canvas, ctx, updateHUD: setHud, state, addListener } = shell;

    const originalImageStyles = [];
    let paddle = { w: 160, h: 14, x: 0, y: 0 };
    let ball = { x: 0, y: 0, r: 10, vx: 0, vy: 0, speed: 7.8 };
    let game = {
      score: 0,
      lives: 3,
      running: true,
      bricks: [],
      keys: { left:false, right:false },
      mouseX:null,
      message:"PRESS SPACE BAR TO LAUNCH BALL",
      glitchTick:0,
      sweepPhase:0,
      launched:false,
      wave:1,
      safetyBackdrop:false
    };

    const GRID_ROWS = 6;
    const GRID_COLS = 12;
    const GRID_TOTAL = GRID_ROWS * GRID_COLS;

    function safeRoundRect(x, y, w, h, r) {
      const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    function colorForRow(row, maxRow) {
      const rowRatio = maxRow <= 0 ? 0 : row / maxRow;
      return 8 + rowRatio * 205;
    }

    function makeFallbackBrick(idx) {
      return {
        image: null,
        fallback: true,
        x:0, y:0, w:0, h:0,
        destroyed:false,
        flash:0,
        row:0,
        colorHue: 0,
        idx
      };
    }

    function collectImageBricks() {
      const sourceImages = Array.from(d.images)
        .filter((img) => {
          if (!img || !img.getBoundingClientRect) return false;
          const cs = w.getComputedStyle(img);
          if (cs.display === "none" || cs.visibility === "hidden") return false;
          const r = img.getBoundingClientRect();
          const naturalW = img.naturalWidth || r.width || 0;
          const naturalH = img.naturalHeight || r.height || 0;
          if (naturalW < 24 || naturalH < 20) return false;
          return !!(img.currentSrc || img.src);
        });

      sourceImages.forEach((img) => {
        originalImageStyles.push({
          el: img,
          opacity: img.style.opacity,
          filter: img.style.filter,
          outline: img.style.outline,
          transition: img.style.transition
        });
        img.style.transition = "opacity .18s ease, filter .18s ease";
        img.style.opacity = "0.03";
        img.style.filter = "grayscale(0.45) brightness(0.42) saturate(0.72)";
        img.style.outline = "1px solid rgba(86,224,255,0.04)";
      });

      const bricks = [];
      game.safetyBackdrop = safetyMode && sourceImages.length < GRID_TOTAL;

      if (sourceImages.length >= GRID_TOTAL) {
        for (let i = 0; i < GRID_TOTAL; i += 1) {
          bricks.push({
            image: sourceImages[i],
            fallback: false,
            x:0, y:0, w:0, h:0,
            destroyed:false,
            flash:0,
            row:0,
            colorHue:0,
            idx:i
          });
        }
      } else if (sourceImages.length > 0 && !safetyMode) {
        for (let i = 0; i < GRID_TOTAL; i += 1) {
          bricks.push({
            image: sourceImages[i % sourceImages.length],
            fallback: false,
            x:0, y:0, w:0, h:0,
            destroyed:false,
            flash:0,
            row:0,
            colorHue:0,
            idx:i
          });
        }
      } else {
        for (let i = 0; i < Math.min(sourceImages.length, GRID_TOTAL); i += 1) {
          bricks.push({
            image: sourceImages[i],
            fallback: false,
            x:0, y:0, w:0, h:0,
            destroyed:false,
            flash:0,
            row:0,
            colorHue:0,
            idx:i
          });
        }
        while (bricks.length < GRID_TOTAL) {
          bricks.push(makeFallbackBrick(bricks.length));
        }
      }

      return bricks;
    }

    function layoutBricks() {
      const live = game.bricks.filter((b) => !b.destroyed);

      const sidePadding = 10;
      const gapX = 4;
      const gapY = 6;
      const hudBottomSafe = 118;
      const topOffset = hudBottomSafe;
      const usableWidth = canvas.width - sidePadding * 2;

      const brickW = Math.floor((usableWidth - gapX * (GRID_COLS - 1)) / GRID_COLS);
      const brickH = Math.max(22, Math.min(34, Math.floor(brickW * 0.46)));

      const totalRowWidth = brickW * GRID_COLS + gapX * (GRID_COLS - 1);
      const startX = Math.max(8, Math.floor((canvas.width - totalRowWidth) / 2));

      const maxRow = GRID_ROWS - 1;
      live.forEach((b, i) => {
        const row = Math.floor(i / GRID_COLS);
        const col = i % GRID_COLS;
        b.row = row;
        b.w = brickW;
        b.h = brickH;
        b.x = startX + col * (brickW + gapX);
        b.y = topOffset + row * (brickH + gapY);
        b.colorHue = colorForRow(row, maxRow);
      });
    }

    function resetPaddle() {
      paddle.x = (canvas.width - paddle.w) / 2;
      paddle.y = canvas.height - 58;
    }

    function resetBall() {
      game.launched = false;
      ball.x = paddle.x + paddle.w / 2;
      ball.y = paddle.y - ball.r - 2;
      ball.vx = 0;
      ball.vy = 0;
    }

    function launchBall() {
      if (game.launched || !game.running) return;
      game.launched = true;
      const angle = (Math.random() * 1.0) - 0.5;
      const direction = Math.random() > 0.5 ? 1 : -1;
      ball.vx = Math.sin(angle) * ball.speed * direction;
      ball.vy = -Math.cos(angle) * ball.speed;
      if (Math.abs(ball.vx) < 2.2) ball.vx = (ball.vx < 0 ? -1 : 1) * 2.6;
      game.message = `WAVE ${game.wave} LIVE`;
    }

    function remainingBricks() {
      return game.bricks.filter((b) => !b.destroyed).length;
    }

    function drawBackdrop() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
      if (game.safetyBackdrop) {
        bg.addColorStop(0, "rgba(2,4,8,0.86)");
        bg.addColorStop(1, "rgba(0,0,0,0.92)");
      } else {
        bg.addColorStop(0, "rgba(16,18,24,0.28)");
        bg.addColorStop(1, "rgba(6,8,14,0.48)");
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const vignette = ctx.createRadialGradient(canvas.width / 2, canvas.height * 0.55, 60, canvas.width / 2, canvas.height * 0.55, canvas.width * 0.7);
      vignette.addColorStop(0, "rgba(255,255,255,0.00)");
      vignette.addColorStop(1, game.safetyBackdrop ? "rgba(0,0,0,0.34)" : "rgba(0,0,0,0.18)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let y = 0; y < canvas.height; y += 5) {
        ctx.fillStyle = y % 10 === 0 ? "rgba(255,255,255,0.016)" : "rgba(255,255,255,0.010)";
        ctx.fillRect(0, y, canvas.width, 1);
      }

      if (game.glitchTick % 180 < 7) {
        const glitchY = 100 + ((game.glitchTick * 13) % Math.max(40, canvas.height - 220));
        ctx.fillStyle = "rgba(86,224,255,0.06)";
        ctx.fillRect(0, glitchY, canvas.width, 3);
        ctx.fillStyle = "rgba(255,79,216,0.04)";
        ctx.fillRect(0, glitchY + 4, canvas.width, 2);
      }

      game.sweepPhase += 0.012;
      const sweepX = (Math.sin(game.sweepPhase) * 0.5 + 0.5) * canvas.width;
      const sweep = ctx.createLinearGradient(sweepX - 180, 0, sweepX + 180, 0);
      sweep.addColorStop(0, "rgba(255,255,255,0)");
      sweep.addColorStop(0.45, "rgba(86,224,255,0.015)");
      sweep.addColorStop(0.55, "rgba(255,79,216,0.018)");
      sweep.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sweep;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    function drawFallbackPattern(brick) {
      const hue = brick.colorHue;
      const grad = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + brick.h);
      grad.addColorStop(0, `hsla(${hue}, 90%, 58%, 0.85)`);
      grad.addColorStop(0.55, `hsla(${hue + 18}, 85%, 46%, 0.70)`);
      grad.addColorStop(1, "rgba(8,12,20,0.72)");
      ctx.fillStyle = grad;
      ctx.fillRect(brick.x, brick.y, brick.w, brick.h);

      for (let y = brick.y + 2; y < brick.y + brick.h; y += 5) {
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.fillRect(brick.x, y, brick.w, 1);
      }

      const miniW = Math.max(8, Math.floor(brick.w * 0.17));
      const miniH = Math.max(4, Math.floor(brick.h * 0.18));
      const miniGap = 3;
      const cols = 4;
      for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const x = brick.x + 6 + col * (miniW + miniGap);
          const y = brick.y + 7 + row * (miniH + miniGap);
          ctx.fillStyle = `hsla(${hue + row * 10 + col * 4}, 96%, ${58 - row * 5}%, 0.88)`;
          ctx.fillRect(x, y, miniW, miniH);
        }
      }
    }

    function drawBrick(brick) {
      if (brick.destroyed) return;

      const radius = 6;
      ctx.save();
      safeRoundRect(brick.x, brick.y, brick.w, brick.h, radius);
      ctx.clip();

      if (brick.fallback || !brick.image) {
        drawFallbackPattern(brick);
      } else {
        try {
          ctx.drawImage(brick.image, brick.x, brick.y, brick.w, brick.h);
        } catch {
          drawFallbackPattern(brick);
        }

        const tint = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + brick.h);
        tint.addColorStop(0, `hsla(${brick.colorHue}, 95%, 60%, 0.30)`);
        tint.addColorStop(0.45, `hsla(${brick.colorHue + 18}, 85%, 50%, 0.10)`);
        tint.addColorStop(1, "rgba(8,12,20,0.22)");
        ctx.fillStyle = tint;
        ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
      }

      for (let y = brick.y + 2; y < brick.y + brick.h; y += 6) {
        ctx.fillStyle = "rgba(255,255,255,0.04)";
        ctx.fillRect(brick.x, y, brick.w, 1);
      }

      if ((game.glitchTick + brick.idx * 5) % 240 < 3) {
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(brick.x, brick.y + brick.h * 0.35, brick.w, 2);
        ctx.fillStyle = "rgba(255,79,216,0.08)";
        ctx.fillRect(brick.x, brick.y + brick.h * 0.35 + 3, brick.w * 0.78, 2);
      }

      if (brick.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${brick.flash / 10})`;
        ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
        brick.flash -= 1;
      }

      ctx.restore();

      ctx.strokeStyle = `hsla(${brick.colorHue + 8}, 92%, 70%, 0.38)`;
      ctx.lineWidth = 1.1;
      safeRoundRect(brick.x, brick.y, brick.w, brick.h, radius);
      ctx.stroke();
    }

    function drawBricks() {
      game.bricks.forEach(drawBrick);
    }

    function drawPaddle() {
      const px = paddle.x;
      const py = paddle.y;
      const grad = ctx.createLinearGradient(px, py, px, py + paddle.h);
      grad.addColorStop(0, "#1aa6ff");
      grad.addColorStop(1, "#0b73d2");
      ctx.fillStyle = grad;
      ctx.shadowColor = "rgba(26,166,255,0.22)";
      ctx.shadowBlur = 18;
      safeRoundRect(px, py, paddle.w, paddle.h, 6);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = "rgba(255,255,255,0.16)";
      safeRoundRect(px + 6, py + 3, paddle.w - 12, 4, 3);
      ctx.fill();

      if (game.glitchTick % 150 < 3) {
        ctx.fillStyle = "rgba(255,79,216,0.16)";
        ctx.fillRect(px + 14, py + 2, paddle.w * 0.42, 2);
      }
    }

    function drawBall() {
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fillStyle = "#f3f3f3";
      ctx.shadowColor = "rgba(255,255,255,0.42)";
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.shadowBlur = 0;

      if (game.glitchTick % 90 < 4) {
        ctx.beginPath();
        ctx.arc(ball.x + 3, ball.y, ball.r * 0.92, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,79,216,0.10)";
        ctx.fill();
      }
    }

    function drawFrame() {
      ctx.strokeStyle = "rgba(86,224,255,0.10)";
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

      ctx.strokeStyle = "rgba(255,255,255,0.03)";
      ctx.lineWidth = 1;
      ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
    }

    function flashBrick(brick) {
      brick.flash = 8;
    }

    function renderHud() {
      setHud(
        `DOM BREAKOUT // SCORE: <span style="color:#7ef9ff">${game.score}</span> // LIVES: <span style="color:#ffd166">${game.lives}</span> // WAVE: <span style="color:#9ee7ff">${game.wave}</span> // BLOCKS: <span style="color:#ff8fab">${remainingBricks()}</span> // ${game.message}`
      );
    }

    function restoreImages() {
      originalImageStyles.forEach((item) => {
        if (!item.el || !item.el.style) return;
        item.el.style.opacity = item.opacity || "";
        item.el.style.filter = item.filter || "";
        item.el.style.outline = item.outline || "";
        item.el.style.transition = item.transition || "";
      });
    }

    function restart() {
      restoreImages();
      game.score = 0;
      game.lives = 3;
      game.wave = 1;
      game.running = true;
      game.launched = false;
      game.message = "PRESS SPACE BAR TO LAUNCH BALL";
      game.bricks = collectImageBricks();
      layoutBricks();
      resetPaddle();
      resetBall();
    }

    function loadNextWave() {
      restoreImages();
      game.wave += 1;
      game.running = true;
      game.launched = false;
      game.message = "WAVE CLEARED // PRESS SPACE BAR TO LAUNCH";
      game.bricks = collectImageBricks();
      layoutBricks();
      resetPaddle();
      resetBall();
    }

    function collideBrick(brick) {
      return (
        ball.x + ball.r > brick.x &&
        ball.x - ball.r < brick.x + brick.w &&
        ball.y + ball.r > brick.y &&
        ball.y - ball.r < brick.y + brick.h
      );
    }

    function step() {
      game.glitchTick += 1;

      if (game.mouseX != null) {
        paddle.x = clamp(game.mouseX - paddle.w / 2, 16, canvas.width - paddle.w - 16);
      } else {
        if (game.keys.left) paddle.x -= 10;
        if (game.keys.right) paddle.x += 10;
        paddle.x = clamp(paddle.x, 16, canvas.width - paddle.w - 16);
      }

      if (!game.launched) {
        ball.x = paddle.x + paddle.w / 2;
        ball.y = paddle.y - ball.r - 2;
      }

      if (game.running && game.launched) {
        ball.x += ball.vx;
        ball.y += ball.vy;

        if (ball.x - ball.r <= 0) {
          ball.x = ball.r;
          ball.vx *= -1;
        }
        if (ball.x + ball.r >= canvas.width) {
          ball.x = canvas.width - ball.r;
          ball.vx *= -1;
        }
        if (ball.y - ball.r <= 0) {
          ball.y = ball.r;
          ball.vy *= -1;
        }

        if (ball.y - ball.r > canvas.height) {
          game.lives -= 1;
          game.message = "SIGNAL LOST // PRESS SPACE BAR TO LAUNCH";
          if (game.lives <= 0) {
            game.running = false;
            game.launched = false;
            game.message = "GAME OVER // PRESS R";
          } else {
            resetPaddle();
            resetBall();
          }
        }

        if (ball.y + ball.r >= paddle.y && ball.x >= paddle.x && ball.x <= paddle.x + paddle.w && ball.vy > 0) {
          const impact = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
          ball.vx = impact * 8.2;
          ball.vy = -Math.abs(ball.vy);
          ball.y = paddle.y - ball.r - 1;
          game.message = `WAVE ${game.wave} LIVE`;
        }

        for (const brick of game.bricks) {
          if (brick.destroyed) continue;
          if (collideBrick(brick)) {
            brick.destroyed = true;
            flashBrick(brick);
            game.score += 50;
            ball.vy *= -1;
            game.message = "BRICK CORRUPTED";
            break;
          }
        }

        if (remainingBricks() === 0 && game.bricks.length) {
          loadNextWave();
        }
      }

      drawBackdrop();
      drawBricks();
      drawPaddle();
      drawBall();
      drawFrame();
      renderHud();

      state.raf = requestAnimationFrame(step);
    }

    const baseCleanup = window.__glitchcadeCleanup;
    window.__glitchcadeCleanup = function() {
      restoreImages();
      if (baseCleanup) baseCleanup();
    };

    addListener(document, "mousemove", (e) => {
      game.mouseX = e.clientX;
    }, true);

    addListener(document, "keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") game.keys.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") game.keys.right = true;
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        launchBall();
      }
      if (e.key === "Escape") window.__glitchcadeCleanup && window.__glitchcadeCleanup();
      if (e.key === "r" || e.key === "R") restart();
    }, true);

    addListener(document, "keyup", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") game.keys.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") game.keys.right = false;
    }, true);

    restart();
    step();
  }


  function startInvaders() {
    const shell = installBaseShell("DOM SPACE INVADERS", "DOM INVADERS // ← → move // Space shoot");
    const { d, w, overlay, canvas, ctx, updateHUD, state, addListener } = shell;

    const sources = Array.from(d.querySelectorAll("img, svg, canvas, [role='img']"))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 16 && r.height > 16;
      })
      .slice(0, 24);

    const invaders = [];
    const bullets = [];
    const enemyBullets = [];
    let score = 0;
    let lives = 3;
    let wave = 1;
    let moveDir = 1;
    let cooldown = 0;
    const player = { x: canvas.width / 2 - 25, y: canvas.height - 60, w: 50, h: 18 };
    const keys = { left:false, right:false, shoot:false };

    function buildInvaders() {
      invaders.length = 0;
      const cols = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(Math.max(sources.length, 12)))));
      const brickW = 70;
      const brickH = 54;
      const gap = 14;
      const startX = Math.max(30, (canvas.width - ((brickW + gap) * cols - gap)) / 2);
      const rows = 4;
      let idx = 0;
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const source = sources[idx % Math.max(sources.length, 1)];
          invaders.push({
            x: startX + col * (brickW + gap),
            y: 110 + row * (brickH + gap),
            w: brickW,
            h: brickH,
            source,
            alive: true,
            boss: false
          });
          idx += 1;
        }
      }
      if (invaders.length) {
        invaders[0].boss = true;
        invaders[0].w = 110;
        invaders[0].h = 82;
      }
    }

    function drawPlayer() {
      const grad = ctx.createLinearGradient(player.x, player.y, player.x, player.y + player.h);
      grad.addColorStop(0, "#7ef9ff");
      grad.addColorStop(1, "#42c9ff");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(player.x, player.y, player.w, player.h, 8);
      ctx.fill();
      ctx.fillRect(player.x + player.w / 2 - 4, player.y - 10, 8, 12);
    }

    function drawInvaders() {
      invaders.forEach((inv) => {
        if (!inv.alive) return;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(inv.x, inv.y, inv.w, inv.h, 10);
        ctx.clip();
        try {
          if (inv.source && inv.source.tagName === "IMG") ctx.drawImage(inv.source, inv.x, inv.y, inv.w, inv.h);
          else {
            ctx.fillStyle = inv.boss ? "rgba(255,79,216,0.28)" : "rgba(86,224,255,0.28)";
            ctx.fillRect(inv.x, inv.y, inv.w, inv.h);
          }
        } catch {
          ctx.fillStyle = inv.boss ? "rgba(255,79,216,0.28)" : "rgba(86,224,255,0.28)";
          ctx.fillRect(inv.x, inv.y, inv.w, inv.h);
        }
        ctx.fillStyle = inv.boss ? "rgba(255,79,216,0.18)" : "rgba(6,10,18,0.18)";
        ctx.fillRect(inv.x, inv.y, inv.w, inv.h);
        ctx.restore();
        ctx.strokeStyle = inv.boss ? "rgba(255,79,216,0.55)" : "rgba(126,249,255,0.36)";
        ctx.strokeRect(inv.x, inv.y, inv.w, inv.h);
      });
    }

    function drawProjectiles() {
      bullets.forEach((b) => {
        ctx.fillStyle = "#7ef9ff";
        ctx.fillRect(b.x, b.y, 4, 16);
      });
      enemyBullets.forEach((b) => {
        ctx.fillStyle = "#ff8fab";
        ctx.fillRect(b.x, b.y, 4, 14);
      });
    }

    function loop() {
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle = "rgba(4,8,18,0.18)";
      ctx.fillRect(0,0,canvas.width,canvas.height);

      for (let y = 0; y < canvas.height; y += 6) {
        ctx.fillStyle = 'rgba(255,255,255,0.025)';
        ctx.fillRect(0, y, canvas.width, 1);
      }

      if (keys.left) player.x -= 8;
      if (keys.right) player.x += 8;
      player.x = clamp(player.x, 12, canvas.width - player.w - 12);

      if (keys.shoot && cooldown <= 0) {
        bullets.push({ x: player.x + player.w / 2 - 2, y: player.y - 14 });
        cooldown = 12;
      }
      if (cooldown > 0) cooldown -= 1;

      let edgeHit = false;
      invaders.forEach((inv) => {
        if (!inv.alive) return;
        inv.x += moveDir * (inv.boss ? 0.8 : 1.4);
        if (inv.x <= 10 || inv.x + inv.w >= canvas.width - 10) edgeHit = true;
      });
      if (edgeHit) {
        moveDir *= -1;
        invaders.forEach((inv) => { if (inv.alive) inv.y += 16; });
      }

      bullets.forEach((b) => b.y -= 10);
      enemyBullets.forEach((b) => b.y += 6);

      if (Math.random() < 0.04) {
        const shooters = invaders.filter((inv) => inv.alive);
        if (shooters.length) {
          const s = shooters[Math.floor(Math.random() * shooters.length)];
          enemyBullets.push({ x: s.x + s.w / 2, y: s.y + s.h });
        }
      }

      for (let i = bullets.length - 1; i >= 0; i -= 1) {
        const b = bullets[i];
        if (b.y < -20) { bullets.splice(i, 1); continue; }
        for (const inv of invaders) {
          if (!inv.alive) continue;
          if (b.x >= inv.x && b.x <= inv.x + inv.w && b.y >= inv.y && b.y <= inv.y + inv.h) {
            inv.alive = false;
            bullets.splice(i, 1);
            score += inv.boss ? 150 : 40;
            break;
          }
        }
      }

      for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
        const b = enemyBullets[i];
        if (b.y > canvas.height + 20) { enemyBullets.splice(i, 1); continue; }
        if (b.x >= player.x && b.x <= player.x + player.w && b.y >= player.y && b.y <= player.y + player.h) {
          enemyBullets.splice(i, 1);
          lives -= 1;
        }
      }

      if (lives <= 0) {
        updateHUD(`DOM INVADERS // GAME OVER // SCORE: <span style="color:#ff8fab">${score}</span>`);
      } else {
        const aliveCount = invaders.filter((inv) => inv.alive).length;
        if (aliveCount === 0) {
          wave += 1;
          score += 200;
          buildInvaders();
        }
        updateHUD(`DOM INVADERS // SCORE: <span style="color:#7ef9ff">${score}</span> // LIVES: <span style="color:#ffd166">${lives}</span> // WAVE: <span style="color:#ff8fab">${wave}</span>`);
        drawInvaders();
        drawProjectiles();
        drawPlayer();
        state.raf = requestAnimationFrame(loop);
      }
    }

    addListener(document, "keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
      if (e.key === " " || e.code === "Space") keys.shoot = true;
      if (e.key === "Escape") window.__glitchcadeCleanup && window.__glitchcadeCleanup();
      if (e.key === "r" || e.key === "R") {
        score = 0; lives = 3; wave = 1; bullets.length = 0; enemyBullets.length = 0; buildInvaders();
      }
    }, true);

    addListener(document, "keyup", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
      if (e.key === " " || e.code === "Space") keys.shoot = false;
    }, true);

    buildInvaders();
    loop();
  }

  function startSnake() {
    const shell = installBaseShell("DOM SNAKE", "DOM SNAKE // Arrow keys");
    const { d, canvas, ctx, updateHUD, state, addListener, addTimer } = shell;

    const points = Array.from(d.querySelectorAll("a, button, img, p, h1, h2, h3, li"))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { x: Math.max(20, Math.min(window.innerWidth - 20, r.left + r.width / 2)), y: Math.max(100, Math.min(window.innerHeight - 40, r.top + r.height / 2)) };
      })
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

    const cell = 22;
    let dir = { x: 1, y: 0 };
    let nextDir = { x: 1, y: 0 };
    let snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }];
    let food = { x: 14, y: 10 };
    let score = 0;
    let dead = false;

    function gridW() { return Math.floor(canvas.width / cell); }
    function gridH() { return Math.floor(canvas.height / cell); }

    function placeFood() {
      if (points.length) {
        const p = points[Math.floor(Math.random() * points.length)];
        food = { x: Math.floor(p.x / cell), y: Math.floor(p.y / cell) };
      } else {
        food = { x: Math.floor(Math.random() * Math.max(8, gridW() - 2)), y: Math.floor(5 + Math.random() * Math.max(8, gridH() - 7)) };
      }
    }

    function draw() {
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle = "rgba(4,8,18,0.18)";
      ctx.fillRect(0,0,canvas.width,canvas.height);

      for (let y = 0; y < canvas.height; y += 6) {
        ctx.fillStyle = 'rgba(255,255,255,0.025)';
        ctx.fillRect(0, y, canvas.width, 1);
      }

      ctx.fillStyle = "#ff8fab";
      ctx.fillRect(food.x * cell, food.y * cell, cell - 2, cell - 2);

      snake.forEach((part, index) => {
        ctx.fillStyle = index === 0 ? "#7ef9ff" : "#42c9ff";
        ctx.fillRect(part.x * cell, part.y * cell, cell - 2, cell - 2);
      });

      updateHUD(`DOM SNAKE // SCORE: <span style="color:#7ef9ff">${score}</span>${dead ? ' // <span style="color:#ff8fab">GAME OVER // PRESS R</span>' : ''}`);
    }

    function step() {
      if (dead) { draw(); return; }

      dir = nextDir;
      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

      if (head.x < 0 || head.y < 4 || head.x >= gridW() || head.y >= gridH() ||
          snake.some((part) => part.x === head.x && part.y === head.y)) {
        dead = true;
        draw();
        return;
      }

      snake.unshift(head);

      if (head.x === food.x && head.y === food.y) {
        score += 10;
        placeFood();
      } else {
        snake.pop();
      }

      draw();
    }

    addListener(document, "keydown", (e) => {
      if (e.key === "ArrowUp" && dir.y !== 1) nextDir = { x: 0, y: -1 };
      if (e.key === "ArrowDown" && dir.y !== -1) nextDir = { x: 0, y: 1 };
      if (e.key === "ArrowLeft" && dir.x !== 1) nextDir = { x: -1, y: 0 };
      if (e.key === "ArrowRight" && dir.x !== -1) nextDir = { x: 1, y: 0 };
      if (e.key === "Escape") window.__glitchcadeCleanup && window.__glitchcadeCleanup();
      if (e.key === "r" || e.key === "R") {
        dir = { x: 1, y: 0 };
        nextDir = { x: 1, y: 0 };
        snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }];
        score = 0;
        dead = false;
        placeFood();
      }
    }, true);

    placeFood();
    draw();
    const interval = setInterval(step, 110);
    addTimer(interval);
    const baseCleanup = window.__glitchcadeCleanup;
    window.__glitchcadeCleanup = function() {
      clearInterval(interval);
      if (baseCleanup) baseCleanup();
    };
  }

  commonTransition().then(() => {
    if (gameId === "true-dom-pong") startPong(options);
    else if (gameId === "cursor-arena") startCursorArena();
    else if (gameId === "dodge-grid") startDodgeGrid();
    else if (gameId === "dom-breakout") startBreakout();
    else if (gameId === "dom-space-invaders") startInvaders();
    else if (gameId === "dom-snake") startSnake();
    else throw new Error(`Unknown Glitchcade game: ${gameId}`);
  });
}





(function initGlitchPongSite() {
  function bootGlitchPongSite(extraOptions = {}) {
    if (window.__glitchcadeCleanup) return false;
    injectGameById('true-dom-pong', Object.assign({
      glitchFx: true,
      safetyMode: false,
      audioUserInitiated: true,
      introVoiceDelayMs: 3000,
      introVoiceStartAtMs: Date.now()
    }, extraOptions));
    return true;
  }

  // Must run inside the user-gesture handler (iOS requires this).
  function unlockGestureAudio() {
    try {
      const existing = window.__glitchPongAudioContext;
      const ctx = existing && existing.state !== 'closed' ? existing : new (window.AudioContext || window.webkitAudioContext)();
      window.__glitchPongAudioContext = ctx;
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      ctx.resume().catch(() => {});
    } catch (e) {}
  }

  // Lets a host page (the Glitchcade) start the game and get control back on exit.
  window.GlitchPong = {
    unlockAudio: unlockGestureAudio,
    launch(options = {}) {
      return bootGlitchPongSite(options);
    },
    isRunning() {
      return !!window.__glitchcadeCleanup;
    }
  };

  function initLandingPage() {
    if (document.getElementById('glitchcade')) return;
    const landing = document.getElementById('gpLanding');
    if (!landing) {
      bootGlitchPongSite();
      return;
    }

    let started = false;
    function startFromLanding() {
      if (started) return;
      started = true;
      unlockGestureAudio();
      document.body.classList.add('game-starting');
      setTimeout(() => {
        landing.style.display = 'none';
        bootGlitchPongSite();
      }, 360);
    }

    document.querySelectorAll('#playNowTop, #playNowHero').forEach((button) => {
      button.addEventListener('click', startFromLanding);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLandingPage, { once: true });
  } else {
    initLandingPage();
  }
})();
