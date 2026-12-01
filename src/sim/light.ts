import { CONFIG } from './config';

/** Light level 0..1: full at the surface by the right wall, fading with depth and toward the left wall. */
export function lightAt(x: number, y: number): number {
  const depth = 1 - (CONFIG.LIGHT_DEPTH_FADE * y) / (CONFIG.TANK_H - CONFIG.SAND_H);
  const side = 1 - CONFIG.LIGHT_SIDE_FADE * (1 - x / CONFIG.TANK_W);
  return depth * side;
}
