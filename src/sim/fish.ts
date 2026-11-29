import { Network } from '../neat/network';
import { genomeSize, type Genome } from '../neat/genome';
import { CONFIG } from './config';
import type { Dirt } from './food';
import { keepInTank, wrapAngle } from './geom';
import { INPUT_COUNT, OUTPUT_COUNT } from './senses';
import type { Sex, Traits } from './traits';

export interface Fish {
  id: number;
  x: number;
  y: number;
  heading: number;
  speed: number;
  energy: number;
  /** Spent energy waiting to be excreted. */
  gut: number;
  /** Natural age, ticks. */
  age: number;
  /** Extra age from waste and bodies, ticks. It counts toward death, not maturity. */
  wasteAge: number;
  sex: Sex;
  traits: Traits;
  genome: Genome;
  brain: Network;
  parents: [number, number] | null;
  children: number;
  mateCooldown: number;
  /** Ticks left before the fish can bite algae again. */
  biteCooldown: number;
  lastOutputs: Float32Array;
  lastInputs: Float32Array;
  /** Mature, enough energy and off cooldown. */
  ready: boolean;
}

/** Age at which a fish can mate: later for a bigger body and a bigger brain. */
export function maturityAge(f: Fish): number {
  return CONFIG.MATURITY_TICKS_PER_SIZE * f.traits.size + CONFIG.MATURITY_TICKS_PER_NODE * genomeSize(f.genome).hidden;
}

export function isMature(f: Fish): boolean {
  return f.age >= maturityAge(f);
}

export function updateReady(f: Fish): void {
  f.ready = isMature(f) && f.energy >= f.traits.mateThreshold && f.mateCooldown === 0;
}

export function createFish(
  id: number, x: number, y: number, sex: Sex, traits: Traits, genome: Genome,
  energy: number, parents: [number, number] | null,
): Fish {
  const f: Fish = {
    id, x, y, heading: 0, speed: 0, energy, gut: 0, age: 0, wasteAge: 0, sex, traits, genome,
    brain: new Network(genome), parents, children: 0, mateCooldown: 0, biteCooldown: 0,
    lastOutputs: new Float32Array(OUTPUT_COUNT), lastInputs: new Float32Array(INPUT_COUNT),
    ready: false,
  };
  updateReady(f);
  return f;
}

export const maxEnergy = (t: Traits): number => CONFIG.ENERGY_CAP_PER_SIZE2 * t.size ** 2;

/** Max speed after the drag of a deep body and, for a male, long fins. */
export function topSpeed(f: Fish): number {
  const { maxSpeed, depth, finLength } = f.traits;
  const [lo, hi] = CONFIG.TRAIT_RANGES.depth;
  const fins = f.sex === 'M' ? 1 - CONFIG.FIN_DRAG * finLength : 1;
  return maxSpeed * (1 - (CONFIG.DEPTH_DRAG * (depth - lo)) / (hi - lo)) * fins;
}

/** Energy spent this tick: upkeep, movement, turning and brain. */
export function tickCost(f: Fish): number {
  const { size } = f.traits;
  const { hidden, enabledConns } = genomeSize(f.genome);
  return (
    CONFIG.BASE_COST * size +
    CONFIG.MOVE_COST * size * f.speed * f.speed +
    CONFIG.TURN_COST * size * f.lastOutputs[0] ** 2 +
    CONFIG.BRAIN_NODE_COST * hidden +
    CONFIG.BRAIN_CONN_COST * enabledConns
  );
}

/** Turns, sets speed and moves; keeps the fish in the water and bounces its heading off walls. */
export function applyOutputs(f: Fish, out: Float32Array, tankW: number, tankH: number): void {
  const [turn, thrust] = out;
  f.heading = wrapAngle(f.heading + turn * CONFIG.TURN_RATE);
  f.speed = ((thrust + 1) / 2) * topSpeed(f);
  f.x += Math.cos(f.heading) * f.speed;
  f.y += Math.sin(f.heading) * f.speed;
  keepInTank(f, f.traits.size, tankW, tankH - CONFIG.SAND_H);
}

/** Moves the tick cost from energy into the gut; the total is unchanged. */
export function payCost(f: Fish): void {
  const paid = Math.min(tickCost(f), f.energy);
  f.energy -= paid;
  f.gut += paid;
}

/** Returns the gut contents (to become waste) once there is enough, else 0. */
export function excrete(b: { gut: number }): number {
  if (b.gut < CONFIG.EXCRETE_AMOUNT) return 0;
  const out = b.gut;
  b.gut = 0;
  return out;
}

export function advanceAge(f: Fish): void {
  f.age += 1;
  f.mateCooldown = Math.max(0, f.mateCooldown - 1);
  f.biteCooldown = Math.max(0, f.biteCooldown - 1);
}

export function isDead(f: Fish): boolean {
  return f.energy <= 0 || f.age + f.wasteAge >= f.traits.lifespanTicks;
}

/** Extra age for this tick: N if the fish touches waste, N * K if it touches a body, times the pollution multiplier. */
export function wasteHarm(f: Pick<Fish, 'x' | 'y' | 'traits'>, near: Iterable<Dirt>, pollutionMul = 1): number {
  let harm = 0;
  for (const d of near) {
    if (Math.hypot(d.x - f.x, d.y - f.y) >= f.traits.size + d.size + CONFIG.EAT_REACH) continue;
    if (d.size > 0) return CONFIG.WASTE_AGE_TICKS * CONFIG.BODY_AGE_MULT * pollutionMul;
    harm = CONFIG.WASTE_AGE_TICKS * pollutionMul;
  }
  return harm;
}
