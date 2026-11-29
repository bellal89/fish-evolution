import { expect, test } from 'vitest';
import { PRESETS } from '../../src/sim/conditions';

test('every preset defines all four zones', () => {
  for (const p of Object.values(PRESETS)) {
    expect(Object.keys(p.habitats).sort()).toEqual(['algae', 'bottom', 'bubbles', 'water']);
    expect(p.label).not.toBe('');
  }
});
