import { expect, test } from 'vitest';
import { InnovationTracker, createMinimalGenome } from '../../src/neat/genome';
import { CONFIG } from '../../src/sim/config';
import { makeBackground } from '../../src/sim/habitat';
import { createFish, type Fish } from '../../src/sim/fish';
import { createPredator, stepPredator, type Predator, type PredatorView } from '../../src/sim/predator';
import type { Egg } from '../../src/sim/reproduction';
import { Rng } from '../../src/sim/rng';
import { INPUT_COUNT, OUTPUT_COUNT } from '../../src/sim/senses';
import { ShallowHunter } from '../../src/sim/shallow';
import { SpatialGrid } from '../../src/sim/spatial';
import { randomTraits } from '../../src/sim/traits';

const W = CONFIG.TANK_W, H = CONFIG.TANK_H;
const rng = new Rng(4);
const tracker = new InnovationTracker(INPUT_COUNT + 1 + OUTPUT_COUNT);
const genome = createMinimalGenome(INPUT_COUNT, OUTPUT_COUNT, rng, tracker);
const bg = makeBackground([]);
const WATER_H = H - CONFIG.SAND_H;
const FISH_X = W / 2, Y = 20;

function conspicuousFish(id: number, x: number, y: number): Fish {
  const traits = randomTraits(new Rng(id));
  const color = { hue: 0.05, brightness: 1, pattern: 'stripes' as const, patternCount: 3, hue2: 0.9 };
  traits.colorM = color;
  traits.colorF = color;
  traits.size = CONFIG.TRAIT_RANGES.size[1];
  traits.depth = CONFIG.TRAIT_RANGES.depth[0]; // Low enough for either mouth.
  return createFish(id, x, y, 'M', traits, genome, 50, null);
}

function view(fish: Fish[], eggs: Egg[] = []): PredatorView {
  const grid = new SpatialGrid<Fish>(100, W, H);
  for (const f of fish) grid.insert(f);
  return { fish: grid, eggs, bg };
}

/** A predator `d` px left of the fish, facing it. */
function hunter(d: number, hunger: number): Predator {
  const p = createPredator('shallow', FISH_X - d, Y, 0);
  p.hunger = hunger;
  return p;
}

test('a fed predator patrols and picks no target', () => {
  const p = hunter(150, 0);
  new ShallowHunter().decide(p, view([conspicuousFish(1, FISH_X, Y)]), new Rng(1));
  expect([p.state, p.targetId]).toEqual(['patrol', null]);
});

test('a hungry predator stalks below the lateral-line threshold, then strikes in range', () => {
  const p = hunter(250, 1);
  const f = conspicuousFish(1, FISH_X, Y);
  const v = view([f]);
  const ctl = new ShallowHunter(), r = new Rng(1);
  const stalkSpeeds: number[] = [];
  stepPredator(p, ctl.decide(p, v, r), W, H);
  expect([p.state, p.targetId]).toEqual(['stalk', 1]);
  let strikeFrom = Infinity;
  for (let i = 0; i < 1000 && p.state === 'stalk'; i++) {
    stalkSpeeds.push(p.speed);
    strikeFrom = Math.hypot(f.x - p.x, f.y - p.y);
    stepPredator(p, ctl.decide(p, v, r), W, H);
  }
  expect(Math.max(...stalkSpeeds)).toBeLessThanOrEqual(CONFIG.STALK_SPEED);
  expect(CONFIG.STALK_SPEED).toBeLessThan(CONFIG.LATERAL_MIN_SPEED);
  expect(p.state).toBe('strike');
  // It strikes on the first stalk tick within range, not later.
  expect(strikeFrom).toBeLessThanOrEqual(CONFIG.STRIKE_RANGE);
  expect(strikeFrom).toBeGreaterThan(CONFIG.STRIKE_RANGE - CONFIG.STALK_SPEED);
});

test('shade shrinks the spotting range', () => {
  const f = conspicuousFish(1, FISH_X, Y);
  // This fish is seen from about 300 px near the surface, 110 px deep in the shade.
  const lit = hunter(280, 1);
  new ShallowHunter().decide(lit, view([f]), new Rng(1));
  expect(lit.state).toBe('stalk');
  const deepFish = conspicuousFish(1, FISH_X, WATER_H - 30);
  const shaded = createPredator('shallow', FISH_X - 280, WATER_H - 30, 0);
  shaded.hunger = 1;
  new ShallowHunter().decide(shaded, view([deepFish]), new Rng(1));
  expect(shaded.state).toBe('patrol');
});

test('it loses a stalked fish it can no longer see and does not count an attack', () => {
  const p = hunter(280, 1);
  const f = conspicuousFish(1, FISH_X, Y);
  const ctl = new ShallowHunter(), r = new Rng(1);
  ctl.decide(p, view([f]), r);
  expect(p.state).toBe('stalk');
  f.y = WATER_H - 30; // The fish dived into the dark.
  p.y = f.y; // The predator follows it down, still 280 px away.
  ctl.decide(p, view([f]), r);
  expect([p.state, p.targetId]).toEqual(['patrol', null]);
});

test('a stalk gives up after STALK_TICKS', () => {
  const p = hunter(280, 1);
  const ctl = new ShallowHunter(), r = new Rng(1);
  const v = view([conspicuousFish(1, FISH_X, Y)]);
  ctl.decide(p, v, r);
  expect(p.state).toBe('stalk');
  p.stateTicks = CONFIG.STALK_TICKS;
  ctl.decide(p, v, r);
  expect([p.state, p.targetId]).toEqual(['patrol', null]);
});

/** Ticks a predator spends striking a still fish 70 px ahead before it rests. */
function strikeTicks(hunger: number): { ticks: number; p: Predator; v: PredatorView; ctl: ShallowHunter; r: Rng } {
  const p = hunter(70, hunger);
  const v = view([conspicuousFish(1, FISH_X, Y)]);
  const ctl = new ShallowHunter(), r = new Rng(1);
  let ticks = 0;
  for (let i = 0; i < 1000 && p.state !== 'rest'; i++) {
    stepPredator(p, ctl.decide(p, v, r), W, H);
    if (p.state === 'strike') ticks++;
  }
  return { ticks, p, v, ctl, r };
}

test('a strike ends in rest when stamina runs out', () => {
  const { ticks, p, v, ctl, r } = strikeTicks(1);
  expect(ticks).toBeGreaterThan(0);
  expect([p.state, p.targetId, p.stamina]).toEqual(['rest', null, 0]);
  // Rest: no movement and no hunt even with prey in view, until stamina refills.
  const rx = p.x, ry = p.y;
  stepPredator(p, ctl.decide(p, v, r), W, H);
  expect([p.x, p.y, p.state]).toEqual([rx, ry, 'rest']);
  for (let i = 0; i < CONFIG.PRED_STAMINA_MAX / CONFIG.PRED_STAMINA_REFILL + 2 && p.state === 'rest'; i++) {
    stepPredator(p, ctl.decide(p, v, r), W, H);
  }
  expect(p.state).toBe('patrol');
});

test('hungrier means longer strikes', () => {
  expect(strikeTicks(1).ticks).toBeGreaterThan(strikeTicks(CONFIG.HUNT_HUNGER).ticks);
});

test('a lone target is never lost to confusion; a crowded one is', () => {
  const lost = (crowd: number) => {
    let n = 0;
    for (let s = 0; s < 50; s++) {
      const p = hunter(70, 1);
      const fish = [conspicuousFish(1, FISH_X, Y)];
      for (let i = 0; i < crowd; i++) fish.push(conspicuousFish(2 + i, FISH_X + 5 + i, Y + 20));
      p.state = 'strike';
      p.targetId = 1;
      new ShallowHunter().decide(p, view(fish), new Rng(s));
      if (p.targetId === null) n++;
    }
    return n;
  };
  expect(lost(0)).toBe(0);
  expect(lost(10)).toBeGreaterThan(0);
});

test('it picks the odd fish out of a group over a nearer schooled one', () => {
  const p = hunter(150, 1);
  const school = [2, 3, 4, 5].map((id, i) => {
    const f = conspicuousFish(id, FISH_X + 20 * i, Y + 30);
    f.traits.colorM = { ...f.traits.colorM, hue: 0.3, pattern: 'spots' };
    return f;
  });
  const odd = conspicuousFish(1, FISH_X + 40, Y + 10);
  new ShallowHunter().decide(p, view([odd, ...school]), new Rng(1));
  expect(p.targetId).toBe(1);
});

test('it ignores fish outside its view cone', () => {
  const p = hunter(-100, 1); // The fish is behind it.
  new ShallowHunter().decide(p, view([conspicuousFish(1, FISH_X, Y)]), new Rng(1));
  expect(p.state).toBe('patrol');
});

test('with no fish in sight it steers only to a touching egg', () => {
  const p = createPredator('shallow', FISH_X, Y, 0);
  const turnFor = (dy: number) =>
    new ShallowHunter().decide(p, view([], [{ id: 9, x: FISH_X, y: Y + dy, energy: 5 } as Egg]), new Rng(1)).turn;
  expect(turnFor(p.size)).toBe(1);
  expect(Math.abs(turnFor(p.size + 100))).toBeLessThanOrEqual(CONFIG.PRED_WANDER_TURN);
});

test('patrol drifts up from deep water', () => {
  const meanTurn = (y: number) => {
    const p = createPredator('shallow', W / 2, y, 0);
    const ctl = new ShallowHunter(), r = new Rng(1);
    let sum = 0, abs = 0;
    for (let i = 0; i < 200; i++) {
      const t = ctl.decide(p, view([]), r).turn;
      sum += t;
      abs += Math.abs(t);
    }
    return { mean: sum / 200, abs: abs / 200 };
  };
  expect(meanTurn(WATER_H - 100).mean).toBeLessThan(-0.05);
  expect(meanTurn(0.2 * WATER_H).abs).toBeLessThanOrEqual(CONFIG.PRED_WANDER_TURN);
});
