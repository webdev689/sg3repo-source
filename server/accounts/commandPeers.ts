import { lifeOf, type Life } from './commandLife.ts';
import { inclination } from './commandAcademy.ts';
import { custom, sameUnion } from './commandSociety.ts';
import { readProcedure, study, teachPeer } from './commandLearning.ts';
import type { PilotMind } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { feeling, rating, roll, type Temper } from './commandTemper.ts';

interface Bond {
  id: number;
  at: number;
  trust: number;
  respect: number;
  resentment: number;
  affinity: number;
  // One bit per milestone in this surviving bond. Neither recovery nor
  // another disagreement can recount the same friendship every hour.
  milestones?: number;
  defeats?: number;
}

const significance = {
  radio: 6,
  won: 7,
  lost: 9,
  agreed: 3,
  argued: 6,
  reconciled: 8,
  helped: 6,
  advised: 4,
  stocked: 6,
  drilled: 5,
  raced: 4,
};
type Kind = keyof typeof significance;
interface Story {
  at: number;
  kind: Kind;
  id: number;
  site?: string;
  topic?: string;
}

export interface SocialLife {
  life?: Life;
  peers: Bond[];
  stories: Story[];
  landmark?: Story;
  heard?: { source: number; story: Story };
  flight?: { id: number; until: number };
}

export function regard(peer: Bond) {
  return peer.affinity + peer.trust + peer.respect - peer.resentment * 2;
}

// A flight or a drill needs both pilots' consent, even when the offer predates the dispute.
export function rivals(records: RecordOfService[], first: number, second: number) {
  const resents = (index: number, other: number) =>
    records[index]!.temper!.peers.some((peer) => peer.id === other && peer.resentment >= 32);
  return resents(first, second) || resents(second, first);
}

function intensity(peer: Bond, hour: number) {
  return Math.abs(regard(peer) - 150) - Math.max(0, hour - peer.at) / 2;
}

function bond(person: Temper, index: number, hour: number): Bond {
  const known = person.peers.find((peer) => peer.id === index);
  if (known) {
    known.at = Math.max(known.at, hour);
    return known;
  }
  if (person.peers.length === 6) {
    const fading = person.peers.reduce((a, b) => (intensity(a, hour) < intensity(b, hour) ? a : b));
    person.peers.splice(person.peers.indexOf(fading), 1);
  }
  const peer = { id: index, at: hour, trust: 50, respect: 50, resentment: 0, affinity: 50 };
  person.peers.push(peer);
  return peer;
}

function recall(person: Temper, event: Story) {
  // Keep one landmark even after the rolling set has filled. It must have been witnessed.
  if ((event.kind === 'won' || event.kind === 'reconciled') && !person.landmark) person.landmark = event;
  const prior = person.stories.findIndex((old) => {
    const kind = old.kind === 'radio' && old.topic === 'truce' ? 'reconciled' : old.kind;
    return old.id === event.id && kind === event.kind;
  });
  if (prior >= 0) {
    if (person.stories[prior]!.at > event.at) return;
    person.stories.splice(prior, 1);
  }
  person.stories.push(event);
  // A shared defeat can outlast a dozen routine plans, without holding the first slot forever.
  const weight = (story: Story) => story.at + significance[story.kind] * 8;
  person.stories.sort((a, b) => weight(b) - weight(a));
  if (person.stories.length > 5) person.stories.pop();
}

export function agePeers(record: RecordOfService, hour: number, canFlyWith?: (id: number) => boolean) {
  const person = record.temper!;
  if (person.life) {
    for (const peer of person.peers) {
      const old = peer.milestones ?? 0;
      if (peer.trust >= 63 && peer.affinity >= 58 && peer.resentment < 20 && !(old & 1)) {
        person.life.friends = (person.life.friends ?? 0) + 1;
        peer.milestones = old | 1;
      }
      if (peer.resentment >= 32 && !(old & 2)) {
        person.life.conflicts = (person.life.conflicts ?? 0) + 1;
        peer.milestones = old | 2;
      }
    }
  }
  if (person.landmark && hour - person.landmark.at > 24 * 180) delete person.landmark;
  if (person.flight && hour > person.flight.until) delete person.flight;
  if (person.heard && hour - person.heard.story.at > 72) delete person.heard;
  if (person.stories.some((story) => hour - story.at > significance[story.kind] * 72)) {
    person.stories = person.stories.filter((story) => hour - story.at <= significance[story.kind] * 72);
  }
  if (hour % 24 === 0) {
    for (const peer of person.peers) {
      if (peer.at < 0) peer.at = hour;
      if (hour - peer.at < 24) continue;
      peer.trust += Math.sign(50 - peer.trust);
      peer.affinity += Math.sign(50 - peer.affinity);
      peer.respect += Math.sign(50 - peer.respect);
      peer.resentment = rating(peer.resentment - 2);
    }
    person.peers = person.peers.filter((peer) => hour - peer.at <= 24 * 60 || peer.at < 0);
  }
  // A retired or displaced bond can leave a pilot waiting for someone outside the
  // crew they remember. Consider their closest eligible friend when choosing a wing.
  const friend = closestFriend(person, canFlyWith);
  prefer(record, friend?.id ?? record.partner);
}

function closestFriend(person: Temper, eligible?: (id: number) => boolean) {
  let friend: Bond | undefined;
  for (const peer of person.peers) {
    if (peer.resentment >= 20 || peer.trust < 63 || peer.affinity < 58 || (eligible && !eligible(peer.id))) continue;
    if (!friend || regard(peer) > regard(friend)) friend = peer;
  }
  return friend;
}

function adjust(peer: Bond, trust: number, respect: number, resentment: number, affinity: number) {
  peer.trust = rating(peer.trust + trust);
  peer.respect = rating(peer.respect + respect);
  peer.resentment = rating(peer.resentment + resentment);
  peer.affinity = rating(peer.affinity + affinity);
}

// One hop, from an actual participant. A listener never repeats hearsay as a first-hand memory.
function passAlong(from: Temper, source: number, listener: Temper, other: number, hour: number) {
  if (listener.heard) return;
  const story = from.stories.find(
    (item) =>
      item.id !== other &&
      item.id !== source &&
      item.at <= hour &&
      (item.kind !== 'lost' || !!item.site) &&
      hour - item.at <= 72 &&
      ['won', 'lost', 'helped', 'argued', 'reconciled'].includes(item.kind),
  );
  if (!story) return;
  listener.heard = { source, story };
  if (story.kind === 'lost') return;
  const impression = bond(listener, story.id, hour);
  impression.respect = rating(impression.respect + (story.kind === 'argued' ? -3 : 3));
}

// A listener distinguishes a reliable first-hand account from gossip. A
// later run with the subject decides the matter, even after a disagreement.
const impressions = {
  won: [5, 'We’ve won together. I’d fly with them again.'],
  lost: [0, 'We had a rough drop. I’m not blaming anybody.'],
  helped: [6, 'We talked through a rough patch. I remember things like that.'],
  stocked: [6, 'We shared supplies before a drop. I know I can count on them.'],
  drilled: [4, 'We’ve trained together. We know each other’s moves.'],
  argued: [-7, 'We disagreed over a route. I’d want that settled first.'],
  reconciled: [4, 'We talked it through. I’d give them another chance.'],
} as const;

function verdict(record: RecordOfService, other: number, hour: number) {
  const person = record.temper!;
  const direct = person.stories
    .filter(
      (event) =>
        event.id === other && event.at <= hour && hour - event.at <= 7 * 24 && Object.hasOwn(impressions, event.kind),
    )
    .sort((a, b) => b.at - a.at)[0];
  if (direct) {
    const [weight, words] = impressions[direct.kind as keyof typeof impressions];
    return { weight, words, direct: true };
  }
  const heard = person.heard;
  const source = heard && person.peers.find((peer) => peer.id === heard.source);
  if (
    !heard ||
    !source ||
    source.trust < 50 ||
    source.resentment >= 25 ||
    source.at > hour ||
    heard.story.id !== other ||
    heard.story.at > hour ||
    hour - heard.story.at > 72
  )
    return;
  const report = impressions[heard.story.kind as keyof typeof impressions];
  if (!report || !report[0]) return;
  return {
    weight: Math.trunc(report[0] / 2),
    words:
      report[0] > 0
        ? 'Someone I trust spoke well of them. I’d give them a shot.'
        : 'I heard they had a falling out. I’d want their side of it.',
    direct: false,
  };
}
export function opinionOf(record: RecordOfService, other: number, hour: number) {
  return verdict(record, other, hour)?.weight ?? 0;
}

// Keep the source distinction in the reply without identifying a private contact.
export function wordOfMouth(record: RecordOfService, hour: number) {
  const person = record.temper!;
  const answers: string[] = [];
  for (const event of [...person.stories].sort((a, b) => b.at - a.at)) {
    const opinion = verdict(record, event.id, hour);
    if (opinion?.direct) {
      answers.push('One of my wingmates comes to mind. ' + opinion.words);
      break;
    }
  }
  if (person.heard) {
    const report = verdict(record, person.heard.story.id, hour);
    if (report && !report.direct) answers.push('There’s a pilot I’ve heard about. ' + report.words);
  }
  return answers;
}

function prefer(record: RecordOfService, other: number) {
  const person = record.temper!;
  const favoured = person.peers.find((peer) => peer.id === record.partner);
  const visitor = person.peers.find((peer) => peer.id === other);
  if (visitor && regard(visitor) > 150 && (!favoured || regard(visitor) > regard(favoured) + person.loyalty / 6))
    record.partner = other;
  const mate = person.peers.find((peer) => peer.id === record.partner);
  record.trust = mate ? Math.max(0, Math.min(12, Math.round((mate.trust - mate.resentment - 50) / 4))) : 0;
}

export function debrief(records: RecordOfService[], index: number, other: number, hour: number, accompanying = false) {
  const record = records[index]!;
  const mate = records[other]!;
  const person = record.temper!;
  lifeOf(index, record);
  const peer = bond(person, other, hour);
  const success = record.losses === 0 && mate.losses === 0;
  const stoodBy = person.loyalty >= 65;
  // Even loyal friends grow cautious after repeated defeats. A soldier
  // cannot get the same mood boost three times on a four-person drop.
  if (success) {
    delete peer.defeats;
    adjust(peer, 9, 5, -10, 6);
  } else {
    peer.defeats = Math.min(4, (peer.defeats ?? 0) + 1);
    if (stoodBy && peer.defeats === 1) adjust(peer, 1, 0, 1, 2);
    else adjust(peer, -6 - peer.defeats * 2, -6, 9 + 4 * peer.defeats, -4 - peer.defeats);
  }
  if (!accompanying) {
    person.loyalty = rating(person.loyalty + (success ? 2 : stoodBy ? 0 : -3));
    person.warmth = rating(person.warmth + (success ? 2 : -2));
  }
  recall(person, { at: hour, kind: success ? 'won' : 'lost', id: other, site: record.front.split('/')[0]! });
  if (person.flight?.id === other) delete person.flight;
  prefer(record, other);
}

// Both sides saw this incident. An objection need not turn into a lasting grudge.
export function witnessed(
  records: RecordOfService[],
  index: number,
  other: number,
  hour: number,
  event: 'settled' | 'objected' | 'supplied' | 'trained',
) {
  const first = records[index]!.temper!;
  const second = records[other]!.temper!;
  const left = bond(first, other, hour);
  const right = bond(second, index, hour);
  if (event === 'settled') {
    for (const peer of [left, right]) adjust(peer, 8, 4, -40, 10);
  } else if (event === 'objected') {
    adjust(left, -5, -2, 15, -6);
    adjust(right, -3, 0, 9, -4);
  } else {
    adjust(left, 4, 5, -3, 3);
    adjust(right, 2, 1, -1, 3);
    if (event === 'trained') second.reputation = rating(second.reputation + 1);
  }
  const kind =
    event === 'settled' ? 'reconciled' : event === 'objected' ? 'argued' : event === 'supplied' ? 'stocked' : 'drilled';
  recall(first, { at: hour, kind, id: other });
  recall(second, { at: hour, kind, id: index });
  if (event === 'trained') study(records, index, other, hour);
}

// Each side evaluates the proposal. An agreement reserves the next watch both can fly,
// never a player's seat. A dispute can be settled or turn into a lasting rivalry.
function talk(records: RecordOfService[], index: number, other: number, hour: number) {
  const sender = records[index]!;
  const receiver = records[other]!;
  const first = sender.temper!;
  const second = receiver.temper!;
  const left = bond(first, other, hour);
  const right = bond(second, index, hour);
  const chance = roll(index * 197 + other * 919 + hour * 83) % 100;
  const tension = Math.max(left.resentment, right.resentment);
  const conflict = Math.abs(first.nerve - second.nerve) + Math.abs(first.drive - second.drive) / 2;
  const assist = Math.min(first.spirit, second.spirit) < 38 && first.warmth + second.warmth > 85;
  let kind: Kind;
  const reconcile =
    inclination('social', true) + (custom(sender) === 'peace' ? 5 : 0) + (custom(receiver) === 'peace' ? 5 : 0);
  if (tension >= 25 && chance < (first.warmth + second.warmth) / 3 + reconcile) {
    kind = 'reconciled';
    for (const peer of [left, right]) adjust(peer, 8, 5, -32, 9);
    for (const person of [first, second]) {
      person.spirit = rating(person.spirit + 10);
      person.warmth = rating(person.warmth + 2);
    }
  } else if (assist) {
    kind = 'helped';
    const giver = first.spirit >= second.spirit ? first : second;
    const recipient = giver === first ? second : first;
    const gratitude = giver === first ? right : left;
    adjust(gratitude, 9, 8, -7, 6);
    giver.reputation = rating(giver.reputation + 2);
    recipient.spirit = rating(recipient.spirit + 16);
    recipient.loyalty = rating(recipient.loyalty + 2);
  } else if (chance < conflict / 2 + tension / 3) {
    kind = 'argued';
    for (const peer of [left, right]) adjust(peer, -6, -3, 20, -9);
    for (const person of [first, second]) {
      person.spirit = rating(person.spirit - 8);
      person.warmth = rating(person.warmth - 2);
      person.review = -1;
    }
  } else if (tension >= 25 || (first.drive >= 67 && second.drive >= 67)) {
    kind = 'raced';
    for (const peer of [left, right]) adjust(peer, 0, 3, 3, 1);
    for (const person of [first, second]) person.drive = rating(person.drive + 2);
  } else if (
    !first.flight &&
    !second.flight &&
    first.goal !== 'Regroup' &&
    second.goal !== 'Regroup' &&
    (first.goal === 'Find a wingmate' ||
      second.goal === 'Find a wingmate' ||
      chance >= 62 - inclination('social', false))
  ) {
    kind = 'agreed';
    first.flight = { id: other, until: hour + 12 };
    second.flight = { id: index, until: hour + 12 };
    for (const peer of [left, right]) adjust(peer, 4, 1, -2, 4);
  } else {
    kind = 'advised';
    adjust(left, 1, second.reputation >= 60 ? 4 : 1, -1, 2);
    adjust(right, 1, first.reputation >= 60 ? 4 : 1, -1, 2);
    for (const person of [first, second]) person.warmth = rating(person.warmth + 1);
  }
  recall(first, { at: hour, kind, id: other });
  recall(second, { at: hour, kind, id: index });
  if (kind !== 'argued') {
    study(records, index, other, hour);
    if (left.trust >= 50) passAlong(second, other, first, index, hour);
    if (right.trust >= 50) passAlong(first, index, second, other, hour);
  }
  prefer(sender, other);
  prefer(receiver, index);
}

// Alternate familiar wings with a shuffled faction channel. Only on-duty, uncommitted pilots
// join in. Limit each to one exchange per hour and avoid scanning every pair in the population.
export function confer(records: RecordOfService[], roster: number[], hour: number, foundry: (index: number) => string) {
  const nets = new Map<string, number[]>();
  for (const index of roster) {
    const record = records[index]!;
    const person = record.temper!;
    if (record.retired !== undefined || record.acted === hour || person.flight) continue;
    const wants = person.goal === 'Find a wingmate' ? 20 : 0;
    if (roll(hour * 79 + index * 301) % 100 >= 17 + person.warmth / 3 + wants) continue;
    const key = foundry(index);
    const net = nets.get(key) ?? [];
    net.push(index);
    nets.set(key, net);
  }
  for (const net of nets.values()) {
    if (hour % 4 === 0) {
      for (let i = net.length - 1; i > 0; i--) {
        const j = roll(hour * 773 + i) % (i + 1);
        [net[i], net[j]] = [net[j]!, net[i]!];
      }
    }
    // Once every four watches seek out somebody we know. Pair only willing
    // speakers in the same channel. Mentors, friends and a dispute to mend
    // can draw somebody from outside the usual four-person wing.
    for (let i = 1; i < net.length; i += 2) {
      const id = net[i - 1]!;
      if (hour % 4 === 2) {
        const row = records[id]!;
        const person = row.temper!;
        let best = 0;
        let chosen = i;
        for (let j = i; j < net.length; j++) {
          const other = net[j]!;
          const peer = person.peers.find((candidate) => candidate.id === other);
          const mentor = row.campaign?.mentor === other || row.campaign?.protege === other;
          const truce = peer && peer.resentment >= 25 && person.warmth >= 48;
          const score =
            (sameUnion(row, records[other]!) ? 4 : 0) +
            (mentor ? 8 : 0) +
            (truce ? 16 : peer ? (regard(peer) - 150) / 10 : 0);
          if (score > best) {
            best = score;
            chosen = j;
          }
        }
        [net[i], net[chosen]] = [net[chosen]!, net[i]!];
      }
      talk(records, id, net[i]!, hour);
    }
  }
}

const radioSubjects = {
  drill: 'compared field drills',
  mentor: 'talked about training the crew',
  debrief: 'compared notes after a run',
  strategy: 'weighed our options for the campaign',
  tactics: 'talked about how to approach a fight',
  budget: 'compared spending plans',
  lead: 'talked about leading a drop',
  rescue: 'talked about helping the wounded',
  standing: 'discussed working together',
  truce: 'put our differences aside',
  race: 'talked about racing to the front',
  trust: 'chose a rendezvous point',
  run: 'weighed a harder run',
  wing: 'compared wings',
  relay: 'checked in about the Relay',
  orbit: 'compared views from orbit',
  route: 'talked routes',
  kit: 'compared gear',
  home: 'talked about coming home',
  ship: 'compared ships',
  nerves: 'talked about nerves before a drop',
  pace: 'discussed another run',
  count: 'compared head counts',
  spare: 'discussed our last patch',
  trade: 'traded field notes',
};

// Only the completion trigger supplies these events. Persist a known subject code, never a chat line.
export function heardRadio(records: RecordOfService[], index: number, other: number, topic: string, hour: number) {
  if (topic.startsWith('drill/')) {
    const drill = readProcedure(topic.slice(6));
    if (!drill) return;
    teachPeer(records, index, other, hour, drill);
    topic = 'drill';
  } else if (topic === 'drill') study(records, index, other, hour);
  if (!Object.hasOwn(radioSubjects, topic)) return;
  if (topic === 'mentor' || topic === 'tactics' || topic === 'rescue') study(records, index, other, hour);
  for (const [speaker, listener] of [
    [index, other],
    [other, index],
  ] as const) {
    const record = records[speaker]!;
    const person = record.temper!;
    const peer = bond(person, listener, hour);
    if (topic === 'truce') {
      adjust(peer, 6, 4, -25, 7);
      person.warmth = rating(person.warmth + 2);
      person.review = -1;
    } else if (topic === 'race' || topic === 'run') {
      adjust(peer, 1, 4, 0, 2);
      person.drive = rating(person.drive + 2);
    } else if (topic === 'mentor' || topic === 'debrief') {
      adjust(peer, 2, 5, -3, 4);
      person.spirit = rating(person.spirit + 3);
    } else if (topic === 'lead' || topic === 'strategy' || topic === 'tactics' || topic === 'budget') {
      adjust(peer, 2, 4, -1, 2);
      person.review = -1;
    } else if (
      topic === 'trust' ||
      topic === 'count' ||
      topic === 'spare' ||
      topic === 'rescue' ||
      topic === 'standing'
    ) {
      adjust(peer, 6, 2, -2, 4);
      person.loyalty = rating(person.loyalty + 2);
    } else {
      adjust(peer, 2, 2, -1, 4);
      person.spirit = rating(person.spirit + (topic === 'nerves' ? 8 : 2));
    }
    // Routine radio traffic must not replace a truce and revive a settled argument.
    recall(person, { at: hour, kind: topic === 'truce' ? 'reconciled' : 'radio', id: listener, topic });
  }
}

function describe(story: Story, nameOf: (id: number) => string) {
  const name = nameOf(story.id);
  const site = story.site ? story.site[0]!.toUpperCase() + story.site.slice(1) : '';
  switch (story.kind) {
    case 'radio':
      return name + ' and I ' + radioSubjects[story.topic as keyof typeof radioSubjects] + '.';
    case 'won':
      return name + ' and I finished a run together on ' + site + '.';
    case 'lost':
      return name + ' and I had a rough run on ' + site + '.';
    case 'argued':
      return name + ' and I disagreed over the route in.';
    case 'agreed':
      return 'I made plans to fly with ' + name + '.';
    case 'helped':
      return name + ' and I talked through a rough patch.';
    case 'stocked':
      return name + ' and I shared supplies before a drop.';
    case 'drilled':
      return name + ' and I practiced a drill together.';
    case 'advised':
      return 'I traded field notes with ' + name + '.';
    case 'reconciled':
      if (story.topic === 'truce') return name + ' and I ' + radioSubjects.truce + '.';
      return name + ' and I finally cleared the air.';
    case 'raced':
      return name + ' and I challenged each other to a race.';
  }
}

export function outlook(person: Temper, nameOf: (id: number) => string, hour: number): PilotMind {
  const { warmth, loyalty, nerve, goal, reputation, heard, stories } = person;
  const mind: PilotMind = { mood: feeling(person), goal, warmth, loyalty, nerve, reputation };
  const friend = closestFriend(person);
  let rival: Bond | undefined;
  for (const peer of person.peers) {
    if (peer.resentment >= 32 && (!rival || rival.resentment < peer.resentment)) rival = peer;
  }
  if (friend) mind.friend = nameOf(friend.id);
  if (rival) mind.rival = nameOf(rival.id);
  const landmark = person.landmark;
  const remember = landmark && (hour - landmark.at) % 24 === 0 && hour - landmark.at >= 24;
  const story = remember ? landmark : (stories[0] ?? landmark);
  if (story) mind.memory = describe(story, nameOf);
  if (heard) {
    const news =
      heard.story.kind === 'argued'
        ? ' disagreed about a route.'
        : heard.story.kind === 'reconciled'
          ? ' settled their differences.'
          : heard.story.kind === 'won'
            ? ' finished a run together.'
            : heard.story.kind === 'lost'
              ? ' had a rough run.'
              : ' talked through a rough patch.';
    mind.rumor = 'I heard ' + nameOf(heard.source) + ' and ' + nameOf(heard.story.id) + news;
  }
  return mind;
}
