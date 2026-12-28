// Choose and grade the ground for a built place in its own frame. A building keeps the same floor in the plan,
// the ground, the drawing and the pieces that stop a soldier.
import { mix, sm } from '../field/kit.ts';
import { apron, type CityPlace } from './cityPlace.ts';
import { step, type XZ } from './land.ts';
import { siteFrame } from './siteKit.ts';
import { offLane, planTown, size, plotGap, type Town } from './townPlan.ts';

type Height = (x: number, z: number) => number;
type Pad = XZ & { angle: number; y: number; radius?: number; city?: CityPlace };

/** Measure a terrace on both axes and both diagonals. An underwater corner is costly even on a dry hilltop. */
export function bench(raw: Height, x: number, z: number, radius: number, road: number, reach: number) {
  const side = radius + 4,
    diag = side * 0.76;
  const centre = raw(x, z);
  const levels = [
    raw(x - side, z),
    raw(x + side, z),
    raw(x, z + side),
    raw(x, z - side),
    raw(x - diag, z - diag),
    raw(x + diag, z - diag),
    raw(x - diag, z + diag),
    raw(x + diag, z + diag),
  ];
  const mean = (levels.reduce((a, b) => a + b, 0) + 4 * centre) / 12;
  // Allow room to ease into both the yard and the main carriageway.
  const climb = Math.max(0, (reach - radius - 10) * 0.108);
  const y = Math.max(4, Math.min(road + climb, Math.max(road - climb, mean)));
  let cost = 0,
    worst = 0;
  for (const h of [...levels, centre]) {
    const cut = Math.abs(h - y);
    cost += cut * 0.26 + 2 * Math.max(0, 2 - h) + 0.013 * cut ** 2;
    worst = Math.max(worst, cut);
  }
  return { y, cost: cost + worst + Math.abs(y - road) * 0.48 };
}

/** Account for the extra room along the face of the buildings, with one level apron at the road mouth. */
export function foundation(pad: Pad) {
  const { city, angle, y, radius } = pad;
  const gateYard = radius !== undefined && radius < 40;
  const r = city ? apron + 6 : radius ? radius + 6 : 37;
  const reach = city ? 60 : 17;
  const most = r + reach + 58;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const skirt = gateYard ? 2 : radius ? 13 : 6;
  const gap = city
    ? city.gap
    : (x: number, z: number) => {
        const a = x - pad.x,
          b = z - pad.z;
        const u = Math.abs(a * c + b * s);
        const v = b * c - a * s;
        // A short return each side of the gate, more room behind the row facing the road.
        const back = v < 0 ? -v * 0.93 : v;
        return Math.max(u, back, (u + back) * 0.707, Math.hypot(a, b) - skirt);
      };
  return { pad, city, y, r, reach, most, far: most + (city ? radius! : skirt) + 1, gap };
}

/** On a deep bank leave a bench part way down its face. Its width depends on the exposed material. */
export function bankBlend(past: number, reach: number, soil: number, cut: number) {
  const depth = Math.abs(cut);
  const spread = Math.min(58, 22 * soil + depth * (cut < 0 ? 1.24 : 0.89));
  const t = past / (reach + spread);
  const ledge = 0.31 + 0.3 * soil;
  const terrace = t < ledge ? ledge * sm(t / ledge) : mix(ledge, 1, sm((t - ledge) / (1 - ledge)));
  return mix(sm(t), terrace, 0.8 * sm((depth - 8) / 14));
}

/** The detached houses on the flanks of a village follow the natural contour in half-metre steps. */
export function onSlope(h: Pad & { seed: number; radius: number }, raw: Height) {
  const { p } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
  return planTown(h.seed, h.radius, false, (x, z) => {
    const [u, , v] = p(x, 0, z);
    const grade = (2 * raw(u, v) + raw(u + 5, v - 4) + raw(u - 5, v + 4)) / 4;
    return Math.max(-1.5, Math.min(1.5, Math.round((grade - h.y) * 1.5) / 2));
  });
}

/** The apron and streets remain at the town datum. A grid diagonal beyond each wall supports the floor. */
export function terraces(
  h: Pad & { seed: number; radius: number; town?: Town },
  heights: Float32Array,
  extent: number,
) {
  if (!h.town) return;
  const width = (2 * extent) / step + 1;
  const support = step * Math.SQRT2,
    room = plotGap - 2 * support;
  const { p, mirror } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
  const front = Math.cos(h.angle),
    side = Math.sin(h.angle);
  for (const lot of h.town.lots) {
    if (!lot.rise) continue;
    const [x, , z] = p(lot.x, 0, lot.z);
    const [w, d] = size[lot.kind];
    const turn = h.angle + mirror * lot.spin,
      c = Math.cos(turn),
      s = Math.sin(turn);
    const i0 = Math.round((x + extent) / step),
      j0 = Math.round((z + extent) / step);
    for (let j = j0 - 6; j <= j0 + 6; j++)
      for (let i = i0 - 6; i <= i0 + 6; i++) {
        const dx = i * step - extent - x,
          dz = j * step - extent - z;
        const u = Math.abs(c * dx + s * dz) - w / 2;
        const v = Math.abs(-s * dx + c * dz - 0.85) - d / 2 - 0.85;
        const gap = Math.hypot(Math.max(0, u), Math.max(0, v));
        if (gap >= 10.5) continue;
        // Leave the market floor, the lanes and the outer patrol path level.
        const a = i * step - extent - h.x,
          b = j * step - extent - h.z;
        const street = Math.min(
          ...h.town.lanes.map(
            (lane) => offLane(lane, mirror * (a * front + b * side), b * front - a * side) - lane.half,
          ),
        );
        const market = Math.abs(lot.x) - w / 2 - plotGap;
        const weight =
          sm((10.5 - gap) / (10.5 - support)) *
          sm((Math.abs(a * front + b * side) - market - support) / room) *
          sm((street - 3 - support) / 0.8) *
          sm((h.radius - 4 - support - Math.hypot(a, b)) / room);
        if (weight) heights[j * width + i] = h.y + weight * lot.rise;
      }
  }
}
