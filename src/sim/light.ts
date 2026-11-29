import { CONFIG } from './config';

/** Light level 0..1: full at the surface, fading with depth. */
export function lightAt(y: number): number {
  return 1 - (CONFIG.LIGHT_DEPTH_FADE * y) / (CONFIG.TANK_H - CONFIG.SAND_H);
}
