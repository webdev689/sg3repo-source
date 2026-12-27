// The gun in the hand, drawn on the mission worker's existing 2D layer. The room supplies the firing, ammo and reload
// clocks.
import { active, lookup, selectView, type Firearm, type Tile } from './firearmAtlas.ts';
import { equip, firing, type Firing } from './firearmMotion.ts';
import { guns, type WeaponState } from './guns.ts';
import { ironView, PISTOL_MARK } from './kick.ts';
import { grip } from './traversal.ts';
import { artSight, skinFilter } from '../../platform/armory.ts';
export { firearmIcon } from './firearmAtlas.ts';

type Context = OffscreenCanvasRenderingContext2D;

/** Put out what the rounds left in the gun no longer light. */
function drain(g: Context, texels: readonly number[], level: number, dx: number, dy: number) {
  for (let i = 0; i < texels.length; i += 3) {
    if (100 * level >= texels[i + 1]!) continue;
    g.fillStyle = '#' + texels[i + 2]!.toString(16).padStart(6, '0');
    g.fillRect((texels[i]! % 192) + dx, Math.floor(texels[i]! / 192) + dy, 1, 1);
  }
}

/** Pixel glass for a sidearm, riding the gun's own kick around the row its sight stands on. */
function glass(g: Context, f: Firing) {
  const x = 96 + f.thrown[0],
    y = PISTOL_MARK + f.thrown[1];
  const optic = f.overlay === 2;
  const w = optic ? 12 : 9;
  const h = optic ? 10 : 7;
  g.fillStyle = '#10253544';
  g.fillRect(x - w, y - h, 2 * w + 1, 2 * h);
  g.fillStyle = '#151c25';
  for (const edge of [-1, 1]) {
    g.fillRect(x - 1 + edge * w, y - h + 1, 3, h * 2 + 1);
    g.fillRect(x - w, y - 1 + edge * h, 2 * w + 1, 3);
  }
  g.fillStyle = '#75899a';
  g.fillRect(x + 1 - w, y - h - 1, 2 * w - 2, 1);
  if (optic) {
    g.fillStyle = '#91ffe4';
    for (const side of [-1, 1]) g.fillRect(x - 2 + side * 7, y, 5, 1);
    g.fillRect(x, y + 4, 1, 4);
  }
  g.fillStyle = '#ff43357d';
  g.fillRect(x - 1, y - 1, 3, 3);
  g.fillStyle = '#ff4d39';
  g.fillRect(x, y, 1, 1);
}

function local(g: Context, v: Firearm, hand: number, f: Firing) {
  const arm = v.hands[hand]!;
  const [dx, dy] = f.shift;
  function part(tile: Tile | null | undefined, x = 0, y = 0) {
    if (!tile) return;
    const [u, t, w, h] = active!.at[tile[0]]!;
    g.drawImage(active!.sheet, u, t, w, h, tile[1] + x, tile[2] + y, w, h);
  }
  const finished = (tile: Tile | null | undefined, x = 0, y = 0) => {
    g.filter = skinFilter(f.finish);
    part(tile, x, y);
    g.filter = 'none';
  };
  if (f.reloadCel >= 0) {
    const cel = v.reload[f.frame].cells[f.reloadCel]!;
    finished(v.poses[cel]);
    part(arm.poses[cel]);
    return;
  }
  const side = f.aim ? 1 : 0;
  let body: Tile | null | undefined, over;
  if (f.moving) {
    const bursts = v.bursts[side];
    // The burst stands where the kick has thrown the muzzle.
    const [kx, ky] = v.kick[side][f.tick]!;
    part(bursts[f.rounds % bursts.length]![f.tick], f.steady ? -kx : 0, f.steady ? -ky : 0);
    if (!f.steady || !v.turns) [body, over] = [v.shot[side][f.tick], arm.shot[side][f.tick]];
  }
  if (!body) [body, over] = f.aim ? [v.aim, arm.aim] : [v.held, arm.held];
  finished(body, dx, dy);
  part(over, dx, dy);
  const strip = v.fluid?.[side];
  if (strip) drain(g, strip[v.turns && f.moving && !f.steady ? f.tick + 1 : 0]!, f.fill, dx, dy);
  if (f.aim && f.overlay) glass(g, f);
}

let plate: Context | undefined;

function paintFirearm(ctx: Context, v: Firearm, hand: number, f: Firing) {
  if (!plate) plate = new OffscreenCanvas(192, 108).getContext('2d')!;
  const g = plate;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 192, 108);
  local(g, v, hand, f);
  // The aimed cel ends at the foot of the screen. Run its last row on down in perspective under a gun the kick lifts.
  const open = f.aim ? -f.shift[1] : 0;
  for (let i = 1; i <= open; i++) g.drawImage(g.canvas, 0, 107 - open, 192, 1, -i, 107 - open + i, 192 + 2 * i, 1);
  ctx.drawImage(g.canvas, 0, 0);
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

const fitted = (gun: string | null, armory: WeaponState['armory']) => {
  const arm = equip(gun, armory);
  return arm && lookup(arm.weapon, artSight(arm));
};

export function scopeZoom(gun: string | null, armory: WeaponState['armory']) {
  const arm = equip(gun, armory);
  if (arm?.tuning && arm.variant >= 8 && arm.sight === 2) return 2;
  return fitted(gun, armory)?.zoom ?? 1;
}

/** What stays in focus down a sniper's scope on a screen `h` high, and the blur outside it at `strength`, 0 to 1. */
export function scopeGlass(gun: string | null, armory: WeaponState['armory'], h: number, strength: number) {
  const shape = fitted(gun, armory)?.glass;
  if (!shape) return;
  const unit = 4 * ironView(true, h, gun, armory).scale;
  return [shape[0] * unit, shape[1] * unit, shape[2] * unit, 3.5 * unit * strength] as const;
}
