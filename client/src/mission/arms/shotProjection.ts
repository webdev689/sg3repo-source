// Shared shot exposure, colours and impact paths for a field discharge and a range recording.
import type { Point } from '../render/g.ts';
import type { Gun } from '../run.ts';
import { clamp } from '../scene/shared.ts';
import type { Pulse } from './kick.ts';

export const fire: Record<Gun, string> = {
  Crimson: '#ff5848',
  Jovian: '#ffbd6a',
  Saturnian: '#61f8bd',
  Dorset: '#ffa452',
  Gatling: '#ffba62',
};
export const hot = '#fffaea';

export function arrivalOf(a: Pulse) {
  return a.beam ? 0 : Math.max(0, a.distance - 0.55) / (a.kind === 'Dorset' || a.kind === 'Gatling' ? 350 : 1500);
}

/** Sample the leading edge of this 60 Hz exposure. At close range the
 * entire bolt can cross the room in less than one frame. */
export function exposure(a: Pulse, age: number, arrival: number) {
  const rifle = a.kind !== 'Gatling' && a.kind !== 'Dorset';
  const duration = a.beam ? 0.092 : arrival + 2 / 60;
  const head = arrival === 0 ? 1 : clamp((age + 1 / 60) / arrival);
  const tail = a.distance > 0 ? clamp(head - (rifle ? 25 : 6) / a.distance) : 0;
  return { rifle, duration, head, tail };
}

/** Ten fragments spit out against the incoming direction and fall back. */
export function impactSparks(
  a: Pulse,
  age: number,
  rod: (from: Point, to: Point, radius: number, color: string) => void,
) {
  if (age < 0 || age >= 0.3) return;
  for (let j = 0; j < 10; j++) {
    const spin = a.seed + j * 2.4;
    const yaw = a.yaw + Math.sin(spin) * 1.29;
    const speed = 3 + 3 * Math.cos(4 * spin);
    const h = 0.9 + 3.8 * Math.sin(2 * spin);
    const at = (t: number): Point => [
      a.x - t * speed * Math.sin(yaw),
      Math.max(0.02, a.y + t * (h - 9.8 * t)),
      a.z + t * speed * Math.cos(yaw),
    ];
    rod(at(age), at(Math.max(0, age - 0.024)), (1 - age / 0.3) * 0.013, j % 3 ? fire[a.kind] : hot);
  }
}
