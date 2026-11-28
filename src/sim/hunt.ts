import { CONFIG } from './config';
import type { Rng } from './rng';
import { hueDist, type ColorGenes } from './traits';

export type PredatorKind = 'shallow' | 'deep';

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Hunger after one tick, capped at 1. */
export function hungerTick(hunger: number, kind: PredatorKind): number {
  return Math.min(1, hunger + CONFIG.HUNGER_RATE[kind]);
}

/** Hunger after eating a fish of this size, floored at 0. */
export function afterMeal(hunger: number, preySize: number): number {
  return Math.max(0, hunger - CONFIG.MEAL_PER_SIZE2 * preySize * preySize);
}

/** Smallest prey worth taking at this hunger. */
export function minPreySize(hunger: number): number {
  const [lo, hi] = CONFIG.TRAIT_RANGES.size;
  return lo + ((lo + hi) / 2 - lo) * (1 - hunger);
}

/** True when hunger has reached the point where the predator starts picking targets. */
export function wantsToHunt(hunger: number): boolean {
  return hunger >= CONFIG.HUNT_HUNGER;
}

/** Lower is a better target. `oddity` and `isolation` are 0..1. */
export function targetScore(distance: number, oddity: number, isolation: number): number {
  return distance / (1 + CONFIG.ODD_W * oddity + CONFIG.ISO_W * isolation);
}

/** Shallow oddity: color/pattern difference from neighbours, 0..1; 0 with none. */
export function colorOddity(c: ColorGenes, neighbours: readonly ColorGenes[]): number {
  if (neighbours.length === 0) return 0;
  const hue = mean(neighbours.map((n) => 2 * hueDist(c.hue, n.hue)));
  const pattern = neighbours.filter((n) => n.pattern !== c.pattern).length / neighbours.length;
  return (hue + pattern) / 2;
}

/** Deep oddity: the candidate's speed against its neighbours' mean, 0..1; 0 with none. */
export function speedOddity(speed: number, neighbourSpeeds: readonly number[]): number {
  if (neighbourSpeeds.length === 0) return 0;
  const m = mean(neighbourSpeeds);
  return m === 0 ? (speed > 0 ? 1 : 0) : clamp01((speed - m) / m);
}

/** True when the crowd around the target makes the predator lose it this tick. */
export function confused(crowd: number, rng: Rng): boolean {
  return rng.chance(Math.min(CONFIG.CONFUSION_MAX, CONFIG.CONFUSION_PER_FISH * crowd));
}
