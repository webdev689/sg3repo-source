// Only the authenticated handle and an untrusted action enter here. No client-supplied
// rewards, mission outcomes, role, day, or balance. Validate before changing state.
import { capacity, charterCost, destinations, planetName, slot } from './catalog.ts';
import { badge, found, houseOf, invitation, join, leave, officer, recall, transfer } from './crew.ts';
import { activeInvite, canReach, check, has, remember, tally, type House, type Registry } from './state.ts';
import { buy, commission, equip, furnish, give, pledge, refit } from './yard.ts';
import type { Member, UnionAction } from './types.ts';

export { createRegistry, register, type Registry } from './state.ts';
export { erase } from './crew.ts';
export { report } from './report.ts';
export { view } from './view.ts';

function relations(state: Registry, house: House, other: House, type: 'ally' | 'rival' | 'truce') {
  check(house !== other, 'Pick another Union.');
  if (type === 'ally') {
    check(!house.allies.includes(other.tag) && !house.rivals.includes(other.tag), 'Check existing treaty or rivalry.');
    if (!house.requests.includes(other.tag)) {
      check(!other.requests.includes(house.tag), 'Already requested.');
      other.requests.push(house.tag);
      remember(state, other, house.name + ' proposed an alliance.');
      tally(state, 'proposals');
      return;
    }
  }
  // Each of these leaves a lasting line in the other Union's log, so it has to change something.
  if (type === 'rival') check(!house.rivals.includes(other.tag), 'Already rivals.');
  if (type === 'truce')
    check(
      [...house.allies, ...house.rivals, ...house.requests].includes(other.tag) || other.requests.includes(house.tag),
      'Already on neutral terms.',
    );
  for (const [one, two] of [
    [house, other],
    [other, house],
  ] as const) {
    for (const key of ['requests', 'rivals', 'allies'] as const) one[key] = one[key].filter((tag) => tag !== two.tag);
    if (type === 'ally') one.allies.push(two.tag);
    else {
      if (type === 'rival') one.rivals.push(two.tag);
      for (const id of one.ids) {
        const member = state.members[id]!;
        if (member.aboard === two.tag) member.aboard = '';
      }
    }
    const note =
      type === 'ally'
        ? 'Signed an alliance with '
        : type === 'rival'
          ? 'Declared a rivalry with '
          : 'Returned to neutral terms with ';
    remember(state, one, note + two.name + '.', true);
  }
  tally(state, 'pacts.' + type);
}

function perform(state: Registry, member: Member, action: UnionAction): number {
  // Only pre-membership and personal commands are handled before houseOf.
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
  switch (action.type) {
    case 'apply':
      check(!member.tag && !member.approved, 'Already chartered or approved.');
      check(member.credits >= charterCost, 'Insufficient Credits for a charter.');
      member.credits -= charterCost;
      member.approved = true;
      tally(state, 'charter', charterCost);
      return charterCost;
    case 'found':
      found(state, member, action.name, action.tag, action.sigil);
      return 0;
    case 'recruitment':
      check(typeof action.open === 'boolean', 'Choose a recruitment preference.');
      member.open = action.open;
      if (!member.open) member.invites = [];
      return 0;
    case 'exit':
      member.aboard = '';
      return 0;
    case 'accept':
    case 'decline':
    case 'request': {
      const other = has(state.unions, action.tag);
      check(other && member.tag !== other.tag, 'Choose another Union.');
      if (action.type === 'request') {
        check(
          !member.tag &&
            other.size < capacity &&
            other.applications.length < capacity &&
            !other.applications.includes(member.id) &&
            canReach(member, state.members[other.leader]!) &&
            Object.values(state.unions).filter((row) => row.applications.includes(member.id)).length < 4,
          'Applications unavailable.',
        );
        other.applications.push(member.id);
        return 0;
      }
      check(activeInvite(state, member, other.tag), 'Invitation unavailable.');
      if (action.type === 'accept') {
        check(
          member.rank === 'Member' && other.size < capacity,
          'Only ordinary members can transfer into an open place.',
        );
        if (member.tag) leave(state, houseOf(state, member), member);
        join(state, other, member);
      } else {
        member.invites = member.invites.filter((row) => row.tag !== other.tag);
        member.refused.push(other.tag);
      }
      return 0;
    }
    case 'dress':
      check(
        member.owned.starfarer &&
          Number.isSafeInteger(action.serial) &&
          action.serial >= 0 &&
          slot(action.headgear, 4) &&
          typeof action.outfit === 'boolean',
        'Choose an owned uniform and approved headgear.',
      );
      check(
        !member.dress || has(member.dress, String(action.serial)) || Object.keys(member.dress).length < 128,
        'Crew wardrobe full.',
      );
      member.dress ??= {};
      member.dress[action.serial] = { headgear: action.headgear, outfit: action.outfit };
      return 0;
    case 'equip':
      equip(member, action.item);
      return 0;
  }
  const house = houseOf(state, member);
  switch (action.type) {
    case 'invite':
    case 'admit':
    case 'reject':
    case 'promote':
    case 'demote':
    case 'transfer':
    case 'remove': {
      officer(member);
      const target = has(state.members, action.id);
      check(target && member.id !== target.id, 'Choose another commander.');
      if (action.type === 'invite') {
        invitation(state, house, member, target);
        break;
      }
      if (action.type === 'admit' || action.type === 'reject') {
        check(house.applications.includes(target.id), 'Application unavailable.');
        if (action.type === 'admit') {
          check(canReach(member, target), 'Application blocked.');
          join(state, house, target);
        } else house.applications = house.applications.filter((key) => key !== target.id);
        break;
      }
      check(member.rank === 'Leader' && target.tag === member.tag, 'The leader must choose a fellow member.');
      if (action.type === 'transfer') transfer(state, house, target, 'by appointment');
      else if (action.type === 'remove') leave(state, house, target);
      else {
        const promote = action.type === 'promote';
        check(target.rank === (promote ? 'Member' : 'Officer'), 'That office has already changed.');
        if (!promote) recall(state, target);
        target.rank = promote ? 'Officer' : 'Member';
        const order = promote
          ? ' appointed ' + target.name + ' as Officer.'
          : ' returned ' + target.name + ' to member rank.';
        remember(state, house, member.name + order);
      }
      break;
    }
    case 'leave':
      leave(state, house, member);
      break;
    case 'ally':
    case 'rival':
    case 'truce': {
      officer(member);
      const other = has(state.unions, action.tag);
      check(other, 'Choose an existing Union.');
      relations(state, house, other, action.type);
      break;
    }
    case 'visit': {
      const host = has(state.unions, action.tag);
      check(
        host?.ship && house.allies.includes(host.tag) && host.allies.includes(house.tag),
        'A visit requires an allied frigate.',
      );
      member.aboard = host.tag;
      remember(state, host, member.name + ' visited from ' + house.name + '.');
      break;
    }
    case 'sigil':
      officer(member);
      house.sigil = badge(action.sigil);
      remember(state, house, member.name + ' raised a new sigil.', true);
      break;
    case 'board':
      check(house.ship, 'The Union needs a frigate.');
      member.aboard = house.tag;
      break;
    case 'home':
    case 'jump':
    case 'rally': {
      officer(member);
      check(destinations.includes(action.planet), 'Pick a travel destination.');
      if (action.type === 'home') {
        house.home = action.planet;
        remember(state, house, member.name + ' named ' + planetName(action.planet) + ' home port.', true);
      } else if (action.type === 'rally') {
        house.goal = action.planet;
        house.until = state.day + 3;
        remember(state, house, member.name + ' called a rally on ' + planetName(house.goal) + '.');
        for (const tag of house.allies)
          remember(state, state.unions[tag]!, house.name + ' requested assistance on ' + planetName(house.goal) + '.');
      } else {
        check(house.ship && member.aboard === member.tag, 'Use the map aboard your frigate.');
        check(house.planet !== action.planet, 'Already in orbit.');
        house.ship.planet = action.planet;
        house.planet = action.planet;
        remember(state, house, member.name + ' charted a course to ' + planetName(house.planet) + '.');
      }
      break;
    }
    case 'purchase':
      buy(state, member, action.item);
      break;
    case 'donate':
      give(state, house, member, action.kind);
      break;
    case 'pledge':
      return pledge(state, house, member, action.credits);
    case 'frigate':
    case 'upgrade':
      commission(state, house, member, action.type === 'upgrade');
      break;
    case 'furnish':
      furnish(state, house, member, action);
      break;
    case 'place':
    case 'move':
    case 'store':
    case 'style':
    case 'undo':
      refit(state, house, member, action);
      break;
    default:
      throw Error('Unknown Union action.');
  }
  return 0;
}
export function act(state: Registry, id: string, raw: unknown): number {
  const member = has(state.members, id);
  check(member && raw && typeof raw === 'object' && !Array.isArray(raw), 'Invalid commander or action.');
  const action = raw as UnionAction;
  const debit = perform(state, member, action);
  tally(state, (member.ai ? 'ai.' : 'human.') + action.type);
  return debit;
}
