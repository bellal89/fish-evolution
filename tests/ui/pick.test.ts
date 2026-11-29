import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { pickFish } from '../../src/ui/pick';

const fish = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 10, y: 0 }];

test('nearest fish within the radius wins', () => {
  expect(pickFish(fish, 8, 0, 1)).toBe(2);
  expect(pickFish(fish, 2, 0, 1)).toBe(1);
});

test('outside the radius gives null', () => {
  expect(pickFish(fish, 10 + CONFIG.PICK_RADIUS + 1, 0, 1)).toBeNull();
});

test('a tank drawn bigger on screen picks within fewer world units', () => {
  const x = 10 + CONFIG.PICK_RADIUS / 2 + 1;
  expect(pickFish(fish, x, 0, 1)).toBe(2);
  expect(pickFish(fish, x, 0, 2)).toBeNull();
});
