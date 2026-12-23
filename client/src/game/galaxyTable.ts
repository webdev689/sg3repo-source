// The connected Iron Vow uses the same glass plane and camera basis as Conquest WebGPU 2.1.
// All distances stay in ship coordinates, including the ray from the pilot's eyes.
import type { Camera } from '../mission/keel/keel.ts';
import { basis, project } from '../mission/render/geometry.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { angle, ease, mix } from '../mission/scene/shared.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { citySymbol } from './courtIcons.ts';
import { type Commander, type Facing, faces, type Plate, sightLine } from './deckStation.ts';

const glassHeight = 1.03;
const halfWidth = 1.3;
const halfDepth = 0.8125;

const reach = 2;

/** Only the long edge facing the passage (+Z) accepts input. Test the commander,
 * never the chase camera. The deck collision already keeps feet outside the plinth. */
export function atTable(actor: Commander, facing: Facing = actor) {
  const depth = actor.z - BRIDGE_Z;
  if (Math.abs(actor.x) > halfWidth || depth < halfDepth || depth > halfDepth + reach) return false;
  return faces(actor, facing, { x: 0, y: glassHeight, z: BRIDGE_Z });
}

export function hitsGlass(eye: Camera, screen: Screen, x: number, y: number) {
  const sight = sightLine(eye, screen, x, y);
  if (!sight || sight.y >= 0 || eye.y <= glassHeight) return false;
  const depth = (glassHeight - eye.y) / sight.y;
  return Math.abs(eye.x + depth * sight.x) <= halfWidth && Math.abs(eye.z + depth * sight.z - BRIDGE_Z) <= halfDepth;
}

/** The table's prompt, by what its chart is doing. */
export const tablePlate = (label = 'GALAXY MAP'): Plate => ({
  label,
  detail: 'GALACTIC CONQUEST',
  symbol: (pen) => citySymbol(pen, -1),
});

const quarterTurn = Math.PI / 2;
const approach = (eye: Camera) => Math.atan2(-eye.x, eye.z - BRIDGE_Z);
const side = (bearing: number) => Math.round(bearing / quarterTurn);

/** First aim at the table, then rise over the nearest edge. Even from the far
 * side the camera never has to roll the room through half a turn to read the chart. */
export function chartLens(eye: Camera, progress: number): Camera {
  if (progress <= 0) return eye;
  const bearing = approach(eye);
  const edge = side(bearing);
  const t = ease(progress / 0.94);
  const offset = edge * quarterTurn - bearing;
  const turn = offset * ease((progress - 0.17) / 0.53);
  const radius = Math.hypot(eye.x, eye.z - BRIDGE_Z) * (1 - t);
  const x = -radius * Math.sin(bearing + turn);
  const z = BRIDGE_Z + radius * Math.cos(bearing + turn);
  // Leave room for the long edge underneath a lateral or diagonal approach.
  const height = glassHeight + (edge % 2 ? 2.4 : 1.72);
  const lift = (edge % 2 ? 0.52 : 0.19) + 0.48 * Math.abs(offset);
  const y = mix(eye.y, height, ease(progress / 0.79)) + lift * Math.sin(Math.PI * t);
  const aim = ease(progress / 0.37);
  const yaw = eye.yaw + angle(bearing - eye.yaw) * aim;
  const pitch = Math.atan2(glassHeight - y, radius);
  return {
    x,
    y,
    z,
    yaw: yaw + turn,
    pitch: mix(eye.pitch, pitch, aim),
    fov: mix(eye.fov, 1.02, t),
  };
}

/** Match the baked glass first, then open its four corners to the viewport. Keep
 * depth in clip space so the two halves share a single perspective projection.
 * The spare Z component carries the reveal, identical at every corner. */
export function chartPane(eye: Camera, lens: Camera, { width, height }: Screen, progress: number) {
  if (progress <= 0.37) return null;
  const expand = ease((progress - 0.54) / 0.46);
  const bearing = side(approach(eye)) * quarterTurn;
  const right = Math.round(Math.cos(bearing));
  const forward = Math.round(Math.sin(bearing));
  const axes = basis(lens);
  const center = project(lens, axes, 0, glassHeight, BRIDGE_Z, width, height);
  const points = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const across = i % 2 ? 1 : -1;
    const down = i < 2 ? -1 : 1;
    const x = (right * across - forward * down) * halfWidth;
    const z = BRIDGE_Z + (forward * across + right * down) * halfDepth;
    const corner = project(lens, axes, x, glassHeight, z, width, height);
    if (corner.depth <= 0.04 || center.depth <= 0.04) return null;
    const depth = corner.depth / center.depth;
    points[4 * i] = mix(((2 * corner.x) / width - 1) * depth, across, expand);
    points[4 * i + 1] = mix((1 - (2 * corner.y) / height) * depth, -down, expand);
    points[4 * i + 2] = progress;
    points[4 * i + 3] = mix(depth, 1, expand);
  }
  return points;
}
