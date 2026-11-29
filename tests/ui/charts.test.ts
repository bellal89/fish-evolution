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

test('markX maps ticks to the sparkline x and drops ticks outside', () => {
  expect(markX(50, 0, 100, 102)).toBe(51);
  expect(markX(-1, 0, 100, 102)).toBeNull();
  expect(markX(101, 0, 100, 102)).toBeNull();
});

test('markX stays right after a merge', () => {
  const ticks = [0, 600, 1200];
  expect(markX(300, ticks[0], ticks.at(-1)!, 102)).toBe(1 + 0.25 * 100);
});
