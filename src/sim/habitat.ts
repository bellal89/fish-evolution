import { CONFIG } from './config';
import type { Habitats } from './conditions';
import type { Rock } from './food';
import type { Pattern } from './traits';

export type Zone = 'water' | 'algae' | 'bubbles' | 'bottom';

export interface Background {
  hue: number;
  hue2: number;
  brightness: number;
  texture: Pattern;
  noise: number;
}

/** The zone at a point. The bottom (band above the floor, sand, rocks) wins over the columns. */
export function zoneAt(x: number, y: number, rocks: readonly Rock[]): Zone {
  const floor = CONFIG.TANK_H - CONFIG.SAND_H;
  if (y >= floor - CONFIG.BOTTOM_ZONE_H) return 'bottom';
  for (const r of rocks) {
    const dx = (x - r.x) / r.rx;
    const dy = (y - r.y) / r.ry;
    if (dx * dx + dy * dy <= 1) return 'bottom';
  }
  if (x < CONFIG.ALGAE_ZONE_FRAC * CONFIG.TANK_W) return 'algae';
  if (x > (1 - CONFIG.BUBBLE_ZONE_FRAC) * CONFIG.TANK_W) return 'bubbles';
  return 'water';
}

/** Shared, non-allocating background lookup for a tank with these rocks. */
export function makeBackground(rocks: readonly Rock[], habitats: Habitats): (x: number, y: number) => Background {
  const make = (zone: Zone, noise: number): Background => ({ ...habitats[zone], noise });
  const water = make('water', 0);
  const algae = make('algae', 0);
  const bubbles = make('bubbles', CONFIG.BUBBLE_NOISE);
  const bottom = make('bottom', 0);
  const bottomInBubbles = make('bottom', CONFIG.BUBBLE_NOISE);
  const bubbleX = (1 - CONFIG.BUBBLE_ZONE_FRAC) * CONFIG.TANK_W;
  return (x, y) => {
    switch (zoneAt(x, y, rocks)) {
      case 'water': return water;
      case 'algae': return algae;
      case 'bubbles': return bubbles;
      case 'bottom': return x > bubbleX ? bottomInBubbles : bottom;
    }
  };
}
