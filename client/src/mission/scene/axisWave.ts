// The Axis's wave as it reaches people: the wall at its front, the ground the ring keeps whole, and what it makes of
// the three who did not get there.
import type { RoadState } from '../../rules/vehicles.ts';
import type { Stance } from '../crew/trooper.ts';
import type { facing } from '../field/fronts.ts';
import { withFieldSeed } from '../field/kit.ts';
import { marrow, scab, tendril } from '../field/infection.ts';
import { wisp } from '../field/paint.ts';
import { soil } from '../operations/ecology.ts';
import { FINISH } from '../render/geometry.ts';
import type { Point } from '../render/g.ts';
import { chance, landHeight } from '../vehicles/roadLand.ts';
import type { Wave } from '../vehicles/roadTiles.ts';
import { outburst } from '../vehicles/turnedLand.ts';
import { SPARED, type Who } from './axisClock.ts';
import type { Ground } from './axisStage.ts';
import { Hostiles } from './elsewhere.ts';
import { g, run } from './frame.ts';
import { abs, atan2, clamp, cos, ease, enemySize, hypot, max, min, mix, pi, sin } from './shared.ts';

const lit = (rgb: number) => (FINISH.light << 24) | rgb;
const EMBER = lit(0xff6a3a),
  SEAM = lit(0xffc48a);
const ink = ['#3a1323', '#742037', '#922238', '#bd2a37', '#db383c'] as const;

/** The wall of the wave where it is near the camera: crystal thrown up through the ground, cords of flesh over it,
 *  and the burning line it runs on. */
export function drawFront(road: RoadState, wave: Wave, u: number, steady: boolean) {
  const { x, z, front, spared } = wave,
    { cam } = g;
  const near = hypot(cam.x - x, cam.z - z);
  if (front < 1 || front > near + 130) return;
  const middle = atan2(cam.z - z, cam.x - x);
  const gap = max(2.6, min(9, abs(near - front) * 0.05));
  const n = 34;
  let last: Point | undefined;
  for (let i = -n; i <= n; i++) {
    const a = middle + (i * gap) / front;
    if (abs(a - middle) > pi) continue;
    const [px, pz] = [x + front * cos(a), z + front * sin(a)];
    if (spared && hypot(px - spared[0], pz - spared[1]) < spared[2] + 0.8) {
      last = undefined;
      continue;
    }
    const y = landHeight(road, px, pz) + 1.1;
    const here: Point = [px, y, pz];
    // Which piece of ground this is does not change as the front runs over it, but what bursts from it does.
    const key = Math.round((a * 290) / 2.6),
      beat = steady ? 0 : Math.floor(u * 9);
    const roll = (k: number) => chance(key + beat * 7, k);
    if (last) g.rod(last, here, 0.32, EMBER, 4);
    last = here;
    const high = (4.4 + 12 * roll(1) ** 2) * min(1, front / 40);
    g.glow(px, y + high * 0.3, pz, 3.6 + high * 0.5, '#ff5a30', 0.55);
    for (let j = 0; j < 3; j++) {
      const back = -1 - j * 2.1 - 2 * roll(j + 2),
        side = (roll(j + 5) - 0.5) * gap;
      const [bx, bz] = [px + back * cos(a) - side * sin(a), pz + back * sin(a) + side * cos(a)];
      const h = high * (0.55 + 0.5 * roll(j + 8)),
        w = 0.24 + h * 0.07;
      const tip: Point = [bx + cos(a) * h * 0.42, y + h, bz + sin(a) * h * 0.42];
      const foot = (k: number): Point => [bx + w * cos(k * 2.094 + key), y - 2, bz + w * sin(k * 2.094 + key)];
      for (let k = 0; k < 3; k++) g.tri(foot(k), foot(k + 1), tip, ink[Math.abs(key + j + k) % 5]!);
      if (j === 1) g.rod(foot(0), tip, 0.05, SEAM, 3);
    }
    if (i % 3 === 0) {
      const over = high * 0.8;
      tendril(
        g,
        [
          [px - 4 * cos(a), y - 1, pz - 4 * sin(a)],
          [px - 1.6 * cos(a), y + over, pz - 1.6 * sin(a)],
          [px + 1.8 * cos(a), y + over * 0.72, pz + 1.8 * sin(a)],
          [px + 3.4 * cos(a), y + 0.2, pz + 3.4 * sin(a)],
        ],
        0.42,
        i % 2 ? marrow : scab,
      );
    }
    for (let j = 0; j < 3; j++) {
      const w = 3.4 + high * 0.34 + 1.6 * roll(j + 11),
        back = 4 + 2.4 * j;
      g.sprite(wisp(4), px - back * cos(a), y - 1.6 + j * high * 0.3, pz - back * sin(a), w * 1.4, w);
    }
    if (i % 2 === 0) g.sprite(wisp(2), px + 1.4 * cos(a), y - 1.2, pz + 1.4 * sin(a), 4.4, 2.6);
  }
}

/** The ground the ring's field kept, and the field itself, `force` of 1 as the wave goes round it. */
export function drawShelter(ground: Ground, force: number, steady: boolean, t: number) {
  const [x, y, z] = ground.ring;
  g.cache(
    'spared',
    () => {
      const stone = (k: number) => soil(k % 2 ? 0x57504a : 0x4e4843, 0, 0, 1);
      for (let i = 0; i < 40; i++) {
        const [a, b] = [(i * pi) / 20, ((i + 1) * pi) / 20];
        const edge = (q: number, i: number) => SPARED - 0.24 * chance(i % 40, 12) + q;
        const at = (q: number, r: number, up = 0.05): Point => [x + r * cos(q), y + up, z + r * sin(q)];
        const [r, s] = [edge(0, i), edge(0, i + 1)];
        g.ground(at(a, r), at(b, s), [x, y + 0.05, z], stone(i), stone(i), stone(0));
        g.quad(at(a, r), at(b, s), at(b, s + 0.5, -0.5), at(a, r + 0.5, -0.5), '#1f1719');
      }
    },
    [x, z].join(),
  );
  const glow = 0.16 + 0.84 * force;
  for (let i = 0; i < 14; i++) {
    const a = (i * 2 * pi) / 14 + (steady ? 0 : t * 0.16);
    let last: Point | undefined;
    for (let j = 0; j <= 7; j++) {
      const k = (j / 7) * pi * 0.5,
        r = (SPARED - 0.15) * cos(k);
      const p: Point = [x + r * cos(a + k * 0.5), y + 0.1 + 4.1 * sin(k), z + r * sin(a + k * 0.5)];
      if (last && force > 0.05) g.rod(last, p, 0.008 + 0.03 * force, '#a6f6f6', 3);
      if (j < 4 && i % 2 === 0) g.glow(...p, 0.5 + force, '#7fe9ee', 0.5 * glow);
      last = p;
    }
  }
  g.glow(x, y + 1.5, z, SPARED * 1.3, '#6fdfe8', 0.5 * force);
}

/** Each one's own body: which husk, and how tall it stands beside the others. */
const made: Readonly<Record<Exclude<Who, 'You'>, readonly [mask: number, size: number, seed: number]>> = {
  Kovac: [2, 1.06, 91],
  Adair: [1, 0.94, 37],
  Moss: [3, 1, 58],
};

/** One of them `since` seconds after it passed: crystal and flesh close over them, and something stands up out of it.
 *  Near the end they turn to the player, and come. */
export function drawChange(
  who: Exclude<Who, 'You'>,
  at: Stance,
  ground: Ground,
  since: number,
  u: number,
  steady: boolean,
  face: typeof facing,
) {
  const [mask, size, seed] = made[who];
  const k = ease(since / 0.55);
  const [rx, , rz] = ground.ring;
  const wakes = ease((u - 44.4 - seed * 0.012) / 1.3),
    come = max(0, u - 48.2 - seed * 0.006) * 0.62;
  const far = hypot(rx - at.x, rz - at.z);
  const [dx, dz] = [(rx - at.x) / far, (rz - at.z) / far];
  const [x, z] = [at.x + dx * min(come, far - SPARED), at.z + dz * min(come, far - SPARED)];
  // Until they wake they stand as they were caught, turned off to one side.
  const turned = mix(seed % 2 ? 1.9 : -1.7, 0, wakes);
  const [fx, fz] = [dx * cos(turned) - dz * sin(turned), dx * sin(turned) + dz * cos(turned)];
  const h = enemySize.husk * size * k;
  const walking = come > 0;
  const picture = Hostiles.frame(
    'husk',
    walking ? 'walk' : 'idle',
    steady || wakes === 0 ? 0 : walking ? come * 1.5 : run.t,
    mask,
    face(fx, fz, g.cam.yaw),
  );
  g.cast(picture, x, at.y - h * Hostiles.foot.husk, z, h * Hostiles.aspect.husk, h);
  g.sprite(picture, x, at.y - h * Hostiles.foot.husk, z, h * Hostiles.aspect.husk, h);
  g.contact(x, at.y + 0.02, z, 0.6, 0.32);
  // What closed over them stays where it was, broken open.
  withFieldSeed(seed * 977, () => {
    for (let i = 0; i < 3; i++) {
      const a = seed + i * 2.1,
        r = 0.75 + 0.3 * chance(seed, i);
      outburst(g, at.x + r * cos(a), at.y, at.z + r * sin(a), (0.8 + 0.8 * chance(seed, i + 4)) * k, 4);
    }
  });
  const burst = 1 - clamp(since / 0.7);
  if (burst > 0) g.glow(at.x, at.y + 1, at.z, 2.6 * burst, '#ff7a48', 1.4 * burst);
}
