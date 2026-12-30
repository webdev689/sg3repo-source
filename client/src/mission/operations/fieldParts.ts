// Authored solids are registered exactly once, in the order used by the room and survey.
import type { FieldPart } from './fieldDamage.ts';
import { firm, interiorPart, lotOf, type Solid } from './breakable.ts';
import { cityParts } from './cityParts.ts';
import { siteFrame } from './siteKit.ts';
import type { Landmark, Outskirt, Region } from './regions.ts';
import { planOf } from './townPlan.ts';

/** A barricade: four panels side by side, on ground that `floor` gives the height of. */
export const barricade = (
  name: string,
  x: number,
  floor: (x: number, z: number) => number,
  z: number,
  angle: number,
): FieldPart[] =>
  [0, 1, 2, 3].map((i) => {
    const k = (i - 1.5) * 0.96,
      h = i === 0 || i === 3 ? 1.8 : 1.2,
      [u, v] = [x + k * Math.cos(angle), z + k * Math.sin(angle)];
    return {
      ...{ id: name + '-' + i, kind: 'rail', x: u, z: v, y: floor(u, v) + h / 2, w: 0.96, h, d: 0.68, yaw: -angle },
      paint: i === 0 || i === 3 ? 0x605549 : 0x4a6160,
    };
  });

export function fieldParts(
  op: Pick<Region, 'landmarks' | 'outskirts' | 'sites' | 'height' | 'roadDistance'>,
): FieldPart[] {
  const pieces: FieldPart[] = [];
  const row = (name: string, x: number, y: number, z: number, angle: number) =>
    void pieces.push(...barricade(name, x, () => y, z, angle));
  const lots = (h: Landmark | Outskirt, name: string) => {
    const { p, mirror } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
    planOf(h).lots.forEach((lot, i) => {
      if (lot.kind === 'garden') return;
      const breaks = lotOf(lot),
        of = `${name}-lot-${i}`,
        [cos, sin] = [Math.cos(lot.spin), Math.sin(lot.spin)];
      const yaw = -h.angle - mirror * lot.spin;
      const raise = (solid: Solid, part: Pick<FieldPart, 'id' | 'kind' | 'built'>) => {
        const [u, v, w, d, base, top] = solid;
        const [x, y, z] = p(lot.x + u * cos - v * sin, (lot.rise ?? 0) + (base + top) / 2, lot.z + u * sin + v * cos);
        pieces.push({
          ...part,
          x,
          y,
          z,
          w,
          d,
          h: top - base,
          yaw,
          paint: 0x858581,
          ...interiorPart(of, solid, h.y + (lot.rise ?? 0)),
        });
      };
      if (!breaks) return firm(lot).forEach((part, n) => raise(part, { id: of + '-' + n, kind: 'shell' }));
      breaks.pieces.forEach(([solid, stages], n) =>
        raise(solid, { id: `${of}-${n}`, kind: 'piece', built: { of, make: breaks.make, stages } }),
      );
    });
  };
  for (const h of op.landmarks) {
    if (h.city) {
      const { p, mirror, plan } = h.city;
      for (const part of cityParts(plan)) {
        const [x, y, z] = p(part.x, part.y, part.z);
        if (part.storageY !== undefined) part.storageY += h.y;
        pieces.push({ ...part, x, y, z, yaw: -h.angle - mirror * part.yaw });
      }
      plan.rails.forEach((r, i) => row('barricade' + i, ...p(r.x, 0, r.z), h.angle + mirror * r.yaw));
    } else if (h.kind !== 'platform') {
      const { p } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
      for (const sign of [-1, 1]) {
        const [x, , z] = p(sign * 6, 0, h.radius + 1.7);
        row(h.kind + sign, x, op.height(x, z) - 0.035, z, h.angle);
      }
      if (h.kind === 'village' || h.kind === 'overrun') lots(h, h.kind);
    }
  }
  op.outskirts.forEach((h, i) => lots(h, 'yard' + i));
  for (const site of op.sites) {
    for (const s of [-1, 1]) {
      const x = site.x + Math.cos(site.angle) * s * 7 - Math.sin(site.angle) * 29;
      const z = site.z + Math.sin(site.angle) * s * 7 + Math.cos(site.angle) * 29;
      if (op.roadDistance(x, z) > 5.7 && op.height(x, z) > 1)
        row('yard-' + site.kind + s, x, op.height(x, z) - 0.035, z, site.angle);
    }
  }
  return pieces;
}
