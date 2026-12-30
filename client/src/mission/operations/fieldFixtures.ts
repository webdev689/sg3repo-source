// Keep the surveyed box and the fieldwork drawn in it together. The room sees an ordinary independent bay.
// Mounted equipment also falls when the rail below it fails (Field::drop_mount).
import type { G, Colour } from '../render/g.ts';
import { debrisAt } from '../scene/fragments.ts';
import { hashFloat } from '../scene/smoke.ts';
import type { ImpactArt } from './impactArt.ts';
import type { FieldPart } from './fieldDamage.ts';

export type Loose =
  'instrument' | 'case' | 'console' | 'rack' | 'bed' | 'pipe' | 'tank' | 'table' | 'stall' | 'sheet' | 'fence';

/** A low rail takes a portable case on one end of the firing step. Keep the other half open.
 * Append after the survey so every search and row-bearing index keeps its meaning. */
export function equipRows(parts: readonly FieldPart[], limit = 65535) {
  const equipment: FieldPart[] = [];
  let rail = 0;
  for (const p of parts) {
    if (p.kind !== 'rail' || rail++ % 4 !== 1) continue;
    if (parts.length + equipment.length >= limit) break;
    const { x, z, yaw } = p;
    const radio = (Math.round(x) ^ Math.round(z)) & 1;
    const h = radio ? 0.42 : 0.32;
    equipment.push({
      id: 'kit-' + p.id,
      mount: p.id,
      kind: 'bay',
      loose: radio ? 'instrument' : 'case',
      x,
      y: p.y + (p.h + h) * 0.5,
      z,
      yaw,
      w: 0.74,
      h,
      d: 0.48,
      paint: radio ? 0x526465 : 0x85634b,
    });
  }
  return parts.concat(equipment);
}

export function drawEquipment(g: G, part: FieldPart, hp: number) {
  if (!hp) return;
  const { x, y, z, w, h, d, yaw, paint } = part;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const box = (u: number, v: number, n: number, width: number, height: number, depth: number, colour: Colour) =>
    g.box(x + c * u + s * n, y + v, z - s * u + c * n, width, height, depth, colour, yaw);
  const seal = 0x202524,
    rim = 0x696e67,
    pin = 0xb8915b;
  box(0, 0, 0, w - 0.04, h - 0.04, d - 0.04, hp === 1 ? 0x393934 : paint);
  box(0, h * 0.23, 0, w - 0.02, 0.027, d - 0.016, seal);
  for (const sign of [-1, 1]) {
    const u = sign * (w * 0.5 - 0.043),
      n = sign * (d * 0.5 - 0.009);
    box(u, 0, 0, 0.086, h, d, seal);
    box(u, h * 0.26, -sign * 0.08, 0.089, 0.048, 0.21, rim);
    box(u * 0.69, h * 0.17, n, 0.056, 0.12, 0.018, hp > 2 ? pin : seal);
    if (part.loose === 'instrument') {
      box(0, -0.048, n, 0.31, 0.15, 0.018, seal);
      for (let i = 0; i < 3; i++)
        box((i - 1) * 0.072, -0.048, n + sign * 0.011, 0.043, 0.025, 0.007, i < hp - 1 ? 0x9cd4bf : rim);
    } else {
      box(0, -0.04, n, 0.24, 0.062, 0.018, seal);
      box(0, -0.042, n + sign * 0.012, 0.18, 0.023, 0.014, rim);
    }
  }
}

/** Throw pieces of the object from its own footprint and elevation. In particular a broken radio
 * sheds a faceplate and contacts, never the metre-wide slabs that a masonry bay throws. */
export function looseFragments(g: G, e: ImpactArt, age: number, ground: (x: number, z: number) => number) {
  const c = Math.cos(e.yaw),
    s = Math.sin(e.yaw);
  const circuitry = e.loose === 'instrument' || e.loose === 'console',
    fabric = e.loose === 'bed' || e.loose === 'stall',
    tubular = e.loose === 'tank' || e.loose === 'pipe' || e.loose === 'fence' || e.loose === 'rack';
  const extent = Math.max(e.w, e.d),
    count = Math.min(16, 5 + Math.ceil(extent * 2.3));
  for (let i = 0; i < count; i++) {
    const roll = (k: number) => hashFloat(e.seed * 173 + 17 * i + k);
    const u = (roll(0) - 0.5) * e.w,
      v = (roll(1) - 0.5) * e.d;
    const px = e.x + c * u + s * v,
      pz = e.z - s * u + c * v;
    const launch = e.y + (roll(2) - 0.5) * e.h - ground(px, pz);
    const { height, travel } = debrisAt(Math.max(launch, 0.035), 0.78 + roll(3) * 2.6, age);
    const x = px + travel * (e.dx * 1.1 + (roll(4) - 0.5) * 3.2);
    const z = pz + travel * (e.dz * 1.1 + (roll(5) - 0.5) * 3.2);
    const width = Math.min(1.05, extent * (0.09 + 0.25 * roll(6)));
    const h = 0.017 + 0.044 * roll(7),
      y = ground(x, z) + h * 0.5 + height;
    const a = e.yaw + (roll(8) - 0.5) * travel * 8,
      tilt = Math.min(1, height * 4) * Math.sin(travel * 8 + i);
    const colour = i % 3 ? e.paint : i % 2 ? 0x20252a : 0x938b74;
    if (tubular && i % 2) {
      const dx = width * Math.cos(a) * 0.5,
        dz = width * Math.sin(a) * 0.5,
        rise = width * tilt * 0.4;
      g.rod([x - dx, y - rise, z + dz], [x + dx, y + rise, z - dz], h * 0.5, colour, 5);
    } else {
      const panel = fabric && i % 3 === 0;
      const face = panel ? 0xaa9072 : circuitry && i % 2 === 0 ? (i ? 0xbc804e : 0x375b53) : colour;
      g.box(x, y, z, width, h, width * (panel ? 0.69 : 0.21 + roll(9) * 0.33), face, a, tilt, tilt * 0.71);
    }
  }
}
