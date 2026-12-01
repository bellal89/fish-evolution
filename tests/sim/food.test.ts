import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { FoodSystem } from '../../src/sim/food';
import { lightAt } from '../../src/sim/light';
import { Rng } from '../../src/sim/rng';

const W = CONFIG.TANK_W, H = CONFIG.TANK_H;

/** A food system whose water holds this many nutrients. */
function makeFood(seed: number, fertilizer: number): { food: FoodSystem; rng: Rng } {
  const rng = new Rng(seed);
  const food = new FoodSystem(rng, W, H);
  food.fertilizer = fertilizer;
  return { food, rng };
}

test('rocks sit on the sand inside the tank, algae on the sand and rock tops', () => {
  const food = new FoodSystem(new Rng(1), W, H);
  expect(food.rocks.length).toBe(CONFIG.ROCK_COUNT);
  for (const r of food.rocks) {
    expect(r.x).toBeGreaterThan(0);
    expect(r.x).toBeLessThan(W);
    expect(r.y).toBe(H - CONFIG.SAND_H);
  }
  expect(food.algae.length).toBe(CONFIG.ALGAE_CELLS);
  const onRocks = food.algae.filter((a) => a.y < H - CONFIG.SAND_H);
  expect(onRocks.length).toBe(CONFIG.ROCK_COUNT * CONFIG.ALGAE_PER_ROCK);
  // Each sits on the surface of a rock's half-ellipse, not above it.
  for (const a of onRocks) {
    expect(food.rocks.some((r) => Math.abs(((a.x - r.x) / r.rx) ** 2 + ((a.y - r.y) / r.ry) ** 2 - 1) < 1e-9)).toBe(true);
  }
  for (const a of food.algae) {
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.x).toBeLessThanOrEqual(W);
  }
});

test('food step conserves its total, dissolved nutrients included', () => {
  const { food, rng } = makeFood(1, 2000);
  food.addWaste(100, 100, 50);
  const before = food.total();
  for (let i = 0; i < 3000; i++) food.step(rng);
  expect(food.total()).toBeCloseTo(before, 6);
  expect(food.plankton.length).toBeGreaterThan(0);
  for (const p of food.plankton) expect(p.y >= 0 && p.y <= H - CONFIG.SAND_H && p.x >= 0 && p.x <= W).toBe(true);
});

// Few ticks, so that neither runs out.
test('algae grows faster with more fertilizer', () => {
  const run = (fertilizer: number) => {
    const { food, rng } = makeFood(2, fertilizer);
    for (let i = 0; i < 10; i++) food.step(rng);
    return food.algae.reduce((s, a) => s + a.biomass, 0);
  };
  expect(run(5000)).toBeGreaterThan(run(500));
});

test('algae biomass never exceeds the cap', () => {
  const { food, rng } = makeFood(3, 100_000);
  for (let i = 0; i < 2000; i++) food.step(rng);
  for (const a of food.algae) expect(a.biomass).toBeLessThanOrEqual(CONFIG.ALGAE_MAX + 1e-9);
});

test('eatAlgae and removePlankton return what was actually taken', () => {
  const { food, rng } = makeFood(4, 10_000);
  for (let i = 0; i < 300; i++) food.step(rng);
  const cell = food.algae[0];
  const have = cell.biomass;
  expect(food.eatAlgae(cell, have + 100)).toBe(have);
  expect(cell.biomass).toBe(0);
  const p = food.plankton[0];
  expect(food.removePlankton(p)).toBe(p.amount);
  expect(food.plankton).not.toContain(p);
  expect(food.removePlankton(p)).toBe(0);
});

test('no plankton spawns from water with less than one plankton of nutrients', () => {
  const { food, rng } = makeFood(6, CONFIG.PLANKTON_AMOUNT - 0.01);
  food.algae.length = 0;
  food.step(rng);
  expect(food.plankton).toEqual([]);
});

test('waste sinks, then dissolves into the water once on the bottom', () => {
  const { food, rng } = makeFood(5, 0);
  food.algae.length = 0;
  food.addWaste(800, 100, 10);
  const w = food.waste[0];
  food.step(rng);
  expect(w.y).toBeGreaterThan(100);
  expect(food.fertilizer).toBeGreaterThan(0);
  for (let i = 0; i < 5000; i++) food.step(rng);
  expect(food.waste.length).toBe(0);
  expect(food.total()).toBeCloseTo(10, 6);
});

test('plankton spawns across the whole width', () => {
  const { food, rng } = makeFood(7, 10_000);
  for (let i = 0; i < 50; i++) food.step(rng);
  const thirds = [0, 0, 0];
  for (const p of food.plankton) thirds[Math.min(2, Math.floor((p.x / W) * 3))]++;
  for (const n of thirds) expect(n).toBeGreaterThan(0);
});

test('plankton spawns mostly where the light is strong, not just lit', () => {
  const { food, rng } = makeFood(11, 10_000);
  for (let i = 0; i < 50; i++) food.step(rng);
  const meanLight = food.plankton.reduce((s, p) => s + lightAt(p.x, p.y), 0) / food.plankton.length;
  expect(meanLight).toBeGreaterThan(0.58);
  const meanY = food.plankton.reduce((s, p) => s + p.y, 0) / food.plankton.length;
  expect(meanY).toBeLessThan((H - CONFIG.SAND_H) / 2);
  const right = food.plankton.filter(p => p.x > W / 2).length;
  expect(right).toBeGreaterThan(1.5 * (food.plankton.length - right));
});

test('plankton dies off in the dark and dissolves; under the light it lives', () => {
  const { food, rng } = makeFood(8, 0);
  food.algae.length = 0;
  const lit = { x: W, y: 0, vx: 0, vy: 0, amount: 1 };
  const dark = Array.from({ length: 50 }, () => ({ x: W, y: H - CONFIG.SAND_H - 1, vx: 0, vy: 0, amount: 1 }));
  food.plankton = [lit, ...dark];
  for (let i = 0; i < 3000; i++) food.step(rng);
  expect(food.plankton).toContain(lit);
  // The floor is dim (light 0.3), not black, so about half survive. The dead feed new plankton, so count only these.
  expect(dark.filter(p => food.plankton.includes(p)).length).toBeLessThan(30);
  expect(food.total()).toBeCloseTo(51, 6);
});

test('a body sinks, rests below the floor, dissolves in BODY_DISSOLVE_TICKS', () => {
  const { food, rng } = makeFood(9, 0);
  food.algae.length = 0;
  food.addBody(800, 100, 50, 10, 0);
  const b = food.bodies[0];
  food.step(rng);
  expect(b.y).toBeGreaterThan(100);
  expect(food.fertilizer).toBe(0); // No release while it sinks.
  let lastY = -1;
  while (b.y !== lastY) { lastY = b.y; food.step(rng); }
  expect(b.y).toBe(H - CONFIG.SAND_H + CONFIG.BODY_REST_DEPTH * 10);
  // The loop above ran one bottom tick already.
  for (let i = 0; i < CONFIG.BODY_DISSOLVE_TICKS - 2; i++) food.step(rng);
  expect(food.bodies).toEqual([b]);
  expect(b.amount).toBeCloseTo(50 / CONFIG.BODY_DISSOLVE_TICKS, 9);
  food.step(rng);
  expect(food.bodies).toEqual([]);
  expect(food.total()).toBeCloseTo(50, 9);
});
