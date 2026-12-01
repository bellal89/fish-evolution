import { type Habitats, PRESETS } from '../sim/conditions';
import { CONFIG } from '../sim/config';
import type { ColorGenes } from '../sim/traits';
import { rayAngle } from '../sim/senses';
import type { FishView, FoodView, PredatorSnap, Rock, SelectedFish, Snapshot } from '../protocol';
import { hash01, patternMarks } from './patterns';
import type { View } from './view';

/** Wall-clock seconds, only for decorative motion (sway, tail wiggle). */
type Time = number;

/** Fish are drawn a bit larger than their collision size so patterns are readable. */
const FISH_DRAW_SCALE = 1.35;
/** Drawn fish half-length per unit of size. */
const FISH_HL = 1.3;

function fishBodyColor(c: ColorGenes): string {
  return `hsl(${c.hue * 360}, ${20 + 70 * c.brightness}%, ${32 + 26 * c.brightness}%)`;
}

function fishPatternColor(c: ColorGenes): string {
  return `hsl(${c.hue2 * 360}, ${25 + 65 * c.brightness}%, ${22 + 40 * c.brightness}%)`;
}

/** Pattern marks of fish `id` in the current fill style, for a body of half-length hl and half-height hh. */
function fillMarks(ctx: CanvasRenderingContext2D, c: ColorGenes, id: number, hl: number, hh: number): void {
  for (const m of patternMarks(c, id, hl, hh)) {
    ctx.beginPath();
    if (m.kind === 'spot') ctx.arc(m.x, m.y, m.w, 0, Math.PI * 2);
    else ctx.rect(m.x - m.w, m.y - m.h, m.w * 2, m.h * 2);
    ctx.fill();
  }
}

/** The look of one habitat zone. */
type Look = Habitats['water'];

/** A tiny fish body with the pattern, for swatches and the top-pattern row. */
export function drawFishIcon(canvas: HTMLCanvasElement, c: ColorGenes): void {
  const ctx = canvas.getContext('2d')!;
  const { width: W, height: H } = canvas;
  ctx.clearRect(0, 0, W, H);
  const hl = W * 0.42, hh = H * 0.34;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.beginPath();
  ctx.ellipse(0, 0, hl, hh, 0, 0, Math.PI * 2);
  ctx.fillStyle = fishBodyColor(c);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = fishPatternColor(c);
  fillMarks(ctx, c, 1, hl, hh);
  ctx.restore();
}

export function drawAquarium(ctx: CanvasRenderingContext2D, scene: Snapshot, view: View, t: Time): void {
  const { tankW: W, tankH: H } = scene;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1820';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.offsetX, view.offsetY);

  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  const habitats = PRESETS[scene.conditions.preset].habitats;
  drawWater(ctx, W, H, t, habitats.water);
  drawSand(ctx, W, H, habitats.bottom);
  for (const r of scene.rocks) drawRock(ctx, r);
  drawThicket(ctx, W, H, t, habitats.algae);
  drawBubbles(ctx, W, H, t);
  for (const a of scene.food.algae) drawAlgae(ctx, a.x, a.y, a.biomass, t);
  drawParticles(ctx, scene);
  for (const b of scene.food.bodies) drawBody(ctx, b);
  for (const f of scene.fish) drawFish(ctx, f, t);
  for (const p of scene.predators) (p.kind === 'deep' ? drawDeepPredator : drawPredator)(ctx, p, t);
  if (scene.selected) drawSelection(ctx, scene, scene.selected);

  ctx.restore();
}

function drawWater(ctx: CanvasRenderingContext2D, W: number, H: number, t: Time, water: Look): void {
  const hue = water.hue * 360;
  /** Lightness scales with the zone's brightness relative to the default water. */
  const k = water.brightness / CONFIG.HABITATS.water.brightness;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `hsl(${hue - 8}, 55%, ${46 * k}%)`);
  g.addColorStop(0.5, `hsl(${hue}, 60%, ${29 * k}%)`);
  g.addColorStop(0.8, `hsl(${hue + 4}, 63%, ${17 * k}%)`);
  g.addColorStop(1, `hsl(${hue + 6}, 65%, ${9 * k}%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Faint static shafts of light from the surface; they only sway.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const x = (W * (i + 0.5)) / 6 + Math.sin(t * 0.15 + i * 1.7) * 30;
    const w = 50 + 30 * Math.sin(i * 2.3);
    const lg = ctx.createLinearGradient(0, 0, 0, H * 0.9);
    lg.addColorStop(0, 'rgba(200,240,255,0.08)');
    lg.addColorStop(1, 'rgba(200,240,255,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, 0);
    ctx.lineTo(x + w * 0.5, 0);
    ctx.lineTo(x + w * 0.8, H * 0.9);
    ctx.lineTo(x - w * 0.8, H * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // The water darkens toward the left wall, as the light does.
  const shade = ctx.createLinearGradient(0, 0, W, 0);
  shade.addColorStop(0, `rgba(0,0,0,${CONFIG.LIGHT_SIDE_FADE})`);
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
}

function drawSand(ctx: CanvasRenderingContext2D, W: number, H: number, bottom: Look): void {
  const top = H - CONFIG.SAND_H;
  const hue = bottom.hue * 360;
  const g = ctx.createLinearGradient(0, top - 10, 0, H);
  g.addColorStop(0, `hsl(${hue}, 35%, 52%)`);
  g.addColorStop(1, `hsl(${hue - 4}, 30%, 30%)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) {
    ctx.lineTo(x, top + Math.sin(x * 0.012) * 6 + Math.sin(x * 0.037) * 3);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  if (bottom.texture === 'stripes') {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = `hsla(${bottom.hue2 * 360}, 40%, 40%, 0.22)`;
    for (let x = 0; x < W; x += 24) ctx.fillRect(x, top - 10, 9, CONFIG.SAND_H + 10);
    ctx.restore();
  }
}

function drawRock(ctx: CanvasRenderingContext2D, r: Rock): void {
  // The outer circle must contain the inner one, or the canvas paints a cone and leaves gaps.
  const g = ctx.createRadialGradient(r.x - r.rx * 0.3, r.y - r.ry * 0.8, r.rx * 0.1, r.x, r.y, Math.max(r.rx, r.ry) * 1.2);
  g.addColorStop(0, '#9aa3a8');
  g.addColorStop(1, '#3f474c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(r.x, r.y, r.rx, r.ry, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
}

function drawAlgae(ctx: CanvasRenderingContext2D, x: number, y: number, biomass: number, t: Time): void {
  const h = 14 + 70 * biomass;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const bx = x + (i - 1) * 5;
    const sway = Math.sin(t * 0.8 + x * 0.05 + i) * h * 0.25;
    ctx.strokeStyle = `hsl(${105 + i * 12}, ${45 + 30 * biomass}%, ${22 + 18 * biomass}%)`;
    ctx.lineWidth = 3.5 - i * 0.6;
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx - sway * 0.5, y - h * 0.5, bx + sway, y - h * (0.8 + 0.1 * i));
    ctx.stroke();
  }
}

const STALK_COUNT = 40;
/** Line segments per stalk; enough for its waves to look smooth. */
const STALK_SEGMENTS = 18;
/** Stalk x as a fraction of the zone width, tip y as a fraction of the tank height, wave shape, which of the two greens, and its leaves. */
const STALKS = Array.from({ length: STALK_COUNT }, (_, i) => ({
  fx: (i + hash01(i, 0)) / STALK_COUNT,
  top: 0.02 * hash01(i, 1),
  phase: hash01(i, 2) * Math.PI * 2,
  mix: hash01(i, 3),
  /** Full waves from the sand to the tip. */
  waves: 1.5 + 1.5 * hash01(i, 4),
  amp: 6 + 6 * hash01(i, 5),
  /** Leaves: how far up the stalk, which side, and how long. */
  leaves: Array.from({ length: 1 + Math.floor(3 * hash01(i, 6)) }, (_, k) => ({
    u: 0.2 + 0.7 * hash01(i * 8 + k, 7),
    side: k % 2 === 0 ? 1 : -1,
    len: 12 + 8 * hash01(i * 8 + k, 8),
  })),
}));

const VENT_COUNT = 9;
const BUBBLES_PER_VENT = 18;
const VENTS = Array.from({ length: VENT_COUNT }, (_, v) => ({
  fx: (v + 0.2 + 0.6 * hash01(v, 10)) / VENT_COUNT,
  speed: 14 + 10 * hash01(v, 11),
  /** Each bubble's own speed, start, size and wobble, so they leave the vent in a loose stream. */
  bubbles: Array.from({ length: BUBBLES_PER_VENT }, (_, b) => {
    const k = v * 32 + b;
    return {
      speed: 0.75 + 0.5 * hash01(k, 12),
      phase: (b + hash01(k, 14)) / BUBBLES_PER_VENT,
      r: 2.5 + 3.5 * hash01(k, 13),
      /** Slow sideways drift over the whole rise, in px. */
      drift: (hash01(k, 15) - 0.5) * 50,
      amp1: 3 + 6 * hash01(k, 16),
      freq1: 0.02 + 0.03 * hash01(k, 17),
      amp2: 1 + 3 * hash01(k, 18),
      freq2: 0.08 + 0.08 * hash01(k, 19),
      seed: hash01(k, 20) * Math.PI * 2,
    };
  }),
}));

/** Dense weed along the left wall: a green tint and dark wavy stalks with a few leaves, reaching up to the surface. */
function drawThicket(ctx: CanvasRenderingContext2D, W: number, H: number, t: Time, algae: Look): void {
  const zoneW = W * CONFIG.ALGAE_ZONE_FRAC;
  const base = H - CONFIG.SAND_H + 4;
  const { hue, hue2 } = algae;
  ctx.save();
  const tint = ctx.createLinearGradient(0, 0, zoneW, 0);
  tint.addColorStop(0, `hsla(${hue * 360}, 60%, 30%, 0.22)`);
  tint.addColorStop(1, `hsla(${hue * 360}, 60%, 30%, 0)`);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, zoneW, H);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.5;
  for (const s of STALKS) {
    const x0 = s.fx * zoneW;
    const topY = H * s.top;
    const sway = Math.sin(t * 0.8 + s.phase) * 14;
    // The wave travels up the stalk; the root stays put and the tip moves most.
    const at = (u: number): [number, number] => [
      x0 + s.amp * Math.sqrt(u) * Math.sin(u * s.waves * Math.PI * 2 + s.phase - t * 1.1) + sway * u * u,
      base + (topY - base) * u,
    ];
    const h = (s.mix < 0.5 ? hue : hue2) * 360;
    ctx.strokeStyle = `hsl(${h}, 45%, 17%)`;
    ctx.beginPath();
    for (let k = 0; k <= STALK_SEGMENTS; k++) {
      const [x, y] = at(k / STALK_SEGMENTS);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = `hsl(${h}, 42%, 24%)`;
    for (const leaf of s.leaves) {
      const [x, y] = at(leaf.u);
      const [nx, ny] = at(leaf.u + 0.02);
      const stem = Math.atan2(ny - y, nx - x);
      const flutter = Math.sin(t * 1.3 + s.phase + leaf.u * 9) * 0.2;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(stem + leaf.side * (0.9 + flutter));
      ctx.beginPath();
      ctx.ellipse(leaf.len * 0.5, 0, leaf.len * 0.5, leaf.len * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Bands the bubble tint is drawn in, so it fades with depth like the water does. */
const BUBBLE_TINT_BANDS = 30;

/** Bubble vents on the sand along the right wall: a pale tint fading with depth and bubbles wobbling up to the surface. */
function drawBubbles(ctx: CanvasRenderingContext2D, W: number, H: number, t: Time): void {
  const zoneX = W * (1 - CONFIG.BUBBLE_ZONE_FRAC);
  const zoneW = W - zoneX;
  const base = H - CONFIG.SAND_H;
  const bandH = H / BUBBLE_TINT_BANDS;
  const tint = ctx.createLinearGradient(zoneX, 0, W, 0);
  tint.addColorStop(0, 'rgba(210,240,255,0)');
  tint.addColorStop(1, 'rgba(210,240,255,0.17)');
  ctx.save();
  ctx.fillStyle = tint;
  for (let i = 0; i < BUBBLE_TINT_BANDS; i++) {
    ctx.globalAlpha = 1 - 0.85 * (i + 0.5) / BUBBLE_TINT_BANDS;
    ctx.fillRect(zoneX, i * bandH, zoneW, bandH);
  }
  ctx.globalAlpha = 1;

  ctx.lineWidth = 1;
  for (const vent of VENTS) {
    const vx = zoneX + vent.fx * zoneW;
    for (const b of vent.bubbles) {
      const rise = (t * vent.speed * b.speed + b.phase * base) % base;
      const u = rise / base;
      const x = vx + b.drift * u
        + b.amp1 * Math.sin(rise * b.freq1 + b.seed)
        + b.amp2 * Math.sin(rise * b.freq2 + t * 2 + b.seed * 3);
      const y = base - rise;
      const r = b.r * (1 + 0.3 * u);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(225,245,255,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(225,245,255,0.7)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.35, Math.max(0.6, r * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, scene: Snapshot): void {
  ctx.fillStyle = 'rgba(170,255,160,0.75)';
  for (const p of scene.food.plankton) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(105,78,45,0.85)';
  for (const w of scene.food.waste) {
    ctx.beginPath();
    ctx.ellipse(w.x, w.y, 1.5 + Math.sqrt(w.amount) * 1.1, 1.1 + Math.sqrt(w.amount) * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of scene.food.eggs) {
    ctx.fillStyle = 'rgba(255,228,170,0.8)';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(60,40,20,0.8)';
    ctx.beginPath();
    ctx.arc(e.x + 0.8, e.y - 0.6, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Body outline in local coordinates: head at +hl, tail joint at -hl. */
function bodyPath(ctx: CanvasRenderingContext2D, hl: number, hh: number): void {
  ctx.beginPath();
  ctx.moveTo(hl, 0);
  ctx.bezierCurveTo(hl * 0.8, -hh * 1.1, -hl * 0.6, -hh * 1.05, -hl, -hh * 0.15);
  ctx.lineTo(-hl, hh * 0.15);
  ctx.bezierCurveTo(-hl * 0.6, hh * 1.05, hl * 0.8, hh * 1.1, hl, 0);
  ctx.closePath();
}

/** Rotate into the fish frame, keeping the back up when swimming left. */
function enterFrame(ctx: CanvasRenderingContext2D, x: number, y: number, heading: number): void {
  ctx.translate(x, y);
  ctx.rotate(heading);
  if (Math.cos(heading) < 0) ctx.scale(1, -1);
}

/** A dead fish: a gray silhouette, belly up, level, that fades as it dissolves. */
function drawBody(ctx: CanvasRenderingContext2D, b: FoodView['bodies'][number]): void {
  const s = b.size * FISH_DRAW_SCALE;
  const hl = s * 1.3;
  const hh = s * 0.6;
  ctx.save();
  ctx.globalAlpha = b.fade;
  // Lie level, facing the side the fish faced.
  enterFrame(ctx, b.x, b.y, Math.cos(b.heading) < 0 ? Math.PI : 0);
  ctx.scale(1, -1);
  ctx.fillStyle = '#9a9ea3';
  ctx.beginPath();
  ctx.moveTo(-hl + 2, 0);
  ctx.lineTo(-hl - s * 0.7, -s * 0.45);
  ctx.lineTo(-hl - s * 0.5, 0);
  ctx.lineTo(-hl - s * 0.7, s * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hl * 0.25, -hh * 0.9);
  ctx.quadraticCurveTo(-hl * 0.2, -hh * 1.5, -hl * 0.6, -hh * 0.75);
  ctx.closePath();
  ctx.fill();
  bodyPath(ctx, hl, hh);
  ctx.fill();
  ctx.strokeStyle = '#4a4d51';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = '#33363a';
  ctx.beginPath();
  ctx.arc(hl * 0.6, -hh * 0.2, hh * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFish(ctx: CanvasRenderingContext2D, f: FishView, t: Time): void {
  const c = f.color;
  const s = f.size * FISH_DRAW_SCALE;
  const hl = s * FISH_HL;
  const hh = hl * f.depth;
  const body = fishBodyColor(c);
  const accent = c.pattern === 'solid' ? body : fishPatternColor(c);
  const fin = f.sex === 'M' ? accent : body;
  const wiggle = Math.sin(t * 9 + f.id) * 0.25;

  ctx.save();
  enterFrame(ctx, f.x, f.y, f.heading);

  // Tail: males get a fan tail in the accent color (guppy-like) as long as their fins, females a small fork.
  ctx.save();
  ctx.translate(-hl, 0);
  ctx.rotate(wiggle);
  ctx.fillStyle = fin;
  ctx.globalAlpha = f.sex === 'M' ? 0.9 : 1;
  ctx.beginPath();
  if (f.sex === 'M') {
    const k = 0.4 + 0.9 * f.finLength;
    const L = s * 1.1 * k, S = s * 0.8 * k;
    ctx.moveTo(2, 0);
    ctx.quadraticCurveTo(-L * 0.4, -S * 1.1, -L, -S);
    ctx.quadraticCurveTo(-L * 1.1, 0, -L, S);
    ctx.quadraticCurveTo(-L * 0.4, S * 1.1, 2, 0);
  } else {
    const L = s * 0.8, S = s * 0.5;
    ctx.moveTo(2, 0);
    ctx.lineTo(-L, -S);
    ctx.lineTo(-L * 0.7, 0);
    ctx.lineTo(-L, S);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Dorsal fin.
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(hl * 0.25, -hh * 0.9);
  ctx.quadraticCurveTo(-hl * 0.2, -hh * (f.sex === 'M' ? 1.2 + f.finLength : 1.5), -hl * 0.6, -hh * 0.75);
  ctx.closePath();
  ctx.fill();

  // Body with pattern clipped inside.
  bodyPath(ctx, hl, hh);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  bodyPath(ctx, hl, hh);
  ctx.clip();
  ctx.fillStyle = accent;
  fillMarks(ctx, c, f.id, hl, hh);
  // Soft belly highlight for volume.
  const g = ctx.createLinearGradient(0, -hh, 0, hh);
  g.addColorStop(0, 'rgba(0,0,0,0.18)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(-hl, -hh * 1.2, hl * 2, hh * 2.4);
  ctx.restore();

  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 0.8;
  bodyPath(ctx, hl, hh);
  ctx.stroke();

  // Eye.
  ctx.fillStyle = '#f4f4f0';
  ctx.beginPath();
  ctx.arc(hl * 0.58, -hh * 0.2, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(hl * 0.62, -hh * 0.2, s * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Drawn half-length and half-height of a predator; the height is on the fish scale, so a fish that looks taller is too tall to swallow. */
function predatorShape(p: PredatorSnap): { hl: number; hh: number } {
  return { hl: p.size * 1.5, hh: p.size * CONFIG.PRED_DEPTH * FISH_DRAW_SCALE * FISH_HL };
}

function drawPredator(ctx: CanvasRenderingContext2D, p: PredatorSnap, t: Time): void {
  const { hl, hh } = predatorShape(p);
  const wiggle = Math.sin(t * (p.state === 'strike' ? 14 : 5)) * 0.2;

  ctx.save();
  enterFrame(ctx, p.x, p.y, p.heading);

  // Tail.
  ctx.save();
  ctx.translate(-hl, 0);
  ctx.rotate(wiggle);
  ctx.fillStyle = '#2c3a42';
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(-p.size * 0.9, -p.size * 0.75);
  ctx.lineTo(-p.size * 0.55, 0);
  ctx.lineTo(-p.size * 0.9, p.size * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Spiky dorsal fin.
  ctx.fillStyle = '#26333a';
  ctx.beginPath();
  ctx.moveTo(hl * 0.3, -hh * 0.85);
  for (let i = 0; i < 5; i++) {
    const x = hl * 0.3 - (i + 0.5) * hl * 0.2;
    ctx.lineTo(x, -hh * (1.7 - i * 0.12));
    ctx.lineTo(x - hl * 0.1, -hh * 0.9);
  }
  ctx.closePath();
  ctx.fill();

  // Body: dark back, pale belly.
  bodyPath(ctx, hl, hh);
  const g = ctx.createLinearGradient(0, -hh, 0, hh);
  g.addColorStop(0, '#33444d');
  g.addColorStop(0.55, '#5d6f76');
  g.addColorStop(1, '#b9c3bd');
  ctx.fillStyle = g;
  ctx.fill();
  if (p.state === 'strike') {
    ctx.fillStyle = 'rgba(220,40,30,0.4)';
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Jaw and teeth.
  ctx.strokeStyle = '#1b2327';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(hl, hh * 0.05);
  ctx.lineTo(hl * 0.55, hh * 0.3);
  ctx.stroke();
  ctx.fillStyle = '#f2f2ea';
  for (let i = 0; i < 4; i++) {
    const x = hl * (0.95 - i * 0.1);
    const y = hh * (0.08 + i * 0.055);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - hl * 0.04, y + hh * 0.14);
    ctx.lineTo(x - hl * 0.08, y);
    ctx.closePath();
    ctx.fill();
  }

  // Eye: red while striking.
  ctx.fillStyle = p.state === 'strike' ? '#ff4a3a' : '#e8c060';
  ctx.beginPath();
  ctx.arc(hl * 0.62, -hh * 0.3, hh * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(hl * 0.65, -hh * 0.3, hh * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Deep predator's coat: the sand's own hue and saturation, with gray-brown rock-like spots laid out for a body of half-length and half-height 1. */
const SAND_HUE = CONFIG.HABITATS.bottom.hue * 360;
const DEEP_BODY = `hsl(${SAND_HUE}, 35%, 47%)`;
const DEEP_FIN = `hsl(${SAND_HUE - 4}, 30%, 36%)`;
const DEEP_SPOT_COLORS = ['#5f5a52', '#7d786e'];
const DEEP_SPOTS = patternMarks(CONFIG.DEEP_COAT, 1, 1, 1);
/** The deep predator lies lower than the shallow one. */
const DEEP_FLAT = 0.8;

/** A deep predator's body: a wide head that tapers to a low tail, the belly flat on the sand. */
function deepBodyPath(ctx: CanvasRenderingContext2D, hl: number, hh: number): void {
  ctx.beginPath();
  ctx.moveTo(hl, -hh * 0.2);
  ctx.bezierCurveTo(hl * 0.85, -hh * 1.05, hl * 0.1, -hh * 1.1, -hl * 0.3, -hh * 0.5);
  ctx.quadraticCurveTo(-hl * 0.75, -hh * 0.05, -hl, hh * 0.45);
  ctx.lineTo(-hl, hh * 0.85);
  ctx.lineTo(hl * 0.7, hh);
  ctx.quadraticCurveTo(hl * 1.02, hh * 0.85, hl * 1.04, hh * 0.45);
  ctx.closePath();
}

/** The deep predator: flat, wide-headed, with a big mouth, in sand colors with darker spots, lying on the sand. */
function drawDeepPredator(ctx: CanvasRenderingContext2D, p: PredatorSnap, t: Time): void {
  const shape = predatorShape(p);
  const hl = shape.hl, hh = shape.hh * DEEP_FLAT;
  const wiggle = Math.sin(t * (p.state === 'strike' ? 14 : 2)) * (p.state === 'lurk' ? 0.05 : 0.2);

  ctx.save();
  // The belly rests on the sand: the drawn body ends where its body radius does.
  enterFrame(ctx, p.x, p.y + p.size - hh, p.heading);

  // Low tail.
  ctx.save();
  ctx.translate(-hl, hh * 0.65);
  ctx.rotate(wiggle);
  ctx.fillStyle = DEEP_FIN;
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.lineTo(-p.size * 0.7, -p.size * 0.5);
  ctx.lineTo(-p.size * 0.5, 0);
  ctx.lineTo(-p.size * 0.7, p.size * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Body with spots clipped inside and a darker back.
  deepBodyPath(ctx, hl, hh);
  ctx.fillStyle = DEEP_BODY;
  ctx.fill();
  ctx.save();
  ctx.clip();
  DEEP_SPOTS.forEach((m, i) => {
    ctx.fillStyle = DEEP_SPOT_COLORS[i % DEEP_SPOT_COLORS.length];
    ctx.beginPath();
    ctx.arc(m.x * hl, m.y * hh, m.w * hh, 0, Math.PI * 2);
    ctx.fill();
  });
  const g = ctx.createLinearGradient(0, -hh, 0, hh);
  g.addColorStop(0, 'rgba(0,0,0,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(-hl, -hh * 1.2, hl * 2.1, hh * 2.4);
  if (p.state === 'strike') {
    ctx.fillStyle = 'rgba(220,40,30,0.4)';
    ctx.fillRect(-hl, -hh * 1.2, hl * 2.1, hh * 2.4);
  }
  ctx.restore();
  deepBodyPath(ctx, hl, hh);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Pectoral fin spread on the sand.
  ctx.fillStyle = DEEP_FIN;
  ctx.beginPath();
  ctx.moveTo(hl * 0.35, hh * 0.55);
  ctx.quadraticCurveTo(hl * 0.05, hh * 1.15, -hl * 0.25, hh * 0.95);
  ctx.closePath();
  ctx.fill();

  // Big mouth: a dark gape with teeth along the upper jaw.
  ctx.fillStyle = '#2a1c14';
  ctx.beginPath();
  ctx.moveTo(hl, -hh * 0.2);
  ctx.lineTo(hl * 0.55, hh * 0.2);
  ctx.lineTo(hl * 1.04, hh * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ece6d4';
  for (let i = 0; i < 4; i++) {
    const k = (i + 0.5) / 4;
    const x = hl * (1 - 0.45 * k), y = hh * (-0.2 + 0.4 * k);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - hl * 0.03, y + hh * 0.16);
    ctx.lineTo(x - hl * 0.07, y + hh * 0.04);
    ctx.closePath();
    ctx.fill();
  }

  // Eye on top of the head: red while striking.
  ctx.fillStyle = p.state === 'strike' ? '#ff4a3a' : '#c8a050';
  ctx.beginPath();
  ctx.arc(hl * 0.5, -hh * 0.7, hh * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(hl * 0.52, -hh * 0.7, hh * 0.07, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Vision rays and a ring around the selected fish. */
function drawSelection(ctx: CanvasRenderingContext2D, scene: Snapshot, sel: SelectedFish): void {
  const f = scene.fish.find(x => x.id === sel.id)!;
  const { viewAngle, viewRange } = sel.traits;
  ctx.save();
  ctx.lineWidth = 1.5;
  for (let i = 0; i < CONFIG.RAY_COUNT; i++) {
    const a = rayAngle(f.heading, viewAngle, i);
    const hit = Math.max(...sel.inputs.slice(3 * i, 3 * i + 3));
    ctx.strokeStyle = `rgba(255,255,255,${0.15 + 0.7 * hit})`;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x + Math.cos(a) * viewRange, f.y + Math.sin(a) * viewRange);
    ctx.stroke();
  }
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(f.x, f.y, f.size * FISH_DRAW_SCALE * 2.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
