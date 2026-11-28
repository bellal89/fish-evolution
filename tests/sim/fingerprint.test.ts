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
  expect(w.fish.length).toBe(175);
  expect(w.events.matings).toBe(14);
  expect(w.events.foodEaten).toBe(4898.734614635389);
  expect(sx).toBe(126559.9057867006);
  expect(sy).toBe(80324.00029976737);
  expect(se).toBe(9976.785884135174);
  expect(so).toBe(-34.75390339099977);
}, 30_000);
