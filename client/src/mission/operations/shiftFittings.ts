// The wall fitting and the runner are part of the static room. Its search lamp,
// latch and contents belong to each soldier's live view in scene/finds.
import type { ExpeditionState } from '../../rules/operation.ts';
import { travel } from './searchMotion.ts';
import type { G } from '../render/g.ts';
import type { FieldPart } from './fieldDamage.ts';
import type { Solid } from './breakable.ts';
import { colony } from './colony.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { dressRoom, furnishing } from './furnishings.ts';
import type { Fixture, Room as Interior } from './interiors.ts';
import { shiftStores } from './shiftStorage.ts';
import { elevation } from './shiftStrata.ts';
import { siteKit } from './siteKit.ts';

export function storeFittings(g: G, room: Room, plan: ExpeditionPlan) {
  for (const { room: host, part } of shiftStores(plan)) {
    if (host === room && part?.storage) paint(g, room, plan, part, part.storage);
  }
}

export function movingFittings(g: G, room: Room, plan: ExpeditionPlan, state: ExpeditionState, steady: boolean) {
  for (const { room: host, part, find } of shiftStores(plan)) {
    if (host !== room || !part?.storage) continue;
    const { storage } = part;
    const index = state.finds?.findIndex(
      (row) => row.container === storage && Math.abs(row.x - find.x) < 0.003 && Math.abs(row.z - find.z) < 0.003,
    );
    const item = state.finds?.[index];
    const held = item?.target && state.use?.does === 'take' ? state.use.held / state.use.seconds : 0;
    const open = travel(item, held, state.cargo?.index === index, steady);
    const empty = typeof item?.taken === 'number';
    const draw = () => paint(g, room, plan, part, storage, { open, empty });
    // A held search is the only continuously moving front. All four stable poses reuse the batch.
    if (held > 0 && !steady) draw();
    else
      g.cache(
        'shift/front/' + room.id,
        draw,
        [plan.seed, plan.province.id, plan.at, part.x, part.z, storage, open, empty].join('/'),
      );
  }
}

function paint(
  g: G,
  room: Room,
  plan: ExpeditionPlan,
  part: FieldPart,
  storage: Fixture,
  front?: { open: number; empty: boolean },
) {
  const { x, y, z, w, h, d, yaw, storey = 0 } = part;
  // The field stores the centre in world metres. onDeck adds the deck rise,
  // and a site frame measures its turn in the opposite direction to a solid.
  const base = y - h / 2 - elevation(plan, z);
  const seed = plan.seed ^ Math.imul(room.id + 1, 0x2768be9d);
  const kit = colony(siteKit(g, x, base, z, -yaw, seed), plan.province.terrain);
  const solid: Solid = [0, 0, w, d, 0, h];
  solid.storage = storage;
  const across = Math.abs(Math.sin(yaw)) > 0.5;
  const local: Interior = {
    seed,
    w: across ? room.d : room.w,
    d: across ? room.w : room.d,
    height: room.h,
    z: (room.x - x) * Math.sin(yaw) + (room.z - z) * Math.cos(yaw),
    door: 0,
    dock: false,
    use: storage === 'desk' ? 'office' : room.role === 'berths' ? 'home' : plan.site === 'cave' ? 'plant' : 'freight',
    fittings: [{ solid, type: storage }],
  };
  if (!front) dressRoom(kit, local, storey, false);
  furnishing(kit, storage, solid, local, storey, false, front ?? 'frame');
}
