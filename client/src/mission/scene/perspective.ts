// A carry is always seen from outside, on a mission whichever of the two the player is. The lens leaves the pilot's
// eyes on the lift, follows behind the pair, and is back in them for the blast. It never feeds back into movement,
// heading or room messages.
import { stageOf } from '../../platform/introStage.ts';
import { EYE_FOV, basis } from '../render/geometry.ts';
import type { Camera } from '../render/g.ts';
import type { Run } from '../run.ts';
import { ownCarry } from '../squad.ts';
import { cameraClearance, groundClearance } from './cameraClearance.ts';
import { type Frame, setOutsideView } from './frame.ts';
import { bay, bayCarry, liftSeconds, lowerSeconds, type CarryAction, type Point } from '../recovery.ts';
import { abs, angle, clamp, ease, hypot, mix, pi } from './shared.ts';

const boom = { back: 3.94, side: 0.56, rise: 0.57, dip: 0.216, fov: 1.058 };
/** The seconds the lens takes to leave the pilot's eyes, and to come back to them. */
const leave = 0.55;
const rejoin = 0.45;
/** With less room than this behind the pair, the lens swings round them for more. */
const roomy = 2.2;
/** The least room the lens passes through on its way round. */
const tight = 1.4;
const step = pi / 36;
const round = 36;
/** Any nearer, the two of them would fill the picture. */
const near = 0.98;

// The carried pair have a fixed ground mark for the two choreographed transfers.
// During the walk, use the pilot's own heading and pitch.
export function carryPivot(p: Camera, { phase, age }: CarryAction, anchor: Point, floor = 0): Camera {
  if (phase === 'lift')
    return { x: anchor.x, z: anchor.z, y: floor + 1.61, yaw: 0, pitch: -0.16 * (1 - ease(age / liftSeconds)) };
  if (phase === 'lower') {
    const a = ease(age / 0.28);
    return {
      x: mix(p.x, anchor.x, a),
      z: mix(p.z, anchor.z, a),
      y: floor + 1.61,
      yaw: p.yaw * (1 - ease(age / 1.5)),
      pitch: mix(p.pitch, -0.16, a),
    };
  }
  return p;
}

/** The carry the lens follows, and the point between the pair it turns about. */
function subject(run: Run): { action: CarryAction; root: Camera } | undefined {
  const action = bayCarry(run);
  if (action) return { action, root: carryPivot(run.p, action, action.phase === 'lift' ? bay.fallen : bay.safe) };
  const own = ownCarry(run);
  if (!own) return undefined;
  const { x, z } = own.action.phase === 'lift' ? own.lying : own.carrier;
  const { yaw, pitch } = run.p;
  return { action: own.action, root: { x, z, y: (own.carrier.motion?.height ?? 0) + 1.61, yaw, pitch } };
}

/** How far the lens is out of the pilot's eyes, 0 to 1. Reduced motion cuts instead. */
function drawnBack({ phase, age }: CarryAction, steady: boolean) {
  if (steady || phase === 'carry') return 1;
  return phase === 'lift' ? ease(age / leave) : 1 - ease((age - lowerSeconds + rejoin) / rejoin);
}

/** The arm from the pair to a lens `swing` round from straight behind them. */
function arm(root: Camera, swing: number) {
  const yaw = root.yaw + swing;
  const { F, R, U } = basis({ ...root, yaw, pitch: clamp(root.pitch, -0.91, 0.78) });
  const offset = (i: 0 | 1 | 2) => -F[i] * boom.back + R[i] * boom.side + U[i] * boom.rise;
  return { yaw, dx: offset(0), dy: offset(1), dz: offset(2) };
}

type Room = (swing: number) => number;

/** Between a swing `short` of room and a `clear` one, where there is just `enough`: the lens slides along a wall. */
function edgeOf(room: Room, enough: number, short: number, clear: number) {
  for (let i = 0; i < 7; i++) {
    const mid = (short + clear) / 2;
    if (room(mid) < enough) short = mid;
    else clear = mid;
  }
  return clear;
}

/** The nearest swing to `last` with room to see the pair: `last` itself, until they turn or back toward a wall. */
function freeFrom(room: Room, last: number) {
  if (room(last) >= tight) return last;
  for (let i = 1; i <= round; i++) {
    for (const way of [1, -1]) {
      const swing = last + way * i * step;
      if (room(swing) >= tight) return edgeOf(room, tight, swing - way * step, swing);
    }
  }
  return last;
}

/** Where the lens heads from `from`: as near straight behind the pair as has room, never through a wall on the way. */
function swingFor(room: Room, from: number) {
  if (!from && room(0) >= roomy) return 0;
  let best = from,
    cost = Infinity;
  for (const way of [1, -1]) {
    const first = way * (Math.floor((way * from) / step + 1e-6) + 1);
    for (let i = 0; i < 2 * round; i++) {
      const swing = (first + way * i) * step;
      const free = room(swing);
      if (free < tight) break;
      const aside = angle(swing);
      const c = abs(aside) + 0.25 * abs(swing - from) + 4 * Math.max(0, roomy - free);
      if (c >= cost) continue;
      cost = c;
      const inward = swing - Math.sign(aside) * step;
      best =
        free >= roomy && abs(aside) > step / 2 && room(inward) < roomy ? edgeOf(room, roomy, inward, swing) : swing;
    }
  }
  return best;
}

export class CarryCamera {
  /** Whether the lens is far enough from the pair to draw them. */
  outside = false;
  private last: number | undefined;
  private distance = Infinity;
  private swing = 0;

  view(eye: Camera, frame: Frame, among?: typeof cameraClearance): Camera {
    const { run, prefs, profile } = frame;
    const seen = subject(run);
    if (!seen) {
      this.last = undefined;
      this.outside = false;
      return eye;
    }
    const { action, root } = seen,
      clearance = among ?? (frame.field ? groundClearance(frame.field, root) : cameraClearance);
    const elapsed = this.last === undefined ? Infinity : run.t - this.last;
    const reset = elapsed < 0 || elapsed > 0.5;
    this.last = run.t;

    const reachOf = (swing: number) => {
      const { yaw, dx, dy, dz } = arm(root, swing);
      const end = { x: root.x + dx, y: root.y + dy, z: root.z + dz };
      const length = hypot(dx, dy, dz);
      return { yaw, dx, dy, dz, length, room: length * clearance(run, root, end, !!profile.drill) };
    };
    const roomAt = (swing: number) => reachOf(swing).room;
    const from = freeFrom(roomAt, reset ? 0 : this.swing);
    const target = swingFor(roomAt, from);
    const turn = clamp((target - from) * (1 - Math.exp(-16 * elapsed)), -7 * elapsed, 7 * elapsed);
    this.swing = angle(reset ? target : from + turn);
    const { yaw, dx, dy, dz, length, room } = reachOf(this.swing);
    // Draw in ahead of a corner, at once at a wall, and back out by degrees when it ends.
    let reach = room;
    for (const ahead of [1, 2, 3, 4])
      for (const way of [1, -1]) {
        const limit = Math.max(roomy, roomAt(this.swing + way * ahead * step)) + ahead * 0.4;
        reach = Math.min(reach, limit);
      }
    this.distance = reset || prefs.steady ? reach : Math.min(reach, this.distance + elapsed * 8);
    const f = this.distance / length;
    const out = drawnBack(action, prefs.steady);
    const lens: Camera = {
      x: mix(eye.x, root.x + dx * f, out),
      y: mix(eye.y, root.y + dy * f, out),
      z: mix(eye.z, root.z + dz * f, out),
      yaw: eye.yaw + angle(yaw - eye.yaw) * out,
      pitch: mix(eye.pitch, root.pitch - boom.dip * f, out),
      fov: mix(eye.fov ?? EYE_FOV, boom.fov, out),
    };
    this.outside = hypot(lens.x - root.x, lens.y - root.y, lens.z - root.z) >= near;
    return lens;
  }
}

const cameras = new WeakMap<Frame['g'], CarryCamera>();
export function missionView(eye: Camera, frame: Frame) {
  let camera = cameras.get(frame.g);
  if (!camera) cameras.set(frame.g, (camera = new CarryCamera()));
  const view = camera.view(eye, frame);
  setOutsideView(camera.outside);
  if (frame.deckCamera && !frame.field && stageOf(frame.run.step).screen === 'hub') return frame.deckCamera;
  return view;
}
