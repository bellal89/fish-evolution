import { CONFIG } from './config';
import type { Fish } from './fish';
import { confused, speedOddity, targetScore, wantsToHunt } from './hunt';
import {
  edible, fishNear, setState, steerTo,
  type Predator, type PredatorAction, type PredatorController, type PredatorView,
} from './predator';
import type { Rng } from './rng';
import { expressedColor, visibility } from './traits';

/** The y of a predator lying on the floor. */
const bottom = (p: Predator): number => CONFIG.TANK_H - CONFIG.SAND_H - p.size;

/** How far the deep predator feels a fish moving at this speed, from a spot with this noise. */
export function feelRange(speed: number, noise: number): number {
  if (speed <= CONFIG.LATERAL_MIN_SPEED) return 0;
  return CONFIG.DEEP_SENSE_RADIUS * Math.min(1, speed / 4) * (1 - noise);
}

/** Hunts by the lateral line and by short sight: lurks on the bottom and strikes a fish moving or seen close above. */
export class DeepAmbusher implements PredatorController {
  decide(p: Predator, view: PredatorView, rng: Rng): PredatorAction {
    switch (p.state) {
      case 'strike': return this.strike(p, view, rng);
      case 'return': return this.goDown(p);
      case 'relocate': return this.relocate(p);
      default: return this.lurk(p, view, rng);
    }
  }

  /**
   * Strikes the best felt or seen fish in reach; remembers the strongest movement farther away,
   * and moves there when hungry and the wait has been too long.
   */
  private lurk(p: Predator, view: PredatorView, rng: Rng): PredatorAction {
    const noise = view.bg(p.x, p.y).noise;
    const hunting = wantsToHunt(p.hunger);
    let prey: Fish | null = null;
    let bestScore = Infinity;
    let strongest = 0;
    for (const f of view.fish.query(p.x, p.y, 2 * CONFIG.DEEP_SENSE_RADIUS)) {
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      const felt = feelRange(f.speed, noise);
      if (d > CONFIG.DEEP_STRIKE_RANGE) {
        if (d < 2 * felt && f.speed > strongest) { strongest = f.speed; p.memoryX = f.x; }
        continue;
      }
      if (!hunting || !edible(p, f)) continue;
      const seen = d < CONFIG.DEEP_SIGHT_RANGE * visibility(expressedColor(f.traits, f.sex), view.bg(f.x, f.y));
      if (d >= felt && !seen) continue;
      const neighbours = fishNear(view, f, CONFIG.ODDITY_RADIUS);
      const oddity = speedOddity(f.speed, neighbours.map(n => n.speed));
      const score = targetScore(d, oddity, 1 / (1 + neighbours.length));
      if (score < bestScore) { prey = f; bestScore = score; }
    }

    if (prey) {
      setState(p, 'strike');
      p.targetId = prey.id;
      return { turn: steerTo(p, prey.x, prey.y), thrust: 1 };
    }
    if (p.hunger > CONFIG.RELOCATE_HUNGER && p.stateTicks >= CONFIG.LURK_PATIENCE) {
      setState(p, 'relocate');
      p.memoryX ??= rng.range(p.size, CONFIG.TANK_W - p.size);
      return this.relocate(p);
    }
    return this.lie(p);
  }

  /** Dashes at the target until a timeout or confusion, or the target is gone; then back down. */
  private strike(p: Predator, view: PredatorView, rng: Rng): PredatorAction {
    const t = view.fish.query(p.x, p.y, CONFIG.DEEP_SENSE_RADIUS).find(f => f.id === p.targetId);
    if (!t || p.stateTicks >= CONFIG.DEEP_STRIKE_TICKS || confused(fishNear(view, t, CONFIG.CONFUSION_RADIUS).length, rng)) {
      setState(p, 'return');
      p.targetId = null;
      return this.goDown(p);
    }
    return { turn: steerTo(p, t.x, t.y), thrust: 1 };
  }

  /** Swims down to the bottom, then lurks afresh: a memory never outlives its lurk. */
  private goDown(p: Predator): PredatorAction {
    if (p.y < bottom(p)) return { turn: steerTo(p, p.x, bottom(p)), thrust: 1 };
    setState(p, 'lurk');
    p.memoryX = null;
    return this.lie(p);
  }

  /** Moves along the bottom to the remembered x; there it settles down to lurk. */
  private relocate(p: Predator): PredatorAction {
    const x = p.memoryX!;
    if (Math.abs(x - p.x) >= p.size) return { turn: steerTo(p, x, bottom(p)), thrust: 1 };
    setState(p, 'return');
    return this.goDown(p);
  }

  /** Still, turning to lie level. */
  private lie(p: Predator): PredatorAction {
    return { turn: steerTo(p, p.x + (Math.cos(p.heading) >= 0 ? 1 : -1), p.y), thrust: 0 };
  }
}
