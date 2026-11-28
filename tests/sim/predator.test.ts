import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { hungerTick } from '../../src/sim/hunt';
import { canSwallow, createPredator, stepPredator } from '../../src/sim/predator';
import { Rng } from '../../src/sim/rng';
import { randomTraits } from '../../src/sim/traits';

const W = CONFIG.TANK_W, H = CONFIG.TANK_H;

test('the predator swallows only a fish lower than itself', () => {
  const height = CONFIG.PRED_SIZE * CONFIG.PRED_DEPTH;
  const t = randomTraits(new Rng(1));
  expect(canSwallow({ ...t, size: 10, depth: (height - 0.1) / 10 })).toBe(true);
  expect(canSwallow({ ...t, size: 10, depth: height / 10 })).toBe(false);
});

test.each([
  ['patrol', CONFIG.PRED_PATROL_SPEED],
  ['stalk', CONFIG.STALK_SPEED],
  ['strike', CONFIG.PRED_DASH_SPEED],
  ['rest', 0],
] as const)('stepPredator moves at the %s speed', (state, speed) => {
  const p = createPredator('shallow', 400, 300, 0);
  p.state = state;
  stepPredator(p, { turn: 0, thrust: 1 }, W, H);
  expect(p.x - 400).toBeCloseTo(speed);
});

test('stepPredator bounces off the sand, gets hungrier and counts ticks in the state', () => {
  const p = createPredator('shallow', 400, H - CONFIG.SAND_H, Math.PI / 2);
  stepPredator(p, { turn: 0, thrust: 1 }, W, H);
  expect(p.y).toBe(H - CONFIG.SAND_H - p.size);
  expect(Math.sin(p.heading)).toBeLessThan(0);
  expect(p.hunger).toBe(hungerTick(0, 'shallow'));
  expect(p.stateTicks).toBe(1);
});

test('running out of stamina ends a strike in rest and restarts the state ticks', () => {
  const p = createPredator('shallow', 400, 300, 0);
  Object.assign(p, { state: 'strike', targetId: 3, stamina: CONFIG.PRED_STAMINA_DRAIN, stateTicks: 10 });
  stepPredator(p, { turn: 0, thrust: 1 }, W, H);
  expect([p.state, p.targetId, p.stamina, p.stateTicks]).toEqual(['rest', null, 0, 0]);
});
