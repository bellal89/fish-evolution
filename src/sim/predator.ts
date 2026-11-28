import { CONFIG } from './config';
import type { Background } from './habitat';
import { hungerTick, minPreySize, type PredatorKind } from './hunt';
import type { Egg } from './reproduction';
import type { Fish } from './fish';
import { clamp, keepInTank, wrapAngle } from './geom';
import type { Rng } from './rng';
import type { SpatialGrid } from './spatial';
import type { Traits } from './traits';

export type PredatorState = 'patrol' | 'stalk' | 'strike' | 'rest' | 'lurk' | 'return' | 'relocate';

/** The predator swallows a fish only if the fish's body is lower than its own. */
export function canSwallow(t: Traits): boolean {
  return t.size * t.depth < CONFIG.PRED_SIZE * CONFIG.PRED_DEPTH;
}

export interface Predator {
  kind: PredatorKind;
  x: number;
  y: number;
  heading: number;
  speed: number;
  size: number;
  maxSpeed: number;
  stamina: number;
  /** 0 = full, 1 = starving. Grows each tick; a meal lowers it. Not nutrients. */
  hunger: number;
  gut: number;
  state: PredatorState;
  targetId: number | null;
  /** Ticks spent in the current state (stalk timeout, lurk patience). */
  stateTicks: number;
}

export interface PredatorAction {
  /** -1..1 */
  turn: number;
  /** 0..1 */
  thrust: number;
}

export interface PredatorView {
  fish: SpatialGrid<Fish>;
  eggs: Egg[];
  bg(x: number, y: number): Background;
  tick: number;
}

/** Seam where a learned predator brain can replace the script. */
export interface PredatorController {
  decide(p: Predator, view: PredatorView, rng: Rng): PredatorAction;
}

export function createPredator(kind: PredatorKind, x: number, y: number, heading: number): Predator {
  return {
    kind, x, y, heading, speed: 0,
    size: CONFIG.PRED_SIZE,
    maxSpeed: CONFIG.PRED_DASH_SPEED,
    stamina: CONFIG.PRED_STAMINA_MAX,
    hunger: 0, gut: 0, state: 'patrol', targetId: null, stateTicks: 0,
  };
}

/** Switches state and restarts the state's tick count. */
export function setState(p: Predator, state: PredatorState): void {
  p.state = state;
  p.stateTicks = 0;
}

/** Fish that kind can eat at this hunger: big enough and low enough to swallow. */
export function edible(p: Predator, f: Fish): boolean {
  return f.traits.size >= minPreySize(p.hunger) && canSwallow(f.traits);
}

/** Turn (-1..1) that heads the predator toward a point. */
export function steerTo(p: Predator, x: number, y: number): number {
  const diff = wrapAngle(Math.atan2(y - p.y, x - p.x) - p.heading);
  return clamp(diff / CONFIG.PRED_TURN_RATE, -1, 1);
}

/** True when the point lies inside the predator's field of view. */
export function inViewCone(p: Predator, x: number, y: number): boolean {
  return Math.abs(wrapAngle(Math.atan2(y - p.y, x - p.x) - p.heading)) <= CONFIG.PRED_VIEW_ANGLE / 2;
}

/** Turn toward an egg the predator is about to touch, or null with none near. */
export function steerToEgg(p: Predator, eggs: readonly Egg[]): number | null {
  const reach = p.size + CONFIG.PRED_EGG_REACH;
  for (const egg of eggs) {
    if (Math.hypot(egg.x - p.x, egg.y - p.y) <= reach) return steerTo(p, egg.x, egg.y);
  }
  return null;
}

function stateSpeed(state: PredatorState): number {
  switch (state) {
    case 'patrol': return CONFIG.PRED_PATROL_SPEED;
    case 'stalk': return CONFIG.STALK_SPEED;
    case 'strike': return CONFIG.PRED_DASH_SPEED;
    // Rest; the deep kind's states get their speeds with it.
    default: return 0;
  }
}

/** Applies the action: turn, move, bounce off walls, update stamina, hunger and state. */
export function stepPredator(p: Predator, a: PredatorAction, tankW: number, tankH: number): void {
  p.heading = wrapAngle(p.heading + a.turn * CONFIG.PRED_TURN_RATE);
  p.speed = stateSpeed(p.state) * a.thrust;
  p.x += Math.cos(p.heading) * p.speed;
  p.y += Math.sin(p.heading) * p.speed;
  keepInTank(p, p.size, tankW, tankH - CONFIG.SAND_H);

  p.stateTicks++;
  if (p.state === 'strike') {
    p.stamina = Math.max(0, p.stamina - CONFIG.PRED_STAMINA_DRAIN);
    if (p.stamina === 0) { setState(p, 'rest'); p.targetId = null; }
  } else {
    p.stamina = Math.min(CONFIG.PRED_STAMINA_MAX, p.stamina + CONFIG.PRED_STAMINA_REFILL);
    if (p.state === 'rest' && p.stamina >= CONFIG.PRED_STAMINA_MAX) setState(p, 'patrol');
  }
  p.hunger = hungerTick(p.hunger, p.kind);
}
