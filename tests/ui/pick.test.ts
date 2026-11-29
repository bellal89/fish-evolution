import { expect, test } from 'vitest';
import { pickFish } from '../../src/ui/pick';

const fish = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 10, y: 0 }];

test('nearest fish within the radius wins', () => {
  expect(pickFish(fish, 8, 0, 20)).toBe(2);
  expect(pickFish(fish, 2, 0, 20)).toBe(1);
});

test('outside the radius gives null', () => {
  expect(pickFish(fish, 31, 0, 20)).toBeNull();
});
