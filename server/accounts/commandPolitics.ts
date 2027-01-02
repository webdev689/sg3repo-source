// The Union on a pilot's service card is their posting in the hourly watch.
// This board has no account IDs, treasury, Company seats or human voting rights.
// Once the public register opens it holds who belongs and who leads. The moves made here then go through its own
// rules, and a Union with a player in the chair has no board.
import { POPULATION, PILOT_LIMIT } from '../../shared/commanders.ts';
import { capacity } from '../../shared/union/catalog.ts';
import { act } from '../../shared/union/registry.ts';
import { activeInvite, type House, type Registry } from '../../shared/union/state.ts';
import type { Member } from '../../shared/union/types.ts';
import { hasGround } from '../../shared/war/galaxy.ts';
import { isContest, type Front } from '../../shared/war/war.ts';
import { foundryOf, groupOf } from './commandNames.ts';
import type { RecordOfService } from './commandPopulation.ts';
import type { UnionBook } from './commandSociety.ts';
import { roll, seedOf } from './commandTemper.ts';

const day = 24;
const week = day * 7;
// A founder's original posting identifies the roster, even when they move.
export type UnionSeat = [anchor: number, since: number, dissent: number];
type Roster = Map<UnionBook, number[]>;
export interface Council {
  watch: number;
  leader: number;
  elected: number;
  rival: string;
  prestige: number;
  campaigns: number;
  accepting: number;
  reopen: number;
  recruits: number;
  departures: number;
  disputes: number;
  successions: number;
  offensives: number;
  deployments: number;
  coordinated: number;
  victories: number;
  target: string;
  opened: number;
  until: number;
  review: number;
  dissent: number;
}

const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;
const anchors = new Map<string, number>();
for (let id = 0; id < POPULATION; id++) if (!anchors.has(groupOf(id))) anchors.set(groupOf(id), id);
// A Union founded in the register has no founding wing. Its pilots keep the anchor of their own.
const anchorOf = (key: string, id: number) => anchors.get(key) ?? anchors.get(groupOf(id))!;

function seat(id: number, row: RecordOfService) {
  const value = row.membership;
  if (!Array.isArray(value) || value.length !== 3 || !value.every(whole)) return;
  if (value[0] >= POPULATION || foundryOf(value[0]) !== foundryOf(id) || value[2] > 10) return;
  return value;
}

/** Their Union's tag in the public register, empty for none. Before it opens, the Union of their posting. */
export const unionName = (id: number, row: RecordOfService) => row.union ?? groupOf(seat(id, row)?.[0] ?? id);

function charter(leader: number, hour: number): Council {
  return {
    watch: hour,
    leader,
    elected: hour,
    rival: '',
    prestige: 0,
    campaigns: 0,
    accepting: 0,
    reopen: 0,
    recruits: 0,
    departures: 0,
    disputes: 0,
    successions: 0,
    offensives: 0,
    deployments: 0,
    coordinated: 0,
    victories: 0,
    target: '',
    opened: 0,
    until: 0,
    // Never in its first hour: one played again after a lost checkpoint must send out nobody new.
    review: hour + Math.max(1, roll(seedOf(leader)) % 18),
    dissent: 0,
  };
}

const fields = Object.keys(charter(0, 0)).filter((key) => key !== 'rival' && key !== 'target');
export function soundBoard(board: Council) {
  return (
    !!board &&
    fields.every((key) => whole(board[key as Exclude<keyof Council, 'target' | 'rival'>])) &&
    board.leader < PILOT_LIMIT &&
    board.elected <= board.watch &&
    (board.target === '' || (typeof board.target === 'string' && hasGround(board.target))) &&
    (board.rival === '' || anchors.has(board.rival) || /^[A-Z]{4}$/.test(board.rival))
  );
}

function merit(row: RecordOfService) {
  const person = row.temper!;
  const history = Math.min(20, Math.floor(row.wins / 8));
  const regard = person.peers.reduce((sum, peer) => sum + Math.sign(peer.trust - 55) - Math.sign(peer.resentment), 0);
  const standing = Math.floor((person.loyalty + person.reputation * 2 + person.warmth) / 6);
  return history + regard + standing + Math.round((row.campaign?.leadership ?? 0) / 3) - row.losses * 3;
}

// An incumbent has to defend their record every week. Disagreements cost
// support, while a long absence or retirement opens the post immediately.
// The chair is whoever the public register has leading, where there is one.
function elect(records: RecordOfService[], ids: number[], book: UnionBook, hour: number, chair?: number) {
  const board = book.council;
  const present = ids.filter((id) => records[id]!.retired === undefined);
  if (!present.length) return;
  const best = (options: number[], incumbent?: Council) => {
    const score = (id: number) => {
      const support = incumbent?.leader === id ? Math.max(0, 6 - incumbent.dissent) : 0;
      return merit(records[id]!) + support;
    };
    return options.reduce((a, b) => (score(a) >= score(b) ? a : b));
  };
  if (!board || !soundBoard(board) || board.watch > hour) {
    book.council = charter(chair ?? best(present), hour);
    return book.council;
  }
  if (board.watch === hour) return;
  board.watch = hour;
  if (chair !== undefined && board.leader !== chair) {
    board.successions++;
    board.leader = chair;
    board.elected = hour;
    board.dissent = 0;
    return board;
  }
  const incumbent = present.includes(board.leader) ? records[board.leader] : undefined;
  const absent = !incumbent || hour - (incumbent.session?.[1] ?? board.elected) > day * 4;
  if (!absent && hour - board.elected < week) return board;
  const active = present.filter((id) => hour - (records[id]!.session?.[1] ?? 0) <= day);
  if (!active.length && incumbent) return board;
  const leader = best(active.length ? active : present, board);
  if (board.leader !== leader) board.successions++;
  board.leader = leader;
  board.elected = hour;
  board.dissent = 0;
  return board;
}

/** The Union to beat. A rivalry the public register declares comes first, and no ally is one. */
export function rivalOf(board: Council, key: string, register?: Registry) {
  const house = register?.unions[key];
  if (!house) return board.rival;
  if (house.rivals.length) return house.rivals.includes(board.rival) ? board.rival : house.rivals[0]!;
  return register.unions[board.rival] && !house.allies.includes(board.rival) ? board.rival : '';
}

// Challenge a close competitor. Both can fly for the same cause, but
// neither can grant the other extra rewards, votes or influence.
function challenge(books: UnionBook[], own: UnionBook, hour: number, register?: Registry) {
  const board = own.council!;
  const house = register?.unions[own.key];
  board.rival = rivalOf(board, own.key, register);
  if (!board.prestige || (board.rival && hour % week !== 0)) return;
  const candidates = books.filter(
    (other) =>
      other !== own &&
      other.council!.prestige &&
      foundryOf(other.council!.leader) === foundryOf(board.leader) &&
      (house?.rivals.length ? house.rivals.includes(other.key) : !house?.allies.includes(other.key)),
  );
  const distance = (book: UnionBook) => Math.abs(book.council!.prestige - board.prestige);
  board.rival = candidates.length
    ? candidates.reduce((a, b) => (distance(a) <= distance(b) ? a : b)).key
    : (house?.rivals[0] ?? '');
}

function eligible(front: Front, hour: number, id: number) {
  const pledge = foundryOf(id);
  return (
    front.opened <= hour &&
    (front.ends === null || front.ends > hour) &&
    hasGround(front.region) &&
    (!isContest(front) || front.attacker === pledge || front.defender === pledge)
  );
}

/** Where a Union's own mind would rather call its people, by its tag and the fronts on offer (`minds/leans.ts`). */
export type Leanings = (tag: string, fronts: readonly Front[]) => ((front: Front) => number) | undefined;

// A rally called in the public register names the planet. The board picks the front there.
function assignment(
  book: UnionBook,
  records: RecordOfService[],
  fronts: readonly Front[],
  hour: number,
  rival?: Council,
  goal?: string,
  leans?: Leanings,
) {
  const board = book.council!;
  const leader = records[board.leader]!;
  const current = fronts.find((front) => front.region === board.target && front.opened === board.opened);
  const called = (front: Front) => !goal || front.region.startsWith(goal + '/');
  if (board.until <= hour || !current || !called(current) || !eligible(current, hour, board.leader)) board.target = '';
  if (board.review > hour || board.target || hour - (leader.session?.[1] ?? hour) > day) return;
  const choices = fronts.filter((front) => called(front) && eligible(front, hour, board.leader));
  if (!choices.length) return;
  const lean = leans?.(book.key, choices);
  const compare = (front: Front) => {
    const defending = front.defender === foundryOf(board.leader);
    const urgency = defending ? front.bar : 1 - front.bar;
    const contested = rival?.target === front.region && rival.opened === front.opened && rival.until > hour;
    const daring = leader.temper!.nerve > 55 || book.focus === 'boldness';
    const history = book.memories.some((entry) => entry[1] === front.region);
    const drift = roll(seedOf(board.leader) + hour * 997 + front.opened) % 23;
    const policy = Number(defending !== daring) * 21 + Number(contested) * 26;
    return 30 * urgency + Number(!!front.council) * 16 + Number(history) * 11 + policy + drift + (lean?.(front) ?? 0);
  };
  const front = choices.reduce((a, b) => (compare(a) >= compare(b) ? a : b));
  board.target = front.region;
  board.opened = front.opened;
  board.until = Math.min(front.ends ?? Infinity, hour + 6 + (roll(board.leader + hour) % 5));
  board.review = board.until + 8 + (roll(hour * 79 + board.leader) % 25);
  board.offensives++;
}

// The register's terms for an ordinary member's transfer. Its daily round leaves the last two places open too.
const roomFor = (house: House, person: Member) =>
  person.rank === 'Member' &&
  person.open &&
  person.invites.length < 4 &&
  !person.refused.includes(house.tag) &&
  capacity - house.size > 2;

// A new arrival chooses a home. A veteran needs an unresolved dispute and
// a better offer before moving. The old seat is released only on acceptance.
// The register's own daily round finds new arrivals their first Union.
function recruit(
  records: RecordOfService[],
  rolls: Roster,
  hour: number,
  leave: Set<string>,
  register: Registry | undefined,
) {
  const recruiting = [...rolls.keys()].filter((book) => book.council && book.council.accepting > hour);
  if (!recruiting.length) return;
  const sizes = new Map([...rolls].map(([book, ids]) => [book, ids.length]));
  const target = records.length / rolls.size;
  const admitted = new Map<UnionBook, number>();
  for (const [old, ids] of rolls) {
    const office = old.council;
    if (!office) continue;
    for (const id of ids) {
      const row = records[id]!;
      if (row.retired !== undefined || office.leader === id || leave.has('p' + id)) continue;
      const state = seat(id, row);
      const person = row.temper!;
      const member = register?.members['p' + id];
      const since = member ? member.joined * day : (state?.[1] ?? row.joined ?? 0);
      const fresh = !member && !state && row.joined !== undefined && hour - row.joined < day * 2;
      if (!fresh && ((state?.[2] ?? 0) < 4 || hour - since < week || sizes.get(old)! <= 8)) continue;
      if (row.session?.[1] !== hour - 1) continue;
      const offer = (book: UnionBook) => {
        const board = book.council!;
        const familiar = person.peers.some(
          (peer) =>
            records[peer.id] &&
            unionName(peer.id, records[peer.id]!) === book.key &&
            peer.trust > 57 &&
            peer.resentment < 20,
        );
        const welcome = Number(familiar) * 18 + Number(book.focus === 'teaching' && fresh) * 8;
        const reputation = Math.min(15, board.prestige / 30) + book.esteem / 4;
        const demand = Math.max(-25, Math.min(20, (target - sizes.get(book)!) * 3));
        return welcome + reputation + demand + (roll(seedOf(id) + board.leader * 17 + board.reopen) % 24);
      };
      const allowed = recruiting.filter(
        (book) =>
          (member ? roomFor(register.unions[book.key]!, member) : anchors.has(book.key)) &&
          (book !== old || fresh) &&
          foundryOf(book.council!.leader) === foundryOf(id) &&
          (admitted.get(book) ?? 0) < 2 &&
          sizes.get(book)! < target * 1.25 &&
          !person.peers.some((peer) => peer.id === book.council!.leader && peer.resentment >= 25),
      );
      if (!allowed.length) continue;
      const best = allowed.reduce((a, b) => (offer(a) >= offer(b) ? a : b));
      const limit = fresh ? 17 : 28 + person.loyalty / 3 - (state?.[2] ?? 0) * 3;
      if (offer(best) < limit) continue;
      if (!fresh) office.departures++;
      if (member) {
        if (!activeInvite(register, member, best.key))
          act(register, 'p' + best.council!.leader, { type: 'invite', id: member.id });
        act(register, member.id, { type: 'accept', tag: best.key });
        row.union = member.tag;
      }
      row.membership = [anchorOf(best.key, id), hour, 0];
      best.council!.recruits++;
      admitted.set(best, (admitted.get(best) ?? 0) + 1);
      sizes.set(old, sizes.get(old)! - 1);
      sizes.set(best, sizes.get(best)! + 1);
    }
  }
}

export function deliberate(
  records: RecordOfService[],
  rolls: Roster,
  hour: number,
  fronts: readonly Front[],
  leave: Set<string>,
  register?: Registry,
  leans?: Leanings,
) {
  const books: UnionBook[] = [];
  for (const [book, ids] of rolls) {
    const house = register?.unions[book.key];
    if (house && !register.members[house.leader]!.ai) {
      delete book.council;
      continue;
    }
    // In the register the chair passes among the officers.
    const officers = house ? ids.filter((id) => register.members['p' + id]!.rank !== 'Member') : ids;
    const board = elect(records, officers, book, hour, house && Number(house.leader.slice(1)));
    if (!board) continue;
    const leader = 'p' + board.leader;
    if (house && house.leader !== leader) act(register, house.leader, { type: 'transfer', id: leader });
    if (board.reopen <= hour) {
      const recruiting = ids.length <= records.length / rolls.size || book.focus === 'teaching';
      board.accepting = hour + (recruiting ? 36 : 18);
      board.reopen = board.accepting + (recruiting ? 18 : 48) + (roll(hour + board.leader) % 23);
      board.campaigns++;
    }
    books.push(book);
  }
  if (!books.length) return false;
  const rivals = new Map(books.map((book) => [book.key, book.council!]));
  for (const book of books) {
    challenge(books, book, hour, register);
    const goal = register?.unions[book.key]?.goal;
    assignment(book, records, fronts, hour, rivals.get(book.council!.rival), goal, leans);
  }
  recruit(records, rolls, hour, leave, register);
  return true;
}

export function willingness(record: RecordOfService, hour: number, board?: Council) {
  const person = record.temper;
  if (!person || !board?.target || board.watch !== hour || board.until <= hour) return 0;
  if (person.goal === 'Regroup' || person.fatigue > 68) return 0;
  const value = record.membership?.[2] ?? 0;
  const dissent = whole(value) && value <= 10 ? value : 0;
  return Math.max(0, Math.min(16, Math.round((person.loyalty + person.drive) / 8) - dissent * 2));
}

// Count settled deployments only. Multiple members who actually reached the
// same objective in one watch are a coordinated effort, even in separate squads.
export function debriefUnion(records: RecordOfService[], ids: number[], book: UnionBook, hour: number) {
  const board = book.council;
  if (!board || board.watch !== hour) return;
  const members = new Set(ids);
  let sent = 0;
  let won = 0;
  let lost = 0;
  let disputed = 0;
  for (const id of ids) {
    const row = records[id]!;
    if (row.retired !== undefined) continue;
    const inAction = row.acted === hour && !!row.front;
    const joined = inAction && row.front === board.target && hour < board.until;
    if (inAction) {
      if (row.losses) lost++;
      else won++;
    }
    if (joined) {
      sent++;
      if (!row.losses) board.victories++;
    }
    const person = row.temper!;
    const stories = person.stories.filter((event) => event.at === hour && members.has(event.id));
    const quarrel = stories.some((event) => event.kind === 'argued');
    const settled = stories.some((event) => event.kind === 'reconciled');
    const objected = joined && row.losses > 0 && (person.loyalty < 53 || person.spirit < 35) && id !== board.leader;
    const prior = seat(id, row);
    if (quarrel || settled || objected || prior?.[2]) {
      const state: UnionSeat = prior ?? [anchorOf(book.key, id), row.joined ?? 0, 0];
      if (quarrel || objected) {
        state[2] = Math.min(10, state[2] + (quarrel ? 4 : 3));
        disputed++;
      }
      if (settled) state[2] = Math.max(0, state[2] - 4);
      else if ((joined && !row.losses) || (hour % day === 0 && !quarrel && !objected))
        state[2] = Math.max(0, state[2] - 1);
      row.membership = state;
    }
  }
  board.disputes += disputed;
  board.dissent = Math.max(0, board.dissent + disputed - Number(hour % day === 0));
  board.deployments += sent;
  if (sent >= 2) board.coordinated++;
  board.prestige = Math.max(0, board.prestige + won * 2 - lost + Number(sent >= 2) - disputed);
}
