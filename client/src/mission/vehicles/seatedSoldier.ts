// Keep the Starfarer's own wardrobe and head on the eight directions of the field rig.
// The seated hips are the anchor. Express the turning rim in its native joint coordinates.
import { embroideryOf } from '../../platform/uniformIdentity.ts';
import { rig } from '../crew/atlas.ts';
import { benchPose } from '../crew/benchPose.ts';
import { style } from '../crew/look.ts';
import { wardrobe, width, type Pose, type Rig } from '../crew/native.ts';
import { character } from '../crew/uniform.ts';
import { move, type Axes } from '../field/pantherRig.ts';
import type { G, Model, Point } from '../render/g.ts';
import { fill, repainted } from '../render/repainted.ts';
import type { Look } from '../run.ts';
import { SEATS } from './pantherSeat.ts';

const pitch = 0.175; // uniform.ts projects depth downwards by this amount.
const pixel = 0.029;
const crop = { x: 20, y: 19, w: 56, h: 56 };
const hip = 53.4; // benchPose's seated hip.
const corner = (x: number, y: number) => [
  (x * crop.w - 28.5) * pixel,
  (hip - crop.y + 0.5 - y * crop.h) * pixel,
  0,
  1,
  1,
  1,
  x,
  y,
];
const vertices = new Float32Array(
  [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 0), corner(1, 1), corner(0, 1)].flat(),
);

interface Wheel {
  readonly centre: Point;
  readonly axes: Axes;
}

export function sitting(data: Rig, side: number, phase: number, wheel?: Wheel): Pose {
  const pose = benchPose(data, side);
  if (!wheel) {
    // Idle movement belongs to the upper body. Keep the boots on the floor.
    const breath = Math.sin((phase * Math.PI) / 12) * 0.65;
    pose.sh[1] -= breath;
    pose.neck[1] -= breath;
    pose.hp[1] -= Math.round(breath);
    for (const arm of pose.limbs) arm.shoulder[1] -= breath;
    return pose;
  }
  const [x, y, z] = SEATS[0]![1];
  const angle = (side * Math.PI) / 4;
  for (const arm of pose.limbs) {
    // Native +X is screen right looking through the windshield. The v13 rim has a 24.6 cm
    // outer radius. Keep both palms on the centre of the grip while the column leans.
    const [a, b, c] = move(wheel.axes, [-arm.side * 0.22, 0.045, 0], wheel.centre);
    const across = (x - a) / pixel,
      ahead = (z - c) / pixel;
    const depth = Math.cos(angle) * ahead - Math.sin(angle) * across;
    const down = pose.hip[1] + (y - b) / pixel - pitch * depth;
    arm.hand = [across, down, ahead];
    arm.P = [across + arm.side * 0.65, down + 0.6, ahead - 2.8];
    arm.E = [arm.side * 7 + across * 0.31, 45 + (down - 41) * 0.42, ahead * 0.42];
  }
  return pose;
}

type Rider = Model & { outfit: string; frame: number; draw: ReturnType<typeof character> };
const figures = new Map<string, Rider>();

/** One small, directly uploaded texture per visible seat. A seat swap must invalidate
 * the uniform even when neither the steering angle nor the camera moved. */
export function seatedSoldier(
  g: G,
  car: number,
  seat: number,
  look: Look,
  side: number,
  phase: number,
  wheel?: Wheel,
): Model | undefined {
  if (!rig) return;
  const key = car + '.' + seat;
  const uniform = wardrobe(style(look));
  const mark = embroideryOf(look);
  const outfit = JSON.stringify([uniform, mark]);
  let rider = figures.get(key);
  if (!rider || rider.outfit !== outfit) {
    if (!rider && figures.size >= 64) figures.delete(figures.keys().next().value!);
    rider = {
      texture: rider?.texture ?? repainted(crop.w, crop.h),
      vertices,
      outfit,
      frame: -1,
      draw: character(rig, uniform, mark),
    };
    figures.set(key, rider);
  }
  const frame = phase * 8 + side;
  if (rider.frame !== frame) {
    const pose = sitting(rig, side, phase, wheel);
    // A custom walking pose uses the planted boot joints and omits the standing sole stencil.
    const source = rider.draw('walk', 0, side, pose);
    fill(rider.texture, (pixels) => {
      for (let row = 0; row < crop.h; row++) {
        const start = (row + crop.y) * width + crop.x;
        pixels.set(source.subarray(start, start + crop.w), row * crop.w);
      }
    });
    g.dirty(rider.texture);
    rider.frame = frame;
  }
  return rider;
}
