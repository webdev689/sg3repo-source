// The connected Iron Vow uses the same glass plane and camera basis as Conquest WebGPU 2.1.
// All distances stay in ship coordinates, including the ray from the lens.
import type { Camera } from '../mission/keel/keel.ts';
import { basis, project, zoom } from '../mission/render/geometry.ts';
import { REF_SCREEN, type Screen, screenOf } from '../mission/scene/screen.ts';
import type { View } from '../platform/messages.ts';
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
export function chartLens(eye: Camera, progress: number, screen: Screen = REF_SCREEN): Camera {
  if (progress <= 0) return eye;
  const bearing = approach(eye);
  const edge = side(bearing);
  const t = ease(progress / 0.94);
  const offset = edge * quarterTurn - bearing;
  const turn = offset * ease((progress - 0.17) / 0.53);
  // Looking across the short end needs an extra half metre to keep the near edge in frame.
  const distance = edge % 2 ? 2.84 : 2.35;
  const radius = mix(Math.hypot(eye.x, eye.z - BRIDGE_Z), distance, t);
  const x = -radius * Math.sin(bearing + turn);
  const z = BRIDGE_Z + radius * Math.cos(bearing + turn);
  const lift = 0.1 + 0.21 * Math.abs(offset);
  const y = mix(eye.y, glassHeight + distance * 0.54, ease(progress / 0.79)) + lift * Math.sin(Math.PI * t);
  const aim = ease(progress / 0.37);
  const yaw = eye.yaw + angle(bearing - eye.yaw) * aim;
  const rise = distance * 0.48 * ease((progress - 0.37) / 0.57);
  const pitch = Math.atan2(glassHeight + rise - y, radius);
  return {
    x,
    y,
    z,
    yaw: yaw + turn,
    pitch: mix(eye.pitch, pitch, aim),
    // Hold the physical emitter at 91.5% of the screen height, even on a 4:3 tablet.
    fov: mix(eye.fov, 2 * Math.atan(Math.tan(0.51) * zoom(screen.width, screen.height)[1]), t),
  };
}

/** Reflow the chart inside a sheet of light, leaving clear sight of the table below.
 * Keep all four boundaries on native pixels. The shader, picks, pad and phone use
 * the same safe area. Short displays get the narrowest rim to preserve touch targets. */
export function projectionLayout(view: View) {
  const { width, height, ratio } = view;
  const [top, right, bottom, left] = view.safe ?? [0, 0, 0, 0];
  const usable = height / ratio - top - bottom;
  const room = ease((usable - 340) / 300);
  const margin = (span: number) => Math.max(0, Math.round(span * ratio));
  const start = margin(Math.max(top, (height / ratio) * mix(0.018, 0.052, room)));
  const end = margin(Math.max(bottom, (height / ratio) * mix(0.138, 0.229, room)));
  const paneHeight = Math.max(1, height - start - end);
  const side = Math.round(
    Math.max(margin(Math.max(left, right)), width * mix(0.035, 0.094, room), (width - paneHeight * 2.3) / 2),
  );
  const moving: View = { width: Math.max(1, width - 2 * side), height: paneHeight, ratio };
  const settled: View = { ...view, safe: [start / ratio, side / ratio, end / ratio, side / ratio] };
  // The deck texture rounds its two axes independently. Preserve those fractions
  // so the handoff to native pixels never over- or undershoots by a display pixel.
  const { width: w, height: h } = screenOf(view);
  const scaleX = w / Math.max(1, width);
  const scaleY = h / Math.max(1, height);
  const pane: Screen = { width: w, height: h, safe: [start * scaleY, side * scaleX, end * scaleY, side * scaleX] };
  return { moving, settled, pane };
}

/** The aperture in the actual mesh is the origin of the projection. Unfold its
 * image toward the lens from this point, then hand over to the native chart pass
 * at precisely the same pixel boundaries. Reversing the move retraces the beam. */
export function chartPane(lens: Camera, { width, height, safe }: Screen, progress: number) {
  if (progress <= 0.37) return null;
  const center = project(lens, basis(lens), 0, glassHeight, BRIDGE_Z, width, height);
  if (center.depth <= 0.04) return null;
  const [top, right, bottom, left] = safe;
  const spread = ease((progress - 0.37) / 0.57);
  const unfold = ease((progress - 0.37) / 0.63);
  const points = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const x = mix(center.x, i % 2 ? width - right : left, spread);
    const y = mix(center.y, i < 2 ? top : height - bottom, unfold);
    points[4 * i] = (2 * x) / width - 1;
    points[4 * i + 1] = 1 - (2 * y) / height;
    points[4 * i + 2] = progress;
    points[4 * i + 3] = 1;
  }
  return points;
}
