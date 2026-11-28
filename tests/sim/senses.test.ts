import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { makeBackground, type Background } from '../../src/sim/habitat';
import { Rng } from '../../src/sim/rng';
import {
  INPUT_COUNT,
  INPUT_LABELS,
  sense,
  type SenseContext,
  type SensingFish,
  type SensingPredator,
} from '../../src/sim/senses';
import { SpatialGrid } from '../../src/sim/spatial';
import { randomTraits, visibility, type ColorGenes } from '../../src/sim/traits';

const W = CONFIG.TANK_W;
const H = CONFIG.TANK_H;
type Food = { x: number; y: number; amount: number };
const IN = (label: string) => INPUT_LABELS.indexOf(label);

function makeFish(x: number, y: number, over: Partial<SensingFish> = {}): SensingFish {
  const traits = randomTraits(new Rng(7));
  traits.viewAngle = Math.PI / 2;
  traits.viewRange = 200;
  traits.size = 6;
  traits.maxSpeed = 3;
  return { x, y, heading: 0, speed: 0, energy: 50, age: 0, wasteAge: 0, sex: 'M', traits, ready: false, ...over };
}

function makeCtx(
  fish: SensingFish[],
  food: Food[] = [],
  predators: SensingPredator[] = [],
  bg: Background = { hue: 0.5, hue2: 0.5, brightness: 0.5, texture: 'solid', noise: 0 },
  dirt: Food[] = [],
): SenseContext {
  const fg = new SpatialGrid<SensingFish>(100, W, H);
  fish.forEach((f) => fg.insert(f));
  const foodGrid = new SpatialGrid<Food>(100, W, H);
  food.forEach((f) => foodGrid.insert(f));
  const dirtGrid = new SpatialGrid<Food>(100, W, H);
  dirt.forEach((f) => dirtGrid.insert(f));
  return { food: foodGrid, dirt: dirtGrid, fish: fg, predators, alarms: [], tick: 0, bg: () => bg, tankW: W, tankH: H };
}

function run(f: SensingFish, ctx: SenseContext): Float32Array {
  const out = new Float32Array(INPUT_COUNT);
  sense(f, ctx, out);
  return out;
}

test('labels match input count', () => {
  expect(INPUT_LABELS).toHaveLength(INPUT_COUNT);
});

test.each([
  ['food', 0],
  ['predator', 2],
])('%s straight ahead lights only the middle ray', (kind, ch) => {
  const me = makeFish(100, 450);
  const ctx = kind === 'food'
    ? makeCtx([me], [{ x: 200, y: 450, amount: 1 }])
    : makeCtx([me], [], [{ x: 200, y: 450, speed: 0, maxSpeed: 4, size: 6, kind: 'shallow', state: 'patrol' }]);
  const out = run(me, ctx);
  expect(out[2 * 3 + ch]).toBeGreaterThan(0.5);
  for (const ray of [0, 1, 3, 4]) expect(out[ray * 3 + ch]).toBe(0);
});

test('food the fish is inside reads full strength on every ray', () => {
  const me = makeFish(100, 450);
  const out = run(me, makeCtx([me], [{ x: 101, y: 450, amount: 1 }]));
  for (let r = 0; r < CONFIG.RAY_COUNT; r++) expect(out[r * 3]).toBe(1);
});

test('a slow predator behind is neither seen nor felt', () => {
  const me = makeFish(100, 450);
  const out = run(me, makeCtx([me], [], [{ x: 60, y: 450, speed: CONFIG.LATERAL_MIN_SPEED, maxSpeed: 4, size: 20, kind: 'shallow', state: 'patrol' }]));
  for (let r = 0; r < CONFIG.RAY_COUNT; r++) expect(out[r * 3 + 2]).toBe(0);
  for (let i = IN('felt front'); i <= IN('felt right'); i++) expect(out[i]).toBe(0);
});

test('ray 0 looks to the left', () => {
  const me = makeFish(100, 450);
  const a = -me.traits.viewAngle / 2;
  const out = run(me, makeCtx([me], [{ x: 100 + 100 * Math.cos(a), y: 450 + 100 * Math.sin(a), amount: 1 }]));
  expect(out[0]).toBeGreaterThan(0);
  expect(out[4 * 3]).toBe(0);
});

// Heading 0 (+x); screen y points down, so the fish's left is -y.
test.each([
  ['predator', 'front', 140, 450, 16],
  ['predator', 'back', 60, 450, 17],
  ['predator', 'left', 100, 410, 18],
  ['predator', 'right', 100, 490, 19],
  ['fish', 'left', 100, 410, 18],
])('lateral line feels a moving %s %s', (kind, _, x, y, input) => {
  const me = makeFish(100, 450);
  const ctx = kind === 'fish'
    ? makeCtx([me, makeFish(x, y, { speed: 3 })])
    : makeCtx([me], [], [{ x, y, speed: 3, maxSpeed: 4, size: 6, kind: 'shallow', state: 'patrol' }]);
  const out = run(me, ctx);
  for (let i = 16; i < 20; i++) {
    if (i === input) expect(out[i]).toBeGreaterThan(0);
    else expect(out[i]).toBe(0);
  }
});

test('a fish in the bubbles feels movers weaker', () => {
  const felt = (x: number) => {
    const me = makeFish(x, 300);
    const pred: SensingPredator = { x: x + 90, y: 300, speed: 4, maxSpeed: 4, size: 6, kind: 'shallow', state: 'patrol' };
    const ctx = makeCtx([me, makeFish(x + 90, 310, { speed: 3 })], [], [pred]);
    return run(me, { ...ctx, bg: makeBackground([]) })[IN('felt front')];
  };
  expect(felt(800)).toBeGreaterThan(0);
  expect(felt(1500)).toBeCloseTo(felt(800) * (1 - CONFIG.BUBBLE_NOISE));
});

test('fish see a lurking deep predator only close up, a moving one at full range', () => {
  // The predator's coat matches the sand.
  const sand: Background = { ...CONFIG.HABITATS.bottom, noise: 0 };
  const seen = (d: number, state: SensingPredator['state'], speed: number) => {
    const me = makeFish(100, 450);
    const pred: SensingPredator = { x: 100 + 20 + d, y: 450, speed, maxSpeed: 4, size: 20, kind: 'deep', state }; // d to its edge
    return run(me, makeCtx([me], [], [pred], sand))[2 * 3 + 2] > 0;
  };
  const close = visibility(CONFIG.DEEP_COAT, sand) * 200; // viewRange 200
  expect(seen(close + 10, 'lurk', 0)).toBe(false);
  expect(seen(close + 10, 'strike', CONFIG.DEEP_DASH_SPEED)).toBe(true);
  expect(seen(close + 10, 'return', CONFIG.DEEP_RETURN_SPEED)).toBe(true);
  expect(seen(close - 10, 'lurk', 0)).toBe(true);
});

test('a camouflaged fish is seen at a shorter range than a contrasting fish', () => {
  const bg: Background = { hue: 0.5, hue2: 0.5, brightness: 0.5, texture: 'solid', noise: 0 };
  const color = (hue: number, brightness: number): ColorGenes =>
    ({ hue, brightness, pattern: 'solid', patternCount: 1, hue2: 0 });
  const me = makeFish(100, 450);
  const bold = makeFish(100 + 150, 450);
  const camo = makeFish(100 + 150, 450);
  bold.traits.colorM = color(0, 1);
  camo.traits.colorM = color(bg.hue, bg.brightness);
  const seen = (other: SensingFish) => run(me, makeCtx([me, other], [], [], bg))[2 * 3 + 1];
  expect(seen(bold)).toBeGreaterThan(0);
  expect(seen(camo)).toBe(0);
});

test('smell gradient points to food side', () => {
  const me = makeFish(500, 450);
  const out = run(me, makeCtx([me], [{ x: 550, y: 400, amount: 1 }]));
  expect(out[IN('smell')]).toBeGreaterThan(0);
  const mirror = run(me, makeCtx([me], [{ x: 550, y: 500, amount: 1 }]));
  expect(mirror[IN('smell')]).toBeLessThan(0);
});

test('food just beyond smell range is not smelled', () => {
  const me = makeFish(500, 450);
  expect(run(me, makeCtx([me], [{ x: 500 + CONFIG.SMELL_RADIUS, y: 430, amount: 1 }]))[IN('smell')]).toBe(0);
});

test('waste smell points to the waste side, food does not count', () => {
  const ws = IN('waste smell');
  const me = makeFish(500, 450);
  expect(run(me, makeCtx([me], [], [], undefined, [{ x: 550, y: 400, amount: 1 }]))[ws]).toBeGreaterThan(0);
  expect(run(me, makeCtx([me], [], [], undefined, [{ x: 550, y: 500, amount: 1 }]))[ws]).toBeLessThan(0);
  expect(run(me, makeCtx([me], [{ x: 550, y: 400, amount: 1 }]))[ws]).toBe(0);
});

test('a larger amount of waste smells stronger', () => {
  const me = makeFish(500, 450);
  const waste = [{ x: 550, y: 400, amount: 1 }, { x: 550, y: 500, amount: 5 }];
  expect(run(me, makeCtx([me], [], [], undefined, waste))[IN('waste smell')]).toBeLessThan(0);
});

test('alarm decays with age and distance cutoff', () => {
  const me = makeFish(500, 450);
  const ctx = makeCtx([me]);
  ctx.tick = 100;
  ctx.alarms = [{ x: 500, y: 400, tick: 100 - CONFIG.ALARM_TICKS / 2 }];
  expect(run(me, ctx)[IN('alarm')]).toBeCloseTo(0.5, 5);
  ctx.alarms = [{ x: 500 + CONFIG.ALARM_RADIUS + 10, y: 450, tick: 100 }];
  expect(run(me, ctx)[IN('alarm')]).toBe(0);
});

// 50 px from the wall ahead with viewRange 200.
test.each([
  ['right', W - 50, 450, 0],
  ['left', 50, 450, Math.PI],
  ['sand', 500, H - CONFIG.SAND_H - 50, Math.PI / 2],
  ['surface', 500, 50, -Math.PI / 2],
])('wall input facing the %s wall', (_, x, y, heading) => {
  const me = makeFish(x, y, { heading });
  expect(run(me, makeCtx([me]))[IN('wall')]).toBeCloseTo(0.75, 5);
});

test('energy, age and ready inputs', () => {
  const me = makeFish(500, 450, { ready: true });
  me.energy = me.traits.mateThreshold / 2;
  me.age = me.traits.lifespanTicks / 4;
  const out = run(me, makeCtx([me]));
  expect([out[IN('energy')], out[IN('age')], out[IN('ready')]]).toEqual([0.5, 0.25, 1].map(v => expect.closeTo(v, 5)));
  me.ready = false;
  expect(run(me, makeCtx([me]))[IN('ready')]).toBe(0);
});

test('the age input counts waste age too', () => {
  const me = makeFish(500, 450);
  me.age = me.traits.lifespanTicks / 4;
  me.wasteAge = me.traits.lifespanTicks / 4;
  expect(run(me, makeCtx([me]))[IN('age')]).toBeCloseTo(0.5, 5);
});

test('mate appeal comes only from the opposite sex and grows with male size', () => {
  const me = makeFish(500, 450, { sex: 'F' });
  me.traits.prefHue = 0.3;
  me.traits.prefPattern = 'solid';
  const other = (sex: 'M' | 'F', size = 6) => {
    const o = makeFish(550, 450, { sex });
    o.traits.colorF = o.traits.colorM = { hue: 0.3, brightness: 1, pattern: 'solid', patternCount: 1, hue2: 0 };
    o.traits.size = size;
    return o;
  };
  const appeal = (o: SensingFish) => run(me, makeCtx([me, o], [], [], { hue: 0.5, hue2: 0.5, brightness: 0, texture: 'solid', noise: 0 }))[IN('mate appeal')];
  expect(appeal(other('M'))).toBeGreaterThan(0);
  expect(appeal(other('M', 20))).toBeGreaterThan(appeal(other('M')));
  expect(appeal(other('F'))).toBe(0);
});

test('all inputs finite and within [-1,1]', () => {
  const rng = new Rng(42);
  const fish: SensingFish[] = [];
  for (let i = 0; i < 200; i++) {
    const t = randomTraits(rng);
    fish.push({
      x: rng.range(0, W), y: rng.range(0, H), heading: rng.range(-Math.PI, Math.PI),
      speed: rng.range(0, t.maxSpeed), energy: rng.range(0, 200), age: rng.range(0, t.lifespanTicks * 1.2), wasteAge: 0,
      sex: rng.chance(0.5) ? 'M' : 'F', traits: t, ready: rng.chance(0.5),
    });
  }
  const food: Food[] = Array.from({ length: 300 }, () => ({ x: rng.range(0, W), y: rng.range(0, H), amount: rng.range(0, 3) }));
  const preds: SensingPredator[] = [{ x: 800, y: 400, speed: 5, maxSpeed: 4, size: 40, kind: 'shallow', state: 'patrol' }];
  const ctx = makeCtx(fish, food, preds);
  ctx.alarms = [{ x: 800, y: 400, tick: 0 }];
  ctx.tick = 10;
  for (const f of fish) {
    const out = run(f, ctx);
    for (const v of out) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  }
});
