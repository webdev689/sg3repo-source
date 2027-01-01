// Store, move, place and undo are exact inverses on the shared stock and the deck.
// Each item first crosses the boundary from a personal purchase to a permanent gift.
import {
  fittings,
  frigateCost,
  gear,
  guns,
  planetName,
  slot,
  stock,
  tints,
  upgradeCost,
  validPlacement,
} from './catalog.ts';
import { check, remember, tally, type House, type Registry } from './state.ts';
import { officer } from './crew.ts';
import { layoutOf, roomQuote } from './plans.ts';
import type { Gear, Item, Member, Placement, Prop, UnionAction } from './types.ts';

export function buy(state: Registry, member: Member, item: Item) {
  const offer = stock(state.day).find((row) => row.item === item);
  check(offer, 'Not in today’s stock.');
  check(member.writs >= offer.cost, 'Earn more personal Writs.');
  const held = member.owned[item] ?? 0;
  check(!held || !gear.includes(item as Gear), 'Already owned.');
  member.owned[item] = held + 1;
  member.writs -= offer.cost;
  member.spent += offer.cost;
  tally(state, 'spent', offer.cost);
  tally(state, 'bought.' + item);
}
export function equip(member: Member, item: Gear) {
  check(gear.includes(item) && member.owned[item], 'Buy that item first.');
  if (member.equipped.includes(item)) {
    member.equipped = member.equipped.filter((key) => key !== item);
    return;
  }
  if (guns.includes(item)) member.equipped = member.equipped.filter((key) => !guns.includes(key));
  member.equipped.push(item);
}
export function give(state: Registry, house: House, member: Member, kind: Prop, plan = false) {
  check(house.ship && fittings.includes(kind) && member.owned[kind], 'Choose an owned prop for an existing frigate.');
  member.owned[kind]--;
  house.stock[kind] = (house.stock[kind] ?? 0) + 1;
  if (!plan) remember(state, house, member.name + ' gave a ' + kind + ' to the crew.');
  tally(state, 'propsDonated');
}
export function remaining(house: House) {
  return (house.ship ? upgradeCost(house.ship.level) : frigateCost) - house.fund;
}
export function pledge(state: Registry, house: House, member: Member, credits: number) {
  check(
    Number.isSafeInteger(credits) && credits > 0 && credits <= remaining(house) && credits <= member.credits,
    'Check balance and remaining project cost.',
  );
  member.credits -= credits;
  house.fund += credits;
  member.donated += credits;
  tally(state, 'pledged', credits);
  tally(state, 'pledges');
  remember(
    state,
    house,
    `${member.name} pledged ${credits.toLocaleString('en-US')} ${credits === 1 ? 'Credit' : 'Credits'} toward the ${house.ship ? 'refit' : 'frigate'}.`,
  );
  return credits;
}
export function commission(state: Registry, house: House, member: Member, upgrade: boolean) {
  officer(member);
  check(
    !!house.ship === upgrade && remaining(house) === 0 && house.fund > 0,
    'The shipyard project must be fully funded.',
  );
  if (house.ship) {
    house.ship.level++;
    remember(state, house, member.name + ' upgraded the frigate to tier ' + house.ship.level + '.', true);
    tally(state, 'upgrades');
  } else {
    house.planet = house.home;
    house.ship = {
      foundry: house.foundry,
      planet: house.planet,
      level: 1,
      paint: house.sigil.tint,
      light: 2,
      props: [],
    };
    remember(
      state,
      house,
      member.name + ' commissioned a ' + house.foundry + ' frigate above ' + planetName(house.planet) + '.',
      true,
    );
    tally(state, 'ships');
  }
  tally(state, 'yard', house.fund);
  house.fund = 0;
}
type Layout = Extract<UnionAction, { x: number } | { type: 'store' } | { type: 'style' }> | { type: 'undo' };
export function refit(state: Registry, house: House, member: Member, action: Layout, plan = false) {
  const ship = house.ship;
  check(ship && member.aboard === house.tag, 'Board your own frigate to edit it.');
  if (action.type === 'style') {
    officer(member);
    check(slot(action.paint, tints.length) && slot(action.light, tints.length), 'Select approved colors.');
    ship.paint = action.paint;
    ship.light = action.light;
    remember(state, house, member.name + ' changed the livery and cabin lighting.');
    return;
  }
  let before: Placement | null = null,
    after: Placement | null = null;
  if (action.type === 'undo') {
    const last = house.edits.at(-1);
    check(last && (last.by === member.id || member.rank !== 'Member'), 'Only the last editor or an officer can undo.');
    if (last.plan) {
      // Undo the placement as one action. The permanent gift stays in stores.
      for (const id of last.plan) refit(state, house, member, { type: 'store', id }, true);
      house.edits.pop();
      remember(state, house, member.name + ' returned the room plan’s fittings to Union stores.');
      return;
    }
    before = last.after;
    after = last.before;
  } else {
    if (action.type !== 'place') {
      before = ship.props.find((prop) => prop.id === action.id) ?? null;
      check(before, 'Select an existing prop.');
    }
    if (action.type !== 'store') {
      const { x, z, turn } = action;
      check(validPlacement(ship, x, z, turn, before?.id), 'Select an open tile outside the walkways.');
      const kind = action.type === 'place' ? action.kind : before!.kind;
      check(fittings.includes(kind), 'Choose an approved prop.');
      after = { id: before?.id ?? house.next, kind, x, z, turn, by: member.id };
    }
  }
  if (after && !before) {
    check(house.stock[after.kind], 'Donate that item to the Union first.');
    house.stock[after.kind]--;
    if (action.type === 'place') house.next++;
  }
  if (before && !after) house.stock[before.kind] = (house.stock[before.kind] ?? 0) + 1;
  if (before) ship.props = ship.props.filter((row) => row.id !== before.id);
  if (after) ship.props.push(after);
  if (plan) return;
  if (action.type === 'undo') house.edits.pop();
  else {
    house.edits.push({ before, after, by: member.id });
    if (house.edits.length > 24) house.edits.shift();
  }
  const piece = after ?? before!;
  const verb = { undo: 'undid the edit to', store: 'stored', place: 'placed', move: 'moved' }[action.type];
  remember(state, house, member.name + ' ' + verb + ' the ' + piece.kind + ' at ' + piece.x + ', ' + piece.z + '.');
}

// Resolve every piece before touching a balance. An accepted order uses the
// normal vendor, gift and placement rules in one account transaction.
export function furnish(
  state: Registry,
  house: House,
  member: Member,
  action: Extract<UnionAction, { type: 'furnish' }>,
) {
  const ship = house.ship;
  check(ship && member.aboard === house.tag, 'Board your own frigate to furnish it.');
  check(!ship.props.length, 'Store existing fittings before applying a plan.');
  const { plan } = action;
  const { cost, donating } = roomQuote(plan, state.day, member, house);
  check(cost === action.cost && donating === action.donating, 'Review the new cost and donation before confirming.');
  check(member.writs >= cost, 'Earn more personal Writs.');
  const layout = layoutOf(plan);
  const occupied = new Set<string>();
  for (const [, x, z, turn] of layout) {
    const tile = x + ',' + z;
    check(!occupied.has(tile) && validPlacement(ship, x, z, turn), 'Invalid room plan.');
    occupied.add(tile);
  }
  for (const [kind, x, z, turn] of layout) {
    if (!house.stock[kind]) {
      if (!member.owned[kind]) buy(state, member, kind);
      give(state, house, member, kind, true);
    }
    refit(state, house, member, { type: 'place', kind, x, z, turn }, true);
  }
  house.edits.push({ by: member.id, before: null, after: null, plan: ship.props.map((piece) => piece.id) });
  if (house.edits.length > 24) house.edits.shift();
  const gift = donating ? ' and donated ' + donating + (donating === 1 ? ' piece' : ' pieces') : '';
  remember(state, house, member.name + ' installed ' + plan + gift + '.');
}
