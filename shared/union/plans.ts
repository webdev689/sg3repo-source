// The quartermaster and the account service price the same set of editable
// fittings. Only the name and the displayed totals cross the wire.
import { stock } from './catalog.ts';
import { check, has } from './state.ts';
import type { Member, Prop, RoomPlan, Union } from './types.ts';

export const roomPlans = ['Fireside', 'Stargazer', 'Council'] as const;
const layouts: Record<RoomPlan, [Prop, number, number, number][]> = {
  Fireside: [
    ['sofa', -2, -1, 0],
    ['sofa', -3, -2, 1],
    ['table', -2, -2, 0],
    ['rug', -1, -2, 1],
    ['lamp', -3, -1, 0],
    ['plant', -1, -1, 0],
    ['shelf', -3, -3, 1],
    ['banner', -2, -4, 2],
    ['plant', -1, -4, 0],
    ['trophy', -3, -4, 2],
    ['bench', -4, -3, 0],
    ['sofa', 2, -1, 0],
    ['sofa', 3, -1, 0],
    ['lamp', 1, -1, 0],
    ['plant', 4, -1, 0],
    ['plant', 3, -4, 0],
    ['rug', 3, -2, 0],
    ['table', 2, -2, 0],
    ['bench', 3, -3, 2],
    ['shelf', 4, -2, 3],
    ['lamp', 4, -3, 0],
    ['banner', 4, -4, 2],
    ['trophy', 2, -3, 2],
    ['shelf', -2, 2, 2],
    ['lamp', -3, 2, 0],
    ['table', 2, 3, 2],
    ['plant', 3, 3, 0],
    ['sofa', 2, 4, 0],
    ['banner', -4, 2, 1],
    ['lamp', 1, 3, 0],
  ],
  Stargazer: [
    ['sofa', -2, -2, 0],
    ['sofa', -1, -2, 0],
    ['table', -2, -3, 0],
    ['lamp', -3, -2, 0],
    ['rug', -1, -3, 0],
    ['plant', -4, -4, 0],
    ['bench', 2, -3, 0],
    ['lamp', 3, -3, 0],
    ['banner', 4, -4, 2],
    ['plant', 1, -3, 0],
    ['trophy', 3, -1, 2],
  ],
  Council: [
    ['table', 2, -2, 0],
    ['table', 3, -2, 0],
    ['bench', 2, -3, 2],
    ['bench', 3, -3, 2],
    ['sofa', 2, -1, 0],
    ['sofa', 3, -1, 0],
    ['lamp', 1, -2, 0],
    ['lamp', 4, -2, 0],
    ['banner', 2, -4, 2],
    ['banner', 3, -4, 2],
    ['shelf', -3, -2, 1],
    ['trophy', -2, -2, 0],
    ['rug', -1, -2, 0],
    ['partition', -3, -1, 2],
    ['plant', -1, -1, 0],
  ],
};

export function layoutOf(plan: RoomPlan) {
  const layout = has(layouts, plan);
  check(layout, 'Choose a room plan from the Unionmaster.');
  return layout;
}
export function roomQuote(plan: RoomPlan, day: number, member: Pick<Member, 'owned'>, union: Pick<Union, 'stock'>) {
  const layout = layoutOf(plan);
  const stores = { ...union.stock },
    locker = { ...member.owned };
  const offers = stock(day);
  let cost = 0,
    donating = 0,
    buying = 0;
  for (const [kind] of layout) {
    if (stores[kind]) {
      stores[kind]--;
      continue;
    }
    donating++;
    if (locker[kind]) locker[kind]--;
    else {
      const offer = offers.find((row) => row.item === kind);
      check(offer, 'A piece is missing from the Unionmaster’s stock.');
      cost += offer.cost;
      buying++;
    }
  }
  return { pieces: layout.length, cost, donating, buying };
}
