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
  expect(w.fish.length).toBe(166);
  expect(w.events.matings).toBe(10);
  expect(w.events.foodEaten).toBe(3842.951874236774);
  expect(sx).toBe(139627.97604979886);
  expect(sy).toBe(66942.825887121);
  expect(se).toBe(9342.261635367131);
  expect(so).toBe(-43.94794486369938);
}, 30_000);
