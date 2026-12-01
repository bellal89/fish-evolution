import { describe, expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { maxEnergy } from '../../src/sim/fish';
import { afterMeal, type PredatorKind } from '../../src/sim/hunt';
import { edible, type Predator } from '../../src/sim/predator';
import { INPUT_LABELS, IN_MEMORY, MEMORY_COUNT, OUT_MEMORY } from '../../src/sim/senses';
import { MAX_PREDATORS_PER_KIND, DEFAULT_CONDITIONS } from '../../src/sim/conditions';
import { World } from '../../src/sim/world';

const drift = (w: World, t0: number) => Math.abs(w.totalNutrients() - t0) / t0;
// Every fish senses at least once.
const stepAllSense = (w: World) => { for (let i = 0; i < CONFIG.SENSE_EVERY; i++) w.step(); };

// Per-tick check over a long run: some transfers (a predator eating an egg) are rare.
test('long run stays finite and conserves nutrients every tick', () => {
  const w = new World(3);
  const t0 = w.totalNutrients();
  let fishChecks = 0;
  for (let i = 0; i < 20_000 && !w.extinct; i++) {
    w.step();
    expect(drift(w, t0)).toBeLessThan(1e-6);
    if (w.tick % 500 !== 0) continue;
    for (const f of w.fish) {
      expect(Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.energy)).toBe(true);
      expect([...f.lastOutputs].every(Number.isFinite)).toBe(true);
      fishChecks++;
    }
  }
  expect(fishChecks).toBeGreaterThan(0);
}, 300_000);

test('extinct world stops', () => {
  const w = new World(1);
  const [f] = w.fish;
  w.fish = [];
  w.eggs = [{ id: -1, x: 100, y: 100, energy: 1, hatchAt: 1e9, genome: f.genome, traits: f.traits, sex: 'M', parents: [0, 0] }];
  w.step();
  expect(w.extinct).toBe(false);
  w.eggs = [];
  w.step();
  expect(w.extinct).toBe(true);
  const t = w.tick;
  w.step();
  expect(w.tick).toBe(t);
});

test('births happen in a normal run', () => {
  const w = new World(5);
  for (let i = 0; i < 30_000 && !w.fish.some(f => f.parents) && !w.extinct; i++) w.step();
  expect(w.fish.some(f => f.parents)).toBe(true);
}, 60_000);

/** The main tank's predator of this kind, made the only one. */
function only(w: World, kind: PredatorKind): Predator {
  const p = w.predators.find(q => q.kind === kind)!;
  w.predators.splice(0, w.predators.length, p);
  return p;
}

/** One loud fish on top of the only predator (shallow) and one bystander behind it; no other fish. */
function encounter(hunger: number, depth: number = CONFIG.TRAIT_RANGES.depth[0]) {
  const w = new World(1);
  const [f, g] = w.fish;
  const p = only(w, 'shallow');
  w.fish = [f, g];
  f.traits.colorM = { hue: 0, brightness: 1, pattern: 'stripes', patternCount: 3, hue2: 0.5 };
  f.sex = 'M';
  f.traits.size = CONFIG.TRAIT_RANGES.size[1];
  f.traits.depth = depth;
  f.x = p.x + 10; // Far enough ahead that the fish stays in view after it moves.
  f.y = g.y = p.y;
  g.x = p.x - 150;
  p.heading = 0;
  p.hunger = hunger;
  w.step();
  return { w, f, g, p };
}

test('a hungry predator strikes and eats a touching fish, stops the strike and alarms others', () => {
  const { w, f, g, p } = encounter(1);
  expect(w.fish).toEqual([g]);
  expect(w.food.bodies).toEqual([]); // An eaten fish leaves no body.
  expect(w.events.M.attacks).toBe(1); // f, the target, is male
  expect(w.events.M.escapes).toBe(0);
  expect(w.events.M.lifespansOfDead).toEqual([1]);
  expect(w.events.F.lifespansOfDead).toEqual([]);
  expect(w.events.M.deaths).toEqual({ shallow: 1, deep: 0, starved: 0, old: 0 });
  expect(p.hunger).toBe(afterMeal(1, f.traits.size));
  expect([p.state, p.targetId]).toEqual(['patrol', null]);
  stepAllSense(w);
  expect(g.lastInputs[INPUT_LABELS.indexOf('alarm')]).toBeGreaterThan(0); // the kill raised an alarm
});

test.each([0, CONFIG.HUNT_HUNGER / 2])('a predator at hunger %s spares a touching fish', (hunger) => {
  const { w, f, g } = encounter(hunger);
  expect(w.fish).toEqual([f, g]);
  expect([w.events.M.attacks, w.events.F.attacks]).toEqual([0, 0]);
});

test('a striking predator eats only its target', () => {
  const w = new World(1);
  const [f, g] = w.fish;
  w.fish = [f, g];
  const p = only(w, 'shallow');
  Object.assign(p, { x: 800, y: 300, heading: 0, hunger: 1, state: 'strike', targetId: g.id });
  Object.assign(f, { x: 805, y: 300 });
  Object.assign(g, { x: 1000, y: 300 });
  w.step();
  expect(w.fish).toEqual([f, g]);
});

test('a hungry predator spares a fish too deep to swallow', () => {
  const { w, f, g } = encounter(1, CONFIG.TRAIT_RANGES.depth[1]);
  expect(w.fish).toEqual([f, g]);
});

test('the main tank has one predator of each kind', () => {
  const w = new World(1);
  expect(w.predators.map(p => p.kind)).toEqual(['shallow', 'deep']);
  const deep = w.predators[1];
  expect([deep.state, deep.y]).toEqual(['lurk', CONFIG.TANK_H - CONFIG.SAND_H - deep.size]);
  expect(w.predators.every(p => p.hunger === CONFIG.HUNT_HUNGER)).toBe(true);
});

test('a fed deep predator spares a fish that touches it; a hungry one eats it', () => {
  const touching = (hunger: number) => {
    const w = new World(1);
    const [f] = w.fish;
    w.fish = [f];
    const p = only(w, 'deep');
    p.hunger = hunger;
    Object.assign(f, { x: p.x + 10, y: p.y, speed: 0 });
    Object.assign(f.traits, { size: CONFIG.TRAIT_RANGES.size[1], depth: CONFIG.TRAIT_RANGES.depth[0] }); // Edible at any hunger.
    w.step();
    return { w, f, p };
  };
  const fed = touching(0);
  expect(fed.w.fish).toEqual([fed.f]);
  const hungry = touching(1);
  expect(hungry.w.fish).toEqual([]);
  expect([hungry.p.hunger, hungry.p.state]).toEqual([afterMeal(1, hungry.f.traits.size), 'return']);
  expect(hungry.w.events[hungry.f.sex].deaths.deep).toBe(1);
});

test('a hungry deep predator on the move spares a touching fish', () => {
  const w = new World(1);
  const [f] = w.fish;
  w.fish = [f];
  const p = only(w, 'deep');
  Object.assign(p, { hunger: 1, state: 'relocate', memoryX: p.x < 800 ? p.x + 300 : p.x - 300 }); // Far from arrival.
  Object.assign(f, { x: p.x + 10, y: p.y, speed: 0 });
  w.step();
  expect(w.fish).toEqual([f]);
});

test('a deep strike that eats another fish by touch is an escape of its target', () => {
  const w = new World(1);
  const [f, g] = w.fish;
  w.fish = [f, g];
  const p = only(w, 'deep');
  Object.assign(p, { x: 800, y: 300, heading: 0, hunger: 1, state: 'strike', targetId: g.id });
  Object.assign(f, { x: 805, y: 300 });
  Object.assign(g, { x: 950, y: 300, sex: 'F' });
  w.step();
  expect(w.fish).toEqual([g]);
  expect([w.events.F.attacks, w.events.F.escapes, p.targetId]).toEqual([0, 1, null]);
  expect([w.events.M.attacks, w.events.M.escapes]).toEqual([0, 0]);
});

test.each(['shallow', 'deep'] as const)('a %s strike whose target is already gone is not counted by sex', (kind) => {
  const w = new World(1);
  const [f, g] = w.fish;
  w.fish = [f, g]; // g, far away, keeps the world from going extinct.
  const p = only(w, kind);
  Object.assign(p, { x: 800, y: 300, heading: 0, hunger: 1, state: 'strike', targetId: f.id });
  Object.assign(f, { x: 900, y: 300, energy: 0 }); // Starves this tick, out of reach.
  Object.assign(g, { x: 100, y: 100 });
  w.step();
  expect([w.fish, w.events.M.escapes + w.events.F.escapes]).toEqual([[g], 0]);
  w.step();
  // The target left `fish` last tick, so its sex is unknown: a rare miss.
  expect(p.targetId).toBeNull();
  expect([w.events.M, w.events.F].map(e => [e.attacks, e.escapes])).toEqual([[0, 0], [0, 0]]);
});

test('two predators touching one fish eat it once', () => {
  const w = new World(1);
  const [f] = w.fish;
  w.fish = [f];
  const [p, q] = w.predators;
  Object.assign(p, { x: 800, y: 300, heading: 0, hunger: 1, state: 'strike', targetId: f.id });
  Object.assign(q, { x: 800, y: 300, heading: 0, hunger: 1 });
  Object.assign(f, { x: 805, y: 300 });
  w.step();
  expect(w.fish).toEqual([]);
  expect(w.events.M.lifespansOfDead.length + w.events.F.lifespansOfDead.length).toBe(1);
  expect([p.hunger, q.hunger].filter(h => h < 1)).toHaveLength(1);
});

test('a dropped stalk is neither an attack nor an escape', () => {
  const w = new World(1);
  const p = only(w, 'shallow');
  p.hunger = 0;
  p.state = 'stalk';
  p.targetId = -1;
  w.step();
  expect([p.state, w.events.M.attacks + w.events.F.attacks, w.events.M.escapes + w.events.F.escapes]).toEqual(['patrol', 0, 0]);
});

test.each([
  ['a fish below its store takes one bite of algae, then waits', -1, CONFIG.ALGAE_MAX - CONFIG.BITE, CONFIG.BITE_COOLDOWN - 1],
  ['a full fish does not eat', 1, CONFIG.ALGAE_MAX, 0],
])('%s', (_, overStore, left, cooldown) => {
  const w = new World(1);
  const [f] = w.fish;
  w.fish = [f];
  w.predators.length = 0;
  f.energy = maxEnergy(f.traits) + overStore;
  const cell = w.food.algae[0];
  cell.biomass = CONFIG.ALGAE_MAX;
  f.x = cell.x;
  f.y = cell.y - f.traits.size;
  w.step();
  w.step();
  expect(cell.biomass).toBeCloseTo(left, 1);
  expect(f.biteCooldown).toBe(cooldown);
});

test('a world restored from a structured clone of its save continues identically', () => {
  const a = new World(3);
  for (let i = 0; i < 3000; i++) a.step();
  a.food.addBody(400, 100, 20, 10, 1); // It sinks, then dissolves, in the next 1000 ticks.
  const b = new World(structuredClone(a.save()));
  expect(b.food.bodies.length).toBeGreaterThan(0);
  for (let i = 0; i < 1000; i++) { a.step(); b.step(); }
  const state = (w: World) => JSON.stringify(w.save(), (_, v) => (ArrayBuffer.isView(v) ? Array.from(v as Float64Array) : v instanceof Map ? [...v] : v));
  expect(state(b)).toBe(state(a));
}, 60_000);

/** One fish in a clean world: no predators, food, waste or other fish. */
function lonelyFish() {
  const w = new World(1);
  const [f] = w.fish;
  w.fish = [f];
  w.predators.length = 0;
  w.food.algae.length = 0;
  w.food.plankton.length = 0;
  w.food.waste.length = 0;
  return { w, f };
}

test('a starved fish becomes a body with all its energy and gut', () => {
  const { w, f } = lonelyFish();
  f.energy = 0;
  f.gut = 1.5; // Below EXCRETE_AMOUNT, so no waste.
  w.step();
  expect(w.fish).toEqual([]);
  expect(w.food.waste).toEqual([]);
  expect(w.food.bodies).toHaveLength(1);
  const [b] = w.food.bodies;
  expect(b.amount).toBe(1.5);
  expect([b.full, b.size, b.heading]).toEqual([1.5, f.traits.size, f.heading]);
  expect(w.events[f.sex].deaths).toEqual({ shallow: 0, deep: 0, starved: 1, old: 0 });
});

test('fish smell bodies in the world', () => {
  const { w, f } = lonelyFish();
  f.x = 500;
  f.y = 400;
  f.heading = 0;
  w.food.addBody(500, 350, 20, 10, 0);
  stepAllSense(w);
  expect(f.lastInputs[INPUT_LABELS.indexOf('waste smell')]).toBeGreaterThan(0);
});

test('a fish at the bottom touches a small body on the sand', () => {
  const { w, f } = lonelyFish();
  const floorY = CONFIG.TANK_H - CONFIG.SAND_H;
  f.traits.size = 6;
  f.x = 500;
  f.y = floorY - 6;
  w.food.addBody(500, floorY + CONFIG.BODY_REST_DEPTH * 6, 10, 6, 0);
  w.step();
  expect(f.wasteAge).toBe(CONFIG.WASTE_AGE_TICKS * CONFIG.BODY_AGE_MULT);
});

test('waste aging can kill, and the fish leaves a body', () => {
  const { w, f } = lonelyFish();
  // Without harm, the fish lives through this tick.
  f.age = f.traits.lifespanTicks - 1 - CONFIG.WASTE_AGE_TICKS / 2;
  w.food.addWaste(f.x, f.y, 1);
  w.step();
  expect(w.fish).toEqual([]);
  expect(w.food.bodies).toHaveLength(1);
  expect(w.events[f.sex].deaths).toEqual({ shallow: 0, deep: 0, starved: 0, old: 1 });
});

test('a fish that dies with nothing left leaves no body', () => {
  const { w, f } = lonelyFish();
  // It excreted its gut on the tick its energy ran out.
  f.energy = 0;
  f.gut = 0;
  w.step();
  expect(w.fish).toEqual([]);
  expect(w.food.bodies).toEqual([]);
});

/** A world whose first two fish lead: one child of theirs is alive. */
function withLeader(): World {
  const w = new World(1);
  const [a, b] = w.fish;
  w.lineage.born(999_999, [a.id, b.id], a.genome, a.traits, 'M');
  return w;
}

test('the world stores the leader every LEADER_SNAPSHOT_TICKS', () => {
  const w = withLeader();
  w.tick = CONFIG.LEADER_SNAPSHOT_TICKS - 2;
  w.step();
  expect(w.leaderHistory).toEqual([]);
  w.step();
  const lead = w.lineage.leader()!;
  expect(w.leaderHistory).toHaveLength(1);
  const [e] = w.leaderHistory;
  expect(e.tick).toBe(CONFIG.LEADER_SNAPSHOT_TICKS);
  expect(e.living).toBe(1);
  expect(e.genome).toBe(lead.genome);
  expect(e.traits).toBe(lead.traits);
  w.step();
  expect(w.leaderHistory).toHaveLength(1);
});

test('no leader entry when there is no leader', () => {
  const w = new World(1);
  w.tick = CONFIG.LEADER_SNAPSHOT_TICKS - 1;
  w.step();
  expect(w.leaderHistory).toEqual([]);
});

test('restore keeps the leader history', () => {
  const w = withLeader();
  w.tick = CONFIG.LEADER_SNAPSHOT_TICKS - 1;
  w.step();
  expect(w.leaderHistory).toHaveLength(1);
  expect(new World(structuredClone(w.save())).leaderHistory).toEqual(w.leaderHistory);
});

test('a mating counts once for each sex', () => {
  const w = new World(7);
  for (let i = 0; i < 2400; i++) w.step();
  expect(w.events.M.matings).toBeGreaterThan(0);
  expect(w.events.F.matings).toBe(w.events.M.matings);
}, 30_000);

test('conditions, god log and nutrient debt survive a save; an old save loads with defaults', () => {
  const w = new World(5);
  w.conditions = { foodMul: 2, mutationMul: 0.5, pollutionMul: 4, predatorSizeMul: 1.5, preset: 'redBottom' };
  w.godLog = [{ tick: 3, label: 'Red bottom' }];
  w.nutrientDebt = 7;
  const b = new World(structuredClone(w.save()));
  expect(b.conditions).toEqual(w.conditions);
  expect(b.godLog).toEqual(w.godLog);
  expect(b.nutrientDebt).toBe(7);

  const { conditions: _c, godLog: _g, nutrientDebt: _n, ...old } = structuredClone(new World(5).save());
  const o = new World(old);
  expect(o.conditions).toEqual({ foodMul: 1, mutationMul: 1, pollutionMul: 1, predatorSizeMul: 1, preset: 'default' });
  expect(o.godLog).toEqual([]);
  expect(o.nutrientDebt).toBe(0);
});

test('a save with events not split by sex loads and steps', () => {
  const save = structuredClone(new World(1).save());
  (save as { events: unknown }).events = { lifespansOfDead: [], matings: 0, escapes: 0, attacks: 0, foodEaten: 0 };
  expect(() => new World(save).step()).not.toThrow();
});

describe('god', () => {
  const count = (w: World, kind: PredatorKind) => w.predators.filter(p => p.kind === kind).length;

  test('+1 shallow adds one and logs it; at the maximum it is a no-op', () => {
    const w = new World(1);
    w.god({ kind: 'predator', pred: 'shallow', delta: 1 });
    expect(count(w, 'shallow')).toBe(2);
    expect(w.godLog.map(e => e.label)).toEqual(['+1 shallow']);
    for (let i = 0; i < 10; i++) w.god({ kind: 'predator', pred: 'shallow', delta: 1 });
    expect(count(w, 'shallow')).toBe(MAX_PREDATORS_PER_KIND);
    expect(w.godLog).toHaveLength(MAX_PREDATORS_PER_KIND - 1);
  });

  test('\u22121 deep at 0 is a no-op and not logged', () => {
    const w = new World(1);
    w.god({ kind: 'predator', pred: 'deep', delta: -1 });
    expect(count(w, 'deep')).toBe(0);
    w.god({ kind: 'predator', pred: 'deep', delta: -1 });
    expect(w.godLog).toEqual([{ tick: 0, label: '\u22121 deep' }]);
  });

  test('removing a predator keeps the nutrient total', () => {
    const w = new World(1);
    for (let i = 0; i < 300; i++) w.step();
    w.predators[0].gut = 3;
    const before = w.totalNutrients();
    w.god({ kind: 'predator', pred: w.predators[0].kind, delta: -1 });
    expect(Math.abs(w.totalNutrients() - before)).toBeLessThan(1e-6);
  });

  test('food x2 raises the total by TOTAL_NUTRIENTS at once', () => {
    const w = new World(1);
    const before = w.totalNutrients();
    w.god({ kind: 'food', mul: 2 });
    expect(w.totalNutrients() - before).toBeCloseTo(CONFIG.TOTAL_NUTRIENTS, 6);
    expect(w.godLog.at(-1)!.label).toBe('food \u00d72');
  });

  test('food x0.5 converges to half and never goes negative', () => {
    const w = new World(1);
    w.god({ kind: 'food', mul: 0.5 });
    let min = Infinity;
    for (let i = 0; i < 3000; i++) {
      w.step();
      min = Math.min(min, w.food.fertilizer);
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(Math.abs(w.totalNutrients() - 0.5 * CONFIG.TOTAL_NUTRIENTS)).toBeLessThan(0.01 * CONFIG.TOTAL_NUTRIENTS * 0.5);
  }, 30_000);

  test('mutation and pollution multipliers and the preset are logged; the same value again is not', () => {
    const w = new World(1);
    w.god({ kind: 'mutation', mul: 0.5 });
    w.god({ kind: 'mutation', mul: 0.5 });
    w.god({ kind: 'pollution', mul: 4 });
    const { senseCtx, predView } = w as unknown as { senseCtx: { bg: Bg }; predView: { bg: Bg } };
    type Bg = (x: number, y: number) => { hue: number };
    const bottomY = CONFIG.TANK_H - 1;
    const before = senseCtx.bg(10, bottomY).hue;
    w.god({ kind: 'preset', preset: 'redBottom' });
    w.god({ kind: 'preset', preset: 'redBottom' });
    expect(senseCtx.bg(10, bottomY).hue).not.toBe(before);
    expect(predView.bg).toBe(senseCtx.bg);
    expect(w.godLog.map(e => e.label)).toEqual(['mutations \u00d70.5', 'pollution \u00d74', 'habitat: Red bottom']);
    expect(w.conditions).toEqual({ foodMul: 1, mutationMul: 0.5, pollutionMul: 4, predatorSizeMul: 1, preset: 'redBottom' });
  });

  test('a world saved without conditions loads with defaults and keeps its fish', () => {
    const w = new World(1);
    for (let i = 0; i < 50; i++) w.step();
    const save = w.save();
    delete save.conditions;
    delete save.godLog;
    delete save.nutrientDebt;
    const loaded = new World(save);
    expect(loaded.conditions).toEqual(DEFAULT_CONDITIONS);
    expect(loaded.godLog).toEqual([]);
    expect(loaded.nutrientDebt).toBe(0);
    expect(loaded.fish.length).toBe(w.fish.length);
  });

  test('conditions survive save and load', () => {
    const w = new World(1);
    w.god({ kind: 'food', mul: 0.5 });
    w.god({ kind: 'preset', preset: 'darkWater' });
    const loaded = new World(structuredClone(w.save()));
    expect(loaded.conditions).toEqual(w.conditions);
    expect(loaded.godLog).toEqual(w.godLog);
    expect(loaded.nutrientDebt).toBe(w.nutrientDebt);
  });

  test('an arena world ignores god actions', () => {
    const src = new World(1);
    const w = new World(2, { traits: src.fish[0].traits, genome: src.fish[0].genome, count: 2, shallow: 1, deep: 1 });
    w.god({ kind: 'food', mul: 2 });
    expect(w.conditions).toEqual(DEFAULT_CONDITIONS);
    expect(w.godLog).toEqual([]);
  });
});

test('a save with a fertilizer grid loads its total as dissolved nutrients', () => {
  const save = structuredClone(new World(1).save());
  const before = new World(structuredClone(save)).totalNutrients();
  const fertilizer = save.food.fertilizer;
  save.food.fertilizer = undefined as unknown as number;
  save.field = { cells: new Float64Array([fertilizer / 2, fertilizer / 2]) };
  expect(new World(save).totalNutrients()).toBeCloseTo(before, 6);
});

test('predator size ×2 grows every predator and its mouth, new ones too; the same value again is a no-op', () => {
  const w = new World(1);
  const big = w.fish[0];
  Object.assign(big.traits, { size: 20, depth: 0.75 }); // size × depth 15: too big for a ×1 shallow mouth (10).
  const shallow = w.predators.find(p => p.kind === 'shallow')!;
  shallow.hunger = 1;
  expect(edible(shallow, big)).toBe(false);
  w.god({ kind: 'predatorSize', mul: 2 });
  expect(w.predators.map(p => p.size)).toEqual(w.predators.map(() => 2 * CONFIG.PRED_SIZE));
  expect(edible(shallow, big)).toBe(true);
  w.god({ kind: 'predator', pred: 'deep', delta: 1 });
  expect(w.predators.at(-1)!.size).toBe(2 * CONFIG.PRED_SIZE);
  w.god({ kind: 'predatorSize', mul: 2 });
  expect(w.godLog.map(e => e.label)).toEqual(['predator size ×2', '+1 deep']);
  w.god({ kind: 'predatorSize', mul: 1 });
  const deep = w.predators.filter(p => p.kind === 'deep' && p.state === 'lurk');
  expect(deep.map(p => p.y)).toEqual(deep.map(() => CONFIG.TANK_H - CONFIG.SAND_H - CONFIG.PRED_SIZE));
  const old = structuredClone(w.save());
  delete (old.conditions as Partial<typeof old.conditions>)!.predatorSizeMul;
  expect(new World(old).conditions.predatorSizeMul).toBe(1);
});

test('a fish senses once per SENSE_EVERY ticks', () => {
  const w = new World(1);
  const f = w.fish[0];
  let sensed = 0;
  for (let i = 0; i < CONFIG.SENSE_EVERY * 3; i++) {
    f.lastInputs.fill(5);
    w.step();
    if (!f.lastInputs.subarray(0, IN_MEMORY).every(v => v === 5)) sensed++;
  }
  expect(sensed).toBe(3);
});

test('a fish gets its last memory outputs as inputs', () => {
  const w = new World(1);
  w.step();
  const f = w.fish[0];
  f.lastOutputs.set([0.25, -0.5], OUT_MEMORY);
  w.step();
  expect(Array.from(f.lastInputs.subarray(IN_MEMORY, IN_MEMORY + MEMORY_COUNT))).toEqual([0.25, -0.5]);
});
