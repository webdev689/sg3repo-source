// A Keel bay fitted out as a target lane. Paint the static backdrop once
// using the Keel Yard's steel deck, bulkheads, grating and caution rails.
import { wrapMap, newCanvas, paper } from '../keel/ink.ts';
import { createYard } from '../keel/yard.ts';
import type { LatticeBank } from '../hostiles/lattice.ts';
import { Hostiles } from '../hostiles/hostiles.ts';
import { enemySize } from '../scene/shared.ts';
import { scopeZoom } from './firearms.ts';
import { ironView, recoilPixels, type Pulse } from './kick.ts';
import { sightFov } from './sightFov.ts';
import { arrivalOf, impactLight, impactSparks, lookOf, type Look } from './shotProjection.ts';
import { ignition, muzzle } from './pose.ts';
import type { WeaponState } from './guns.ts';

type Context = OffscreenCanvasRenderingContext2D;
function beam(ctx: Context, x: number, y: number, endX: number, endY: number, weight: number, colour: string) {
  ctx.lineWidth = weight;
  ctx.strokeStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
}

function light(ctx: Context, x: number, y: number, radius: number, colour: string, opacity: number) {
  const aura = ctx.createRadialGradient(x, y, 0, x, y, radius);
  aura.addColorStop(0, colour);
  aura.addColorStop(1, colour + '00');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = aura;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

let backdrop: OffscreenCanvas | undefined;
function lane() {
  const yard = createYard();
  const panel = (key: string) => {
    const { base, w, h } = yard.tile(key);
    return wrapMap(base, w, h);
  };
  const wall = panel('wall'),
    rail = panel('rail'),
    deck = panel('deck'),
    grate = panel('grate');
  const ctx = paper(newCanvas(432, 256));
  ctx.imageSmoothingEnabled = false;
  ctx.translate(216, 128);
  ctx.fillStyle = '#0a1319';
  ctx.fillRect(-216, -128, 432, 256);
  // Project the floor onto a plane with its vanishing point at sight level.
  for (let y = 36; y < 128; y++) {
    const size = Math.round(y * 3.2);
    const sample = Math.floor(16700 / y) % 256;
    for (let x = -size * 2.5; x < 216; x += size) ctx.drawImage(deck, 0, sample, 256, 1, Math.round(x), y, size, 1);
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.drawImage(wall, 0, -117, 156, 156);
    ctx.drawImage(grate, 153, -117, 66, 156);
    ctx.drawImage(rail, 0, 0, 64, 16, 98, 30, 48, 10);
    ctx.drawImage(rail, 0, 0, 64, 16, 179, 30, 48, 10);
    ctx.drawImage(wall, 0, 62, 155, 90, 0, -35, 96, 71);
    ctx.fillStyle = '#131d23';
    ctx.fillRect(1, -51, 85, 87);
    ctx.drawImage(grate, 2, -50, 82, 84);
    ctx.drawImage(rail, 0, 0, 64, 16, 3, 29, 81, 8);
    ctx.fillStyle = '#09171f6f';
    ctx.fillRect(1, -51, 85, 87);
    for (const x of [87, 147, 167]) {
      ctx.fillStyle = '#10161b';
      ctx.fillRect(x, -129, 14, 170);
      ctx.fillStyle = '#39464b';
      ctx.fillRect(x + 2, -126, 6, 164);
      ctx.fillStyle = '#1b242d';
      ctx.fillRect(x + 3, -125, 4, 160);
    }
    for (const x of [128, 132, 139, 152]) beam(ctx, x, 39, x * 3.15, 128, x === 132 ? 4 : 1, '#0a121a');
    // Flush cable tracks from the bay doors to the shooter's mark.
    for (const x of [30, 32, 39, 41]) beam(ctx, x, 38, x * 3.37, 128, x === 32 ? 2 : 1, '#08141d');
    ctx.restore();
  }
  ctx.fillStyle = '#0e1d29ac';
  ctx.fillRect(-216, -128, 432, 256);
  ctx.fillStyle = '#070e17a0';
  ctx.fillRect(-216, -128, 432, 47);
  const shade = ctx.createRadialGradient(0, 0, 20, 0, 0, 238);
  shade.addColorStop(0, '#558fa436');
  shade.addColorStop(1, '#00040bdf');
  ctx.fillStyle = shade;
  ctx.fillRect(-216, -128, 432, 256);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    // Suspended practicals and embedded guide lamps.
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#02070c';
      ctx.fillRect(8 + 18 * i, -57, 18, 7);
      ctx.fillStyle = '#bcdfde';
      ctx.fillRect(9 + 18 * i, -56, 16, 4);
      light(ctx, 16 + 18 * i, -53, 24, '#96dbe4', 0.28);
    }
    for (const x of [103, 179]) {
      ctx.fillStyle = '#161e27';
      ctx.fillRect(x, -81, 6, 103);
      ctx.fillStyle = '#9bbec9';
      ctx.fillRect(x + 2, -71, 2, 44);
      light(ctx, x, -46, 35, '#77a9ca', 0.24);
      ctx.fillStyle = '#c07647';
      ctx.fillRect(x + 2, 0, 2, 14);
      light(ctx, x, 10, 16, '#e8823a', 0.32);
    }
    for (let y = 55; y < 122; y += 21) {
      beam(ctx, 0.9 * y, y, 0.9 * y + 5, y + 6, 1.5, '#f2b06a');
      light(ctx, 0.9 * y, y, 11, '#fe693a', 0.13);
    }
    ctx.restore();
  }
  return ctx.canvas;
}

// The lane was painted at 380 pixels per metre one metre from the eye.
// Only the world and its contacts change scale. Recoil stays in screen pixels.
const lens = 380;
const open = Math.tan(sightFov(0, 1) / 2);
export function rangeScale(aim: number, zoom: number) {
  return open / Math.tan(sightFov(aim, zoom) / 2);
}

function target(
  bank: LatticeBank,
  ctx: Context,
  shots: readonly Pulse[],
  look: Look,
  t: number,
  phase: number,
  steady: boolean,
) {
  const shot = shots.findLast((a) => t >= a.born + arrivalOf(a));
  const hit = shot ? t - shot.born - arrivalOf(shot) : 99;
  const moving = hit < 0.16 && !steady;
  // Three complete 1.6s idle cycles keep the original Husk's stance
  // continuous when the clip rolls back to the first frame.
  const picture = bank.frame(moving ? 'hit' : 'idle', moving ? hit : steady ? 0 : phase * 4.8, 0, 0);
  const mark = shots[0]!;
  const unit = lens / mark.distance;
  const h = Math.round(enemySize.husk * unit),
    w = Math.round(h * Hostiles.aspect['husk']!);
  const base = Math.round(216 + mark.y * unit);
  const col = look.color;
  ctx.save();
  ctx.translate(384, base);
  ctx.scale(unit / 95, unit / 95);
  const pad = (offset: number, radius: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(0, offset, radius, radius * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  // The distant plate stands on a plinth set against the back wall.
  if (base < 288) {
    pad(60, 104, '#070e12');
    ctx.fillStyle = '#101a22';
    ctx.fillRect(-90, 0, 180, 60);
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#34434a';
      ctx.fillRect(72 * side - 5, 0, 10, 58);
      ctx.fillStyle = col;
      ctx.fillRect(72 * side - 2, 25, 4, 26);
    }
  }
  pad(8, 97, '#080e15');
  pad(2, 96, '#394853');
  pad(1, 91, '#141e26');
  pad(0, 82, col);
  pad(0, 72, '#171c23');
  pad(-1, 45, '#070e12');
  light(ctx, 0, -62, 153, '#61acbe', 0.27);
  light(ctx, 0, 0, 86, col, moving ? 0.38 : 0.16);
  ctx.restore();
  ctx.drawImage(picture, 384 - Math.round(w / 2), base - Math.round(h * (1 - Hostiles.foot['husk']!)), w, h);
}

function projectile(
  ctx: Context,
  state: WeaponState,
  shot: Pulse,
  look: Look,
  age: number,
  x: number,
  y: number,
  focus: number,
) {
  const col = look.color,
    aimed = state.aim > 0.5;
  const burn = 0.083 * Math.sqrt(look.punch);
  if (!state.steady && age < burn) {
    const [px, py] = muzzle(ignition(state));
    const view = ironView(aimed, 432, state.gun, state.armory);
    for (const barrel of look.barrels) {
      const [bx, by] = barrel[aimed ? 1 : 0];
      const at = [384 + (px + 4 * bx - 384) * view.scale, view.y + (py + 4 * by) * view.scale] as const;
      light(ctx, ...at, 70 + 45 * look.punch, col, 0.5 * (1 - age / burn) ** 2);
    }
  }
  const impact = age - arrivalOf(shot);
  if (!shot.impact || impact < 0 || impact >= 0.3) return;
  const flash = impactLight(shot, look, impact, !!state.steady);
  if (flash) {
    const { color, strength, radius, pellets, pelletRadius } = flash;
    const unit = focus / shot.distance;
    light(ctx, x, y, radius * unit, color, strength);
    if (pellets) {
      for (const [right, up] of pellets)
        light(ctx, x + right * unit, y - up * unit, pelletRadius * unit, color, strength);
    }
  }
  if (state.steady || shot.organic) return;
  impactSparks(shot, look, impact, (from, to, radius, colour) => {
    const a = focus / Math.max(1, -from[2]),
      b = focus / Math.max(1, -to[2]);
    beam(
      ctx,
      x + from[0] * a,
      y - (from[1] - shot.y) * a,
      x + to[0] * b,
      y - (to[1] - shot.y) * b,
      Math.max(0.5, 2 * radius * a),
      colour,
    );
  });
}

export function drawRange(
  ctx: Context,
  state: WeaponState,
  shots: readonly Pulse[],
  t: number,
  phase: number,
  bank: LatticeBank,
  shake = 1,
) {
  const { x, y } = recoilPixels(state, shots, t, shake);
  const look = lookOf(shots[0]!.kind, state.armory);
  const scale = rangeScale(state.aim, scopeZoom(state.gun, state.armory));
  ctx.save();
  ctx.translate(384 + x, 216 + y);
  ctx.scale(scale, scale);
  ctx.translate(-384, -216);
  ctx.drawImage((backdrop ??= lane()), -48, -40, 864, 512);
  target(bank, ctx, shots, look, t, phase, !!state.steady);
  ctx.restore();
  for (const shot of shots) {
    const age = t - shot.born;
    if (age >= 0 && age < 0.4) projectile(ctx, state, shot, look, age, x + 384, y + 216, lens * scale);
  }
}
