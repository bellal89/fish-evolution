import { CONFIG } from './config';
import type { Background, Zone } from './habitat';

export type HabitatPreset = 'default' | 'redBottom' | 'darkWater' | 'stripedBottom' | 'blueAlgae';

export type Habitats = Record<Zone, Omit<Background, 'noise'>>;

/** The tank's conditions, set by the god actions. Each multiplier is one of MULS. */
export interface Conditions {
  foodMul: number;
  mutationMul: number;
  pollutionMul: number;
  /** Predator body size, as a multiple of PRED_SIZE; a bigger mouth swallows bigger fish. */
  predatorSizeMul: number;
  preset: HabitatPreset;
}

export const DEFAULT_CONDITIONS: Conditions = { foodMul: 1, mutationMul: 1, pollutionMul: 1, predatorSizeMul: 1, preset: 'default' };

export const MULS = [0.5, 1, 2, 4] as const;

export const PRED_SIZE_MULS = [1, 1.5, 2] as const;

/** Most predators of one kind the god can have at once. */
export const MAX_PREDATORS_PER_KIND = 6;

const withZone = (zone: Zone, change: Partial<Omit<Background, 'noise'>>): Habitats => ({
  ...CONFIG.HABITATS,
  [zone]: { ...CONFIG.HABITATS[zone], ...change },
});

export const PRESETS: Record<HabitatPreset, { label: string; habitats: Habitats }> = {
  default: { label: 'Default', habitats: CONFIG.HABITATS },
  redBottom: { label: 'Red bottom', habitats: withZone('bottom', { hue: 0.0, hue2: 0.97 }) },
  darkWater: { label: 'Dark water', habitats: withZone('water', { brightness: 0.2 }) },
  stripedBottom: { label: 'Striped bottom', habitats: withZone('bottom', { texture: 'stripes' }) },
  blueAlgae: { label: 'Blue algae', habitats: withZone('algae', { hue: 0.6, hue2: 0.65 }) },
};

/** One line of the god log: what the god did, and when. */
export interface GodEntry { tick: number; label: string }
