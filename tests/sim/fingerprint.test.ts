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
  expect(w.fish.length).toBe(158);
  expect(w.events.matings).toBe(9);
  expect(w.events.foodEaten).toBe(3185.5424827741867);
  expect(sx).toBe(135993.8885485146);
  expect(sy).toBe(63222.666557062475);
  expect(se).toBe(9013.988745331682);
  expect(so).toBe(-42.977448772406206);
}, 30_000);
