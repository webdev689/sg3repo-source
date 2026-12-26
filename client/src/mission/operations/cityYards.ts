// Lots that are worked rather than lived in: the cooling towers and their hall, the freight yard under its gantry, the
// frame a crane never finished, and the parking decks.
import { cos, sin, tau } from '../field/kit.ts';
import { storey, type Building } from './cityPlan.ts';
import { dispatch, turbineDepth } from './interiors.ts';
import { dispatchFloors } from './storeys.ts';
import { drawFloors } from './roomArt.ts';
import { char, colony, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, walls, type Level, type Look } from './facades.ts';
import { insetKit, bone, coal, frame, lamp, orange, rust, steel, trim, yellow, glazed } from './siteKit.ts';

export const concrete = 0x85867d;

const boxes = [0x8d4a33, 0x3c6163, 0xb08c4b, 0x556052, 0x7b8482, 0x6b3f3c];
/** One freight box with its ribs and doors. */
export function container(c: Colony, x: number, y: number, z: number, long: boolean, seed: number, level: Level): void {
  const col = boxes[Math.floor(hash(seed, 1) * boxes.length)]!;
  const [w, d] = long ? [12.1, 2.44] : [2.44, 12.1];
  c.box(x, y + 1.3, z, w, 2.58, d, col);
  if (level) return;
  const dark = tone(col, 0x15191b, 0.36);
  for (let i = -5; i <= 5; i++)
    if (long) c.box(x + i * 1.05, y + 1.3, z, 0.34, 2.2, d + 0.1, dark);
    else c.box(x, y + 1.3, z + i * 1.05, w + 0.1, 2.2, 0.34, dark);
  for (const s of [-1, 1]) {
    c.box(x, y + 1.3 + s * 1.24, z, w + 0.08, 0.14, d + 0.08, frame);
    if (long) c.box(x + s * 6.06, y + 1.3, z, 0.08, 2.3, 0.1, trim);
    else c.box(x, y + 1.3, z + s * 6.06, 0.1, 2.3, 0.08, trim);
  }
}

/** Where the yard's boxes stand and how many high, in the lot's own frame. */
export function stacks(b: Building): { x: number; z: number; n: number; seed: number }[] {
  const cols = Math.max(1, Math.floor((b.w - 10) / 14.4)),
    rows = Math.max(1, Math.floor((b.d - (b.w > 40 ? 16 : 6)) / 6.6));
  return Array.from({ length: cols * rows }, (_, k) => {
    const i = k % cols,
      j = Math.floor(k / cols);
    return {
      x: -((cols - 1) * 14.4) / 2 + i * 14.4,
      z: -b.d / 2 + 4 + j * 6.6,
      n: Math.floor(hash(b.seed, 8, i, j) * 4.4),
      seed: b.seed + i * 91 + j * 17,
    };
  });
}

export function yard(c: Colony, b: Building, level: Level) {
  const { box, bar, stripe, light } = c;
  const hw = b.w / 2,
    hd = b.d / 2;
  box(0, 0.1, 0, b.w, 0.22, b.d, 0x4c4d4b);
  const long = b.w > 40;
  for (const s of stacks(b))
    for (let k = 0; k < s.n; k++)
      container(c, s.x, 0.2 + k * 2.6, s.z + (hash(s.seed, 9, k) - 0.5) * 0.3, true, s.seed + k, level);
  if (long) {
    // A travelling gantry straddles the stacks.
    const x = hw * (hash(b.seed, 10) - 0.5) * 0.8,
      h = 17,
      z0 = -hd + 1.4,
      z1 = hd - 9;
    for (const s of [-1, 1])
      for (const z of [z0, z1]) {
        bar([x + s * 4.4, 0.2, z], [x + s * 1.7, h, z], 0.42, 0xb98634, 4);
        box(x + s * 4.4, 0.6, z, 2.6, 1, 1, frame);
      }
    for (const z of [z0, z1]) {
      box(x, h * 0.45, z, 6.2, 0.6, 0.6, 0xb98634);
      box(0, 0.24, z, b.w - 3, 0.16, 0.24, steel);
    }
    for (const s of [-1, 1]) box(x + s * 1.7, h + 0.7, (z0 + z1) / 2, 0.9, 1.7, z1 - z0 + 9, 0xb98634);
    const t = (hash(b.seed, 11) - 0.3) * (z1 - z0) * 0.7;
    box(x, h + 1.9, t, 4.8, 1.6, 3.4, frame);
    box(x + 2.8, h - 1.2, t + 2.8, 2.2, 2.4, 2.4, 0x2f4f55);
    if (level < 2) {
      for (const s of [-1, 1]) bar([x + s, h, t], [x + s, 9.6, t], 0.07, coal, 3);
      container(c, x, 6.8, t, true, b.seed + 5, level);
      for (const s of [-1, 1]) stripe(x + s * 1.7, h + 0.4, z1 + 4.6, 0.9);
    }
    const office = dispatch(b)!;
    if (level < 2)
      drawFloors(
        colony(insetKit(c, office.x, 0, 0, b.seed), c.terrain),
        dispatchFloors(office.room),
        true,
        level ? 20 : undefined,
      );
    else box(office.x, 2, office.room.z, 9, 4, 5.4, c.paint);
    box(office.x, 4.2, office.room.z, 9.6, 0.4, 6, frame);
  }
  if (level < 2) for (const s of [-1, 1]) light(s * (hw - 1.2), hd - 1.4, 11, s < 0);
  if (level === 0) for (let i = 0; i < 6; i++) box(-hw + 2 + (i * (b.w - 4)) / 6, 0.225, hd - 5, 0.18, 0.02, 7, yellow);
}

export function works(c: Colony, b: Building, level: Level) {
  const { box, bar, drum, skin, stain, paint, accent, wallTint } = c;
  const hw = b.w / 2,
    hd = b.d / 2,
    n = level === 2 ? 10 : 18;
  const r = Math.min(15.5, hw * 0.44, hd * 0.44);
  if (level < 2)
    for (let i = 0; i < 4; i++)
      stain((hash(b.seed, 1, i) - 0.5) * b.w * 0.7, (hash(b.seed, 2, i) - 0.5) * b.d * 0.7, 7, 5, 0x3a3a38, 0.17);
  // Two cooling towers. Their waisted shells stand on legs over a basin.
  for (const s of [-1, 1]) {
    const x = s * (hw - r - 1.5),
      z = -hd + r + 1.5,
      h = 47 + 7 * hash(b.seed, 3, s + 1);
    drum(x, z, 0.1, 0.9, r + 0.7, concrete, n);
    const ring: readonly [number, number][] = [
      [3.4, 1],
      [h * 0.3, 0.8],
      [h * 0.55, 0.66],
      [h * 0.78, 0.63],
      [h, 0.69],
    ];
    for (let i = 1; i < ring.length; i++) {
      const [y0, k0] = ring[i - 1]!,
        [y1, k1] = ring[i]!;
      skin(
        x,
        z,
        y0,
        y1,
        r * k0,
        r * k1,
        i === 4 ? accent : wallTint,
        i === 4 ? bone : tone(wallTint, 0x4a4a46, 0.22),
        n,
      );
      skin(x, z, y1, y0, r * k1 - 0.5, r * k0 - 0.5, tone(wallTint, 0x24282a, 0.62), undefined, n);
    }
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        q = ((i + 0.5) * tau) / n;
      bar(
        [x + r * 1.04 * sin(q), 0.6, z + r * 1.04 * cos(q)],
        [x + r * sin(a), 3.6, z + r * cos(a)],
        0.24,
        concrete,
        3,
      );
      if (level < 2)
        bar(
          [x + r * 1.04 * sin(a), 0.6, z + r * 1.04 * cos(a)],
          [x + r * sin(q), 3.6, z + r * cos(q)],
          0.24,
          concrete,
          3,
        );
    }
  }
  // The turbine hall runs across the front with two flues at its end.
  const w = b.w - 6,
    d = turbineDepth(b),
    z = hd - d / 2 - 2;
  box(0, 7.5, z, w, 15, d, tone(wallTint, 0x47514f, 0.4));
  box(0, 15.2, z, w + 0.8, 0.7, d + 0.8, paint);
  box(0, 16.8, z, w - 8, 2.6, d * 0.42, steel);
  box(0, 18.2, z, w - 7, 0.4, d * 0.5, paint);
  if (level < 2) {
    const f = walls(c, w / 2, d / 2, 0, z);
    for (let s = 0; s < 4; s++) {
      const L = f.len(s),
        m = Math.max(2, Math.round((2 * L) / 5));
      for (let i = 0; i < m; i++) {
        const u = -L + ((i + 0.5) * 2 * L) / m;
        f.pane(s, u - 1.5, u + 1.5, 5, 13.4, 0.05, hash(b.seed, 4, s, i) < 0.24 ? lamp : glazed(0x4d6c70));
        if (level === 0) for (let k = 0; k < 5; k++) f.slab(s, u, 5 + k * 2.1, 0.12, 3.1, 0.14, 0.12, frame);
        f.slab(s, u + L / m, 7.4, 0.24, 0.8, 14.8, 0.5, tone(wallTint, 0x2b3234, 0.5));
      }
      f.slab(s, 0, 1.2, 0.18, 2 * L, 2.4, 0.36, coal);
    }
  }
  for (const k of [0, 1]) {
    const x = hw - 8 - k * 7;
    drum(x, z - d / 2 - 3.4, 0, 58 - k * 9, 1.7 - k * 0.3, concrete, level === 2 ? 6 : 10);
    for (let i = 0; i < 3; i++)
      drum(
        x,
        z - d / 2 - 3.4,
        57 - k * 9 - i * 5,
        59 - k * 9 - i * 5,
        1.86 - k * 0.3,
        i % 2 ? bone : accent,
        level === 2 ? 6 : 10,
      );
  }
  if (level === 2) return;
  // Pipes cross from the hall to the basins on a rack.
  for (let i = 0; i < 4; i++) {
    const y = 5.4 + (i >> 1) * 1.1,
      x = -4 + (i % 2) * 1.3;
    bar([x, y, z - d / 2], [x, y, -hd + r], 0.42, i % 3 ? wallTint : rust, 6);
  }
  for (let v = -hd + r; v < z - d / 2; v += 7) {
    for (const s of [-1, 1]) box(-3.4 + s * 1.9, 2.7, v, 0.34, 5.4, 0.34, frame);
    box(-3.4, 5, v, 4.4, 0.34, 0.4, frame);
  }
  c.tank(hw - 7, z - d / 2 - 12, 8, 3.4);
  c.caseLine(-hw + 5, hd - 1.4, 5);
}

export function site(c: Colony, b: Building, level: Level, look: Look, inside = false) {
  const { box, bar } = c;
  const hw = b.w / 2 - 1.4,
    hd = b.d / 2 - 1.4,
    floors = b.floors;
  // Plates and columns, the core two lifts ahead of them.
  const nx = Math.max(2, Math.round(hw / 3)),
    nz = Math.max(2, Math.round(hd / 3));
  for (let j = 0; j < floors; j++) {
    const y = j * storey,
      part = j === floors - 1 ? 0.55 : 1;
    if (!inside)
      box(-hw * (1 - part), y + storey - 0.16, 0, 2 * hw * part, 0.34, 2 * hd, tone(concrete, 0x5d5a52, 0.3));
    for (let i = 0; i <= nx; i++)
      for (let k = 0; k <= nz; k++) {
        const x = -hw + 0.4 + ((2 * hw - 0.8) * i) / nx,
          z = -hd + 0.4 + ((2 * hd - 0.8) * k) / nz;
        if ((i > 0 && i < nx && k > 0 && k < nz) || (part < 1 && x > hw * 0.1)) continue;
        box(x, y + storey / 2, z, 0.56, storey, 0.56, concrete);
      }
    if (level === 0 && j)
      for (const s of [-1, 1]) {
        box(0, y + 0.9, s * (hd - 0.05), 2 * hw, 0.08, 0.08, orange);
        if (hash(b.seed, 16, j, s + 1) < 0.5)
          box(
            (hash(b.seed, 17, j) - 0.5) * hw,
            y + 1.7,
            s * (hd + 0.1),
            hw * 0.8,
            3,
            0.05,
            tone(c.accent, 0xc4c3ae, 0.5),
          );
      }
  }
  const top = floors * storey;
  box(hw - 1.42, top / 2 + 3.5, hd - 1.42, 2.8, top + 7, 2.8, concrete);
  // The crane: mast, jib, counterweight and a load that was never set down.
  const x = hw + 0.2,
    z = -hd - 0.2,
    h = top + 19,
    a = hash(b.seed, 18) * tau,
    ux = cos(a),
    uz = sin(a);
  const m = level === 2 ? 3 : Math.round(h / 4);
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      bar([x + s * 0.9, 0, z + e * 0.9], [x + s * 0.9, h, z + e * 0.9], 0.17, yellow, 4);
      if (level < 2)
        for (let i = 0; i < m; i++) {
          const y0 = (h * i) / m,
            y1 = (h * (i + 1)) / m;
          bar([x + s * 0.9, y0, z + e * 0.9], [x - s * 0.9 * e * s, y1, z + e * 0.9 * e * s], 0.08, yellow, 3);
        }
    }
  box(x, h + 1.2, z, 2.6, 2.4, 2.6, look.metal, a);
  for (const s of [-1, 1]) {
    const px = -uz * 0.7 * s,
      pz = ux * 0.7 * s;
    bar([x - ux * 13 + px, h + 2.5, z - uz * 13 + pz], [x + ux * 38 + px, h + 2.5, z + uz * 38 + pz], 0.2, yellow, 4);
    if (level < 2)
      for (let i = 0; i < 12; i++)
        bar(
          [x + ux * i * 3 + px, h + 2.5, z + uz * i * 3 + pz],
          [x + ux * (i * 3 + 1.5), h + 4.1, z + uz * (i * 3 + 1.5)],
          0.09,
          yellow,
          3,
        );
  }
  bar([x, h + 2.4, z], [x, h + 9, z], 0.5, yellow, 4);
  bar([x, h + 9, z], [x + ux * 30, h + 3.4, z + uz * 30], 0.09, coal, 3);
  bar([x, h + 9, z], [x - ux * 12, h + 2.8, z - uz * 12], 0.09, coal, 3);
  box(x - ux * 11.4, h + 1.7, z - uz * 11.4, 3.4, 2.6, 2.4, 0x55574f, a);
  bar([x + ux * 24, h + 2.4, z + uz * 24], [x + ux * 24, h - 9, z + uz * 24], 0.07, coal, 3);
  box(x + ux * 24, h - 9.6, z + uz * 24, 5.6, 0.5, 1.4, rust, a + 0.4);
  if (level) return;
  for (let i = 0; i < Math.floor(b.w / 3); i++) {
    const at = -b.w / 2 + 1.5 + i * 3;
    if (Math.abs(at) > 4) box(at, 1.2, b.d / 2 - 0.2, 2.9, 2.2, 0.12, i % 4 === 1 ? c.accent : 0x7e837a);
  }
  if (hw > 12) c.caseLine(-hw + 2, hd - 2, 3);
}

export function deck(c: Colony, b: Building, level: Level, _look: Look, inside = false) {
  const { box, bar, accent, paint } = c;
  const hw = b.w / 2,
    hd = b.d / 2,
    n = 4,
    h = 3.1;
  for (let j = 0; j <= n; j++) {
    const y = j * h;
    if (j && !inside) box(0, y - 0.12, 0, b.w, 0.24, b.d, concrete);
    if (j && level < 2 && !inside)
      for (const s of [-1, 1]) {
        box(0, y + 0.62, s * (hd - 0.12), b.w, 0.86, 0.22, j % 2 ? paint : concrete);
        box(s * (hw - 0.12), y + 0.62, 0, 0.22, 0.86, b.d, j % 2 ? paint : concrete);
      }
    if (j === n || level === 2) continue;
    const m = Math.max(2, Math.round(hw / 3.4));
    for (let i = 0; i <= m; i++)
      for (const s of [-1, 0, 1]) {
        const x = -hw + 0.5 + ((b.w - 1) * i) / m;
        if (inside && Math.abs(x) < 6) continue;
        box(x, y + h / 2, s * (hd - 0.6), 0.55, h, 0.55, concrete);
      }
    if (!inside && (j < n - 1 || level))
      bar([-hw * 0.6, y + 0.2, hd * 0.5], [hw * 0.6, y + h, hd * 0.5], 0.3, concrete, 4);
  }
  if (level === 2) box(0, (n * h) / 2, 0, b.w - 2, n * h - 0.4, b.d - 2, 0x32383a);
  box(hw - 2.2, (n * h + 3) / 2, hd - 2.2, 4, n * h + 3, 4, paint);
  box(hw - 2.2, n * h + 3.1, hd - 2.2, 4.4, 0.3, 4.4, frame);
  if (level < 2) {
    box(hw - 2.2, n * h - 0.2, hd - 0.14, 2.6, 2.6, 0.12, accent);
    box(hw - 2, n * h - 0.2, hd - 0.06, 0.5, 1.9, 0.12, bone);
    box(hw - 2.7, n * h + 0.3, hd - 0.06, 1, 0.9, 0.12, bone);
  }
  if (level) return;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i < Math.floor(b.w / 3.2) - 1; i++) {
      if (hash(b.seed, 19, i, j) > 0.4) continue;
      const x = -hw + 3 + i * 3.2,
        y = j * h + 0.2,
        col = [0x7b8583, 0x9c5a3c, 0x3f5b63, 0x5b5f52][Math.floor(hash(b.seed, 20, i, j) * 4)]!;
      if (Math.abs(x) < 6.5 || x > hw - 5.3) continue;
      box(x, y + 0.62, hd - 3.4, 1.8, 0.72, 4.3, col);
      box(x, y + 1.2, hd - 3.6, 1.56, 0.56, 2.2, 0x26363a);
      box(x, y + 0.24, hd - 3.4, 1.9, 0.44, 3.6, char);
    }
  for (let i = 0; i < Math.floor(b.w / 3.2); i++) box(-hw + 1.4 + i * 3.2, n * h + 0.2, hd - 3.4, 0.12, 0.03, 5, bone);
}
