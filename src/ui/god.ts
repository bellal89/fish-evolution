import type { Snapshot, ToWorker } from '../protocol';
import { MAX_PREDATORS_PER_KIND, MULS, PRESETS, type Conditions, type GodEntry, type HabitatPreset } from '../sim/conditions';
import type { PredatorKind } from '../sim/hunt';
import { simTime } from './controls';

interface God {
  update(snap: Snapshot): void;
}

const LOG_LINES = 20;
const PREDATORS: { pred: PredatorKind; label: string }[] = [
  { pred: 'shallow', label: 'Shallow predators' },
  { pred: 'deep', label: 'Deep predators' },
];
const MULTIPLIERS: { kind: 'food' | 'mutation' | 'pollution'; key: keyof Conditions; label: string }[] = [
  { kind: 'food', key: 'foodMul', label: 'Food' },
  { kind: 'mutation', key: 'mutationMul', label: 'Mutations' },
  { kind: 'pollution', key: 'pollutionMul', label: 'Pollution' },
];

function button(text: string, onclick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = onclick;
  return b;
}

function row(root: HTMLElement, label: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'god-row';
  const name = document.createElement('span');
  name.textContent = label;
  el.append(name);
  root.append(el);
  return el;
}

export function mountGod(root: HTMLElement, send: (m: ToWorker) => void): God {
  const counts = PREDATORS.map(({ pred, label }) => {
    const r = row(root, label);
    const n = document.createElement('b');
    const minus = button('−', () => send({ type: 'god', action: { kind: 'predator', pred, delta: -1 } }));
    const plus = button('+', () => send({ type: 'god', action: { kind: 'predator', pred, delta: 1 } }));
    r.append(minus, n, plus);
    return { pred, n, minus, plus };
  });

  const muls = MULTIPLIERS.map(({ kind, key, label }) => {
    const r = row(root, label);
    const buttons = MULS.map(mul => {
      const b = button(`×${mul}`, () => send({ type: 'god', action: { kind, mul } }));
      r.append(b);
      return { mul, b };
    });
    return { key, buttons };
  });

  const habitat = row(root, 'Habitat');
  const presets = (Object.keys(PRESETS) as HabitatPreset[]).map(preset => {
    const b = button(PRESETS[preset].label, () => send({ type: 'god', action: { kind: 'preset', preset } }));
    habitat.append(b);
    return { preset, b };
  });

  const section = document.createElement('div');
  section.className = 'section';
  section.textContent = 'Log';
  const log = document.createElement('div');
  log.className = 'god-log';
  root.append(section, log);
  let entries: GodEntry[] = [];

  return {
    update(snap) {
      for (const c of counts) {
        const n = snap.predators.filter(p => p.kind === c.pred).length;
        c.n.textContent = String(n);
        c.minus.disabled = n === 0;
        c.plus.disabled = n >= MAX_PREDATORS_PER_KIND;
      }
      for (const { key, buttons } of muls) {
        for (const { mul, b } of buttons) b.classList.toggle('active', snap.conditions[key] === mul);
      }
      for (const { preset, b } of presets) b.classList.toggle('active', snap.conditions.preset === preset);
      if (snap.godLog) {
        entries = snap.godLog;
        log.replaceChildren(...entries.slice(-LOG_LINES).reverse().map(e => {
          const line = document.createElement('div');
          line.textContent = `${simTime(e.tick)} ${e.label}`;
          return line;
        }));
      }
    },
  };
}
