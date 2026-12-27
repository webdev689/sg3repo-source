// A gun waiting to be taken, as The Hollow Orbit's `arms/arms.js` builds it through `g`: a carrier opening under its
// floating icon.
import type { WeaponSkin } from '../../../../shared/armory.ts';
import { artSight, type ArmoryState } from '../../platform/armory.ts';
import type { G } from '../render/g.ts';
import { firearmIcon, selectView } from './firearmAtlas.ts';
import { equip } from './firearmMotion.ts';
import { guns } from './guns.ts';
import { clamp } from './painter.ts';
import { isHeavy } from '../../rules/ordnance.ts';
import { isOwn, ordnanceIcon } from './ordnanceArt.ts';
import { page, pickups } from './sheets.ts';

// A sprite is a stable canvas identity to the world renderer. Prepare the
// matching first-person sheets while the player approaches the carrier.
const carriers = new WeakMap<ImageBitmap, OffscreenCanvas>();
function carrier(gun: string, armory?: ArmoryState) {
  if (isOwn(gun)) return ordnanceIcon(gun);
  const arm = equip(gun, armory);
  const name = arm?.weapon ?? guns[gun]?.name;
  if (!name || gun === 'Gatling') return pickups[gun];
  const sight = artSight(arm);
  selectView(name, sight, arm?.skin);
  return mountedIcon(name, sight, arm?.skin) ?? pickups[gun];
}

// The wall displays all available guns. Reading a side view must not switch
// the active hands or kick off a first-person atlas decode for every slot.
export function mountedIcon(name: string, sight: number, skin: WeaponSkin | undefined) {
  const icon = firearmIcon(name, sight, false, skin);
  if (!icon) return;
  const existing = carriers.get(icon);
  if (existing) return existing;
  const ctx = page(128, 56, true);
  ctx.drawImage(icon, 0, 0, 128, 56);
  carriers.set(icon, ctx.canvas);
  return ctx.canvas;
}

/** The pickup of `gun` through `g` at `x, y, z`, `t` the scene's seconds and `age` its seconds since it arrived. */
export function pickup(g: G, gun: string, x: number, y: number, z: number, t = 0, age = 1, armory?: ArmoryState): void {
  const art = carrier(gun, armory);
  if (!art) return;
  const heavy = isHeavy(gun),
    emission = heavy ? '#75edf3' : '#f4c777';
  const k = clamp(age / 0.36),
    open = 1 - (1 - k) ** 3;
  const lift = 0.035 * Math.sin(t * 2.6),
    r = 0.39 + 0.13 * open;
  // Blast plate, inset receiver and the nested carrier inherited from the beacon.
  g.rod([x, y + 0.01, z], [x, y + 0.12, z], r + 0.14, '#17212a', 8);
  g.rod([x, y + 0.08, z], [x, y + 0.104, z], r + 0.145, '#344452', 8);
  g.rod([x, y + 0.12, z], [x, y + 0.16, z], r + 0.1, '#414f5c', 8);
  g.rod([x, y + 0.16, z], [x, y + 0.172, z], r - 0.02, '#101c24', 8);
  g.rod([x, y + 0.172, z], [x, y + 0.18, z], r - 0.144, '#364857', 8);
  g.rod([x, y + 0.18, z], [x, y + 0.191, z], r - 0.159, '#172330', 8);
  g.rod([x, y + 0.191, z], [x, y + 0.213, z], 0.116, '#526379', 10);
  g.rod([x, y + 0.213, z], [x, y + 0.221, z], 0.083, emission, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      c = Math.cos(a),
      d = Math.sin(a),
      px = x + d * r,
      pz = z + c * r;
    g.box(px, y + 0.191, pz, 0.26, 0.07, 0.112, '#263345', a);
    g.box(px, y + 0.232, pz, 0.18, 0.024, 0.034, emission, a);
    if (i % 2) {
      g.box(px + d * 0.056, y + 0.151, pz + c * 0.056, 0.045, 0.08, 0.117, '#647483', a);
      continue;
    }
    const h = 0.072 + 0.105 * open;
    g.box(px, y + 0.158 + h / 2, pz, 0.113, h, 0.11, '#465364', a);
    g.box(px, y + 0.158 + h, pz, 0.13, 0.042, 0.135, '#1a2633', a);
    g.box(px, y + 0.184 + h, pz, 0.074, 0.015, 0.074, emission, a);
    g.glow(px, y + 0.194 + h, pz, 0.13, emission, 0.43);
    g.rod([px, y + 0.191, pz], [px + d * 0.21 * open, y + 0.035, pz + c * 0.21 * open], 0.042, '#273445', 5);
    g.box(px + d * 0.21 * open, y + 0.035, pz + c * 0.21 * open, 0.181, 0.067, 0.091, '#445361', a);
  }
  const span = heavy ? 1.36 : 1.19;
  // A held sprite avoids texture resampling as the delivered gun comes to rest.
  g.sprite(art, x, y + 0.39 + open * (0.24 + lift) + 0.06 * Math.sin(k * Math.PI), z, span, (span * 56) / 128);
  g.glow(x, y + 0.32, z, 0.69, emission, 0.29);
  if (k < 1) {
    for (let i = 0; i < 5; i++) g.glow(x + (i - 2) * 0.23, y + 0.21 + k * 0.72, z, 0.36, emission, 1 - k);
    g.glow(x, y + 0.44, z, 1.24, emission, 0.85 * (1 - k));
  }
  for (let i = 0; i < 9; i++) {
    const phase = (i * 0.376 + t * 0.45) % 1,
      a = i * 2.6 + t * 0.2;
    const u = x + 0.41 * Math.cos(a),
      v = z + 0.41 * Math.sin(a),
      h = y + 0.19 + phase * 0.44;
    g.rod([u, h, v], [u, h + 0.015 + 0.047 * phase, v], 0.006, emission, 4);
  }
}
