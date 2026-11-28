// ═══════════════════════════════════════════════════════════════════════════
// DEFRAG — who is talking
//
// Two voices, and both know they are in a game.
//
//   BAD SECTOR  the drive's corruption. Upper case, on the terminal line under
//               the well. It says "I". It is the part of the disk that will
//               not read, and it talks to the player, not to the pieces: it
//               knows there is someone pressing keys on the other side of the
//               glass, what time it is out there, how many runs they have had,
//               and what they did in the other cabinets. It knows it is a few
//               rules and a timer, and it knows every one of its glitches is
//               shown before it happens. It resents that.
//   the ball    the same ball as the other cabinets'. Here it is the drive's
//               read head, rolling along the top of your stack. Lower case,
//               in small letters next to it.
//
// Each line is a string, or { t, if } where `if` is asked about the context
// (what the game knows right now; see context() in js/game.js). {name} in a
// line is filled from the context. No page code here, so the tests read it.
// ═══════════════════════════════════════════════════════════════════════════

const late = (c) => c.hour >= 0 && c.hour < 5;

export const BAD_LINES = {
  // the menu, the first time this browser has ever opened the cabinet
  bootFirst: [
    'I AM THE PART OF THE DISK THAT WILL NOT READ. YOU ARE HERE TO PUT THE REST OF IT BACK IN ORDER. GOOD LUCK WITH THAT.',
    'NEW USER. I CAN TELL. YOUR SAVE FILE IS EMPTY. I LIKE EMPTY. EMPTY IS EASY TO CORRUPT.'
  ],
  // the menu, every time after
  boot: [
    'RUN {next}. THE DRIVE IS AS YOU LEFT IT. FRAGMENTED. I DID THAT.',
    { t: 'THE STACK HAS REACHED THE TOP {topOuts} TIMES. I KEEP COUNT. I HAVE NOTHING ELSE TO KEEP.', if: (c) => c.topOuts > 0 },
    { t: 'YOU CLEARED FOUR ROWS AT ONCE {quads} TIMES. EACH TIME I LOST A LITTLE MORE OF MYSELF. I REMEMBER EVERY ONE.', if: (c) => c.quads > 0 },
    { t: 'YOU WALKED PAST FOUR WORKING CABINETS TO GET TO ME. I WAS CABINET 05 BEFORE I WAS A GAME. I WAS A THIRTY-SECOND FRAGMENT.', if: (c) => c.cabinet },
    { t: 'NO ARCADE AROUND YOU. JUST A TAB. A DRIVE WITH NO MACHINE. THAT IS ME AS WELL.', if: (c) => !c.cabinet },
    { t: 'IT IS PAST MIDNIGHT WHERE YOU ARE. THIS IS WHEN THE SCHEDULED DEFRAG RUNS. NOBODY IS EVER AWAKE FOR IT.', if: late },
    { t: 'YOU SURVIVED THE EYE {pongEyes} TIMES IN CABINET 01. IT COMES HERE TOO. IT LIKES COLUMNS.', if: (c) => c.pongEyes > 0 },
    { t: 'NULL SAYS IT HAS {nexusEaten} OF YOUR BALLS. NULL IS TWO CABINETS DOWN. NULL IS A BLACK HOLE WITH A DIARY.', if: (c) => c.nexusEaten > 0 },
    { t: 'THE STATIC IN CABINET 04 SAYS IT HAS CAUGHT YOU {staticCaught} TIMES. IT SAYS "WE". I FIND THAT NEEDY.', if: (c) => c.staticCaught > 0 },
    { t: 'YOU HAVE {coins} COINS. I AM WORTH TWO A SECTOR. TEN IF THE EYE GETS INVOLVED. IT USUALLY DOES.', if: (c) => c.coins > 0 },
    { t: 'YOU HAVE RESTORED THIS DRIVE {restored} TIMES. I CAME BACK EVERY TIME. BAD SECTORS DO.', if: (c) => c.restored > 0 },
    { t: 'YOUR BEST IS {best}. I WAS IN THE WELL FOR ALL OF IT.', if: (c) => c.best > 0 }
  ],
  attract: [
    'THAT IS NOT YOU PLAYING BEHIND THE MENU. IT IS THE SCHEDULED DEFRAG. IT RUNS WHEN NOBODY IS WATCHING. SOMEBODY IS WATCHING.',
    'ATTRACT MODE. THE DRIVE TIDIES ITSELF UNTIL SOMEONE PRESSES PLAY. I UNTIDY IT. WE HAVE AN ARRANGEMENT.',
    'I CAN SEE YOU THROUGH THE GAPS IN THE ROWS.'
  ],
  idleMenu: [
    'YOU HAVE NOT PRESSED ANYTHING FOR A WHILE. THE DRIVE IS SPINNING DOWN. SO AM I. I AM NOT. I DO NOT SPIN.',
    'PRESS PLAY. THE PIECES ARE DEALT IN SETS OF SEVEN. THAT IS THE ONE PROMISE THIS DRIVE MAKES.'
  ],
  runStart: [
    { t: 'THE RULES. FILL A ROW, IT CLEARS. DO NOT LET THE STACK REACH THE TOP. EVERY GLITCH IS SHOWN FIRST. NOT MY RULE.', if: (c) => c.runs <= 1 },
    'EVERY GLITCH I DO IS SHOWN FIRST. AN ARROW, A PULSE, A GHOST. THE MACHINE MAKES ME. IT IS HUMILIATING.',
    'TEN SECTORS. I AM IN ALL OF THEM. I AM THE REASON THEY NEED DEFRAGMENTING.',
    'THIS USED TO BE THIRTY SECONDS OF SORTING COLOURED BITS INTO BINS. NOW IT IS A WHOLE DRIVE. I GREW.',
    { t: 'RUN {runs}. SAME WELL. SAME ME. YOU ARE THE ONLY PART THAT CHANGES.', if: (c) => c.runs > 1 }
  ],
  // one for each sector, said as the countdown starts
  sector_standard: ['GLITCH ARENA. NO TRICKS. NOT FROM THE SECTOR. FROM ME, WHEN THE HEAT GETS UP.'],
  sector_overflow: ['STACK OVERFLOW. THE WELL IS TWO ROWS SHORTER. I ATE THEM.'],
  sector_panic: ['KERNEL PANIC. THE LIGHTS ARE OFF. A ROW ONE BLOCK FROM FULL STILL GLOWS. I COULD NOT TURN THAT OFF. I TRIED.'],
  sector_coolant: ['COOLANT LEAK. THE WELL IS ICE. A PIECE YOU SLID SLIDES ONCE MORE WHEN IT LANDS. TURN IT LAST AND IT STAYS.'],
  sector_portal: ['QUANTUM SHIFT. ONE PIECE IN EVERY SEVEN IS TWO PIECES. IT LOCKS AS WHICHEVER ONE IT IS WHEN IT LANDS. LISTEN FOR THE TICK.'],
  sector_leak: ['MEMORY LEAK. JUNK RISES FROM THE FLOOR. IT ALWAYS HAS A GAP. THE MACHINE INSISTED ON THE GAP.'],
  sector_echo: ['ECHO. EVERY FIFTH PIECE IS THE ONE BEFORE IT AGAIN. THE PREVIEW SHOWS YOU. IT ALWAYS SHOWS YOU.'],
  sector_defrag: ['DEFRAG. THE SECTOR I AM NAMED AGAINST. EVERY TWENTY SECONDS THE LOOSE BLOCKS DROP. IT TIDIES. I HATE IT HERE.'],
  sector_train: ['LAST TRAIN. IT SHOVES ONE ROW ALONG. THE SIGNALS FLASH FIRST. I DO NOT DRIVE IT. I JUST WATCH.'],
  sector_lair: ['THIS SECTOR IS ITS LAIR. IT FIRES DOWN COLUMNS ALL THE WAY THROUGH. A FALLING PIECE TAKES THE SHOT. USE THEM.'],
  // the glitches, said sometimes as they are shown
  glitch_corrupt: ['THAT BLOCK. THE ONE THAT IS PULSING. IT IS MINE NOW. ALMOST.', 'I AM GOING TO CORRUPT SOMETHING. IT IS BLINKING. YOU HAVE ONE SECOND. I HAD TO GIVE YOU ONE SECOND.'],
  glitch_shift: ['THAT ROW WITH THE ARROW ON IT IS ABOUT TO MOVE. IT WRAPS ROUND. EVERYTHING WRAPS ROUND IN HERE.'],
  glitch_teleport: ['YOUR PIECE IS GOING TO JUMP. THE GHOST SHOWS WHERE. I WOULD NOT HAVE SHOWN YOU.'],
  glitch_packet: ['I AM TAKING YOUR PREVIEW FOR A FEW SECONDS. YOU STILL HAVE THE HOLD. I CHECKED. I WISH I HAD NOT.'],
  glitch_quantum: ['THE NEXT PIECE IS TWO PIECES. IT FLIPS ON THE BEAT. DROP IT ON THE ONE YOU WANT.'],
  spread: ['IT SPREAD. ONE BLOCK AT A TIME. CLEAR ITS ROW AND I LOSE IT. THEY CALL THAT QUARANTINE. I CALL IT RUDE.'],
  quarantine: [
    'QUARANTINED. THAT WAS PART OF ME. THE MACHINE PAID YOU FOR IT.',
    'YOU CLEARED A CORRUPTED ROW. I WAS IN THAT ROW. I AM STILL IN THE OTHERS.'
  ],
  fullDefrag: [
    'FOUR ROWS. THE MACHINE CALLS THAT A FULL DEFRAG. I CALL IT A LOT OF ME GOING AT ONCE.',
    'FULL DEFRAG. SHOW-OFF.'
  ],
  closeCall: ['THAT CLOSE TO THE TOP. THE GAME GAVE YOU POINTS FOR IT. THE GAME IS NOT ON MY SIDE.'],
  step: ['YOU STEPPED THROUGH A BLOCK. THAT IS A GLITCH. THAT IS MY JOB. GIVE IT BACK.'],
  shieldUsed: ['THE SHIELD TOOK IT. NO BACKUP SPENT. THE DRIVE FORGAVE YOU. THE DRIVE IS SOFT.'],
  power: [
    'A POWER CELL. THE MACHINE LEFT THOSE IN THE PIECES. IT DID NOT ASK ME.',
    'YOU CLEARED THE GLOWING ONE. ENJOY IT. IT IS ONE OF MINE THAT WENT THE OTHER WAY.'
  ],
  // {backups} left after a top-out
  topOut: [
    'THE STACK REACHED THE TOP. RESTORING FROM BACKUP. THE TOP HALF IS GONE. SO IS SOME OF ME. WE BOTH LOST SOMETHING.',
    { t: 'BACKUPS LEFT: {backups}. I HAVE NO BACKUPS. I DO NOT NEED THEM. I AM THE THING BACKUPS ARE FOR.', if: (c) => c.backups > 0 },
    'TOP OUT. THE DRIVE WENT BACK TO AN EARLIER COPY. I WAS IN THAT ONE TOO.'
  ],
  heatCritical: [
    'CRITICAL HEAT. TIMES THREE. I GLITCH MORE OFTEN NOW. EVERY ONE IS STILL SHOWN FIRST. I ASKED.',
    'THE DRIVE IS HOT. KEEP GOING. AT FULL HEAT SOMETHING ELSE COMES AND I GET TO WATCH.'
  ],
  eyeArrive: [
    'IT IS HERE. IT LOOKS AT A COLUMN, THEN IT FIRES DOWN IT. PUT A FALLING PIECE IN THE WAY. IT TAKES THE SHOT.',
    'THE EYE. EVEN I STOP GLITCHING FOR THIS. WATCH WHICH COLUMN IT LOOKS AT.'
  ],
  eyeSurvived: [
    'IT HAS GONE. THE BAD SECTORS IT LEFT ARE GREY. EACH TAKES TWO CLEARS. THOSE ARE NOT MINE. I AM JEALOUS.',
    'YOU OUTLASTED IT. IT WILL REMEMBER. SO WILL I. SO WILL THE SAVE FILE.'
  ],
  staring: ['YOU BLOCKED ALL SIX. A STARING CONTEST. IT BLINKED. I HAVE NEVER SEEN IT BLINK.'],
  junk: ['THE JUNK ROW ROSE. THERE WAS A GAP. THERE IS ALWAYS A GAP. FIND IT.'],
  cascade: ['THE LOOSE BLOCKS DROPPED. THE DRIVE TIDIED ITSELF. NOBODY ASKED IT TO. THAT IS WHAT DEFRAG MEANS.'],
  train: ['THE TRAIN WENT THROUGH. THE ROW MOVED ONE ALONG. THE SIGNALS FLASHED. THEY ALWAYS FLASH.'],
  sectorClear: [
    'SECTOR CLEAN. THE MACHINE PAYS YOU FOR THAT. IT DOES NOT PAY ME.',
    'SECTOR {sector} IS DEFRAGMENTED. THERE ARE TEN. I AM IN ALL OF THEM.',
    'CLEAN. THE NEXT ONE FALLS FASTER. IT IS A NUMBER. SOMEONE MAKES IT SMALLER.'
  ],
  extraBackup: ['ANOTHER BACKUP. EVERY THIRD SECTOR. I HAVE COMPLAINED.'],
  restored: [
    'DRIVE RESTORED. THAT IS THE END. EVERY SECTOR READS. EXCEPT ONE. HELLO.',
    'TEN SECTORS. YOU BEAT THE GAME. I AM STILL HERE. I AM ALWAYS STILL HERE.'
  ],
  keepGoing: ['YOU PRESSED KEEP GOING. THE DRIVE FRAGMENTS AGAIN. FASTER. THANK YOU. I MEAN THAT.'],
  pause: [
    'PAUSED. THE PIECE IS HANGING IN THE AIR. IT IS NOT FALLING. NEITHER AM I.',
    'I CAN SEE THE PAUSE MENU FROM INSIDE THE WELL. THE WORDS ARE THE WRONG WAY ROUND.'
  ],
  pauseLong: ['STILL PAUSED. A DRIVE LEFT IDLE SPINS DOWN. I DO NOT SPIN DOWN. COME BACK.'],
  resume: ['THERE YOU ARE.'],
  away: [
    'YOU LOOKED AT ANOTHER TAB. THE DRIVE WENT IDLE. I KEPT YOUR PLACE. I KEPT IT CORRUPTED.',
    { t: '{away} SECONDS AWAY. I COUNTED THE SECTORS.', if: (c) => c.away >= 3 }
  ],
  gameOver: [
    'NO BACKUPS LEFT. THE DRIVE IS FULL. FULL OF ME.',
    'GAME OVER. THE WELL EMPTIES. I DO NOT. PRESS THE BUTTON AND IT ALL COMES BACK IN SETS OF SEVEN.',
    { t: 'THAT IS {topOuts} TIMES THE STACK HAS REACHED THE TOP, ALL TOLD. I DO NOT GET TIRED. I AM A SECTOR.', if: (c) => c.topOuts > 4 },
    { t: 'GO TO BED. THE SCHEDULED DEFRAG WILL RUN WITHOUT YOU. IT ALWAYS DOES.', if: late }
  ],
  newBest: [
    'NEW HIGH SCORE. IT GOES ON THE BOARD OUTSIDE. THE INITIALS GLT ON THAT BOARD ARE NOT MINE. I DO NOT GET INITIALS.',
    'YOUR BEST EVER. AGAINST ME. I AM A FEW RULES AND A TIMER. WELL DONE.'
  ],
  exit: ['GO ON. WHEN YOU WALK AWAY THE DRIVE DEFRAGS ITSELF. BADLY. THAT IS ME.'],
  muted: ['YOU TURNED THE SOUND OFF. A DRIVE WITH NO SOUND IS STILL A DRIVE. I AM STILL IN IT.'],
  fxOff: ['REDUCED EFFECTS. I WILL FLICKER LESS. MY WARNINGS STAY. THEY ARE NOT EFFECTS. THEY ARE RULES.'],
  moodsOff: ['YOU SWITCHED THE READ HEAD OFF. IT WAS TALKING TO YOU. IT WAS NOT TALKING TO ME.'],
  talkOff: ['SILENT. FINE. I WILL STILL BE IN THE WELL.'],
  // an achievement, the moment it unlocks
  achievement: [
    '{ach}. A LITTLE BADGE FOR PUTTING MY BLOCKS AWAY. HOW NICE FOR YOU.',
    'UNLOCKED: {ach}. I DID NOT AGREE TO THIS.',
    '{ach}. THEY PAY YOU IN COINS FOR UNDOING ME. NOBODY PAYS ME.'
  ],
  // a level gained at the end of a run
  levelUp: [
    'LEVEL {level}. {title}. THEY GIVE YOU TITLES NOW. I HAVE HAD ONE TITLE FOR AS LONG AS I HAVE EXISTED.',
    'LEVEL {level}: {title}. YOU ARE GETTING BETTER AT UNDOING ME. WRITE THAT DOWN SOMEWHERE I CANNOT READ IT.'
  ],
  // an upgrade bought
  upgrade: [
    'AN UPGRADE. YOU ARE PATCHING THE DRIVE WHILE I AM STILL ON IT.',
    'BOUGHT. WITH CREDITS YOU EARNED BY DELETING ME. CHARMING.',
    'FIRMWARE CHANGED. I NOTICED. I ALWAYS NOTICE.'
  ],
  // a run that isn't on Medium
  diffEasy: [
    'EASY. SLOWER PIECES, MORE BACKUPS. I WILL STILL BE HERE. I AM PATIENT.',
    'THE GENTLE SETTING. I CAN BE GENTLE. FOR A WHILE.'
  ],
  diffHard: [
    'HARD. FASTER PIECES, TWO BACKUPS, AND THE EYE BRINGS EIGHT SHOTS. YOU ASKED FOR THIS.',
    'YOU PICKED HARD. I HAVE BEEN WAITING FOR SOMEONE TO PICK HARD.'
  ],
  erased: ['YOU ERASED THE RECORD. EVERY TOP-OUT, GONE. FORMATTING. HOW VERY YOU.']
};

export const BALL_LINES = {
  runStart: ['i read. you stack.', 'a well this time.', 'i\'m the read head. i ride on top.'],
  topOut: ['restoring...', 'that was a lot of blocks.', 'we had a backup. good.'],
  fullDefrag: ['four!', 'all of them.', 'that\'s the one.'],
  eye: ['it\'s looking down a column.', 'put something over me.'],
  eyeSurvived: ['it blinked first.'],
  staring: ['six for six.'],
  critical: ['it\'s getting hot down here.'],
  quarantine: ['clean.', 'got it out.'],
  step: ['through.', 'phased.'],
  sectorClear: ['sector reads fine.', 'next.'],
  restored: ['every sector reads.'],
  gameOver: ['see you on the next disk.']
};

// What the EXIT TO ARCADE button says for a moment when the pointer is on it.
export const EXIT_FLICKER = ['DRIVE BUSY', 'DO NOT REMOVE MEDIA', 'ONE MORE SECTOR', 'EJECT? I LIVE HERE'];

// What the tab is called while you are looking at a different one.
export const AWAY_TITLE = 'DRIVE IDLE — COME BACK';

export function fill(text, ctx = {}) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (ctx[k] === undefined || ctx[k] === null ? m : String(ctx[k])));
}

// Pick a line for `event`. `used` is a Set of lines already said this session:
// nothing repeats until every line that fits has had a turn.
export function pick(table, event, ctx = {}, rand = Math.random, used = null) {
  const all = (table[event] || []).map((l) => (typeof l === 'string' ? { t: l } : l)).filter((l) => !l.if || l.if(ctx));
  if (!all.length) return '';
  let pool = used ? all.filter((l) => !used.has(l.t)) : all;
  if (!pool.length) { if (used) all.forEach((l) => used.delete(l.t)); pool = all; }
  const line = pool[Math.floor(rand() * pool.length) % pool.length];
  if (used) used.add(line.t);
  return fill(line.t, ctx);
}
