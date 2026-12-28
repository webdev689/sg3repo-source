// One watershed runs before engineering. Finish only unbuilt ground, preserving every crossing and pad.
import { apron, type CityPlace } from './cityPlace.ts';
import { sm } from '../field/kit.ts';
import { strain, talus } from './strata.ts';
import { histories } from './geology.ts';
import { step, type XZ } from './land.ts';
import type { Operation } from './layout.ts';
import type { Province } from './provinces.ts';
import type { SharedLand } from './watershed.ts';

export type Stone = ReturnType<typeof fabric>;
export function fabric(province: Province, seed: number) {
  const { rock, strike, span, uplift } = histories[province.id]!;
  const angle = ((strike + (seed % 19) - 9) * Math.PI) / 180;
  const period = span / { granite: 7, gneiss: 12, basalt: 10, quartzite: 8, sandstone: 17, shale: 20, chalk: 9 }[rock];
  const c = Math.cos(angle),
    s = Math.sin(angle),
    phase = seed % 1701;
  const dip = rock === 'quartzite' ? 0.42 : rock === 'gneiss' ? 0.3 : 0.085;
  const planes = (x: number, y: number, z: number, fold: number) =>
    (y + (z * c - x * s) * dip + 8 * Math.sin((x * c + z * s) * 0.009 + phase) + 14 * fold + phase) / period;
  const bedding = [-s * dip, c * dip, 1 / period, phase] as const;
  return { c, s, phase, rock, planes, uplift, period, bedding };
}

// Extending the same rock into the distant range gives a fixed, navigable bearing.
// The inner 96 metres are outside the watershed collar. No roads are sited on the skyline.
export function skyline(province: Province, radius: number) {
  const { strike, span, uplift } = histories[province.id]!;
  const bearing = ((strike + 65 + (span % 31)) * Math.PI) / 180;
  const c = Math.cos(bearing),
    s = Math.sin(bearing);
  const at = radius / Math.max(Math.abs(c), Math.abs(s)) + 432;
  return (x: number, z: number, rough: number, joint: number) => {
    const u = x * c + z * s - at,
      v = z * c - x * s;
    const d = Math.hypot(u + 64 * rough, v * 0.87);
    if (d > 890) return 0;
    const width = 160 + 0.49 * span,
      ridge = sm(1 - Math.abs(u + 75 * Math.sin(v * 0.008) + rough * 90) / width);
    const rim = Math.abs(d - width * 0.62);
    const common = sm(1 - d / 870) * uplift;
    switch (province.terrain) {
      case 'cinder':
        return common * (125 * sm(1 - d / 710) + 196 * sm(1 - rim / 192) - 142 * sm(1 - d / 145) + 49 * joint);
      case 'ocean':
        return common * (190 * sm((ridge + joint * 0.59 - 0.79) * 4) + 51 * ridge);
      case 'crystal':
        return common * (178 * ridge + 185 * joint ** 4);
      case 'frost':
        return common * (235 * ridge + 115 * joint ** 2 - 48 * sm(1 - rim / 52));
      case 'spore':
        return common * (132 * ridge + 56 * joint - 48 * sm(1 - Math.abs(v + 103 * rough) / 115));
      case 'desert':
        return common * (173 * sm((ridge + rough * 0.42 - 0.34) * 3.6) + 38 * joint);
      case 'storm':
        return common * (110 * ridge + 158 * sm(1 - rim / 130) + 36 * joint - 94 * sm(1 - d / 211));
    }
  };
}

export type Detail = { lift: Int8Array; grain: Uint8Array; deposit?: Int8Array };
export function weatherRock(
  world: Province,
  seed: number,
  heights: Float32Array,
  lanes: Float32Array,
  reserved: Uint8Array,
  sites: readonly XZ[],
  data: SharedLand,
  radius: number,
  city?: CityPlace,
) {
  const n = radius / 2 + 1,
    m = n + 32,
    copy = heights.slice(),
    lift = new Int8Array(copy.length),
    grain = new Uint8Array(copy.length);
  const { rock, c, s, phase, planes } = fabric(world, seed),
    wet = world.terrain === 'spore' || world.terrain === 'ocean';
  const displace = strain(world, seed, c, s);
  const protectedLand = reserved.slice();
  for (const site of sites) {
    const a = Math.round((site.x + radius) / step),
      b = Math.round((site.z + radius) / step);
    for (let j = Math.max(0, b - 14); j <= Math.min(n - 1, b + 14); j++)
      protectedLand.fill(1, j * n + Math.max(0, a - 14), j * n + Math.min(n, a + 15));
  }
  // The apron extends farther than the area cleared of vegetation. Keep
  // that grade through the full wall and a grid cell beyond its perimeter.
  if (city) {
    const span = Math.hypot(city.plan.half.x, city.plan.half.z) + apron + step;
    const start = (v: number) => Math.max(0, Math.floor((v + radius - span) / step));
    const finish = (v: number) => Math.min(n - 1, Math.ceil((v + radius + span) / step));
    const lastX = finish(city.x),
      lastZ = finish(city.z);
    for (let j = start(city.z); j <= lastZ; j++)
      for (let i = start(city.x); i <= lastX; i++)
        if (city.gap(i * step - radius, j * step - radius) <= apron + step) protectedLand[j * n + i] = 1;
  }
  // Feather the displacement into each reserved grade. Otherwise a fault
  // intersecting an old foundation could leave a vertical, square notch.
  const collar = new Uint8Array(copy.length).fill(7);
  for (let k = 0; k < copy.length; k++) {
    if (protectedLand[k]) collar[k] = 0;
    else if (k >= n && k % n) collar[k] = Math.min(7, 1 + collar[k - n]!, 1 + collar[k - 1]!);
  }
  for (let k = copy.length - n - 1; k >= 0; k--)
    if ((k + 1) % n) collar[k] = Math.min(collar[k]!, 1 + collar[k + n]!, 1 + collar[k + 1]!);
  for (let j = 2; j < n - 2; j++)
    for (let i = 2; i < n - 2; i++) {
      const k = j * n + i,
        idx = (j + 16) * m + i + 16;
      const y = copy[k]!,
        lane = lanes[k]!;
      if (y < 0.45 || lane < 11 || protectedLand[k]) continue;
      const x = i * 4 - radius,
        z = j * 4 - radius;
      const dx = (copy[k + 1]! - copy[k - 1]!) / 8,
        dz = (copy[k + n]! - copy[k - n]!) / 8;
      const tilt = dx * dx + dz * dz;
      const cut = data.flow[idx]!,
        flow = cut >>> 8,
        load = (cut >>> 4) & 15;
      const hash = Math.imul((k + seed) ^ Math.imul(i, 281), 0x1b873593) ^ (Math.imul(j + seed, 0x5bd1e995) >>> 5);
      const fract = (hash >>> 24) / 255,
        age = 0.5 + 0.5 * Math.sin((x * c + z * s) * 0.021 + phase + 1.43 * Math.cos(z * 0.037 + x * 0.019));
      const fade = sm((lane - 16) / 28) * sm(y / 4) * sm(Math.min(i, j, n - i - 1, n - j - 1) / 15);
      let offset = 0;
      if (tilt > 0.12) {
        const t = planes(x, y, z, age - 0.5),
          bed = t - Math.floor(t);
        const rib = Math.abs(Math.sin((x * c + z * s) * 0.091 + 2.1 * age + phase));
        const stepFace = sm((bed - 0.23) * 3.6) - bed;
        switch (rock) {
          case 'granite':
            offset = 2.9 * (rib ** 3 - 0.4) + 2.2 * stepFace + 0.58 * (fract - 0.5);
            break;
          case 'quartzite':
            offset = 5 * (rib ** 5 - 0.27) + 2.8 * stepFace;
            break;
          case 'chalk':
            offset = 1.35 * stepFace - 2.4 * (1 - rib) ** 3;
            break;
          case 'basalt':
            offset = 4 * stepFace + 1.8 * (Math.floor(rib * 4) / 4 - 0.5);
            break;
          case 'shale':
            offset = 2.8 * stepFace + 0.42 * (fract - 0.5);
            break;
          case 'gneiss':
            offset = 1.7 * Math.sin(t * 4.2 + 1.6 * rib);
            break;
          case 'sandstone':
            offset = 5.3 * stepFace + 0.5 * (fract - 0.5);
            break;
        }
        offset *= sm((tilt - 0.12) * 1.2);
      }
      // The strongest tributaries retain narrow dry beds even after a season without rain.
      const channel = sm((flow - 12) / 39);
      offset += displace(x, z, tilt, y, age) * sm(collar[k]! / 7);
      // Long, gentle benches below the cliffs retain drifts of fines. Relax
      // small undulations only, preserving the fall line through each basin.
      if (tilt < 0.028 && flow < 9 && age < 0.71 && y < 58) {
        const bench = (copy[k - 2]! + copy[k + 2]! + copy[k - 2 * n]! + copy[k + 2 * n]!) * 0.25;
        offset += Math.max(-0.63, Math.min(0.63, bench - y)) * 0.85 * sm(1 - tilt / 0.028) * sm((0.71 - age) * 3.6);
      }
      if (flow > 6) offset -= sm((flow - 6) / 17) * 0.17 * sm(tilt * 16);
      offset += (0.23 * load) / 15 - channel * (0.34 + (wet ? 0.46 : 0.26) * sm(flow / 96));
      if (world.terrain === 'frost') offset += 0.48 * age * sm((0.35 - tilt) * 4) * sm(y / 80);
      heights[k] = Math.min(327.55, Math.max(0.28, y + fade * offset));
      grain[k] = Math.round(255 * age);
      if (tilt > 0.63 || lane < 14 || y < 1 || protectedLand[k + 1] || protectedLand[k + n] || protectedLand[k + n + 1])
        continue;
      // Signed centimetres. Cluster worn hollows and frost heave rather than touching every quad.
      if (channel > 0.1 || fract > 0.68 || age > 0.82)
        lift[k] = Math.round((fract - 0.52) * (age > 0.82 ? 19 : 13) - channel * 8);
    }
  const deposit = talus(world, heights, n, lanes, protectedLand, data.flow);
  return { lift, grain, deposit };
}

/** The four triangles share their parent edges. Feet, tyres and the rendered centre
 * sample the same tent. Its displacement is zero even at a change of tile resolution. */
export function underfoot(detail: Detail, radius: number, floor: Operation['height']) {
  const n = radius / 2 + 1;
  return (x: number, z: number) => {
    const q = (x + radius) * 0.25,
      r = (z + radius) * 0.25,
      i = Math.floor(q),
      j = Math.floor(r),
      u = q - i,
      v = r - j;
    const delta = detail.lift[j * n + i] ?? 0;
    return floor(x, z) + (delta ? 0.02 * delta * Math.min(u, v, 1 - u, 1 - v) : 0);
  };
}
