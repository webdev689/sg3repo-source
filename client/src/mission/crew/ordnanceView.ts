// How a held weapon on a squadmate's billboard lines up with the world seen past it.
import type { Camera, Point } from '../render/g.ts';
import type { Squadmate } from '../../rules/squad.ts';
import { guns } from '../arms/guns.ts';

type Eye = Pick<Camera, 'x' | 'z' | 'yaw'>;

/** Choose the side seen from the eye. The billboard itself still faces the camera plane. */
export function sideFrom(eye: Eye, x: number, z: number) {
  const right = x - eye.x;
  const ahead = eye.z - z;
  return right || ahead ? Math.atan2(right, ahead) : eye.yaw;
}

/** Keep the barrel's actual on-screen slope and take its missing depth from the soldier's heading. */
export function barrelWay(
  camera: number,
  bearing: number,
  { yaw, pitch }: { yaw: number; pitch: number },
  at: Point,
  rear?: Point,
): Point {
  // The card faces the camera, but its artwork was chosen by bearing from the eye.
  const side = rear ? (at[0] - rear[0]) * Math.cos(camera) + (at[2] - rear[2]) * Math.sin(camera) : 0;
  const cy = Math.cos(bearing);
  const sy = Math.sin(bearing);
  const rise = rear ? at[1] - rear[1] : 0;
  const reach = Math.hypot(side, rise);
  const depth = Math.cos(pitch) * Math.cos(yaw - bearing);
  if (reach < 0.12 || Math.abs(depth) > 0.95)
    return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const scale = Math.sqrt(1 - depth * depth) / reach;
  return [depth * sy + scale * side * cy, scale * rise, -depth * cy + scale * side * sy];
}

/** A teammate sends ignition times but no magazine. Only index the rotor, never change their rounds. */
export class Rotor {
  private last = -Infinity;
  private round = 0;

  sample({ gun, trace, action }: Pick<Squadmate, 'gun' | 'trace' | 'action'>, time: number) {
    if (gun !== 'Gatling' || action === 'reload' || time < this.last) {
      this.last = -Infinity;
      this.round = 0;
    }
    if (gun === 'Gatling' && action === 'fire' && trace?.kind === gun && trace.born > this.last) {
      this.round = Number.isFinite(this.last) ? (this.round + 1) % 9 : 0;
      this.last = trace.born;
    }
    return guns['Gatling']!.mag - 1 - this.round;
  }
}
