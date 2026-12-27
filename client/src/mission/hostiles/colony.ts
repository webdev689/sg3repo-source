// The Amalgation is carried by several surviving hosts. Each reaches on a different
// beat. A torn shoulder leaves its pair folded down, even during a two-handed strike.
import { foot } from './bossLimbs.ts';
import type { BossCel, Flank, Motion } from './bossForms.ts';
import { type Ink, type XY, bile, bone, horn, marrow, mix, scar, shade } from './bossInk.ts';

const { sin, cos, min, max } = Math;

function head(g: Ink, [x, y]: XY, r: number, open: number, bent: number, alive: number) {
  const point = (u: number, v: number): XY => [x + r * (u + bent * v), y + r * (v - bent * u)];
  g.oval([x, y], r * 0.92, r * 1.12, horn, 1.05);
  g.oval(point(0, -0.24), r * 0.81, r * 0.86, marrow, 0.86);
  g.oval(point(-0.18, -0.45), r * 0.57, r * 0.57, bone, 0.72);
  const jaw = point(0, 0.84 + open * 0.47);
  g.limb(point(-0.42, 0.48), jaw, r * 0.31, r * 0.32, bone, 0.48);
  g.limb(point(0.49, 0.44), jaw, r * 0.28, r * 0.3, marrow, 0.23);
  g.oval(point(0, 0.69 + 0.22 * open), r * 0.35, r * (0.16 + 0.36 * open), scar, -3);
  for (const s of [-1, 1]) {
    g.limb(point(0.61 * s, -0.23), point(0.18 * s, 0.04), 0.19 * r, 0.12 * r, scar, -3.5);
    if (alive > 0.32) g.dot(...point(0.38 * s, -0.07), shade(bile, 4 + 3 * alive));
    g.shard(point(0.71 * s, 0.02), point(0.46 * s, 0.52), 1.9, marrow, 0.3);
    g.line(point(s * 0.17, 0.46), point(s * 0.22, 0.61), shade(bone, 5.8));
  }
  g.line(point(0, -0.92), point(-0.17, -0.55), shade(scar, 1.5));
  g.line(point(-0.17, -0.55), point(0.12, -0.38), shade(scar, 3));
  g.dot(...point(0, 0.25), shade(scar, 1));
}

function hand(g: Ink, [x, y]: XY, s: number, flex: number, scale: number) {
  const at = (u: number, v: number): XY => [x + s * u * scale, y + v * scale];
  g.oval(at(0, 0), scale * 4.33, scale * 5.13, marrow, 0.64);
  for (let i = -2; i <= 2; i++) {
    const p = at(i * 1.4, -2);
    const q = at(i * (2.67 + flex * 0.8) - 2, -6 - Math.cos(i * 1.2) * 2.5 + flex);
    const tip = at(i * (2.3 + flex) - 4, -7.4 - Math.cos(i * 1.2) * 2.96 + flex * 2.57);
    g.chain([p, q, tip], [scale * 1.26, 1, 0.48], bone, 0.4);
    g.dot(...tip, shade(bone, 7));
  }
}

function limb(g: Ink, m: Motion, f: Flank, offset: number) {
  const {
    side: s,
    shoulder: [x, y],
    broken,
  } = f;
  const { load, shout, pulse, fall, wilt } = m;
  const swing = sin(pulse * 2 + offset * 3.3 + s);
  const stretch = (1 - wilt) * (broken ? 0.35 : 1);
  const angle = load * 7 + shout * 3 + swing * 4;
  const at = (u: number, v: number): XY => [x + u * s, y + v];
  const outer = offset === 1;
  const start = at(outer ? 11 : -13, -7);
  const elbow = at(outer ? 32 : -2, -13 - (12 + angle * 0.32) * stretch + fall * 5);
  const wrist = at(outer ? 39 - 3 * swing : -13 + swing * 4, -11 - (26 + angle) * stretch);
  g.chain([start, elbow, wrist], [6, 3.3, 2.18], scar, 0.36);
  g.limb(elbow, wrist, 2.49, 1.6, marrow, 0.48);
  g.limb(mix(elbow, start, 0.25), elbow, 3.4, 2.2, marrow, 0.25);
  g.line(mix(elbow, wrist, 0.23), wrist, shade(bone, 5.71));
  if (!m.dead || wilt < 1) hand(g, wrist, s, swing, 0.98 * stretch + 0.06);
}

function mouth(g: Ink, m: Motion) {
  const {
    head: [x, y],
    load,
    shout,
    beat,
    wilt,
  } = m;
  const open = (0.45 + 0.37 * load + 0.45 * shout + 0.07 * beat) * (1 - wilt);
  const ry = 9 + 19 * open;
  const at = (a: number, r: number): XY => [x + 21 * r * cos(a), y + ry * r * sin(a)];
  g.oval([x, y], 25, ry + 6, marrow, -0.55);
  g.oval([x, y], 22, ry + 2, scar, -1.72);
  g.oval([x, y], 17, ry * 0.84, scar, -3.55);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    g.shard(at(a, 0.68), at(a + 0.2, 0.31 + sin(2 * i) * 0.07), 2.3, scar, 0.97);
    g.line(at(a, 0.63), at(a + 0.2, 0.37), shade(marrow, 3.86));
  }
  for (let i = 0; i < 22; i++) {
    const a = (i * Math.PI) / 11;
    const root = at(a, 1),
      tip = at(a + 0.07, 0.62 + 0.09 * sin(i * 3.77));
    g.limb(at(a, 1.08), at(a + 0.28, 1.03), 3.4, 2.17, marrow, 0.12 + cos(i * 3));
    g.limb(root, tip, 2.63, 0.36, bone, 0.7);
    g.line(mix(root, tip, 0.49), tip, shade(bone, 6.55));
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const cx = x + s * (10 - i * 2.91);
      g.line([cx, y + ry * 0.7], [cx + s * (1.24 + cos(i)), y + ry + 3 + 2 * i], shade(scar, 4.2 + i * 0.81));
    }
  }
}

function fused(g: Ink, m: Motion, cel: BossCel, f: Flank) {
  const {
    side: s,
    palm: [px, py],
    shoulder: [sx, sy],
  } = f;
  const [cx, cy] = cel.sites[2]!;
  const [x, y] = foot(cel, s, false),
    [bx, by] = foot(cel, s, true);
  const { pulse, shout, beat } = m;
  const clock = sin(pulse + s * 3);
  const base: XY = [cx + s * 17, cy - 5];
  const front: XY = [x, y],
    rear: XY = [bx, by];
  const knee: XY = [x + s * 7, y - 22 + 3 * clock];
  const shank: XY = [bx + 6 * s, by - 26];
  const burden = s < 0;
  const joint: XY = [cx + s * (burden ? 33 : 24), cy + 7];
  // An extra shin fused along the left tarsus carries a knot of calcified vertebrae.
  if (burden) {
    g.chain([base, joint, shank, rear], [12, 15, 10, 6.6], marrow, 0.19);
    g.limb(joint, knee, 14, 9.87, scar, 0.38);
    for (let i = 0; i < 6; i++) {
      const [u, v] = mix(shank, rear, i / 6);
      g.oval([u - 1, v], 8 - i * 0.55, 5, marrow, 0.8 - i * 0.1);
      g.shard([u + 1, v - 2], [u - 14 + i, v + 3], 3.5, bone, 0.13);
    }
    head(g, [joint[0] - 3, joint[1] + 3], 7.66, 0.37 + shout, 0.29, 1);
  } else {
    g.chain([base, shank, rear], [9, 5.38, 4.56], scar, 0.39);
    g.shard(joint, [bx + 11, by - 38], 5.9, bone, 0.18);
  }
  g.chain([base, knee, front], [10, 9, 6.32], marrow, 0.2);
  g.shard(front, [knee[0] - 3 * s, knee[1]], 5, horn, 0.58);
  for (let j = 0; j < 3; j++) {
    const along = mix(base, knee, 0.23 + j * 0.26);
    const side: XY = [along[0] + s * (8 - j), along[1] - 5];
    g.limb(along, side, 4.53, 2.2, scar, 0.16);
    g.shard(along, [side[0] + s * 4, side[1] - 2], 2.66, marrow, 0.61);
    g.shard(mix(front, knee, j * 0.28), [x - s * 7, y - 8 - j * 4], 2.5, j === 2 ? marrow : scar, 0.21);
  }
  hand(g, [x - s * 6, y - 6], s, beat, 0.84);
  // A twisted lower abdomen, its umbilical cords anchored to the same plate moving on the hips.
  for (let j = 0; j < 4; j++) {
    const a: XY = [cx + s * 18, cy + 2 + j * 3];
    const b: XY = [cx + s * (6 + j * 2) + 5 * sin(0.72 * j + pulse), cy + 17 + j * 3];
    const d: XY = [cx - s * 5, cy + 13 + j * 4];
    g.chain([a, b, d], [4, 4 - j * 0.23, 1.83], j === 1 ? marrow : scar, 0.29 - j * 0.1);
    g.line(a, b, shade(marrow, 4.82 - j * 0.37));
    g.oval(mix(b, d, 0.75), 3.77, 3.2, marrow, 0.41);
  }
  // Two smaller hosts crawl along the flank and hook their fingers into the abdomen.
  const anchor: XY = [sx + s * 14, sy + 22];
  const hinge: XY = [sx - s * (7 + clock * 4), sy + 36 + s * 8];
  const reach: XY = [cx + s * (20 + clock * 3), cy + 7 + 4 * beat];
  g.chain([anchor, hinge, reach], [6, 4, 2.68], scar, 0.27);
  g.limb(hinge, reach, 2.48, 1.6, marrow, 0.97);
  hand(g, reach, s, clock, 1.07);
  const roll: XY = [px + s * 3, py - 6];
  const side: XY = [max(7, min(201, px + s * (16 + 4 * beat))), py - 23];
  g.chain([anchor, side, roll], [9, 7.78, 6.2], marrow, -0.24);
  for (let j = 0; j < 5; j++) {
    const point = mix(roll, side, 0.2 * j);
    g.oval(point, 6.72 - j * 0.4, 5, j % 2 ? scar : marrow, 0.08);
    if (j === 3) head(g, point, 6.24, clock * 0.27 + 0.54, -0.3 * s, 1);
  }
  // Ossified forearm tendons pass behind the straining fingers.
  for (let j = 0; j < 4; j++) {
    const a = mix(anchor, side, 0.22 * j + 0.1);
    const b: XY = [a[0] - s * 4, a[1] + 4];
    const d: XY = [a[0] + s * 7, a[1] - 9 + sin(j * 4) * 3];
    g.limb(b, d, 4.66, 1.8, horn, 0.13 + j * 0.3);
    g.shard(mix(b, d, 0.36), [d[0] + s * (2 + j), d[1] - 3], 3.28, j === 1 ? bone : marrow, 0.13);
    g.line(a, b, shade(scar, 4.81));
  }
  g.chain([anchor, [px + s * 6, sy + 18 + beat * 2], mix(side, roll, 0.53)], [2.61, 2.43, 0.85], scar, 0.45);
  const fore: XY = [max(7, min(201, px - s * 11)), py - 1 + 3 * beat];
  g.limb(roll, fore, 4.3, 2.3, scar, 0.43);
  hand(g, fore, -s, sin(pulse * 2 + 4.76 * s), 1.12);
}

export function colony(g: Ink, m: Motion, cel: BossCel, left: Flank, right: Flank) {
  const {
    head: [x, y],
    pulse,
    load,
    shout,
    beat,
    fall,
    wilt,
  } = m;
  const [cx, cy] = cel.sites[2]!;
  for (const f of [left, right]) {
    const {
      side: s,
      shoulder: [sx, sy],
      broken,
    } = f;
    if (m.wilt < 1) fused(g, m, cel, f);
    limb(g, m, f, 1);
    const at = (u: number, v: number): XY => [sx + s * u, sy + v];
    // A string of knots around the flank pulls on the same torn socket as the rib cage.
    for (let i = 0; i < 7; i++) {
      const a = i * 0.47 - 1.5;
      const base = at(cos(a) * 20, sin(a) * 20);
      g.oval(base, 6 + 2 * sin(i * 8 + s), 6 + 1.66 * cos(i * 4), scar, 0.21);
      g.oval(mix(base, [sx, sy], 0.09), 3.5, 3.6, marrow, 0.62);
    }
    const height = (1 - fall * 0.7) * (broken ? 0.61 : 1);
    for (let i = 0; i < 3; i++) {
      const age = pulse + i * 4 + s * 3.6;
      const top = at(17 - i * 18 + 2 * sin(age), -(26 - i * 2 + cos(age) * 3 + 6 * load + shout * 7) * height);
      const base = at(12 - i * 12, -10);
      const neck: XY = [top[0] + s * 4, top[1] + 11];
      g.chain([base, neck, top], [8.64, 5.73, 3.45], scar, 0.35);
      g.line(neck, mix(neck, base, 0.7), shade(marrow, 4.87));
      head(
        g,
        top,
        7.3 - i * 0.62,
        max(0, sin(age * 2) * 0.61 + 0.29 + shout + load * 0.66),
        0.24 * sin(age * 2 + s),
        1 - wilt,
      );
    }
    if (wilt < 1) {
      limb(g, m, f, 0);
      const lower = at(22, 17);
      head(g, lower, 6.56, 0.65 + beat * 0.29, 0.5 * s, 1 - wilt);
      for (let i = 0; i < 3; i++) {
        const at: XY = [cx + s * (18 + 5 * i), min(151, cy + 8 + i * 6 + sin(pulse + i) * 2)];
        const tether: XY = [sx - s * (7 + i * 3), sy + 26 + i * 3];
        const elbow: XY = [cx + s * (31 + i * 4 + 2 * cos(i + pulse)), cy - 5 + 6 * i];
        g.chain([tether, elbow, at], [3.7, 2.45, 1.2], scar, 0.48);
        g.limb(elbow, at, 1.48, 0.67, marrow, 0.61);
        g.shard(at, [at[0] - s * (6 + 2 * i), at[1] + 5], 2.34, bone, 0.8);
      }
    }
  }
  if (wilt < 1) {
    g.oval([x, y - 17], 21, 24, scar, -0.38);
    for (let i = 0; i < 5; i++) {
      const u = x - 12 + 6 * i,
        v = y - 27 + beat;
      g.limb([u, v], [u + sin(pulse) * 4, y - 12], 4, 3.31, marrow, 0.3 - i * 0.24);
    }
    const chin: XY = [x + 3 * sin(pulse), y - (38 + 5 * load + shout * 7)];
    head(g, chin, 10.75, 0.72 + beat * 0.31 + load, 0.12, 1 - wilt);
    mouth(g, m);
  }
}
