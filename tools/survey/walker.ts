// Walking the survey uses the live grade and contacts, including breaches, craters and the two levels of a bridge.
import { deckOver, decks } from '../../client/src/mission/operations/decks.ts';
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import type { Flood } from '../../client/src/mission/operations/tide.ts';
import { footing } from '../../client/src/mission/operations/footing.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { structures, type Standing } from '../../client/src/mission/operations/structures.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { EYE_FOV } from '../../client/src/mission/render/geometry.ts';
import { standingEye } from './eye.ts';
import { nearby, walkGround } from './walkGround.ts';

type Ground = Pick<FieldDamage, 'blocked' | 'grade'>;
type Steep = (x: number, z: number) => boolean;
type Deck = ReturnType<typeof deckOver>;

/** The soldier's maximum ground step in land.rs, metres. */
const stepUp = 0.35;

/** Start on the insertion road, looking away from the landing pad. */
export function walkingStart(op: Pick<Region, 'roads' | 'itinerary' | 'height'>): Camera {
  const id = op.itinerary[0]!.id,
    road = op.roads.find((r) => r.minor && (r.to === id || r.from === id)) ?? op.roads[0]!,
    line = road.to === id ? road.line.toReversed() : road.line,
    i = Math.floor((line.length - 1) * 0.45),
    { x, z } = line[i]!,
    to = line[Math.min(line.length - 1, i + 6)]!,
    floor = op.height(x, z);
  return {
    x,
    y: floor + standingEye,
    z,
    yaw: Math.atan2(to.x - x, z - to.z),
    pitch: Math.atan2(to.y - floor, distance({ x, z }, to)) - 0.07,
    fov: EYE_FOV,
  };
}

/** Find the floor a walker can reach. A high deck is overhead for someone already in the gully. */
function floorAt(ground: Ground, deck: Deck, x: number, z: number, feet: number) {
  const y = ground.grade(x, z),
    top = deck(x, z);
  return top !== undefined && top > y && top <= feet + stepUp ? top : y;
}

// The route planner and live walker search the same rings in the same order.
// Runtime contacts can additionally reject a spot after local damage.
export function nearbyFooting<T extends XZ>(at: XZ, tryAt: (x: number, z: number) => T | undefined) {
  const here = tryAt(at.x, at.z);
  if (here) return here;
  for (const reach of [1, 2, 4, 6, 9, 13, 20, 30, 45])
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8;
      const near = tryAt(at.x + reach * Math.cos(angle), at.z + reach * Math.sin(angle));
      if (near) return near;
    }
  return undefined;
}

/** Drop from flight onto a dry, open surface. Search locally first, then return to the insertion road. */
export function placeWalker(
  region: Pick<Region, 'radius' | 'roads' | 'itinerary' | 'height'>,
  ground: Ground,
  steep: Steep,
  deck: Deck,
  eye: Camera,
): Camera {
  const edge = region.radius - 2,
    clamp = (v: number) => (Number.isFinite(v) ? Math.max(-edge, Math.min(edge, v)) : 0),
    at = { x: clamp(eye.x), z: clamp(eye.z) };
  const tryAt = (x: number, z: number): Camera | undefined => {
    if (Math.abs(x) > edge || Math.abs(z) > edge) return;
    const feet = floorAt(ground, deck, x, z, Infinity);
    if (!(feet > 0) || (steep(x, z) && deck(x, z) !== feet) || ground.blocked(x, feet + 0.04, z)) return;
    return { ...eye, x, y: feet + standingEye, z, fov: EYE_FOV };
  };
  const found = nearbyFooting(at, tryAt);
  if (found) return found;
  const start = walkingStart(region),
    clear = tryAt(start.x, start.z);
  if (clear) return clear;
  for (const { line } of region.roads)
    for (const { x, z } of line) {
      const open = tryAt(x, z);
      if (open) return open;
    }
  throw new Error('No open ground on the road network');
}

/** Take short steps, slide along obstructions and stop before deep water or a drop. */
export function walkEye(
  ground: Ground,
  steep: Steep,
  from: XZ & { y?: number },
  eye: Camera,
  deck: Deck = () => undefined,
): Camera {
  let { x, z } = from,
    feet = floorAt(ground, deck, x, z, (from.y ?? Infinity) - standingEye);
  const steps = Math.max(1, Math.ceil(distance(eye, from) / 0.16)),
    dx = (eye.x - x) / steps,
    dz = (eye.z - z) / steps;
  const advance = (a: number, b: number) => {
    const floor = floorAt(ground, deck, a, b, feet);
    // The mission allows half a metre of wading. Use the cut grade here as well as for the eye.
    if (floor < -0.5 || Math.abs(floor - feet) > stepUp || (steep(a, b) && deck(a, b) !== floor)) return false;
    if (ground.blocked(a, floor + 0.04, b)) return false;
    x = a;
    z = b;
    feet = floor;
    return true;
  };
  for (let i = 0; i < steps; i++) {
    if (advance(x + dx, z + dz)) continue;
    if (!dx || !dz || (!advance(x + dx, z) && !advance(x, z + dz))) break;
  }
  return { ...eye, x, y: feet + standingEye, z, fov: EYE_FOV };
}

type Contacts = {
  field_clear(): void;
  field_part(...args: number[]): number;
  field_blocked(...args: number[]): number;
};

/** The damage field already owns the towns and destructible parts. A second instance of the same module keeps
 * nearby country solids separate, so changing the loaded area never renumbers a hit or rebuilds a broken wall. */
function country(places: Standing[], mission: WebAssembly.Module) {
  const field = new WebAssembly.Instance(mission, {}).exports as unknown as Contacts;
  let centre: XZ | undefined;
  return (x: number, feet: number, z: number) => {
    if (!centre || distance({ x, z }, centre) > 32) {
      centre = { x, z };
      field.field_clear();
      nearby(places, centre, (p, kind) => {
        if (!field.field_part(p.x, p.y, p.z, p.w, p.h, p.d, p.yaw, kind))
          throw new Error('Unsupported operation geometry at ' + p.x + ', ' + p.z);
      });
    }
    return !!field.field_blocked(x, feet, z, 0.38, 1.79);
  };
}

/** Make the extra contacts only for a survey visited on foot. Start afresh on a change of camera or world. */
export function walker(region: Region, damage: FieldDamage, mission: WebAssembly.Module) {
  const deck = deckOver(decks(region).concat(damage.parts.filter((p) => p.kind === 'deck'))),
    steep = footing(region),
    places = structures(region),
    solid = country(places, mission),
    ground: Ground = {
      grade: damage.bed,
      blocked: (x, feet, z) =>
        Math.max(Math.abs(x), Math.abs(z)) > region.radius - 2 || damage.blocked(x, feet, z) || solid(x, feet, z),
    };
  return {
    place: (eye: Camera) => placeWalker(region, ground, steep, deck, eye),
    patch: (at: XZ, pool?: Flood) => walkGround(region, damage, places, at, pool),
    height: (x: number, z: number, from = Infinity) => floorAt(ground, deck, x, z, from),
  };
}
