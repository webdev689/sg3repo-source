// Follow the local pilot only. Camera offsets never feed back into movement, aiming or room messages.
import { even } from '../crew/even.ts';
import { playerPicture } from '../crew/fieldPlayer.ts';
import { basis, project } from '../render/geometry.ts';
import type { Camera } from '../render/g.ts';
import { aimPoint } from './aimPoint.ts';
import { cameraClearance } from './cameraClearance.ts';
import { ctx, edge, type Frame, prefs, profile, run, setOutsideView } from './frame.ts';
import { bay, bayCarry, liftSeconds, type CarryAction, type Point } from '../recovery.ts';
import { angle, atan2, clamp, ease, hypot, mix } from './shared.ts';
import { stageOf } from '../../platform/introStage.ts';

// The carried pair have a fixed ground mark for the two choreographed transfers.
// During the walk, use the pilot's heading and pitch exactly as in first person.
export function carryPivot(p: Camera, eye: Camera, { phase, age }: CarryAction, anchor: Point, floor = 0): Camera {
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
  return eye;
}

export class FollowCamera {
  private last: number | undefined;
  private switchTime = 0;
  private distance = Infinity;
  private blocked = false;
  private parallax = 0;
  private sightAt: number | undefined;

  view(eye: Camera, frame: Frame, clearance = cameraClearance, sight = aimPoint): Camera {
    const { run: state, thirdPerson, wrist, prefs: settings } = frame;
    const phase = stageOf(state.step).rescue ? state.rescue?.phase : undefined;
    const want = Number(!!thirdPerson);
    const before = this.last;
    const elapsed = before === undefined ? Infinity : state.t - before;
    const jumped = elapsed < 0 || elapsed > 0.5;
    const reset = jumped || settings.steady;
    this.last = state.t;
    if (!stageOf(state.step).play || state.dead || phase === 'blast' || wrist?.active) {
      this.last = undefined;
      return eye;
    }
    const change = clamp(want - this.switchTime, -elapsed / 0.23, elapsed / 0.23);
    this.switchTime = reset ? want : this.switchTime + change;
    const blend = ease(this.switchTime);
    // Reduced motion snaps the lens every frame, but keeps the wall's hysteresis so a door jamb cannot cut views.
    if (jumped || !blend) {
      this.distance = Infinity;
      this.blocked = false;
    }
    if (!blend) return eye;

    const carry = bayCarry(state);
    const target = phase === 'find' || phase === 'lift' ? bay.fallen : bay.safe;
    const root = carry ? carryPivot(state.p, eye, carry, target) : eye;
    // Opening the angle at Hale's side keeps the kneeling pilot from hiding him.
    // Give the player their full orbit back as they look away or leave the body.
    let beside = 0;
    if (!state.gun && phase && !carry) {
      const dx = target.x - state.p.x;
      const dz = target.z - state.p.z;
      const bearing = angle(atan2(dx, -dz) - state.p.yaw);
      beside = ease((2.9 - hypot(dx, dz)) / 1.42) * ease((1.3 - Math.abs(bearing)) / 0.98);
    }
    const follow = { ...root, pitch: root.pitch * (1 - 0.56 * beside) };
    const loaded = !!carry;
    const armed = !!state.gun && stageOf(state.step).screen !== 'hub' && !loaded;
    const ads = armed ? ease(state.aim) : 0;
    const back = loaded ? 3.94 : mix(3.6, 1.82, ads) - 1.61 * beside;
    const side = loaded ? 0.56 : armed ? mix(0.84, 0.86, ads) : 0.77 + 1.36 * beside;
    const rise = loaded ? 0.57 : armed ? mix(0.4, 0.265, ads) : 0.36 + 0.19 * beside;
    const { F, R, U } = basis({ ...follow, pitch: clamp(follow.pitch, -0.91, 0.78) });
    const offset = (i: 0 | 1 | 2) => -F[i] * back + R[i] * side + U[i] * rise;
    const dx = offset(0),
      dy = offset(1),
      dz = offset(2);
    const desired = { x: follow.x + dx, y: follow.y + dy, z: follow.z + dz };
    const length = hypot(dx, dy, dz);
    const room = length * clearance(state, follow, desired, !!frame.profile.drill);
    // Retract immediately at a wall. Let the lens recover progressively when the wall ends.
    this.distance = reset ? room : Math.min(room, this.distance + elapsed * 8);
    this.blocked = this.distance < (this.blocked ? 1.23 : 1.02);
    const reach = Math.min(length * blend, this.distance);
    if (this.blocked || reach < 0.98) return eye;
    const f = reach / length;
    const lens: Camera = {
      x: follow.x + dx * f,
      y: follow.y + dy * f,
      z: follow.z + dz * f,
      yaw: follow.yaw - 0.58 * beside * f,
      pitch: follow.pitch - (loaded ? 0.216 : 0.177 + 0.115 * beside) * f,
      fov: mix(eye.fov ?? 1.04, mix(1.058, 0.778, ads), blend),
    };
    if (armed) {
      const [fx, fy, fz] = sight(state, settings.assist, !!frame.profile.drill);
      const { p } = state;
      // The sight line crossing an edge moves the depth at once, which swings the offset lens against the turn.
      // Ease the parallax (inverse distance), as the aim point does after a kill; the point stays on the eye ray.
      const depth = Math.max(hypot(fx - p.x, fy - p.y, fz - p.z), 1e-3);
      const eased = !jumped && before !== undefined && this.sightAt === before;
      this.parallax = eased ? this.parallax + (1 / depth - this.parallax) * Math.min(1, elapsed * 12) : 1 / depth;
      this.sightAt = state.t;
      const k = 1 / this.parallax / depth;
      lens.focus = [p.x + (fx - p.x) * k, p.y + (fy - p.y) * k, p.z + (fz - p.z) * k];
      const [x, y, z] = lens.focus;
      lens.yaw = atan2(x - lens.x, lens.z - z);
      lens.pitch = atan2(y - lens.y, hypot(x - lens.x, z - lens.z));
    }
    return lens;
  }
}

const cameras = new WeakMap<Frame['g'], FollowCamera>();
export function missionView(eye: Camera & { shoulder?: Camera }, frame: Frame) {
  let camera = cameras.get(frame.g);
  if (!camera) cameras.set(frame.g, (camera = new FollowCamera()));
  // The original angular impulse still drives shoulder clearance and
  // follow. A blocked shoulder instead shows the first-person gun.
  const anchor = eye.shoulder ?? eye;
  const view = camera.view(anchor, frame);
  setOutsideView(view !== anchor);
  return view === anchor ? eye : view;
}

// Keel renders its own scene on a second surface. Project the same unarmed pilot
// onto that surface using the lens and logical viewport used by the deck.
export function drawDeckPlayer(c: Camera) {
  const { p } = run;
  const sole = project(c, basis(c), p.x, 0, p.z, edge.w, edge.h);
  if (sole.depth <= 0.05) return;
  const k = (1.85 / 60) * sole.k;
  const picture = playerPicture({ ...run, gun: null }, profile.look, prefs.steady, false, c.yaw);
  ctx.save();
  ctx.fillStyle = '#060c1480';
  ctx.beginPath();
  ctx.ellipse(sole.x, sole.y, 15 * k, 3.8 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  even(ctx, picture, sole.x - 48 * k, sole.y - 72 * k, k * picture.width, k * picture.height);
  ctx.restore();
}
