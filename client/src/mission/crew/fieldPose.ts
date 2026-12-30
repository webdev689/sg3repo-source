// Drive the Commander joints from the room snapshot. Distances are in native
// texels. X is anatomical left, Y down, Z forward. Facing 4 is the back.
import { grabDuration } from '../arms/traversal.ts';
import { facing } from '../field/fronts.ts';
import { bayTreatment, type Treatment } from '../recovery.ts';
import type { Run } from '../run.ts';
import { cos, ease, hypot, mix, sin } from '../scene/shared.ts';
import type { Limb, Pose, Rig, Vec } from './native.ts';
import { keys, ramp } from './timing.ts';

import { scale } from './native.ts';
export { scale };
type Player = Pick<Run['p'], 'x' | 'z' | 'vx' | 'vz' | 'yaw' | 'pitch' | 'bob' | 'motion'>;
type State = Pick<Run, 'gun' | 'blade' | 'aim' | 'action' | 'act' | 't' | 'sprint' | 'rescue' | 'step'> & { p: Player };
function blend(a: Vec, b: Vec, t: number): Vec {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

const cel = (t: number) => Math.floor(t * 30 + 1e-7) / 30;

// Only the rendered pose steps forward. Releasing Interact immediately
// returns the body to the player's feet unless the scene requests a withdrawal.
function reach(p: Player, aid?: Treatment) {
  if (!aid) return 0;
  if (!aid.withdrawing) return ramp(cel(aid.age), 0, 0.39);
  return hypot(p.vx, p.vz) < 0.09 ? 1 - ramp(cel(aid.age), 0.14, 0.69) : 0;
}

export function plantedFeet(run: State, aid = bayTreatment(run)) {
  const { x, z } = run.p;
  if (!aid) return { x, z };
  const dx = aid.target.x - x,
    dz = aid.target.z - z;
  const step = reach(run.p, aid) * (1 - 0.54 / Math.max(0.54, hypot(dx, dz)));
  return { x: x + dx * step, z: z + dz * step };
}

/** Discrete presentation state. Cache by these values, never by world position or raw game time. */
export function fieldFrame(run: State, yaw: number, steady: boolean, aid = bayTreatment(run)) {
  const { p, action, gun } = run;
  const m = p.motion;
  const speed = hypot(p.vx, p.vz);
  const kneel = reach(p, aid);
  const grab = m?.kind === 'mantle' || m?.kind === 'climb';
  // The grip stays fixed even when the pilot looks away or reaches the landing.
  const grip = grab && m.from && m.to && (m.to[0] !== m.from[0] || m.to[2] !== m.from[2]);
  const look = grip ? facing(m.to[0] - m.from[0], m.to[2] - m.from[2], yaw) : facing(sin(p.yaw), -cos(p.yaw), yaw);
  const pull = grab ? m.tick / grabDuration(m) : 0;
  const air = m?.kind === 'jump' || m?.kind === 'boost' || m?.kind === 'fall';
  const tuck = air ? ease(m.tick / 7) * (1 - 0.8 * ease(-(m.velocity ?? 0) / 7)) : 0;
  const moving = !kneel && speed > 0.09 && (!m || m.kind === 'ground');
  const clip = moving ? (run.sprint ? 'sprint' : 'walk') : grab || air ? 'walk' : 'idle';
  const dir =
    kneel && aid ? facing(aid.target.x - p.x, aid.target.z - p.z, yaw) : moving ? facing(p.vx, p.vz, yaw) : look;
  const stride = clip === 'sprint' ? 5 : 3;
  const count = clip === 'sprint' ? 16 : 12;
  const phase = Math.floor(p.bob / (2.35 * stride * scale)) % count;
  const frame = moving ? phase : clip === 'idle' ? 0 : 2;
  const throwing = action === 'throw' || action === 'frag';
  const release = action === 'throw' ? 0.66 : 0.62;
  const raise = action === 'throw' ? 0.98 : 0.92;
  const cast = throwing && run.act >= 0.16 && run.act < raise;
  const age = cel(run.act);
  return {
    dir,
    clip,
    frame,
    // A squadmate's blade moves with that soldier's own feet, even when the observer stands still.
    walking: moving,
    bladeHeld: !!run.blade && !grab && !kneel,
    // The blade stays selected, but a grab uses the free-hand clip without a gun draw at either end.
    gun: grab && run.blade ? null : gun,
    look,
    bend: kneel ? 0 : Math.round(16 * (m?.crouch ?? 0)) / 16,
    impact: steady ? 0 : Math.round(6 * (m?.impact ?? 0)),
    tuck: Math.round(12 * tuck) / 12,
    jet: m?.kind === 'boost' ? (steady ? 1 : 1 + (Math.floor(m.tick / 3) % 3)) : 0,
    grab,
    pull,
    kneel,
    breath: steady || moving ? 0 : Math.round(sin(run.t * 2.7) * 1.25),
    cast: cast ? action : null,
    throwTime: cast ? (run.act >= release ? Math.max(0, age - release) : age - release) : 0,
  } as const;
}
export type FieldFrame = ReturnType<typeof fieldFrame>;

/** Rotate the foot's rings and the shin together. The original toe roll and
 * heel contacts survive sideways travel and hopping off the deck. */
function leg(l: Limb, f: FieldFrame, drop: number): Limb {
  const { tuck, bend, pull, kneel } = f;
  const side = l.side;
  const A: Vec = [l.A[0], l.A[1] + drop, l.A[2] - bend * 3];
  const knee = l.K ?? [side * 4.75, 55.2, 0.32];
  const fold = tuck + Math.sin(Math.PI * pull);
  const lift = (side < 0 ? 9 : 3) * fold;
  const K: Vec = [
    knee[0] + side * (3.5 * bend + 2 * fold + kneel * 3),
    knee[1] + 0.35 * drop - lift + (side < 0 ? 7 : -5) * kneel,
    knee[2] + 7 * bend + 3 * fold + 7 * kneel,
  ];
  const step = (v: Vec): Vec => [v[0], v[1] - lift, v[2] - 3 * fold];
  return {
    ...l,
    A,
    K,
    ...(l.B ? { B: step(l.B) } : {}),
    foot: l.foot && l.foot.map(([a, b]) => [step(a), step(b)]),
  };
}

function brace(l: Limb, E: Vec, hand: Vec): Limb {
  return { ...l, E, P: blend(E, hand, 0.71), hand };
}

function actionArm(l: Limb, f: FieldFrame, sh: Vec): Limb {
  const side = l.side,
    right = side < 0;
  const [x, y, z] = sh;
  const elbow = (a: number, b: number, c: number): Vec => [x + side * a, y + b, z + c];
  if (f.kneel) {
    const reach = ease(f.kneel);
    const E = blend(l.E, elbow(12, 8, 5), reach);
    const hand = blend(l.hand, [side * (right ? 6 : 9), right ? 65 : 67, 17], reach);
    return brace(l, E, hand);
  }
  if (f.grab) {
    const high = 1 - ramp(f.pull, 0.12, 0.82);
    const reach = ramp(f.pull, 0, 0.12) * (1 - ramp(f.pull, 0.79, 1));
    return brace(l, blend(l.E, elbow(13, 8 - 15 * high, 5), reach), blend(l.hand, elbow(8, 14 - 28 * high, 12), reach));
  }
  if (f.cast) {
    // Plant the supporting arm, wind back, then lead with the elbow before
    // the authored 620 ms frag or 660 ms beacon release.
    if (!right) return brace(l, elbow(12, 6, 5), elbow(5, 4, 15));
    const [ex, ey, ez, hx, hy, hz] = keys<[number, number, number, number, number, number]>(f.throwTime, [
      [-0.5, 11, 9, 1, 9, 16, 3],
      [-0.31, 13, 5, 1, 10, 6, 10],
      [-0.09, 16, -2, -5, 14, -12, -5],
      [0, 13, -5, 5, 10, -12, 13],
      [0.09, 10, 0, 8, 4, -1, 17],
      [0.26, 11, 7, 5, 7, 15, 7],
    ]);
    return brace(l, elbow(ex, ey, ez), elbow(hx, hy, hz));
  }
  return l;
}

export function fieldPose(data: Rig, f: FieldFrame) {
  const rest = data.bones[f.clip][f.frame]![f.dir]!;
  const { bend, kneel, breath } = f;
  const drop = 11 * bend + 15 * kneel + f.impact;
  const lean = 3 * bend + 9 * kneel;
  const lower = drop + 3.4 * bend + 7 * kneel + 0.5 * breath;
  const upper = ([x, y, z]: Vec): Vec => [x, y + lower, z + lean];
  const sh = upper(rest.sh);
  const limb = (source: Limb) => {
    const l = leg(source, f, drop);
    const shoulder = upper(l.shoulder);
    return actionArm({ ...l, shoulder, E: upper(l.E), P: upper(l.P), hand: upper(l.hand) }, f, sh);
  };
  const body: Pose = {
    hip: [rest.hip[0], rest.hip[1] + drop, rest.hip[2] - bend * 3],
    sh,
    neck: upper(rest.neck),
    hp: [
      Math.round(rest.hp[0] + sin((f.dir * Math.PI) / 4) * (lean + 2 * kneel)),
      Math.round(rest.hp[1] + lower + 4 * kneel),
    ],
    limbs: [limb(rest.limbs[0]), limb(rest.limbs[1])],
  };
  return body;
}
