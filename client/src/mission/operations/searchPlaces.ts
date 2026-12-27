// The room and each player make this list independently. Only positions on the connected walk go into its orders.
// A cabinet is addressed on the floor in front of its door, never in the body of that solid. A field bag rests
// directly on its sample. All these positions are fixed once, including across a reconnect.
import { type Find, type findsAt, pile } from '../../../../shared/missionPay.ts';
import { standsWhole, type FieldPart } from './fieldDamage.ts';
import { distance, random, shuffled, type XZ } from './land.ts';
import type { OpenGround } from './sortiePlan.ts';

/** Distance along local +z to the point a soldier stands at. */
export const atDoor = 1.75;
/** How near a fitting the connected walk comes in every house it leads into, samples each way. */
const indoors = 4;
const mm = (metres: number) => Math.round(metres * 1000) / 1000;
export function searchPoint(x: number, z: number, yaw: number) {
  return { x: mm(x + Math.sin(yaw) * atDoor), z: mm(z + Math.cos(yaw) * atDoor) };
}

// The nearest connected sample can be diagonally across a thin wall. Test the last stride
// in the solid's local axes and perpendicular to the stride, allowing for a soldier's width.
function clearApproach(ground: OpenGround, parts: readonly FieldPart[], spot: XZ) {
  const id = ground.near(spot);
  const sample = ground.place(id);
  const dx = (sample.x - spot.x) / 2,
    dz = (sample.z - spot.z) / 2;
  const x = spot.x + dx,
    z = spot.z + dz;
  const foot = ground.region.height(spot.x, spot.z);
  const low = Math.min(foot, ground.heights[id]!) + 0.3,
    high = Math.max(foot, ground.heights[id]!) + 1.87;
  return parts.every((p) => {
    const span = (p.w + p.d) / 2 + 1.2;
    if (Math.abs(x - p.x) > span || Math.abs(z - p.z) > span || !standsWhole(p)) return true;
    if (p.y - p.h / 2 > high || p.y + p.h / 2 < low) return true;
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    const u = (x - p.x) * c - (z - p.z) * s,
      v = (x - p.x) * s + (z - p.z) * c;
    const along = dx * c - dz * s,
      across = dx * s + dz * c;
    const w = p.w / 2 + 0.45,
      d = p.d / 2 + 0.45;
    return (
      Math.abs(u) > w + Math.abs(along) ||
      Math.abs(v) > d + Math.abs(across) ||
      Math.abs(u * across - v * along) > w * Math.abs(across) + d * Math.abs(along)
    );
  });
}

export function searchPlaces(
  ground: OpenGround,
  parts: readonly FieldPart[],
  by: readonly XZ[],
  reserved: readonly XZ[],
  seed: number,
  allowed: (at: XZ) => boolean = () => true,
  inside: (at: XZ) => boolean = ({ x, z }) => ground.within(x, z) > 0.5,
): Find[] {
  // The walk grid describes terrain. An upper landing can be above a wall or a blocked ground
  // sample. Its room supplies its own level approach and stairs. Never thin these by x/z spacing.
  // But a whole house can stand across a canyon or up a cliff, where nobody gets to.
  const joined = (id: number) => {
    for (let j = -indoors; j <= indoors; j++)
      for (let i = -indoors; i <= indoors; i++) if (ground.room[ground.step(id, i, j)] === 2) return true;
    return false;
  };
  const fixed: Find[] = [];
  for (const [solid, part] of parts.entries()) {
    const { storage, storageY, storey = 0, yaw, x, z } = part;
    if (!storage || storageY === undefined || !standsWhole(part)) continue;
    const spot = searchPoint(x, z, yaw),
      id = ground.near(spot);
    if (!inside(spot) || ground.shut[id] !== 0 || !joined(id)) continue;
    fixed.push({ kind: 'alloy', count: 1, container: storage, ...spot, y: mm(storageY), storey, solid, yaw });
  }
  const base = fixed.filter((one) => one.storey === 0);
  const found: Find[] = [];
  const roll = random(seed ^ 0x63a2127d);
  const accessible = (at: XZ) =>
    ground.room[ground.near(at)] === 2 &&
    allowed(at) &&
    reserved.every((other) => distance(at, other) > 5) &&
    found.every((other) => distance(at, other) > 4.5) &&
    base.every((other) => distance(at, other) > 4.5);
  // Bags and shallow supply trays next to points of interest. Try a ring of directions before leaving a
  // site without one. No long survey of empty ground is needed.
  for (const at of by) {
    const start = roll() * Math.PI * 2,
      radius = 7 + roll() * 7;
    for (let i = 0; i < 16; i++) {
      const yaw = start + i * 2.4,
        id = ground.near({ x: at.x + Math.sin(yaw) * radius, z: at.z + Math.cos(yaw) * radius });
      if (id < 0 || ground.room[id] !== 2 || !ground.flat(id)) continue;
      const spot = ground.place(id);
      if (!accessible(spot)) continue;
      const { x, z } = spot;
      const container = found.length % 2 ? 'satchel' : 'crate';
      const halfWidth = container === 'crate' ? 0.61 : 0.325,
        halfDepth = container === 'crate' ? 0.42 : 0.25,
        c = Math.cos(yaw),
        s = Math.sin(yaw);
      // Check all four feet after rotating the container, including the extended latches.
      const level = [-halfWidth, halfWidth].every((u) =>
        [-halfDepth, halfDepth].every(
          (v) => Math.abs(ground.region.height(x + u * c + v * s, z - u * s + v * c) - ground.heights[id]!) <= 0.11,
        ),
      );
      if (!level) continue;
      found.push({ kind: 'alloy', count: 1, container, ...spot, yaw });
      break;
    }
    if (found.length >= 24) break;
  }
  // Isolated ground fixtures have no authored landing. Keep their last-stride and spacing checks.
  const loose = parts.filter((p) => p.storage && p.storageY === undefined && standsWhole(p));
  for (const { storage, yaw, x, z } of shuffled(loose, roll)) {
    const spot = searchPoint(x, z, yaw);
    if (storage && accessible(spot) && clearApproach(ground, parts, spot))
      found.push({ kind: 'alloy', count: 1, container: storage, ...spot, yaw });
  }
  return found.concat(fixed);
}

/** From a crate of supplies to a nest or another crate, and from a find to either and to whatever else use is for. */
export const crateGap = 6;
/** How near a place a find lies beside it, and how far off by themselves the Shards are kept: this much of the way of
 *  the loneliest ground there is. */
const strewn = [8, 26] as const,
  lonely = 0.7;

/** What there is to find: Alloy beside the places a squad has reason to go to, one at each as far as they go round,
 *  the Shards out where none do, and the first weapon beside the one that is `best` guarded. All of it is clear of the
 *  `things` there. `free` is the ground anyone can stand on, in no order. */
export function strew(
  places: readonly XZ[],
  best: XZ,
  things: readonly XZ[],
  free: readonly XZ[],
  count: ReturnType<typeof findsAt>,
  guarded: readonly XZ[] = places,
) {
  const finds: Find[] = [],
    clear = (at: XZ) => [...things, ...finds].every((other) => distance(other, at) > crateGap),
    lay = (kind: Find['kind'], at: XZ | undefined) => at && finds.push({ kind, count: pile[kind], x: at.x, z: at.z });
  const apart = (at: XZ) => Math.min(...[...places, ...finds].map((other) => distance(other, at)));
  for (let n = 0; n < count.shards; n++) {
    const gaps = free.map((at) => (clear(at) ? apart(at) : -1)),
      least = Math.max(0, lonely * Math.max(...gaps));
    lay(
      'shards',
      free.find((_at, i) => gaps[i]! >= least),
    );
  }
  const [from, to] = strewn;
  const beside = (by: XZ) =>
    free.find((at) => distance(at, by) > from && distance(at, by) < to && clear(at)) ?? free.find(clear);
  for (let n = 0; n < count.alloy; n++) lay('alloy', beside(places[n % places.length]!));
  // Keep the best-guarded find in place. Spread the other guns across other camps or contested posts.
  const guards = [
    best,
    ...guarded
      .slice(1)
      .filter((at) => at !== best)
      .reverse(),
  ];
  for (let n = 0; n < count.weapon; n++) lay('weapon', beside(guards[n % guards.length]!));
  return finds;
}
