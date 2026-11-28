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
  expect(w.fish.length).toBe(162);
  expect(w.events.matings).toBe(15);
  expect(w.events.foodEaten).toBe(4809.288873903949);
  expect(sx).toBe(115001.3063115878);
  expect(sy).toBe(70256.97760743757);
  expect(se).toBe(9725.251451806746);
  expect(so).toBe(-41.953975218813866);
}, 30_000);
