import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import {
  afterMeal,
  colorOddity,
  confused,
  hungerTick,
  minPreySize,
  speedOddity,
  targetScore,
  wantsToHunt,
} from '../../src/sim/hunt';
import { Rng } from '../../src/sim/rng';

test('hunger grows per kind and caps at 1', () => {
  expect(hungerTick(0, 'shallow')).toBeCloseTo(1 / 4800);
  expect(hungerTick(0, 'deep')).toBeCloseTo(1 / 12000);
  expect(hungerTick(1, 'deep')).toBe(1);
});
test('a big meal fills, a small one barely', () => {
  expect(afterMeal(1, 20)).toBe(0);
  expect(afterMeal(1, 6)).toBeCloseTo(1 - 0.09);
});
test('a starving predator takes any size, a fed one only mid-size and up', () => {
  const [lo, hi] = CONFIG.TRAIT_RANGES.size;
  expect(minPreySize(1)).toBe(lo);
  expect(minPreySize(0)).toBe((lo + hi) / 2);
});
test('hunting starts at HUNT_HUNGER', () => {
  expect(wantsToHunt(0.29)).toBe(false);
  expect(wantsToHunt(0.3)).toBe(true);
});
test('a lone fish beats a schooled one at the same distance', () => {
  expect(targetScore(100, 0, 1)).toBeLessThan(targetScore(100, 0, 1 / 6));
});
test('the odd-colored fish in a group stands out', () => {
  const blue = { hue: 0.55, brightness: 0.5, pattern: 'solid', patternCount: 1, hue2: 0.55 } as const;
  const red = { ...blue, hue: 0.05 };
  expect(colorOddity(red, [blue, blue, blue])).toBeGreaterThan(colorOddity(blue, [blue, blue, red]));
  expect(colorOddity(red, [])).toBe(0);
});
test('a fish racing among slow ones stands out to the lateral line', () => {
  expect(speedOddity(3, [0.5, 0.5])).toBeGreaterThan(speedOddity(0.5, [0.5, 3]));
  expect(speedOddity(3, [])).toBe(0);
  expect(speedOddity(0, [0, 0])).toBe(0);
  expect(speedOddity(1, [0, 0])).toBe(1);
});
test('a crowd confuses more often than a lone target', () => {
  const rng = new Rng(1);
  const rate = (crowd: number) => Array.from({ length: 2000 }, () => confused(crowd, rng)).filter(Boolean).length;
  expect(rate(0)).toBe(0);
  expect(rate(10)).toBeGreaterThan(rate(2));
  expect(rate(100)).toBeGreaterThan(0.4 * 2000);
  expect(rate(100)).toBeLessThan(0.6 * 2000);
});
