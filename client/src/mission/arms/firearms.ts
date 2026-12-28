// The gun in the hand, drawn on the mission worker's existing 2D layer. The room supplies the firing, ammo and reload
// clocks.
import { glint } from './bounce.ts';
import { fouling, SHADE, shadeOn } from './fieldFinish.ts';
import { active, lookup, selectView, type Firearm, type Tile } from './firearmAtlas.ts';
import { equip, firing, type Firing } from './firearmMotion.ts';
import { guns, type WeaponState } from './guns.ts';
import { sightFor, drawSight, type SightOptions, type Sight } from './sights.ts';
import { ironView } from './kick.ts';
import { grip, lowered } from './traversal.ts';
import { artSight, skinned } from '../../platform/armory.ts';
export { firearmIcon } from './firearmAtlas.ts';

type Context = OffscreenCanvasRenderingContext2D;

/** Red and blue changed over, which turns a colour of the table into a pixel and back. */
const swapped = (colour: number) => ((colour & 255) << 16) | (colour & 0xff00) | ((colour >> 16) & 255);

/** Put out what the rounds left in the gun no longer light, in the finish it wears. */
function drain(g: Context, texels: readonly (number | null)[], { fill, finish, shift: [dx, dy] }: Firing, fromRow = 0) {
  for (let i = 0; i < texels.length; i += 3) {
    const colour = texels[i + 2]!;
    if (colour === null || texels[i]! < fromRow * 192 || 100 * fill >= texels[i + 1]!) continue;
    const spent = finish ? swapped(skinned(swapped(colour), finish)) : colour;
    g.fillStyle = '#' + spent.toString(16).padStart(6, '0');
    g.fillRect((texels[i]! % 192) + dx, Math.floor(texels[i]! / 192) + dy, 1, 1);
  }
}

function local(
  g: Context,
  v: Firearm,
  hand: number,
  f: Firing,
  light: WeaponState['spill'],
  coat: WeaponState['finish'],
  ads?: Sight,
) {
  const arm = v.hands[hand]!;
  const [dx, dy] = f.shift;
  let body: Tile | null | undefined, over, sight;
  const shade = shadeOn(coat, light, f.moving);
  function part(tile: Tile | null | undefined, x = 0, y = 0, metal = false, handTile = false) {
    if (!tile) return;
    const [u, t, w, h] = active!.at[tile[0]]!;
    const fine = !f.aim && f.reloadCel < 0 ? active!.ready : undefined;
    const box = fine?.boxes.get(tile[0]);
    // An integral rear sight shares a tile with the receiver. Keep only the portion from
    // its mounting plane down, without erasing any muzzle flash already behind the gun.
    const cut = tile === body && ads?.kind === 'iron' ? Math.max(0, ads.mount - tile[2]) : 0;
    const left = tile[1] + x,
      top = tile[2] + y;
    // The parts of the tile that show, each from its corner in the tile.
    const shown: [number, number, number, number][] = h > cut ? [[0, cut, w, h - cut]] : [];
    if (cut && ads?.weapon === 'Barrage') {
      // Its two guards and the charging handle rise past the seat on either side of the aperture.
      const right = 107 - tile[1];
      shown.push([0, 0, 85 - tile[1], cut], [right, 0, w - right, cut]);
    }
    if (fine && box) g.drawImage(fine.image, ...box, left, top, w, h);
    else for (const [a, b, c, d] of shown) g.drawImage(active!.sheet, u + a, t + b, c, d, left + a, top + b, c, d);
    // Use the same clipped plate for the lit gun and the arm. Leave sight glass and the muzzle
    // burst alone. Recoil can reveal the edge of a lower tile beneath the hand.
    if (shade && (metal || handTile)) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = SHADE;
      g.globalAlpha = shade;
      for (const [a, b, c, d] of shown) g.fillRect(left + a, top + b, c, d);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    // The glove and forearm receive the nearby lamp as well. Keep colour off
    // glass and iron posts by confining it to the bottom third of the hand cel.
    if (handTile && light && coat && !coat.slight && Math.max(...light) > 0.28) {
      const depth = Math.floor(h * 0.32);
      glint(g, light, left, top + h - depth, w, depth);
    }
    if (metal && coat && h > cut) fouling(g, coat, left, top + cut, w, h - cut);
    if (metal && light) for (const [a, b, c, d] of shown) glint(g, light, left + a, top + b, c, d);
  }
  if (f.reloadCel >= 0) {
    const cel = v.reload[f.frame].cells[f.reloadCel]!;
    part(v.poses[cel], 0, 0, true);
    part(v.optic?.poses[cel]);
    part(arm.poses[cel], 0, 0, false, true);
    return;
  }
  const side = f.aim ? 1 : 0;

  if (f.moving) {
    const bursts = v.bursts[side];
    // The burst stands where the kick has thrown the muzzle.
    const [kx, ky] = v.kick[0][side][f.tick]!;
    part(bursts[f.rounds % bursts.length]![f.tick], f.thrown[0] - kx, f.thrown[1] - ky);
    if (!f.steady || !v.turns)
      [body, over, sight] = [v.shot[side][f.tick], arm.shot[side][f.tick], v.optic?.shot[side][f.tick]];
  }
  // Glass that hides the gun leaves an exposure with a sight and no gun.
  if (!body && !sight) [body, over, sight] = f.aim ? [v.aim, arm.aim, v.optic?.aim] : [v.held, arm.held, v.optic?.held];
  part(body, dx, dy, true);
  // A strip shows with its gun alone, and runs on under a glass sight, whose own lights stay lit.
  const strip = body && v.fluid?.[side];
  if (strip)
    drain(g, strip[v.turns && f.moving && !f.steady ? f.tick + 1 : 0]!, f, ads?.kind === 'iron' ? ads.mount : 0);
  if (!ads) part(sight, dx, dy);
  part(over, dx, dy, false, true);
}

let plate: Context | undefined;
let finePlate: Context | undefined;
function readyPlate() {
  const g = new OffscreenCanvas(384, 216).getContext('2d')!;
  g.scale(2, 2);
  return g;
}

function paintFirearm(
  ctx: Context,
  v: Firearm,
  hand: number,
  f: Firing,
  light: WeaponState['spill'],
  coat: WeaponState['finish'],
  options?: SightOptions,
) {
  const ads = f.aim ? sightFor(active!.weapon, v, v === lookup(active!.weapon, 0)) : undefined;
  const g =
    !f.aim && f.reloadCel < 0 && active!.ready
      ? (finePlate ??= readyPlate())
      : (plate ??= new OffscreenCanvas(192, 108).getContext('2d')!);
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 192, 108);
  local(g, v, hand, f, light, coat, ads);
  // The aimed cel ends at the foot of the screen. Run its last row on down in perspective under a gun the kick lifts.
  const open = f.aim ? -f.shift[1] : 0;
  for (let i = 1; i <= open; i++) g.drawImage(g.canvas, 0, 107 - open, 192, 1, -i, 107 - open + i, 192 + 2 * i, 1);
  ctx.drawImage(g.canvas, 0, 0, 192, 108);
  if (ads) drawSight(ctx, ads, v, f, options, light, coat);
}

export function drawFirearm(
  ctx: Context,
  s: WeaponState,
  hand: number,
  act: string,
  t: number,
  options?: SightOptions,
) {
  const arm = equip(s.gun, s.armory);
  const view = selectView(arm?.weapon ?? guns[s.gun!]!.name, artSight(arm), arm?.skin);
  if (!view) return;
  const [x, y] = grip(s);
  ctx.scale(4, 4);
  ctx.translate(x, y + lowered(act, t));
  paintFirearm(ctx, view, hand, firing(s, view), s.spill, s.finish, options);
}

const fitted = (gun: string | null, armory: WeaponState['armory']) => {
  const arm = equip(gun, armory);
  return arm && lookup(arm.weapon, artSight(arm));
};

export const scopeZoom = (gun: string | null, armory: WeaponState['armory']) => fitted(gun, armory)?.zoom ?? 1;

/** What stays in focus down a sniper's scope on a screen `h` high, and the blur outside it at `strength`, 0 to 1. */
export function scopeGlass(gun: string | null, armory: WeaponState['armory'], h: number, strength: number) {
  const shape = fitted(gun, armory)?.glass;
  if (!shape) return;
  const unit = 4 * ironView(true, h, gun, armory).scale;
  return [shape[0] * unit, shape[1] * unit, shape[2] * unit, 3.5 * unit * strength] as const;
}
