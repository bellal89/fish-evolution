import { genomeSize } from '../neat/genome';
import { CONFIG } from './config';
import { PATTERNS, expressedColor, type Pattern } from './traits';
import type { Fish } from './fish';
import { DEATH_CAUSES, newEvents, type DeathCause, type SexEvents, type World } from './world';

export interface SexStats {
  count: number;
  avgLifespan: number;
  avgChildren: number;
  /** Most common expressed hue: the center of the most populated sector. */
  topHue: number;
  topPattern: Pattern;
  avgSize: number;
  avgSpeed: number;
  avgDepth: number;
  /** Computed for both sexes, shown only for males: only they express it. */
  avgFin: number;
  avgHidden: number;
  avgConns: number;
  escapeRate: number;
  foodPerFish: number;
  matingsPerFish: number;
  /** Fish of this sex that died since the last sample, by cause. */
  deaths: Record<DeathCause, number>;
}

export interface StatPoint {
  tick: number;
  eggs: number;
  M: SexStats;
  F: SexStats;
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Center of the most populated hue sector; a tie goes to the lowest sector; 0 with no hues. */
export function modeHue(hues: number[]): number {
  if (hues.length === 0) return 0;
  const counts = new Array<number>(CONFIG.HUE_BINS).fill(0);
  // The hue wrap can give exactly 1 (for example, -1e-17 wraps to 1), which is sector 0.
  for (const h of hues) counts[Math.floor(h * CONFIG.HUE_BINS) % CONFIG.HUE_BINS]++;
  return (counts.indexOf(Math.max(...counts)) + 0.5) / CONFIG.HUE_BINS;
}

function topPattern(patterns: Pattern[]): Pattern {
  let best: Pattern = 'solid', bestN = 0;
  for (const p of PATTERNS) {
    const n = patterns.filter(q => q === p).length;
    if (n > bestN) { best = p; bestN = n; }
  }
  return best;
}

/** Stats of one sex: its fish and its share of the world's events. */
function sexStats(fish: Fish[], e: SexEvents): SexStats {
  const n = fish.length;
  const sizes = fish.map(f => genomeSize(f.genome));
  const colors = fish.map(f => expressedColor(f.traits, f.sex));
  return {
    count: n,
    avgLifespan: mean(e.lifespansOfDead),
    avgChildren: mean(fish.map(f => f.children)),
    topHue: modeHue(colors.map(c => c.hue)),
    topPattern: topPattern(colors.map(c => c.pattern)),
    avgSize: mean(fish.map(f => f.traits.size)),
    avgSpeed: mean(fish.map(f => f.traits.maxSpeed)),
    avgDepth: mean(fish.map(f => f.traits.depth)),
    avgFin: mean(fish.map(f => f.traits.finLength)),
    avgHidden: mean(sizes.map(s => s.hidden)),
    avgConns: mean(sizes.map(s => s.enabledConns)),
    escapeRate: e.attacks > 0 ? e.escapes / e.attacks : 0,
    foodPerFish: n > 0 ? e.foodEaten / n : 0,
    matingsPerFish: n > 0 ? e.matings / n : 0,
    deaths: { ...e.deaths },
  };
}

export class Stats {
  history: StatPoint[] = [];

  /** Appends one point and resets the world's event counters. */
  sample(w: World): void {
    const e = w.events;
    this.history.push({
      tick: w.tick,
      eggs: w.eggs.length,
      M: sexStats(w.fish.filter(f => f.sex === 'M'), e.M),
      F: sexStats(w.fish.filter(f => f.sex === 'F'), e.F),
    });
    w.events = newEvents();

    if (this.history.length >= CONFIG.STATS_MAX) this.merge();
  }

  private merge(): void {
    const out: StatPoint[] = [];
    for (let i = 0; i < this.history.length; i += 2) {
      const a = this.history[i], b = this.history[i + 1];
      out.push({ tick: a.tick, eggs: (a.eggs + b.eggs) / 2, M: mergeSex(a.M, b.M), F: mergeSex(a.F, b.F) });
    }
    this.history = out;
  }
}

/** Averages the numbers; a mode has no counts to merge, so the merged stats keep the earlier one. */
function mergeSex(a: SexStats, b: SexStats): SexStats {
  const m = { ...a, deaths: { ...a.deaths } };
  for (const k of Object.keys(a) as (keyof SexStats)[]) {
    if (k === 'topHue' || k === 'topPattern' || k === 'deaths') continue;
    (m[k] as number) = ((a[k] as number) + (b[k] as number)) / 2;
  }
  for (const c of DEATH_CAUSES) m.deaths[c] = (a.deaths[c] + b.deaths[c]) / 2;
  return m;
}
