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
  expect(w.events.matings).toBe(7);
  expect(w.events.foodEaten).toBe(3004.1165324856047);
  expect(sx).toBe(133371.7663020042);
  expect(sy).toBe(64209.97897561639);
  expect(se).toBe(8972.571570175009);
  expect(so).toBe(-24.689107098034583);
}, 30_000);
