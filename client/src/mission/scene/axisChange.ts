// What the Axis's wave makes of the three who did not reach the ring: it holds each where they stood, the change climbs
// them from the ground up, and what is left standing turns to the Axis and walks to it.
import { type Stance } from '../crew/trooper.ts';
import { pivot, height, width } from '../crew/native.ts';
import { scale } from '../crew/fieldPose.ts';
import { facing, sideFrom } from '../field/fronts.ts';
import { scab, tendril } from '../field/infection.ts';
import { withFieldSeed } from '../field/kit.ts';
import type { Point } from '../render/g.ts';
import { repainted } from '../render/repainted.ts';
import { chance } from '../vehicles/roadLand.ts';
import { outburst } from '../vehicles/turnedLand.ts';
import { CHANGE, WAKES, type Who } from './axisClock.ts';
import type { Ground } from './axisStage.ts';
import { Hostiles } from './elsewhere.ts';
import { g, run } from './frame.ts';
import { clamp, cos, ease, enemySize, max, min, mix, sin } from './shared.ts';
import { recruit } from './yard.ts';

type Lost = Exclude<Who, 'You'>;
/** Which husk each becomes and how tall it stands beside the others, and the place it walks for. */
const made: Readonly<
  Record<Lost, { mask: number; size: number; seed: number; way: readonly [across: number, ahead: number] }>
> = {
  Kovac: { mask: 2, size: 1.06, seed: 91, way: [-6.4, 6] },
  Adair: { mask: 1, size: 0.94, seed: 37, way: [6.8, 6] },
  Moss: { mask: 3, size: 1, seed: 58, way: [-5.9, 4] },
};

/** The husk's own picture: its cells, and the row its feet are on. */
const HUSK = { w: 160, h: 96, feet: 84 } as const;
/** How high over the ground the change has climbed once nothing of the soldier is left, metres. */
const WHOLE = 2.7;

/** How high it has climbed on one of them: about their legs as soon as the wave is past, then in three surges. */
export function climbed(who: Lost, since: number, u: number) {
  const [from, to] = CHANGE[who],
    k = clamp((u - from) / (to - from)) * 3;
  const surge = (Math.floor(k) + ease((k % 1) * 1.5)) / 3;
  return mix(0.34 * ease(since / 1.4), WHOLE, surge);
}

const pictures = new Map<string, { image: OffscreenCanvas; pen: OffscreenCanvasRenderingContext2D }>();
function page(key: string, w: number, h: number) {
  let found = pictures.get(key);
  if (!found) {
    const image = repainted(w, h);
    pictures.set(key, (found = { image, pen: image.getContext('2d')! }));
  }
  return found;
}

/** The edge between the two, `x` metres across from the middle of the body. */
const ragged = (level: number, seed: number, x: number) => {
  const n = (q: number) => {
    const i = Math.floor(q),
      f = q - i;
    return mix(chance(i + 400, seed), chance(i + 401, seed), f * f * (3 - 2 * f));
  };
  return level + 0.44 * (n(x * 5) - 0.5) + 0.2 * (n(x * 17) - 0.5);
};

/** One body's picture with only what is under the edge kept, or only what is over it, and the edge burning. */
function part(
  key: string,
  source: OffscreenCanvas,
  size: { w: number; h: number; feet: number; middle: number; texel: number },
  edge: (x: number) => number,
  under: boolean,
) {
  const { image, pen } = page(key, size.w, size.h);
  pen.globalCompositeOperation = 'source-over';
  pen.clearRect(0, 0, size.w, size.h);
  pen.drawImage(source, 0, 0);
  pen.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < size.w; i++) {
    const row = Math.round(size.feet - edge((i + 0.5 - size.middle) * size.texel) / size.texel);
    if (under) {
      if (row > 0) pen.clearRect(i, 0, 1, row);
      pen.fillStyle = '#ffd08a';
      pen.fillRect(i, row, 1, 1);
      pen.fillStyle = '#ff5b34';
      pen.fillRect(i, row + 1, 1, 2);
      continue;
    }
    // Veins run on ahead of it, up what is still a soldier.
    const long = 4 + 20 * chance(i >> 1, 71) ** 2;
    pen.fillStyle = '#5c162bb0';
    pen.fillRect(i, row - long * 0.6, 1, long * 0.6);
    if (chance(i >> 1, 73) > 0.62) {
      pen.fillStyle = '#d23a35';
      pen.fillRect(i, row - long, 1, long);
    }
    pen.clearRect(i, row, 1, size.h);
  }
  g.dirty(image);
  return image;
}

/** One of them `since` seconds after the wave passed, `u` seconds into the film. */
export function drawChange(who: Lost, at: Stance, ground: Ground, since: number, u: number, steady: boolean) {
  const { mask, size, seed, way } = made[who],
    [from, to] = CHANGE[who];
  const level = climbed(who, since, u),
    whole = level >= WHOLE;
  // They wake one after another, turn to the Axis, and go to it past the empty ring.
  const wakes = ease((u - WAKES - seed * 0.011) / 1.2),
    come = max(0, u - WAKES - 1.5 - seed * 0.006) * 0.66;
  const [gx, , gz] = ground.at(...way),
    far = Math.hypot(gx - at.x, gz - at.z),
    [dx, dz] = [(gx - at.x) / far, (gz - at.z) / far];
  const [x, z] = [at.x + dx * min(come, far), at.z + dz * min(come, far)];
  const y = come ? ground.at(0, 0)[1] : at.y;
  const turned = mix(seed % 2 ? 1.9 : -1.7, 0, wakes),
    [fx, fz] = [dx * cos(turned) - dz * sin(turned), dx * sin(turned) + dz * cos(turned)];
  const held = u > from && u < to && !steady;
  // It shakes them for as long as it climbs, and bows them.
  const shake = held ? 0.022 * sin(u * 71 + seed) : 0,
    bow = 1 - 0.07 * ease((u - from + 0.8) / 1.6);
  const [side, along] = [cos(g.cam.yaw), sin(g.cam.yaw)];

  const tall = enemySize.husk * size * (whole ? 1 : mix(0.86, 1, level / WHOLE)),
    texel = tall / HUSK.h,
    wide = HUSK.w * texel,
    walking = come > 0;
  const beast = Hostiles.frame(
    'husk',
    walking ? 'walk' : held ? 'hit' : 'idle',
    steady ? 0 : walking ? come * 1.5 : held ? (u * 0.8) % 0.16 : run.t,
    mask,
    facing(fx, fz, sideFrom(g.cam, x, z)),
  );
  const edge = (across: number) => ragged(level, seed, across);
  const lower = whole ? beast : part(who, beast, { ...HUSK, middle: 80, texel }, edge, true);
  // A hair nearer the eye than the soldier, so that the two never fight for a depth.
  const near = whole ? 0 : 0.012;
  const [px, pz] = [x + side * shake - along * near, z + along * shake + side * near];
  g.cast(beast, px, y - tall * Hostiles.foot.husk, pz, wide, tall);
  g.sprite(lower, px, y - tall * Hostiles.foot.husk, pz, wide, tall);
  g.contact(x, y + 0.02, z, 0.6, 0.32);
  if (!whole) {
    const body = recruit(who).picture(g, { ...at, vx: 0, vz: 0 }, run.t, steady);
    const upper = part(
      `${who} whole`,
      body,
      { w: width, h: height, feet: pivot[1], middle: pivot[0], texel: scale * bow },
      edge,
      false,
    );
    const high = height * scale * bow;
    const foot = y - (height - 1 - pivot[1]) * scale * bow;
    g.sprite(upper, x + side * shake, foot, z + along * shake, width * scale, high);
    g.glow(x, y + min(level, 1.7), z, 1.1, '#ff5a34', held ? 0.42 : 0.2);
  }
  withFieldSeed(seed * 977, () => bonds(at, seed, ease(since / 0.9), clamp(level / WHOLE), ease((u - to) / 0.35)));
  // What held them bursts as it lets them go.
  const burst = 1 - clamp((u - to) / 0.8);
  if (u > to && burst > 0) {
    g.glow(at.x, at.y + 1.2, at.z, 2.2 * burst, '#ff7a48', 0.7 * burst);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        q = u - to,
        v = 1.6 + 2.6 * chance(seed, i);
      const h = 0.5 + 1.3 * chance(seed, i + 20) + 2.2 * q - 4.9 * q * q;
      if (h > 0)
        g.box(
          at.x + v * q * cos(a),
          at.y + h,
          at.z + v * q * sin(a),
          0.045,
          0.08,
          0.035,
          i % 2 ? '#922238' : '#5b1a2c',
          a + 6 * q,
          9 * q,
        );
    }
  }
}

/** The crystal at their feet and the cords wound up their legs, `k` grown and `up` the body, `broken` once they go. */
function bonds(at: Stance, seed: number, k: number, up: number, broken: number) {
  for (let i = 0; i < 3; i++) {
    const a = seed + i * 2.1,
      r = 0.72 + 0.26 * chance(seed, i);
    outburst(g, at.x + r * cos(a), at.y, at.z + r * sin(a), (0.66 + 0.6 * chance(seed, i + 4)) * k, 4);
  }
  const reach = (0.5 + 1.25 * up) * k * (1 - 0.8 * broken);
  for (let i = 0; i < 4; i++) {
    const a = seed + i * 1.57;
    const cord = Array.from({ length: 8 }, (_, j): Point => {
      const q = j / 7,
        turn = a + 2.6 * q,
        r = mix(0.95, 0.24, min(1, q * 2.2)) + 0.4 * broken * q;
      return [at.x + r * cos(turn), at.y - 0.1 + reach * q, at.z + r * sin(turn)];
    });
    tendril(g, cord, 0.075, scab);
  }
}
