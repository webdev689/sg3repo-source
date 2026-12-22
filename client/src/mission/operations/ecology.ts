import { depthOf } from '../scene/fragments.ts';
import type { Cut } from './fieldDamage.ts';
// Shadows and the wrist survey use the same colour field as the rendered triangles.
import { cl, mix, sm, flora, species, tau } from '../field/kit.ts';
import { rock, crystal } from '../field/terrain.ts';
import type { G, Point } from '../render/g.ts';
import { gridOf, random, step } from './land.ts';
import { zones, tint, isRegion } from './districts.ts';
import type { Operation } from './layout.ts';

export function tone(a: number, b: number, t: number, shade = 1) {
  function value(n: number) {
    return Math.max(0, Math.min(255, Math.round(mix((a >> n) & 255, (b >> n) & 255, t) * shade)));
  }
  return (value(16) << 16) | (value(8) << 8) | value(0);
}
export function paintField(op: Operation) {
  const { count, extent } = gridOf(op);
  const { heights: h, land, province: p } = op;
  const albedo = new Uint32Array(h.length);
  const wear = isRegion(op) ? op.reserved.slice() : new Uint8Array(h.length);
  const mask = zones(op);
  const shore =
    p.id === 'rusk' || land.formation === 'Lava branches' ? 0x492523 : p.id === 'tern' ? 0x728995 : 0x655342;
  const beds = p.id === 'bastion' ? 0xe3a262 : p.id === 'tern' ? 0x8ba5c0 : p.id === 'rusk' ? 0x934728 : p.land[4];
  for (const line of op.trails)
    for (const v of line) wear[Math.round((v.x + extent) / step) + count * Math.round((v.z + extent) / step)] = 1;
  for (let j = 0; j < count; j++)
    for (let i = 0; i < count; i++) {
      const idx = i + j * count,
        x = i * step - extent,
        z = j * step - extent,
        y = h[idx]!;
      const dx = (h[idx + (i < count - 1 ? 1 : 0)]! - h[idx - (i ? 1 : 0)]!) / (step * 2);
      const dz = (h[idx + (j < count - 1 ? count : 0)]! - h[idx - (j ? count : 0)]!) / (step * 2);
      const tilt = Math.sqrt(dx * dx + dz * dz),
        grain = land.grain(x, z);
      const g = land.n(x, z, 94, 392),
        shelf = Math.sin(y * 0.77 + x * 0.013 - z * 0.009 + g);
      const field = mix(g, grain, 0.38),
        level = (y + field * 30) / 95;
      let colour = tone(
        p.land[1],
        p.land[2],
        p.id === 'tern' ? sm((level - 0.31) * 3) : sm((field - 0.12) * 1.26 + level * 0.23),
      );
      colour = tone(p.land[0], colour, sm((y + 4 * grain - 1) / 10));
      if (p.id === 'briar' || p.id === 'mire') colour = tone(colour, 0x30483b, sm((g - 0.55) * 3.8) * 0.65);
      const cut = sm((tilt - 0.28 + grain * 0.14) * 1.8);
      colour = tone(colour, tone(p.land[3], p.land[4], 0.18 + shelf * 0.12 + g * 0.17), cut);
      if (y > 75) colour = tone(colour, p.land[4], sm((y - 75) / 83) * (0.8 - cut * 0.63));
      const zone = mask[idx]!;
      if (zone && zone !== 6)
        colour = tone(
          colour,
          tint[zone]!,
          (zone === 5 ? 0.62 : zone === 4 ? 0.76 : zone === 2 ? 0.5 : zone === 8 ? 0.79 : 0.38) * (1 - 0.5 * cut),
        );
      if (zone === 4) colour = tone(colour, 0x59492e, 0.3 + 0.16 * Math.sin(x * 0.47 + z * 0.11));
      if (zone === 6) colour = tone(colour, 0x68594a, 0.65);
      if (wear[idx] === 1 || wear[idx] === 3) colour = tone(colour, p.id === 'tern' ? 0x8396a0 : 0x916649, 0.46);
      // Bedding follows a gently folded plane through the slopes. Use wide layers on
      // very steep ground so each band spans several four-metre samples.
      if (cut > 0) {
        const rise = y + x * 0.051 - z * 0.036 + 26 * g + 8 * grain;
        const band = 0.5 + 0.5 * Math.sin(0.152 * rise + 0.88 * Math.sin(rise * 0.05));
        const exposed = sm((band - 0.38) * 2.1) * sm((grain - 0.205) * 2.65);
        const seam = sm((0.26 - band) * 4);
        colour = tone(colour, beds, cut * exposed * (p.id === 'bastion' ? 0.4 : 0.24), 1 - cut * 0.19 * seam);
      }
      if (zone !== 6 && y < 6) {
        const bank = sm((4.8 + 4.5 * (grain - 0.5) - y) * 0.38);
        colour = tone(colour, shore, 0.55 * bank, 1 - 0.23 * bank);
      }
      // Dust and disturbed earth continue past the shoulder in irregular patches,
      // tapering to the local soil before the trees and undergrowth close in.
      const verge = op.lanes[idx]!;
      if (verge < 20 && zone !== 6 && y > 1) {
        const blend = sm((14.5 + 8 * (grain - 0.5) - verge) * 0.14) * (1 - cut);
        const gravel =
          p.id === 'tern' ? 0x8b8985 : p.id === 'bastion' ? 0xb17c4d : p.id === 'rusk' ? 0x4a3932 : 0x716047;
        colour = tone(colour, gravel, 0.53 * blend);
      }
      // Sweep back towards the local solar bearing. Narrow crevices stay in shade.
      let occlusion = 0;
      for (let k = 2; k <= 42 && j >= k && i >= k * 0.56; k += k < 9 ? 2 : 4) {
        const peak = h[idx - k * count - Math.round(k * 0.56)]!;
        occlusion = Math.max(occlusion, (peak - y) / ((k + 1) * step) - 0.26);
      }
      const lambert = (0.54 * dx + 0.88 * dz + 0.4) / Math.sqrt(1 + tilt * tilt);
      const factor =
        (0.82 + 0.34 * lambert + 0.22 * (grain - 0.5) + cut * 0.043 * shelf) * (1 - 0.27 * cl(occlusion * 2.2));
      albedo[idx] = tone(colour, colour, 0, factor);
    }
  return { albedo, wear, mask };
}

export function groundTile(
  g: G,
  op: Operation,
  paint: ReturnType<typeof paintField>,
  a: number,
  b: number,
  size: number,
  distant = false,
  cuts?: readonly Cut[],
) {
  const { count, extent } = gridOf(op);
  const { heights, province, land } = op;
  const r = random(op.seed + a * 301 + b * 7393);
  // The field kit's loose stones and crystal spikes put their two foot
  // vertices first on each side quad. Extend the hidden skirt on the low
  // side of a cut so the open underside cannot show through it.
  const sunk = ([x, y, z]: Point): Point => [x, Math.min(y, op.height(x, z) - 0.52), z];
  const rooted: Pick<G, 'quad' | 'tri' | 'rod'> = {
    quad(a, b, c, d, col) {
      g.quad(sunk(a), sunk(b), c, d, col);
    },
    tri(a, b, c, col) {
      g.tri(a, b, c, col);
    },
    rod(a, b, width, col, n) {
      g.rod(a, b, width, col, n);
    },
  };
  // Bake contact shade into the existing cell, instead of laying a nearly
  // coplanar triangle under a trunk. Triangle depth and terrain stay identical.
  const shade = new Float32Array(size * size);
  const shadow = (x: number, z: number, width: number, amount: number) => {
    const u = (x + extent) / step - a - 0.5,
      v = (z + extent) / step - b - 0.5,
      reach = Math.min(2.8, 0.88 + width * 0.099);
    for (let j = Math.max(0, Math.ceil(v - reach)); j < Math.min(size, v + reach); j++) {
      for (let i = Math.max(0, Math.ceil(u - reach)); i < Math.min(size, u + reach); i++) {
        const k = j * size + i;
        const d = ((i - u) ** 2 + (j - v) ** 2) / (reach * reach);
        shade[k] = Math.max(shade[k]!, amount * (1 - d));
      }
    }
  };
  // Three scales of colony. A plant can survive only where its roots, slope and moisture agree.
  const wild = province.id === 'briar' || province.id === 'mire',
    infested = province.id === 'suture';
  // The candidate count, RNG calls, and the shape of every rock, tree and
  // crystal remain identical on either side of the view-distance threshold.
  const density = wild ? 364 : infested ? 123 : 97;
  const vent = op.sites.find((v) => v.kind === 'siphon')!;
  for (let k = 0; k < density; k++) {
    const x = (a + r() * size) * step - extent,
      z = (b + r() * size) * step - extent;
    const y = op.height(x, z),
      lane = op.roadDistance(x, z);
    if (lane < 7.7 || y < -0.15) continue;
    const nearest = Math.round((x + extent) / step) + Math.round((z + extent) / step) * count;
    if (paint.wear[nearest] || op.sites.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 30 ** 2)) continue;
    const belt = paint.mask[nearest]!;
    if (belt === 4 || belt === 6) continue;
    const q = land.n(x, z, 84, 392),
      cluster = land.grain(x, z);
    const slope =
      (Math.abs(op.height(x + 2, z) - op.height(x - 2, z)) + Math.abs(op.height(x, z + 2) - op.height(x, z - 2))) *
      0.25;
    const axis =
      belt === 5 || (infested && cluster > 0.52) || (Math.hypot(vent.x - x, vent.z - z) < 88 && cluster > 0.32);
    if (axis && r() < 0.12 && lane > 13 && slope < 0.82) {
      const height = 3 + 14 * r() ** 2 + (infested ? 8 * q : 0);
      shadow(x, z, height * 0.4, 0.26);
      for (let t = 0; t < 3; t++) {
        const u = x + (r() - 0.5) * 5,
          v = z + (r() - 0.5) * 5,
          H = height * (t === 0 ? 1 : 0.18 + r() * 0.56);
        crystal(
          rooted as G,
          u,
          op.height(u, v) - 0.38,
          v,
          H,
          H * (0.082 + r() * 0.09),
          H * (0.42 - r() * 0.57),
          H * (r() - 0.4) * 0.53,
          t === 0,
        );
      }
      continue;
    }
    if (slope < 1.21 && k % 7 === 0 && (slope > 0.43 || cluster > 0.6 || (!wild && r() < 0.6))) {
      const w = Math.min(lane - 6, 0.66 + r() ** 2 * (slope > 0.65 ? 7 : 3.6));
      shadow(x, z, w, 0.19);
      if (w > 1.5 && province.id !== 'briar' && province.id !== 'mire') {
        const top = province.id === 'tern' ? 0xc4dbe0 : province.land[4];
        const h = w * (0.48 + Math.min(slope, 1.8) * 0.44) * (province.id === 'bastion' ? 1.85 : 1),
          color = province.land[3],
          tilt = r() * 0.36;
        const pt = (i: number, m: number, y0: number): Point => {
          const angle = (i * tau) / 6 + 0.3;
          m *= 0.9 + 0.21 * Math.sin(angle * 2 + z);
          return [
            x + Math.cos(angle) * m * w + y0 * tilt,
            y + y0 + 0.1 * Math.sin(angle) * m * w,
            z + Math.sin(angle) * w * 0.78 * m,
          ];
        };
        for (let j = 0; j < 6; j++) {
          const l = pt(j, 0.83, h * 0.68),
            o = pt(j + 1, 0.83, h * 0.68);
          g.quad(sunk(pt(j, 1, -w * 0.84)), l, o, sunk(pt(j + 1, 1, -w * 0.84)), tone(color, top, r() * 0.22));
          g.quad(l, pt(j, 0.61, h), pt(j + 1, 0.61, h), o, tone(color, top, 0.35 + r() * 0.2));
          g.tri(pt(j, 0.61, h), pt(j + 1, 0.61, h), [x + h * tilt, y + h * 1.05, z], top);
        }
      } else rock(rooted as G, x, y - w * 0.21, z, w, w * (0.48 + r() * 0.8), w * 0.86, true);
      continue;
    }
    if (
      slope > 0.88 ||
      (!axis && ((!wild && q < 0.47) || (province.id === 'tern' && y > 36) || (province.id === 'rusk' && r() < 0.68)))
    )
      continue;
    const grove =
      (wild || belt === 11) && (q > 0.32 || belt === 2) && (!axis || r() < 0.22) && y > 2 && y < 86 && slope < 0.51;
    const row = axis ? 8 : wild && y < 77 && belt !== 11 ? 0 : 4;
    const type =
      row +
      ((grove && r() < (belt === 2 ? 0.79 : belt === 1 ? 0.13 : 0.4)) || (!wild && r() < 0.14)
        ? 0
        : y < 4
          ? 1
          : 1 + Math.floor(r() * 3));
    const plant = flora[type],
      sp = species[type]!;
    const h = sp.meters * (belt === 2 ? 1.35 : 1) * (0.65 + r() * 0.92) * (type % 4 === 0 ? 1.05 + q : 1.3);
    const w = (h * sp.rect[2]) / sp.rect[3];
    if (type % 4 === 0) shadow(x + w * 0.08, z + w * 0.13, w, 0.32);
    // Only omit plants after the wind shader has brought them below the soil.
    if (!plant || (distant && h < 3.4)) continue;
    g.sprite(plant, x, y - 0.042 * h, z, w, h, undefined, true);
  }
  let wet = false;
  for (let j = b; j < b + size; j++)
    for (let i = a; i < a + size; i++) {
      const n = j * count + i,
        x = i * step - extent,
        z = j * step - extent;
      const u: Point = [x, heights[n]!, z],
        v: Point = [x + step, heights[n + 1]!, z],
        w: Point = [x, heights[n + count]!, z + step],
        q: Point = [x + step, heights[n + count + 1]!, z + step];
      const h = Math.min(u[1], v[1], w[1], q[1]);
      if (h < 0) wet = true;
      if (Math.max(u[1], v[1], w[1], q[1]) < -0.05) continue;
      const color = paint.albedo[n]!,
        other = paint.albedo[n + count + 1]!;
      const edge = tone(paint.albedo[n + count]!, paint.albedo[n + 1]!, 0.5);
      const scale = 1 - shade[(j - b) * size + i - a]!;
      // A 2.6 m blast is smaller than the 4 m grid. Refine the two
      // original triangles locally so even a strike between vertices cuts
      // the visible ground. Boundary vertices sample the same height plane.
      const near = cuts?.filter(
        (p) => p.x + p.radius > u[0] && p.x - p.radius < q[0] && p.z + p.radius > u[2] && p.z - p.radius < q[2],
      );
      if (near?.length) {
        const at = (a: number, b: number): Point => {
          const x = u[0] + a * 0.4,
            z = u[2] + b * 0.4;
          return [x, op.height(x, z) - depthOf(near, x, z), z];
        };
        const patch = (a: Point, b: Point, c: Point, base: number) => {
          const x = (a[0] + b[0] + c[0]) / 3,
            z = (a[2] + b[2] + c[2]) / 3;
          const inset = depthOf(near, x, z);
          const mix = Math.min(1, inset * 21);
          const slag = tone(0x694330, 0x241e1b, Math.min(1, inset * 4), 0.91 + 0.1 * Math.sin(x * 39 + z * 134));
          g.tri(a, b, c, tone(base, slag, mix));
        };
        for (let b = 0; b < 10; b++)
          for (let a = 0; a < 10; a++) {
            const left = at(a, b),
              right = at(a + 1, b),
              back = at(a, b + 1),
              end = at(a + 1, b + 1);
            patch(left, back, right, tone(edge, a + b < 10 ? color : other, 0.36, scale));
            patch(right, back, end, tone(edge, a + b < 9 ? color : other, 0.36, scale));
          }
        continue;
      }
      g.tri(u, w, v, tone(edge, color, 0.36, scale));
      g.tri(v, w, q, tone(edge, other, 0.36, scale));
    }
  if (wet) {
    const x = a * step - extent,
      z = b * step - extent,
      d = size * step;
    g.quad([x, 0, z], [x, 0, z + d], [x + d, 0, z + d], [x + d, 0, z], province.water);
  }
}

// Beyond the mission boundary the sampling step opens out, while the inner seam retains every vertex.
export function backdrop(g: G, op: Operation, chunk = 32) {
  const p = op.province;
  const { extent } = gridOf(op);
  // Match the edge lengths of the inner water quads. The backdrop terrain
  // changes resolution twice beyond the border. Sampling water on those
  // smaller edges would create T-junctions along the entire outer tile.
  const span = chunk * step,
    border = Math.ceil(1056 / span);
  const width = (2 * extent) / span + 2 * border;
  const sea = new Uint8Array(width * width);
  const origin = -extent - border * span;
  const axes: number[] = [];
  for (let t = 0; t <= extent + 1056; t += t < extent ? 4 : t < extent + 224 ? 16 : 32) axes.push(t);
  const grid = [
    ...axes
      .slice(1)
      .reverse()
      .map((x) => -x),
    ...axes,
  ];
  const value = (x: number, z: number): Point => [
    x,
    Math.abs(x) <= extent && Math.abs(z) <= extent ? op.height(x, z) : op.raw(x, z),
    z,
  ];
  for (let i = 1; i < grid.length; i++)
    for (let j = 1; j < grid.length; j++) {
      const x = grid[i - 1]!,
        z = grid[j - 1]!,
        u = grid[i]!,
        v = grid[j]!;
      if (x >= -extent && z >= -extent && u <= extent && v <= extent) continue;
      const a = value(x, z),
        b = value(x, v),
        c = value(u, z),
        d = value(u, v);
      if (Math.min(a[1], b[1], c[1], d[1]) < 0) {
        const col = Math.floor((x - origin) / span),
          row = Math.floor((z - origin) / span);
        sea[row * width + col] = 1;
        if (Math.max(a[1], b[1], c[1], d[1]) < -0.05) continue;
      }
      const shade = 0.67 + 0.4 * op.land.n(x, z, 83, 66);
      const color = tone(p.land[3], p.land[4], sm((a[1] - 125) / 210), shade);
      g.tri(a, b, c, color);
      g.tri(b, c, d, color);
    }

  for (let k = 0; k < sea.length; k++)
    if (sea[k]) {
      const x = origin + (k % width) * span,
        z = origin + Math.floor(k / width) * span;
      g.quad([x, 0, z], [x, 0, z + span], [x + span, 0, z + span], [x + span, 0, z], p.water);
    }
}
