// Circles are voluntary groups within a foundry. Membership persists between watches,
// while only available, consenting pilots can answer the leader's call to fly.
import type { RecordOfService } from './commandPopulation.ts';
import { ledger, policy, remember, supply, type CampaignBook } from './commandCampaign.ts';
import { lifeOf } from './commandLife.ts';
import { debrief, opinionOf, rivals, witnessed } from './commandPeers.ts';
import { custom, sameUnion, standing } from './commandSociety.ts';
import { pace, rating, roll } from './commandTemper.ts';

type Fleet = RecordOfService[];
type Side = (id: number) => string;
const tie = (record: RecordOfService, id: number) => record.temper!.peers.find((item) => item.id === id);

function score(record: RecordOfService) {
  const person = record.temper!;
  return ledger(record).leadership + person.reputation / 2 + person.loyalty / 5 - record.losses * 6;
}

function accept(record: RecordOfService, captain: RecordOfService, id: number, hour: number) {
  const person = record.temper!;
  const peer = tie(record, id);
  if (person.goal === 'Regroup' || (peer?.trust ?? 50) < 40) return false;
  const opinion = opinionOf(record, id, hour);
  const risk = policy(record, hour).danger < 0 && policy(captain, hour).danger > 0 ? 15 : 0;
  // A Union's standing can help an unfamiliar captain get a hearing.
  // Direct experience, refusal, rivalries and the size limit still come first.
  const recommendation = peer ? 0 : (standing(captain) - 50) / 10;
  return (peer?.respect ?? 50) + score(captain) / 2 + person.warmth / 4 + recommendation + opinion >= 82 + risk;
}

function leave(book: CampaignBook) {
  book.partners = [];
  delete book.leader;
  delete book.since;
  delete book.active;
  delete book.mentor;
  delete book.protege;
}

function appoint(records: Fleet, members: number[], lead: number, hour: number) {
  const circle = ledger(records[lead]!);
  const since = circle.since ?? hour;
  const active = circle.active ?? hour;
  for (const index of members) {
    const book = ledger(records[index]!);
    book.leader = lead;
    book.partners = members.filter((member) => member !== index);
    book.since = since;
    book.active = active;
    delete book.mentor;
    delete book.protege;
  }
  const rank = [...members].sort((a, b) => records[b]!.xp - records[a]!.xp || a - b);
  for (let slot = 0; slot < Math.floor(rank.length / 2); slot++) {
    const veteran = rank[slot]!;
    const recruit = rank[rank.length - slot - 1]!;
    const senior = records[veteran]!;
    const junior = records[recruit]!;
    if (senior.xp - junior.xp < 500 || rivals(records, veteran, recruit)) continue;
    ledger(senior).protege = recruit;
    ledger(junior).mentor = veteran;
  }
}

function review(records: Fleet, lead: number, hour: number, roster: Set<number>) {
  const captain = records[lead]!;
  const circle = ledger(captain);
  // Retiring ends membership, not friendships or the service history.
  // Preserve the rest of a flight when two or more crew remain.
  const retained = captain.retired === undefined ? [lead] : [];
  const partners = circle.partners;
  const lastActive = circle.active ?? hour;
  if (!retained.length) leave(circle);

  for (const id of partners) {
    const mate = records[id]!;
    const partner = ledger(mate);
    if (mate.retired !== undefined) {
      leave(partner);
      continue;
    }
    if (captain.retired !== undefined) {
      retained.push(id);
      continue;
    }
    // Two wingmates may still refuse one another even when both trust
    // their captain. Review a dispute only with all three in attendance.
    const other =
      roster.has(lead) && roster.has(id)
        ? retained.find((peer) => roster.has(peer) && rivals(records, peer, id))
        : undefined;
    if (other !== undefined) {
      const peer = records[other]!;
      const cordial = peer.temper!.warmth + mate.temper!.warmth + mate.temper!.loyalty;
      if (cordial >= 160 && roll(id + hour * 307) % 100 < 44) {
        witnessed(records, other, id, hour, 'settled');
        remember(ledger(peer), hour, 'settled', id);
        remember(partner, hour, 'settled', other);
      } else {
        remember(partner, hour, 'left', other);
        leave(partner);
        continue;
      }
    }
    retained.push(id);
  }
  if (retained.length < 2 || hour - lastActive > 24 * 10) {
    for (const id of retained) leave(ledger(records[id]!));
    return;
  }
  const replacing = captain.retired !== undefined;
  const vote = replacing || (hour - (circle.since ?? hour) >= 24 && (hour % 24 === 0 || captain.losses >= 2));
  const candidates = vote ? retained.filter((id) => roster.has(id)) : [];
  const first = replacing ? (candidates[0] ?? retained[0]!) : lead;
  const strongest = candidates.reduce((best, id) => (score(records[id]!) > score(records[best]!) ? id : best), first);
  const next = replacing || score(records[strongest]!) > score(captain) + 8 ? strongest : lead;
  if (next !== lead) {
    ledger(records[next]!).since = hour;
    for (const id of retained) {
      const book = ledger(records[id]!);
      remember(book, hour, id === next ? 'succeeded' : 'elected', id === next ? lead : next);
    }
  }
  if (next !== lead || retained.length !== circle.partners.length + 1) appoint(records, retained, next, hour);
}

// Offers expire if a pilot cannot answer. They never reserve a pad or touch human Companies.
function answer(records: Fleet, index: number, hour: number, active: Set<number>, side: Side) {
  const record = records[index]!;
  const book = ledger(record);
  if (!book.invitation) return;
  const [from, sent] = book.invitation;
  const captain = records[from]!;
  const circle = ledger(captain);
  if (
    record.retired !== undefined ||
    captain.retired !== undefined ||
    hour > sent + 24 ||
    from === index ||
    side(index) !== side(from) ||
    circle.partners.length === 3 ||
    book.leader !== undefined ||
    (circle.leader !== undefined && circle.leader !== from)
  ) {
    delete book.invitation;
    return;
  }
  if (hour <= sent || !active.has(index) || !active.has(from)) return;
  delete book.invitation;
  if (
    !accept(record, captain, from, hour) ||
    rivals(records, index, from) ||
    circle.partners.some((id) => rivals(records, index, id))
  ) {
    remember(book, hour, 'declined', from);
    return;
  }
  remember(book, hour, 'joined', from);
  remember(circle, hour, 'welcomed', index);
  appoint(records, [from, ...circle.partners, index], from, hour);
}

function invite(
  records: Fleet,
  index: number,
  hour: number,
  active: Set<number>,
  side: Side,
  waiting: Set<number>,
  novices: readonly number[],
) {
  const record = records[index]!;
  const book = ledger(record);
  const person = record.temper!;
  if (
    waiting.has(index) ||
    book.invitation ||
    book.partners.length >= 3 ||
    (book.leader !== undefined && book.leader !== index) ||
    person.goal === 'Regroup'
  )
    return;
  if (roll(index * 701 + hour * 251) % 100 > 12 + person.warmth / 3 + book.leadership / 4) return;
  const wing = Math.floor(index / 4) * 4;
  const candidates = new Set([
    record.partner,
    ...person.peers.map((peer) => peer.id),
    wing,
    wing + 1,
    wing + 2,
    wing + 3,
  ]);
  // A new flight asks its own wing first. After a day, open seats can also reach
  // independent Union members whose immediate friends already have a flight.
  if (book.leader === index && hour - (book.since ?? hour) >= 24) {
    for (const id of active) {
      const mate = records[id]!;
      if (mate.campaign?.leader === undefined && sameUnion(record, mate)) candidates.add(id);
    }
  }
  // Experienced pilots can meet newcomers outside their own wing. A candidate
  // still gets an ordinary invitation and can decline on the next watch.
  const teaching = person.goal === 'Train the crew' || custom(record) === 'teaching';
  if (teaching && record.sorties >= 24 && novices.length) {
    const start = roll(index + hour * 991) % novices.length;
    for (let slot = 0; slot < Math.min(3, novices.length); slot++) {
      const newcomer = novices[(start + slot) % novices.length]!;
      if (record.xp - records[newcomer]!.xp >= 500) candidates.add(newcomer);
    }
  }
  let chosen: number | undefined;
  let best = -Infinity;
  for (const id of candidates) {
    if (id === index || !active.has(id) || side(index) !== side(id) || waiting.has(id)) continue;
    const mate = records[id]!;
    const partner = ledger(mate);
    if (
      partner.invitation ||
      partner.leader !== undefined ||
      rivals(records, index, id) ||
      book.log.some(([when, event, other]) => other === id && event === 'asked' && hour - when < 24)
    )
      continue;
    const peer = tie(record, id);
    const priority =
      (peer?.trust ?? 50) +
      (peer?.respect ?? 50) / 2 +
      opinionOf(record, id, hour) +
      (teaching && mate.joined !== undefined && mate.sorties < 10 && record.xp - mate.xp >= 500 ? 16 : 0) +
      mate.temper!.reputation / 4 +
      (record.partner === id ? 12 : 0) +
      (sameUnion(record, mate) ? 3 : 0) +
      (custom(record) === 'teaching' && record.xp - mate.xp >= 500 ? 5 : 0) +
      (person.goal === 'Train the crew' && record.xp > mate.xp ? 9 : 0);
    if (priority > best) {
      chosen = id;
      best = priority;
    }
  }
  if (chosen === undefined) return;
  ledger(records[chosen]!).invitation = [index, hour];
  remember(book, hour, 'asked', chosen);
  waiting.add(index);
}

export function organize(records: Fleet, roster: number[], hour: number, side: Side) {
  const active = new Set(roster.filter((id) => records[id]!.retired === undefined));
  const leaders: number[] = [];
  for (const [index, record] of records.entries()) {
    const book = ledger(record);
    if (
      record.temper?.flight &&
      (record.retired !== undefined || records[record.temper.flight.id]?.retired !== undefined)
    )
      delete record.temper.flight;
    if (book.leader === index) leaders.push(index);
    if (book.last && hour - book.last[0] > 24 * 30) delete book.last;
    if (book.log.length && hour - book.log[book.log.length - 1]![0] > 24 * 180)
      book.log = book.log.filter(([when]) => hour - when <= 24 * 180);
  }
  for (const lead of leaders) review(records, lead, hour, active);
  const waiting = new Set<number>();
  for (const [index, record] of records.entries()) {
    if (!record.campaign!.invitation) continue;
    answer(records, index, hour, active, side);
    const remaining = record.campaign!.invitation;
    if (remaining) waiting.add(remaining[0]);
  }
  const novices = new Map<string, number[]>();
  for (const id of active) {
    const recruit = records[id]!;
    if (recruit.joined === undefined || recruit.sorties >= 10 || recruit.campaign?.leader !== undefined) continue;
    const channel = side(id);
    const list = novices.get(channel) ?? [];
    list.push(id);
    novices.set(channel, list);
  }
  for (const id of active) invite(records, id, hour, active, side, waiting, novices.get(side(id)) ?? []);
}

// Shared plans are invitations to turn up together, never reservations. A
// change of command, a dispute or another commitment can break a plan.
function expected(record: RecordOfService, lead: number, hour: number) {
  const meeting = record.temper?.life?.meet;
  return meeting?.[0] === lead && meeting[1] === hour && record.campaign?.leader === lead;
}

export function rendezvous(records: Fleet, ready: Set<number>, hour: number) {
  const flights: number[][] = [];
  for (const [lead, record] of records.entries()) {
    const book = record.campaign!;
    if (book.leader !== lead) continue;
    const willing = [lead, ...book.partners].filter((id) => {
      const person = records[id]!.temper!;
      return records[id]!.retired === undefined && ready.has(id) && !person.flight && person.goal !== 'Regroup';
    });
    if (willing.length < 2) continue;
    const officer = willing.includes(lead)
      ? lead
      : willing.reduce((a, b) => (score(records[a]!) >= score(records[b]!) ? a : b));
    const captain = records[officer]!;
    const plan = policy(captain, hour);
    const threshold = pace(officer, captain.temper!) + plan.tempo + ledger(captain).leadership / 5;
    const arranged =
      officer === lead &&
      expected(captain, lead, hour) &&
      willing.some((id) => id !== lead && expected(records[id]!, lead, hour) && !rivals(records, officer, id));
    if (!arranged && roll(hour * 1019 + officer * 419) % 100 >= Math.max(6, threshold)) continue;
    const group = [officer];
    for (const id of willing) {
      if (id === officer) continue;
      const row = records[id]!;
      if (group.some((member) => rivals(records, member, id))) continue;
      if (plan.danger > 0 && policy(row, hour).danger < 0 && (tie(row, officer)?.trust ?? 50) < 65) {
        remember(ledger(row), hour, 'objected', officer);
        witnessed(records, id, officer, hour, 'objected');
        continue;
      }
      group.push(id);
    }
    if (group.length >= 2) flights.push(group);
  }
  return flights;
}

// A coalition may spend its own stores after the drop is confirmed. No one sells an item twice.
export function prepareFlight(records: Fleet, group: number[], hour: number) {
  for (const id of group) {
    const partner = ledger(records[id]!);
    if (partner.stock) continue;
    const mentor = partner.mentor;
    const sellers = mentor !== undefined && group.includes(mentor) ? [mentor, ...group] : group;
    for (const seller of sellers) {
      if (!supply(records, seller, id, hour)) continue;
      witnessed(records, id, seller, hour, 'supplied');
      break;
    }
  }
}

function meetAgain(records: Fleet, group: number[], hour: number, won: boolean) {
  const lead = group[0]!;
  const captain = records[lead]!;
  if (captain.campaign?.leader !== lead) return;
  const regulars = group.filter(
    (id) => id !== lead && records[id]!.campaign?.leader === lead && !rivals(records, lead, id),
  );
  if (!regulars.length) return;
  const due = regulars.filter((id) => expected(records[id]!, lead, hour));
  if (expected(captain, lead, hour) && due.length) {
    for (const id of [lead, ...due]) {
      const life = lifeOf(id, records[id]!);
      life.joined = (life.joined ?? 0) + 1;
      delete life.meet;
    }
  }
  const previous = captain.campaign.last;
  if (!won || !previous || previous[3] !== lead || previous[0] >= hour || hour - previous[0] > 7 * 24) return;
  const available = lifeOf(lead, captain).meet;
  if (available && available[1] > hour) return;
  for (const id of regulars) {
    const mate = records[id]!;
    const last = mate.campaign!.last;
    if (last?.[3] !== lead || last[0] !== previous[0]) continue;
    if ((tie(mate, lead)?.trust ?? 0) < 60 || (tie(captain, id)?.trust ?? 0) < 60) continue;
    lifeOf(lead, captain).meet = [lead, hour + 24];
    lifeOf(id, mate).meet = [lead, hour + 24];
  }
}

export function reportFlight(records: Fleet, group: number[], hour: number, won: boolean, level: number) {
  const officer = group[0]!;
  const lead = ledger(records[officer]!);
  if (lead.last && lead.last[0] >= hour) return;
  // The watch debriefs each pilot with the officer, and the officer with
  // the first mate. The rest also witnessed one another on the same drop.
  for (const id of group) {
    const direct = id === officer ? group[1] : officer;
    for (const other of group) {
      if (id !== other && other !== direct) debrief(records, id, other, hour, true);
    }
  }
  meetAgain(records, group, hour, won);
  const leader = records[officer]!.temper!;
  lead.leadership = rating(lead.leadership + (won ? 2 : -4));
  leader.reputation = rating(leader.reputation + (won ? 2 : -3));
  for (const id of group) {
    const row = records[id]!;
    const book = ledger(row);
    book.last = [hour, row.front, won, officer, group.length, level];

    if (id === officer) remember(book, hour, won ? 'led' : 'setback', group[1]!);
    else remember(book, hour, won ? 'followed' : 'retreated', officer);
  }
  if (lead.leader !== undefined && group.some((id) => id !== officer && ledger(records[id]!).leader === lead.leader)) {
    const circle = ledger(records[lead.leader]!);
    circle.active = hour;
    for (const member of circle.partners) ledger(records[member]!).active = hour;
  }
}

export function coach(records: Fleet, id: number, group: number[], hour: number, soldier: [number, number, number]) {
  const book = ledger(records[id]!);
  const teacher = book.mentor;
  if (teacher === undefined || !group.includes(teacher) || rivals(records, teacher, id)) return;
  if (book.log.some(([stamp, event]) => stamp === hour && event === 'studied')) return;
  const life = lifeOf(id, records[id]!);
  life.trained = (life.trained ?? 0) + 1;
  soldier[1] += 1;
  remember(book, hour, 'studied', teacher);
  remember(ledger(records[teacher]!), hour, 'trained', id);
  witnessed(records, id, teacher, hour, 'trained');
}
