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
  expect(w.fish.length).toBe(151);
  expect(w.events.matings).toBe(8);
  expect(w.events.foodEaten).toBe(3738.328607874296);
  expect(sx).toBe(115309.14310619453);
  expect(sy).toBe(67462.40172211317);
  expect(se).toBe(9042.639504063252);
  expect(so).toBe(-21.083529153373092);
}, 30_000);
