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
  expect(w.events.M.foodEaten + w.events.F.foodEaten).toBe(4602.357432753757);
  expect(sx).toBe(125841.98020205513);
  expect(sy).toBe(63789.0498604936);
  expect(se).toBe(10899.034725396556);
  expect(so).toBe(-25.694132771342993);
}, 30_000);
