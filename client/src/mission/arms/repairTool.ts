// Repair Drill R7. The room supplies the held action, its target and authorization for this actor.
// The motor clock moves the art only. It never grants condition or infers a hit from the reticle.
import { supplyTier } from '../../platform/supplyGrades.ts';
import type { Edges } from '../scene/screen.ts';
import { clamp, ease, mix } from '../scene/shared.ts';
import { fieldOffset } from './consumable.ts';
import type { WeaponState } from './guns.ts';
import { gripPin } from './handgunKick.ts';

export interface RepairTarget {
  readonly mechanical: boolean;
  readonly category: string;
  readonly hp: number;
  readonly max: number;
}

export interface RepairView {
  readonly grade: number;
  readonly target: RepairTarget | null;
  readonly approved: boolean;
  readonly advance: number;
  readonly rest: number;
  readonly spin: number;
  readonly braced: number;
  /** Seconds since it was taken in the hand, while it is there. */
  readonly up?: number;
}

export interface RepairArt {
  readonly tool: ImageBitmap;
  readonly grip: ImageBitmap;
}

const ramp = 0.35;
/** Seconds it takes to come up into the hand, as the rules have it (`repairs.rs`), and from how many texels below. */
const raises = 0.3;
const below = 62;

export function repairIdle(grade: number): RepairView {
  return { grade, target: null, approved: false, advance: 0, rest: 1, spin: 0, braced: 0 };
}

export function repairable(target: RepairTarget | null): boolean {
  return (
    target?.mechanical === true &&
    (target.category === 'vehicle' || target.category === 'ordnance') &&
    Number.isFinite(target.hp) &&
    Number.isFinite(target.max) &&
    target.hp > 0 &&
    target.hp < target.max
  );
}

/** Step once per simulation update, in seconds. Releasing the trigger cuts contact before the spindle coasts. */
export function repairMotion(s: RepairView, approved: boolean, target: RepairTarget | null, dt: number): RepairView {
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  if (!approved || !repairable(target)) {
    const rest = (s.approved ? 0 : s.rest) + step;
    const spin = s.spin + step * 2.52 * clamp(1 - rest / 0.36) ** 2;
    return { grade: s.grade, target, approved: false, advance: 0, rest, spin, braced: clamp(s.braced - step / 0.3) };
  }
  const advance = s.advance + step;
  const spin = s.spin + step * (0.35 + 2.17 * ease(advance / 0.33));
  return { grade: s.grade, target, approved: true, advance, rest: 0, spin, braced: clamp(s.braced + step / ramp) };
}

export function repairContact(view: RepairView): boolean {
  return view.approved && repairable(view.target) && view.advance >= ramp - 1e-8;
}

function glow(ctx: OffscreenCanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function scatter(n: number) {
  const v = Math.sin(n * 73.297 + 412.73) * 43273.28;
  return v - Math.floor(v);
}

/** R7's hot chips, in texels relative to the cutter. Sample from simulation time so repeat draws agree. */
function sparks(ctx: OffscreenCanvasRenderingContext2D, t: number, age: number) {
  function speck(x: number, y: number, w: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(2 * x) / 2, Math.round(2 * y) / 2, w, w);
  }
  for (let i = 0; i < 16; i++) {
    const life = 0.18 + 0.29 * scatter(i + 0.5);
    const ts = t / life + scatter(i);
    const a = (ts - Math.floor(ts)) * life;
    if (a > age) continue;
    const id = i * 313 + Math.floor(ts);
    const dir = scatter(id + 0.2) * 2.8 + 1.74;
    const vx = Math.cos(dir) * (28 + 48 * scatter(id + 0.1));
    const vy = Math.sin(dir) * (19 + 43 * scatter(id + 0.5)) - 6;
    const v = a / life,
      x = vx * a,
      y = vy * a + 68 * a * a;
    ctx.globalAlpha = Math.min(1, 2 * (1 - v));
    if (i % 3 !== 0) {
      for (let j = 3; j >= 1; j--) speck(x - vx * 0.009 * j, y - (vy + 136 * a) * 0.009 * j, 0.5, '#d67938');
    }
    speck(x, y, i % 3 === 0 ? 0.5 : 1, v < 0.34 ? '#fff6c3' : v < 0.74 ? '#ffb654' : '#d67c43');
  }
  ctx.globalAlpha = 1;
  speck(-0.5, -0.5, 1.5, '#fff6ce');
}

/** Pass the controlled actor's hand row from getTone, including row six for the bionic grip. */
export function drawRepairTool(
  ctx: OffscreenCanvasRenderingContext2D,
  e: Edges,
  s: WeaponState,
  art: RepairArt,
  view: RepairView,
  tone: number,
): void {
  if (s.motion?.kind === 'mantle' || s.motion?.kind === 'climb') return;
  const b = ease(view.braced),
    lift = 1 - b;
  const [u, v] = fieldOffset(s);
  const x = Math.round((12 + u) * lift);
  const rise = view.up === undefined ? 0 : 1 - ease(view.up / raises);
  const y = Math.round((15 + v + below * rise) * lift + Math.sin(Math.PI * b) * 2);
  const pitch = (b * 7 * Math.PI) / 180;
  const size = 1 - b * 0.075;
  const w = Math.round(80 * size),
    h = Math.round(76 * size);
  const frame = Math.floor((view.spin % 1) * 18);
  const row = Math.floor(frame / 6) + 3 * supplyTier(view.grade);
  const reached = repairContact(view);
  const t = s.time ?? view.advance;
  // On a taller display, move from the firearm's bottom edge to the centre ray without detaching the grip.
  const unit = mix(4, e.h / 108, b);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(384 + e.x, mix(e.h - 216, 216 + e.y, b));
  ctx.scale(unit, unit);
  ctx.translate(x, y);
  if (view.braced > 0 && view.target) {
    ctx.save();
    ctx.globalAlpha = 0.52 * view.braced;
    ctx.rotate(pitch);
    for (let j = 0; j < 7; j++) glow(ctx, (j * 29) / 13, (j * 34) / 13, 2 + j * 1.35, 'rgba(0,0,0,.65)');
    ctx.restore();
  }
  if (reached) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 0, 18 + (s.steady ? 0 : Math.sin(30 * t) * 1.5), 'rgba(70,134,149,.38)');
    glow(ctx, 0, 0, 6, 'rgba(218,173,89,.47)');
    ctx.restore();
  }
  // The bit is centred on grid cell (0, 1). Both sprites turn about that same point.
  ctx.save();
  ctx.rotate(pitch);
  ctx.drawImage(art.tool, (frame % 6) * 160, row * 152, 160, 152, (-0.5 * w) / 80, (-1.5 * h) / 76, w, h);
  ctx.save();
  ctx.scale(w / 80, h / 76);
  ctx.translate(26.25, 44.25);
  ctx.rotate(0.115);
  ctx.scale(1.1, 1.1);
  ctx.drawImage(art.grip, 0, 38 * tone, 71, 38, 100 - gripPin.x, 78 - gripPin.y, 71, 38);
  ctx.restore();
  if (reached) {
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, (28.63 * w) / 80, (18.64 * h) / 76, 6, 'rgba(56,205,201,.38)');
  }
  ctx.restore();
  if (reached) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 0, 5.5, 'rgba(242,188,95,.76)');
    ctx.restore();
    if (!s.steady) sparks(ctx, t, view.advance - ramp);
  }
  ctx.restore();
}
