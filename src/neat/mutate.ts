import { CONFIG } from '../sim/config';
import type { Rng } from '../sim/rng';
import type { Genome, InnovationTracker } from './genome';

const clamp = (w: number) => Math.max(-CONFIG.WEIGHT_MAX, Math.min(CONFIG.WEIGHT_MAX, w));

/** Returns a mutated copy of `g`. `mul` scales how much and how often it mutates; 0 gives an exact copy. */
export function mutateGenome(g: Genome, rng: Rng, t: InnovationTracker, mul = 1): Genome {
  const child: Genome = {
    nodes: g.nodes.map(n => ({ ...n })),
    conns: g.conns.map(c => ({ ...c })),
  };
  for (const c of child.conns) {
    if (!rng.chance(Math.min(1, CONFIG.P_WEIGHT_MUTATE * mul))) continue;
    c.weight = rng.chance(CONFIG.P_WEIGHT_RESET)
      ? rng.range(-1, 1)
      : clamp(c.weight + rng.normal() * CONFIG.WEIGHT_PERTURB_SD * mul);
  }
  if (rng.chance(Math.min(1, CONFIG.P_ADD_CONN * mul))) addConnection(child, rng, t);
  if (rng.chance(Math.min(1, CONFIG.P_ADD_NODE * mul))) addNode(child, rng, t);
  if (rng.chance(Math.min(1, CONFIG.P_DEL_NODE * mul))) deleteNode(child, rng);
  if (rng.chance(Math.min(1, CONFIG.P_TOGGLE * mul))) {
    const c = rng.pick(child.conns);
    c.enabled = !c.enabled;
  }
  return child;
}

/**
 * Adds one random new connection in place. Does not add a pair that already
 * exists, enabled or disabled, or a pair that closes a cycle. The cycle check
 * includes disabled connections, so a toggle cannot make a cycle.
 */
function addConnection(g: Genome, rng: Rng, t: InnovationTracker): void {
  const out = new Map<number, number[]>();
  const existing = new Set<string>();
  for (const c of g.conns) {
    out.set(c.from, [...(out.get(c.from) ?? []), c.to]);
    existing.add(`${c.from}-${c.to}`);
  }
  const reaches = (start: number, target: number): boolean => {
    const stack = [start];
    const seen = new Set<number>();
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (id === target) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...(out.get(id) ?? []));
    }
    return false;
  };

  const candidates: [number, number][] = [];
  for (const from of g.nodes) {
    for (const to of g.nodes) {
      if (to.kind !== 'hidden' && to.kind !== 'output') continue;
      if (existing.has(`${from.id}-${to.id}`)) continue;
      if (reaches(to.id, from.id)) continue; // also rules out from === to
      candidates.push([from.id, to.id]);
    }
  }
  if (candidates.length === 0) return;
  const [from, to] = rng.pick(candidates);
  g.conns.push({ innov: t.connInnov(from, to), from, to, weight: rng.range(-1, 1), enabled: true });
}

/**
 * Splits one random enabled connection, in place: the connection is disabled,
 * `from→new` gets weight 1 and `new→to` keeps the old weight. Does nothing if
 * no connection is enabled or if this genome already split the connection.
 */
export function addNode(g: Genome, rng: Rng, t: InnovationTracker): void {
  const enabled = g.conns.filter(c => c.enabled);
  if (enabled.length === 0) return;
  const c = rng.pick(enabled);
  const id = t.splitNode(c.innov);
  if (g.nodes.some(n => n.id === id)) return;
  c.enabled = false;
  g.nodes.push({ id, kind: 'hidden' });
  g.conns.push(
    { innov: t.connInnov(c.from, id), from: c.from, to: id, weight: 1, enabled: true },
    { innov: t.connInnov(id, c.to), from: id, to: c.to, weight: c.weight, enabled: true },
  );
}

/** Removes one random hidden node and all its connections, enabled or not, in place. Does nothing without hidden nodes. */
export function deleteNode(g: Genome, rng: Rng): void {
  const hidden = g.nodes.filter(n => n.kind === 'hidden');
  if (hidden.length === 0) return;
  const { id } = rng.pick(hidden);
  g.nodes = g.nodes.filter(n => n.id !== id);
  g.conns = g.conns.filter(c => c.from !== id && c.to !== id);
}
