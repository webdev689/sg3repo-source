// Furnishing is a use of ordinary personal inventory. Each crew finds a free
// mirrored seating plan, then lights, greenery and mementos around the seats.
import { roll } from '../crew/recruitIdentity.ts';
import { guns, stock, validPlacement } from './catalog.ts';
import { act } from './registry.ts';
import type { House, Registry } from './state.ts';
import type { Gear, Member, Prop } from './types.ts';

const seating: [Prop, number, number, number][] = [
  ['sofa', 3, -2, 2],
  ['table', 3, -3, 0],
  ['bench', 4, -3, 3],
  ['lamp', 2, -2, 0],
  ['plant', 5, -4, 0],
  ['rug', 3, -4, 1],
  ['lamp', 4, -2, 1],
  ['plant', 1, -4, 1],
  ['banner', 6, 2, 3],
  ['shelf', 6, 4, 3],
  ['trophy', 4, 4, 2],
  ['partition', 5, 3, 1],
  ['table', 3, 3, 0],
  ['bench', 2, 3, 1],
  ['bench', 4, 3, 3],
  ['lamp', 1, 4, 3],
];
function shop(state: Registry, member: Member, item: Gear | Prop) {
  const offer = stock(state.day).find((offer) => offer.item === item);
  if (!offer || member.writs < offer.cost) return false;
  act(state, member.id, { type: 'purchase', item });
  return true;
}
export function outfit(state: Registry, member: Member) {
  const priority: Gear[] = ['insignia', 'outfit', 'starfarer', guns[state.day % guns.length]!];
  const item = priority.find((key) => !member.owned[key]);
  if (item && shop(state, member, item)) act(state, member.id, { type: 'equip', item });
}
export function decorate(state: Registry, house: House, aboard: Member[]) {
  const ship = house.ship;
  if (!ship || !aboard.length) return;
  const side = roll(house.tag, 'port') < 0.5 ? -1 : 1;
  // Leave the other side available to members. AI never rearranges personal work.
  // Keep shared tables together but vary their distance to the window, aisle
  // and bulkhead independently. A cleared tile is an intentional human edit.
  const front = Number(roll(house.tag, 'window') < 0.5);
  const wall = Number(roll(house.tag, 'wall') < 0.5);
  const rear = Number(roll(house.tag, 'rear') < 0.5);
  const rotate = roll(house.tag, 'mess') < 0.5;
  const plan = seating
    .slice(0, 8 + 4 * (ship.level - 1))
    .map(([kind, x, z, turn], index): [Prop, number, number, number] => {
      if (z < 0) return [kind, x + wall, z + front, turn];
      if (index >= 12 && index <= 14 && rotate) return [kind, 3, 6 - x - rear, (turn + 1) % 4];
      return [kind, x, z - rear, turn];
    });
  const free = plan.find(
    ([, x, z, turn]) =>
      validPlacement(ship, x * side, z, turn) &&
      !house.edits.some((edit) => edit.before?.x === x * side && edit.before.z === z && !state.members[edit.by]?.ai),
  );
  if (!free) return;
  const [kind, x, z, turn] = free;
  const member = aboard.find((person) => person.owned[kind]) ?? aboard.sort((a, b) => b.writs - a.writs)[0]!;
  if (!house.stock[kind]) {
    if (!member.owned[kind] && !shop(state, member, kind)) return;
    act(state, member.id, { type: 'donate', kind });
  }
  act(state, member.id, { type: 'place', kind, x: x * side, z, turn: side === 1 ? turn : (4 - turn) % 4 });
}
