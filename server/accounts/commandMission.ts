// A recommendation is a choice of mode and difficulty. It never supplies a room order.
// Resolve the location again on each turn so a closed front cannot survive in a thread.
import { challenges, type Pilot, type Plan } from '../../shared/commanders.ts';
import { utilities } from '../../shared/crew/supplies.ts';
import { difficultyLevels } from '../../shared/crew/commanderCareer.ts';
import { modes } from '../../shared/rooms/departures.ts';
import { siteAt, type MissionKind } from '../../shared/rooms/rally.ts';
import type { RadioMission } from '../../shared/rooms/radioMission.ts';
import { kindsOf } from '../../shared/war/cause.ts';
import { hasGround } from '../../shared/war/galaxy.ts';
import type { Front } from '../../shared/war/war.ts';
import type { MissionAsk } from './commandMissionAsk.ts';

type Speaker = Pick<Pilot, 'name' | 'seed' | 'pledge' | 'role'> & Partial<Pick<Pilot, 'mind' | 'trait'>>;
const labels = { open: modes[0], hold: modes[1], expedition: modes[2], conquest: modes[3] } satisfies Record<
  MissionKind,
  string
>;
export type MissionFocus = [kind: MissionKind, level: number];
export function validFocus(value: unknown): value is MissionFocus {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    Object.hasOwn(labels, value[0]) &&
    Number.isInteger(value[1]) &&
    value[1] >= 0 &&
    value[1] < challenges.length
  );
}
export function validOrder(order: RadioMission | null | undefined): order is RadioMission {
  return (
    !!order &&
    typeof order.at === 'string' &&
    hasGround(order.at) &&
    validFocus([order.kind, order.level]) &&
    ['selected', 'locked', 'refused', 'active'].includes(order.stage)
  );
}
export interface MissionView {
  unavailable?: boolean;
  checkingOrder?: boolean;
  assignment?: RadioMission | null;
  fronts?: readonly Front[];
  deployed?: boolean;
  promise?: Plan;
  // Names are only available through the existing private roster. No private roster on a public channel.
  crew?: readonly Pick<Pilot, 'name' | 'role'>[];
}
const instructions = {
  hold: {
    job: 'Keep the machine alive until it finishes, then extract.',
    start: 'Cover opposite approaches to the machine. If one side breaks, fall back together.',
    reason: 'We can cover each other without chasing targets across the map.',
    kit: 'Bring an ' + utilities.ammoCrate + '. Drop it by the machine so we can reload without giving up a lane.',
    exit: 'Wait for the machine to finish before we head for extraction.',
  },
  open: {
    job: 'Clear the marked objectives in any order, then call the transmat.',
    start: 'Pick the nearest objective on your map. Let’s clear it together before we move on.',
    reason: 'We pick the order. If one approach looks bad, we can hit another objective first.',
    kit:
      'I’d take a ' +
      utilities.medkit.toLowerCase() +
      '. We’ll be moving between objectives, and it’s a long walk back.',
    exit: 'Finish the objectives, call the transmat and stay together for pickup.',
  },
  expedition: {
    job: 'Power the relay, copy the crew roll and get back to the entry pad.',
    start: 'Stay in the relay ring while it powers up. I’ll watch the doorway.',
    reason: 'There’s one way back to the entry pad. We can cover that route on the way in.',
    kit: 'I’d take a ' + utilities.medkit.toLowerCase() + ' and a close-range weapon for the corridors.',
    exit: 'After we copy the crew roll, double back to the entry pad and call the transmat there.',
  },
  conquest: {
    job: 'Take every post for 20 seconds or drain their reinforcements. Then extract.',
    start: 'Mark a post and take it together. Hold it until the next push is ready.',
    reason: 'Taking posts gives us another way to win if we can’t wear them down.',
    kit: 'Bring an ' + utilities.ammoCrate + ' for the post. We can resupply while we hold it.',
    exit: 'Win the fight for the posts first. Then we can extract.',
  },
};
const duties = {
  Medic: 'I’m the medic. Stay close enough for me to pick you up.',
  Scout: 'I’m the scout. I’ll look for a way in and a way back out.',
  Engineer: 'I’m the engineer. Leave me room to get to damaged vehicles.',
  Gunner: 'I’m the gunner. Give me a clear lane and cover me when I reload.',
};
const order: MissionKind[] = ['hold', 'expedition', 'open'];
function preferred(speaker: Speaker): MissionKind {
  if (speaker.mind?.goal === 'Hold the line' || speaker.mind?.mood === 'Shaken') return 'hold';
  if (speaker.role === 'Scout') return 'open';
  if (speaker.role === 'Medic' || speaker.role === 'Gunner') return 'hold';
  return speaker.seed % 2 ? 'expedition' : 'open';
}
function frontFor(speaker: Speaker, fronts: readonly Front[], kind: MissionKind) {
  const options = fronts.filter(
    (front) =>
      hasGround(front.region) &&
      kindsOf(front).includes(kind) &&
      (kind !== 'conquest' || front.attacker === speaker.pledge || front.defender === speaker.pledge),
  );
  const score = (front: Front) =>
    Number(front.defender === speaker.pledge || front.attacker === speaker.pledge) * 4 +
    Number(kindsOf(front)[0] === kind) * 2 +
    (front.defender === speaker.pledge ? front.bar : 1 - front.bar);
  return options.sort((a, b) => score(b) - score(a))[0];
}
export function briefing(speaker: Speaker, ask: MissionAsk, view: MissionView, prior?: MissionFocus) {
  const picked = view.assignment;
  const actual = validOrder(picked) ? picked : null;
  const alternative = ask.topic === 'alternative';
  const base = actual?.kind ?? prior?.[0] ?? preferred(speaker);
  const kind = actual?.kind ?? ask.kind ?? (alternative ? order[(order.indexOf(base) + 1) % order.length]! : base);
  const promised =
    view.promise?.state === 'agreed' ? challenges.findIndex((label) => label === view.promise?.difficulty) : -1;
  const cautious = speaker.trait === 'Careful' || speaker.mind?.mood === 'Shaken' || speaker.mind?.goal === 'Regroup';
  const level = actual?.level ?? ask.level ?? prior?.[1] ?? (promised >= 0 ? promised : cautious ? 0 : 1);
  const reply = (text: string) => ({ text, focus: [kind, level] as MissionFocus });
  if (ask.topic === 'role') return reply(duties[speaker.role]);
  if (ask.topic === 'team') {
    const crew = view.crew?.filter((person) => person.name !== speaker.name);
    return reply(
      !crew
        ? 'I’m the ' + speaker.role.toLowerCase() + '. Check the Company roster at the pads for the rest.'
        : crew.length
          ? 'I’m the ' +
            speaker.role.toLowerCase() +
            '. We’ve also got ' +
            crew.map((person) => person.name + ' (' + person.role + ')').join(', ') +
            '.'
          : 'Just me on the radio. I’m the ' + speaker.role.toLowerCase() + '.',
    );
  }
  if (!actual && view.deployed)
    return reply('The crew’s already committed. I can’t see the orders right now. Check the mission on your wrist.');
  // A failure to read the room never cancels an order. Keep ordinary advice
  // available when no previous confirmed order is in play.
  if (
    !actual &&
    ((picked !== undefined && picked !== null) ||
      (view.unavailable &&
        (view.checkingOrder || ask.topic === 'status' || ask.topic === 'accept' || ask.topic === 'next')))
  )
    return reply('I can’t confirm our orders right now. Check the briefing at the galaxy console.');
  const front = actual ? undefined : frontFor(speaker, view.fronts ?? [], kind);
  const site = actual?.at ?? front?.region;
  const place = site ? siteAt(site) : undefined;
  const spot = place ? place.site + ' on ' + place.world : '';
  const mode = labels[kind],
    difficulty = challenges[level]!;
  const mission = mode + (spot ? ' at ' + place!.site + ', ' + place!.world : '');
  const title = mission + ' on ' + difficulty;
  const job = instructions[kind];
  if (actual?.stage === 'refused')
    return reply('We can’t launch ' + mission + '. The leader needs to check the briefing.');
  const conflict =
    actual &&
    (alternative || (ask.kind && ask.kind !== actual.kind) || (ask.level !== undefined && ask.level !== actual.level));
  const status =
    actual?.stage === 'active'
      ? 'The Company is running ' + title + '.'
      : actual?.stage === 'locked'
        ? title + ' is locked in.'
        : actual
          ? 'The leader has ' + title + ' selected. It’s still open to changes.'
          : '';
  if (conflict)
    return reply(
      status +
        (actual?.stage === 'active'
          ? ' We can change the next run.'
          : ' Only the leader can change it at the console.'),
    );
  const gate =
    (kind === 'conquest' ? ' We need matching factions.' : '') +
    (level > 1 ? ' The leader needs level ' + difficultyLevels[level] + ' for that.' : '');
  const pick = (kind === 'open' || kind === 'expedition' ? 'an ' : '') + mode + (spot ? ' at ' + spot : '') + '.';
  if (ask.topic === 'board') {
    if (actual) return reply(status + ' We can check other drops at the galaxy console.');
    const options = [...order, 'conquest' as const].filter((option) => frontFor(speaker, view.fronts ?? [], option));
    if (!options.length) return reply('I don’t see an open front. Let’s check the galaxy console.');
    return reply(
      'I can see ' +
        options.map((option) => labels[option]).join(', ') +
        '. ' +
        (front ? 'My vote is ' + pick : 'Which one do you want?') +
        (options.includes('conquest') ? ' Conquest depends on our factions.' : ''),
    );
  }
  if (!actual && view.fronts && !front)
    return reply('I can’t find a front for ' + mode + ' right now. Let’s check the console for another mission.');
  switch (ask.topic) {
    case 'status':
      return reply(status || 'Just my pick. The leader has to lock it in at the galaxy console.');
    case 'accept':
    case 'next':
      return reply(
        actual?.stage === 'active'
          ? job.start
          : actual?.stage === 'locked'
            ? 'Head to the pads and ready up for ' + mission + '.'
            : 'I’m in for ' + mission + '. The leader can lock it at the galaxy console, then we ready up at the pads.',
      );
    case 'why':
      if (actual) return reply('That’s what’s on the briefing. ' + job.reason);
      if (kind === 'hold' && speaker.role === 'Medic')
        return reply('If we stay near the machine, I can reach anyone who goes down. That’s why I’d take Defense.');
      if (kind === 'hold' && speaker.role === 'Gunner')
        return reply('I can cover a whole approach with one gun. We just need someone watching the other side.');
      return reply(job.reason);
    case 'site':
      return reply(
        spot
          ? (actual ? 'The site is ' : 'I’d drop at ') + spot + '. ' + job.start
          : 'I don’t have a landing site. Check the galaxy console.',
      );
    case 'difficulty':
      return reply(
        actual
          ? difficulty + '. That’s what the briefing says.'
          : 'I’d go with ' +
              difficulty +
              '.' +
              (gate ||
                (level === 0 ? ' Let’s get everyone home.' : ' We can learn the route without pushing our luck.')),
      );
    case 'objective':
      return reply(job.job + ' ' + job.start);
    case 'kit':
      return reply(job.kit);
    case 'extract':
      return reply(job.exit);
    case 'enemy': {
      if (kind !== 'conquest') return reply('The Lattice. ' + job.start);
      const other = front && (front.attacker === speaker.pledge ? front.defender : front.attacker);
      return reply(
        other
          ? 'We’d be up against ' + other + ' at ' + spot + '.'
          : 'Another foundry. Check the sides in the briefing before we drop.',
      );
    }
    case 'brief':
    case 'alternative':
      if (actual) return reply(status + ' ' + job.job);
      if (!front)
        return reply('I’d go for ' + mode + ' on ' + difficulty + '. ' + job.job + ' Check the chart for a site.');
      const opener = alternative
        ? 'Another option is '
        : speaker.trait === 'Quiet'
          ? 'My pick is '
          : speaker.role === 'Medic'
            ? 'I’d take '
            : speaker.role === 'Scout'
              ? 'My vote’s for '
              : 'I’d go for ';
      const extra = level === 1 && kind === 'hold' && speaker.role === 'Medic' ? ' I can cover revives.' : '';
      return reply(opener + pick + ' Let’s run it on ' + difficulty + '. ' + job.job + extra + gate);
  }
}
