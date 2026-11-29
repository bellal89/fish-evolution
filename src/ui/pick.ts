/** Id of the nearest fish within `radius` (world units), or null. */
export function pickFish(
  fish: { id: number; x: number; y: number }[], x: number, y: number, radius: number,
): number | null {
  let best: number | null = null;
  let bestD = radius;
  for (const f of fish) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d <= bestD) { best = f.id; bestD = d; }
  }
  return best;
}
