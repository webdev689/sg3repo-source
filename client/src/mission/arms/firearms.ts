// Armory v13 R5's native firearm adapter, drawn on the mission worker's
// existing 2D layer. The room supplies the firing, ammo and reload clocks.
import { atlas, lookup, pages, selectView, type Tile, type Firearm } from './firearmAtlas.ts';
import { equip, firing, frame, type Firing } from './firearmMotion.ts';
import { guns, type WeaponState } from './guns.ts';
import { scopes } from './barrels.ts';
import { gripPin, breech, handguns } from './handgunKick.ts';
import { ironView } from './kick.ts';
import { hipFlash, turnFlash } from './muzzleFlash.ts';
import { applyFlash } from './sightFlash.ts';
import { grip } from './traversal.ts';
import { artSight, skinFilter, viewKey } from '../../platform/armory.ts';
export { firearmIcon } from './firearmAtlas.ts';

type Context = OffscreenCanvasRenderingContext2D;
export function beltKey(n: number) {
  return n < 6 ? Math.max(0, n) : 6 + (n % 4);
}

function part(g: Context, entry: Tile | null | undefined, dx = 0, dy = 0, rounds?: number) {
  if (!entry) return;
  const [id, x, y] = entry,
    [page, u, v, w, h] = atlas!.at[id]!,
    sheet = pages.get(page)!;
  if (entry[3] && rounds !== undefined) {
    const [l, t, options] = entry[3],
      patch = options[beltKey(rounds)];
    if (patch !== null && patch !== undefined) {
      const [p, a, b, W, H] = atlas!.at[patch]!;
      const draw = (i: number, j: number, width: number, height: number) => {
        if (width > 0 && height > 0)
          g.drawImage(sheet, u + i, v + j, width, height, x + dx + i, y + dy + j, width, height);
      };
      draw(0, 0, w, t);
      draw(0, t + H, w, h - t - H);
      draw(0, t, l, H);
      draw(l + W, t, w - l - W, H);
      g.drawImage(pages.get(p)!, a, b, W, H, x + dx + l, y + dy + t, W, H);
      return;
    }
  }
  g.drawImage(sheet, u, v, w, h, x + dx, y + dy, w, h);
}

function fluid(g: Context, map: number[] | Uint32Array | undefined, level: number, dx = 0, dy = 0) {
  if (!map || level >= 1 || !Number.isFinite(level)) return;
  const threshold = 100 * Math.max(0, level);
  let last = -1;
  for (let j = 0; j < map.length; j += 3)
    if (threshold < map[j + 1]!) {
      const k = map[j]!,
        rgb = map[j + 2]!;
      if (last !== rgb) {
        g.fillStyle = '#' + rgb.toString(16).padStart(6, '0');
        last = rgb;
      }
      g.fillRect((k % 192) + dx, Math.floor(k / 192) + dy, 1, 1);
    }
}

/** Pixel glass for the sidearms and the short Rouge sight. It moves on the same
 * stepped recoil cel as the post and uses the same centre as ironView. */
function glass(g: Context, f: Firing) {
  if (!f.overlay || !f.aim) return;
  const y = (handguns[f.weapon]?.mark ?? 54) - f.baked;
  const optic = f.overlay === 2;
  const w = optic ? 12 : 9;
  const h = optic ? 10 : 7;
  g.fillStyle = '#10253544';
  g.fillRect(96 - w, y - h, 2 * w + 1, 2 * h);
  g.fillStyle = '#151c25';
  for (const edge of [-1, 1]) {
    g.fillRect(95 + edge * w, y - h + 1, 3, h * 2 + 1);
    g.fillRect(96 - w, y - 1 + edge * h, 2 * w + 1, 3);
  }
  g.fillStyle = '#75899a';
  g.fillRect(97 - w, y - h - 1, 2 * w - 2, 1);
  if (optic) {
    g.fillStyle = '#91ffe4';
    for (const side of [-1, 1]) g.fillRect(94 + side * 7, y, 5, 1);
    g.fillRect(96, y + 4, 1, 4);
  }
  g.fillStyle = '#ff43357d';
  g.fillRect(95, y - 1, 3, 3);
  g.fillStyle = '#ff4d39';
  g.fillRect(96, y, 1, 1);
}

function local(ctx: Context, v: Firearm, hand: number, f: Firing) {
  const layer = v.hands?.[hand],
    { rounds, fresh, fill, refill, phase, moving, tick, reload } = f;
  const body = (tile: Tile | undefined, x = 0, y = 0, ammo?: number) => {
    if (f.finish) ctx.filter = skinFilter(f.finish);
    part(ctx, tile, x, y, ammo);
    if (f.finish) ctx.filter = 'none';
  };
  if (reload >= 0) {
    // Hold the hands and gun together. Keep ammunition changes on their original clock.
    const r = v.reload,
      i = f.reloadCel,
      feed = frame(r, r.total * reload);
    if (i === 0 && v.fluid) {
      body(v.held);
      part(ctx, layer?.held);
      fluid(ctx, v.fluid, fill);
    } else {
      body((f.quickdraw && r.quickdraw ? r.quickdraw : r.cells)[i], 0, 0, feed < 16 ? rounds : fresh);
      if (layer) part(ctx, (f.quickdraw && layer.quickdraw ? layer.quickdraw : layer.reload)[i]);
      fluid(ctx, r.gauge?.[i], feed < 20 ? fill : refill);
      fluid(ctx, r.decoded?.[i], feed < (r.refillAt ?? 12) ? fill : refill);
    }
  } else if (f.aim) {
    const c = moving ? v.aim : v.rest,
      i = moving ? tick : 0;
    body(c.cells[i], 0, 0, rounds);
    if (moving) applyFlash(ctx, c.cells[i]!);
    if (layer) part(ctx, moving ? layer.aim[i] : layer.rest);
    fluid(ctx, c.fluid?.[i], fill);
    glass(ctx, f);
  } else {
    const c = v.fire;
    let dx = f.arc ? 0 : f.dx,
      dy = f.arc ? 0 : f.dy;
    let receiver = v.held,
      eject;
    if (moving) {
      const [x, y, flash, casing, special] = c.frames[tick]!;
      dx += x;
      dy += y;
      receiver = special ?? receiver;
      eject = casing;
      const [u, w] = hipFlash(f.weapon, tick);
      ctx.save();
      if (rounds % 2) turnFlash(ctx, f.weapon, dx, dy);
      part(ctx, flash, dx + u, dy + w);
      ctx.restore();
    }
    body(receiver, dx, dy, rounds);
    if (layer) part(ctx, moving ? layer.fire[tick] : layer.held, dx, dy);
    fluid(ctx, moving && c.maps ? c.maps[tick] : v.fluid, fill, dx, dy);
    if (moving && c.reflection && phase < v.start + 74) {
      const opacity = ctx.globalAlpha;
      ctx.globalAlpha = opacity * 0.87 * (1 - (phase - v.start) / 74);
      part(ctx, c.reflection, dx, dy);
      ctx.globalAlpha = opacity;
    }
    part(ctx, eject, dx, dy);
  }
}

function cuff(g: Context, source: Firearm, hand: number) {
  // The paired grip supplies eight extra rows. Only the buried cuff hem
  // continues farther down the diagonal. Never flex the visible wrist.
  g.save();
  g.beginPath();
  g.rect(0, 108, 192, 8);
  g.clip();
  part(g, source.hands?.[hand]?.held ?? source.held);
  g.restore();
  for (let r = 1; 115 + r < g.canvas.height; r++) g.drawImage(g.canvas, 96, 115, 40, 1, 96 - r, 115 + r, 40, 1);
}

let plate: Context | undefined;
let support: Context | undefined;

function paintFirearm(ctx: Context, v: Firearm, hand: number, f: Firing) {
  if (!plate) plate = new OffscreenCanvas(192, 136).getContext('2d')!;
  const g = plate;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 192, g.canvas.height);
  local(g, v, hand, f);
  if (!f.arc) {
    ctx.drawImage(g.canvas, 0, 0, 192, 108, 0, 0, 192, 108);
    return;
  }
  const { a, b, x, y, barrel } = f.arc;
  ctx.transform(a, b, -b, a, x + 0.5 + (barrel ? f.dx : 0), y + 0.5 + (barrel ? f.dy : 0));
  if (!barrel) {
    ctx.drawImage(g.canvas, -96.5, -handguns[f.weapon]!.mark - 0.5 + f.baked);
    return;
  }
  // Tone 01 shares the exact hand outline with all six other variants,
  // including the bionic grip baked into the body. Take only its alpha.
  if (!support) support = new OffscreenCanvas(192, g.canvas.height).getContext('2d')!;
  const palm = support;
  palm.clearRect(0, 0, 192, palm.canvas.height);
  palm.drawImage(g.canvas, 0, 0);
  palm.globalCompositeOperation = 'destination-in';
  part(palm, v.hands![0]!.held);
  palm.globalCompositeOperation = 'source-over';
  cuff(palm, v, hand);
  g.globalCompositeOperation = 'destination-out';
  part(g, v.hands![0]!.held);
  g.globalCompositeOperation = 'source-over';
  ctx.translate(-gripPin.x - 0.5, -gripPin.y - 0.5);
  ctx.drawImage(palm.canvas, 0, 0);
  // Both receiver pieces share the same edge and vertical axis. The
  // forward cel includes its own flash, so the port moves with the art.
  ctx.drawImage(g.canvas, breech, 0, 192 - breech, 108, breech, 0, 192 - breech, 108);
  ctx.translate(breech, 0);
  ctx.transform(barrel.along, barrel.across, 0, 1, 0, 0);
  ctx.drawImage(g.canvas, 0, 0, breech, 108, -breech, 0, breech, 108);
}

// The native Raise and Lower offsets also surround grenade, beacon and
// traversal poses. No frame from the old rifle is shown between them.
const lower = [0, 3, 8, 16, 26, 38, 50, 60],
  raise = [55, 48, 39, 26, 16, 8, 4, 1, -1, 0];
export function drawFirearm(ctx: Context, s: WeaponState, hand: number, act: string, t: number) {
  const arm = equip(s.gun, s.armory);
  const view = selectView(arm?.weapon ?? guns[s.gun!]!.name, artSight(arm));
  if (!view) return;
  const [x, y] = grip(s);
  const offset = act === 'Lower' ? lower : act === 'Raise' ? raise : undefined;
  ctx.scale(4, 4);
  ctx.translate(x, y + (offset?.[Math.min(offset.length - 1, Math.max(0, Math.floor(t * 50)))] ?? 0));
  paintFirearm(ctx, view, hand, firing(s, view));
}

export function scopeZoom(gun: string | null, armory: WeaponState['armory']) {
  const arm = equip(gun, armory);
  if (arm?.tuning && arm.variant >= 8 && arm.sight === 2) return 2;
  return arm ? (lookup(arm.weapon, artSight(arm))?.zoom ?? 1) : 1;
}

/** What stays in focus down a sniper's scope on a screen `h` high, and the blur outside it at `strength`, 0 to 1. */
export function scopeGlass(gun: string | null, armory: WeaponState['armory'], h: number, strength: number) {
  const arm = equip(gun, armory);
  const shape = arm && scopes[viewKey(arm.weapon, artSight(arm))];
  if (!shape) return;
  const unit = 4 * ironView(true, h, gun, armory).scale;
  return [shape[0] * unit, shape[1] * unit, shape[2] * unit, 3.5 * unit * strength] as const;
}
