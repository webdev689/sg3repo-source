import { mix, type LatticeLook } from './appearance.ts';
import { mixPoint, offset, shrikeInk, w, type Joint, type Ramp } from './shrikeInk.ts';

export type ShrikeClip = 'idle' | 'fly' | 'charge' | 'fire' | 'hurt' | 'death';
const { sin, cos, abs, round, max, min, PI } = Math;

export function paintShrike(
  pixels: Uint32Array,
  look: LatticeLook,
  morph: number,
  clip: ShrikeClip,
  t: number,
  row: number,
  lock: boolean,
): Joint {
  const { ink, shell, flint, horn, meat, ruby, inferno, white, dot, line, poly, oval, shard, rim } = shrikeInk(
    pixels,
    look,
  );
  const needle = morph === 0,
    fan = morph === 1,
    thorn = morph === 2;
  const rand = (n: number) => mix(look.seed ^ Math.imul(n, 0x6d2b79f5)) / 0xffffffff;
  const mirror = look.mirrored ? -1 : 1;
  const turn = (row * PI) / 4,
    side = sin(turn),
    front = cos(turn);
  const near = side > 0 ? -1 : 1;
  const death = clip === 'death' ? t : 0;
  const stun = clip === 'hurt' ? 1 - t : 0;
  const attack = clip === 'fire' ? max(0, 1 - t * 3) : 0;
  const charge = clip === 'charge' ? min(1, 0.17 + 1.14 * t) : attack;
  const light = lock || attack > 0.25 ? inferno : ruby;
  const fly = clip === 'fly' ? 1 : 0;
  const wave = (clip === 'charge' ? 3.25 : clip === 'fire' ? 1.5 : 1) * t * 2 * PI;
  const beat = sin(wave) * (1 - death);
  const bob = 1.1 * beat + 2.8 * stun - 2 * attack;
  const roll = mirror * (death * 2.3 + stun * 0.27) * (1 - death) + 0.04 * beat;
  const bank = sin(roll),
    level = cos(roll);
  const fall = death * death;
  const pitch = 0.13 + 0.075 * fly + 0.19 * stun - 0.14 * attack;
  // Foreshorten the extremities at full extension. This keeps the far
  // wing tips inside their native cell during a roll without scaling the core.
  function project(n: number, range: number) {
    const edge = abs(n) - range;
    return edge > 0 ? Math.sign(n) * (range + (17 * edge) / (17 + edge)) : n;
  }
  // Local coordinates are right, down, forward. The shoulders are the pivot.
  function p(x: number, y: number, z = 0): Joint {
    const across = x * front + z * side;
    const vertical = y + pitch * z - 0.08 * side * x;
    const u = across * level - vertical * bank;
    const v = across * bank + vertical * level;
    return [79.5 + project(u, 59), 55.5 + project(bob * (1 - fall) + v * (1 - 0.64 * fall) + fall * 8, 31)];
  }
  function armor(c: Joint, rx: number, ry: number, colors: Ramp) {
    oval(ink, c, rx + 1, ry + 1);
    oval(colors[0], c, rx, ry);
    oval(colors[1], offset(c, -rx * 0.04, -ry * 0.12), rx * 0.94, ry * 0.83);
    oval(colors[2], offset(c, -rx * 0.15, -ry * 0.32), rx * 0.73, ry * 0.57);
    oval(colors[3], offset(c, -rx * 0.23, -ry * 0.57), rx * 0.48, max(0.76, ry * 0.16));
  }
  function wing(s: number, back: boolean) {
    // A smaller second pair beats 1.1 radians behind the leading pair.
    const flap = sin(wave - (back ? 1.1 : 0)) * (1 - death) * (1 - 0.46 * charge);
    const long = (back ? (fan ? 0.93 : 0.77) : 1) * (needle ? 1 : fan ? 0.95 : 0.89) * (0.91 + 0.085 * rand(29));
    const reach = long * (1 - 0.16 * fly - 0.56 * death);
    const tipY = (back ? 21 : fan ? -21 : -25) - flap * (back ? 11 : 12) + (back ? 5 : -4) * charge;
    const sweep = back ? 35 : 17;
    // Keep both membranes readable edge on. The near vane points forward
    // and the far one sweeps behind on the upstroke.
    function vane(u: number, v: number) {
      const far = s === near ? 0 : 1;
      const widen = abs(side) * (0.27 * far - 0.13 * (1 - far));
      const dx = s * (10 + (56 * reach - 3 * abs(flap)) * u);
      const dy =
        (back ? 3 : -5) + (tipY + far * 6 * abs(side)) * u + (back ? 1 : -1) * v * (fan ? 1.22 : needle ? 0.62 : 1);
      const dz = -3 - (back ? 6 : 0) - (sweep + 11 * fly + 20 * death + 34 * widen) * u * long - v * 0.54;
      return p(dx, dy, dz);
    }
    const root = vane(0, 0);
    const elbow = vane(0.43, 5),
      ridge = vane(0.52, -2);
    const tip = vane(1, 0);
    const lower = vane(0.54, -13);
    const base = vane(0.18, -7);
    const far = s !== near && abs(side) > 0.5;
    const dark = back || far;
    poly(ink, root, elbow, tip, lower, base);
    poly(dark ? meat[0] : meat[1], root, ridge, tip, lower, base);
    poly(dark ? meat[1] : meat[2], root, elbow, tip, ridge);
    const web = fan ? 6 : thorn ? 4 : 3;
    for (let j = web - 1; j >= 0; j--) {
      const a = j / web,
        b = (j + 1) / web;
      const u = 0.27 + 0.64 * a;
      const end = (thorn ? 16 : fan ? 14 : 10) * (1 - 0.87 * a) + 1 + rand(16 + j) * 2;
      const lobe = vane(u + (thorn ? 0.134 : 0.064), -end);
      const vein = vane(u, -end * 0.55);
      const mid = vane(0.06 + u * 0.65, 0);
      const next = vane(0.27 + 0.64 * b, -end * 0.54);
      poly(dark ? meat[1] : meat[2], mid, vein, lobe, next);
      poly(meat[0], vein, lobe, mid);
      line(ink, mid, vein);
      line(ink, vein, lobe);
      line(light[dark ? 1 : 2], offset(mid, 0, 1), mixPoint(mid, lobe, 0.8));
      if (fan || thorn) {
        shard(mid, lobe, thorn ? 2.2 : 1.55, dark ? shell : flint);
        dot(horn[3], mixPoint(mid, lobe, 0.64));
      }
    }
    shard(root, vane(0.7, -11), 2.4, shell, back ? 1 : -1);
    shard(root, elbow, needle ? 2.4 : 4.1, dark ? shell : flint, 1);
    shard(elbow, tip, needle ? 2.4 : 3.4, dark ? shell : horn);
    line(light[2], root, ridge);
    line(light[3], ridge, tip);
    if (!back) {
      const count = thorn ? 5 : fan ? 6 : 2;
      for (let i = 0; i < count; i++) {
        const u = 0.16 + i * (0.63 / count);
        const len = (thorn ? 15 : fan ? 13 + 6 * sin((PI * i) / count) : 4) + rand(37 + i) * 3;
        const peak = vane(u + 0.14, len);
        if (fan) {
          const hinge = vane(u - 0.08, 1);
          const edge = vane(u + 0.02, len - 2);
          poly(meat[1], hinge, edge, peak, vane(u + 0.15, 3));
          line(light[2], hinge, edge);
          line(horn[2], edge, peak);
        }
        shard(vane(u, 2), peak, thorn ? 3 : fan ? 2 : 1.6, i === 0 ? light : flint);
      }
    }
  }
  function wings(s: number) {
    wing(s, true);
    wing(s, false);
  }
  function tail() {
    const long = (needle ? 1.12 : fan ? 0.88 : 1) * (0.95 + 0.085 * rand(6));
    const width = (fan ? 1.17 : 1) * (0.96 + 0.08 * rand(5));
    const sway = mirror * (0.86 + 0.54 * beat);
    const tip = (z: number, y: number, x = 0) =>
      p(x + (sway * z) / 46, y + ((6 * fly + 1.75 * beat) * z) / 46, -z * long);
    shard(tip(29, 1), tip(needle ? 53 : 45, -8), 4, horn);
    for (let i = 4; i >= 0; i--) {
      const at = 10 + 6 * i;
      const r = (14 - i * 2) * width;
      const v = i * 0.8 - 3;
      const center = tip(at, v);
      armor(center, r * 0.83, r * 0.78, meat);
      const crest = tip(at + 6, v - r * 0.8);
      for (const s of [-1, 1]) {
        const edge = tip(at + 3, v + r * 0.38, r * 0.84 * s);
        shard(crest, edge, r * 0.44, shell, s * 2);
        line(light[2], tip(at + 4, v, r * 0.8 * s), tip(at + 2, v + 2, r * 0.69 * s));
      }
      shard(tip(at - 4, v - r * 0.48), tip(at + 8, v - r * 0.79), max(2, r * 0.36), i % 2 ? flint : shell);
      if (i % 2 === 0 || thorn) shard(crest, tip(at + 14, v - r - 3 - (thorn ? 5 : 0)), 3, thorn ? ruby : horn);
    }
  }
  function leg(s: number, j: number) {
    const height = 18 + rand(j + 10) * 4 - 6 * j + 6 * charge;
    const base = p(8 * s, 4, -j * 4);
    const knee = p((17 + 3 * j) * s, height - 7, -j * 6);
    const ankle = p((13 + 8 * j) * s, height + 6 - 6 * fly, -17 - 8 * j);
    const point = p((10 + 9 * j) * s, height + 10 - 8 * fly, -24 - 9 * j);
    shard(base, knee, 3.5, meat);
    armor(knee, 2.5, 2.3, shell);
    shard(knee, ankle, 2.4, flint);
    shard(ankle, point, 1.7, horn);
  }
  function claw(s: number) {
    const length = (thorn ? 11 : needle ? 3 : 0) + rand(s + 4) * 4;
    const reach = 5 * charge - 3 * stun + (thorn ? 8 : needle ? -3 : 0);
    const elbow = p((23 + reach) * s, 8, 13);
    const wrist = p((25 + reach) * s, 22 + length, 17);
    const tip = p((8 + reach - (thorn ? 8 : 0)) * s, 28 + length - 6 * charge, thorn ? 41 : 31);
    shard(p(9 * s, 1, 5), elbow, 5.7, meat);
    armor(elbow, thorn ? 6.5 : 4.3, thorn ? 6.7 : 4.8, shell);
    shard(elbow, p((31 + reach) * s, 16, 14), 3, thorn ? ruby : horn);
    shard(elbow, wrist, thorn ? 7.5 : needle ? 3 : 4.6, flint, s * -2);
    if (thorn) {
      for (let i = 0; i < 3; i++) {
        const root = mixPoint(elbow, wrist, 0.14 + i * 0.3);
        const tip = offset(root, s * (17 - i * 2), i * 6 - 6);
        shard(root, tip, 4.5, i === 1 ? light : flint);
        dot(horn[3], mixPoint(root, tip, 0.7));
      }
      shard(elbow, wrist, 3.2, ruby, -s * 4);
    }
    line(light[2], offset(elbow, -2 * s, 1), mixPoint(elbow, wrist, 0.78));
    shard(wrist, tip, thorn ? 6.25 : needle ? 2.55 : 3.6, horn);
    shard(wrist, p((15 + reach) * s, 20 + length, 26), 2.6, shell);
    dot(white, mixPoint(wrist, tip, 0.62));
  }
  function crown(s: number) {
    const scale = s === mirror ? 1 : 0.8 + 0.2 * rand(0);
    const n = fan ? 5 : thorn ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const depth = fan ? 9 + u * 15 : thorn ? 10 + u * 18 : 7 + u * 6;
      const base = p(s * (4 + 8 * u), -10 + 6 * u, 9);
      const len = (needle ? 32 : fan ? 19 : 34) + rand(1 + i) * 5;
      const tip = p(s * depth, -(len * (1 - 0.48 * u) + 4) * scale, -5 - 8 * u);
      shard(base, tip, fan ? 4 : thorn ? 5.3 : 2.45, i % 2 ? ruby : flint, s * 1.5);
      line(light[2], base, mixPoint(base, tip, 0.67));
      dot(light[3], mixPoint(base, tip, 0.56));
    }
  }
  function sidePlates(s: number) {
    for (let i = 0; i < 4; i++) {
      const z = -10 + 6 * i;
      const a = p(s * (12 + i * 0.6), -5 - i, z);
      const b = p(s * 16, 7 - i * 0.38, z - 6);
      shard(a, b, 4, i % 2 ? flint : shell);
      line(light[2], mixPoint(a, b, 0.55), mixPoint(a, b, 0.93));
      if (thorn) shard(a, p(s * 23, -9, -9 + z), 3, ruby);
    }
  }
  function head() {
    armor(p(0, -1, 7), 16, 14, shell);
    for (const s of [-1, 1]) {
      const cheek = p(11 * s, -5, 13);
      shard(p(0, -13, 11), cheek, 6, flint);
      shard(cheek, p(15 * s, 10, 18), 6, flint);
      shard(p(12 * s, 4, 14), p((7 + 4 * charge) * s, 16, 24), 3.4, horn);
      line(light[2], p(13 * s, -3, 14), p(12 * s, 4, 13));
      dot(white, p(14 * s, 3, 14));
    }
    if (thorn) {
      for (const s of [-1, 1]) {
        shard(p(0, -9, 10), p(s * 14, -27, 14), 6, shell);
        shard(p(0, -8, 13), p(s * 7, -22, 18), 4, ruby);
      }
      shard(p(0, -8, 12), p(0, -37, 19), 5, horn);
    }
    shard(p(0, -21, 10), p(0, -9, 17), 5.3, thorn ? ruby : flint);
  }
  const core = p(0, 1, 18);
  const iris = offset(core, side, 0);
  function eye() {
    const open = (1 + 0.24 * charge + 0.12 * stun) * (1 - 0.82 * death);
    const rx = (5 + 5 * max(0, front)) * open,
      ry = 10 * open;
    const lip = offset(core, -side * 1.2, 0);
    oval(ink, lip, rx + 2, ry + 2);
    oval(meat[0], lip, rx + 1, ry + 1);
    oval(light[1], core, rx, ry);
    oval(light[2], iris, rx * 0.79, ry * 0.79);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4,
        dx = cos(a) * rx,
        dy = sin(a) * ry;
      const outer = offset(lip, dx * 1.19, dy * 1.19),
        inner = offset(core, dx * 0.67, dy * 0.66);
      shard(outer, inner, max(1, 2 * open), i % 2 ? horn : shell);
    }
    oval(light[3], iris, rx * 0.55, ry * 0.61);
    const pupil = lock || attack || stun > 0.6;
    oval(pupil ? white : meat[1], iris, max(1, rx * (pupil ? 0.38 : 0.215)), ry * 0.53);
    if (!death) {
      line(white, offset(iris, 0, -ry * 0.4), offset(iris, 0, ry * 0.29));
      dot(white, offset(iris, -rx * 0.28, -ry * 0.39));
      if (lock || attack) {
        line(white, offset(iris, -rx * 0.66, 0.25), offset(iris, rx * 0.66, 0.25));
        for (let i = 0; i < 5; i++) {
          const a = rand(33 + i) * PI * 2;
          dot(inferno[3], offset(iris, rx * 1.5 * cos(a), ry * 1.36 * sin(a)));
        }
      }
    }
  }
  function thorax() {
    armor(p(0, 1), 17, 15, meat);
    armor(p(0, -4), 16, 13, shell);
    for (const s of [-1, 1]) {
      shard(p(s * 8, -12, -7), p(s * 16, 6, -1), 6, flint);
      shard(p(s * 2, -7, -12), p(s * 10, 12, -9), 4, shell);
      line(light[2], p(s * 7, -9, -12), p(s * 9, 2, -9));
    }
    if (front < 0) shard(p(0, -8, -10), p(0, 9, -12), 6, light);
  }
  function limbs(s: number) {
    leg(s, 1);
    leg(s, 0);
    claw(s);
  }
  wings(-near);
  limbs(-near);
  if (abs(side) < 0.5) wings(near);
  if (front < -0.5) {
    head();
    crown(near);
    crown(-near);
    thorax();
    tail();
  } else {
    tail();
    crown(-near);
    thorax();
    crown(near);
    head();
  }
  if (front < -0.5) {
    for (let j = 0; j < 3; j++) {
      const center = p(0, -6 + j * 6, -24 - j * 4);
      for (const sign of [-1, 1]) {
        const outer = offset(center, sign * (12 - j * 2), -5);
        shard(outer, center, 3, flint);
        line(light[2], offset(outer, 0, 3), offset(center, 0, 2));
      }
    }
    shard(p(0, -4, -37), p(0, 9, -32), 4, thorn ? light : horn);
  }
  if (abs(side) < 0.5) sidePlates(-near);
  sidePlates(near);
  if (front > -0.5) eye();
  if (abs(side) > 0.5) wings(near);
  limbs(near);
  rim();
  // The room drops the thorax to 0.43m above the ground. Settle every
  // variation on the same contact row without trimming its legs.
  if (fall === 1) {
    let last = pixels.length - 1;
    while (!pixels[last] && last > 0) last--;
    const dy = 77 - Math.floor(last / w);
    if (dy > 0) {
      pixels.copyWithin(dy * w, 0);
      pixels.fill(0, 0, dy * w);
    }
    if (dy < 0) {
      pixels.copyWithin(0, -dy * w);
      pixels.fill(0, pixels.length + dy * w);
    }
    iris[1] += dy;
  }
  return [round(iris[0]), round(iris[1])];
}
