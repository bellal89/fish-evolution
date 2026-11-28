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
  expect(w.fish.length).toBe(147);
  expect(w.events.M.matings).toBe(0);
  expect(w.events.F.matings).toBe(0);
  expect(w.events.M.foodEaten + w.events.F.foodEaten).toBe(4136.348459906142);
  expect(sx).toBe(125542.55190849649);
  expect(sy).toBe(59691.30983848584);
  expect(se).toBe(10513.658953157703);
  expect(so).toBe(-37.45552363375464);
}, 30_000);
