import { CONFIG } from '../sim/config';

/** Id of the nearest fish within the pick radius, or null. `scale` is CSS px per world unit. */
export function pickFish(
  fish: { id: number; x: number; y: number }[], x: number, y: number, scale: number,
): number | null {
  let best: number | null = null;
  let bestD = CONFIG.PICK_RADIUS / scale;
  for (const f of fish) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d <= bestD) { best = f.id; bestD = d; }
  }
  return best;
}
