import { CONFIG } from '../sim/config';
import type { GodEntry } from '../sim/conditions';
import type { SexStats, StatPoint } from '../sim/stats';
import { DEATH_CAUSES, type DeathCause } from '../sim/world';
import type { Sex } from '../sim/traits';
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

/** The sparkline x of the first point sampled at or after `tick`; null outside the history. */
export function markX(tick: number, ticks: number[], width: number): number | null {
  if (tick < ticks[0]) return null;
  const i = ticks.findIndex(t => t >= tick);
  return i < 0 ? null : 1 + (i / (ticks.length - 1)) * (width - 2);
}

/** A thin dashed vertical line at each x. */
function drawMarks(canvas: HTMLCanvasElement, xs: number[]): void {
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.strokeStyle = '#fff';
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  for (const x of xs) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  ctx.restore();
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

const SEX_COLOR: Record<Sex, string> = { M: '#6ab0ff', F: '#ff8ac0' };

const DEATH_LINE: Record<DeathCause, { name: string; color: string }> = {
  shallow: { name: 'shallow', color: '#f88' },
  deep: { name: 'deep', color: '#c9a' },
  starved: { name: 'hunger', color: '#fc8' },
  old: { name: 'age', color: '#b8e0a0' },
};

/** Samples per minute of sim time: a sample's death count times this is deaths per minute. */
const SAMPLES_PER_MIN = (60 * CONFIG.TICKS_PER_SEC) / CONFIG.STATS_EVERY;

/** The rows of one sex's tab; only males have a fin row. */
export function rowsFor(sex: Sex): Row[] {
  const s = (p: StatPoint): SexStats => p[sex];
  return [
    one('Population', p => s(p).count, SEX_COLOR[sex], int),
    one('Eggs', p => p.eggs, '#f5e6a0', int, true),
    one('Avg lifespan', p => s(p).avgLifespan, '#b8e0a0', secs, true),
    {
      title: 'Deaths per minute',
      lines: DEATH_CAUSES.map(c => ({ ...DEATH_LINE[c], get: (p: StatPoint) => s(p).deaths[c] * SAMPLES_PER_MIN })),
      fmt: int,
      smooth: true,
    },
    one('Offspring per fish', p => s(p).avgChildren, '#e0b0ff'),
    one('Size', p => s(p).avgSize, '#9ad'),
    one('Speed', p => s(p).avgSpeed, '#fc8'),
    one('Body depth', p => s(p).avgDepth, '#9ad', v => v.toFixed(2)),
    ...(sex === 'M' ? [one('Male fin length', p => s(p).avgFin, '#6ab0ff', v => v.toFixed(2))] : []),
    one('Hidden neurons', p => s(p).avgHidden, '#9ad'),
    one('Connections', p => s(p).avgConns, '#9ad'),
    one('Escapes', p => s(p).escapeRate, '#f88', pct, true),
    one('Food per fish', p => s(p).foodPerFish, '#8d8', v => v.toFixed(2)),
    one('Matings per fish', p => s(p).matingsPerFish, '#f9c', v => v.toFixed(2), true),
  ];
}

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

export function mountCharts(root: HTMLElement, sex: Sex): { update(history: StatPoint[], log: GodEntry[]): void } {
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

  const rows = rowsFor(sex).map(row => {
    const canvas = makeCanvas(SPARK_W, SPARK_H);
    return { row, canvas, value: addRow(row.title, canvas) };
  });

  const hueCanvas = makeCanvas(SPARK_W, 12);
  addRow(sex === 'M' ? 'Most common male hue' : 'Most common female hue', hueCanvas);

  const patBody = document.createElement('div');
  patBody.className = 'pattern-line';
  const icon = makeCanvas(40, 20);
  const label = document.createElement('span');
  patBody.append(icon, label);
  addRow('Top pattern', patBody);

  return {
    update(history, log) {
      const last = history.at(-1);
      const ticks = history.map(p => p.tick);
      const marks = (canvas: HTMLCanvasElement): number[] =>
        history.length < 2 ? [] : log.flatMap(e => markX(e.tick, ticks, canvas.width) ?? []);
      for (const { row, canvas, value } of rows) {
        const lines = row.lines.map(l => {
          const raw = history.map(l.get);
          return { ...l, raw, shown: row.smooth ? trend(raw) : raw };
        });
        sparkline(canvas, lines.flatMap(l => [
          ...(row.smooth ? [{ values: l.raw, color: l.color, faint: true }] : []),
          { values: l.shown, color: l.color },
        ]));
        drawMarks(canvas, marks(canvas));
        value.textContent = last
          ? lines.map(l => `${l.name ? l.name + ' ' : ''}${row.fmt(l.shown.at(-1)!)}`).join(' · ')
          : '';
      }
      drawHueStrip(hueCanvas, history.map(p => p[sex].topHue));
      drawMarks(hueCanvas, marks(hueCanvas));
      label.textContent = last ? last[sex].topPattern : '';
      if (last) {
        const hue = last[sex].topHue;
        drawFishIcon(icon, { hue, brightness: 0.6, pattern: last[sex].topPattern, patternCount: 3, hue2: (hue + 0.5) % 1 });
      } else {
        icon.getContext('2d')!.clearRect(0, 0, icon.width, icon.height);
      }
    },
  };
}
