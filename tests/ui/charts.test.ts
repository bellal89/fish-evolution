import { expect, test } from 'vitest';
import { markX, rowsFor, trend } from '../../src/ui/charts';

test('trend averages the last few points, and fewer at the start', () => {
  expect(trend([3, 0, 6, 9, 0])).toEqual([3, 1.5, 3, 5, 5]);
});

test('trend widens its window with the history', () => {
  const t = trend([...Array(39).fill(0), 40]);
  expect(t.at(-1)).toBe(10);
});

test('the female tab has no fin row', () => {
  const titles = (sex: 'M' | 'F') => rowsFor(sex).map(r => r.title);
  expect(titles('M')).toContain('Male fin length');
  expect(titles('F')).not.toContain('Male fin length');
});

test('markX puts a tick at the first point sampled at or after it, as the sparkline spaces points', () => {
  // Merged points are 600 ticks apart, newer ones 300: the sparkline still spaces them evenly.
  const ticks = [0, 600, 1200, 1500, 1800];
  expect(markX(1200, ticks, 102)).toBe(1 + 0.5 * 100);
  expect(markX(1201, ticks, 102)).toBe(1 + 0.75 * 100);
  expect(markX(-1, ticks, 102)).toBeNull();
  expect(markX(1801, ticks, 102)).toBeNull();
});
