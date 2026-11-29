import { expect, test } from 'vitest';
import { CONFIG } from '../../src/sim/config';
import { PRESETS } from '../../src/sim/conditions';
import { makeBackground, zoneAt } from '../../src/sim/habitat';

const H = CONFIG.TANK_H;

test.each([
  ['open water', 800, 300, 'water'],
  ['left column', 100, 300, 'algae'],
  ['right column', 1500, 300, 'bubbles'],
  ['bottom band beats a column', 100, H - CONFIG.SAND_H - 30, 'bottom'],
  ['sand', 800, H - 10, 'bottom'],
])('zoneAt: %s', (_, x, y, zone) => expect(zoneAt(x, y, [])).toBe(zone));

test('inside a rock is bottom, whatever the column', () => {
  // Rocks stand on the floor as half-ellipses; this point is inside, above the bottom band.
  const rock = { x: 100, y: H - CONFIG.SAND_H, rx: 60, ry: 150 };
  const p = [100, H - CONFIG.SAND_H - 120];
  expect(zoneAt(p[0], p[1], [])).toBe('algae');
  expect(zoneAt(p[0], p[1], [rock])).toBe('bottom');
});

test('the bubbles noise reaches the bottom band, the rest has none', () => {
  const bg = makeBackground([], CONFIG.HABITATS);
  expect(bg(1500, 300).noise).toBe(CONFIG.BUBBLE_NOISE);
  expect(bg(1500, H - CONFIG.SAND_H - 10)).toMatchObject({ texture: 'spots', hue: CONFIG.HABITATS.bottom.hue, noise: CONFIG.BUBBLE_NOISE });
  expect(bg(800, 300).noise).toBe(0);
  expect(bg(800, H - CONFIG.SAND_H - 10).noise).toBe(0);
  expect(bg(100, 300).texture).toBe('stripes');
});

test('the lookup does not allocate per call', () => {
  const bg = makeBackground([], CONFIG.HABITATS);
  expect(bg(800, 300)).toBe(bg(810, 310));
});

test('makeBackground uses the given habitats', () => {
  const bg = makeBackground([], PRESETS.redBottom.habitats);
  expect(bg(800, H - 10).hue).toBe(0);
  expect(bg(800, 300).hue).toBe(CONFIG.HABITATS.water.hue);
});
