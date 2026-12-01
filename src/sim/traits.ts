import { CONFIG } from './config';
import type { Background } from './habitat';
import { clamp } from './geom';
import type { Rng } from './rng';

export type Sex = 'M' | 'F';

export type Pattern = 'solid' | 'stripes' | 'spots' | 'bands';
export const PATTERNS: readonly Pattern[] = ['solid', 'stripes', 'spots', 'bands'];

export interface ColorGenes {
  /** Main hue, 0..1. */
  hue: number;
  /** Saturation + lightness contrast, 0..1 (0 = dull, 1 = vivid). */
  brightness: number;
  pattern: Pattern;
  patternCount: number;
  /** Pattern hue, 0..1. */
  hue2: number;
}

export interface Traits {
  size: number;
  maxSpeed: number;
  /** Radians. */
  viewAngle: number;
  viewRange: number;
  /** Energy needed to mate. */
  mateThreshold: number;
  /** Share of energy given to offspring. */
  investFraction: number;
  lifespanTicks: number;
  colorM: ColorGenes;
  colorF: ColorGenes;
  prefHue: number;
  prefPattern: Pattern;
  /** 0 = accepts anyone, 1 = very picky. */
  choosiness: number;
  /** Body half-height / half-length. */
  depth: number;
  /** Expressed by males only. */
  finLength: number;
}

type Range = readonly [number, number];
const R = CONFIG.TRAIT_RANGES;
export const MAX_FISH_SIZE = R.size[1];

export const SCALAR_KEYS = [
  'size',
  'maxSpeed',
  'viewAngle',
  'viewRange',
  'mateThreshold',
  'investFraction',
  'lifespanTicks',
  'choosiness',
  'depth',
  'finLength',
] as const;

const TRAIT_KEYS = [...SCALAR_KEYS, 'colorM', 'colorF', 'prefHue', 'prefPattern'] as const;

const wrap01 = (x: number) => x - Math.floor(x);

function randomColor(rng: Rng): ColorGenes {
  return {
    hue: rng.next(),
    brightness: rng.range(...R.brightness),
    pattern: rng.pick(PATTERNS),
    patternCount: rng.int(R.patternCount[1] - R.patternCount[0] + 1) + R.patternCount[0],
    hue2: rng.next(),
  };
}

export function randomTraits(rng: Rng): Traits {
  const t = {
    colorM: randomColor(rng),
    colorF: randomColor(rng),
    prefHue: rng.next(),
    prefPattern: rng.pick(PATTERNS),
  } as Traits;
  for (const k of SCALAR_KEYS) t[k] = rng.range(R[k][0], R[k][1]);
  return t;
}

/** Each field comes from a random parent. */
export function crossTraits(a: Traits, b: Traits, rng: Rng): Traits {
  const child: Record<string, unknown> = {};
  for (const k of TRAIT_KEYS) {
    child[k] = (rng.chance(0.5) ? a : b)[k];
  }
  return child as unknown as Traits;
}

function noisy(x: number, range: Range, rng: Rng, mul: number): number {
  return clamp(x + rng.normal() * CONFIG.TRAIT_MUT_SD * mul * (range[1] - range[0]), range[0], range[1]);
}

function noisyHue(h: number, rng: Rng, mul: number): number {
  return wrap01(h + rng.normal() * CONFIG.TRAIT_MUT_SD * mul);
}

function mutatePattern(p: Pattern, rng: Rng, mul: number): Pattern {
  return rng.chance(Math.min(1, CONFIG.P_PATTERN_MUT * mul)) ? rng.pick(PATTERNS) : p;
}

function mutateColor(c: ColorGenes, rng: Rng, mul: number): ColorGenes {
  return {
    hue: noisyHue(c.hue, rng, mul),
    brightness: noisy(c.brightness, R.brightness, rng, mul),
    pattern: mutatePattern(c.pattern, rng, mul),
    patternCount: Math.round(noisy(c.patternCount, R.patternCount, rng, mul)),
    hue2: noisyHue(c.hue2, rng, mul),
  };
}

/** Returns a mutated copy; the input is untouched. `mul` scales how much and how often it mutates. */
export function mutateTraits(t: Traits, rng: Rng, mul = 1): Traits {
  const m = { ...t };
  for (const k of SCALAR_KEYS) m[k] = noisy(t[k], R[k], rng, mul);
  m.colorM = mutateColor(t.colorM, rng, mul);
  m.colorF = mutateColor(t.colorF, rng, mul);
  m.prefHue = noisyHue(t.prefHue, rng, mul);
  m.prefPattern = mutatePattern(t.prefPattern, rng, mul);
  return m;
}

export function expressedColor(t: Traits, sex: Sex): ColorGenes {
  return sex === 'M' ? t.colorM : t.colorF;
}

/** Circular hue distance, 0..0.5. */
export function hueDist(a: number, b: number): number {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

/** How much the chooser likes the other fish, 0..1: its color, and for a male also its size and fins. */
export function attraction(chooser: Traits, other: Traits, otherSex: Sex): number {
  const c = expressedColor(other, otherSex);
  // The chooser's own genes for the other's sex: the coat its kin of that sex wear.
  const own = expressedColor(chooser, otherSex);
  const a = CONFIG.ASSORT;
  const match = Math.min(1,
    0.6 * (1 - 2 * ((1 - a) * hueDist(c.hue, chooser.prefHue) + a * hueDist(c.hue, own.hue))) +
    0.4 * ((1 - a) * (c.pattern === chooser.prefPattern ? 1 : 0) + a * (c.pattern === own.pattern ? 1 : 0)) +
    (c.pattern === 'bands' ? CONFIG.BANDS_APPEAL : 0));
  const [lo, hi] = CONFIG.TRAIT_RANGES.size;
  const male = otherSex === 'M'
    ? (1 - (CONFIG.SIZE_APPEAL * (hi - other.size)) / (hi - lo)) * (1 - CONFIG.FIN_APPEAL * (1 - other.finLength))
    : 1;
  return match * (0.5 + 0.5 * c.brightness) * male;
}

export function accepts(chooser: Traits, other: Traits, otherSex: Sex): boolean {
  return attraction(chooser, other, otherSex) >= chooser.choosiness * CONFIG.CHOOSY_MAX;
}

/** How easily a predator or a fish sees this color against the background, MIN_VISIBILITY..1. */
export function visibility(c: ColorGenes, bg: Background): number {
  let pattern: number = CONFIG.VIS_PATTERN_MISMATCH;
  if (c.pattern === 'solid') pattern = 0;
  else if (c.pattern === bg.texture) pattern = -CONFIG.VIS_PATTERN_MATCH * (1 - 2 * hueDist(c.hue2, bg.hue2));
  const v =
    CONFIG.VIS_HUE_W * 2 * hueDist(c.hue, bg.hue) +
    CONFIG.VIS_BRIGHT_W * Math.abs(c.brightness - bg.brightness) +
    pattern;
  return Math.min(1, Math.max(CONFIG.MIN_VISIBILITY, v));
}
