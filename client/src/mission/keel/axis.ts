// What an observer on the bridge sees of the war. The room names the planet.
// Strikes are staged within the visible cap. Ownership follows the chart geography.
import { atWindow, type Orbit } from '../../gpu/bridge.ts';
import { ORBIT, type Impact, type WindowStrike } from '../../gpu/bridgeAxis.ts';
import { skyWorld } from '../../platform/skyCatalog.ts';
import { drawAxisBody, drawAxisBeam, type AxisDrawing } from '../field/axis.ts';
import { bucket, face, FINISH, glow, pack, rod, roundly, type Basis } from '../render/geometry.ts';
import { MARK, skyAt } from '../scene/axisClock.ts';
import { waveDistance } from '../scene/axisShock.ts';
import { cos, ease, max, min, mix, sin } from '../scene/shared.ts';

const { tilt, radius, pitch, spin } = ORBIT;
const JUMP = 16;
const FIRE = 5.5;
// Vary bearing and distance within the forward windows. Each third strike
// falls closer to the vessel, clear of the previous two as they rotate west.
const arcs = [
  [0.31, 0.068, 0.128, 0.02],
  [-0.305, 0.089, 0.131, 0.026],
  [0.025, 0.138, 0.232, 0.022],
] as const;
const front: Basis = { R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, -1], scale: 1 };

/** Intersect a forward bearing with the actual globe, then follow its rotation.
 * Invert orbBody's longitude offset about the same tilted pole. */
function impact(turn: number, age: number, pole: number): Impact {
  if (turn < 0) return [0, 0, 0, -1];
  const [center, spread, low, reach] = arcs[turn % arcs.length]!;
  const yaw = center + spread * sin(turn * 1.83);
  const dip = low + reach * sin(turn * 2.98 + 1.2);
  const east = sin(yaw) * cos(dip),
    down = sin(dip),
    ahead = cos(yaw) * cos(dip);
  const along = down * cos(tilt) + ahead * sin(tilt);
  const depth = along - Math.sqrt(along * along - 1 + radius * radius);
  const x = (depth * east) / radius,
    y = (cos(tilt) - depth * down) / radius,
    z = (sin(tilt) - depth * ahead) / radius;
  const up = y * cos(pole) - z * sin(pole),
    south = z * cos(pole) + y * sin(pole);
  const angle = age * spin;
  const next = up * cos(angle) + x * sin(angle);
  return [
    x * cos(angle) - up * sin(angle),
    next * cos(pole) + south * sin(pole),
    south * cos(pole) - next * sin(pole),
    age < 0 ? -1 : waveDistance(age) / 5600,
  ];
}

export function passage(orbit: Orbit) {
  const war = atWindow(orbit);
  if (!war?.present) return;
  const world = skyWorld(war.planet);
  if (!world) return;
  const pole = world.id === 'raum' ? pitch.raum : world.id === 'nacre' ? pitch.nacre : pitch.other;
  const steady = war.steady || !war.firing;
  const time = steady ? 0 : war.elapsed;
  const turn = Math.floor((time + 1.5) / JUMP);
  const phase = time + 1.5 - turn * JUMP;
  const age = phase - FIRE;
  const strike = (back: number) => impact(turn - back, age + back * JUMP, pole);
  const hits: WindowStrike['hits'] = [strike(0), strike(1), strike(2)];
  const [x, y, z] = hits[0];
  const distance = Math.hypot(radius * x, radius * y - cos(tilt), radius * z - sin(tilt));
  const sky = skyAt(MARK.strikes + (age < 0 ? age : age * 3.5));
  const jump = 1 - ease(min(phase, JUMP - phase) / 0.84);
  const fold = ease((phase - (JUMP - 2.6)) / 2.25);
  const open = steady ? 0.88 : sky.open * (1 - fold);
  const power = mix(sky.power, 1, ease((age - 1) / 2.6));
  const charge = ease((age + 1.9) / 1.9) * (1 - ease(age / 0.12));
  const flash = charge * 0.32 + sky.strike * (0.42 + 0.98 * (1 - ease(age / 0.55))) + jump * 0.6;
  return {
    time,
    steady,
    hits,
    scale: distance * 0.00066,
    width: 1 - jump,
    flash,
    force: sky.strike,
    power,
    open,
    jump,
  };
}

/** The glow and beam together fit in this sphere, measured at the impact.
 * Keep the terrain and reflected light even when the observer faces away. */
function inWindow(view: Float32Array, pose: WindowStrike) {
  const [nx, ny, nz] = pose.hits[0];
  const mid = radius + 360 * pose.scale;
  const x = nx * mid,
    y = ny * mid - cos(tilt),
    z = nz * mid - sin(tilt);
  const reach = pose.scale * 690;
  const dot = (i: number) => x * view[i]! + y * view[i + 1]! + z * view[i + 2]!;
  const forward = dot(12);
  const fits = (index: number, focal: number) => Math.abs(dot(index)) * focal <= forward + reach * Math.hypot(focal, 1);
  return forward > -reach && fits(4, view[16]!) && fits(8, view[17]!);
}

/** Keep the field's own triangles, light finishes, rods and soft glows. Bind a single
 * reusable vertex stream only while the Axis is present, shared across frames. */
export function windowAxis() {
  const parts = bucket();
  const draw: AxisDrawing = {
    tri(a, b, tip, color) {
      face(parts.plain, a, b, tip, null, color);
    },
    quad(a, b, tip, last, color) {
      face(parts.plain, a, b, tip, last, color);
    },
    rod(a, b, r, color, sides) {
      // Keep a lit seam wide enough to cover a sample in the distance.
      const width = typeof color === 'number' ? max(1.65, r) : r;
      rod(parts.plain, a, b, width, color, roundly(r, sides));
    },
    glow(x, y, z, r, color, intensity) {
      glow(parts.glow, front, x, y, z, r, color, intensity);
    },
  };
  let previous: WindowStrike['mesh'];
  let last = -1;
  return (orbit: Orbit, view?: Float32Array): WindowStrike | undefined => {
    const pose = passage(orbit);
    if (!pose || (view && !inWindow(view, pose))) return pose;
    const { time, steady, open, power, force, jump } = pose;
    // The model turns slowly. The ground and camera stay at display rate.
    const tick = steady ? -2 : Math.floor(time * 30);
    if (tick !== last || !previous) {
      parts.plain.length = parts.glow.length = 0;
      const axis = { x: 0, y: 490 + 16 * sin(time * 1.33), z: 0, open, power };
      drawAxisBody(draw, axis, time, steady);
      drawAxisBeam(draw, axis, 0, force, time, steady);
      // The rings close to a line and dissolve into a vertical flare, then unfold at the next site.
      if (jump > 0) {
        // Broken light peels off the rings and streams along the needle.
        for (let i = 0; i < 34; i++) {
          const side = sin(i * 7.23);
          const height = axis.y + 670 * (((i * 0.618 + time * 0.86) % 1) - 0.5);
          const x = (65 + 126 * Math.abs(sin(i * 4.7))) * side;
          const z = 112 * cos(i * 3.49);
          const energy = jump * (1 - jump) * 4;
          const end = height + energy * (12 + 33 * Math.abs(side));
          if (energy > 0.01)
            rod(parts.plain, [x, height, z], [x, end, z], 1.6 * energy, (FINISH.light << 24) | 0xffb977, 3);
          draw.glow(x, height, z, 21, '#ff8740', energy * 0.95);
        }
        for (let i = -6; i <= 6; i++) {
          const height = axis.y + 58 * i;
          draw.glow(0, height, 0, 124, '#ff7936', jump * 1.7);
          draw.glow(0, height, 0, 64, '#fff2b5', jump * 2.6);
        }
      }
      previous = pack(parts, previous?.data);
      last = tick;
    }
    return { ...pose, mesh: previous };
  };
}
