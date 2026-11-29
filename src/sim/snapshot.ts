import { genomeSize } from '../neat/genome';
import type { LeaderRow, Snapshot } from '../protocol';
import { CONFIG } from './config';
import type { GodEntry } from './conditions';
import type { StatPoint } from './stats';
import { expressedColor, type Sex } from './traits';
import type { World } from './world';

/** `stats` is in the snapshot only when `history` is given, and `godLog` only when it is given. */
export function makeSnapshot(w: World, selectedId: number | null, history?: StatPoint[], godLog?: GodEntry[]): Snapshot {
  const sel = w.fish.find(f => f.id === selectedId);
  const leaderOf = (sex: Sex) => {
    const lead = w.lineage.leader(sex);
    return lead ? { genome: lead.genome, living: lead.living } : null;
  };
  return {
    tankW: CONFIG.TANK_W,
    tankH: CONFIG.TANK_H,
    rocks: w.food.rocks,
    fish: w.fish.map(f => ({
      id: f.id, x: f.x, y: f.y, heading: f.heading, size: f.traits.size, sex: f.sex,
      color: expressedColor(f.traits, f.sex), depth: f.traits.depth, finLength: f.traits.finLength,
    })),
    predators: w.predators.map(p => ({ x: p.x, y: p.y, heading: p.heading, size: p.size, kind: p.kind, state: p.state })),
    food: {
      algae: w.food.algae.map(a => ({ x: a.x, y: a.y, biomass: a.biomass / CONFIG.ALGAE_MAX })),
      plankton: w.food.plankton.map(p => ({ x: p.x, y: p.y })),
      waste: w.food.waste.map(x => ({ x: x.x, y: x.y, amount: x.amount })),
      eggs: w.eggs.map(e => ({ x: e.x, y: e.y })),
      bodies: w.food.bodies.map(b => ({ x: b.x, y: b.y, size: b.size, heading: b.heading, fade: b.amount / b.full })),
    },
    tick: w.tick,
    extinct: w.extinct,
    selected: sel
      ? {
          id: sel.id, sex: sel.sex, age: sel.age, wasteAge: sel.wasteAge, energy: sel.energy, children: sel.children,
          traits: sel.traits,
          genome: sel.genome,
          inputs: Array.from(sel.lastInputs),
          activations: sel.brain.activations,
        }
      : null,
    leaders: { M: leaderOf('M'), F: leaderOf('F') },
    ...(history ? { stats: history } : {}),
    conditions: w.conditions,
    ...(godLog ? { godLog } : {}),
  };
}

export function leaderRows(w: World): LeaderRow[] {
  return w.leaderHistory.map(e => {
    const { hidden, enabledConns } = genomeSize(e.genome);
    return { tick: e.tick, living: e.living, hidden, conns: enabledConns, colorM: e.traits.colorM, colorF: e.traits.colorF };
  });
}
