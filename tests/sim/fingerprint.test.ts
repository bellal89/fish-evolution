import { expect, test } from 'vitest';
import { World } from '../../src/sim/world';

// Optimisations must keep results bit-identical; re-pin whenever CONFIG changes.
test('world fingerprint after 3000 ticks of seed 7', () => {
  const w = new World(7);
  for (let i = 0; i < 3000; i++) w.step();
  let sx = 0, sy = 0, se = 0, so = 0;
  for (const f of w.fish) {
    sx += f.x;
    sy += f.y;
    se += f.energy;
    for (const o of f.lastOutputs) so += o;
  }
  expect(w.fish.length).toBe(145);
  expect(w.events.matings).toBe(2);
  expect(w.events.foodEaten).toBe(5318.492725790251);
  expect(sx).toBe(123138.05003428775);
  expect(sy).toBe(60518.930018101644);
  expect(se).toBe(8824.397183789755);
  expect(so).toBe(-24.340416789520532);
}, 30_000);
