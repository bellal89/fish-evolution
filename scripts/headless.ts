// Runs one world without the UI and prints stats. Run: npx tsx scripts/headless.ts [seed] [ticks]
import { CONFIG } from '../src/sim/config';
import { Stats, type StatPoint } from '../src/sim/stats';
import { World } from '../src/sim/world';

const seed = Number(process.argv[2] ?? 1);
const ticks = Number(process.argv[3] ?? 500_000);
const LINE_EVERY = 18_000;
const EDGE = 50_000;

const w = new World(seed);
const stats = new Stats();
const points: StatPoint[] = [];
let window: StatPoint[] = [];
let minPop = Infinity, maxPop = 0;
// Waste age and total age of living fish, summed over samples: the share of age that came from waste.
let wasteSum = 0, ageSum = 0, lineWaste = 0, lineAge = 0;

const pop = (p: StatPoint) => p.M.count + p.F.count;
/** A per-sex stat averaged over both sexes, weighted by their fish counts. */
const both = (p: StatPoint, k: 'escapeRate' | 'foodPerFish' | 'avgHidden') =>
  pop(p) > 0 ? (p.M[k] * p.M.count + p.F[k] * p.F.count) / pop(p) : 0;
const mean = (ps: StatPoint[], k: 'escapeRate' | 'foodPerFish' | 'avgHidden') =>
  ps.length ? ps.reduce((s, p) => s + both(p, k), 0) / ps.length : 0;
const f2 = (x: number) => x.toFixed(2);
const pct = (part: number, all: number) => `${((all > 0 ? part / all : 0) * 100).toFixed(1)}%`;

while (w.tick < ticks && !w.extinct) {
  w.step();
  if (w.tick % CONFIG.STATS_EVERY === 0) {
    stats.sample(w);
    // Pop the point so that the history never fills up and merges points.
    const p = stats.history.pop()!;
    points.push(p);
    window.push(p);
    for (const f of w.fish) { lineWaste += f.wasteAge; lineAge += f.age + f.wasteAge; }
    minPop = Math.min(minPop, pop(p));
    maxPop = Math.max(maxPop, pop(p));
  }
  if (w.tick % LINE_EVERY === 0) {
    const p = window.at(-1)!;
    console.log(
      `tick ${w.tick} pop ${pop(p)} M ${p.M.count} F ${p.F.count} eggs ${p.eggs}` +
      ` escape ${f2(mean(window, 'escapeRate'))} food ${f2(mean(window, 'foodPerFish'))}` +
      ` hidden ${f2(both(p, 'avgHidden'))} hueM ${f2(p.M.topHue)} hueF ${f2(p.F.topHue)}` +
      ` wasteAged ${pct(lineWaste, lineAge)}`,
    );
    window = [];
    wasteSum += lineWaste;
    ageSum += lineAge;
    lineWaste = lineAge = 0;
  }
}

const first = points.filter(p => p.tick <= EDGE);
const last = points.filter(p => p.tick > w.tick - EDGE);
console.log(
  `seed ${seed} ticks ${w.tick} ${w.extinct ? 'EXTINCT' : 'survived'} pop ${w.fish.length} range ${minPop}-${maxPop}` +
  ` wasteAged ${pct(wasteSum + lineWaste, ageSum + lineAge)}` +
  ` | first50k escape ${f2(mean(first, 'escapeRate'))} food ${f2(mean(first, 'foodPerFish'))} hidden ${f2(mean(first, 'avgHidden'))}` +
  ` | last50k escape ${f2(mean(last, 'escapeRate'))} food ${f2(mean(last, 'foodPerFish'))} hidden ${f2(mean(last, 'avgHidden'))}`,
);
