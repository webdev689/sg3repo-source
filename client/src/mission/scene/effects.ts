// The world's effects (`effects.js`): the stamps laid on the floor and the hash every effect scatters by, the stains,
// the transmat's induction pad, the Bulwark's lock warning, strike and rupture, the shot's flash, and the lost team's
// bodies.
// Spatial effects receive the same world coordinates used by combat and interaction tests.
import { deckLevel } from '../wreck/incline.ts';
import { FINISH } from '../render/geometry.ts';
import type { Picture, Point } from '../render/g.ts';
import { discharges } from './weaponFire.ts';
import type { Host, Shock, Volley } from '../run.ts';
import { castTalons, impactFront, lockColour } from './bulwarkFx.ts';
import { gold, ice, red } from './draw.ts';
import { Hostiles } from './elsewhere.ts';
import { cutsInto } from './fragments.ts';
import { g, outside, prefs, profile, run } from './frame.ts';
import { groundAt, inOpen, rising } from './level.ts';
import { abs, atan2, bulwarkPose, clamp, cos, ease, enemySize, hypot, lostTeam, max, mix, pi, sin } from './shared.ts';
import { settle } from './settledStains.ts';
import { warningFloor } from './warning.ts';
import { gravityWell } from './well.ts';
import { floorStamp, hashFloat } from './smoke.ts';
import { creature, ring } from './world.ts';
export { floorStamp, hashFloat, type Brush } from './smoke.ts';

/** `c` laid flat at height `y`, `w` by `d`, turned by `a`. One on the open ground that moves and changes no more has a
 *  name, `settled`, that no other mark of the frame has. */
export function groundStamp(
  c: Picture,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  a = 0,
  soil = false,
  settled?: unknown,
) {
  // Only subdivide decals that overlap uneven ground. Their height is deck-relative.
  const radius = hypot(w, d) * 0.5;
  const uneven = soil
    ? rising(x, z, radius)
    : (!profile.drill && deckLevel(run.ramps, x, z) > 0) ||
      run.ramps?.some(
        (face) => x + radius >= face.x0 && x - radius <= face.x1 && z + radius >= face.z0 && z - radius <= face.z1,
      );
  if (uneven) {
    const parts = Math.min(18, Math.max(1, Math.ceil(max(w, d) * 3)));
    const pits = soil ? run.craters.filter((pit) => cutsInto(pit, x - radius, z - radius, x + radius, z + radius)) : [];
    /** The corners along one line of its cuts, which the parts on both sides of it share. */
    const line = (v: number) =>
      Array.from({ length: parts + 1 }, (_, i): Point => {
        const dx = w * (i / parts - 0.5),
          dz = d * (v - 0.5);
        const sx = x + dx * cos(a) - dz * sin(a),
          sz = z + dx * sin(a) + dz * cos(a);
        return [sx, y + (soil ? groundAt(sx, sz, pits) : deckLevel(run.ramps, sx, sz)), sz];
      });
    const cut = () => {
      let above = line(0);
      for (let j = 0; j < parts; j++) {
        const [t, b] = [j / parts, (j + 1) / parts];
        const below = line(b);
        for (let i = 0; i < parts; i++)
          g.tile(c, above[i]!, above[i + 1]!, below[i + 1]!, below[i]!, [i / parts, t, (i + 1) / parts, b]);
        above = below;
      }
    };
    if (!soil || settled === undefined) return cut();
    const dug = pits.flatMap((pit) => [pit.x, pit.z, pit.radius, pit.depth, pit.lip, pit.tx, pit.tz]);
    return settle(settled, [c, x, y, z, w, d, a, ...dug], cut);
  }
  const p = (u: number, v: number) =>
    [x + w * u * cos(a) - d * v * sin(a), y, z + w * u * sin(a) + d * v * cos(a)] as const;
  g.tile(c, p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5));
}
/** The stains on the floor near the camera. */
export function floorDamage() {
  for (const m of run.marks) {
    if (hypot(m.x - g.cam.x, m.z - g.cam.z) > 30) continue;
    const k = m.type;
    if (prefs.blood === false && (k === 'ichor' || k === 'seep')) continue;
    // A fallen actor supplies its own pool on its landing frame. Keep the room stain
    // as a fallback when the body has left the roster, and for pods and ruptures.
    if (k === 'ichor' && run.host.some((e) => e.hp <= 0 && e.kind !== 'bulwark' && e.x === m.x && e.z === m.z))
      continue;
    const human = k === 'seep' && inOpen(m.z);
    const c = floorStamp('floor' + (human ? 'blood' : k) + (m.seed & 3), 56, 56, (b) => {
      const blood = k === 'ichor' || k === 'seep',
        split = k === 'fracture';
      for (let i = 0; i < 950; i++) {
        const a = hashFloat(m.seed + i * 3) * 2 * pi,
          r = hashFloat(i * 3 + 1) ** (split ? 0.69 : 1.75) * 25;
        const x = Math.round(28 + r * cos(a)),
          y = Math.round(28 + r * sin(a));
        if (split && i % 3) continue;
        b.fillStyle = blood
          ? ['#280d17', '#3e141c', '#631d25', '#35131c'][i % 4]!
          : ['#1b1d21', '#12161b', '#32292a', '#504038'][i % 4]!;
        if (k === 'seep' && !human && i % 22 === 1) b.fillStyle = i % 5 === 3 ? '#ed7844' : '#942435';
        b.fillRect(x, y, i % 7 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
      }
      if (split)
        for (let i = 0; i < 7; i++) {
          let x = 28,
            y = 28;
          for (let j = 0; j < 24; j++) {
            const a = i * 0.9 + hashFloat(i * 7 + j) * 1.82 - 0.9;
            x += cos(a);
            y += sin(a);
            b.fillStyle = j % 5 ? '#151317' : '#75322b';
            b.fillRect(x | 0, y | 0, j < 10 ? 3 : 1, 2);
          }
        }
    });
    // Additional droplets re-wet the same stain. Resetting its age should
    // never shrink the visible footprint back to half of its current radius.
    const spread = human ? 1 : 0.5 + 0.5 * ease((run.t - m.born) * 3),
      r = m.radius * spread;
    const name = spread < 1 ? undefined : [k, m.x, m.z].join();
    groundStamp(c, m.x, 0.023 + Math.abs(m.seed % 13) * 0.00051, m.z, r * 2, r * 1.68, m.seed, outside(), name);
  }
}
/** A transmat pad: where its middle stands, how far its poles are up and its ring is charged, whether it takes whoever
 *  stands on it, and how far into the light they are. */
export interface Pad {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rise: number;
  readonly charge: number;
  readonly active: boolean;
  readonly on: boolean;
  readonly leaving: number;
}
/** The yard's pad, at the mission's time `t`. */
export function inductionPad(t: number) {
  const s = run.step,
    active = s === 'siege' || s === 'strafe';
  transmatPad(t, {
    x: 0,
    y: 0,
    z: -101,
    active,
    on: false,
    charge: active ? (s === 'siege' ? clamp(run.age / 23) : 1) : 0,
    rise: active ? (s === 'siege' ? ease(run.age / 1.22) : 1) : 0,
    leaving: 0,
  });
}
const COLUMN = (FINISH.light << 24) | 0xa9f4f7;
// Rotor, shoe plates and articulated induction pylons. Three independent charge sectors.
export function transmatPad(t: number, pad: Pad) {
  const { x, y, z, rise, active, on, charge: q } = pad;
  const deck = floorStamp('disc', 272, 272, (b) => {
    const pix = (x: number, y: number, w: number, h: number, c: string) => {
      b.fillStyle = c;
      b.fillRect(x, y, w, h);
    };
    for (let v = 0; v < 272; v++)
      for (let u = 0; u < 272; u++) {
        const x = u - 136,
          y = v - 136,
          l = hypot(x, y),
          a = atan2(y, x) + pi,
          n = hashFloat(v * 272 + u);
        if (l > 135) continue;
        const band = l < 32 ? 0 : l < 56 ? 1 : l < 102 ? 2 : l < 124 ? 3 : 4;
        let k = [49, 31, 63, 43, 26][band]! + Math.round(n * 10);
        const d = abs(sin(a * (band === 2 ? 6 : 12))) * l;
        if ((l > 32 && d < 5) || [28, 33, 48, 57, 101, 108, 119, 129].some((v) => abs(v - l) < 1.38)) k = 14;
        if (l > 65 && l < 94 && d > 48) {
          k -= 15;
          if ((x + y) % 5 < 1) k -= 12;
        }
        if (l > 121 && l < 126 && sin(a * 36) > 0.43) k = 117;
        if (n > 0.985) k += 35;
        pix(u, v, 1, 1, 'rgb(' + k + ',' + (k + 10) + ',' + (k + 17) + ')');
      }
    for (let i = 0; i < 24; i++) {
      b.save();
      b.translate(136, 136);
      b.rotate((pi * i) / 12);
      pix(-7, 110, 14, 6, '#0f1823');
      pix(-6, 111, 12, 2, '#8896a1');
      pix(-4, 113, 8, 1, '#536573');
      if (!(i % 2)) {
        pix(-3, 60, 6, 5, '#17222e');
        pix(-2, 61, 3, 2, '#8b9395');
        pix(-14, 95, 28, 3, '#101c28');
        pix(-13, 95, 26, 1, '#7c929f');
        for (let j = -2; j <= 2; j++) pix(j * 4, 84, 2, 7, '#26333a');
      }
      if (!(i % 6)) {
        for (let j = 0; j < 10; j++) {
          pix(j, 65 + j, 2, 3, '#e0b678');
          pix(-j - 1, 65 + j, 2, 3, '#e0b678');
        }
      }
      b.restore();
    }
  });
  const metal = () => {
    for (let j = 0; j < 3; j++)
      g.rod(
        [x, y + 0.004 + 0.036 * j, z],
        [x, y + 0.041 + 0.036 * j, z],
        2.35 - j * 0.18,
        ['#24232a', '#3a4d5c', '#172636'][j]!,
        24,
      );
    groundStamp(deck, x, y + 0.118, z, 4.06, 4.06);
    ring(x, y + 0.146, z, 0.46, '#5e8590', 20, 0.03);
    ring(x, y + 0.108, z, 2.07, '#93aeac', 36, 0.019);
    for (let i = 0; i < 12; i++) {
      const a = (i * pi) / 6 + pi / 12;
      const shoe = (r: number, up: number, w: number, h: number, d: number, col: string, dx = 0) =>
        g.box(x + r * sin(a) + dx * cos(a), y + up, z + r * cos(a) - dx * sin(a), w, h, d, col, a);
      shoe(2.15, 0.11, 0.91, 0.12, 0.32, '#263442');
      shoe(2.15, 0.19, 0.76, 0.04, 0.24, '#4c606b');
      for (let k = -1; k <= 1; k++) shoe(2.16, 0.215, 0.116, 0.03, 0.18, k === 0 ? '#a87e48' : '#19222e', k * 0.196);
      if (i % 3 !== 1) continue;
      shoe(2.38, 0.18, 0.68, 0.32, 0.78, '#17212e');
      shoe(2.55, 0.25, 0.4, 0.37, 0.45, '#3f5364');
      shoe(2.31, 0.47, 0.48, 0.45, 0.39, '#1b2836');
      shoe(2.31, 0.62, 0.53, 0.08, 0.415, '#536476');
      shoe(2.31, 0.714, 0.44, 0.118, 0.39, '#21303e');
      for (const s of [-1, 1]) {
        shoe(2.34, 0.42, 0.085, 0.55, 0.54, '#667580', s * 0.225);
        shoe(2.22, 0.292, 0.07, 0.28, 0.42, '#38403f', s * 0.281);
      }
      for (let j = 0; j < 3; j++) shoe(2.108, 0.342 + j * 0.072, 0.29, 0.032, 0.034, '#52616a');
    }
  };
  g.cache('inductor', metal, [x, y, z].join());
  const top = 0.89 + rise * 0.65,
    hue = on ? '#c3ffff' : '#69cbd5';
  const n = 36,
    charged = clamp(Math.ceil(q * n), 0, n);
  const l = (a: number, up = 0.151, r = 1.68): [number, number, number] => [x + r * cos(a), y + up, z + r * sin(a)];
  const poles = [0, 1, 2, 3].map((i) => (i * pi) / 2 + pi / 4);
  const p = (a: number, l: number, h: number, u = 0): [number, number, number] => [
    x + sin(a) * l + u * cos(a),
    y + h,
    z + cos(a) * l - u * sin(a),
  ];
  // Built anew only as the poles rise and the ring charges.
  const works = () => {
    for (const a of poles) {
      const pole = (l: number, up: number, w: number, h: number, d: number, col: string) =>
        g.box(...p(a, l, up), w, h, d, col, a);
      for (const s of [-1, 1]) {
        g.rod(p(a, 2.32, 0.68, s * 0.13), p(a, 2.32, top, s * 0.13), 0.057, '#808e8d', 6);
        g.rod(p(a, 2.49, 0.33, s * 0.25), p(a, 2.25, top, s * 0.18), 0.043, '#273344', 6);
      }
      pole(2.29, top, 0.49, 0.23, 0.36, '#182334');
      pole(2.29, top + 0.13, 0.46, 0.046, 0.35, '#778289');
      pole(2.08, top, 0.32, 0.062, 0.065, hue);
      pole(2.49, top, 0.3, 0.056, 0.044, hue);
    }
    for (let j = 0; j < n; j++) {
      const a = (j * 2 * pi) / n;
      g.rod(l(a), l(a + 0.134), 0.035, j < charged ? ice : active ? '#374853' : '#568d99', 4);
    }
  };
  g.cache('inductor-works', works, [x, y, z, rise, on, charged, active].join(), 'visible');
  for (const a of poles) g.glow(...p(a, 2.035, top), 0.57, hue, active ? 0.85 : 0.4);
  for (let j = 0; active && j < charged; j++) {
    const a = (j * 2 * pi) / n;
    if (!(j % 3)) g.glow(...l(a, 0.16), 0.48, ice, 0.54);
    const phase = (j * 0.618 + t * 0.42) % 1;
    g.rod(l(a, 0.18 + phase * (on ? 3 : 0.66)), l(a, 0.23 + phase * (on ? 3 : 0.66)), 0.012, ice, 3);
  }
  if (active) {
    for (let j = 0; j < 4; j++) {
      const a = t * 1.15 + (j * pi) / 2;
      g.glow(x + cos(a) * 0.67, y + 0.24, z + sin(a) * 0.67, 0.68, ice, 0.42 + q * 0.3);
    }
    if (on)
      for (let j = 0; j < 3; j++) {
        const f = (t * 0.46 + j / 3) % 1;
        ring(x, y + 0.16 + f * 2.8, z, 1.78 - 0.18 * sin(pi * f), ['#4da3ab', '#88ced3', '#539ea8'][j]!, 32, 0.011);
      }
  }
  g.glow(x, y + 0.34, z, 2.7, ice, 0.34 + q * 0.38);
  if (pad.leaving) {
    const a = pad.leaving;
    for (let j = 0; j < 44; j++) {
      const u = j * 2.4,
        r = (1.88 - a * 1.5) * Math.sqrt((j + 1) / 44);
      const east = x + r * sin(u),
        south = z + r * cos(u);
      g.rod([east, y, south], [east, y + 0.12 + 14 * a * a, south], 0.008 + 0.017 * a, j % 3 ? COLUMN : '#ffffff', 4);
    }
    for (let j = 0; j < 6; j++) g.glow(x, y + 0.6 + j * 1.5 * a, z, 0.7 + 1.5 * a, ice, 0.9 * a);
    g.light(x, y + 1, z, ice, a * 1.3, 6);
  }
}
// Physical lock reticles and the actual track volume use a shared end cap.
/** The Bulwark's locked strike `v`, marked on the floor as it charges. */
export function warnVolley(e: Host, v: Volley, t: number) {
  const level = clamp((t - v.start) / (v.finish - v.start)),
    color = lockColour(v.phase, level);
  castTalons(e, v, t);
  warningFloor(v, level);
  const core = bulwarkPoint(e, bulwarkSites(e, t)[2]!, g.cam.yaw);
  g.glow(core.x - 0.12 * sin(g.cam.yaw), core.y, core.z + 0.12 * cos(g.cam.yaw), 2.1, color, 0.55 + level * 0.48);
  g.light(core.x, core.y, core.z, red, level * 0.51, 5.7);
}
// Sample the same atlas frame used by paintWorld. Local X is along the
// camera's right vector. Local Y starts at the padded base of the billboard.
function bulwarkSites(e: Host, t: number) {
  const [action, age] = bulwarkPose(e, t);
  return Hostiles.pointsAt(action, age, e.mask);
}
function bulwarkPoint(e: Host, [u, v]: Point, yaw: number) {
  const h = enemySize.bulwark,
    offset = (u - 0.5) * h * Hostiles.aspect.bulwark;
  const base = -(1 - ease(e.appearance)) * h * 0.85;
  return { x: e.x + cos(yaw) * offset, y: base + h * (v - Hostiles.foot.bulwark), z: e.z + sin(yaw) * offset };
}
function crystal(x: number, z: number, h: number, dx: number, dz: number, r: number, hue: string[]) {
  const point: Point = [x + dx, h, z + dz],
    base: Point = [x, 0.03, z];
  for (let k = 0; k < 5; k++) {
    const edge = (n: number): Point => [
      x + cos(n * 1.256637) * r + dx * 0.48,
      h * 0.47,
      z + sin(n * 1.256637) * r + dz * 0.48,
    ];
    const col = hue[k % hue.length]!;
    g.tri(base, edge(k), edge(k + 1), col);
    g.tri(point, edge(k + 1), edge(k), hue[(k + 1) % hue.length]!);
  }
}
function clawContact(v: Shock, t: number) {
  const age = t - v.born;
  if (age > 0.48) return;
  const h = 1 - ease(age / 0.48);
  const mask = v.contactMask;
  for (const s of [-1, 1]) {
    if (mask === (s < 0 ? 1 : 2)) continue;
    const [x, z] = v.clawHits[s < 0 ? 0 : 1];
    g.glow(x, 0.11, z, 1.32, '#ff6c34', 0.8 * h);
    if (age < 0.32) ring(x, 0.063, z, 0.23 + age * 3.21, age < 0.15 ? '#ffb366' : '#a53923', 14, 0.026 * h);
    for (let j = 0; j < 11; j++) {
      const angle = j * 2.4,
        rad = 0.16 + age * (1 + hashFloat(j) * 2.5),
        u = x + rad * cos(angle),
        w = z + rad * sin(angle);
      const y = 0.052 + age * (0.41 + hashFloat(j + 7) * 1.82) - 5.2 * age * age;
      if (y > 0.05) g.box(u, y, w, 0.04, 0.048, 0.074, j % 3 ? '#ac7961' : '#f59b56', age * 17, age * 14);
    }
  }
  if (!prefs.steady) g.light(v.contactX, 0.1, v.contactZ, '#ff6939', 0.6 * h, 4);
}
function blastWave(v: Shock, t: number) {
  clawContact(v, t);
  const dt = t - v.born,
    low = v.phase === 3,
    inks = low ? ['#914327', '#e66326', '#ffe59b'] : ['#751832', '#dc4352', '#ffbd63', '#9d2637', '#611531'];
  impactFront(v, dt);
  for (const [a, b] of v.tracks) {
    const wide = hypot(a.x - b.x, a.z - b.z) < 0.05,
      n = wide ? 16 : 24;
    for (let j = 0; j < n; j++) {
      const f = j / n,
        u = hashFloat(j) * 6.2832,
        h = hashFloat(j + 11),
        amp = wide ? v.radius * 0.89 : v.radius * 0.61;
      const offset = clamp((dt - (wide ? 0.04 * h : f * 0.12)) / 0.82);
      if (offset <= 0 || offset >= 1) continue;
      const x = mix(a.x, b.x, f) + cos(u) * amp * (0.4 + h * 0.56),
        z = mix(a.z, b.z, f) + sin(u) * amp * (0.4 + h * 0.56);
      const lift = ease(offset * 6) * (1 - ease((offset - 0.38) / 0.62));
      crystal(
        x,
        z,
        (low ? 0.12 + h * 0.1 : 0.24 + h * 0.98) * lift,
        0.24 * cos(u) * lift,
        0.32 * sin(u) * lift,
        0.125 * lift,
        inks,
      );
      if (!(j % 5)) g.glow(x, 0.17, z, 1.4, red, 0.65 * lift);
    }
    if (wide && dt < 0.43) ring(a.x, 0.11, a.z, v.radius * ease(dt / 0.43), '#ff9352', 24, 0.018);
  }
}
/** The Bulwark's strike and rupture, a gravity well, and the last shot's light and impact. */
export function damageAndLight() {
  const { t, discharge: d, shock } = run;
  if (shock) blastWave(shock, t);
  for (const { well } of [run, ...(run.squad?.mates ?? [])]) if (well) gravityWell(well);
  if (d) {
    const age = t - d.born,
      q = clamp(age / 1.64),
      h = 1 - q,
      y0 = d.y ?? 1.46;
    // The plate tears open on the sprite itself. Keep the world flash
    // short enough to leave the failing limbs visible through the fall.
    const flash = 1 - ease(age / 0.36);
    g.glow(d.x, y0, d.z, 2.7, gold, 0.74 * flash);
    if (!prefs.steady) g.light(d.x, y0, d.z, red, 0.53 * flash + 0.11 * h, 6.3);
    for (let j = 0; j < 16; j++) {
      const rot = j * 2.4,
        r = ease(q * 1.66) * (2.8 + 2.46 * hashFloat(j));
      const x = d.x + cos(rot) * r,
        z = d.z + sin(rot) * r;
      const y = max(0.056, y0 + q * (2.5 + 9.4 * hashFloat(j + 33)) - 15 * q * q);
      const w = 0.079 * h + 0.016;
      g.box(x, y, z, w, w * 0.62, w * 1.78, j % 2 ? '#941f39' : '#c18462', rot + q * 9, q * 17);
    }
  }
  discharges();
}
/** The lost team's bodies. */
export function fallen(t: number) {
  for (const m of lostTeam) {
    if (abs(m.z - g.cam.z) > 28) continue;
    creature('fallen', 'idle', t, m.id, m.x, m.z, deckLevel(run.ramps, m.x, m.z));
  }
}
