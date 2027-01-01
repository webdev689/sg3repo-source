// The Keel's commander hull in distant formations. At this scale the windows read as one lit strip and
// plating as the colour of its tile. Registered ships retain the fitted hull, its name and its full atlas.
import type { CapitalHull, Point } from '../../gpu/capitalHulls.ts';
import { liveryOf, splitLivery, validLivery } from '../../platform/liveries.ts';
import { makeMaterials } from './pixels.ts';

type Section = readonly [x: number, bottom: number, top: number, halfWidth: number, chamfer: number];

// Cross sections sampled from mission/keel/hull, in the Yard's metres. All eight corners of every ring
// are retained vertices, including the step out from the drive coupling into DriveTwin.
const stations: readonly Section[] = [
  [-8.555, -1.59, 1.66, 1.655, 0.54],
  [-7.94, -1.82, 1.78, 1.72, 0.62],
  [-2.83, -1.82, 1.78, 1.72, 0.62],
  [0.434, -1.125, 1.409, 1.547, 0.391],
  [3.048, -1.125, 1.409, 1.547, 0.391],
  [5.117, -1.203, 1.463, 1.333, 0.9758],
  [5.281, -1.622, 1.882, 1.924, 0.61],
  [6.5, -1.665, 1.925, 1.946, 0.61],
  [7.729, -1.4964, 1.7564, 1.7914, 0.5806],
];

// The two large drive throats above the two small ones. The lamps sit on the litBlue rims, just
// inside the armour. Keep their centres fixed when dropping the collars from the distant picture.
const drives = [
  { base: 7.713, half: 0.572, rim: 8.1984, lip: 0.4519, light: 8.1094, height: 0.44, off: 0.828, radius: 0.5783 },
  { base: 7.724, half: 0.2878, rim: 7.9682, lip: 0.2274, light: 7.9234, height: -0.804, off: 0.63, radius: 0.2909 },
];

// Turn about Y so the Keel's -X bow faces along +X without reversing the winding. Scale every axis
// together, from the foremost plate to the last band of the drive, centred between the bay and bridge.
const bow = stations[0]![0];
const scale = 32 / (drives[0]!.rim - bow);
const centre = (3.287 - 2.32) / 2;
const point = (x: number, y: number, z: number): Point => [16 - scale * (x - bow), scale * (y - centre), -scale * z];
const inset = (chamfer: number) => chamfer * 0.16;

function section([x, low, high, wide, cut]: Section, far: boolean): Point[] {
  if (far) {
    // One corner for each bevel, inset to keep the projected area close to the full section.
    const w = wide - inset(cut);
    const top = high - inset(cut);
    const bottom = low + inset(cut);
    return [point(x, top, -w), point(x, top, w), point(x, bottom, w), point(x, bottom, -w)];
  }
  const inner = wide - cut;
  return [
    point(x, high, -inner),
    point(x, high, inner),
    point(x, high - cut, wide),
    point(x, low + cut, wide),
    point(x, low, inner),
    point(x, low, -inner),
    point(x, low + cut, -wide),
    point(x, high - cut, -wide),
  ];
}

function floor(y: number, from: number, to: number, half: number): Point[] {
  return [point(from, y, -half), point(from, y, half), point(to, y, half), point(to, y, -half)];
}

function assemble(paint: number, far: boolean): CapitalHull {
  // Request no atlas tiles. The exterior material table is the same one that paints the registered Keel.
  const { colors } = makeMaterials(undefined, liveryOf(paint).palette, undefined, true, undefined, {}, {});
  const faces: CapitalHull['faces'][number][] = [];
  const engines: CapitalHull['engines'][number][] = [];
  function face(a: Point, b: Point, c: Point, material: string) {
    faces.push({
      a,
      b,
      c,
      color: colors[material]!,
      lit: material.startsWith('lit'),
      ...(material === 'litArc' && { drive: true }),
    });
  }
  function lid(ring: Point[], material: string) {
    for (let i = 1; i < ring.length - 1; i++) face(ring[0]!, ring[i]!, ring[i + 1]!, material);
  }
  function band(start: Point[], end: Point[], materials: readonly string[]) {
    for (let i = 0; i < start.length; i++) {
      const j = (i + 1) % start.length;
      const ink = materials[i % materials.length]!;
      face(start[i]!, start[j]!, end[j]!, ink);
      face(start[i]!, end[j]!, end[i]!, ink);
    }
  }

  const sections = far ? [2, 4, 5, 6, 8] : [1, 2, 3, 4, 5, 6, 7, 8];
  let edge = section(stations[0]!, far);
  lid([...edge].reverse(), 'plate');
  for (const index of sections) {
    const next = section(stations[index]!, far);
    const side = ['paint', 'hull', 'paint', 'hullA', 'hull', 'engine', 'stripe', 'hullB', 'paint'][index]!;
    const bevel = index === 2 ? 'paint' : index === 8 ? 'stripe' : 'plateEdge';
    band(
      edge,
      next,
      far ? ['hullB', side, 'hullC', side] : ['hullB', bevel, side, 'hullA', 'hullC', 'hullA', side, bevel],
    );
    edge = next;
  }
  lid(edge, 'recess');

  // BridgeHigh and BayExtended. Their fine antennae, skids and name lettering vanish first.
  // The reduced deck sits slightly lower. Bring the aft end of the bridge down with it.
  const deck = stations[4]!;
  const foot = floor(far ? deck[2] - inset(deck[4]) : 1.37, 0.612, 3.043, 0.936);
  const roof = floor(3.287, 1.81, 2.535, 0.278);
  if (far) band(foot, roof, ['paint']);
  else {
    const glass = floor(2.384, 1.035, 2.737, 0.67);
    const rim = floor(2.646, 1.283, 2.666, 0.485);
    band(foot, glass, ['hullA', 'paint']);
    band(glass, rim, ['litWindow', 'darkGlass']);
    band(rim, roof, ['hullB']);
    for (const sign of [-1, 1]) {
      const port = (x: number, y: number) => point(x, y, sign * 1.749);
      const strip = [port(-7.645, 0.065), port(-3.107, 0.065), port(-3.107, 0.217), port(-7.645, 0.217)];
      lid(sign > 0 ? strip : strip.reverse(), 'litCold');
    }
  }
  lid(roof, 'band');
  const bay = floor(-2.32, -2.465, 0.723, 1.289);
  // The fitted bay's upper edge is open where the original mounting hardware joins it to
  // the belly. When omitting those parts, terminate the aft pair on the belly seam itself.
  const [end, bottom, , width, bevel] = stations[3]!;
  band(
    bay,
    [
      point(-2.531, -1.13, -1.188),
      point(-2.531, -1.13, 1.188),
      point(end, bottom, width - bevel),
      point(end, bottom, bevel - width),
    ],
    ['hullC', 'hullA'],
  );
  lid(bay.reverse(), 'plate');

  for (const { base, half, rim, lip, light, height, off, radius } of drives) {
    for (const sign of [-1, 1]) {
      const at = point(light, height, sign * off);
      engines.push({ at, radius: radius * scale, color: colors['litArc']! });
      // Every third corner of the twelve-sided bell.
      const collar = (x: number, r: number) => [
        point(x, height + r, sign * off - r),
        point(x, height + r, sign * off + r),
        point(x, height - r, sign * off + r),
        point(x, height - r, sign * off - r),
      ];
      const socket = collar(base, half);
      if (far) {
        const tip = point(rim, height, sign * off);
        for (let i = 0; i < socket.length; i++) face(socket[i]!, socket[(i + 1) % socket.length]!, tip, 'engine');
      } else {
        const nozzle = collar(rim, lip);
        band(socket, nozzle, ['engine']);
        lid(nozzle, 'litArc');
      }
    }
  }
  return { faces, engines };
}

const cached: (CapitalHull | undefined)[] = [];

/** One distant hull per Yard palette and distance. A patrol defaults to
 * its foundry, a member in the Union window keeps their registered colours. */
export function commandHull(faction: number, far = false, livery = faction): CapitalHull {
  if (!Number.isInteger(faction) || faction < 0 || faction >= 4) throw new RangeError('Unknown patrol faction');
  const paint = validLivery(livery) ? splitLivery(livery).color : faction;
  const key = paint * 2 + Number(far);
  return (cached[key] ??= assemble(paint, far));
}
