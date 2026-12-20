// Dorset's Bastion and Sentry. Animation clocks follow the rifle and distance
// travelled in the room, so a dropped render frame cannot restart a shot.
import { guns } from '../arms/guns.ts';
import { combat, frameAt, loadCombat } from '../crew/combat.ts';
import type { FieldAtlas } from '../crew/fieldAtlas.ts';
import { artPicture } from '../fetch.ts';
import { barrelPoint, facing } from '../field/fronts.ts';
import { lerpPoint } from '../field/kit.ts';
import type { G, Picture, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { clamp, cos, ease, enemySize, hypot, pi, sin } from '../scene/shared.ts';
import type { Cut } from '../scene/trauma.ts';
import { scarred } from './blood.ts';

const frames = { Walk: 12, Sprint: 16, Idle: 24, Raise: 12, AimFire: 10, Reload: 36 } as const;
type Clip = keyof typeof frames;
type Pose = readonly [Clip, number];
type Rifle = NonNullable<Host['rifle']>;
const pages = new Map<Clip, Picture>();
const unit = enemySize.soldier / 60;
const width = 96,
  height = 80,
  pivot = 72;
const sentry = guns.Dorset!;
const shot = [20, 20, 20, 20, 30, 30, 40, 40, 40, 60] as const;
const reload = [
  94, 36, 36, 54, 44, 34, 34, 34, 34, 32, 30, 30, 30, 32, 52, 52, 40, 42, 40, 40, 40, 40, 40, 44, 44, 36, 44, 34, 36,
  50, 56, 28, 40, 46, 62, 100,
];

export async function loadSoldiers() {
  await Promise.all([
    loadCombat(),
    ...(Object.keys(frames) as Clip[]).map(async (clip) => {
      const image = await artPicture(`mission/field/sentry/${clip}`);
      try {
        if (image.width !== 8 * width || image.height !== frames[clip] * height)
          throw new Error('Unexpected Sentry sheet for ' + clip);
        const page = new OffscreenCanvas(image.width, image.height);
        page.getContext('2d')!.drawImage(image, 0, 0);
        pages.set(clip, page);
      } finally {
        image.close();
      }
    }),
  ]);
}

export function soldierDirection(camera: number, yaw: number) {
  return facing(sin(yaw), -cos(yaw), camera);
}

// The room parks the guards for the six-second airlock shot. Run their
// approach backwards from those exact marks so the handoff needs no warp.
// The outer file stays clear of the relay barricades as the inner file fans in.
export function patrolApproach(guard: Pick<Host, 'x' | 'z' | 'id'>, age: number) {
  const { x, z, id } = guard;
  const remaining = 3.42 + ((id * 7) % 10) * 0.24 - age;
  if (remaining <= -0.32) return;
  const turn = Math.abs(x) < 18 ? (Math.sign(x) * pi) / 4 : 0;
  // Brake on the last planted step. Sample the walk by metres, including
  // the slow final half step, and turn towards the lock only at rest.
  const brake = 0.36;
  const travel = remaining > brake ? remaining - brake / 2 : clamp(remaining / brake) ** 2 * (brake / 2);
  const cycles = travel / 0.96;
  const distance = cycles * 36 * unit;
  return {
    x: x + distance * sin(turn),
    z: z - distance * cos(turn),
    yaw: pi + turn * ease(1 + remaining / 0.32),
    frame: remaining > 0 ? (12 - (Math.ceil(cycles * 12) % 12)) % 12 : null,
  };
}

// Actual stride lengths from the sheets: 36 pixels for a walk, 80 for a sprint.
// Walking wounded, the leg on the injured side spends less time accepting weight.
function stride(distance: number, limp: boolean, id: number): Pose {
  const cycle = (distance / ((limp ? 36 : 80) * unit) + id * 0.317) % 1;
  if (!limp) return ['Sprint', Math.floor(cycle * 16)];
  const phase = cycle + sin(2 * pi * cycle) * 0.05 * (id & 1 ? 1 : -1);
  return ['Walk', Math.floor(phase * 12)];
}

export function soldierPose(e: Host, gun: Rifle, t: number): Pose {
  // The simulation releases the feet after the burst's 140 ms recoil hold.
  if (e.status === 'walk') return stride(gun.step ?? 0, !!e.limp, e.id);
  if (gun.reloading && e.cool <= sentry.reload + 1e-6)
    return ['Reload', frameAt(reload, (sentry.reload - e.cool) * 1000)];
  // The native trigger and eject events are on cel 1. Its 20 ms preparatory
  // pose belongs before the room releases the shot, including each follow-up.
  if (!gun.suppressed) {
    const trigger = 0.68 + (gun.burst ?? 0) * sentry.interval;
    if (e.status === 'attack' && (e.wind || e.dealt) && (trigger - e.age) * 1000 <= shot[0] + 1e-6)
      return ['AimFire', 0];
    const fired = gun.fired === null ? Infinity : (t - gun.fired) * 1000;
    const age = fired + shot[0];
    const lower = Math.floor((age - sentry.interval * 1000 + 1e-6) / 20);
    if (fired >= 0 && lower < 0) return ['AimFire', frameAt(shot, age)];
    if (e.status === 'attack') return ['Raise', Math.min(11, Math.floor(e.age * 50 + 1e-6))];
    // Sentry's authored Lower strip is Raise in reverse, including its ADS hold.
    if (lower >= 0 && lower < frames.Raise) return ['Raise', frames.Raise - 1 - lower];
  }
  return ['Idle', Math.floor((t + e.id * 0.179) / 0.08) % 24];
}

// An unwounded section uses one batch per clip. Only a stained uniform needs
// a private copy, and never more than a single 96 by 80 cell per exposure.
const cropped = new Map<string, Picture>();
function cut(page: Picture, dir: number, frame: number, clip: Clip) {
  const key = clip + '/' + frame + '/' + dir;
  let image = cropped.get(key);
  if (!image) {
    image = new OffscreenCanvas(width, height);
    image.getContext('2d')!.drawImage(page, dir * width, frame * height, width, height, 0, 0, width, height);
    if (cropped.size >= 64) cropped.delete(cropped.keys().next().value!);
    cropped.set(key, image);
  }
  return image;
}

function body(g: G, pos: Point, dir: number, [clip, frame]: Pose, sites?: Cut[], t = 0) {
  const [x, y, z] = pos;
  const page = pages.get(clip)!;
  if (sites?.length && hypot(x - g.cam.x, z - g.cam.z) < 20) {
    const picture = scarred(g, cut(page, dir, frame, clip), sites, t, height * unit, (height - pivot) / height);
    g.sprite(picture, x, y - (height - pivot) * unit, z, width * unit, height * unit, y + 0.044);
    return;
  }
  const a = (cos(g.cam.yaw) * unit * width) / 2,
    b = (sin(g.cam.yaw) * unit * width) / 2;
  const top = y + pivot * unit,
    bottom = top - height * unit;
  const n = frames[clip];
  g.tile(
    page,
    [x - a, top, z - b],
    [x + a, top, z + b],
    [x + a, bottom, z + b],
    [x - a, bottom, z - b],
    [dir / 8, frame / n, (dir + 1) / 8, (frame + 1) / n],
  );
}

export function rifleTrail(g: G, origin: Point, end: Point, age: number, steady: boolean, flash = origin) {
  if (age < 0 || age >= 0.19) return;
  if (age < 0.09) g.glow(...flash, steady ? 0.36 : 0.94, '#ffb251', (1 - age / 0.09) * (steady ? 0.48 : 1.35));
  const length = hypot(origin[0] - end[0], origin[1] - end[1], origin[2] - end[2]);
  if (length < 0.02) return;
  const travel = clamp(length / 285, 0.065, 0.154);
  const from = clamp((age - 0.035) / travel),
    to = clamp(age / travel);
  if (to <= from) return;
  const tip = lerpPoint(origin, end, to);
  const near = hypot(tip[0] - g.cam.x, tip[1] - g.cam.y, tip[2] - g.cam.z);
  const thick = clamp(near * 0.0016, 0.003, 0.022);
  g.rod(lerpPoint(origin, end, from), tip, thick, '#ffc66d', 3);
  if (!steady && near > 1.2) g.glow(...tip, 0.18, '#ffc66d', 0.48);
}

export function drawSoldier(
  g: G,
  e: Host,
  gun: Rifle,
  t: number,
  y: number,
  steady: boolean,
  sites?: Cut[],
  patrol?: ReturnType<typeof patrolApproach>,
  rig: Pick<FieldAtlas, 'socket'> = combat,
) {
  if (patrol) {
    const pose: Pose = patrol.frame === null ? soldierPose(e, gun, t) : ['Walk', patrol.frame];
    body(g, [patrol.x, y, patrol.z], soldierDirection(g.cam.yaw, patrol.yaw), pose);
    return;
  }
  const recoil = !steady && e.hurt > 0 ? sin(pi * clamp(e.hurt / 0.16)) : 0;
  const yaw = sites?.at(-1)?.yaw ?? g.cam.yaw;
  const pos: Point = [e.x + 0.064 * recoil * sin(yaw), y - 0.065 * recoil, e.z - 0.064 * recoil * cos(yaw)];
  const pose = soldierPose(e, gun, t);
  const moving = pose[0] === 'Walk' || pose[0] === 'Sprint';
  const dir = soldierDirection(g.cam.yaw, moving ? (gun.heading ?? gun.facing) : gun.facing);
  body(g, pos, dir, pose, sites, t);
  if (gun.fired !== null && t - gun.fired < 0.19) {
    // The feet can change course 140 ms after discharge, while the tracer
    // is still in flight. Its launch direction is the room's locked aim.
    const bearing = facing(gun.aim[0] - e.x, gun.aim[2] - e.z, g.cam.yaw);
    const origin = barrelPoint([e.x, y, e.z], g.cam.yaw, unit, rig.socket('Dorset', 'AimFire', bearing, -1, 1));
    const flash =
      pose[0] === 'AimFire' && t - gun.fired < 0.09
        ? barrelPoint(pos, g.cam.yaw, unit, rig.socket('Dorset', 'AimFire', dir, -1, pose[1]))
        : origin;
    rifleTrail(g, origin, gun.tracer, t - gun.fired, steady, flash);
  }
  if (e.status === 'attack' && e.wind && e.age > 0.28 && (pose[0] === 'Raise' || pose[0] === 'AimFire')) {
    const [x, h, z] = barrelPoint(pos, g.cam.yaw, unit, rig.socket('Dorset', pose[0], dir, -1, pose[1]));
    const focus = ease((e.age - 0.28) / 0.4);
    g.glow(x, h + 0.095, z, 0.25 + 0.29 * focus, '#ff995e', focus * (steady ? 0.38 : 0.74));
  }
}

// Two patrols screen the relay approaches in the opening aerial shot.
export function surveySoldier(g: G, x: number, y: number, z: number, yaw: number, t: number, id: number) {
  body(g, [x, y, z], soldierDirection(g.cam.yaw, yaw), ['Walk', Math.floor((t + id * 0.13) / 0.08) % 12]);
}
