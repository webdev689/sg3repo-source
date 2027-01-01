// A flight can share unlocked supplies between its own vessels. No human wallet participates.
import { spareCargo, takeCargo } from '../../shared/crew/cargo.ts';
import { priceOf } from '../../shared/crew/market.ts';
import { stow } from '../../shared/crew/storage.ts';
import { addCurrency } from '../../shared/loot.ts';
import type { Campaign } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { rating } from './commandTemper.ts';

const accounts = {
  asked: 'I asked ~ to fly with us.',
  joined: 'I signed on with ~.',
  declined: 'I turned down an invitation from ~.',
  welcomed: 'I made room for ~ in the flight.',
  succeeded: 'I took command after ~.',
  elected: 'Our flight chose ~ to lead.',
  left: 'I left the flight I shared with ~.',
  led: 'I led a successful drop with ~.',
  setback: 'I led a failed drop with ~.',
  followed: 'I followed ~ on a successful drop.',
  retreated: 'I flew under ~ on a failed drop.',
  trained: 'I coached a recruit from ~’s crew.',
  studied: 'My crew picked up a drill from ~.',
  helped: 'I shared spare supplies with ~.',
  received: '~ covered my supply shortage.',
  sold: 'I sold field supplies to ~.',
  bought: 'I bought field supplies from ~.',
  objected: 'I challenged a risky plan from ~.',
  settled: '~ and I agreed to change our approach.',
};

type Event = keyof typeof accounts;
export interface CampaignBook {
  leadership: number;
  stock: number;
  partners: number[];
  log: [at: number, event: Event, other: number][];
  leader?: number;
  since?: number;
  active?: number;
  mentor?: number;
  protege?: number;
  invitation?: [from: number, at: number];
  last?: [at: number, region: string, won: boolean, lead: number, size: number, level: number];
}

function freshBook(record: RecordOfService): CampaignBook {
  return {
    leadership: Math.min(65, 25 + Math.floor(record.wins / 4)),
    stock: 0,
    partners: [],
    log: [],
  };
}

export function ledger(record: RecordOfService): CampaignBook {
  return (record.campaign ??= freshBook(record));
}

export function remember(book: CampaignBook, hour: number, event: Event, other: number) {
  const duplicate = book.log.findIndex((entry) => entry[1] === event && entry[2] === other);
  if (duplicate >= 0) book.log.splice(duplicate, 1);
  book.log.unshift([hour, event, other]);
  if (book.log.length > 6) book.log.pop();
}

// Consider direct experience before hearsay. A report of another crew's loss never becomes a personal defeat.
export function policy(record: RecordOfService, hour: number) {
  const person = record.temper!;
  const fear = person.field?.fear ?? 0;
  const last = record.campaign?.last;
  let result = last && last[0] <= hour && hour - last[0] <= 72 ? (last[2] ? 1 : -1) : 0;
  let recent = result && last ? last[0] : -Infinity;
  let site = result && last ? last[1].split('/')[0] : undefined;
  let dispute = false;
  for (const event of person.stories) {
    if (hour - event.at > 72 || event.at > hour) continue;
    if (
      event.kind === 'argued' &&
      !person.stories.some(
        (story) =>
          story.id === event.id &&
          story.at >= event.at &&
          story.at <= hour &&
          // Older watches filed a completed truce under its radio subject.
          (story.kind === 'reconciled' || (story.kind === 'radio' && story.topic === 'truce')),
      )
    )
      dispute = true;
    if (event.at <= recent || (event.kind !== 'won' && event.kind !== 'lost')) continue;
    result = event.kind === 'won' ? 1 : -1;
    recent = event.at;
    site = event.site;
  }
  // An active flight may see a new result every few hours. Let it dictate the next
  // watch, then retain the memory of the site while personal goals take over again.
  const linger = result < 0 ? 100 - person.nerve + fear : person.drive;
  const reacting = hour - recent <= 1 + Math.floor(linger / 40);
  const setback = result < 0 && reacting;
  const pressing = result > 0 && reacting;
  const cautious = setback || fear >= 65 || person.goal === 'Regroup';
  const shortage = person.goal === 'Upgrade kit' && (record.kit < 4 || record.modules < 9);
  const reserve = (cautious ? 320 : pressing ? 80 : 150) + (dispute ? 60 : 0) + Math.floor(fear / 2);
  const [strategy, rationale] = cautious
    ? ['Cover the retreat', setback ? 'Our last joint drop went badly.' : 'I want a clear route back.']
    : pressing
      ? ['Press the advantage', 'Our last joint drop worked out.']
      : person.goal === 'Train the crew'
        ? ['Train the crew', 'My recruits need time in the field.']
        : shortage
          ? ['Guard the supply line', 'I need another upgrade.']
          : person.goal === 'Hold the line'
            ? ['Hold the line', 'Our own fronts come first.']
            : ['Scout the route', dispute ? 'We disagreed about the route.' : 'I want a look at the approach.'];
  const danger = cautious ? -1 : pressing && !dispute ? 1 : 0;
  return {
    strategy,
    rationale,
    reserve,
    danger,
    site,
    result,
    tempo: danger * 8 - (dispute ? 5 : 0),
    defensive: cautious || person.goal === 'Hold the line',
    stock: cautious ? 3 : pressing ? 1 : 2,
  };
}

export function siteWeight(plan: ReturnType<typeof policy>, region: string) {
  return plan.site && region.startsWith(plan.site + '/') ? plan.result * 36 : 0;
}

const tradePrice = priceOf({ kind: 'material', id: 'material', name: 'Materials' });

// A donor keeps the last package. Both sides must be on this flight, which the caller verifies.
export function supply(records: RecordOfService[], donor: number, buyer: number, hour: number) {
  const source = records[donor]!;
  const target = records[buyer]!;
  const giving = ledger(source);
  const receiving = ledger(target);
  if (donor === buyer || giving.stock <= 1 || receiving.stock !== 0) return false;
  const relation = source.temper!.peers.find((peer) => peer.id === buyer);
  if ((relation?.resentment ?? 0) >= 25 || (relation?.trust ?? 50) < 40) return false;
  const receiver = target.temper!.peers.find((peer) => peer.id === donor);
  if ((receiver?.resentment ?? 0) >= 25 || (receiver?.trust ?? 50) < 40) return false;
  const from = source.hold?.crew;
  const to = target.hold?.crew;
  if (!from || !to || spareCargo(from, 'material') <= 1 || spareCargo(to, 'material') !== 0) return false;
  // A projection can predate a purchase. A trade uses the actual wallets and
  // must leave the buyer's reserve intact and the seller able to accept payment.
  const gift = to.credits - policy(target, hour).reserve < tradePrice;
  if (gift && giving.protege !== buyer && (relation?.trust ?? 50) + source.temper!.loyalty < 108) return false;
  if (!gift && from.credits > Number.MAX_SAFE_INTEGER - tradePrice) return false;
  const payment = addCurrency(from.credits, gift ? 0 : tradePrice);
  stow(to, { item: 'material', count: 1, tier: 0 });
  takeCargo(from, 'material', 0, 1);
  giving.stock = Math.min(3, spareCargo(from, 'material'));
  receiving.stock = 1;
  if (gift) source.temper!.reputation = rating(source.temper!.reputation + 2);
  else {
    from.credits = payment;
    to.credits -= tradePrice;
  }
  source.bank = from.credits;
  target.bank = to.credits;
  remember(giving, hour, gift ? 'helped' : 'sold', buyer);
  remember(receiving, hour, gift ? 'received' : 'bought', donor);
  return true;
}

export function campaign(
  index: number,
  record: RecordOfService,
  hour: number,
  nameOf: (id: number) => string,
): Campaign {
  // Viewing an unflown pilot must never open a supply account.
  const book = record.campaign ?? freshBook(record);
  const plan = policy(record, hour);
  const leader = book.leader;
  const standing =
    leader === undefined
      ? 'Independent'
      : leader === index
        ? 'Flight leader'
        : book.mentor !== undefined
          ? 'Trainee'
          : book.protege !== undefined
            ? 'Mentor'
            : 'Wingmate';
  const economy =
    record.bank < plan.reserve
      ? 'Saving for a refit'
      : book.stock < plan.stock
        ? 'Buying field supplies'
        : record.kit < 4
          ? 'Upgrading kit'
          : record.modules < 9
            ? 'Saving for modules'
            : 'Keeping a reserve';
  return {
    leadership: book.leadership,
    standing,
    economy,
    strategy: plan.strategy,
    rationale: plan.rationale,
    ...(leader !== undefined && { circle: nameOf(leader) }),
    ...(book.mentor !== undefined && { mentor: nameOf(book.mentor) }),
    ...(book.protege !== undefined && { protege: nameOf(book.protege) }),
    neighbors: book.partners.map(nameOf),
    history: book.log.map(([, event, id]) => accounts[event].replace('~', nameOf(id))),
  };
}
