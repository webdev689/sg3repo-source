// Strides, for the footsteps' sound, and the splashes of boots and wheels in water. A stride is measured in metres, so
// pausing and high refresh rates add none. On dry ground the game's own traces draw the prints and the tracks.
import { Brush, type V } from '../../client/src/mission/ordnance/kit.ts';
import type { Contact } from '../../client/src/mission/operations/surface.ts';
import type { FieldG } from '../../client/src/mission/render/g.ts';
import type { MotionState, SurveyRun } from './movement.ts';

type Splash = { x: number; y: number; z: number; t: number };
const spray: V = [0.58, 0.76, 0.76];
/** Seconds a splash lasts. */
const LASTS = 0.48;

export function bootSpacing(low: boolean, sprint: boolean) {
  return low ? 0.54 : sprint ? 1.24 : 0.86;
}

export function traces(height: (x: number, z: number, from?: number) => number) {
  let brush: Brush | undefined;
  const splashes: Splash[] = [];
  let stance = 0,
    step = 0,
    prev: MotionState | undefined;
  function reset() {
    stance = step = 0;
    splashes.length = 0;
    prev = undefined;
  }

  function update(state: SurveyRun, move: MotionState, contact: Contact) {
    const now = state.t,
      then = prev;
    prev = move;
    if (!then || move.driving !== then.driving || (!move.driving && move.mode !== 'ground')) stance = 0;
    else {
      const dx = move.x - then.x,
        dz = move.z - then.z,
        length = Math.hypot(dx, dz),
        base = move.driving ? (state.vehicles?.[0]?.y ?? move.travel.height) : move.travel.height;
      if (length < 7 && length > 0) {
        const gap = move.driving ? 0.68 : bootSpacing(move.low, move.sprint);
        stance += length;
        while (stance >= gap) {
          stance -= gap;
          step++;
          if (contact.surface !== 'water') continue;
          const offset = (step % 2 ? 1 : -1) * (move.driving ? 1.12 : 0.115);
          const yaw = move.driving ? move.yaw : Math.atan2(dx, -dz);
          const x = move.x - (dx * stance) / length + Math.cos(yaw) * offset;
          const z = move.z - (dz * stance) / length + Math.sin(yaw) * offset;
          const y = height(x, z, base);
          if (Math.abs(y - base) <= 0.36) splashes.push({ x, y: y + contact.inundation, z, t: now });
        }
      }
    }
    while (splashes.length && now - splashes[0]!.t > LASTS) splashes.shift();
    move.step = step;
    return (g: FieldG) => {
      if (!g.strikes) return;
      if (brush?.layer !== g.strikes) brush = new Brush(g.strikes);
      for (const { x, y, z, t } of splashes) {
        const age = now - t;
        if (Math.abs(g.cam.x - x) > 25 || Math.abs(g.cam.z - z) > 25 || brush.depth([x, y, z]) < 0.1) continue;
        for (let i = 0; i < 5; i++) {
          const radius = 0.07 + age * (0.36 + i * 0.16);
          const h = (1.2 + 0.34 * i) * age - 4.9 * age * age;
          if (h <= 0) continue;
          const at: V = [x + Math.sin(i * 1.34) * radius, y + h, z + Math.cos(i * 1.34) * radius];
          brush.haze(at, 0.026, 0.035, spray, 0.71 - 1.2 * age, 14 + i);
        }
      }
    };
  }
  return { reset, update };
}
