import { expect, test } from 'vitest';
import { InnovationTracker, createMinimalGenome } from '../../src/neat/genome';
import { CONFIG } from '../../src/sim/config';
import { DeepAmbusher, feelRange } from '../../src/sim/deep';
import { makeBackground } from '../../src/sim/habitat';
import { createFish, type Fish } from '../../src/sim/fish';
import { createPredator, stepPredator, type Predator, type PredatorView } from '../../src/sim/predator';
import { Rng } from '../../src/sim/rng';
import { INPUT_COUNT, OUTPUT_COUNT } from '../../src/sim/senses';
import { SpatialGrid } from '../../src/sim/spatial';
import { randomTraits } from '../../src/sim/traits';

const W = CONFIG.TANK_W, H = CONFIG.TANK_H;
const BOTTOM = H - CONFIG.SAND_H - CONFIG.PRED_SIZE;
const rng = new Rng(4);
const tracker = new InnovationTracker(INPUT_COUNT + 1 + OUTPUT_COUNT);
const genome = createMinimalGenome(INPUT_COUNT, OUTPUT_COUNT, rng, tracker);
// No rocks: the bottom left is plain sand, outside the bubbles.
const bg = makeBackground([], CONFIG.HABITATS);

function movingFish(id: number, x: number, y: number, speed: number): Fish {
  const traits = randomTraits(new Rng(id));
  traits.size = CONFIG.TRAIT_RANGES.size[1];
  traits.depth = CONFIG.TRAIT_RANGES.depth[0]; // Low enough for either mouth.
  const f = createFish(id, x, y, 'M', traits, genome, 50, null);
  f.speed = speed;
  return f;
}

function view(fish: Fish[]): PredatorView {
  const grid = new SpatialGrid<Fish>(100, W, H);
  for (const f of fish) grid.insert(f);
  return { fish: grid, eggs: [], bg };
}

function lurker(x: number, hunger: number): Predator {
  const p = createPredator('deep', x, BOTTOM, 0);
  p.hunger = hunger;
  return p;
}

test('it does not strike a fast fish too deep even for its mouth', () => {
  const p = lurker(300, 1);
  const tall = movingFish(1, 360, BOTTOM - 60, 4);
  tall.traits.depth = CONFIG.TRAIT_RANGES.depth[1];
  new DeepAmbusher().decide(p, view([tall]), new Rng(1));
  expect([p.state, p.targetId]).toEqual(['lurk', null]);
});

test('it feels a fast fish far and less in the bubbles', () => {
  expect(feelRange(4, 0)).toBe(CONFIG.DEEP_SENSE_RADIUS);
  expect(feelRange(4, CONFIG.BUBBLE_NOISE)).toBeCloseTo(CONFIG.DEEP_SENSE_RADIUS * (1 - CONFIG.BUBBLE_NOISE));
});

test('it lurks on the bottom, strikes a fast fish passing above, and returns after a miss', () => {
  const p = lurker(300, 1);
  const v = view([movingFish(1, 360, BOTTOM - 60, 4)]);
  const ctl = new DeepAmbusher(), r = new Rng(1);
  const states = [p.state];
  const lurking: { speed: number; y: number }[] = [];
  for (let i = 0; i < 2000; i++) {
    stepPredator(p, ctl.decide(p, v, r), W, H);
    if (p.state !== states[states.length - 1]) states.push(p.state);
    if (p.state === 'lurk') lurking.push({ speed: p.speed, y: p.y });
    if (states.length === 4) break;
  }
  expect(states).toEqual(['lurk', 'strike', 'return', 'lurk']);
  expect(lurking.every(l => l.speed === 0 && l.y === BOTTOM)).toBe(true);
});

test('a slow fish passing above is not struck', () => {
  const p = lurker(300, 1);
  new DeepAmbusher().decide(p, view([movingFish(1, 360, BOTTOM - 60, CONFIG.LATERAL_MIN_SPEED)]), new Rng(1));
  expect([p.state, p.targetId]).toEqual(['lurk', null]);
});

test('a strike gives up after DEEP_STRIKE_TICKS', () => {
  const p = lurker(300, 1);
  const v = view([movingFish(1, 360, BOTTOM - 60, 4)]);
  const ctl = new DeepAmbusher(), r = new Rng(1);
  stepPredator(p, ctl.decide(p, v, r), W, H);
  expect(p.state).toBe('strike');
  p.stateTicks = CONFIG.DEEP_STRIKE_TICKS;
  ctl.decide(p, v, r);
  expect([p.state, p.targetId]).toEqual(['return', null]);
});

test('back on the bottom after a strike it forgets the movement it felt before', () => {
  const p = lurker(300, 1);
  p.memoryX = 650;
  const v = view([movingFish(1, 360, BOTTOM - 60, 4)]);
  const ctl = new DeepAmbusher(), r = new Rng(1);
  for (let i = 0; i < 2000; i++) {
    stepPredator(p, ctl.decide(p, v, r), W, H);
    if (p.state === 'return') break;
  }
  for (let i = 0; i < 2000 && p.state === 'return'; i++) stepPredator(p, ctl.decide(p, v, r), W, H);
  expect([p.state, p.memoryX]).toEqual(['lurk', null]);
});

test('a hungry deep predator that waited too long relocates toward the movement it felt', () => {
  const p = lurker(300, 1);
  const ctl = new DeepAmbusher(), r = new Rng(1);
  // Beyond strike reach but within twice the sense radius: remembered, not struck.
  ctl.decide(p, view([movingFish(1, 650, BOTTOM - 60, 4)]), r);
  expect([p.state, p.memoryX]).toEqual(['lurk', 650]);

  const empty = view([]);
  p.stateTicks = CONFIG.LURK_PATIENCE;
  p.hunger = CONFIG.RELOCATE_HUNGER;
  ctl.decide(p, empty, r);
  expect(p.state).toBe('lurk'); // Not hungry enough yet.
  p.hunger = 1;
  const speeds: number[] = [];
  for (let i = 0; i < 2000; i++) {
    stepPredator(p, ctl.decide(p, empty, r), W, H);
    if (p.state !== 'relocate') break;
    speeds.push(p.speed);
  }
  expect(speeds.length).toBeGreaterThan(0);
  expect(Math.max(...speeds)).toBeLessThanOrEqual(CONFIG.DEEP_RELOCATE_SPEED);
  expect(CONFIG.DEEP_RELOCATE_SPEED).toBeLessThan(CONFIG.LATERAL_MIN_SPEED);
  expect(p.state).toBe('lurk');
  expect(Math.abs(p.x - 650)).toBeLessThan(p.size);
  expect([p.y, p.memoryX]).toEqual([BOTTOM, null]);
});

test('a crowd around the target can make a strike miss', () => {
  const lost = (crowd: number) => {
    let n = 0;
    for (let s = 0; s < 50; s++) {
      const p = lurker(300, 1);
      const fish = [movingFish(1, 360, BOTTOM - 60, 4)];
      for (let i = 0; i < crowd; i++) fish.push(movingFish(2 + i, 365 + i, BOTTOM - 40, 0));
      Object.assign(p, { state: 'strike', targetId: 1 });
      new DeepAmbusher().decide(p, view(fish), new Rng(s));
      if (p.targetId === null) n++;
    }
    return n;
  };
  expect(lost(0)).toBe(0);
  expect(lost(10)).toBeGreaterThan(0);
});

test('it strikes the fish that moves unlike its group over a nearer one', () => {
  const p = lurker(300, 1);
  const school = [2, 3, 4].map((id, i) => movingFish(id, 330 + 10 * i, BOTTOM - 30, 2));
  const odd = movingFish(1, 360, BOTTOM - 40, 4);
  new DeepAmbusher().decide(p, view([...school, odd]), new Rng(1));
  expect(p.targetId).toBe(1);
});

test('a strike reaches a fish right above a predator lying level', () => {
  const p = lurker(300, 1);
  const f = movingFish(1, 300, BOTTOM - 80, 4);
  const v = view([f]);
  const ctl = new DeepAmbusher(), r = new Rng(1);
  let closest = Infinity;
  for (let i = 0; i <= CONFIG.DEEP_STRIKE_TICKS; i++) {
    stepPredator(p, ctl.decide(p, v, r), W, H);
    closest = Math.min(closest, Math.hypot(f.x - p.x, f.y - p.y));
  }
  expect(closest).toBeLessThan(p.size + f.traits.size);
});
