// All orders are chosen on the server from the crew's own current board. Daily offers, quotas, standing,
// currencies, registered serials and storage are the same ones the Court checks for a human commander.
import { isSupplyKind, gearLimit } from '../../shared/cargo.ts';
import { isPart, isScrap, resale, spareCargo, vessel, type Material } from '../../shared/crew/cargo.ts';
import { crateKey, requests } from '../../shared/crew/factionDesk.ts';
import { assignGear } from '../../shared/crew/gearDesk.ts';
import { currencyOf, marketKey } from '../../shared/crew/market.ts';
import { visitMarket, type MarketBoard, type MarketOffer, type MarketOrder } from '../../shared/crew/marketDesk.ts';
import { gunRecord } from '../../shared/crew/marketWeapon.ts';
import { isMelee } from '../../shared/crew/melee.ts';
import { factions } from '../../shared/crew/portrait.ts';
import { isProtection, protectionSlot } from '../../shared/crew/protection.ts';
import { reservedGear, type Roster } from '../../shared/crew/recruitRoster.ts';
import { serviceThresholds } from '../../shared/crew/serviceRank.ts';
import { modifyGear, upgradePlan } from '../../shared/crew/workshop.ts';
import {
  betterPart,
  equipCrew,
  grenadeChoice,
  gunScore,
  improveCrew,
  readyCrew,
  utilityChoice,
  wornScore,
  type Preferences,
  type Role,
} from './commandOutfit.ts';

export { equipCrew };

// Trade only unassigned items on a live bid. Reserve requested goods, a backup gun and spare parts.
// A sealed crate or locked stack cannot double as payment.
function offerSurplus(board: MarketBoard, crowded: boolean): MarketOrder | undefined {
  let spare = 0;
  const weapons = board.items.filter(({ item }) => item.kind === 'sale' && item.id === 'weapon').length;
  let cheapest: MarketOffer | undefined;
  for (const offer of board.items) {
    const { item } = offer;
    if (item.kind !== 'sale') continue;
    if (item.id === 'weapon' || isMelee(item.id) || isProtection(item.id)) {
      spare++;
      if (item.id === 'weapon' && weapons === 1) continue;
      if (!cheapest || offerScore(offer) < offerScore(cheapest)) cheapest = offer;
      continue;
    }
    if (crowded || board.needed?.[item.id]) continue;
    const keep = isPart(item.id) ? 2 : resale(item.id) ? 1 : Infinity;
    if (item.count > keep) return { revision: board.revision, key: marketKey(item), quantity: item.count - keep };
  }
  if (cheapest && (crowded || spare > 4)) return { revision: board.revision, key: marketKey(cheapest.item) };
  return;
}

function offerScore(offer: MarketOffer) {
  const { item, weapon } = offer;
  return item.kind === 'sale' ? item.tier * 10 + (item.plus ?? 0) + (weapon?.level ?? 0) : Infinity;
}

function select(
  crew: Roster,
  role: Role,
  reserve: number,
  ordered: Set<string>,
  preferred?: string,
  preferences?: Preferences,
) {
  const people = readyCrew(crew, preferred);
  const primaries = people.flatMap((person) => {
    const copy = crew.guns.find((gun) => gun.id === person.weapon);
    const weapon = copy && !copy.locked && gunRecord(copy);
    return weapon ? [weapon] : [];
  });
  const floor = Math.min(...primaries.map((gun) => gunScore(role, gun)));
  const available = spareCargo(crew, 'material');
  const needed = new Set<Material>();
  for (const gun of primaries) {
    const plan = upgradePlan(gun);
    if (plan?.ready && spareCargo(crew, plan.item) < plan.cost + Number(plan.item === 'material'))
      needed.add(plan.item);
  }
  const priority = ({ item, price, owned, remaining, storageFull, held = 0, weapon }: MarketOffer) => {
    if (
      storageFull ||
      owned ||
      remaining === 0 ||
      ordered.has(item.kind) ||
      (price > 0 && price + reserve > crew.credits)
    )
      return 0;
    switch (item.kind) {
      case 'utility':
        if (item.id === utilityChoice[role]) return 98 + item.tier;
        return item.id === 'medkit' ? 70 + item.tier : 0;
      case 'throwable':
        return 71;
      case 'reserve':
        return item.id === 'case' ? 68 : 67;
      case 'grenade':
        return item.id === grenadeChoice[role] ? 75 + item.tier : 0;
      case 'weapon': {
        if (!weapon) return 0;
        const gain = gunScore(role, weapon) - floor;
        // Popularity breaks a close choice between upgrades. It never justifies
        // paying for a downgrade, going into debt or displacing an issued serial.
        const frame = weapon.variant === undefined ? 0 : 1 + (weapon.variant >> 1);
        const familiar =
          frame &&
          (preferences?.fashion === frame || preferences?.specialist === frame || preferences?.alternative === frame);
        return gain > 0 ? 79 + gain + (familiar ? 3 : 0) : 0;
      }
      case 'protection':
      case 'melee': {
        const slot = item.kind === 'protection' ? protectionSlot(item.id) : 'melee';
        const value = wornScore(role, item.id, item.tier);
        let gain = 0;
        for (const person of people) {
          const worn = crew.goods?.find((piece) => piece.where === slot + '-' + person.id);
          if (worn?.locked) continue;
          const current =
            worn && (isMelee(worn.kind) || isProtection(worn.kind))
              ? wornScore(role, worn.kind, worn.tier, worn.plus)
              : slot === 'melee'
                ? wornScore(role, 'honorblade', 0)
                : 0;
          gain = Math.max(gain, value - current);
        }
        return gain > 0 ? (slot === 'melee' ? 46 : 79) + gain : 0;
      }
      case 'part':
        return !held && primaries.some((gun) => betterPart(gun, item.id, item.tier)) ? 60 + item.tier : 0;
      case 'exchange':
        return needed.has(item.id) && held > item.amount ? 85 : 0;
      case 'material':
        if (item.id === 'material' && !available) return 96;
        if (needed.has(item.id)) return 81;
        return item.id === 'material' && available < 4 ? 36 : 0;
      case 'sale':
      case 'outfit':
      case 'glyph':
      case 'skin':
        return 0;
    }
  };
  const choose = (board: MarketBoard): MarketOrder | undefined => {
    const crowded = (board.gearCount ?? 0) >= gearLimit - 2;
    const sale = offerSurplus(board, crowded);
    if (sale && (crowded || !ordered.has('sale'))) {
      ordered.add('sale');
      return sale;
    }
    if (!people.length) return;
    let choice: MarketOffer | undefined;
    let best = 0;
    for (const offer of board.items) {
      if ((offer.level ?? 1) > (board.standing?.level ?? 1) || (offer.item.kind === 'weapon' && board.armoryFull))
        continue;
      const score = priority(offer);
      if (score > best) {
        best = score;
        choice = offer;
      }
    }
    if (choice) {
      ordered.add(choice.item.kind);
      return { revision: board.revision, key: marketKey(choice.item) };
    }
    return;
  };
  const exchange = needed.has('highGrade') || needed.has('anomalous');
  return { choose, exchange };
}

// Use the same daily requests, standing thresholds, sealed crate contents and badge XP as a player.
// Check for a real deliverable first so quiet watches never build four empty market boards.
function deliveries(crew: Roster, now: number) {
  if (!crew.faction || !crew.goods?.length) return false;
  let opened = false;
  for (const id of [crew.faction, ...factions.filter((other) => other !== crew.faction)]) {
    // A ship visits once a day. Allow both posted requests and recheck room for
    // each reward after the preceding delivery or opening changed the hold.
    for (const task of requests(crew, id, now)) {
      if (!task.done && task.held >= task.count)
        visitMarket(crew, id, now, (board) => {
          const live = board.tasks?.find((entry) => entry.key === task.key);
          if (live && !live.done && !live.blocked && live.held >= live.count)
            return { revision: board.revision, key: live.key };
          return;
        });
      if (spareCargo(crew, crateKey(id)))
        opened =
          visitMarket(crew, id, now, (board) =>
            board.crateBlocked ? undefined : { revision: board.revision, key: 'open' },
          ) || opened;
    }
  }
  if (!spareCargo(crew, 'badge')) return opened;
  visitMarket(crew, crew.faction, now, (board) => {
    const recruits = board.recipients?.filter((person) => person.points < serviceThresholds.at(-1)!);
    const learner = recruits?.sort((a, b) => a.points - b.points)[0];
    if (learner) return { revision: board.revision, key: 'badge/' + learner.id };
    return;
  });
  return opened;
}

function tidy(crew: Roster, preferred?: string) {
  const first = readyCrew(crew, preferred)[0];
  const spare = crew.guns.filter(
    (gun) =>
      gun.standard &&
      !gun.locked &&
      !gun.loan &&
      !gun.lost &&
      !crew.soldiers.some((person) => person.weapon === gun.id || person.secondary === gun.id),
  );
  if (spare.length > 1 || (spare.length && reservedGear(crew) >= gearLimit - 2)) {
    const old = spare.sort((a, b) => (gunRecord(a)?.level ?? 0) - (gunRecord(b)?.level ?? 0))[0]!;
    modifyGear(crew, { kind: 'dismantle', gun: old.id });
  }
  if (!first) return;
  const waste = crew.goods?.find(
    (item) =>
      (item.where ?? vessel) === vessel &&
      !item.locked &&
      ((isScrap(item.kind) && item.count > 1) || (isSupplyKind(item.kind) && item.count > 6)),
  );
  if (waste) assignGear(crew, { id: first.id, cargo: { action: 'dismantle', item: waste.id, from: vessel } });
}

function atelier(crew: Roster, now: number, goal?: string) {
  if (!crew.shards) return false;
  const issued = new Set(readyCrew(crew).flatMap((member) => [member.weapon, member.secondary]));
  const canFinish = crew.guns.some((gun) => issued.has(gun.id) && !gun.loan && !gun.lost && !gun.locked && !gun.skin);
  return visitMarket(crew, 'atelier', now, (board) => {
    const wanted = board.items.find(
      ({ item, price, storageFull, owned, remaining }) =>
        (goal === undefined || marketKey(item) === goal) &&
        !storageFull &&
        !owned &&
        remaining !== 0 &&
        price <= board.shards &&
        currencyOf(item) === 'shards' &&
        (item.kind !== 'skin' || (canFinish && !spareCargo(crew, item.id))),
    );
    if (wanted) return { revision: board.revision, key: marketKey(wanted.item) };
    return;
  });
}

// No need to reconstruct a bid sheet if every serial is in use and there is no loose lot to sell.
function hasSurplus(crew: Roster) {
  let pieces = 0;
  for (const copy of crew.guns) {
    if (copy.locked || copy.loan || copy.lost || copy.standard) continue;
    if (!crew.soldiers.some((person) => person.weapon === copy.id || person.secondary === copy.id)) pieces++;
  }
  for (const { kind, count, where, locked } of crew.goods ?? []) {
    if (locked || (where ?? vessel) !== vessel || isSupplyKind(kind)) continue;
    if (isMelee(kind) || isProtection(kind)) pieces++;
    else if ((isPart(kind) && count > 2) || (resale(kind) && count > 1)) return true;
  }
  return pieces > 4 || (pieces > 0 && reservedGear(crew) >= gearLimit - 2);
}

/** A bounded visit to the Court. Try owned gear first, then bid only on real improvements. */
export function provision(
  crew: Roster,
  role: Role,
  now: number,
  preferred?: string,
  reserve = 0,
  habits?: Preferences,
  cosmetic?: string,
) {
  if (!crew.faction || now < (crew.market?.lastPurchase ?? 0)) return;
  const floor = Math.max(0, reserve);
  equipCrew(crew, role, preferred, habits);
  const opened = deliveries(crew, now);
  tidy(crew, preferred);
  improveCrew(crew, floor, preferred);
  const ordered = new Set<string>();
  for (let visit = 0; visit < 3; visit++) {
    // A refinery exchange can satisfy an upgrade without spending any Credits.
    // Reassess the remaining shortage before considering another paid order.
    const { choose, exchange } = select(crew, role, floor, ordered, preferred, habits);
    if (crew.credits <= floor && !exchange && !hasSurplus(crew)) break;
    if (!visitMarket(crew, crew.faction, now, choose)) break;
  }
  const purchased = atelier(crew, now, cosmetic);
  if (
    opened ||
    purchased ||
    [...ordered].some((kind) => !['sale', 'exchange', 'material', 'throwable', 'reserve'].includes(kind))
  )
    equipCrew(crew, role, preferred, habits);
}
