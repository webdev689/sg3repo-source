import { seatClip, settleTicks } from './courtShift.ts';
import { residentHz, type ResidentFrame } from './raumData.ts';
import { diff, dot, fade, mix, plus, scaled, type V } from './raumPath.ts';

export const residentPixel = 1.72 / 60;
export const seatReach = 0.43;
const floor = 0.021;
export const hemRow = 22;
const hem = floor + hemRow * residentPixel;
const ankle = floor + 8 * residentPixel;
const thigh = 12.8 * residentPixel;
const shin = 9.2 * residentPixel;
const vertical: V = [0, 1, 0];
export type ActorCut = [number, number, number, number, number, number];
export interface SeatPanel {
  centre: V;
  across: V;
  up: V;
  texels: ActorCut;
  shade?: number;
}

// Hold each pose for a resident tick, including both end poses. Reading and
// glancing stay seated while their own atlas clips advance independently.
function seatPhase(action: string, age: number) {
  if (action !== 'sitDown' && action !== 'getUp') return 1;
  const elapsed = age * residentHz;
  const tick = action === 'getUp' ? settleTicks - elapsed : elapsed;
  // Quantise after reversing so the two motions agree even on tick boundaries.
  const frame = Math.floor(tick + 1e-8);
  const last = settleTicks - 1;
  return Math.max(0, Math.min(last, frame)) / last;
}

/** The seat contact, trouser socket and knee are three different points.
 * Solve in the forward plane through the planted boot. The forward solution
 * bends the knee over the toes as the weight moves onto or off the slats. */
export function sitting({ person, pose }: ResidentFrame) {
  const clip = seatClip(pose.action);
  if (!clip || !person.seat) return;
  const phase = seatPhase(pose.action, pose.age);
  const lean = fade(0, 0.36, phase) * (1 - fade(0.56, 1, phase));
  const bend = fade(0.1, 0.89, phase);
  const facing: V = [Math.sin(pose.yaw), 0, Math.cos(pose.yaw)];
  const foot: V = [pose.x, ankle, pose.z];
  const hip = plus([pose.x, mix(hem, person.seat.height, bend), pose.z], scaled(facing, -seatReach * bend));
  const depth = (seatReach - 0.064) * bend;
  const rise = mix(thigh + shin, person.seat.height + 0.104 - ankle, bend);
  const socket = plus([pose.x, ankle + rise, pose.z], scaled(facing, -depth));
  const span = Math.hypot(depth, rise);
  const along = (shin * shin + span * span - thigh * thigh) / (2 * span);
  const offset = Math.sqrt(Math.max(0, shin * shin - along * along));
  const forward = (rise * offset - depth * along) / span;
  const height = (rise * along + depth * offset) / span;
  const knee = plus([pose.x, ankle + height, pose.z], scaled(facing, forward));
  return { hip, socket, knee, foot, facing, bend, lean, clip };
}

type Seat = NonNullable<ReturnType<typeof sitting>>;
function cross(first: V, second: V): V {
  return [
    first[1] * second[2] - first[2] * second[1],
    first[2] * second[0] - first[0] * second[2],
    first[0] * second[1] - first[1] * second[0],
  ];
}
function unit(vector: V, fallback: V): V {
  const length = Math.hypot(...vector);
  return length < 1e-6 ? fallback : scaled(vector, 1 / length);
}

/** Use the same atlas strips, including the boots and hand gestures. Only
 * the fold between the belt and the shin needs extra cloth. Each panel
 * shares its endpoints with the joint on either side, in world space. */
export function seatPanels(seat: Seat, axis: V, parts: ActorCut[], front: ActorCut, side: ActorCut, viewer: V) {
  const { hip, socket, knee, foot, lean, bend, facing } = seat;
  const panels: SeatPanel[] = [];
  const lateral: V = [facing[2], 0, -facing[0]];
  const normal: V = [-axis[2], 0, axis[0]];
  const sine = dot(lateral, normal);
  const cosine = dot(lateral, axis);
  const fold = fade(0, 0.36, bend);
  // Keep the native leg and jacket sewn together during the initial lean.
  // Hand off to the moving knee only when the thigh covers the join.
  const release = fade(0.32, 0.87, fold);
  const angle = 0.285 * lean + 0.055 * bend;
  const spine = (row: number) => {
    const height = (row - hemRow - Math.min(3.6, (row - hemRow) * 0.4) * bend) * residentPixel;
    return plus(plus(hip, scaled(facing, height * Math.sin(angle))), scaled(vertical, height * Math.cos(angle)));
  };
  // The native trouser strip starts below the gloves. As the leg folds,
  // its upper four rows pass under the knee, leaving the boot cut rigid.
  for (const texels of parts) {
    const [x, y, w, h, pivotX, pivotY] = texels;
    const trim = pivotY === hemRow ? Math.round(4 * fold) : 0;
    const bottom =
      pivotY <= hemRow ? plus(foot, scaled(vertical, (pivotY - h - 8) * residentPixel)) : spine(pivotY - h);
    const top =
      pivotY === hemRow
        ? plus(knee, scaled(vertical, (4.8 - 4 * fold) * residentPixel))
        : pivotY < hemRow
          ? foot
          : spine(pivotY);
    const strip = (start: number, width: number, shift: number) => {
      const tip = pivotY === hemRow ? plus(hip, scaled(plus(diff(top, hip), scaled(normal, shift)), release)) : top;
      const up = scaled(diff(tip, bottom), 0.5);
      const centre = plus(plus(bottom, up), scaled(axis, (start + width * 0.5 - pivotX) * residentPixel));
      panels.push({
        centre,
        across: scaled(axis, width * residentPixel * 0.5),
        up,
        shade: pivotY === hemRow ? 1 - 0.13 * fold : 1,
        texels: [x + start, y + trim, width, h - trim, pivotX - start, pivotY - trim],
      });
    };
    if (pivotY !== hemRow || !fold) strip(0, w, 0);
    else if (Math.abs(cosine) < 0.383) strip(0, w, 0.124 * Math.abs(sine) * fold);
    else {
      const shift = 0.124 * sine * Math.sign(cosine) * fold;
      strip(0, pivotX, -shift);
      strip(pivotX, w - pivotX, shift);
    }
  }
  if (!fold) return panels;
  const [frontX, frontY, , , origin] = front;
  const [sideX, sideY, , , pivot] = side;
  // The empty pixels between the standing legs must never be sampled
  // inside a bent leg. Use the continuous six-column cores of the cloth.
  const swatch = (sign: number): ActorCut => [frontX + origin + (sign < 0 ? -8 : 2), frontY + 2, 6, 10, 0, 0];

  // One continuous seat of the trousers tucks up under the belt. Its
  // narrower shoulders follow the profile rather than the frontal width.
  const breadth = Math.hypot(0.201 * cosine, 0.136 * sine);
  const pelvis = plus(socket, scaled(facing, -0.022 * bend));
  const clothHeight = Math.min(0.102, socket[1] - hip[1]);
  const root = plus(pelvis, scaled(vertical, -0.007 * fold));
  panels.push({
    centre: root,
    across: scaled(axis, breadth * fold),
    up: scaled(vertical, clothHeight * fold),
    texels: [sideX + pivot - 3, sideY + 2, 7, 6, 0, 0],
    shade: 0.84,
  });

  for (const sign of [-1, 1]) {
    // The belt and the tops of the thighs share the same anchor. Bury
    // the upper edge in the waistband as the torso leans over the lap.
    const joint = plus(plus(socket, scaled(lateral, 0.08 * sign * fold)), scaled(vertical, -0.045 * lean));
    const light = 1 - 0.19 * Math.max(0, -sign * sine);

    const cap = plus(knee, scaled(lateral, 0.124 * sign * fold));
    const middle = scaled(plus(joint, cap), 0.5);
    const limb = diff(joint, cap);
    const view = unit(diff(viewer, middle), normal);
    const across = unit(cross(limb, view), axis);
    const cloth = swatch(sign);
    const [left, top] = cloth;
    // The wider seat tapers towards the knee. Offset the second layer
    // by a fraction of a pixel so the two fabrics never fight for depth.
    panels.push({
      centre: middle,
      across: scaled(across, 0.099 * fold),
      up: scaled(limb, 0.54),
      texels: cloth,
      shade: 1.06 * light,
    });
    const crest = plus(plus(scaled(joint, 0.77), scaled(cap, 0.23)), scaled(view, 0.004));
    panels.push({
      centre: crest,
      across: scaled(across, 0.109 * fold),
      up: scaled(limb, 0.29),
      texels: [left, top, 6, 5, 0, 0],
      shade: 0.92 * light,
    });

    // A stepped knee silhouette follows the view and laps the shin.
    // Leave the upper highlight and lower cuff in the original palette.
    const toward = unit(diff(viewer, cap), normal);
    const upright = unit(cross(toward, axis), vertical);
    const patch = (
      offset: number,
      halfWidth: number,
      halfHeight: number,
      row: number,
      count: number,
      shade: number,
    ) => {
      panels.push({
        centre: plus(plus(cap, scaled(toward, 0.026 * fold)), scaled(upright, offset * fold)),
        across: scaled(axis, halfWidth * fold),
        up: scaled(upright, halfHeight * fold),
        texels: [left, top + row, 6, count, 0, 0],
        shade: shade * light,
      });
    };
    patch(0, 0.103, 0.07, 1, 6, 1.04);
    patch(0.084, 0.077, 0.014, 0, 1, 1.17);
    patch(-0.084, 0.077, 0.014, 7, 1, 0.78);
  }
  return panels;
}
