// The transmat's delivery of a weapon or a pack (`transmat.js`): the beacon's claws open, the field charges, the
// stroke falls and what it brings is built out from its middle.
// One continuous deployment clock, in seconds after ground contact.
// All particles are ballistic or parametric so a replay can seek to any frame.
import type { Picture, Point } from '../render/g.ts';
import { ordnanceIcon } from '../arms/ordnanceArt.ts';
import { g } from './frame.ts';
import { groundStamp } from './groundStamp.ts';
import { atan2, cos, ease, hypot, pi, sin } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';

/** What a link brings: its name, its picture, and how high the ground under it is, where that is open country. */
export interface Brought {
  readonly name: string;
  readonly art: Picture | undefined;
  readonly ground?: number;
}
const gatling = (): Brought => ({ name: 'Gatling', art: ordnanceIcon('Gatling') });

/** The delivery at `x, z`, `age` seconds after the beacon lands, at the mission's time `t`. */
export function transmatFX(x: number, z: number, age: number, t: number, steady: boolean, brought = gatling) {
  if (age < 0) return;
  const { name, art, ground } = brought();
  const base = ground ?? 0;
  const a = age,
    tau = 2 * pi,
    cyan = '#69d4e0',
    ice = '#c9f4f3',
    teal = '#388493',
    rust = '#c79359';
  const phase = (start: number, duration: number) => ease((a - start) / duration);
  const open = phase(0.08, 0.39),
    charge = phase(0.29, 0.48) * (1 - phase(0.96, 0.23));
  const flash = phase(0.88, 0.12) * (1 - phase(1, 0.24)),
    hit = 1 - phase(0, 0.14);
  const pulse = steady ? 0.45 : 0.5 + 0.5 * sin(t * 3.9);
  const point = (h: number, r: number, b: number): Point => [x + r * sin(b), base + h, z + r * cos(b)];
  const hub = (lo: number, hi: number, r: number, c: string) => g.rod([x, base + lo, z], [x, base + hi, z], r, c, 12);
  const energy = (steady ? 0.44 : 1) * (0.17 * hit + 0.23 * charge + 0.42 * flash) + 0.082 * open;
  g.light(x, base + 0.27 + 0.39 * flash, z, '#49d5ec', energy, 2.2 + 0.77 * flash);
  // Graphite contact stain and three etched calibration sectors. Dither keeps
  // the deck visible through the field under the renderer's alpha cutoff.
  const plate = floorStamp('linkFoot', 192, 192, (b) => {
    for (let j = 0; j < 192; j++)
      for (let i = 0; i < 192; i++) {
        const u = i - 96,
          v = j - 96,
          r = hypot(u, v),
          n = hashFloat(j * 192 + i);
        if (r > 94) continue;
        const f = ((atan2(u, v) / tau + 1.5) * 3) % 1,
          k = Math.abs(f - 0.5);
        let c = n < 0.78 * (1 - ease((r - 24) / 60)) ? '#0c171c' : null;
        if (k < 0.08 && r < 68) c = n < 0.85 ? '#121a20' : c;
        if (r > 72 && r < 74 && k > 0.04 && k < 0.46) c = '#39858c';
        if (r > 80 && r < 83 && k < 0.115) c = '#72bbc0';
        if (r > 85 && r < 92 && k < 0.008) c = '#acdfdb';
        if (r > 75 && r < 79 && (k * 24) % 1 < 0.16) c = '#497d83';
        if (c) {
          b.fillStyle = c;
          b.fillRect(i, j, 1, 1);
        }
      }
  });
  const span = 0.52 + 1.38 * open;
  groundStamp(plate, x, 0.026, z, span, span, 0, ground !== undefined);
  // Sparks kick off individual claws and return to the deck. Second burst is
  // forced sideways by the discharge, leaving the weapon silhouette clear.
  for (let burst = 0; burst < 2; burst++) {
    const dt = a - (burst ? 0.977 : 0);
    if (dt < 0 || dt > 0.89) continue;
    for (let j = 0; j < (steady ? 12 : 45); j++) {
      const id = (burst * 91 + j) * 4,
        b = (j * tau) / 3 + (hashFloat(id) - 0.5) * (burst ? 2 : 0.96);
      const l = dt - 0.04 * hashFloat(id + 2),
        hot = j % 3 !== 1;
      const speed = (1 + hashFloat(id + 1) * 3.1) * (burst ? 1.28 : 1);
      const up = (0.62 + 2.65 * hashFloat(id + 3)) * (burst ? 1.37 : 1);
      if (l < 0) continue;
      const at = (s: number) =>
        point(0.062 + s * (up - 6.85 * s), (burst ? 0.41 : 0.11) + (speed * s) / (1 + s * 1.9), b);
      const p = at(l);
      if (p[1] < base + 0.027) continue;
      if (hot) {
        const c = burst ? (j % 2 ? cyan : ice) : j % 2 ? '#d77842' : '#ffc576';
        g.rod(at(l - 0.024), p, 0.009, c, 3);
        if (j % 2) g.glow(...p, 0.104, c, 0.62);
      } else {
        const d = 0.022 + 0.027 * hashFloat(id);
        g.box(...p, d * 1.33, d, d * 0.86, j % 2 ? '#69594e' : '#394245', b + l * 13, l * 25);
      }
    }
    if (!steady && dt < 0.48) {
      const dust = floorStamp('linkDust', 32, 20, (b) => {
        for (let j = 0; j < 20; j++)
          for (let i = 0; i < 32; i++) {
            const r = hypot((i - 16) / 16, (j - 10) / 10),
              n = hashFloat(32 * j + i);
            if (n < 0.48 * (1 - r)) {
              b.fillStyle = n < 0.12 ? '#776e60' : '#524f46';
              b.fillRect(i, j, 1, 1);
            }
          }
      });
      const k = Math.sin((pi * dt) / 0.48);
      if (k > 0.01)
        for (let i = 0; i < 12; i++) {
          const p = point(0.03 + dt * 0.27, (burst ? 0.45 : 0.14) + dt * (1.23 + hashFloat(i) * 1.5), (i * tau) / 12);
          g.sprite(dust, ...p, 0.51 * k, 0.23 * k);
        }
    }
  }
  // Telescoping rails feed three sprung induction shoes. As the beacon is
  // consumed the central ferrule locks into a recessed magnetic cradle.
  if (open > 0.005) {
    const press = phase(0.93, 0.085) * (1 - phase(1.015, 0.2));
    if (a >= 1) {
      hub(0.024, 0.126, 0.235, '#1c292e');
      hub(0.126, 0.17, 0.202, '#526069');
      hub(0.17, 0.188, 0.156, '#101a22');
      hub(0.188, 0.2, 0.11, cyan);
    }
    for (let j = 0; j < 3; j++) {
      const b = (j * tau) / 3,
        reach = 0.13 + 0.414 * open,
        h = 0.08 + 0.093 * open - 0.063 * press;
      const part = (r: number, y: number, w: number, d: number, l: number, c: string, tilt = 0) =>
        g.box(...point(y, r, b), w, d, l, c, b, tilt);
      part(reach * 0.54, 0.064, 0.128 * open, 0.077, reach, '#182127');
      part(reach * 0.54, 0.105, 0.076 * open, 0.022, reach * 0.95, '#485862');
      part(reach * 0.55, 0.119, 0.025 * open, 0.011, reach * 0.84, teal);
      part(reach, 0.055, 0.21 * open, 0.061, 0.256 * open, '#121b21');
      part(reach, h * 0.59, 0.174 * open, h, 0.214 * open, '#34424b');
      part(reach, h, 0.185 * open, 0.076, 0.166 * open, '#192835');
      part(reach + 0.078 * open, h + 0.01, 0.127 * open, 0.056, 0.063 * open, '#68727b', 0.3);
      part(reach + 0.117 * open, h * 0.64, 0.111 * open, 0.03, 0.017 * open, rust);
      part(reach - 0.015, h + 0.042, 0.127 * open, 0.016, 0.052 * open, charge > 0.5 ? ice : cyan);
      g.glow(...point(h + 0.069, reach, b), 0.29 * open, cyan, 0.39 + 0.36 * charge);
      // Tapered rails bend inward to the carrier axis, then separate.
      const rise = phase(0.26 + j * 0.035, 0.46),
        drop = phase(0.97, 0.25),
        height = rise * 4.18;
      if (height < 0.03 || drop >= 1) continue;
      const lens = (u: number) =>
        point(
          h + 0.052 + height * u,
          (0.54 - 0.45 * ease(u * 3.65) + 0.18 * u * u) * (1 - drop) + 0.58 * drop,
          b + u * 1.15,
        );
      for (let i = 0; i < 14; i++) {
        const k = i / 14,
          p = lens(k),
          q = lens(k + 1 / 14);
        const spark = (i + Math.floor(a * 28) + j * 4) % 7;
        if (k < drop * 0.96) continue;
        g.rod(p, q, (0.009 + 0.01 * (1 - k)) * (1 - drop), spark < 2 ? ice : spark < 5 ? cyan : teal, 4);
        if (i % 2 === 0) g.glow(...p, 0.52, cyan, (steady ? 0.09 : 0.18) * charge);
      }
    }
  }
  if (charge > 0.002) {
    // Rectangular scan fragments rise around the shaft. The return stroke
    // descends from the ceiling, terminating in the delivery flash.
    for (let i = 0; i < (steady ? 22 : 64); i++) {
      const f = (hashFloat(2 * i) + a * (0.54 + 0.85 * hashFloat(i + 17))) % 1;
      const p = point(0.17 + f * 3.8, 0.18 + 0.56 * hashFloat(i * 2 + 1), i * 2.4 + a * 0.33);
      g.box(...p, 0.014 * charge, (0.022 + 0.145 * hashFloat(i)) * charge, 0.014 * charge, i % 3 ? teal : ice);
    }
    const stroke = phase(0.74, 0.25);
    if (stroke > 0.002 && a < 1.072) {
      const y = base + 4.22 - stroke * 3.89;
      g.rod([x, y, z], [x, base + 4.35, z], 0.029, ice, 5);
      g.glow(x, y, z, 0.68, ice, steady ? 0.25 : 0.76);
    }
  }
  if (flash > 0.01) g.glow(x, base + 0.69, z, 1.76, cyan, flash * (steady ? 0.23 : 0.6));
  if (a < 1) return;
  if (!art) return;
  // Build outwards from the receiver. Each cached cut retains the exact
  // palette, transparency and registration of the final pickup sprite.
  const build = phase(1, 0.325),
    release = phase(1.1, 0.31);
  const y = base + 0.46 + 0.25 * build - 0.105 * release + (steady ? 0 : 0.028 * sin(t * 2.6) * release);
  const n = Math.min(16, 1 + Math.floor((a - 1) * 51));
  const gun =
    n === 16
      ? art
      : floorStamp(name + 'Cut' + n, 128, 56, (b) => {
          const w = n * 4;
          const wide = art.width / 128;
          b.drawImage(art, (64 - w) * wide, 0, 2 * w * wide, art.height, 64 - w, 0, 2 * w, 56);
          b.globalCompositeOperation = 'source-atop';
          for (const side of [-1, 1]) {
            b.fillStyle = cyan;
            b.fillRect(64 + side * w, 0, -side * 8, 56);
            b.fillStyle = ice;
            b.fillRect(64 + side * w, 0, -side * 3, 56);
          }
        });
  const w = 1.54;
  g.sprite(gun, x, y, z, w, (w * 56) / 128);
  g.glow(x, y + 0.29, z, 0.99, cyan, 0.15 + 0.055 * pulse);
  g.glow(x, base + 0.24, z, 0.56, cyan, 0.48 + 0.18 * pulse);
  if (n < 16)
    for (const s of [-1, 1]) {
      const d = (n * w * s) / 32;
      g.glow(x + d * cos(g.cam.yaw), y + 0.34, z + d * sin(g.cam.yaw), 0.37, ice, 0.62);
    }
}
