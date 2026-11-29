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
  expect(w.fish.length).toBe(146);
  expect(w.events.M.matings).toBe(0);
  expect(w.events.F.matings).toBe(0);
  expect(w.events.M.foodEaten + w.events.F.foodEaten).toBe(4638.139548574329);
  expect(sx).toBe(126774.3020144122);
  expect(sy).toBe(59288.468884869806);
  expect(se).toBe(11024.069460415989);
  expect(so).toBe(-33.639894622028805);
}, 30_000);
