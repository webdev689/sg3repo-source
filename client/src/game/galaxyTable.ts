// The connected Iron Vow uses the same glass plane and camera basis as Conquest WebGPU 2.1.
// All distances stay in ship coordinates, including the ray from the pilot's eyes.
import type { Camera } from '../mission/keel/keel.ts';
import { basis, project } from '../mission/render/geometry.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { angle, ease, mix } from '../mission/scene/shared.ts';
import { BRIDGE_Z, CHART_GLASS } from '../platform/vessel.ts';
import { citySymbol } from './courtIcons.ts';
import { type Commander, type Facing, faces, type Plate, sightLine } from './deckStation.ts';

const { height: glassHeight, halfWidth, halfDepth } = CHART_GLASS;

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
  detail: 'PLANETS / FRONTS',
  symbol: (pen) => citySymbol(pen, -1),
});

const quarterTurn = Math.PI / 2;
const approach = (eye: Camera) => Math.atan2(-eye.x, eye.z - BRIDGE_Z);
const side = (bearing: number) => Math.round(bearing / quarterTurn);

/** Settle at the nearest edge. Start by looking at the glass itself, then follow the
 * chart up into the air, keeping the rim below it and the bridge windows in sight. */
export function chartLens(eye: Camera, progress: number): Camera {
  if (progress <= 0) return eye;
  const bearing = approach(eye);
  const edge = side(bearing);
  const t = ease(progress / 0.94);
  const offset = edge * quarterTurn - bearing;
  const turn = offset * ease((progress - 0.17) / 0.53);
  // Looking across the short end needs an extra half metre to keep the near edge in frame.
  const radius = mix(Math.hypot(eye.x, eye.z - BRIDGE_Z), edge % 2 ? 2.84 : 2.35, t);
  const x = -radius * Math.sin(bearing + turn);
  const z = BRIDGE_Z + radius * Math.cos(bearing + turn);
  const lift = 0.1 + 0.21 * Math.abs(offset);
  const y = mix(eye.y, glassHeight + 1.025, ease(progress / 0.79)) + lift * Math.sin(Math.PI * t);
  const aim = ease(progress / 0.37);
  const yaw = eye.yaw + angle(bearing - eye.yaw) * aim;
  const rise = 0.625 * ease((progress - 0.37) / 0.57);
  const pitch = Math.atan2(glassHeight + rise - y, radius);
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
