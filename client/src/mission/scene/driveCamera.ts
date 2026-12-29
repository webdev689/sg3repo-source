// Exterior view during a rollover, on defeat or while the cabin loads. It stands behind and over the vehicle. It
// keeps the horizon still over broken ground, leans into a turn and falls back with speed. It closes in at once when
// something is in the way and eases out again after; with no room behind, it climbs over the roof.
import type { VehicleState } from '../../rules/vehicles.ts';
import type { Camera } from '../render/g.ts';
import type { Run } from '../run.ts';
import { groundClearance } from './cameraClearance.ts';
import type { Field } from './frame.ts';
import { abs, angle, clamp, cos, max, min, mix, pi, sin } from './shared.ts';

/** How far behind the vehicle it hangs on a wide screen and on a tall one, metres, and how much farther at speed. */
const ARM = { wide: 8.47, tall: 10.6, speed: 0.81 };
/** The speed, metres a second, at which it is as far back as it goes. */
const FAST = 24;
/** How far it stays off what is behind it, and how far to each side of its line it looks for that. */
const [OFF, BESIDE] = [0.23, 0.34];
/** How far it is tipped up at a time to look for room, the most, and the room that is enough. */
const TIP = { step: 0.1875, most: 1.31, enough: 5.4 };
/** How far off the ground is looked over for what is in the way. */
const REACH = ARM.tall + ARM.speed + 2;

type Seat = { readonly orbit: number };

export class DriveCamera {
  private at = -1;
  private id = -1;
  private back = false;
  private pace = 0;
  private felt = 0;
  private heading = 0;
  private y = 0;
  private arm = 0;
  private focus = 1.76;
  private bank = 0;
  private slope = 0;
  private shoulder = 0;
  private rise = 0;

  /** The camera for the player's look, `back` while they look behind. */
  view(
    run: Run,
    car: VehicleState,
    { orbit }: Seat,
    field: Field | undefined,
    wide: boolean,
    back: boolean,
    motion = 1,
  ): Camera {
    // The chase and army seats can also need the recovery camera after the vehicle is lost.
    const roam = car.roam;
    const rolling = roam?.tumbles || roam?.tipped;
    const lost = run.dead || car.wrecked !== null || car.hp <= 0;
    const dt = run.t - this.at;
    const cut = dt < 0 || dt > 0.5 || this.id !== car.id || this.back !== back;
    [this.at, this.id, this.back] = [run.t, car.id, back];
    const ease = (from: number, to: number, hz: number) => (cut ? to : mix(from, to, 1 - Math.exp(-dt * hz)));
    // The suspension already knows the acceleration before interpolation. Differencing the
    // displayed speed turns a correction or a skipped frame into a false brake stomp.
    const acceleration = roam?.felt?.[0] ?? (dt > 0 ? (car.speed - this.pace) / dt : 0);
    this.felt = cut ? 0 : dt > 0 ? ease(this.felt, clamp(acceleration, -20, 12), 9) : this.felt;
    this.pace = car.speed;
    if (cut) this.arm = 0;

    const speed = clamp(abs(car.speed) / FAST);
    const yaw = car.yaw + (back ? pi : 0);
    const off = angle(yaw - this.heading);
    // Turned about, it is behind at once.
    this.heading = !cut && abs(off) < 1.55 ? this.heading + off * (1 - Math.exp(-dt * (11.5 - 3 * speed))) : yaw;
    const level = rolling ? car.y - 1.18 * (1 - cos(car.roll)) : car.y;
    this.y = clamp(ease(this.y, level, 12), level - 0.49, level + 0.55);
    const drift = clamp(car.slip * 0.018, -0.108, 0.108);
    // The look the next tick takes is where the player already sees.
    const turned = back ? 0 : orbit + angle(run.p.yaw - car.yaw - orbit);
    const facing = this.heading + turned + (back ? 0 : drift);
    const across = roam?.felt?.[1] ?? car.yawRate * car.speed;
    this.bank = ease(this.bank, clamp(across * 0.0019, -0.023, 0.023), 5.5);
    this.slope = ease(this.slope, clamp((roam?.grade[0] ?? 0) * 0.53, -0.175, 0.14), 6.5);
    const lift = lost ? 0.36 : back ? 0.235 : -run.p.pitch;
    const look = lift + (roam?.tumbles ? 0.13 : 0) + (back ? this.slope : -this.slope) + speed * 0.043;
    this.shoulder = ease(this.shoulder, clamp(car.yawRate * speed * 0.6, -0.5, 0.5), 6.5);

    const shift = rolling ? -sin(car.roll) * 1.18 : 0;
    const target = {
      x: car.x + shift * cos(car.yaw) + cos(facing) * this.shoulder,
      y: this.y + 1.51 + 0.27 * speed,
      z: car.z + shift * sin(car.yaw) + sin(facing) * this.shoulder,
    };
    // Scale the extra suspension motion independently of obstacle clearance, speed and the player's look.
    const far = (wide ? ARM.wide : ARM.tall) + speed * ARM.speed + motion * clamp(this.felt * 0.018, -0.28, 0.22);
    const sweep = field && groundClearance(field, target, REACH);
    /** The way back from the target, tipped up by `up` more than the look. */
    const behind = (up: number, arm: number) => {
      const flat = cos(look + up) * arm;
      return { x: target.x - sin(facing) * flat, y: target.y + sin(look + up) * arm, z: target.z + cos(facing) * flat };
    };
    const room = (up: number) => {
      if (!sweep) return far;
      let limit = far;
      for (const beside of [0, -BESIDE, BESIDE]) {
        const [dx, dz] = [cos(facing) * beside, sin(facing) * beside];
        const [from, to] = [target, behind(up, limit + OFF)].map(({ x, y, z }) => ({ x: x + dx, y, z: z + dz }));
        limit = min(limit, max(0, sweep(run, from!, to!) * (limit + OFF) - OFF));
      }
      return limit;
    };
    let [want, best] = [0, -1];
    for (let up = 0; up <= TIP.most && best < TIP.enough; up += TIP.step) {
      const tip = clamp(1.42 - look, 0, up),
        free = room(tip);
      if (free > best + 0.05) [best, want] = [free, tip];
    }
    this.rise = ease(this.rise, want, want > this.rise ? 12 : 3);
    this.arm = max(0.4, min(room(this.rise), this.arm ? ease(this.arm, far, 4.75) : far));
    // Rolling over in a tight place, it is seen from straight above.
    if (roam?.tumbles && this.arm < 3.9)
      return { x: target.x, y: target.y + 4.4, z: target.z + 0.2, yaw: 0, pitch: -1.52, fov: lens(1.29) };
    this.focus = ease(this.focus, 1.79 - 0.195 * speed * speed, 6);
    return {
      ...behind(this.rise, this.arm),
      yaw: facing,
      pitch: -look - this.rise * 0.62,
      roll: motion * this.bank,
      fov: lens(this.focus - 0.25 * min(1, this.rise)),
    };
  }
}

/** A lens by how far in front of it the picture lies when it is two high, as the angle it takes in from top to foot. */
export const lens = (focus: number) => 2 * Math.atan(1 / focus);
