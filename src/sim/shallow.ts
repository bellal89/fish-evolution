import { CONFIG } from './config';
import type { Fish } from './fish';
import { colorOddity, confused, targetScore, wantsToHunt } from './hunt';
import { lightAt, lightCenter } from './light';
import {
  edible, inViewCone, setState, steerTo, steerToEgg,
  type Predator, type PredatorAction, type PredatorController, type PredatorView,
} from './predator';
import type { Rng } from './rng';
import { expressedColor, visibility } from './traits';

const WATER_H = CONFIG.TANK_H - CONFIG.SAND_H;

/** Hunts by sight: patrols near the light, stalks a picked fish slowly, then strikes. */
export class ShallowHunter implements PredatorController {
  decide(p: Predator, view: PredatorView, rng: Rng): PredatorAction {
    if (p.state === 'rest') return { turn: 0, thrust: 0 };

    if (p.state === 'strike') {
      const t = this.target(p, view);
      if (t && !confused(this.near(view, t, CONFIG.CONFUSION_RADIUS).length, rng)) {
        return { turn: steerTo(p, t.x, t.y), thrust: 1 };
      }
      return this.drop(p, view, rng);
    }

    if (p.state === 'stalk') {
      const t = this.target(p, view);
      if (t && this.spotted(p, t, view) && p.stateTicks < CONFIG.STALK_TICKS) return this.approach(p, t);
      return this.drop(p, view, rng);
    }

    const prey = wantsToHunt(p.hunger) ? this.pick(p, view) : null;
    if (prey) {
      setState(p, 'stalk');
      p.targetId = prey.id;
      return this.approach(p, prey);
    }
    return this.patrol(p, view, rng);
  }

  /** Stalks toward the target and strikes once it is in range. */
  private approach(p: Predator, t: Fish): PredatorAction {
    if (Math.hypot(t.x - p.x, t.y - p.y) <= CONFIG.STRIKE_RANGE) {
      setState(p, 'strike');
      // A hungrier predator strikes longer; a tired one cannot exceed what it has left.
      p.stamina = Math.min(p.stamina, CONFIG.PRED_STAMINA_MAX * (0.6 + 0.4 * p.hunger));
    }
    return { turn: steerTo(p, t.x, t.y), thrust: 1 };
  }

  /** Back to patrol; it may pick a target again from the next tick. */
  private drop(p: Predator, view: PredatorView, rng: Rng): PredatorAction {
    setState(p, 'patrol');
    p.targetId = null;
    return this.patrol(p, view, rng);
  }

  /** Random wander, softly drawn toward the light spot and the upper water; eggs at the mouth first. */
  private patrol(p: Predator, view: PredatorView, rng: Rng): PredatorAction {
    const egg = steerToEgg(p, view.eggs);
    if (egg !== null) return { turn: egg, thrust: 1 };
    let turn = rng.range(-1, 1) * CONFIG.PRED_WANDER_TURN;
    const cx = lightCenter(view.tick);
    if (Math.abs(p.x - cx) > CONFIG.LIGHT_SPOT_WIDTH || p.y > 0.6 * WATER_H) {
      turn += CONFIG.PRED_WANDER_TURN * steerTo(p, cx, 0.3 * WATER_H);
    }
    return { turn, thrust: 1 };
  }

  /** The target while it is anywhere within view range, whatever its visibility. */
  private target(p: Predator, view: PredatorView): Fish | null {
    return view.fish.query(p.x, p.y, CONFIG.PRED_VIEW_RANGE).find(f => f.id === p.targetId) ?? null;
  }

  /** In the view cone and within the range its color and the light allow. */
  private spotted(p: Predator, f: Fish, view: PredatorView): boolean {
    const vis = visibility(expressedColor(f.traits, f.sex), view.bg(f.x, f.y));
    const light = CONFIG.LIGHT_VIS_MIN + (1 - CONFIG.LIGHT_VIS_MIN) * lightAt(f.x, f.y, view.tick);
    return Math.hypot(f.x - p.x, f.y - p.y) <= CONFIG.PRED_VIEW_RANGE * vis * light && inViewCone(p, f.x, f.y);
  }

  /** Best-scoring spotted fish worth eating: near, odd-colored and alone wins. */
  private pick(p: Predator, view: PredatorView): Fish | null {
    let best: Fish | null = null;
    let bestScore = Infinity;
    for (const f of view.fish.query(p.x, p.y, CONFIG.PRED_VIEW_RANGE)) {
      if (!edible(p, f) || !this.spotted(p, f, view)) continue;
      const neighbours = this.near(view, f, CONFIG.ODDITY_RADIUS);
      const oddity = colorOddity(expressedColor(f.traits, f.sex), neighbours.map(n => expressedColor(n.traits, n.sex)));
      const score = targetScore(Math.hypot(f.x - p.x, f.y - p.y), oddity, 1 / (1 + neighbours.length));
      if (score < bestScore) { best = f; bestScore = score; }
    }
    return best;
  }

  /** Other fish within `r` of `f`. */
  private near(view: PredatorView, f: Fish, r: number): Fish[] {
    return view.fish.query(f.x, f.y, r).filter(n => n !== f);
  }
}
