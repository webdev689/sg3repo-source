// The room, survey and renderer use the same placements. These are empty search
// points until the room rolls the soldier's stock on the first completed search.
import type { Find } from '../../../../shared/missionPay.ts';
import { deck, wall, type ExpeditionPlan, type Room, type Side, type Role } from './expeditionPlan.ts';
import { crosses } from './shiftClearance.ts';
import type { FieldPart } from './fieldDamage.ts';
import { furniture, type Fixture } from './interiors.ts';
import { distance, random, shuffled, type XZ } from './land.ts';
import { searchPoint } from './searchPlaces.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { elevation, tier } from './shiftStrata.ts';
import { lookout } from './shiftVistas.ts';
import { traceSites } from './traceSites.ts';

type Store = { room: Room; find: Find; part?: FieldPart };
const stored = new WeakMap<ExpeditionPlan, readonly Store[]>();
const faces: readonly [Side, number, number, number][] = [
  ['N', 0, 1, 0],
  ['S', 0, -1, Math.PI],
  ['E', -1, 0, -Math.PI / 2],
  ['W', 1, 0, Math.PI / 2],
];
const homes: Record<Fixture, readonly Role[]> = {
  locker: ['berths', 'lock', 'gallery', 'drill', 'freight'],
  cabinet: ['ward', 'mess', 'pump', 'sump', 'berths'],
  desk: ['store', 'chapel', 'relay', 'lock', 'gallery'],
  safe: ['store', 'freight', 'chapel', 'turbine', 'release'],
};

// Keep the arrival bag on the original mission table. Elsewhere the first compartment
// belongs to the people who worked here, the other compartments to this furniture.
const stock: Record<Role, NonNullable<Find['cache']>> = {
  arrival: 'stores',
  roll: 'survey',
  box: 'survey',
  relay: 'survey',
  release: 'watch',
  ward: 'medical',
  mess: 'medical',
  freight: 'stores',
  turbine: 'engineering',
  pump: 'engineering',
  sump: 'engineering',
  drill: 'watch',
  berths: 'watch',
  lock: 'watch',
  store: 'stores',
  gallery: 'survey',
  chapel: 'survey',
};

function vacant(plan: ExpeditionPlan, r: Room, at: XZ) {
  return (
    distance(at, r) > 5.05 &&
    !r.cover.some((c) => crosses(c, r, at, 0.7)) &&
    // Reserve both possible pile positions even before the difficulty adds
    // their contents. Furniture must not move between Easy and Grim.
    (r.role === 'arrival' || Math.hypot(Math.abs(at.x - r.x) - 5, at.z - r.z) > 4.55) &&
    Math.abs(elevation(plan, r.z) - elevation(plan, at.z)) < 0.001
  );
}

function fixed(plan: ExpeditionPlan, room: Room, storage: Fixture, shared = false): Store | undefined {
  const [w, h] = furniture[storage],
    d = 0.8;
  const sight = lookout(room, plan),
    evidence = evidenceWall(room);
  const marks = traceSites(plan).filter((s) => s.room === room);
  const roll = random(plan.seed ^ Math.imul(room.id + 1, 0x4854729));
  const side = roll() < 0.5 ? 1 : -1;
  for (const [face, nx, nz, yaw] of shuffled(faces, roll)) {
    if (face === sight || face === evidence || (!shared && marks.some((s) => s.side === face))) continue;
    const width = nx ? room.d : room.w,
      depth = ((nx ? room.w : room.d) - wall) / 2;
    // Keep the body outside both central aisles and clear of door equipment.
    const start = room.opens.includes(face) ? (shared ? 6.55 : 7.6) : 4.5 + w / 2;
    for (let shift = start; shift < width / 2 - w / 2 - 1.5; shift += shared ? 0.25 : 1.35)
      for (const sign of [side, -side]) {
        const u = sign * shift,
          back = depth - 1.12;
        const x = room.x + u * nz - back * nx,
          z = room.z - u * nx - back * nz;
        const at = searchPoint(x, z, yaw);
        if (!vacant(plan, room, at) || marks.some((m) => distance(m, at) < 4.35 || distance(m, { x, z }) < 4.35))
          continue;
        const y = deck + elevation(plan, room.z),
          storey = tier(plan, room.z) - 1;
        if (Math.abs(deck + elevation(plan, z) - y) > 0.001) continue;
        if (
          room.cover.some(
            (c) =>
              Math.abs(x - c.x) < (c.w + (nx ? d : w)) / 2 + 0.55 &&
              Math.abs(z - c.z) < (c.d + (nx ? w : d)) / 2 + 0.55,
          )
        )
          continue;
        const part: FieldPart = {
          id: 'shift-store-' + room.id,
          kind: 'shell',
          paint: 0x556066,
          x,
          y: y + h / 2,
          z,
          w,
          h,
          d,
          yaw,
          storage,
          storey,
          storageY: y,
        };
        const find: Find = { kind: 'alloy', count: 1, container: storage, yaw, ...at, y, storey };
        return { room, part, find };
      }
  }
  return undefined;
}

function ground(plan: ExpeditionPlan, room: Room, container: 'crate' | 'satchel'): Store | undefined {
  const roll = random(plan.seed ^ Math.imul(room.id + 1, 0x73593));
  const signs = shuffled([1, -1], roll);
  // Leave the transmat ring clear. Along the edge of the other rooms keep
  // the same clearance as a mission tray, including the projecting latch.
  const entry = room.role === 'arrival';
  for (const axis of shuffled(['x', 'z'], roll)) {
    const span = ((axis === 'x' ? room.w : room.d) - wall) / 2;
    const offset = entry ? 8.65 : 5.75;
    for (const sign of signs)
      for (let run = offset; run < span - 1.85; run += 1.6)
        for (const bend of signs) {
          const u = run * sign,
            v = 1.94 * bend;
          const at = { x: room.x + (axis === 'x' ? u : v), z: room.z + (axis === 'x' ? v : u) };
          if (
            !vacant(plan, room, at) ||
            room.cover.some((c) => Math.abs(c.x - at.x) < c.w / 2 + 0.94 && Math.abs(c.z - at.z) < c.d / 2 + 0.94)
          )
            continue;
          if (traceSites(plan).some((m) => m.room === room && distance(m, at) < 4.35)) continue;
          const yaw = Math.atan2(room.x - at.x, room.z - at.z);
          return { room, find: { ...at, container, yaw, kind: 'alloy', count: 1 } };
        }
  }
  return undefined;
}

export function shiftStores(plan: ExpeditionPlan): readonly Store[] {
  const prior = stored.get(plan);
  if (prior) return prior;
  const roll = random(plan.seed ^ 0x5382c1);
  const rooms = shuffled(
    plan.rooms.filter((r) => !r.crossing && r.form !== 'court' && r.role !== 'box' && r.role !== 'roll'),
    roll,
  );
  const selected: Store[] = [],
    used = new Set<Room>(),
    floors = new Set<number>();
  function add(item: Store) {
    selected.push(item);
    used.add(item.room);
    floors.add(tier(plan, item.room.z));
  }
  const entry = rooms.find((r) => r.role === 'arrival');
  const bag = entry && ground(plan, entry, 'satchel');
  if (bag) add(bag);
  const rank = (r: Room) => Number(!floors.has(tier(plan, r.z))) * 4 + Number(r.opens.length === 1) * 2;
  const candidates = () => rooms.filter((r) => !used.has(r) && r !== entry);
  for (const kind of ['desk', 'cabinet', 'locker', 'safe'] as const) {
    const score = (r: Room) => rank(r) + Number(homes[kind].includes(r.role)) * 3;
    const choices = candidates().sort((a, b) => score(b) - score(a));
    // On crowded decks an unused end of a wall carrying a drawing is
    // preferable to burying either the art or a desk behind cover.
    place: for (const shared of [false, true])
      for (const room of choices) {
        const item = fixed(plan, room, kind, shared);
        if (item) {
          add(item);
          break place;
        }
      }
  }
  let next: 'crate' | 'satchel' = bag ? 'crate' : 'satchel';
  for (const room of candidates().sort((a, b) => rank(b) - rank(a))) {
    if (selected.length >= 6 + plan.level) break;
    const item = ground(plan, room, next);
    if (item) {
      add(item);
      next = next === 'crate' ? 'satchel' : 'crate';
    }
  }
  const keys = ['desk', 'locker'].every((kind) => selected.some((store) => store.find.container === kind));
  for (const store of selected) {
    if (store.room === entry) continue;
    const cache = keys && store.find.container === 'safe' ? 'vault' : stock[store.room.role];
    store.find = { ...store.find, cache };
  }
  stored.set(plan, selected);
  return selected;
}

// Keep gallery, cover and door indices stable. Only a fixed fitting references
// a land solid. Its interactive point is in front of the solid on the same floor.
export function fitStores(plan: ExpeditionPlan, parts: FieldPart[]) {
  return shiftStores(plan).map(({ find, part }): Find => (part ? { ...find, solid: parts.push(part) - 1 } : find));
}

/** A yellow double stripe marks one false bottom in the recorder bay. Its host
 * is existing destructible cover. An intact screen never gives away a map pin. */
export function cacheCover(plan: ExpeditionPlan): number {
  const room = plan.rooms.find((r) => r.role === 'box');
  if (!room) return -1;
  const candidates = room.cover
    .map((c, i) => ({ c, i }))
    .filter(
      ({ c }) =>
        !c.pier &&
        (c.kind === 'bank' || c.kind === 'crate' || c.kind === 'rack') &&
        plan.finds.every((f) => distance(f, c) > 4.4) &&
        Math.abs(elevation(plan, c.z) - elevation(plan, room.z)) < 0.001,
    );
  return shuffled(candidates, random(plan.seed ^ 0x765ac1))[0]?.i ?? -1;
}
