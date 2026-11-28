// Plays DEFRAG (cabinet 05) with its own bot and prints what happened: how
// far runs get, whether the tenth sector is cleared, how long a sector takes,
// how many glitches a run sees, how often THE EYE comes. The numbers in
// docs/defrag.md come from this.
//
//   node scripts/defrag-sim.mjs                 8 runs, the bot at 0.9, one key every 9 frames
//   node scripts/defrag-sim.mjs 8 0.4 14        a slower, sloppier player
//   node scripts/defrag-sim.mjs 8 0.9 9 10      8 runs that start at sector 10 (THE EYE'S LAIR)
//
// Below skill 1 the bot presses one key per decision, so `every` sets how fast
// it plays: 9 frames is about seven keys a second. It sees only what a player
// sees (botInput in defrag/js/rules.js) and never panics, so read the results
// as what the rules allow, not as how a first run goes.
import * as R from '../defrag/js/rules.js';

const runs = Number(process.argv[2] || 8);
const skill = Number(process.argv[3] === undefined ? 0.9 : process.argv[3]);
const every = Number(process.argv[4] || 9);
const startAt = Number(process.argv[5] || 1);
const CAP = 45 * 60;            // seconds of play before a run is stopped
const DT = 1 / 60;

const results = [];
for (let seed = 1; seed <= runs; seed++) {
  const s = R.createRun({ seed, sector: startAt });
  const rand = R.mulberry32(seed * 99);
  const perSector = {}, causes = {};
  let n = 0, mark = 0, eyes = 0, heatSum = 0, heatN = 0;
  while (s.phase !== 'over' && s.phase !== 'won' && s.stats.time < CAP) {
    const input = n++ % every === 0 ? R.botInput(s, skill, rand) : { actions: [] };
    R.step(s, input, DT);
    for (const e of s.events) {
      if (e.type === 'sectorClear') { perSector[e.n] = s.stats.time - mark; mark = s.stats.time; }
      if (e.type === 'topOut') causes[e.cause || 'stack'] = (causes[e.cause || 'stack'] || 0) + 1;
      if (e.type === 'eyeArrive') eyes++;
    }
    s.events.length = 0;
    if (s.phase === 'play') { heatSum += s.heat; heatN++; }
  }
  results.push({
    sector: s.n, won: s.phase === 'won', score: Math.floor(s.score), time: s.stats.time, coins: s.stats.coins,
    lines: s.stats.lines, quads: s.stats.quads, glitches: s.stats.glitches, eyes, survived: s.stats.eyes, staring: s.stats.staring,
    topOuts: s.stats.topOuts, heat: heatN ? heatSum / heatN : 0, perSector, causes, capped: s.phase !== 'over' && s.phase !== 'won'
  });
}

const median = (list) => { const a = list.slice().sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
const col = (key) => results.map((r) => r[key]);
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;

console.log(`${runs} runs, bot skill ${skill}, a key every ${every} frames, from sector ${startAt}${results.some((r) => r.capped) ? ` (${results.filter((r) => r.capped).length} stopped at ${CAP / 60} minutes)` : ''}`);
console.log(`  restored the drive       ${results.filter((r) => r.won).length} of ${runs}`);
console.log(`  sector reached   median ${median(col('sector'))}   least ${Math.min(...col('sector'))}   most ${Math.max(...col('sector'))}`);
console.log(`  score            median ${median(col('score'))}   least ${Math.min(...col('score'))}   most ${Math.max(...col('score'))}`);
console.log(`  time in play     median ${mmss(median(col('time')))}`);
console.log(`  rows             median ${median(col('lines'))}     full defrags  median ${median(col('quads'))}`);
console.log(`  coins            median ${median(col('coins'))}`);
console.log(`  glitches         median ${median(col('glitches'))}     average Heat  median ${Math.round(median(col('heat')))}%`);
console.log(`  THE EYE came     median ${median(col('eyes'))}     survived  median ${median(col('survived'))}     staring contests  ${col('staring').reduce((a, b) => a + b, 0)}`);
const causes = {};
results.forEach((r) => Object.entries(r.causes).forEach(([k, v]) => { causes[k] = (causes[k] || 0) + v; }));
console.log('  top-outs         ' + (Object.entries(causes).map(([k, v]) => `${k} ${v}`).join('   ') || 'none'));
const bySector = {};
results.forEach((r) => Object.entries(r.perSector).forEach(([k, v]) => { (bySector[k] = bySector[k] || []).push(v); }));
console.log('  seconds a sector (median, and how many runs cleared it)');
for (const [k, v] of Object.entries(bySector)) {
  console.log(`    ${String(k).padStart(2, '0')} ${R.sectorSpec(Number(k)).name.padEnd(17)} ${String(Math.round(median(v))).padStart(4)}s   ${v.length}/${runs}`);
}
