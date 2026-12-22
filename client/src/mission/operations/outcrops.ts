import type { G, Point } from '../render/g.ts';
import { gridOf, step, random } from './land.ts';
import type { Operation } from './layout.ts';
import { tau, flora, species } from '../field/kit.ts';
import { tone } from './ecology.ts';
import { isRegion } from './districts.ts';
import { gapTo } from './regions.ts';

// Group slopes into joints, fans and windrows. Keep the long faces parallel inside a cell
// but vary the cap and the fracture across the group.
export function outcrops(
  g: G,
  op: Operation,
  wear: Uint8Array,
  x0: number,
  z0: number,
  range: number,
  id: number,
  distant = false,
) {
  const { count, extent } = gridOf(op);
  const r = random(id * 2731 + op.seed);
  const p = op.province,
    wet = p.id === 'briar' || p.id === 'mire',
    ice = p.id === 'tern',
    sand = p.id === 'bastion',
    coal = p.id === 'rusk';
  const plots = isRegion(op) ? op.landmarks : [];
  const clear = (x: number, z: number, span: number) =>
    Math.max(Math.abs(x), Math.abs(z)) < extent &&
    op.roadDistance(x, z) > span + 8 &&
    !op.sites.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (29 + span) ** 2) &&
    !(span > 0 && plots.some((t) => gapTo(t, x, z) < span + 4)) &&
    !wear[Math.round((x + extent) / step) + Math.round((z + extent) / step) * count];
  for (let i = 0; i < (wet ? 11 : 8); i++) {
    const cx = x0 + range * r(),
      cz = z0 + range * r(),
      y0 = op.height(cx, cz);
    if (y0 < -1 || !clear(cx, cz, 0)) continue;
    const tilt = op.land.n(cx, cz, 183, 486) * 3.1;
    if (wet && y0 < 38) {
      const row = op.sites.some((s) => s.kind === 'siphon' && Math.hypot(cx - s.x, cz - s.z) < 81) ? 8 : 0;
      for (let j = 0; j < 14; j++) {
        const x = cx + r() * 21 - 10,
          z = cz + r() * 12 - 6,
          y = op.height(x, z);
        if (!clear(x, z, 0) || y < -0.15) continue;
        const slot = row + (y < 6 ? 1 : (j % 3) + 1),
          img = flora[slot],
          sp = species[slot]!;
        const h = sp.meters * (r() + 1.15) * (y < 8 ? 1.45 : 1);
        if (img && (!distant || h >= 3.4))
          g.sprite(img, x, y - 0.07, z, (h * sp.rect[2]) / sp.rect[3], h, undefined, true);
      }
      continue;
    }
    const big = i < 2 && op.land.n(cx, cz, 96, 45) > 0.42 && !wet;
    const size = big ? 4 + 6 * r() : 0.67 + r() * 1.64;
    const scale = coal ? 1.32 : ice ? 0.85 : sand ? 1.85 : 0.73;
    if (wet && i >= 3) continue;
    for (let k = 0; k < (big ? 5 : 3); k++) {
      const x = cx + (r() - 0.5) * size * 4 + Math.cos(tilt) * k * size * 0.52,
        z = cz + (r() - 0.5) * size * 2 + Math.sin(tilt) * k * size * 0.52;
      const width = size * (0.42 + r() * 0.94),
        y = op.height(x, z);
      if (!clear(x, z, width * 1.8) || y < 0) continue;
      const top = width * scale * (0.44 + r() * 1.15),
        n = big ? 6 : 4;
      const depth = width * (0.48 + 0.35 * r()),
        lean = (r() - 0.38) * 0.58;
      const layers = big ? (sand ? [0, 0.27, 0.34, 0.72, 0.86, 1] : [0, 0.7, 1]) : [0, 1];
      const base = ice ? 0x475864 : p.land[3],
        cap = ice ? 0xd4dde3 : coal ? 0x443534 : p.land[4];
      const phase = tilt + r() * 0.57;
      const ring = layers.map((f, j) =>
        Array.from({ length: n }, (_, v): Point => {
          const a = (v * tau) / n + phase,
            s = (0.81 + r() * 0.32) * (j === 0 ? 1.2 : sand && j % 2 === 0 ? 0.98 : 1 - 0.29 * f);
          // Embed the toe on the downhill side even where a cut is steeper
          // than the boulder itself. A horizontal open base can show daylight.
          const X = x + Math.cos(a) * width * s + top * f * lean,
            Z = z + Math.sin(a) * depth * s;
          const root = j === 0 ? Math.min(y - width, op.height(X, Z) - 0.9 - width * 0.29) : 0;
          return [X, j === 0 ? root : y + top * f + Math.sin(a) * width * 0.14, Z];
        }),
      );
      for (let v = 0; v < n; v++) {
        const j = (v + 1) % n;
        for (let q = 1; q < layers.length; q++) {
          const a = ring[q - 1]!,
            b = ring[q]!;
          const factor =
            ice && q === layers.length - 1 ? 0.77 : sand && q === 2 ? 0.13 : coal ? r() * 0.56 : 0.12 + r() * 0.48;
          g.quad(a[v]!, b[v]!, b[j]!, a[j]!, tone(base, cap, factor, 0.82 + r() * 0.32));
        }
        const topRing = ring.at(-1)!;
        g.tri(topRing[v]!, topRing[j]!, [x + lean * top, y + top * (big ? 1.032 : 1.36), z], cap);
      }
    }
  }

  // Break long smooth cuts along their contours. A bed crosses several
  // offset blocks with a dark fissure and a lighter weathered cap.
  const bed = random((id * 7207) ^ op.seed ^ 0x3912c);
  const base = ice ? 0x455766 : coal ? 0x302323 : p.land[3];
  const cap = ice ? 0xc9d7dc : wet ? 0x747161 : p.land[4];
  const stone = tone(base, cap, ice ? 0.29 : 0.22);
  const crown = tone(base, cap, ice ? 0.81 : sand ? 0.68 : 0.46);
  const seam = tone(base, 0x13171a, 0.45);
  let bands = 0;
  for (let i = 0; i < 27 && bands < 4; i++) {
    const x0b = x0 + range * bed(),
      z0b = z0 + range * bed();
    const y0 = op.height(x0b, z0b);
    if (y0 < 2 || !clear(x0b, z0b, 7)) continue;
    const dx = op.height(x0b + 4, z0b) - op.height(x0b - 4, z0b);
    const dz = op.height(x0b, z0b + 4) - op.height(x0b, z0b - 4);
    const steep = Math.hypot(dx, dz);
    if (steep < 4.7) continue;
    bands++;
    const u = dx / steep,
      v = dz / steep;
    const scale = (0.63 + bed() * 0.53) * Math.min(1.38, 0.63 + steep * 0.04);
    const drift = bed() * 0.16 - 0.08;
    let offset = -9 * scale;
    for (let j = 0; j < 4; j++) {
      const width = (3 + bed() * 5.7) * scale;
      const along = offset + width * 0.5;
      offset += width + bed() * 0.56;
      const outward = (1.25 + bed() * 3.65) * scale;
      const x = x0b - v * along,
        z = z0b + u * along;
      if (!clear(x, z, width * 0.64 + outward)) continue;
      const top = y0 + (1.2 + bed() * 0.72) * scale + along * drift;
      if (Math.abs(op.height(x, z) - top) > 6 * scale) continue;
      const strike = width * (bed() - 0.5) * 0.27;
      const corner = (a: number, w: number, y: number): Point => [x - v * a + u * w, y, z + u * a + v * w];
      const face = (s: number) => {
        const at = width * 0.5 * s;
        const rise = top + at * drift;
        const depth = -outward + strike * s;
        const toe = corner(at, depth - 0.38 * scale, rise);
        const floor = Math.min(op.height(toe[0], toe[2]) - 1.3, rise - 3.8 * scale);
        return [
          corner(at, 2 * scale, Math.min(floor, op.height(x + u * 2 * scale - v * at, z + v * 2 * scale + u * at) - 1)),
          [toe[0], floor, toe[2]] as Point,
          corner(at, depth + 0.28 * scale, rise - 1.23 * scale),
          corner(at, depth + 0.31 * scale, rise - 1.03 * scale),
          corner(at, depth + 0.34 * scale, rise - 0.31 * scale),
          corner(at, depth + 0.85 * scale, rise),
          corner(at, 2 * scale, rise + 0.42 * scale),
        ];
      };
      const A = face(-1),
        B = face(1);
      const panels = [stone, seam, tone(stone, crown, 0.25 + bed() * 0.37), crown, crown];
      for (let k = 1; k < 6; k++) g.quad(A[k]!, A[k + 1]!, B[k + 1]!, B[k]!, panels[k - 1]!);
      for (const side of [A, B])
        for (let k = 1; k < 6; k++) g.tri(side[0]!, side[k]!, side[k + 1]!, k === 2 ? seam : base);
      g.quad(A[0]!, B[0]!, B[6]!, A[6]!, base);
    }
  }
}
