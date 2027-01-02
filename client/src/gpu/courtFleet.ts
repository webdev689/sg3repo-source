import { capitalHull } from './capitalHulls.ts';
import { incoming, reliefSlots } from './courtFlights.ts';
import { courierName, shipName, shuttleName, type City, type Part } from './raumData.ts';
import { diff, dot, scaled, type V } from './raumPath.ts';
import { drive, transferUnit } from './raumWake.ts';

// The original editorial names identify the paths, not the meshes. The four heavy
// lanes pass above the local traffic and retain their individual speeds and phases.
const capitals = ['Flight / Tanker 84', 'Flight / Tanker 39', 'Flight / Tanker 21', 'Flight / Tanker 19'];
const pierTug = 'High market / Pier tug';
const inlay = 24; // The Keel's final group, the two double-sided registry plates.
const carrierUnit = 19.5;

function cross(first: V, second: V): V {
  const [x, y, z] = first,
    [edgeX, edgeY, edgeZ] = second;
  return [y * edgeZ - z * edgeY, z * edgeX - x * edgeZ, x * edgeY - y * edgeX];
}

// Distant traffic shares a single reduced version of the commissioned mesh. Weld
// small fittings to existing vertices. The relief flight draws the
// full carrier range without its inlaid name.
function distantKeel(vertices: Float32Array, carrier: Part) {
  const source = vertices.subarray(carrier.first * 12, (carrier.first + carrier.count - inlay) * 12);
  const result = new Float32Array(source.length);
  const cells = new Map<number, number>();
  const cell = (i: number) => Math.round(source[i]! / carrierUnit);
  function weld(i: number) {
    const key = cell(i) + 64 * cell(i + 1) + 4096 * cell(i + 2);
    const existing = cells.get(key);
    if (existing !== undefined) return existing;
    cells.set(key, i);
    return i;
  }
  const point = (index: number): V => [source[index]!, source[index + 1]!, source[index + 2]!];
  function area(first: number, second: number, third: number) {
    const origin = point(first);
    return cross(diff(point(second), origin), diff(point(third), origin));
  }
  function corner(dest: number, welded: number, original: number, normal: V) {
    for (let j = 0; j < 3; j++) result[dest + j] = source[welded + j]!;
    result.set(normal, dest + 3);
    for (let j = 6; j < 12; j++) result[dest + j] = source[original + j]!;
  }
  const faces = new Map<number, number>();
  const weights = new Float32Array(source.length / 36);
  const stride = source.length / 12;
  let cursor = 0;
  for (let i = 0; i < source.length; i += 36) {
    const first = weld(i),
      second = weld(i + 12),
      third = weld(i + 24);
    if (first === second || first === third || second === third) continue;
    const axis = area(first, second, third);
    const length = Math.hypot(...axis);
    if (length < 1e-6) continue;
    const normal = scaled(axis, 1 / length);
    // Opposite sides of thin fittings often collapse onto the same triangle.
    // Keep one two-sided face, taking the UVs of the largest projected plate.
    const low = Math.min(first, second, third),
      high = Math.max(first, second, third);
    const middle = first + second + third - low - high;
    const key = ((low / 12) * stride + middle / 12) * stride + high / 12;
    const weight = Math.abs(dot(area(i, i + 12, i + 24), normal));
    const dest = faces.get(key) ?? cursor;
    if (dest === cursor) {
      faces.set(key, dest);
      cursor += 36;
    } else if (weight <= weights[dest / 36]!) continue;
    weights[dest / 36] = weight;
    corner(dest, first, i, normal);
    corner(dest + 12, second, i + 12, normal);
    corner(dest + 24, third, i + 24, normal);
  }
  return result.slice(0, cursor);
}

function rgb(hex: string): V {
  const color = parseInt(hex.slice(1), 16);
  return [(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];
}

function flagship(city: City, part: Part, faction: number) {
  const { faces, engines } = capitalHull(faction, true);
  const unit = ((part.max[2] - part.min[2]) * 2) / 32;
  // Opening ships face +X. Every flight path uses local -Z.
  const local = ([x, y, z]: V): V => [z * unit, y * unit, -x * unit];
  const vertices = new Float32Array(faces.length * 36);
  let cursor = 0;
  part.min = [Infinity, Infinity, Infinity];
  part.max = [-Infinity, -Infinity, -Infinity];
  for (const face of faces) {
    const first = local(face.a),
      second = local(face.b),
      third = local(face.c);
    const surface = cross(diff(second, first), diff(third, first));
    const n = scaled(surface, 1 / (Math.hypot(...surface) || 1));
    const color = rgb(face.color);
    for (const point of [first, second, third]) {
      for (let axis = 0; axis < 3; axis++) {
        part.min[axis] = Math.min(part.min[axis]!, point[axis]!);
        part.max[axis] = Math.max(part.max[axis]!, point[axis]!);
      }
      vertices.set(point, cursor);
      vertices.set(n, cursor + 3);
      vertices.set(color, cursor + 6);
      vertices[cursor + 11] = face.lit ? 11 : 10;
      cursor += 12;
    }
  }
  for (const jet of engines) city.glows.push([local(jet.at), 3 * unit * jet.radius, rgb(jet.color), 1.15, part.id]);
  return vertices;
}

/** Keep the staged flight tracks and draw slots. Fit approved hulls before the
 * existing city upload. Return the meshes available to the relief formation. */
export function fitFleet(city: City, vertices: Float32Array, extra: Float32Array[]) {
  // Kestrel 07 has its own airframe, lights and flight path in the staged scene.
  const flight = (id: string) =>
    (id.startsWith('Flight / ') && id !== shuttleName) || id === courierName || id === pierTug;
  const lanes = city.parts.filter((part) => flight(part.id));
  const carrier = city.parts.find((part) => part.id === shipName);
  if (!lanes.length && !carrier) return [];
  if (!carrier || carrier.count <= inlay) throw new Error('Missing Raum Keel geometry');
  city.glows = city.glows.filter(([, , , , id]) => !id || !flight(id));
  // The staged courier's three baked exhaust plumes no longer match the twin drives.
  city.movers = city.movers.filter((mover) => !/^burn[012]$/.test(mover.name));
  let first = extra.reduce((n, chunk) => n + chunk.length, vertices.length) / 12;
  const append = (chunk: Float32Array) => {
    const range = { first, count: chunk.length / 12 };
    extra.push(chunk);
    first += range.count;
    return range;
  };
  // Only the dispatch draws this range. Keep it out of the static city and its shadow maps.
  lanes.push({ ...carrier, id: incoming });
  const distant = append(distantKeel(vertices, carrier));
  for (const part of lanes) {
    const faction = capitals.indexOf(part.id);
    if (faction >= 0) {
      Object.assign(part, append(flagship(city, part, faction)));
      continue;
    }
    if (part.id === pierTug) {
      // The old pier animation hovers at shop height. Lift the whole route
      // between the two low Dart lanes so the Keel keeps its vertical motion.
      const lift = part.track.reduce((rise, [, height]) => Math.max(rise, 33 - height), 0);
      for (const pose of part.track) pose[1] += lift;
    }
    const transfer = part.id === incoming;
    const axis = part.id === courierName ? 0 : 2;
    const scale = transfer
      ? transferUnit / carrierUnit
      : (part.max[axis] - part.min[axis]) / (carrier.max[0] - carrier.min[0]);
    part.keelScale = scale;
    part.first = transfer ? carrier.first : distant.first;
    part.count = transfer ? carrier.count - inlay : distant.count;
    // Keel faces -X. Rotate its bounds the same way as the hull in place().
    part.min = scaled([-carrier.max[2], carrier.min[1], carrier.min[0]], scale);
    part.max = scaled([-carrier.min[2], carrier.max[1], carrier.max[0]], scale);
    if (transfer) continue;
    // An alert instantiates the escorts alongside the original traffic. Give
    // their jets separate pose keys so neither can light the other's route.
    const escort = reliefSlots.find((slot) => slot.lane === part.id);
    const unit = scale * carrierUnit;
    for (const side of [-1, 1]) {
      const jet = scaled(drive(side), unit / transferUnit);
      city.glows.push([jet, 2.5 * unit, [0.23, 0.65, 1], 1.1, part.id]);
      if (escort) city.glows.push([jet, 2.5 * unit, [0.23, 0.65, 1], 1.1, escort.id]);
    }
  }
  return lanes;
}

/** The carrier registration replaces the last two rows of Raum's five-row atlas.
 * After the ten grain tiles have been copied out, preserve the yard paint in the
 * first two rows. Reuse the empty card buffer before the first frame. */
export function preserveFleetPlates(
  bake: Pick<GPUCommandEncoder, 'copyTextureToBuffer' | 'copyBufferToTexture'>,
  materials: GPUTexture,
  cards: GPUBuffer,
) {
  const width = materials.width;
  const height = materials.height / 5;
  const layout = { buffer: cards, bytesPerRow: width * 4 };
  if (cards.size < layout.bytesPerRow * height) throw new Error('Raum card buffer cannot hold a row of Keel plates');
  for (let i = 0; i < 2; i++) {
    bake.copyTextureToBuffer({ texture: materials, origin: [0, (3 + i) * height] }, layout, [width, height]);
    bake.copyBufferToTexture(layout, { texture: materials, origin: [0, i * height] }, [width, height]);
  }
}
