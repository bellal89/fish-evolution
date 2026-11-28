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
  expect(w.fish.length).toBe(154);
  expect(w.events.M.matings).toBe(10);
  expect(w.events.F.matings).toBe(10);
  expect(w.events.M.foodEaten + w.events.F.foodEaten).toBe(4619.39624903757);
  expect(sx).toBe(136644.4796043958);
  expect(sy).toBe(61828.53960284678);
  expect(se).toBe(10347.075069683066);
  expect(so).toBe(-33.34969846718013);
}, 30_000);
