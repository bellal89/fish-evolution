// Runs worlds under several CONFIG variants and seeds in parallel and prints a table per variant.
// Run: npx tsx scripts/compare.ts --variant base='{}' --variant noBands='{"BANDS_APPEAL":0}' --seeds 1-4 --hours 3
// Options: --variant name=<JSON of CONFIG overrides> (repeat; nested objects merge), --seeds 1-4 or 1,5,9,
// --hours <sim hours> (default 3), --window <sim minutes per row> (default 30), --jobs <processes> (default: CPUs).
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/sim/config';
import type { StatPoint } from '../src/sim/stats';
import type { Fish } from '../src/sim/fish';
import type { DeathCause } from '../src/sim/world';

/** One row of a run: means over a window of sim time. */
interface Row {
  tick: number;
  pop: number;
  lifespan: number;
  escape: number;
  food: number;
  hidden: number;
  conns: number;
  /** Share of the window's deaths by cause. */
  deaths: Record<DeathCause, number>;
  layers: Layers;
}

/** Where the fish swim, and how they split by swim height and by the hue of their male coat genes. */
interface Layers {
  /** Share of fish in the left third of the tank. */
  left: number;
  /** Shares of fish in the top and the bottom third of the water. */
  up: number;
  down: number;
  /** Bimodality coefficient of swim height: above 0.555 hints at two groups. */
  yBimod: number;
  /** 0 when all hues are the same, 1 when they spread evenly around the wheel. */
  hueSpread: number;
  /** How much the top and the bottom third differ in hue, 0..1: near 0 for random or shared hues, near 1 for two tight groups of different hues. */
  hueSplit: number;
}

/** What a child prints, one JSON object per line. */
type Line = { row: Row } | { end: { tick: number; extinct: boolean } };

type Overrides = Record<string, unknown>;

/** Merges plain objects into `target` key by key; other values replace. */
function merge(target: Record<string, unknown>, src: Overrides): void {
  for (const [k, v] of Object.entries(src)) {
    if (!(k in target)) throw new Error(`Unknown CONFIG key: ${k}`);
    const cur = target[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object') merge(cur as Record<string, unknown>, v as Overrides);
    else target[k] = v;
  }
}

const argv = process.argv.slice(2);
// A child applies its overrides before the sim modules load: some copy CONFIG values into constants.
if (argv[0] === '--child') merge(CONFIG as unknown as Record<string, unknown>, JSON.parse(argv[1]) as Overrides);
const { Stats } = await import('../src/sim/stats');
const { DEATH_CAUSES, World } = await import('../src/sim/world');

const both = (p: StatPoint, get: (s: StatPoint['M']) => number): number => {
  const n = p.M.count + p.F.count;
  return n > 0 ? (get(p.M) * p.M.count + get(p.F) * p.F.count) / n : 0;
};
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Resultant length of the hues on the color wheel: 1 when all are the same, near 0 when they spread evenly. */
function hueConcentration(fish: Fish[]): number {
  let x = 0, y = 0;
  for (const f of fish) {
    x += Math.cos(2 * Math.PI * f.traits.colorM.hue);
    y += Math.sin(2 * Math.PI * f.traits.colorM.hue);
  }
  return fish.length ? Math.hypot(x, y) / fish.length : 1;
}

function layers(fish: Fish[]): Layers {
  const waterH = CONFIG.TANK_H - CONFIG.SAND_H;
  const ys = fish.map(f => f.y / waterH);
  const n = ys.length;
  const m = mean(ys);
  const moment = (k: number) => mean(ys.map(y => (y - m) ** k));
  const m2 = moment(2);
  const skew = moment(3) / m2 ** 1.5, kurt = moment(4) / m2 ** 2 - 3;
  const top = fish.filter(f => f.y < waterH / 3), bottom = fish.filter(f => f.y > (2 * waterH) / 3);
  return {
    left: n ? fish.filter(f => f.x < CONFIG.TANK_W / 3).length / n : 0,
    up: n ? top.length / n : 0,
    down: n ? bottom.length / n : 0,
    yBimod: n > 3 && m2 > 0 ? (skew ** 2 + 1) / (kurt + (3 * (n - 1) ** 2) / ((n - 2) * (n - 3))) : 0,
    hueSpread: 1 - hueConcentration(fish),
    // Within-group concentration above the pooled one: the circular analog of the between-group variance.
    hueSplit: top.length && bottom.length
      ? (top.length * hueConcentration(top) + bottom.length * hueConcentration(bottom)) / (top.length + bottom.length) - hueConcentration([...top, ...bottom])
      : 0,
  };
}

function row(points: StatPoint[], ls: Layers[]): Row {
  if (ls.length === 0) ls = [layers([])];
  const deaths = DEATH_CAUSES.map(c => points.reduce((s, p) => s + p.M.deaths[c] + p.F.deaths[c], 0));
  const all = deaths.reduce((a, b) => a + b, 0);
  return {
    tick: points.at(-1)!.tick,
    pop: mean(points.map(p => p.M.count + p.F.count)),
    // Mean age of the dead per sample and sex; samples without deaths do not count.
    lifespan: mean(points.flatMap(p => [p.M, p.F].filter(s => s.avgLifespan > 0).map(s => s.avgLifespan))),
    escape: mean(points.map(p => both(p, s => s.escapeRate))),
    food: mean(points.map(p => both(p, s => s.foodPerFish))),
    hidden: mean(points.map(p => both(p, s => s.avgHidden))),
    conns: mean(points.map(p => both(p, s => s.avgConns))),
    deaths: Object.fromEntries(DEATH_CAUSES.map((c, i) => [c, all > 0 ? deaths[i] / all : 0])) as Record<DeathCause, number>,
    layers: Object.fromEntries(Object.keys(ls[0]).map(k => [k, mean(ls.map(l => l[k as keyof Layers]))])) as unknown as Layers,
  };
}

/** Runs one world and prints a Line per window, then the end. */
function child(seed: number, ticks: number, windowTicks: number): void {
  const w = new World(seed);
  const stats = new Stats();
  let points: StatPoint[] = [];
  let ls: Layers[] = [];
  const print = (l: Line) => console.log(JSON.stringify(l));
  while (w.tick < ticks && !w.extinct) {
    w.step();
    if (w.tick % CONFIG.STATS_EVERY === 0) {
      stats.sample(w);
      // Pop the point so that the history never fills up and merges points.
      points.push(stats.history.pop()!);
      // Samples without adults (only eggs left) would skew the means.
      if (w.fish.length > 0) ls.push(layers(w.fish));
    }
    if (w.tick % windowTicks === 0 && points.length > 0) {
      print({ row: row(points, ls) });
      points = [];
      ls = [];
    }
  }
  if (points.length > 0) print({ row: row(points, ls) });
  print({ end: { tick: w.tick, extinct: w.extinct } });
}

interface Run { variant: string; seed: number; rows: Row[]; end?: { tick: number; extinct: boolean } }

function seedsOf(spec: string): number[] {
  const range = spec.match(/^(\d+)-(\d+)$/);
  if (range) return Array.from({ length: +range[2] - +range[1] + 1 }, (_, i) => +range[1] + i);
  return spec.split(',').map(Number);
}

function parseArgs(argv: string[]) {
  const variants: [string, Overrides][] = [];
  let seeds = [1, 2, 3, 4], hours = 3, windowMin = 30, jobs = availableParallelism();
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) throw new Error(`No value for ${flag}`);
    switch (flag) {
      case '--variant': {
        const eq = value.indexOf('=');
        variants.push(eq < 0 ? [value, {}] : [value.slice(0, eq), JSON.parse(value.slice(eq + 1)) as Overrides]);
        break;
      }
      case '--seeds': seeds = seedsOf(value); break;
      case '--hours': hours = Number(value); break;
      case '--window': windowMin = Number(value); break;
      case '--jobs': jobs = Number(value); break;
      default: throw new Error(`Unknown option ${flag}`);
    }
  }
  if (variants.length === 0) variants.push(['base', {}]);
  const tps = CONFIG.TICKS_PER_SEC;
  return { variants, seeds, ticks: Math.round(hours * 3600 * tps), windowTicks: Math.round(windowMin * 60 * tps), jobs };
}

function runChild(run: Run, overrides: Overrides, ticks: number, windowTicks: number): Promise<void> {
  const args = ['--import', 'tsx', fileURLToPath(import.meta.url), '--child', JSON.stringify(overrides), String(run.seed), String(ticks), String(windowTicks)];
  const proc = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
  createInterface({ input: proc.stdout }).on('line', text => {
    const l = JSON.parse(text) as Line;
    if ('row' in l) run.rows.push(l.row);
    else run.end = l.end;
  });
  return new Promise((resolve, reject) => proc.on('close', code => (code === 0 ? resolve() : reject(new Error(`${run.variant} seed ${run.seed} exited with ${code}`)))));
}

const hm = (ticks: number): string => {
  const min = Math.round(ticks / CONFIG.TICKS_PER_SEC / 60);
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
};

function table(variant: string, runs: Run[]): string {
  const cols = ['time', 'alive', 'pop', 'lifespan', 'escape', 'food', 'hidden', 'conns', ...DEATH_CAUSES, 'left', 'up', 'down', 'yBimod', 'hueSprd', 'hueSplit'];
  const lines = [`${variant}: ${runs.filter(r => r.end?.extinct).length}/${runs.length} extinct`, cols.map(c => c.padStart(9)).join('')];
  const n = Math.max(...runs.map(r => r.rows.length));
  for (let i = 0; i < n; i++) {
    const rows = runs.flatMap(r => r.rows[i] ?? []);
    const m = (get: (r: Row) => number) => mean(rows.map(get));
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    lines.push([
      hm(Math.max(...rows.map(r => r.tick))), `${rows.length}/${runs.length}`, m(r => r.pop).toFixed(0),
      `${(m(r => r.lifespan) / CONFIG.TICKS_PER_SEC).toFixed(0)}s`, pct(m(r => r.escape)), m(r => r.food).toFixed(2),
      m(r => r.hidden).toFixed(2), m(r => r.conns).toFixed(1), ...DEATH_CAUSES.map(c => pct(m(r => r.deaths[c]))),
      pct(m(r => r.layers.left)), pct(m(r => r.layers.up)), pct(m(r => r.layers.down)), m(r => r.layers.yBimod).toFixed(2),
      m(r => r.layers.hueSpread).toFixed(2), m(r => r.layers.hueSplit).toFixed(2),
    ].map(v => v.padStart(9)).join(''));
  }
  return lines.join('\n');
}

async function main(argv: string[]): Promise<void> {
  if (argv[0] === '--child') {
    child(Number(argv[2]), Number(argv[3]), Number(argv[4]));
    return;
  }
  const { variants, seeds, ticks, windowTicks, jobs } = parseArgs(argv);
  // Check every override before starting any run.
  for (const [, o] of variants) merge(structuredClone(CONFIG) as unknown as Record<string, unknown>, o);
  const queue = variants.flatMap(([variant, overrides]) => seeds.map(seed => ({ run: { variant, seed, rows: [] } as Run, overrides })));
  const runs = queue.map(q => q.run);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < queue.length) {
      const { run, overrides } = queue[next++];
      await runChild(run, overrides, ticks, windowTicks);
      console.error(`done ${++done}/${queue.length}: ${run.variant} seed ${run.seed}${run.end?.extinct ? ' (extinct)' : ''}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, worker));
  for (const [variant] of variants) console.log(`\n${table(variant, runs.filter(r => r.variant === variant))}`);
}

await main(argv);
