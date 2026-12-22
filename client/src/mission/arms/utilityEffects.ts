// Confirmation is supplied by the controlled actor. Draw before damageFilm, hands and HUD.
import { portraitMood, type Condition } from '../../platform/portrait/portraitMood.ts';
import { C, clamp } from './painter.ts';
import type { Consumable } from './consumable.ts';
import type { Edges } from '../scene/screen.ts';

type Surface = OffscreenCanvasRenderingContext2D;
type View = { steady?: boolean; damageFlash?: number; outsideView?: boolean };
/** The simulation time of a successful grant, in seconds. */
export type UtilityConfirmation = { kind: Consumable['kind']; at: number };

export function drawUtilityEffect(
  ctx: Surface,
  edge: Edges,
  run: Condition,
  source: UtilityConfirmation | null,
  prefs: View = {},
) {
  if (!source || prefs.outsideView || run.dead || run.p.hp <= 0) return false;
  const age = run.t - source.at;
  const strength = clamp(prefs.damageFlash ?? 1);
  if (!(age > 0 && age < 0.68) || !strength) return false;
  if (source.kind === 'medkit') {
    // The portrait condition filters passive regeneration, an interrupted heal and zero gain.
    if (source.at !== run.repair || portraitMood(run) !== 'relief') return false;
    heal(ctx, edge, age, strength, !!prefs.steady);
  } else if (source.kind === 'ammoCrate') {
    refill(ctx, edge, age, strength, !!prefs.steady);
  } else return false;
  return true;
}

const mint = '#a2f8c4';

// Positions are fractions of the visible screen. Each small cross rises in stepped
// increments during a single wave. Keep the sight line and the upper-left vitals clear.
const flecks = [
  // x, y, width of one pixel cluster, onset, lift (logical pixels)
  [0.032, 0.45, 3, 0.04, 29],
  [0.078, 0.67, 2, 0.19, 20],
  [0.039, 0.8, 4, 0.08, 44],
  [0.141, 0.89, 3, 0.23, 29],
  [0.226, 0.96, 2, 0.09, 21],
  [0.313, 0.985, 2, 0.31, 20],
  [0.032, 0.975, 2, 0.28, 22],
  [0.079, 0.21, 2, 0.15, 18],
  [0.962, 0.29, 3, 0.13, 26],
  [0.939, 0.58, 2, 0.17, 28],
  [0.98, 0.68, 3, 0.01, 30],
  [0.9, 0.79, 3, 0.12, 37],
  [0.956, 0.915, 4, 0.24, 38],
  [0.82, 0.94, 2, 0.08, 23],
  [0.701, 0.98, 3, 0.2, 30],
  [0.885, 0.128, 2, 0.06, 17],
] as const;

function ease(x: number) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}

function heal(ctx: Surface, edge: Edges, age: number, strength: number, steady: boolean) {
  const t = age / 0.62;
  const { w, h } = edge;
  const level = (steady ? 0.37 : 1) * strength * ease(t / 0.19) * (1 - ease((t - 0.28) / 0.72));
  if (level <= 0) return;
  ctx.save();
  const base = ctx.globalAlpha * level;
  // Same normalized sight clearance as the mission's damage film.
  ctx.save();
  ctx.scale(w, h);
  const film = ctx.createRadialGradient(0.5, 0.5, 0.31, 0.5, 0.5, 0.71);
  film.addColorStop(0, '#0e654500');
  film.addColorStop(0.26, '#0e8b5e18');
  film.addColorStop(0.49, '#19b87f59');
  film.addColorStop(0.82, '#57dda6ac');
  film.addColorStop(1, '#bafcded9');
  ctx.globalAlpha = base;
  ctx.fillStyle = film;
  ctx.fillRect(0, 0, 1, 1);
  ctx.restore();
  if (!steady) {
    const frame = Math.floor(age * 24);
    for (const [u, v, k, delay, rise] of flecks) {
      const f = (frame / 15 - delay) / 0.65;
      if (f <= 0 || f >= 1) continue;
      const a = base * ease(f / 0.22) * (1 - ease((f - 0.48) / 0.52));
      const x = Math.round(w * u - k / 2);
      const y = Math.round(h * v - k / 2) - 2 * Math.round((rise * f * (2 - f)) / 2);
      ctx.globalAlpha = 0.34 * a;
      ctx.fillStyle = '#094736';
      ctx.fillRect(x - k - 1, y - 1, k * 3 + 2, k + 2);
      ctx.fillRect(x - 1, y - k - 1, k + 2, k * 3 + 2);
      ctx.globalAlpha = 0.92 * a;
      ctx.fillStyle = k > 2 ? C.ice : mint;
      ctx.fillRect(x - k, y, 3 * k, k);
      ctx.fillRect(x, y - k, k, 3 * k);
      ctx.globalAlpha = 0.52 * a;
      ctx.fillStyle = mint;
      ctx.fillRect(x + 3 * k, y + 5 * k, 2, 2);
    }
  }
  ctx.restore();
}

// R3's amber wash and cartridge glints. Keep the particles on the edges as the view widens.
function refill(ctx: Surface, edge: Edges, age: number, strength: number, steady: boolean) {
  const { w, h } = edge;
  const t = age / 0.68;
  const pulse = ctx.globalAlpha * strength * clamp(t / 0.17) * (1 - clamp((t - 0.25) / 0.75));
  ctx.save();
  ctx.globalAlpha = pulse * (steady ? 0.33 : 1);
  ctx.save();
  ctx.scale(w / 768, h / 432);
  const wash = ctx.createRadialGradient(384, 216, 202, 384, 216, 452);
  wash.addColorStop(0, 'rgba(214,130,34,0)');
  wash.addColorStop(0.56, 'rgba(255,163,33,.12)');
  wash.addColorStop(1, 'rgba(255,202,83,.7)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 768, 432);
  ctx.restore();
  if (!steady) {
    for (let j = 0; j < 18; j++) {
      const progress = clamp((t - ((j * 7) % 13) * 0.019) / 0.67);
      if (!progress || progress === 1) continue;
      const unit = 1 + ((j * 7) % 3);
      const x = j % 2 ? w - 38 - ((j * 57) % 155) : 17 + ((j * 79) % 146);
      const y = h - 12 - ((j * 37) % 212) - Math.round(progress * ((j % 3) * 8 + 22)) * 2;
      ctx.globalAlpha = pulse * (1 - progress * 0.7);
      cartridge(ctx, x + 1, y + 3, unit, '#774219');
      cartridge(ctx, x, y, unit, j % 2 ? '#ffcb69' : '#ffe9a8');
    }
  }
  ctx.restore();
}

function cartridge(ctx: Surface, x: number, y: number, unit: number, colour: string) {
  ctx.fillStyle = colour;
  ctx.fillRect(x + unit, y, unit, 2 * unit);
  ctx.fillRect(x, y + 2 * unit, 3 * unit, 4 * unit);
  ctx.fillRect(x, y + 7 * unit, 3 * unit, unit);
}
