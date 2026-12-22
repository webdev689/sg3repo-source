// The campaign chart. The CPU projects a single set of points for both WebGPU
// triangles and hit regions. The page needs no second coordinate system.
import type { Bounds, ChartState, Topology, XY } from './conquestTypes.ts';

const { ceil, cos, max, min, sin } = Math;
const DEG = Math.PI / 180;
const EYE = 4.62;
const BAND_HEIGHT = [0.049, 0.034, 0.018, 0.002];
const clamp = (value: number, low: number, high: number) => max(low, min(high, value));
export type Fan = Topology['sectors'][number];
export type Tile = Fan['territories'][number];

export function camera(state: ChartState, box: Bounds) {
  const { w, h } = box;
  const focused = state.level === 1;
  const compact = w < 610 || h < 396;
  const gutter = compact ? 44 : 59;
  const { overhead, yaw, zoom } = state;
  const pitch = (1 - overhead) * (focused ? 32 : w / h > 1.5 ? 53 : w / h < 0.95 ? 40 : 48) * DEG;
  const tilt = sin(pitch),
    flat = cos(pitch);
  const far = ((focused ? 1.01 : 1.119 + overhead * 0.06) * flat) / (1 + ((focused ? 1 : 1.08) * tilt) / EYE);
  const reach = 1.126 + overhead * 0.04;
  const near = focused ? -0.083 * flat + 0.062 * tilt : (reach * flat) / (1 - (reach * tilt) / EYE);
  const spread = focused ? clamp(1.07 - (0.34 * (h / w - 0.78)) / 0.3, 0.73, 1.07) : 1;
  const across = focused ? (0.493 * (1 + (cos(spread * 56 * DEG) * tilt) / EYE)) / sin(spread * 56 * DEG) : 0.418;
  const scale = max(1, min(w * across, (h - 2 * gutter) / (far + near)));
  const radius = scale * zoom;
  let x = box.x + w * 0.5 + state.panX;
  let y = box.y + (h + (far - near) * scale) * 0.5 + state.panY;
  const axis = (fan: Fan) => (focused ? -90 : fan.centerDegrees + yaw);
  const angle = (fan: Fan, offset: number) => axis(fan) + offset * spread;
  // A clockwise bearing lies in the plane of the table. A positive height
  // shortens the eye distance and also raises the sample above that plane.
  const project = (bearing: number, distance: number, z: number): XY => {
    const east = distance * cos(bearing * DEG),
      south = distance * sin(bearing * DEG);
    const factor = radius / (1 - (south * tilt + z * flat) / EYE);
    return [x + factor * east, y + factor * (south * flat - z * tilt)];
  };
  if (zoom !== 1) {
    const target = state.zoomTarget ?? state.world.id;
    const fan = state.map.sectors.find((item) => item.territories.some((entry) => entry.worldId === target));
    const tile = fan?.territories.find((item) => item.worldId === target);
    if (fan && tile) {
      const [offset, distance] = tile.anchor;
      const [anchorX, anchorY] = project(angle(fan, offset), distance, 0);
      x -= (anchorX - x) * (1 - 1 / zoom);
      y -= (anchorY - y) * (1 - 1 / zoom);
      // At high magnification a rear planet can rise into the top toolbar.
      // Keep the anchor clear of the two bars before applying manual panning.
      if (zoom > 1) {
        const height = (BAND_HEIGHT[tile.band] ?? 0) + (focused ? 0.037 : radius < 235 ? 0.011 : 0.047);
        const mark = project(angle(fan, offset), distance, height)[1] - state.panY;
        const room = min(max(0, (h - 2 * gutter) / 2), focused ? 58 : 42);
        y += clamp(mark, box.y + gutter + room, box.y + h - gutter - min(room, 28)) - mark;
      }
    }
  }
  return { focused, compact, radius, tilt, flat, spread, x, y, angle, axis, project };
}
export type Camera = ReturnType<typeof camera>;

// Split the stepped, nonconvex annular outline into strips of constant
// inner and outer radius. Steps interrupt the mesh rather than cutting
// diagonal triangles through adjacent worlds. Cache only topology.
interface Strip {
  bearing: number;
  inner: number;
  outer: number;
  start: boolean;
}
const strips = new WeakMap<Tile, Strip[]>();
function samples(tile: Tile): Strip[] {
  const built = strips.get(tile);
  if (built) return built;
  const outline = tile.boundary;
  const cuts = [...new Set(outline.map((point) => point[0]))].sort((a, b) => a - b);
  const rows: Strip[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const from = cuts[i - 1]!,
      to = cuts[i]!;
    let inner = Infinity,
      outer = 0;
    for (let j = 0; j < outline.length; j++) {
      const [a, distance] = outline[j]!,
        b = outline[(j + 1) % outline.length]![0];
      if (min(a, b) <= from && max(a, b) >= to) {
        inner = min(inner, distance);
        outer = max(outer, distance);
      }
    }
    if (inner >= outer) throw new Error('Invalid chart boundary for ' + tile.worldId);
    const count = ceil((to - from) / 3.1);
    for (let j = 0; j <= count; j++)
      rows.push({ bearing: from + ((to - from) * j) / count, inner, outer, start: j === 0 });
  }
  strips.set(tile, rows);
  return rows;
}

export function geometry(view: Camera, fan: Fan, tile: Tile, raised: number) {
  const { radius, tilt, flat, angle, project } = view;
  const baseHeight = BAND_HEIGHT[tile.band] ?? 0;
  const height = baseHeight + raised * (view.focused ? 0.037 : radius < 235 ? 0.011 : 0.047);

  const [offset, distance] = tile.anchor;
  const bearing = angle(fan, offset);
  const depth = sin(bearing * DEG) * distance;
  const perspective = 1 / (1 - (depth * tilt + height * flat) / EYE);
  const top: XY[] = [],
    base: XY[] = [];
  const rows = samples(tile);
  // Only the edges at a sector gap or on the outer rim have a full
  // exposed skirt. The rest end where they meet the neighboring band.
  const ring = fan.territories.filter((item) => item.band === tile.band);
  const exposedStart = ring[0] === tile;
  const exposedEnd = ring.at(-1) === tile;
  const outerHeight = BAND_HEIGHT[tile.band + 1] ?? -0.053;
  for (const side of [0, 1]) {
    for (let i = 0; i < rows.length; i++) {
      const index = side === 0 ? i : rows.length - i - 1;
      const strip = rows[index]!;
      const arc = angle(fan, strip.bearing),
        reach = side === 0 ? strip.inner : strip.outer;
      top.push(project(arc, reach, height));
      if (tilt > 0.02) {
        const border = (index === 0 && exposedStart) || (index === rows.length - 1 && exposedEnd);
        const adjacent = border ? -0.053 : side === 0 ? baseHeight : outerHeight;
        const foot = raised > 0 ? baseHeight - 0.008 : adjacent;
        base.push(foot === height ? top[top.length - 1]! : project(arc, reach, foot));
      }
    }
  }
  return { top, base, rows, depth, perspective, bearing, center: project(bearing, distance, height) };
}
