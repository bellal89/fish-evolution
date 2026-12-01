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
  expect(w.events.M.matings).toBe(1);
  expect(w.events.F.matings).toBe(1);
  expect(w.events.M.foodEaten + w.events.F.foodEaten).toBe(4199.438751299757);
  expect(sx).toBe(130323.35264259687);
  expect(sy).toBe(64412.21734821787);
  expect(se).toBe(10655.932362130567);
  expect(so).toBe(-45.33522592543159);
}, 30_000);
