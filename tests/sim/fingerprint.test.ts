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
  expect(w.fish.length).toBe(152);
  expect(w.events.matings).toBe(3);
  expect(w.events.foodEaten).toBe(3262.9451595714045);
  expect(sx).toBe(114254.9450850681);
  expect(sy).toBe(60339.40283845843);
  expect(se).toBe(9329.671034254034);
  expect(so).toBe(-30.99233109364286);
}, 30_000);
