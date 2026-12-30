// A Vortex at work, from its burst to its collapse: a black core hung over the ground with a bright disc winding into
// it, the ground under it drawn round in three arms, and dirt torn up and pulled in. It steps fifteen times a second,
// as the blade's swings do, and stands still for whoever wants a steady picture.
import type { SupplyTier } from '../../../../shared/crew/supplies.ts';
import { grenadeReach } from '../../platform/itemFacts.ts';
import { g, prefs } from './frame.ts';
import { groundStamp } from './groundStamp.ts';
import { floorUnder, relief } from './level.ts';
import { cos, ease, hypot, max, pi, sin } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';

/** How long the pull lasts, as the rules have it (`foes/well.rs`), and its fall inward. */
const LASTS = 2;
const SNAP = 0.2;
const HIGH = 1.25;
const STEPS = 15;
const TURNS = 8;
const LIGHT = ['#2c0b52', '#5b1f9e', '#8a3cd8', '#b264f6', '#cf90ff', '#f2dcff', '#ffffff'] as const;
const DIRT = ['#1b1712', '#2d261d', '#443a2c'] as const;

/** The ground's three arms, one turn's `step` of them, brighter toward the middle and worn through toward the rim. */
const arms = (step: number, faint: number) =>
  floorStamp(`vortexArms${step}_${faint}`, 128, 128, (b) => {
    for (let i = 0; i < 128 * 128; i++) {
      const [x, y] = [(i % 128) - 63.5, Math.floor(i / 128) - 63.5];
      const r = hypot(x, y) / 64;
      if (r > 1) continue;
      const turn = Math.atan2(y, x) + 5.2 * Math.log(r + 0.12) + (step / TURNS) * ((2 * pi) / 3);
      const crest = 0.5 + 0.5 * cos(3 * turn);
      const grain = hashFloat(i * 1.7 + 3);
      const lit = crest * (1.22 - r) - 0.34 - faint * 0.16;
      if (lit <= 0 || grain > lit * 3.1) continue;
      b.fillStyle = LIGHT[Math.min(4, 1 + Math.floor(lit * 4.6 + grain * 0.6))]!;
      b.fillRect(i % 128, Math.floor(i / 128), 1, 1);
    }
  });

/** The core and its disc, leaning toward the eye: what of the disc is before the core, what is behind it. */
const core = (step: number) =>
  floorStamp('vortexCore' + step, 96, 64, (b) => {
    const put = (x: number, y: number, tone: number) => {
      b.fillStyle = tone < 0 ? '#050208' : LIGHT[tone]!;
      b.fillRect(x, y, 1, 1);
    };
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 96; x++) {
        const [u, v] = [x - 47.5, y - 31.5];
        const ball = hypot(u, v);
        const [tx, ty] = [u * 0.97 + v * 0.24, (v * 0.97 - u * 0.24) / 0.3];
        const disc = hypot(tx, ty);
        const turn = Math.atan2(ty, tx) + 2.6 * Math.log(disc / 46 + 0.05) + (step / TURNS) * pi;
        const crest = 0.5 + 0.5 * cos(2 * turn);
        const heat = 1 - (disc - 17) / 30;
        const grain = hashFloat(x * 7 + y * 131);
        const on = disc > 17 && disc < 47 && crest * 0.75 + heat * 0.7 > 0.42 + grain * 0.38;
        if (on && (ty > 0 || ball > 14)) put(x, y, Math.max(1, Math.min(6, Math.floor(heat * 4.4 + crest * 1.9))));
        else if (ball <= 13) put(x, y, -1);
        else if (ball <= 14.4) put(x, y, 6);
        else if (ball <= 16) put(x, y, v < 0 ? 4 : 3);
      }
  });

export function vortex({ x, y, z, grade = 0 }: { x: number; y: number; z: number; grade?: SupplyTier }, age: number) {
  if (age < 0 || age >= LASTS + SNAP) return;
  const reach = grenadeReach[grade];
  const floor = floorUnder(x, y, z);
  // What is laid on the open ground follows it, and misses a floor held up over it or the ground under a bridge.
  const soil = Math.abs(floor - relief(x, z)) < 0.3;
  const beat = prefs.steady ? 0 : Math.floor(age * STEPS);
  const t = prefs.steady ? 0.5 : beat / STEPS;
  const opens = ease(age / 0.16);
  const shuts = ease((age - LASTS) / 0.12);
  const force = opens * (1 - shuts);
  if (force > 0.02) {
    const wide = 2 * reach * (0.35 + 0.65 * opens) * (1 - 0.85 * shuts);
    // It hangs a hand over the soil, clear of any road, which is laid well above it.
    groundStamp(arms(beat % TURNS, force > 0.7 ? 0 : 1), x, 0.28 + (soil ? 0 : floor), z, wide, wide, 0, soil);
    const beats = prefs.steady ? 1 : 1 + 0.06 * (beat % 3);
    const w = 3.1 * force * beats;
    // Its haze is behind it, so that the core stays black.
    const [dx, dz] = [x - g.cam.x, z - g.cam.z];
    const far = 1.2 / max(1, hypot(dx, dz));
    g.glow(x + dx * far, floor + HIGH, z + dz * far, 2.3 * force, LIGHT[2], 0.75);
    g.sprite(core(beat % TURNS), x, floor + HIGH - w / 3, z, w, (w * 2) / 3);
  }
  // Light and dirt wind in, each on its own round, lower and slower at the rim.
  const pulled = prefs.steady ? 10 : 44;
  for (let j = 0; j < pulled; j++) {
    const round = 0.55 + 0.4 * hashFloat(j * 3 + 1);
    const gone = (t / round + hashFloat(j)) % 1;
    if (t < round * 0.15 || age > LASTS) continue;
    const at = (f: number) => {
      const r = 0.35 + (reach - 0.35) * (1 - f) ** 1.5;
      const a = j * 2.4 + f * f * 4.6;
      return [x + cos(a) * r, floor + 0.08 + (HIGH - 0.1) * f ** 2.4, z + sin(a) * r] as const;
    };
    const [from, to] = [at(max(0, gone - 0.05)), at(gone)];
    if (j % 3) g.rod(from, to, 0.012 + 0.012 * gone, LIGHT[3 + (j % 3)]!, 4);
    else g.box(...to, 0.09, 0.07, 0.08, DIRT[j % DIRT.length === 0 ? (j / 3) % 3 : 1]!, j + 9 * gone);
  }
  if (age >= LASTS) {
    const k = (age - LASTS) / SNAP;
    g.glow(x, floor + HIGH, z, 3.6 * (1 - k), '#ffffff', 1.6 * (1 - k));
  }
  g.light(x, floor + HIGH, z, LIGHT[3], 0.75 * Math.max(force, shuts * (1 - (age - LASTS) / SNAP)), reach + 1.5);
}
