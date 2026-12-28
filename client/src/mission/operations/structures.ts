// What stands at a region's places in open country, as solids. Each is made from the very shapes that draw it, so
// nobody walks or shoots through a wall they can see, and nothing unseen stops them. Plants stop nobody.
import type { G, Point } from '../render/g.ts';
import { FLOATS, box, rod } from '../render/geometry.ts';
import { roadsideWorks } from './roadWorks.ts';
import { interchange } from './interchange.ts';
import { decks } from './decks.ts';
import { burrow, crown, gateposts, gridLink, tunnelPoint, zones } from './districts.ts';
import { growth, worn } from './ecology.ts';
import { escorts } from './escorts.ts';
import { horizon, seaGate } from './horizon.ts';
import { distance, gridOf, step, type XZ } from './land.ts';
import { outcrops } from './outcrops.ts';
import type { Region } from './regions.ts';
import { drawLandmark } from './settlements.ts';
import type { InteriorPart } from './breakable.ts';
import { siteFrame, type SitePen } from './siteKit.ts';
import { drawSite } from './sites.ts';
import { drawYard } from './yards.ts';

/** An upright box: its middle, its size, and its turn as `geometry.ts` turns one. */
export type Stand = InteriorPart & {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  /** A deck that the ways on the ground go beneath (`land/decks.rs`). */
  overhead?: true;
};
type Top = { x: number; z: number; high: number; span: number };

/** What a body walks over, and what it walks under, metres above the ground. */
const over = 0.5,
  under = 1.9;
/** A pipe or a post thinner than this stops nobody, and a sheet is at least this thick. */
const slight = 0.28,
  sheet = 0.16;

/** The upright box round what of a convex shape is at a body's height, or nothing where none is. */
function hull(points: readonly Point[], foot: number): Stand | undefined {
  const [low, high] = [foot + 0.1, foot + under],
    at: [number, number][] = [];
  for (const [i, [x, y, z]] of points.entries()) {
    if (y >= low && y <= high) at.push([x, z]);
    for (const [u, v, w] of points.slice(i + 1))
      for (const cut of [low, high])
        if ((y - cut) * (v - cut) < 0) {
          const t = (cut - y) / (v - y);
          at.push([x + t * (u - x), z + t * (w - z)]);
        }
  }
  if (!at.length) return undefined;
  // It is turned to its own longest line, which for a leaning pipe is the way it leans.
  let [far, ux, uz] = [0, 1, 0];
  for (const [i, [x, z]] of at.entries())
    for (const [u, w] of at.slice(i + 1)) {
      const long = Math.hypot(u - x, w - z);
      if (long > far + 1e-6) [far, ux, uz] = [long, (u - x) / long, (w - z) / long];
    }
  const span = (values: number[]) => [Math.min(...values), Math.max(...values)] as const,
    [west, east] = span(at.map(([x, z]) => x * ux + z * uz)),
    [north, south] = span(at.map(([x, z]) => z * ux - x * uz)),
    [bottom, top] = span(points.map(([, y]) => y)),
    // What stands straight up is solid all the way: what leans, only where a body meets it.
    wide = span(points.map(([x, , z]) => x * ux + z * uz)),
    straight = wide[1] - wide[0] < east - west + 0.4,
    [base, crown] = straight ? [bottom, top] : [Math.max(bottom, foot), Math.min(top, high)],
    [along, across] = [(west + east) / 2, (north + south) / 2];
  return {
    x: along * ux - across * uz,
    y: (base + crown) / 2,
    z: along * uz + across * ux,
    w: east - west,
    h: crown - base,
    d: south - north,
    yaw: Math.atan2(-uz, ux),
  };
}

/** The renderer's calls, kept as solids. */
class Stands {
  readonly found: Stand[] = [];
  readonly tops: Top[] = [];
  private readonly region: Region;
  constructor(region: Region) {
    this.region = region;
  }
  /** The aircraft can hit a suspended dish or a thin aerial that stops no soldier. Keep high points of static
   *  geometry before the body-height cut. The remaining low trim fits under the flight's five-metre margin. */
  private top(x: number, z: number, high: number, span: number) {
    if (high > this.region.height(x, z) + 5) this.tops.push({ x, z, high, span });
  }
  add(stand: Stand | undefined) {
    if (!stand || Math.max(stand.w, stand.d) < slight) return;
    const foot = this.region.height(stand.x, stand.z),
      [base, top] = [stand.y - stand.h / 2 - foot, stand.y + stand.h / 2 - foot];
    if (top <= over || base >= under) return;
    const [w, h, d] = [stand.w, stand.h, stand.d].map((size) => Math.max(sheet, size)) as [number, number, number];
    this.found.push({ ...stand, w, h, d });
  }
  private shape(points: readonly Point[]) {
    const [x, , z] = points[0]!;
    let left = x,
      right = x,
      north = z,
      south = z,
      high = -Infinity;
    for (const [u, y, v] of points) {
      left = Math.min(left, u);
      right = Math.max(right, u);
      north = Math.min(north, v);
      south = Math.max(south, v);
      high = Math.max(high, y);
    }
    this.top((left + right) / 2, (north + south) / 2, high, Math.max(right - left, south - north) / 2);
    this.add(hull(points, this.region.height(x, z)));
  }
  /** The corners of what a maker of triangles made, each once. */
  private made(triangles: readonly number[]) {
    const corners: Point[] = [],
      names: string[] = [];
    for (let i = 0; i < triangles.length; i += FLOATS) {
      const [x, y, z] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
      // Most come again just as they were, and a number is slow to write out.
      if (corners.some(([u, v, w]) => u === x && v === y && w === z)) continue;
      const name = [x, y, z].map((v) => v.toFixed(3)).join(),
        known = names.indexOf(name);
      if (known < 0) names.push(name);
      corners[known < 0 ? corners.length : known] = [x, y, z];
    }
    this.shape(corners);
  }
  readonly pen: Pick<SitePen, 'box' | 'rod' | 'tri' | 'quad' | 'fitting' | 'levelPart'> = {
    levelPart: ([x, y, z], [w, h, d], yaw, part) => this.found.push({ x, y, z, w, h, d, yaw, ...part }),
    fitting: ([x, y, z], [w, h, d], yaw, kind) => {
      this.found.push({
        x,
        y,
        z,
        w,
        h,
        d,
        yaw,
        ...(kind === 'ceiling' ? { ceiling: true } : { storage: kind, storageY: y - h / 2, storey: 0 }),
      });
    },
    box: (x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0) => {
      if (!rx && !rz) {
        this.top(x, z, y + h / 2, Math.hypot(w, d) / 2);
        return this.add({ x, y, z, w, h, d, yaw: ry });
      }
      const out: number[] = [];
      box(out, x, y, z, w, h, d, color, ry, rx, rz);
      this.made(out);
    },
    rod: (p, q, r, color, sides) => {
      if (2 * r < slight && Math.hypot(q[0] - p[0], q[2] - p[2]) < slight)
        return this.top(p[0], p[2], Math.max(p[1], q[1]) + r, slight + r);
      const out: number[] = [];
      rod(out, p, q, r, color, sides);
      this.made(out);
    },
    tri: (p, q, r) => this.shape([p, q, r]),
    quad: (p, q, r, s) => this.shape([p, q, r, s]),
  };
}

/** Those of `stands` that no other holds whole, the largest first. */
function outer(stands: readonly Stand[]): Stand[] {
  const kept: Stand[] = [];
  const inside = (a: Stand, b: Stand) => {
    if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(b.w, b.d) / 2 + 0.2) return false;
    if (Math.abs(a.y - b.y) + a.h / 2 > b.h / 2 + 0.3) return false;
    const [co, si, bc, bs] = [Math.cos(a.yaw), Math.sin(a.yaw), Math.cos(b.yaw), Math.sin(b.yaw)];
    return [-1, 1].every((i) =>
      [-1, 1].every((j) => {
        const [u, v] = [(i * a.w) / 2, (j * a.d) / 2],
          [x, z] = [a.x + u * co + v * si - b.x, a.z - u * si + v * co - b.z];
        return Math.abs(x * bc - z * bs) < b.w / 2 + 0.2 && Math.abs(x * bs + z * bc) < b.d / 2 + 0.2;
      }),
    );
  };
  // To the litre: two of a size keep their order, though no two browsers agree on the last bit of a length.
  const litres = ({ w, h, d }: Stand) => Math.round(w * h * d * 1000);
  for (const stand of [...stands].sort((a, b) => litres(b) - litres(a)))
    if (stand.building || stand.storage || stand.ceiling || !kept.some((other) => !other.stair && inside(stand, other)))
      kept.push(stand);
  return kept;
}

/** The rock over a tunnel, from its lining out to where the hillside takes it in: a strip at a time, each as high as
 *  the rock is there. The lining's own arch is over anybody's head. */
function rockOver(region: Region, tunnel: Region['tunnel'], stands: Stands) {
  const { wall, brow, foot, root } = burrow,
    strips = 5,
    wide = (foot - wall) / strips;
  for (let i = 1; i < tunnel.length; i++) {
    const [a, b] = [tunnel[i - 1]!, tunnel[i]!],
      long = distance(a, b),
      [ux, uz] = [(b.x - a.x) / long, (b.z - a.z) / long],
      road = (a.y + b.y) / 2,
      top = (crown(tunnel, i - 1) + crown(tunnel, i)) / 2;
    // Permit walking under the arch but stop rounds at the vault. Keep an
    // airborne clearance sample at the top of the original ridge as well.
    const x0 = (a.x + b.x) / 2,
      z0 = (a.z + b.z) / 2;
    stands.found.push({
      x: x0,
      z: z0,
      y: road + (9.3 + top + 1) / 2,
      w: long + 0.4,
      h: top + 1 - 9.3,
      d: 2 * brow,
      yaw: Math.atan2(-uz, ux),
      ceiling: true,
    });
    stands.tops.push({
      x: x0,
      z: z0,
      high: Math.max(a.y + crown(tunnel, i - 1), b.y + crown(tunnel, i)) + 1,
      span: wall,
    });
    for (const side of [-1, 1])
      for (let n = 0; n < strips; n++) {
        const edge = wall + n * wide,
          out = edge + wide / 2;
        // Project the four corners of this strip onto the segment axes. The
        // outside sweeps farther at the toe of a bend than at the lining.
        let start = Infinity,
          end = -Infinity,
          left = Infinity,
          right = -Infinity;
        for (const j of [i - 1, i])
          for (const v of [edge, edge + wide]) {
            const [x, , z] = tunnelPoint(tunnel, j, side * v, 0);
            const along = (x - a.x) * ux + (z - a.z) * uz;
            const across = (x - a.x) * uz - (z - a.z) * ux;
            start = Math.min(start, along);
            end = Math.max(end, along);
            left = Math.min(left, across);
            right = Math.max(right, across);
          }
        const t = (start + end) / 2,
          offset = (left + right) / 2;
        const x = a.x + ux * t + uz * offset,
          z = a.z + uz * t - ux * offset;
        const high = road + root + ((foot - out) / (foot - brow)) * (top - root),
          low = region.height(x, z) - 1;
        // A centimetre of overlap keeps a shared edge closed after float conversion.
        stands.add({
          x,
          y: (high + low) / 2,
          z,
          w: end - start + 0.01,
          h: high - low,
          d: right - left + 0.01,
          yaw: Math.atan2(-uz, ux),
        });
      }
  }
}

/** What stands in one place. */
export interface Standing {
  readonly of: string;
  /** Which of a region's tiles rocks lie on. */
  readonly tile?: number;
  readonly at: XZ;
  /** No solid here has its middle further than this from `at`, metres. */
  readonly far: number;
  /** Its solids, made once they are first asked for: a mission needs only those near it. */
  readonly stands: readonly Stand[];
  /** High parts of the drawn shapes that do not have a solid of their own. */
  readonly tops: readonly Top[];
}
type Place = Omit<Standing, 'stands' | 'tops'>;
type Survey = Pick<Standing, 'stands' | 'tops'>;
function standing(place: Place, make: () => Survey): Standing {
  let made: Survey | undefined;
  return {
    ...place,
    get stands() {
      return (made ??= make()).stands;
    },
    get tops() {
      return (made ??= make()).tops;
    },
  };
}

/** What stands at the region's open places and on its open ground, by what it belongs to. */
export function structures(region: Region): Standing[] {
  const { terrain } = region.province,
    all: Standing[] = [],
    everywhere = { at: { x: 0, z: 0 }, far: Infinity };
  const drawn = (place: Place, paint: (g: G, stands: Stands) => void) =>
    all.push(
      standing(place, () => {
        const stands = new Stands(region);
        paint(stands.pen as G, stands);
        return { stands: outer(stands.found), tops: stands.tops };
      }),
    );
  for (const h of region.landmarks) {
    // A city and a village have their own solids, by the building.
    if (h.city || h.kind === 'village' || h.kind === 'overrun') continue;
    drawn({ of: h.kind, at: h, far: h.radius + 40 }, (g, stands) => {
      drawLandmark(g, h, terrain);
      if (h.kind !== 'convoy') return;
      const { p, mirror } = siteFrame(h.x, h.y, h.z, h.angle, h.seed);
      for (const [u, w, turn] of escorts) {
        const [x, y, z] = p(u, 1, w);
        stands.add({ x, y, z, w: 4.6, h: 2, d: 2, yaw: -(h.angle + Math.PI / 2 + turn * mirror) });
      }
    });
  }
  drawn({ of: 'gatepost', ...everywhere }, (g, stands) => {
    const ramp = interchange(region);
    if (ramp) stands.found.push(...ramp.piers, ...ramp.curbs);
    for (const h of region.landmarks) if (h.kind !== 'platform' && !h.city) gateposts(g, region, h);
    roadsideWorks(g, region, false);
  });
  drawn({ of: 'mast', ...everywhere }, (g) => gridLink(g, region));
  if (terrain === 'ocean') {
    const arch = horizon(region);
    if (arch.width) drawn({ of: 'arch', at: arch, far: arch.width + 40 }, (g) => seaGate(g, region));
  }
  for (const [i, pass] of [region.tunnel, ...region.otherPasses].entries()) {
    if (!pass.length) continue;
    // Keep each distant bore lazy. Half the arc bounds its centreline,
    // leaving the width of the sloping rock and one station at each end.
    const at = pass[Math.floor(pass.length / 2)]!,
      far = Math.ceil(pass.length / 2) * step + burrow.foot + step;
    drawn({ of: i ? 'tunnel' + i : 'tunnel', at, far }, (_, stands) => rockOver(region, pass, stands));
  }
  // A deck is over anybody's head, and under their feet.
  all.push(standing({ of: 'deck', ...everywhere }, () => ({ stands: decks(region), tops: [] })));
  for (const s of region.sites)
    drawn({ of: 'site' + s.id, at: s, far: 80 }, (g) => {
      drawYard(g, s, region.seed + s.id, terrain);
      drawSite(g, s.kind, s.x, s.y, s.z, s.angle, region.seed + s.id * 1111);
    });
  const { extent, count } = gridOf(region),
    chunk = 32,
    wide = chunk * step,
    tiles = (count - 1) / chunk,
    wear = worn(region);
  let mask: ReturnType<typeof zones> | undefined;
  for (let tile = 0; tile < tiles * tiles; tile++) {
    const [west, north] = [(tile % tiles) * wide - extent, Math.floor(tile / tiles) * wide - extent],
      at = { x: west + wide / 2, z: north + wide / 2 };
    // Half across the tile from corner to corner, and as far past it as its rocks are strewn.
    const place = { of: 'rock', tile, at, far: wide * Math.SQRT1_2 + 60 };
    all.push(
      standing(place, () => {
        const rocks = new Stands(region);
        const raise = (x: number, z: number, span: number, high: number) => rocks.tops.push({ x, z, span, high });
        outcrops(raise, region, wear, west, north, wide, tile, false, (rock) =>
          rock.ceiling ? rocks.found.push(rock) : rocks.add(rock),
        );
        let read = false;
        return {
          stands: rocks.found,
          get tops() {
            if (!read) {
              growth(
                region,
                { wear, mask: (mask ??= zones(region)) },
                (west + extent) / step,
                (north + extent) / step,
                chunk,
                { raise },
              );
              read = true;
            }
            return rocks.tops;
          },
        };
      }),
    );
  }
  return all;
}
