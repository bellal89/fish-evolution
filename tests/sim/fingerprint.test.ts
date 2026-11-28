import { expect, test } from 'vitest';
import { World } from '../../src/sim/world';

// Optimisations must keep results bit-identical; re-pin whenever CONFIG changes.
test('world fingerprint after 2000 ticks of seed 7', () => {
  const w = new World(7);
  for (let i = 0; i < 2000; i++) w.step();
  let sx = 0, sy = 0, se = 0, so = 0;
  for (const f of w.fish) {
    sx += f.x;
    sy += f.y;
    se += f.energy;
    for (const o of f.lastOutputs) so += o;
  }
  expect(w.fish.length).toBe(160);
  expect(w.events.matings).toBe(6);
  expect(w.events.foodEaten).toBe(2817.945215084858);
  expect(sx).toBe(136255.89582056724);
  expect(sy).toBe(63784.48850665198);
  expect(se).toBe(8679.276211530085);
  expect(so).toBe(-27.38774039200507);
}, 30_000);
