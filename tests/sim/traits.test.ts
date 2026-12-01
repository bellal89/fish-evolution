import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import type { Background } from '../../src/sim/habitat';
import { Rng } from '../../src/sim/rng';
import {
  accepts,
  attraction,
  crossTraits,
  hueDist,
  mutateTraits,
  randomTraits,
  visibility,
  type ColorGenes,
  type Pattern,
} from '../../src/sim/traits';

const R = CONFIG.TRAIT_RANGES;
const inRange = (x: number, [lo, hi]: readonly [number, number]) => x >= lo && x <= hi;

test('hueDist is circular', () => {
  expect(hueDist(0.05, 0.95)).toBeCloseTo(0.1);
  expect(hueDist(0, 0.5)).toBeCloseTo(0.5);
});

test('mutation stays in range over many rounds', () => {
  const rng = new Rng(3);
  let t = randomTraits(rng);
  const patterns = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    t = mutateTraits(t, rng);
    patterns.add(t.prefPattern);
    expect(inRange(t.size, R.size)).toBe(true);
    expect(inRange(t.maxSpeed, R.maxSpeed)).toBe(true);
    expect(inRange(t.viewAngle, R.viewAngle)).toBe(true);
    expect(inRange(t.viewRange, R.viewRange)).toBe(true);
    expect(inRange(t.mateThreshold, R.mateThreshold)).toBe(true);
    expect(inRange(t.investFraction, R.investFraction)).toBe(true);
    expect(inRange(t.lifespanTicks, R.lifespanTicks)).toBe(true);
    expect(inRange(t.choosiness, R.choosiness)).toBe(true);
    expect(t.prefHue).toBeGreaterThanOrEqual(0);
    expect(t.prefHue).toBeLessThan(1);
    for (const c of [t.colorM, t.colorF]) {
      expect(inRange(c.brightness, R.brightness)).toBe(true);
      expect(Number.isInteger(c.patternCount)).toBe(true);
      expect(inRange(c.patternCount, R.patternCount)).toBe(true);
      for (const h of [c.hue, c.hue2]) {
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThan(1);
      }
    }
  }
  expect(patterns.size).toBeGreaterThan(1);
});

test('mutateTraits returns a changed copy and leaves its input alone', () => {
  const rng = new Rng(4);
  const t = randomTraits(rng);
  const copy = structuredClone(t);
  const m = mutateTraits(t, rng);
  expect(t).toEqual(copy);
  expect(m.size).not.toBe(t.size);
});

test('crossTraits takes every field from one parent', () => {
  const rng = new Rng(5);
  const a = randomTraits(rng);
  const b = randomTraits(rng);
  const sizes = new Set<number>();
  for (let i = 0; i < 20; i++) {
    const c = crossTraits(a, b, rng);
    for (const k of Object.keys(a) as (keyof typeof a)[]) {
      expect([a[k], b[k]]).toContainEqual(c[k]);
    }
    sizes.add(c.size);
  }
  expect(sizes).toEqual(new Set([a.size, b.size]));
});

/** A female with these colors, so that only color counts. */
const female = (c: ColorGenes) => ({ ...randomTraits(new Rng(3)), colorF: c });

test('attraction weighs hue, pattern and brightness', () => {
  const t = { ...randomTraits(new Rng(2)), prefHue: 0.3, prefPattern: 'stripes' as const };
  const c: ColorGenes = { hue: 0.3, brightness: 1, pattern: 'stripes', patternCount: 3, hue2: 0 };
  expect(attraction(t, female(c), 'F')).toBeCloseTo(1);
  expect(attraction(t, female({ ...c, pattern: 'solid' }), 'F')).toBeCloseTo(0.6);
  expect(attraction(t, female({ ...c, brightness: 0 }), 'F')).toBeCloseTo(0.5);
});

test('with full ASSORT a chooser likes the coat of its own genes, not its preference', () => {
  const c: ColorGenes = { hue: 0.3, brightness: 1, pattern: 'stripes', patternCount: 3, hue2: 0 };
  const t = { ...female(c), prefHue: 0.8, prefPattern: 'spots' as const };
  const config = CONFIG as { ASSORT: number };
  config.ASSORT = 1;
  try {
    expect(attraction(t, female(c), 'F')).toBeCloseTo(1);
  } finally {
    config.ASSORT = 0;
  }
  expect(attraction(t, female(c), 'F')).toBeCloseTo(0);
});

test("a male is less attractive the smaller he is; a female's size does not count", () => {
  const t = { ...randomTraits(new Rng(2)), prefHue: 0.3, prefPattern: 'stripes' as const };
  const c: ColorGenes = { hue: 0.3, brightness: 1, pattern: 'stripes', patternCount: 3, hue2: 0 };
  const [lo, hi] = CONFIG.TRAIT_RANGES.size;
  const male = (size: number) => ({ ...randomTraits(new Rng(3)), colorM: c, size, finLength: 1 });
  expect(attraction(t, male(hi), 'M')).toBeCloseTo(1);
  expect(attraction(t, male(lo), 'M')).toBeCloseTo(1 - CONFIG.SIZE_APPEAL);
  expect(attraction(t, { ...female(c), size: lo }, 'F')).toBeCloseTo(1);
});

test("a male is less attractive the shorter his fins; a female's fins do not count", () => {
  const t = { ...randomTraits(new Rng(2)), prefHue: 0.3, prefPattern: 'stripes' as const };
  const c: ColorGenes = { hue: 0.3, brightness: 1, pattern: 'stripes', patternCount: 3, hue2: 0 };
  const [, hi] = CONFIG.TRAIT_RANGES.size;
  const male = (finLength: number) => ({ ...randomTraits(new Rng(3)), colorM: c, size: hi, finLength });
  expect(attraction(t, male(1), 'M')).toBeCloseTo(1);
  expect(attraction(t, male(0), 'M')).toBeCloseTo(1 - CONFIG.FIN_APPEAL);
  expect(attraction(t, { ...female(c), finLength: 0 }, 'F')).toBeCloseTo(1);
});

const match: ColorGenes = { hue: 0.3, brightness: 1, pattern: 'stripes', patternCount: 3, hue2: 0 };
const opposite: ColorGenes = { hue: 0.8, brightness: 0, pattern: 'solid', patternCount: 1, hue2: 0 };
test.each([
  ['choosy fish accepts a perfect match', 1, match, true],
  ['choosy fish rejects the opposite', 1, opposite, false],
  ['non-choosy fish accepts the opposite', 0, opposite, true],
])('%s', (_, choosiness, color, ok) => {
  const t = { ...randomTraits(new Rng(2)), prefHue: 0.3, prefPattern: 'stripes' as const, choosiness };
  expect(accepts(t, female(color), 'F')).toBe(ok);
});

const algae = { ...CONFIG.HABITATS.algae, noise: 0 };
// Main colors off the background (base contrast 0.6), so the pattern term is not hidden by the MIN_VISIBILITY floor.
const coat = (pattern: Pattern, hue2: number, bg: Background = algae): ColorGenes =>
  ({ hue: bg.hue + 0.4, brightness: bg.brightness + 0.4, pattern, patternCount: 3, hue2 });

test('camouflaged color is less visible', () => {
  const bg = { ...CONFIG.HABITATS.water, brightness: 0.3, noise: 0 };
  const camo = { hue: 0.55, brightness: 0.3, pattern: 'solid' as const, patternCount: 1, hue2: 0.55 };
  const loud = { hue: 0.05, brightness: 1, pattern: 'stripes' as const, patternCount: 4, hue2: 0.6 };
  expect(visibility(camo, bg)).toBeLessThan(visibility(loud, bg));
  expect(visibility(camo, bg)).toBeGreaterThanOrEqual(CONFIG.MIN_VISIBILITY);
  expect(visibility(loud, bg)).toBeLessThanOrEqual(1);
  const plain = { ...loud, brightness: 0.3, pattern: 'solid' as const };
  expect(visibility({ ...plain, pattern: 'stripes' }, bg)).toBeGreaterThan(visibility(plain, bg));
});

test('a matching pattern in a close second tone hides better than a solid coat', () => {
  expect(visibility(coat('stripes', algae.hue2), algae)).toBeLessThan(visibility(coat('solid', 0), algae));
});

test('a matching pattern in a far second tone hides less', () => {
  expect(visibility(coat('stripes', algae.hue2 + 0.5), algae)).toBeGreaterThan(visibility(coat('stripes', algae.hue2), algae));
});

test('a solid coat on a textured background pays nothing for the pattern', () => {
  const c = coat('solid', 0);
  expect(visibility(c, algae)).toBeCloseTo(
    CONFIG.VIS_HUE_W * 2 * hueDist(c.hue, algae.hue) + CONFIG.VIS_BRIGHT_W * Math.abs(c.brightness - algae.brightness));
});

test('bands never camouflage', () => {
  for (const h of Object.values(CONFIG.HABITATS)) {
    const bg = { ...h, noise: 0 };
    const baseVis = visibility(coat('solid', 0, bg), bg);
    const bands = visibility(coat('bands', h.hue2, bg), bg);
    expect(baseVis).toBeGreaterThan(CONFIG.MIN_VISIBILITY);
    expect(baseVis + CONFIG.VIS_PATTERN_MISMATCH).toBeLessThanOrEqual(1);
    expect(bands).toBeCloseTo(baseVis + CONFIG.VIS_PATTERN_MISMATCH);
  }
});

/** A female of mid brightness with this pattern. */
const patterned = (pattern: ColorGenes['pattern']) =>
  female({ hue: 0.3, brightness: 0.5, pattern, patternCount: 3, hue2: 0 });

test('any chooser likes bands more than another pattern it does not prefer', () => {
  const t = { ...randomTraits(new Rng(2)), prefHue: 0.55, prefPattern: 'spots' as const };
  expect(attraction(t, patterned('bands'), 'F')).toBeGreaterThan(attraction(t, patterned('stripes'), 'F'));
});

test('attraction of a perfect banded match is capped at 1', () => {
  const t = { ...randomTraits(new Rng(2)), prefHue: 0.3, prefPattern: 'bands' as const };
  const perfect = female({ hue: 0.3, brightness: 1, pattern: 'bands', patternCount: 3, hue2: 0 });
  expect(attraction(t, perfect, 'F')).toBe(1);
});

test('mutateTraits with mul 0 returns equal traits', () => {
  const rng = new Rng(4);
  const t = randomTraits(rng);
  for (let i = 0; i < 100; i++) expect(mutateTraits(t, rng, 0)).toEqual(t);
});
