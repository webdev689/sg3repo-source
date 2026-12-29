// The track from the through road into a place, laid on the ground itself in the paint of the dirt roads.
import { mix } from '../field/kit.ts';
import type { FieldG, Point } from '../render/g.ts';
import { dirtColumns, dirtLane, dirtRows } from '../render/dirtLight.ts';
import { along } from './dirtPaint.ts';
import { gateposts } from './districts.ts';
import { groundMark, onGround } from './groundMark.ts';
import { roadWidth } from './highways.ts';
import { distance, type XZ } from './land.ts';
import type { Region, Landmark } from './regions.ts';
import { roadPainting, wayStyle } from './roadWear.ts';

/** Metres a pixel spans where the paint's ruts lie as far apart as the wheels: a haul truck's, and a wagon's. */
const [truck, wagon] = [0.99 / 21, 1 / 18];

export function wayIn(g: FieldG, op: Region, h: Landmark, painting = roadPainting) {
  const style = wayStyle(h);
  if (!style) return;
  gateposts(g, op, h);
  const sheet = painting(op.province, style),
    hauled = style === 'Gravel';
  const c = Math.cos(h.angle),
    s = Math.sin(h.angle);
  const pt = (u: number, w: number): Point => [h.x + c * u - s * w, 0, h.z + s * u + c * w];
  const span = distance(h, h.access),
    start = h.radius - 8,
    end = hauled ? span : span - (h.kind === 'village' ? 3 : 8);
  // The way in ends at the paving's edge: both lie on the same ground.
  const road = op.roads.find(({ line }) => line.includes(h.access)),
    paved = road ? roadWidth(op, road) : 0;
  const within = (p: XZ) => op.roadDistance(p.x, p.z) - paved;
  // Haul trucks swing wide at the gate and again as they turn onto the through road.
  const flare = (w: number) => Math.max(0, 1 - Math.min(w - start, span - w) / 18) ** 2;
  type Edge = (w: number) => number;
  /** One pair of wheel tracks, `centre` from the middle of the way, painted from `left` to `right`. */
  const lane = (centre: Edge, metres: number, left: Edge, right: Edge, last = false) => {
    const pieces = 2 * Math.ceil((end - start) / 12),
      stop = (i: number) => start + ((end - start) * i) / pieces;
    for (let i = 0; i < pieces; i++) {
      const [t, v] = [stop(i), stop(i + 1)];
      const place = ([x, , z]: Point) => {
        const u = c * (x - h.x) + s * (z - h.z),
          w = c * (z - h.z) - s * (x - h.x);
        // The paint is the same crushed stone at both of its ends, so the way takes one of them there and back.
        const gone = Math.min(w - start, end - w) / along / dirtRows;
        const heart = mix(centre(t), centre(v), (w - t) / (v - t));
        return [0.5 + (u - heart) / metres / dirtLane, last ? 1 - gone : gone] as const;
      };
      const corners = [pt(left(t), t), pt(right(t), t), pt(right(v), v), pt(left(v), v)];
      onGround(op.height, corners, 0.004, within, (...on) => g.patch(sheet, on, on.map(place)));
    }
  };
  const at = (u: number) => () => u;
  if (!hauled) {
    lane(at(0), wagon, at(-42 * wagon), at(42 * wagon));
    return;
  }
  const out = (w: number) => 2.05 + 0.85 * flare(w),
    edge = (w: number) => out(w) + (dirtColumns / 2) * truck;
  lane(
    (w) => -out(w),
    truck,
    (w) => -edge(w),
    at(0),
    true,
  );
  lane(out, truck, at(0), edge);
  // Catch runoff at the yard lip. Keep the grate flush with the grade.
  const lip = h.radius + 1;
  for (const w of [lip - 0.21, lip, lip + 0.21])
    groundMark(g, op.height, [pt(-4, w), pt(4, w), pt(4, w + 0.12), pt(-4, w + 0.12)], 0x323434, 0.012, within);
}
