// The Panther uses the mission's wheel contact, suspension and tyre brush. Footprints use
// two pads and a stride measured in metres, so pausing and high refresh rates leave no extra prints.
import { Brush, STYLE, type V } from '../../client/src/mission/ordnance/kit.ts';
import { Ruts } from '../../client/src/mission/ordnance/ruts.ts';
import type { Contact, Surface } from '../../client/src/mission/operations/surface.ts';
import type { FieldG } from '../../client/src/mission/render/g.ts';
import type { MotionState, SurveyRun } from './movement.ts';

type Height = (x: number, z: number, from?: number) => number;
type Tread = { x: number; y: number; z: number; yaw: number; t: number; side: number; surface: Surface };
const stains: Record<Surface, V> = {
  water: [0.58, 0.76, 0.76],
  ice: [0.52, 0.67, 0.73],
  snow: [0.24, 0.32, 0.37],
  mud: [0.1, 0.075, 0.048],
  paving: [0.12, 0.12, 0.12],
  rock: [0.15, 0.14, 0.12],
  ash: [0.2, 0.13, 0.11],
  sand: [0.38, 0.25, 0.15],
  soil: [0.18, 0.13, 0.093],
};

export function bootSpacing(low: boolean, sprint: boolean) {
  return low ? 0.54 : sprint ? 1.24 : 0.86;
}

export function traces(height: Height) {
  let brush: Brush | undefined, tyres: Ruts | undefined;
  const prints: Tread[] = [];
  let stance = 0,
    step = 0,
    prev: MotionState | undefined,
    stamp = 0;
  let base = 0;
  function reset() {
    stance = step = stamp = 0;
    prints.length = 0;
    prev = undefined;
    tyres?.reset();
  }

  function update(state: SurveyRun, move: MotionState, contact: Contact) {
    const now = state.t,
      car = state.vehicles?.[0],
      then = prev;
    const dt = now - stamp;
    prev = move;
    stamp = now;
    if (move.driving && car) {
      base = car.y;
      if (car.roam?.contact) tyres?.drive([car], now, dt);
    }
    if (!then || move.driving !== then.driving || (!move.driving && move.mode !== 'ground')) stance = 0;
    else {
      const dx = move.x - then.x,
        dz = move.z - then.z,
        length = Math.hypot(dx, dz);
      if (length < 7 && length > 0) {
        const gap = move.driving ? 0.68 : bootSpacing(move.low, move.sprint);
        stance += length;
        while (stance >= gap) {
          stance -= gap;
          step++;
          if (move.driving && contact.surface !== 'water') continue;
          const side = step % 2 ? 1 : -1,
            offset = side * (move.driving ? 1.12 : 0.115);
          const yaw = move.driving ? move.yaw : Math.atan2(dx, -dz);
          const x = move.x - (dx * stance) / length + Math.cos(yaw) * offset;
          const z = move.z - (dz * stance) / length + Math.sin(yaw) * offset;
          const y = height(x, z, move.driving ? base : move.travel.height);
          if (
            contact.surface === 'paving' ||
            contact.surface === 'rock' ||
            Math.abs(y - (move.driving ? base : move.travel.height)) > 0.36
          )
            continue;
          prints.push({
            x,
            y: y + contact.inundation,
            z,
            yaw: yaw + 0.06 * side,
            t: now,
            side,
            surface: contact.surface,
          });
        }
      }
    }
    while (prints.length > 80 || (prints.length && now - prints[0]!.t > 24)) prints.shift();
    move.step = step;
    return (g: FieldG) => {
      if (!g.strikes) return;
      if (brush?.layer !== g.strikes) {
        brush = new Brush(g.strikes);
        tyres = new Ruts(brush, (x, z) => height(x, z, base));
      }
      tyres?.draw(now);
      for (const print of prints) {
        const { x, y, z, yaw, side, surface } = print;
        const age = now - print.t,
          tint = stains[surface];
        if (Math.abs(g.cam.x - x) > 25 || Math.abs(g.cam.z - z) > 25 || brush.depth([x, y, z]) < 0.1) continue;
        if (surface === 'water') {
          if (age > 0.48) continue;
          for (let i = 0; i < 5; i++) {
            const radius = 0.07 + age * (0.36 + i * 0.16);
            const h = (1.2 + 0.34 * i) * age - 4.9 * age * age;
            if (h <= 0) continue;
            const at: V = [x + Math.sin(i * 1.34) * radius, y + h, z + Math.cos(i * 1.34) * radius];
            brush.haze(at, 0.026, 0.035, tint, 0.71 - 1.2 * age, 14 + i);
          }
          continue;
        }
        if (Math.abs(height(x, z, y) - y) > 0.07) continue;
        const sin = Math.sin(yaw),
          cos = Math.cos(yaw);
        const alpha = Math.min(0.75, (24 - age) * 0.11) * (surface === 'ice' ? 0.48 : 1);
        const sole = (d: number, w: number, r: number) => {
          const a = x + sin * d,
            b = z - cos * d,
            up = height(a, b, y);
          const dy = height(a + w * cos, b + w * sin, y) - up,
            dz = height(a + r * sin, b - r * cos, y) - up;
          if (Math.max(Math.abs(dy), Math.abs(dz)) > 0.085) return;
          brush!.quad(
            [a, up + 0.018, b],
            [cos * w, dy, sin * w],
            [sin * r, dz, -cos * r],
            tint,
            alpha,
            STYLE.tyre,
            d + side * 0.15,
            r,
          );
        };
        sole(-0.102, 0.059, 0.053);
        sole(0.058, 0.073, 0.086);
      }
    };
  }
  return { reset, update };
}
