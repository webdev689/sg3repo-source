// The four legs follow the original ankle and deck contacts. The exposed tarsus at the bottom of
// each leg still belongs to the atlas, including on the lifted and dragging foot of a wounded walk.
import type { BossCel, Flank, Motion } from './bossForms.ts';
import { type Ink, type XY, basalt, bone, frost, gold, horn, iron, mix, red, royal, shade } from './bossInk.ts';

const { max, min, sin } = Math;

export function foot(cel: BossCel, side: number, rear: boolean): XY {
  const [x, y, weight] = cel.contacts[(side < 0 ? 0 : 2) + Number(rear)]!;
  return [x, y - 11 - (cel.action === 'walk' ? 13 * (1 - weight) : 0)];
}

function guard(g: Ink, m: Motion, f: Flank, greave: XY) {
  const {
    side: s,
    palm: [x, y],
    reach,
  } = f;
  const at = (u: number, v: number): XY => [x + s * u, y + v];
  const outside = min(x - 2, g.w - 2 - x);
  const [kx, ky] = greave;
  const plate = (u: number, v: number): XY => [kx + u * s, ky + v];
  g.shard(plate(4, 4), plate(-5, -18), 9.2, basalt, 0.53);
  g.shard(plate(1, 10), plate(4, -14), 7, iron, 0.33);
  g.shard(plate(-2, -4), plate(9, -17), 3.1, red, 0.32 + m.flare);
  g.line(plate(4, -8), plate(-3, 1), shade(basalt, 1));
  g.line(plate(4, -7), plate(-3, 2), shade(basalt, 5));
  const spread = s === 1 ? 1 : 0.82;
  // The outer, heavy abutment travels with the wrist. Shutter plates overlap down the wrist.
  for (let j = 0; j < 3; j++) {
    const high = (32 - j * 11) * (1 - 0.67 * reach);
    const a = at(-4, -high),
      b = at(min(outside, 18 * spread), -high - 8 + 6 * reach),
      c = at(5, 16 - high),
      d = at(-9, 9 - high);
    const ridge = at(5, 1 - high);
    g.triangle(a, b, c, shade(basalt, j + 2));
    g.triangle(a, d, c, shade(iron, 3.2));
    g.triangle(a, ridge, b, shade(iron, 5.7 - j * 0.25));
    g.triangle(ridge, b, c, shade(iron, 3.89 - j * 0.28));
    g.line(d, a, shade(iron, 1));
    g.line(a, b, shade(basalt, 7));
    g.line(ridge, b, shade(iron, 6));
    const gouge = mix(a, c, 0.4);
    g.line(gouge, mix(ridge, c, 0.5), shade(iron, 1));
    g.line(mix(b, ridge, 0.3), mix(b, c, 0.3), shade(basalt, 3));
    g.dot(...mix(a, b, 0.3), shade(basalt, 8));
    g.shard(at(4, -high - 1), at(min(outside, 14 + j * 3), -high - 16), 3.5, red, 0.1 + m.flare);
    g.line(at(-5, 3 - high), at(3, 10 - high), shade(basalt, 1));
  }
}

function sickle(g: Ink, m: Motion, f: Flank) {
  const {
    side: s,
    broken,
    palm: [px, py],
    reach,
    shoulder: [sx, sy],
  } = f;
  const span = min(47, s < 0 ? sx - 3 : g.w - sx - 3);
  const at = (u: number, v: number): XY => [sx + s * u, sy + v];
  // A broad cutting edge sweeps across four broad facets. It folds back against the bracing arm.
  const high = min(sy - 9, (broken ? 28 : 52 + s * 3) + m.beat - reach * 16);
  const base = at(13, -7);
  const outside = at(span - 1, -high * 0.59),
    elbow = at(span - 14, -high * 0.32);
  g.chain([base, elbow, outside], [7, 10, 6], iron);
  g.shard(base, at(span - 12, -high * 0.15), 8, horn, 0.39);
  g.shard(at(14, -5), outside, 7.5, frost, -0.37 + m.flare);
  const sweep: XY[] = [
    at(span - 9, -high * 0.36),
    outside,
    at(span - 5, -high * 0.82),
    at(span - 17, -high * 0.99),
    at(span - 31, -high),
    at(broken ? 16 : 3, -high * 0.79),
  ];
  const width = [7, 7.5, 6.5, 4.8, 2.7, 0.3];
  g.chain(sweep, width, iron, 0.24);
  for (let i = 1; i < sweep.length; i++) {
    const a = sweep[i - 1]!,
      b = sweep[i]!;
    const bevel = (p: XY, r: number): XY => [p[0] - r * s * 0.68, p[1] + r * 0.73];
    const p = bevel(a, width[i - 1]!),
      q = bevel(b, width[i]!);
    g.triangle(p, a, b, shade(frost, 3.4 + i * 0.37 + m.flare));
    g.triangle(p, q, b, shade(frost, 2.4 + i * 0.32 + m.flare));
    g.line(p, q, shade(bone, 7.2 - i * 0.21));
    g.line(a, b, shade(iron, 5.24));
    if (i < 4) {
      const notch = mix(b, q, 0.52);
      g.line(notch, mix(a, p, 0.4), shade(iron, 2));
      g.dot(...mix(p, a, 0.42), shade(frost, 7));
    }
    if (i < 4) g.shard(mix(p, q, 0.7), mix(q, base, 0.32), 2.5, frost, 0.51 + m.flare);
  }
  // Front pair of shears. Their right blade is longer and its edge is broken short with the node.
  const palm = (u: number, v: number): XY => [px + s * u, py + v];
  const limit = min(px - 2, g.w - 2 - px);
  const tip = palm(min(limit, s > 0 ? 28 : 22), -(broken ? 28 : 47) + 31 * reach);
  const heel = palm(1, 3);
  g.shard(heel, tip, 9.3, iron, 0.4);
  g.shard(heel, mix(heel, tip, 0.85), 5.77, frost, 0.38 + m.flare);
  g.shard(palm(-3, -12), palm(min(limit, 15), -42 + 21 * reach), 5, bone, 0.07);
  g.line(mix(heel, tip, 0.29), tip, shade(bone, 7));
  const curl = reach * 14;
  const start = palm(-3, -16),
    knuckle = palm(-18 + curl, -7),
    claw = palm(-23 + curl, 7),
    end = palm(-13 + curl, 20);
  g.chain([start, knuckle, claw, end], [7.8, 6.2, 3.33, 0.36], horn, 0.4);
  g.shard(start, knuckle, 5.85, iron, 0.5);
  g.shard(knuckle, palm(-16 + curl, 4), 3.9, frost, m.flare);
  g.line(mix(knuckle, start, 0.36), claw, shade(frost, 5.9 + m.flare));
  g.line(claw, end, shade(bone, 6.75));
}

function mantle(g: Ink, m: Motion, f: Flank) {
  const {
    side: s,
    palm: [px, py],
    shoulder: [sx, sy],
    reach,
    broken,
  } = f;
  const { pulse, flare, fall } = m;
  // A layered mantle of dangling black glass. The free edges lag behind the rising arm.
  for (let j = 0; j < 6; j++) {
    const sway = sin(pulse * 2 + 0.6 * j + s) * 3;
    const u = 10 + j * 5.32;
    const anchor: XY = [sx + u * s, sy + 6 + j * 3];
    const start: XY = mix(anchor, [px + (j - 3) * s * 4, py - 25], 0.38);
    const height = min(155 - start[1], (broken ? 34 : 61) + 5 * sin(j * 4) + s * 5 + reach * 18) * (1 - fall);
    const end: XY = [max(3, min(g.w - 3, start[0] + s * (sway + 9 - 3 * reach))), start[1] + height];
    const rib = (t: number, offset: number): XY => {
      const [x, y] = mix(start, end, t);
      return [max(2, min(g.w - 2, x + s * (offset + 5 * sin(t * 3.14)))), y];
    };
    const ink = j === 0 || j === 5 ? gold : royal;
    g.chain([start, rib(0.49, 0), end], [5.8, 4.6, 0.52], iron, -0.43);
    for (let i = 4; i >= 0; i--) {
      const root = rib(0.17 * i, 0),
        tip = rib(0.17 * i + 0.29, 0);
      g.shard(root, tip, 5.3 - i * 0.53, j % 2 ? iron : royal, -0.48 - i * 0.12);
      g.line(rib(0.17 * i + 0.1, 3), tip, shade(ink, 4.73 - 0.29 * i));
    }
    const crown = rib(0, 0);
    g.shard(crown, rib(0.37, 1), 5.25, iron, 0.68);
    g.shard(rib(0.02, 1), rib(0.28, 0), 3.11, gold, -0.24);
    g.line(rib(0.1, 1), rib(0.24, 0), shade(royal, 6 + m.flare));
    if (!broken && j % 2 === 0) g.shard(rib(0.83, 0), end, 2.28, gold, 0.66);
  }
  // Deep garnet bracers are in front of the hanging mantle.
  for (let j = 0; j < 4; j++) {
    const at = (u: number, v: number): XY => [px + s * u, py + v];
    g.shard(at(-1, 8 - j * 4), at(17 - j * 5, -11 - j * 5), 5.4, j % 3 ? iron : gold, 0.2);
    g.shard(at(0, 3 - j * 4), at(12 - j * 5, -11 - j * 4), 3.49, royal, 0.37 + flare);
  }
}

export function limbs(g: Ink, c: BossCel, m: Motion, f: Flank) {
  const { side: s } = f;
  const { form } = c;
  if (m.wilt === 1) return;
  const [x, y] = foot(c, s, false),
    [bx, by] = foot(c, s, true);
  const [cx, cy] = c.sites[2]!;
  const knee: XY = [x + s * (11 + m.shout * 3), y - 23];
  const tarsus: XY = [x, y + 3];
  const heel: XY = [bx, by + 1];
  if (form === 'bulwark') {
    guard(g, m, f, knee);
    g.shard([x + s * 2, y + 2], [x + s * 7, y - 17], 5.8, iron, 0.36);
    return;
  }
  if (form === 'ravager') {
    const joint: XY = [cx + s * 14, cy + 2];
    const back: XY = [bx + s * 5, by - 22],
      cut: XY = [x + s * 18, y - 25];
    g.chain([joint, back, heel], [7.7, 4.8, 3.4], iron, -0.27);
    g.shard(back, [bx + s * 15, by - 39], 4.2, frost, -0.18);
    g.chain([joint, cut, tarsus], [9.1, 6.73, 4.1], iron, 0.12);
    g.limb(joint, back, 3.55, 2.17, horn, -0.3);
    g.shard(joint, [cut[0] + s * 8, cut[1] - 8], 6.25, iron, 0.48);
    g.shard([cx + s * 9, cy + 11], [cut[0], cut[1] - 2], 4.1, horn, -0.55);
    g.line([cx + s * 14, cy + 11], cut, shade(frost, 4.44 + m.flare));
    for (let j = 0; j < 3; j++) {
      const start = mix(joint, cut, 0.28 * j);
      g.shard(start, [start[0] + s * (9 - j), start[1] - 11 + j], 3.33, j === 0 ? horn : iron, 0.62);
    }
    g.line(mix(cut, tarsus, 0.16), tarsus, shade(iron, 5));
    g.shard([x + s * 8, y - 11], [x + s * 27, y - 43], 6.51, horn, 0.55);
    g.shard(tarsus, cut, 3.27, frost, 0.14 + m.flare);
    g.shard([x, y + 2], [x - s * 8, y - 13], 2.79, bone, 0.8);
    sickle(g, m, f);
    return;
  }
  if (form === 'tyrant') {
    mantle(g, m, f);
    // Ventrals overlap in descending rows on either side of the exposed core.
    for (let j = 3; j >= 0; j--) {
      const top: XY = [cx + s * (33 + sin(j * 1.75) * 3), cy - 22 + j * 10];
      const end: XY = [x + s * (1.44 * j), min(y + 4, cy + 6 + j * 12)];
      g.shard(top, end, 9.21 - j * 0.57, j % 2 ? royal : iron, 0.12 - j * 0.3);
      g.line([top[0] - s * 5, top[1] + 6], end, shade(gold, 5.53 - j * 0.4));
      g.shard([top[0] - s * 3, top[1] + 6], mix(top, end, 0.81), 3.37, j % 2 ? iron : royal, 0.13);
      g.line(mix(top, end, 0.15), mix(top, end, 0.51), shade(royal, 5.6 + m.flare));
    }
    g.shard([x, y + 5], [x + s * 4, y - 26], 6.27, gold, -0.17);
    g.shard([x, y + 3], [x + s * 3, y - 24], 4.46, royal, 0.12 + m.flare);
    for (let j = 0; j < 3; j++) {
      const tip: XY = [cx + s * (3 + j * 3), cy + 29 - j * 4];
      g.shard([cx + s * (13 + j * 7), cy + 5], tip, 3.8, iron, 0.15);
      g.line([cx + s * (11 + j * 6), cy + 10], tip, shade(j === 0 ? gold : royal, 4.6));
    }
  }
}
