// The campaign chart. The CPU projects a single set of points for both WebGPU
// triangles and hit regions. The page needs no second coordinate system.
import type { Bounds, ChartState, Topology, XY } from './conquestTypes.ts';

const { ceil, cos, max, min, sin } = Math;
const DEG = Math.PI / 180;
const clamp = (value: number, low: number, high: number) => max(low, min(high, value));
export type Fan = Topology['sectors'][number];
export type Tile = Fan['territories'][number];

// A changing sector is a single polar chart throughout the move. The same
// camera projects borders, planets, labels and pick regions at every instant.
export type Framing = {
  sector: string;
  bearing: number;
  spread: number;
  radius: number;
  flat: number;
  x: number;
  y: number;
  depth: number;
};
export function camera(state: ChartState, box: Bounds, glass = false) {
  const { w, h } = box;
  const move = state.framing;
  const focused = state.level === 1;
  const { overhead, zoom, yaw } = state;
  // The portrait field already excludes the controls. In landscape keep
  // the southern rim just clear of the central flight action. The outer
  // instrument markings can extend all the way to the screen edges.
  const full = !glass && box.y === 0 && !state.modal && !state.details;
  const bottom = full ? min(h * 0.2, w < 660 || h < 400 ? 51 : 56 + min(w, h) * 0.02) : 0;
  const top = full ? max(0, 57 - h * 0.083) : 0;
  const field = { x: box.x, y: box.y + top, w, h: h - top - bottom };
  const inset = focused ? 0.72 : 1;
  const margin = (top + bottom) * inset;
  const height = h - margin;
  // Orthographic sky chart. The sector camera expands the same angular
  // coordinates about the hub just below the viewport. Compress the fan
  // on narrow screens so even the rim worlds remain in the field.
  const flat = move?.flat ?? 1 - (1 - overhead) * (focused ? 0.055 : 0.11 + min(0.14, (0.5 * margin) / h));
  const scale = focused ? min(w * 1.53, (height * 1.16) / flat) : min(w * 0.477, (height * 0.5) / flat);
  // On the shortest landscape phones the readout can only move sideways.
  // Leave it a column on either edge when approaching the sector.
  const span = w * (full && w < 660 && h < 380 ? 0.22 : 0.432);
  const spread = move?.spread ?? (focused ? clamp(Math.asin(min(1, span / scale)) / (36 * DEG), 0.45, 1.35) : 1);
  const radius = move?.radius ?? scale * zoom;
  let x = box.x + w * 0.5 + state.panX;
  let y = box.y + top * inset + height * 0.5 + state.panY + (focused ? 0.56 * scale * flat : 0);
  const pivot = move && state.map.sectors.find((fan) => fan.id === move.sector);
  const axis = (fan: Fan) => {
    if (!move || !pivot) return focused ? -90 : fan.centerDegrees + yaw;
    if (fan.id === pivot.id) return move.bearing;
    const side = sin((fan.centerDegrees - pivot.centerDegrees) * DEG) > 0 ? 1 : -1;
    return move.bearing + side * (90 + 30 * spread);
  };
  // Distribute the remaining arc equally between the two neighbouring sectors.
  const angle = (fan: Fan, offset: number) =>
    axis(fan) + offset * (move && pivot && fan.id !== pivot.id ? (3 - spread) / 2 : spread);
  const project = (bearing: number, distance: number): XY => [
    x + radius * distance * cos(bearing * DEG),
    y + radius * distance * sin(bearing * DEG) * flat,
  ];
  if (move) {
    x = move.x;
    y = move.y;
  } else if (zoom !== 1) {
    const target = state.zoomTarget ?? state.world.id;
    const fan = state.map.sectors.find((item) => item.territories.some((entry) => entry.worldId === target));
    const tile = fan?.territories.find((item) => item.worldId === target);
    if (fan && tile) {
      const [offset, distance] = tile.anchor;
      const [anchorX, anchorY] = project(angle(fan, offset), distance);
      x -= (anchorX - x) * (1 - 1 / zoom);
      y -= (anchorY - y) * (1 - 1 / zoom);
    }
  }
  return { field, focused, radius, flat, spread, x, y, angle, axis, project };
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
// Adjacent territories can divide the very same arc at different angles.
// Give each sector a common set of cuts, including every step in every
// outline. Along the rim both triangles then share exactly the same chord.
function samples(tile: Tile, cuts: number[]): Strip[] {
  const outline = tile.boundary;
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
    if (inner >= outer) continue;
    const last = rows.at(-1);
    if (!last || last.inner !== inner || last.outer !== outer) rows.push({ bearing: from, inner, outer, start: true });
    const count = ceil((to - from) / 2);
    for (let j = 1; j <= count; j++)
      rows.push({ bearing: j === count ? to : from + ((to - from) * j) / count, inner, outer, start: false });
  }
  if (!rows.length) throw new Error('Invalid chart boundary for ' + tile.worldId);
  return rows;
}

type Polar = { bearing: number; reach: number };
type Pattern = { rows: Strip[]; outline: Polar[]; edges: string[] };
const patterns = new WeakMap<Fan, Map<Tile, Pattern>>();

function partition(fan: Fan) {
  const corners = fan.territories.flatMap((tile) => tile.boundary);
  const cuts = [...new Set(corners.map(([angle]) => angle))].sort((a, b) => a - b);
  const result = new Map<Tile, Pattern>();
  for (const tile of fan.territories) {
    const rows = samples(tile, cuts);
    const path = rows.map(({ bearing, inner }) => ({ bearing, reach: inner }));
    for (let i = rows.length - 1; i >= 0; i--) {
      const { bearing, outer } = rows[i]!;
      path.push({ bearing, reach: outer });
    }
    // Split radial sides at T junctions. Each visible segment then has
    // one identity, including a narrow step shared by two neighbours.
    const outline: Polar[] = [];
    for (const [i, point] of path.entries()) {
      const next = path[(i + 1) % path.length]!;
      const { bearing, reach } = point;
      if (bearing === next.bearing && reach === next.reach) continue;
      outline.push(point);
      if (bearing !== next.bearing) continue;
      const inside = corners.filter(
        ([angle, radius]) => angle === bearing && radius > min(reach, next.reach) && radius < max(reach, next.reach),
      );
      const stops = [...new Set(inside.map(([, radius]) => radius))].sort((a, b) =>
        next.reach > reach ? a - b : b - a,
      );
      for (const stop of stops) outline.push({ bearing, reach: stop });
    }
    const keys = outline.map(({ bearing, reach }) => bearing + ',' + reach);
    const edges = keys.map((a, i) => {
      const b = keys[(i + 1) % keys.length]!;
      return a < b ? a + '/' + b : b + '/' + a;
    });
    result.set(tile, { rows, outline, edges });
  }
  patterns.set(fan, result);
  return result;
}

function anchor(view: Camera, fan: Fan, tile: Tile) {
  const [offset, distance] = tile.anchor;
  return view.project(view.angle(fan, offset), distance);
}

export function geometry(view: Camera, fan: Fan, tile: Tile) {
  const { rows, outline, edges } = (patterns.get(fan) ?? partition(fan)).get(tile)!;
  const top: XY[] = [];
  for (const row of rows) top.push(view.project(view.angle(fan, row.bearing), row.inner));
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i]!;
    top.push(view.project(view.angle(fan, row.bearing), row.outer));
  }
  const border =
    outline.length === top.length && !rows.some((row, i) => row.start && i > 0)
      ? top
      : outline.map(({ bearing, reach }) => view.project(view.angle(fan, bearing), reach));
  return { top, rows, border, edges, center: anchor(view, fan, tile) };
}
