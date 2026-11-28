import { CONFIG } from '../sim/config';
import type { StatPoint } from '../sim/stats';
import { drawFishIcon } from './render';

/** Trailing mean over about a tenth of the history, so a noisy line shows its trend. */
export function trend(values: number[]): number[] {
  const w = Math.max(3, Math.round(values.length / 10));
  let sum = 0;
  return values.map((v, i) => {
    sum += v;
    if (i >= w) sum -= values[i - w];
    return sum / Math.min(i + 1, w);
  });
}

/** One small line chart; all lines share the y range (from 0 for non-negative data). A faint line is thin and pale. */
function sparkline(canvas: HTMLCanvasElement, lines: { values: number[]; color: string; faint?: boolean }[]): void {
  const ctx = canvas.getContext('2d')!;
  const { width: W, height: H } = canvas;
  ctx.clearRect(0, 0, W, H);
  const all = lines.flatMap(l => l.values);
  if (all.length < 2) return;
  const lo = Math.min(0, ...all);
  const hi = Math.max(...all, lo + 1e-9);
  for (const l of lines) {
    ctx.strokeStyle = l.color;
    ctx.globalAlpha = l.faint ? 0.3 : 1;
    ctx.lineWidth = l.faint ? 1 : 1.5;
    ctx.beginPath();
    l.values.forEach((v, i) => {
      const x = (i / (l.values.length - 1)) * (W - 2) + 1;
      const y = H - 2 - ((v - lo) / (hi - lo)) * (H - 4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

interface Row {
  title: string;
  /** Lines to draw; the last value of each is shown as text. */
  lines: { name: string; get: (p: StatPoint) => number; color: string }[];
  fmt: (v: number) => string;
  /** Noisy data: draw the raw line faint under its trend, and show the trend's last value. */
  smooth?: boolean;
}

const f1 = (v: number): string => v.toFixed(1);
const int = (v: number): string => String(Math.round(v));
const pct = (v: number): string => `${Math.round(v * 100)}%`;
/** Ticks as whole seconds. */
export const secs = (ticks: number): string => `${Math.round(ticks / CONFIG.TICKS_PER_SEC)}s`;

/** A row with a single unnamed line. */
const one = (title: string, get: (p: StatPoint) => number, color: string, fmt = f1, smooth = false): Row =>
  ({ title, lines: [{ name: '', get, color }], fmt, smooth });

const ROWS: Row[] = [
  {
    title: 'Population',
    lines: [
      { name: 'all', get: p => p.M.count + p.F.count, color: '#dfe' },
      { name: 'M', get: p => p.M.count, color: '#6ab0ff' },
      { name: 'F', get: p => p.F.count, color: '#ff8ac0' },
    ],
    fmt: int,
  },
  one('Eggs', p => p.eggs, '#f5e6a0', int, true),
  one('Avg lifespan', p => p.M.avgLifespan, '#b8e0a0', secs, true),
  one('Offspring per fish', p => p.M.avgChildren, '#e0b0ff'),
  one('Size', p => p.M.avgSize, '#9ad'),
  one('Speed', p => p.M.avgSpeed, '#fc8'),
  one('Body depth', p => p.M.avgDepth, '#9ad', v => v.toFixed(2)),
  one('Male fin length', p => p.M.avgFin, '#6ab0ff', v => v.toFixed(2)),
  one('Hidden neurons', p => p.M.avgHidden, '#9ad'),
  one('Connections', p => p.M.avgConns, '#9ad'),
  one('Escapes', p => p.M.escapeRate, '#f88', pct, true),
  one('Food per fish', p => p.M.foodPerFish, '#8d8', v => v.toFixed(2)),
  one('Matings per fish', p => p.M.matingsPerFish, '#f9c', v => v.toFixed(2), true),
];

const SEXES = [
  { sym: '♂', title: 'Most common male hue', hue: (p: StatPoint) => p.M.topHue, pat: (p: StatPoint) => p.M.topPattern },
  { sym: '♀', title: 'Most common female hue', hue: (p: StatPoint) => p.F.topHue, pat: (p: StatPoint) => p.F.topPattern },
];

const SPARK_W = 420, SPARK_H = 36;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Hue history as a strip of colored blocks (one per sampled point). */
function drawHueStrip(canvas: HTMLCanvasElement, hues: number[]): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const w = canvas.width / hues.length;
  hues.forEach((h, i) => {
    ctx.fillStyle = `hsl(${h * 360}, 70%, 50%)`;
    ctx.fillRect(Math.floor(i * w), 0, Math.ceil(w), canvas.height);
  });
}

export function mountCharts(root: HTMLElement): { update(history: StatPoint[]): void } {
  root.innerHTML = '';
  /** Appends a titled row; returns the span for its value text. */
  function addRow(title: string, body: HTMLElement): HTMLElement {
    const el = document.createElement('div');
    el.className = 'chart-row';
    const head = document.createElement('div');
    head.className = 'chart-head';
    const name = document.createElement('span');
    name.textContent = title;
    const value = document.createElement('span');
    value.className = 'chart-val';
    head.append(name, value);
    el.append(head, body);
    root.append(el);
    return value;
  }

  const rows = ROWS.map(row => {
    const canvas = makeCanvas(SPARK_W, SPARK_H);
    return { row, canvas, value: addRow(row.title, canvas) };
  });

  const hueRows = SEXES.map(sex => {
    const canvas = makeCanvas(SPARK_W, 12);
    addRow(sex.title, canvas);
    return { sex, canvas };
  });

  const patBody = document.createElement('div');
  patBody.className = 'pattern-line';
  const patIcons = SEXES.map(sex => {
    const icon = makeCanvas(40, 20);
    const label = document.createElement('span');
    patBody.append(`${sex.sym} `, icon, label);
    return { sex, icon, label };
  });
  addRow('Top pattern', patBody);

  return {
    update(history) {
      const last = history.at(-1);
      for (const { row, canvas, value } of rows) {
        const lines = row.lines.map(l => {
          const raw = history.map(l.get);
          return { ...l, raw, shown: row.smooth ? trend(raw) : raw };
        });
        sparkline(canvas, lines.flatMap(l => [
          ...(row.smooth ? [{ values: l.raw, color: l.color, faint: true }] : []),
          { values: l.shown, color: l.color },
        ]));
        value.textContent = last
          ? lines.map(l => `${l.name ? l.name + ' ' : ''}${row.fmt(l.shown.at(-1)!)}`).join(' · ')
          : '';
      }
      for (const { sex, canvas } of hueRows) drawHueStrip(canvas, history.map(sex.hue));
      for (const { sex, icon, label } of patIcons) {
        label.textContent = last ? sex.pat(last) : '';
        if (last) {
          const hue = sex.hue(last);
          drawFishIcon(icon, { hue, brightness: 0.6, pattern: sex.pat(last), patternCount: 3, hue2: (hue + 0.5) % 1 });
        } else {
          icon.getContext('2d')!.clearRect(0, 0, icon.width, icon.height);
        }
      }
    },
  };
}
