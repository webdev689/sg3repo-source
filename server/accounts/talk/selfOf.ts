// Turns what the radio has loaded for a reply into the commander who talks: their crew, their dead, their flights and
// the commanders they know, each as the record has it. Nothing is made up here, and nobody the player has muted or
// blocked is ever named.
import { titleOf } from '../../../shared/crew/titles.ts';
import type { Report } from '../../../shared/crew/debrief.ts';
import type { Roster } from '../../../shared/crew/recruitRoster.ts';
import { challenges, type Connection, type Contact, type Pilot } from '../../../shared/commanders.ts';
import { ambition } from '../commandAmbition.ts';
import { location } from '../commandEncounter.ts';
import { fieldLoss, fieldWon } from '../commandExperience.ts';
import { pursuit } from '../commandGoals.ts';
import { nameOf } from '../commandNames.ts';
import type { RecordOfService } from '../commandPopulation.ts';
import { HOUR } from '../limits.ts';
import type { LifeSaid } from '../minds/said.ts';
import type { Flight, Listener, Note, Self, Trooper } from './types.ts';

/** What makes one soldier different from the next, where the vessel's own book was read. */
export interface Soldier extends Trooper {
  readonly rank?: string;
  readonly rescues?: number;
  readonly kills?: number;
  /** A limb that is metal now: "right arm". */
  readonly bionic?: string;
  /** What they said when they signed on. */
  readonly words?: string;
  /** Where they last got somebody out. */
  readonly rescued?: string;
  /** How close the two are, 0 to 100. */
  readonly close?: number;
}
export interface Fallen {
  readonly name: string;
  readonly where?: string;
  readonly at?: number;
  readonly rank?: string;
  readonly missions?: number;
  readonly rescues?: number;
}
export interface Sortie extends Flight {
  /** The soldier who went, and what became of them. */
  readonly sent?: string;
  readonly hurt?: string;
  readonly left?: string;
  readonly helped?: boolean;
}
/** Another commander they know first hand. */
export interface Peer {
  readonly name: string;
  readonly regard: 'friend' | 'good' | 'even' | 'sour' | 'rival';
  /** What the two did together, in a sentence. */
  readonly story?: string;
}

/** A `Self` with what the record knows beyond the contract. Every addition may be missing. */
export interface Life extends Self {
  readonly crew: readonly Soldier[];
  readonly lost: readonly Fallen[];
  readonly flights: readonly Sortie[];
  readonly peers?: readonly Peer[];
  readonly trainee?: string;
  readonly rumor?: string;
  readonly trait?: Pilot['trait'];
  readonly level?: number;
  readonly flown?: number;
  readonly wins?: number;
  /** When they joined the watch. The first five hundred have no such day. */
  readonly since?: number;
  readonly founder?: boolean;
  readonly planet?: string;
  readonly haunt?: string;
  readonly favorite?: string;
  readonly aim?: { readonly days: number; readonly why: string };
  readonly plan?: string;
  readonly chase?: { readonly title: string; readonly task: string; readonly done: number; readonly target: number };
  readonly saving?: string;
  readonly credits?: number;
  readonly resting?: boolean;
  /** The vessel's book was not read: the dead and the flights before the last few are missing. */
  readonly unread?: boolean;
  /** The channel is open to others, where names and losses stay off the air. */
  readonly open?: boolean;
  /** What their mind says of itself, and the commanders in it who may be named, by pilot id. Nobody else in it may. */
  readonly mind?: LifeSaid & { readonly names: Readonly<Record<string, string>> };
}

/** What the radio holds when it is about to answer. `crew` is the roster in their row of `command_vessels`. */
export interface Loaded {
  readonly pilot: Pilot;
  readonly record: RecordOfService;
  readonly crew?: Roster | undefined;
  readonly contacts: Iterable<Pick<Contact, 'id' | 'bond' | 'muted'>>;
  readonly now: number;
  readonly open?: boolean;
  /** What their mind says of itself to this player (`lifeOf`). */
  readonly mind?: LifeSaid | undefined;
}

const GOALS: Readonly<Record<string, string>> = {
  home: 'a run of clean returns',
  crew: 'getting my recruits through their first tours',
  reserve: 'a reserve for the next shortage',
  partners: 'a regular flight with people I know',
  frontier: 'winning on the front',
};
const straight = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const spoken = (place: string) => place.replace(', ', ' on ');
/** Leaves out whatever is not known, so that a part can ask whether it is there. */
const known = <T extends object>(row: T) =>
  Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined && value !== '')) as {
    [K in keyof T]: Exclude<T[K], undefined>;
  };

/** The names the player has silenced, as a line might hold them. */
function silenced(contacts: Loaded['contacts']) {
  const names = new Set<string>();
  for (const { id, bond, muted } of contacts) if (muted || bond === 'blocked') names.add(nameOf(Number(id.slice(1))));
  return (line: string | undefined) => !!line?.split(/\W+/).some((word) => names.has(word));
}
type Silent = ReturnType<typeof silenced>;

function soldiersOf({ record, crew, now }: Loaded): Soldier[] {
  const { bonds = [], calls = [] } = record.temper?.field ?? {};
  const close = new Map(bonds);
  // Without the book, only those they have grown used to are known, by name alone.
  if (!crew) return calls.map(([serial, name]) => ({ ...plain(name), ...known({ close: close.get(serial) }) }));
  return crew.soldiers
    .filter(({ status }) => status === 'active' || status === 'loan')
    .map((person) => ({
      name: person.call,
      role: person.job.toLowerCase(),
      missions: person.missions,
      healing: person.recoveryUntil > now,
      ...known({
        rank: person.rank.toLowerCase(),
        rescues: person.rescues,
        kills: person.kills,
        bionic: person.bionics[0],
        words: straight(person.quote),
        rescued: rescuedAt(person.call, person.record),
        close: close.get(person.serial),
      }),
    }));
}
const plain = (name: string): Trooper => ({ name, role: '', missions: 0, healing: false });

/** Where a soldier last got somebody out. Whom is left out: they may be a player's. */
function rescuedAt(call: string, record: readonly string[]) {
  const line = record.find((entry) => entry.includes(`“${call}” rescued `));
  const place = line?.split(' · ')[1];
  return place && spoken(place);
}

function fallenOf({ record, crew }: Loaded): Fallen[] {
  if (crew)
    return crew.memorial.map(({ call, rank, missions, rescues, place, at }) => ({
      ...{ name: call, rank: rank.toLowerCase(), missions, rescues, at },
      where: spoken(place),
    }));
  return (record.temper?.field?.past ?? [])
    .filter(([, , , , facts, , call]) => fieldLoss(facts) && call)
    .map(([hour, region, , , , , call]) => ({
      ...{ name: call!, at: hour * HOUR },
      ...known({ where: spoken(location(region) ?? '') }),
    }))
    .toSorted((a, b) => b.at - a.at);
}

/** Who flew with them in an hour, by what the two remember of it. */
function wingOf({ temper, campaign }: RecordOfService, hour: number, silent: Silent) {
  const flown = new Set(['led', 'followed', 'setback', 'retreated']);
  const ids = [
    ...(temper?.stories ?? []).filter(({ at, kind }) => at === hour && (kind === 'won' || kind === 'lost')),
    ...(campaign?.log ?? []).filter(([when, event]) => when === hour && flown.has(event)).map(([, , id]) => ({ id })),
  ].map(({ id }) => nameOf(id));
  return [...new Set(ids)].filter((name) => !silent(name));
}

function flightsOf({ record, crew }: Loaded, silent: Silent): Sortie[] {
  const last = record.campaign?.last;
  const flown = (when: number, place: string, won: boolean, kind: string, level?: number): Sortie => {
    const [region, planet = ''] = place.split(', ');
    const hour = Math.floor(when / HOUR);
    const graded = level ?? (last?.[0] === hour ? last[5] : undefined);
    const more = { region, kind, level: graded === undefined ? undefined : challenges[graded] };
    return { at: when, won, planet, with: wingOf(record, hour, silent), ...known(more) };
  };
  const book = (crew?.reports ?? []).map((report) => ({
    ...flown(report.at, report.place, report.success, report.objective, report.level),
    ...outcome(report.results),
  }));
  // What they still think about may be older than their last dozen reports.
  const hours = new Set(book.map(({ at }) => Math.floor(at / HOUR)));
  const told = (record.temper?.field?.past ?? []).flatMap(([hour, region, kind, , facts, , call]): Sortie[] => {
    const place = location(region);
    if (!place || hours.has(hour)) return [];
    hours.add(hour);
    const who = call && (fieldLoss(facts) ? { lost: call } : { sent: call });
    return [{ ...flown(hour * HOUR, place, fieldWon(facts), kind), ...who }];
  });
  const recent = last && !hours.has(last[0]) && location(last[1]);
  if (recent) told.push(flown(last[0] * HOUR, recent, last[2], ''));
  return [...book, ...told].toSorted((a, b) => b.at - a.at);
}

function outcome(results: Report['results']) {
  const call = (found: (one: Report['results'][number]) => boolean) => results.find(found)?.call;
  return known({
    sent: results[0]?.call,
    lost: call((one) => one.outcome === 'dead'),
    left: call((one) => one.status === 'left' && one.outcome !== 'dead'),
    hurt: call((one) => one.outcome !== 'dead' && one.outcome !== 'fit'),
    helped: results.some((one) => one.rescued.length > 0) || undefined,
  });
}

type Temper = NonNullable<RecordOfService['temper']>;
type Story = Temper['stories'][number];
/** What two commanders did together, the most telling first. */
const STORIES: readonly (readonly [Story['kind'], (site: string) => string])[] = [
  ['reconciled', () => 'We fell out once and cleared the air.'],
  ['argued', () => 'We disagreed over the route in.'],
  ['helped', () => 'We talked each other through a rough patch.'],
  ['lost', (where) => `We had a rough run together${where}.`],
  ['won', (where) => `We finished a run together${where}.`],
  ['raced', () => 'We raced each other to the front once.'],
  ['stocked', () => 'We shared supplies before a drop.'],
  ['drilled', () => 'We have trained together.'],
  ['agreed', () => 'We have a run planned together.'],
  ['advised', () => 'We trade field notes.'],
];
const onPlanet = (site: string | undefined) => (site ? ` on ${site.charAt(0).toUpperCase()}${site.slice(1)}` : '');

function storyWith(stories: readonly Story[], id: number) {
  for (const [kind, words] of STORIES) {
    const story = stories.find((one) => one.id === id && one.kind === kind);
    if (story) return words(onPlanet(story.site));
  }
  return undefined;
}

/** What set two commanders against each other, to be said after "they". */
function grudge({ temper, campaign }: RecordOfService, id: number) {
  const did = (kind: Story['kind']) => temper!.stories.find((story) => story.id === id && story.kind === kind);
  if (did('argued')) return 'argued with me over the route in';
  if (campaign?.log.some(([, event, other]) => event === 'objected' && other === id))
    return 'brought me a plan I thought was too risky';
  if (did('raced')) return 'raced me to the front, and it went sour';
  const lost = did('lost');
  return lost && `had a bad run with me${onPlanet(lost.site)}, and it stuck`;
}

/** The commanders they know, best liked first. The bars for friend and rival are `commandPeers.ts`'s own. */
function peersOf({ temper }: RecordOfService, silent: Silent): (Peer & { readonly id: number })[] {
  return (temper?.peers ?? [])
    .toSorted(
      (a, b) =>
        b.trust + b.affinity + b.respect - 2 * b.resentment - (a.trust + a.affinity + a.respect - 2 * a.resentment),
    )
    .map(({ id, trust, affinity, resentment }) => {
      const friend = trust >= 63 && affinity >= 58 && resentment < 20;
      const regard =
        resentment >= 32
          ? 'rival'
          : friend
            ? 'friend'
            : resentment >= 18 || trust < 42
              ? 'sour'
              : trust >= 56
                ? 'good'
                : 'even';
      return { id, name: nameOf(id), regard, ...known({ story: storyWith(temper!.stories, id) }) } as const;
    })
    .filter(({ name }) => !silent(name));
}

function chaseOf({ honours }: RecordOfService) {
  const title = titleOf(honours?.[1]);
  const task = title?.tasks.find(({ id }) => id === honours![2]);
  return title && task && { title: title.name, task: task.words, done: honours![3], target: honours![4] };
}

/** Why they fly as they do now. What happened last time is no plan. */
function planOf({ mind }: Pilot) {
  const why = straight(mind?.campaign?.rationale ?? '');
  return /^(?:Our last|We disagreed)/.test(why) ? undefined : why;
}

/** Their mind, with a name for everybody in it who may have one. On an open channel nobody does, and what they make of
 *  the player stays between the two. */
function mindOf({ mind, open }: Loaded, silent: Silent): Life['mind'] {
  if (!mind) return undefined;
  const { you, ...own } = mind;
  if (open) return { ...own, names: {} };
  const ids = JSON.stringify(mind).match(/(?<=")p\d+(?=")/g) ?? [];
  const names = [...new Set(ids)].map((id) => [id, nameOf(Number(id.slice(1)))] as const);
  return { ...own, ...(you && { you }), names: Object.fromEntries(names.filter(([, name]) => !silent(name))) };
}

/** The commander who talks. */
export function selfOf(loaded: Loaded): Life {
  const { pilot, record, crew, now, open } = loaded;
  const hour = Math.floor(now / HOUR);
  const silent = silenced(loaded.contacts);
  const heard = (name: string | undefined) => (name && !silent(name) ? name : undefined);
  const peers = peersOf(record, silent);
  const { campaign, temper, pursuit: path } = record;
  const person = (id: number | undefined) => heard(id === undefined ? undefined : nameOf(id));
  const wish = ambition(record, hour);
  return {
    ...{
      id: pilot.id,
      name: pilot.name,
      role: pilot.role,
      faction: pilot.pledge,
      ship: pilot.vessel,
      shipClass: 'vessel',
    },
    ...{ nerve: temper?.nerve ?? 50, warmth: temper?.warmth ?? 50, loyalty: temper?.loyalty ?? 50 },
    ...{ crew: soldiersOf(loaded), lost: fallenOf(loaded), flights: flightsOf(loaded, silent), peers },
    friends: peers.filter(({ regard }) => regard === 'friend').map(({ name }) => name),
    rivals: peers
      .filter(({ regard }) => regard === 'rival')
      .reverse()
      .map(({ id, name }) => ({ name, ...known({ why: grudge(record, id) }) })),
    mood: pilot.mind?.mood ?? 'Steady',
    ...{ trait: pilot.trait, level: pilot.level, flown: record.sorties, wins: record.wins, credits: record.bank },
    ...{ founder: record.joined === undefined, planet: pilot.planet, doing: pilot.task },
    ...known({
      union: pilot.union || undefined,
      mentor: person(campaign?.mentor),
      trainee: person(campaign?.protege),
      rumor: heard(pilot.mind?.rumor && straight(pilot.mind.rumor)),
      since: record.joined === undefined ? undefined : record.joined * HOUR,
      haunt: path && path[7] > 0 ? onPlanet(path[6]).slice(4) : undefined,
      favorite: temper?.life?.favorite,
      goal: path && GOALS[path[0]],
      aim: path && wish && { days: path[2], why: straight(wish.reason) },
      plan: heard(planOf(pilot)),
      title: titleOf(pilot.title)?.name,
      chase: chaseOf(record),
      saving: record.wishes && straight(pursuit(record, 'cosmetic').split('. ')[0]!.replace(/\.?$/, '.')),
      resting: (temper?.life?.restUntil ?? 0) > hour || undefined,
      unread: !crew || undefined,
      open: open || undefined,
      mind: mindOf(loaded, silent),
    }),
  };
}

/** The player, as this commander knows them: their card with the commander, and the notes kept of them. */
export const listenerOf = (
  name: string,
  faction: string | undefined,
  card: { readonly shared: number; readonly connection?: Pick<Connection, 'trust'> } | undefined,
  notes: readonly Note[] = [],
): Listener => ({
  ...{ name, flown: card?.shared ?? 0, trust: card?.connection?.trust ?? 50, notes },
  ...(faction && { faction }),
});
