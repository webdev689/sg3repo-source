// The armory supplies the same spun beacon in the hand, over the wreck and over Raum.
// The rules own both the preview and the release. A turn after release cannot drag the decal.
import { callClock, PIECE, strikes } from '../ordnance/clock.ts';
import type { Point } from '../render/g.ts';
import type { Thrown } from '../run.ts';
import { handsOf } from '../squad.ts';
import { Arms } from './elsewhere.ts';
import { fragBurstFX, fragCloud } from './fragFx.ts';
import { field, g, prefs, run } from './frame.ts';
import { groundStamp } from './groundStamp.ts';
import { soil } from './level.ts';
import { dropped } from './settled.ts';
import { clamp, cos, ease, hypot, max, mix, pi, sin } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';
import { transmatFX } from './transmat.ts';
import { strikeRadius } from './supportCue.ts';
import { stageOf } from '../../platform/introStage.ts';

const aqua = '#69f6ed',
  teal = '#18bdae',
  fire = '#ff532e',
  heat = '#ffca77';
const tau = pi * 2;

/** The physical release shares the arm's last frame. The arc's origin and destination
 * are captured once in the mission snapshot, even if the player starts sprinting. */
function beacon(a: Thrown, age: number, deck: boolean) {
  const v = clamp((age - callClock.release) / (callClock.land - callClock.release));
  const land = age - callClock.land;
  const path = (f: number): [number, number, number] => [
    mix(a.origin[0], a.x, f),
    mix(a.origin[1], 0.098 + (deck ? 0 : soil(a.x, a.z)), f) + (deck ? 4.1 : 9.6) * f * (1 - f),
    mix(a.origin[2], a.z, f),
  ];
  const [x, y, z] = path(v);
  if (land < 0) {
    g.light(x, y, z, '#53cfe9', 0.17, 0.88);
    if (!prefs.steady)
      for (let j = 1; j <= 5; j++) {
        const h = v - 0.021 * j;
        if (h < 0.07) break;
        const q = path(h);
        q[1] += 0.012 * sin(j * 7 + v * 38);
        g.glow(...q, 0.079 - j * 0.007, '#3ed4e7', 0.38 - j * 0.055);
      }
    const radius = 0.104 + 0.047 * y;
    const mark = floorStamp('ionShadow', 32, 32, (b) => {
      for (let i = 1; i < 31; i++)
        for (let j = 1; j < 31; j++)
          if (hypot(i - 16, j - 16) < 14 && (i * 5 + j * 3) % 7 < 3) {
            b.fillStyle = '#0b121b';
            b.fillRect(i, j, 1, 1);
          }
    });
    if (field) groundStamp(mark, x, 0.025, z, radius * 2, radius * 2, 0, true);
    else groundStamp(mark, x, (deck ? 0 : soil(x, z)) + 0.025, z, radius * 2, radius * 2);
  }
  Arms.beacon(g, x, y, z, run.t, v, a, land, prefs.steady);
}

export function gatlingDrop() {
  const { thrown, age, step, t } = run;
  if (!thrown) return;
  if (stageOf(step).heavyInbound) beacon(thrown, age, true);
  const elapsed = stageOf(step).heavyLanded ? 1 + age : age - callClock.land;
  if (elapsed >= 0) transmatFX(thrown.x, thrown.z, elapsed, t, prefs.steady);
}

/** The perimeter is fixed at the damage boundary. The short moving ticks point outwards.
 * Sample each tread against the ground, including the induction platform and crater rims. */
function footprint(x: number, z: number, kinetic: boolean, age: number) {
  const armed = age < 0;
  const locked = age >= callClock.land;
  const radius = kinetic ? strikeRadius : 1.55;
  const color = kinetic ? (locked ? fire : heat) : aqua;
  const n = kinetic ? 64 : 32;
  const h = (angle: number, r: number, lift = 0): Point => {
    const tx = x + cos(angle) * r,
      tz = z + sin(angle) * r;
    return [tx, soil(tx, tz) + 0.071 + lift, tz];
  };
  for (let j = 0; j < n; j++) {
    if (armed && j % 4 === 3) continue;
    const a = (j * tau) / n;
    g.rod(h(a, radius), h(a + (tau / n) * (armed ? 0.85 : 1), radius), kinetic ? 0.056 : 0.028, color, 4);
    if (j % 4) continue;
    const span = kinetic ? 0.04 : 0.11;
    const r = radius * (armed || prefs.steady ? 0.94 : 0.84 + 0.15 * ((age * 2) % 1));
    for (const side of [-1, 1]) {
      g.rod(h(a, r), h(a + side * span, r * 0.93), kinetic ? 0.048 : 0.018, color, 4);
    }
  }
  const y = soil(x, z);
  for (let j = 0; j < 4; j++) {
    const a = j * pi * 0.5,
      dx = cos(a),
      dz = sin(a);
    g.rod([x + dx * 0.34, y + 0.08, z + dz * 0.34], [x + dx * 0.8, y + 0.08, z + dz * 0.8], 0.037, color, 4);
  }
  if (!locked) return;
  // A narrow acquisition shaft blooms only once the beacon has planted itself.
  const strength = ease((age - callClock.land) / 0.2);
  const end = 1 - ease((age - callClock.land - 0.78) / 0.22);
  if (end > 0)
    g.rod(
      [x, y + 0.19, z],
      [x, y + 0.2 + strength * (stageOf(run.step).relay ? 4.2 : 52), z],
      (kinetic ? 0.052 : 0.027) * end,
      color,
      5,
    );
  g.glow(x, y + 0.2, z, 1.6, color, (prefs.steady ? 0.4 : 0.72) * strength);
}

// A pressure case and four sprung outriggers. Both the lid and all four sides carry
// the trauma cross, so a drop stays identifiable from a high jump or from behind.
export function caseBody(
  x: number,
  y: number,
  z: number,
  jet: number,
  open: number,
  lies?: ReturnType<typeof dropped>,
) {
  const frame = '#172530',
    body = '#30645f',
    rail = '#81989a',
    handle = '#edb14b';
  const at = lies?.at ?? ((a: number, h: number, b: number): Point => [x + a, y + h, z + b]);
  const box = (a: number, h: number, b: number, w: number, v: number, d: number, tint: string) =>
    g.box(...at(a, h, b), w, v, d, tint, 0, lies?.rx, lies?.rz);
  box(0, 0.14, 0, 1.38, 0.16, 1.38, frame);
  box(0, 0.49, 0, 1.22, 0.58, 1.22, body);
  box(0, 0.8, 0, 1.4, 0.15, 1.4, frame);
  box(0, 0.89, 0, 1.28, 0.11, 1.28, rail);
  box(0, 0.952, 0, 0.9, 0.025, 0.9, frame);
  for (const flip of [true, false]) {
    const panel = (a: number, h: number, b: number, w: number, v: number, d: number, tint: string) =>
      flip ? box(b, h, a, d, v, w, tint) : box(a, h, b, w, v, d, tint);
    panel(0, 0.97, 0, 0.16, 0.023, 0.59, aqua);
    for (const sign of [-1, 1]) {
      panel(0, 0.47, sign * 0.615, 0.52, 0.46, 0.035, frame);
      panel(0, 0.47, sign * 0.64, 0.31, 0.088, 0.026, aqua);
      panel(0, 0.47, sign * 0.64, 0.088, 0.31, 0.026, aqua);
      panel(0, 0.817, sign * 0.704, 0.75, 0.041, 0.023, teal);
      for (const k of [-1, 1]) {
        panel(k * 0.415, 0.49, sign * 0.626, 0.084, 0.51, 0.063, rail);
        panel(k * 0.415, 0.76, sign * 0.685, 0.136, 0.22, 0.1, handle);
      }
    }
  }
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const out = 0.69 + open * 0.2;
      const nozzle = at(i * 0.641, 0.135, j * 0.641);
      g.rod(nozzle, at(i * 0.641, 0.89, j * 0.641), 0.126, frame, 6);
      g.rod(at(i * 0.641, 0.46, j * 0.641), at(i * out, 0.048, j * out), 0.066, rail, 6);
      box(i * out, 0.048, j * out, 0.23, 0.096, 0.23, frame);
      if (jet > 0) {
        const trail: Point = [nozzle[0], y - jet * 1.95, nozzle[2]];
        g.rod(nozzle, trail, 0.063, aqua, 5);
        g.glow(...nozzle, 1.38, teal, jet * 0.88);
      }
    }
}

function airDrop(x: number, z: number, seconds: number) {
  const y = soil(x, z);
  const lift = 59 * seconds ** 2 + seconds * 2.7;
  const brake = clamp(1 - seconds * 1.72) * clamp(lift / 2);
  caseBody(x, y + lift, z, brake, ease((0.32 - seconds) / 0.26));
  if (brake > 0) g.light(x, y + lift, z, teal, 0.45 * brake, 4.9);
}

function supplies(x: number, z: number, elapsed: number) {
  const y = soil(x, z);
  const pulse = prefs.steady ? 0.54 : 0.57 + 0.22 * sin(run.t * 5.2);
  const bounce = prefs.steady || elapsed >= 0.22 ? 0 : 0.066 * sin((pi * elapsed) / 0.22);
  const lies = field ? dropped(x, z, 0.89, y + bounce) : undefined;
  const draw = () => caseBody(x, y + bounce, z, 0, 1, lies);
  // Once it has come to rest it is built again only where the ground under it changes.
  if (bounce) draw();
  else g.cache(`crate/${x}/${z}`, draw, [y, lies?.rx, lies?.rz].join(), 'visible');
  g.light(x, y + 1, z, aqua, pulse * 0.43, 3.2);
  g.glow(x, y + 1, z, 1.05, aqua, pulse * 0.42);
  if (elapsed >= 0.74) return;
  for (let j = 0; j < 12; j++) {
    const f = ease(elapsed / 0.74),
      r = 0.81 + 1.13 * f,
      a = j * 2.4;
    g.sprite(fragCloud(j, 0, 0.51 + f * 0.48), x + r * sin(a), y + 0.08, z + r * cos(a), 0.66 + f, 0.31 + f * 0.22);
  }
}

/** Arrival is a single clocked event. Drive heat, rising spall and the expanding pressure
 * front from the recorded impact rather than the lifetime of a local particle system. */
function strike(x: number, z: number, age: number) {
  const y = soil(x, z);
  const ignition = 1 - ease(age / 0.4);
  const bright = prefs.steady ? 0.36 : 1;
  if (ignition > 0) {
    g.rod([x, y, z], [x, y + 67, z], ignition * 0.38, '#fff5ce', 8);
    for (let j = 0; j < 7; j++) {
      const a = (j * tau) / 7,
        r = ignition * 0.5;
      g.rod([x + r * cos(a), y, z + r * sin(a)], [x + r * cos(a), y + 67, z + r * sin(a)], 0.072 * ignition, heat, 4);
    }
    g.light(x, y + 1, z, fire, 1.1 * ignition * bright, 12, 'blast');
  }
  fragBurstFX(x, y + 0.1, z, age * 1.74, prefs.steady, 28);
  for (let j = 0; j < 24; j++) {
    const a = (j * tau) / 24,
      dx = cos(a),
      dz = sin(a);
    const duration = 0.48 + 0.72 * hashFloat(97 + j);
    if (age >= duration) continue;
    const f = age / duration,
      r = (1 - (1 - f) ** 3) * (4 + 4 * hashFloat(147 + j));
    const high = duration * duration * 7.4 * f * (1 - f);
    const point: Point = [x + r * dx, y + high + 0.17, z + r * dz];
    const len = (1 - f) * 0.72;
    g.rod(
      point,
      [point[0] - dx * len, point[1] - (1 - 2 * f) * len, point[2] - dz * len],
      0.049 * (1 - f),
      j % 2 ? heat : fire,
      4,
    );
    g.glow(...point, 0.73, fire, (1 - f) * 0.76 * bright);
    if (age < 0.62) {
      const v = age / 0.62,
        front = strikeRadius * (1 - (1 - v) ** 3);
      const tx = x + dx * front,
        tz = z + dz * front;
      g.sprite(fragCloud(j, 1 - v, 0.23 + 0.77 * ease(v)), tx, soil(tx, tz) + 0.05, tz, 1 + 1.48 * v, 0.5 + v);
    }
  }
}

/** Every call on its way and as it lands, whichever commander made it, and the supplies there for the player. */
export function fieldDrop() {
  const s = run.support;
  if (!s) return;
  const { flight, crate, crates = [], target } = s;
  // The vessel's and the jet's strikes warn in their own way (`ordnance/warnings.ts`).
  if (target && !flight && !strikes(s.selected)) footprint(target.x, target.z, s.selected === 3, -1);
  const calls = handsOf(run);
  calls.forEach(arrival);
  for (const { x, z } of crate ? [crate, ...crates] : crates) {
    const landed = calls.find(({ impact }) => impact?.slot === 2 && hypot(impact.x - x, impact.z - z) < 0.01);
    supplies(x, z, landed?.impact?.age ?? 2);
  }
}

function arrival({ flight, impact, thrown }: ReturnType<typeof handsOf>[number]) {
  if (flight) {
    const { slot, x, z, age } = flight;
    const left = max(0, callClock.impact - age);
    if (!strikes(slot)) footprint(x, z, slot === 3, age);
    if (thrown && age >= callClock.release) beacon(thrown, age, stageOf(run.step).relay);
    if (age >= callClock.land) {
      if (slot === 2) airDrop(x, z, left);
      else if (slot === 3 && left < 0.34) {
        const height = soil(x, z) + left * 128;
        g.rod([x, height, z], [x, height + 12, z], 0.16, '#fff5d9', 6);
        g.glow(x, height, z, 3.6, fire, prefs.steady ? 0.36 : 0.95);
      }
    }
  }
  if (impact?.slot === 3) strike(impact.x, impact.z, impact.age);
  if (!run.brought && impact?.slot === PIECE.boost) suitLock(impact.x, impact.z, impact.age / 0.55);
}

/** The link collapses upward as a pack locks onto the suit, `t` from 0 to 1. There is no case. */
export function suitLock(x: number, z: number, t: number) {
  if (t >= 1) return;
  const h = soil(x, z) + 0.1 + (prefs.steady ? 0.4 : t * 1.65);
  const r = prefs.steady ? 0.5 : 0.88 * (1 - t) + 0.06;
  g.glow(x, h, z, 1.85, aqua, (prefs.steady ? 0.32 : 0.75) * (1 - t));
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    g.rod(
      [x + r * cos(a), h, z + r * sin(a)],
      [x + r * cos(a + 0.39), h, z + r * sin(a + 0.39)],
      0.04 * (1 - t),
      aqua,
      4,
    );
  }
}
