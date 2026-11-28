import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { hungerTick } from '../../src/sim/hunt';
import type { Fish } from '../../src/sim/fish';
import { canSwallow, createPredator, edible, stepPredator } from '../../src/sim/predator';
import { Rng } from '../../src/sim/rng';
import { randomTraits } from '../../src/sim/traits';

const W = CONFIG.TANK_W, H = CONFIG.TANK_H;

test('a mouth swallows only a fish lower than itself', () => {
  const mouth = CONFIG.PRED_SIZE * CONFIG.PRED_DEPTH;
  const t = randomTraits(new Rng(1));
  expect(canSwallow({ ...t, size: 10, depth: (mouth - 0.1) / 10 }, mouth)).toBe(true);
  expect(canSwallow({ ...t, size: 10, depth: mouth / 10 }, mouth)).toBe(false);
});

test('a fish too deep for the shallow mouth but below the deep mouth is edible for the deep predator only', () => {
  const mouth = CONFIG.PRED_SIZE * CONFIG.PRED_DEPTH;
  const size = CONFIG.TRAIT_RANGES.size[1];
  const fish = { traits: { ...randomTraits(new Rng(1)), size, depth: mouth * 1.2 / size } } as Fish;
  const hungry = (kind: 'shallow' | 'deep') => Object.assign(createPredator(kind, 0, 0, 0), { hunger: 1 });
  expect(edible(hungry('shallow'), fish)).toBe(false);
  expect(edible(hungry('deep'), fish)).toBe(true);
});

test('a fed predator skips small prey that a starving one takes', () => {
  const [size] = CONFIG.TRAIT_RANGES.size, [depth] = CONFIG.TRAIT_RANGES.depth;
  const fish = { traits: { ...randomTraits(new Rng(1)), size, depth } } as Fish;
  const at = (hunger: number) => edible(Object.assign(createPredator('shallow', 0, 0, 0), { hunger }), fish);
  expect([at(CONFIG.HUNT_HUNGER), at(1)]).toEqual([false, true]);
});

test.each([
  ['shallow', 'patrol', CONFIG.PRED_PATROL_SPEED],
  ['shallow', 'stalk', CONFIG.STALK_SPEED],
  ['shallow', 'strike', CONFIG.PRED_DASH_SPEED],
  ['shallow', 'rest', 0],
  ['deep', 'lurk', 0],
  ['deep', 'strike', CONFIG.DEEP_DASH_SPEED],
  ['deep', 'return', CONFIG.DEEP_RETURN_SPEED],
  ['deep', 'relocate', CONFIG.DEEP_RELOCATE_SPEED],
] as const)('stepPredator moves a %s predator at the %s speed', (kind, state, speed) => {
  const p = createPredator(kind, 400, 300, 0);
  p.state = state;
  stepPredator(p, { turn: 0, thrust: 1 }, W, H);
  expect(p.x - 400).toBeCloseTo(speed);
});

test('stepPredator bounces off the sand, gets hungrier and counts ticks in the state', () => {
  const p = createPredator('shallow', 400, H - CONFIG.SAND_H, Math.PI / 2);
  stepPredator(p, { turn: 0, thrust: 1 }, W, H);
  expect(p.y).toBe(H - CONFIG.SAND_H - p.size);
  expect(Math.sin(p.heading)).toBeLessThan(0);
  expect(p.hunger).toBe(hungerTick(CONFIG.HUNT_HUNGER, 'shallow'));
  expect(p.stateTicks).toBe(1);
});

test('running out of stamina ends a strike in rest and restarts the state ticks', () => {
  const p = createPredator('shallow', 400, 300, 0);
  Object.assign(p, { state: 'strike', targetId: 3, stamina: CONFIG.PRED_STAMINA_DRAIN, stateTicks: 10 });
  stepPredator(p, { turn: 0, thrust: 1 }, W, H);
  expect([p.state, p.targetId, p.stamina, p.stateTicks]).toEqual(['rest', null, 0, 0]);
});
