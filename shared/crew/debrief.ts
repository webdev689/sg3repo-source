// What a commander's crew takes from a mission once it is over: who came back and how, their service points and rank,
// the effects that stay with them, and the fallen's place in the memorial. Sol Court Recruits v2's debrief, for the
// people of one commander's crew: whoever else went is worked out the same way for what they did to each other.
import type { Archetype } from '../armory.ts';
import { type Recovered, recover, settleArmory } from './recovery.ts';
import { removeGun } from './storage.ts';
import { say } from './crewLines.ts';
import {
  advanceEffects,
  type Checkup,
  diagnose,
  type Effect,
  effectFor,
  HEALS,
  poolOf,
  SOONER,
  TICKETS,
} from './medical.ts';
import { roll } from './recruitIdentity.ts';
import { type Applicant, deployed, issue, keepManned, returnLoan, type Roster } from './recruitRoster.ts';
import { rankForService, rankNames, serviceThresholds } from './serviceRank.ts';
import type { Sent, Sortie } from './sortie.ts';
import { CARE, unlink } from './training.ts';
import { storeFind } from './weaponFind.ts';

export interface Settled extends Omit<Sent, 'name' | 'lastStand' | 'limb' | 'gun' | 'secondary'>, Checkup {
  readonly points: number;
  readonly rank: string;
  readonly effect?: Effect;
}
export interface Report extends Omit<Sortie, 'team' | 'weapon' | 'cargo'> {
  readonly success: boolean;
  /** This commander's own who went. */
  readonly results: readonly Settled[];
  /** Those it brought closer to duty, and by how many milliseconds. */
  readonly saved: readonly { readonly call: string; readonly sooner: number }[];
  /** The first weapon brought home, and what the spares it left no room for were recycled from. */
  readonly found?: {
    readonly variant: number;
    readonly archetype?: Archetype;
    readonly tier: number;
    readonly recycled?: readonly number[];
    readonly converted?: boolean;
  };
  /** Every loose weapon carried home. Older reports name only the first. */
  readonly recovered?: Recovered['weapons'];
  /** What came home for the workshop. */
  readonly loot?: Recovered['loot'];
  /** The serials that stayed there. */
  readonly lost?: Recovered['lost'];
}
/** One who died, as the vessel remembers them. */
export interface Fallen {
  readonly id: string;
  readonly call: string;
  readonly name: string;
  readonly faction: string;
  readonly seed: number;
  readonly rank: string;
  readonly missions: number;
  readonly kills: number;
  readonly rescues: number;
  readonly at: number;
  readonly mission: string;
  readonly place: string;
  readonly cause: string;
  /** Who came back from it, who of them left a message, and what was said. */
  readonly survivors: readonly string[];
  readonly authors: readonly string[];
  readonly messages: string[];
  reply?: string;
}

/** The reports a crew keeps, the newest first, and the lines of a Starfarer's record. The settlement cursor is
 *  independent of how many of these reports still fit. */
export const REPORTS_MOST = 12;
const RECORD_MOST = 40;

interface Member {
  readonly sent: Sent;
  readonly person: Applicant | undefined;
  readonly found: Checkup;
}

const write = (person: Applicant, line: string) => {
  person.record.unshift(line);
  person.record.splice(RECORD_MOST);
};
const named = ({ name, call }: Pick<Sent, 'name' | 'call'>) => `${name} “${call}”`;

/** Those off duty at `ended`, each a little nearer to it for someone else's mission. */
function hasten(crew: Roster, away: ReadonlySet<string>, ended: number): Report['saved'] {
  return crew.soldiers.flatMap((person) => {
    const sooner = Math.min(person.recoveryUntil - ended, SOONER);
    if (person.status !== 'active' || sooner <= 0 || away.has(person.id)) return [];
    person.recoveryUntil -= sooner;
    return [{ call: person.call, sooner }];
  });
}

/** Their service: a point for the primary objective, and for getting out another, one more from Hard and two on Grim. A
 *  Veteran's care adds to that once. */
function serve(
  person: Applicant,
  { status }: Sent,
  { primary, place, level = 0 }: Sortie,
  team: readonly Member[],
): number {
  if (person.loan || !primary) return 0;
  const out = status !== 'left';
  let points = out ? 2 + Math.floor(level / 2) : 1;
  const mentor = team.find(({ sent }) => sent.id === person.mentor && sent.status !== 'left');
  if (mentor && out && !person.mentored && person.points < serviceThresholds[2]) {
    points += CARE;
    person.mentored = true;
    write(person, `Trained with ${mentor.sent.call} · ${CARE} extra points`);
    delete person.mentor;
  }
  grantService(person, points, place);
  return points;
}

/** Missions and individual commendations share promotions, record limits and mentorship eligibility. */
export function grantService(person: Applicant, points: number, place: string, commendation = false) {
  if (commendation) write(person, `${place} · +${points} service XP`);
  person.points += points;
  const rank = rankNames[rankForService(person.points)];
  if (person.rank !== rank) write(person, `Promoted to ${rank} · ${place}`);
  person.rank = rank;
  if (person.points >= serviceThresholds[2]) delete person.mentor;
}

/** The weapons that whoever was left behind went with are gone for good, bought or issued. Answers who has none for it,
 *  those who went first: they, or whoever was handed theirs since. */
function loseGuns(crew: Roster, sortie: Sortie, own: readonly (Member & { person: Applicant })[]): Applicant[] {
  const left = own.filter(({ sent }) => sent.status === 'left');
  // Old rooms did not name serials. A tracked pad with no serial went with an unowned starter,
  // so a weapon issued meanwhile cannot be the one left behind.
  const lost = new Set(
    left.flatMap(({ sent, person }) => {
      const pack = sortie.cargo?.find((entry) => entry.id === sent.id);
      const primary = sent.gun ?? pack?.equipped ?? (sent.shots === undefined ? person.weapon : '');
      const secondary = sent.secondary ?? pack?.secondary;
      return secondary ? [primary, secondary] : [primary];
    }),
  );
  for (const id of lost) if (id) removeGun(crew, id);
  const everyone = new Set([...own.map(({ person }) => person), ...crew.soldiers]);
  // A serial may have changed hands or slots while the room was running.
  for (const person of everyone) if (person.secondary && lost.has(person.secondary)) delete person.secondary;
  const unarmed = [...everyone].filter((person) =>
    person.weapon ? lost.has(person.weapon) : left.some((member) => member.person === person),
  );
  for (const person of unarmed) person.weapon = '';
  return unarmed;
}

function treat(person: Applicant, found: Checkup, effect: Effect | undefined, { place }: Sortie, ended: number) {
  person.effects = advanceEffects(person.effects, effect);
  person.recoveryUntil = found.injury ? ended + HEALS : 0;
  person.injury = found.injury;
  if (!found.injury) return;
  if (found.outcome === 'bionic') person.bionics.push(found.limb!);
  const times = (person.injuries[found.injury] ?? 0) + 1;
  person.injuries[found.injury] = times;
  write(person, `${place} · ${found.injury}${times > 1 ? ` · Repeat ${times}` : ''}`);
}

const extraction = { standing: 'Extracted standing', carried: 'Carried to extraction', left: 'Left behind' } as const;

function settle(
  member: Member & { person: Applicant },
  team: readonly Member[],
  sortie: Sortie,
  ended: number,
): Settled {
  const { person, sent, found } = member;
  const seen = ({ sent: one, found: how }: Member) => ({ ...one, ...how });
  const all = team.map(seen);
  const pool = poolOf(all[team.indexOf(member)]!, all, sortie.primary);
  const ticket = Math.floor(roll(sent.id, sortie.id, 'effect') * TICKETS);
  const effect = pool ? effectFor(pool, ticket, sortie.id, found.limb) : undefined;
  person.missions++;
  person.kills += sent.kills;
  person.rescues += sent.rescued.length;
  const title = `#${person.missions} · ${sortie.place} · ${sortie.objective}`;
  person.firstMission ||= title;
  person.latestMission = title;
  write(person, `${title} · ${extraction[sent.status]}`);
  const points = serve(person, sent, sortie, team);
  if (found.outcome !== 'dead') treat(person, found, effect, sortie, ended);
  delete person.conversation;
  if (effect?.id === 'E7')
    person.conversation = say(person.personality, 'quiet').replace('{place}', () => sortie.place);
  const { id, call, status, maxHp, damage, downs, kills, rescued, cause, site } = sent;
  return {
    ...{ id, call, status, maxHp, damage, downs, kills, rescued, cause, site, ...found, points, rank: person.rank },
    ...(sent.shots !== undefined && { shots: sent.shots }),
    ...(sent.secondaryShots !== undefined && { secondaryShots: sent.secondaryShots }),
    ...(effect && { effect }),
  };
}

/** Whoever raised or carried another out, and they, remember it. */
function remember(team: readonly Member[], { place }: Sortie) {
  for (const { sent, person } of team)
    for (const id of sent.rescued) {
      const other = team.find((each) => each.sent.id === id)!;
      const line = `${named(sent)} rescued ${named(other.sent)} · ${place}`;
      for (const [who, rescuer] of [
        [person, true],
        [other.person, false],
      ] as const) {
        if (!who) continue;
        write(who, line);
        who.memories = [{ other: rescuer ? id : sent.id, rescuer }];
      }
    }
}

/** The fallen leave the crew for its memorial, and what they carried out stays in the armory. */
function memorialize(
  crew: Roster,
  { person, sent }: Member & { person: Applicant },
  own: readonly Member[],
  sortie: Sortie,
  ended: number,
) {
  unlink(crew, person.id);
  crew.soldiers = crew.soldiers.filter(({ id }) => id !== person.id);
  crew.squad = crew.squad.filter((id) => id !== person.id);
  crew.guns = crew.guns.filter(({ loanTo }) => loanTo !== person.id);
  for (const gun of crew.guns) if (gun['issuedTo'] === person.id) delete gun['issuedTo'];
  const survivors = own.flatMap(({ person: one, found }) => (one && found.outcome !== 'dead' ? [one] : []));
  const authors = survivors.filter(({ effects }) =>
    effects.some(({ id, mission }) => id === 'E4' && mission === sortie.id),
  );
  const { id, call, name, faction, seed, rank, missions, kills, rescues } = person;
  crew.memorial.unshift({
    ...{ id, call, name, faction, seed, rank, missions, kills, rescues, at: ended, mission: sortie.id },
    place: sortie.place,
    cause: sent.cause || 'Unknown',
    survivors: survivors.map((one) => one.id),
    authors: authors.map((one) => one.id),
    messages: authors.map((one) => `${one.call} · ${say(one.personality, 'memorial')}`),
  });
}

/** Keeps `report`, with what those before the last few came to, and lets go of the loans none of them names. */
function file(crew: Roster, report: Report, pending: readonly Sortie[]) {
  crew.reports.unshift(report);
  for (const { success, results } of crew.reports.splice(REPORTS_MOST)) {
    const { missions, wins, kills, rescues } = crew.tally ?? { missions: 0, wins: 0, kills: 0, rescues: 0 };
    crew.tally = {
      missions: missions + 1,
      wins: wins + Number(success),
      kills: results.reduce((sum, each) => sum + each.kills, kills),
      rescues: results.reduce((sum, each) => sum + each.rescued.length, rescues),
    };
  }
  const told = new Set(crew.reports.flatMap(({ results }) => results.map(({ id }) => id)));
  // A returned loan may still be out in a different room. Keep it for the report window,
  // and always through the last pending mission that names it, even on a long reconnect.
  for (const { team } of pending) for (const { id } of team) told.add(id);
  const cutoff = crew.reports.length === REPORTS_MOST ? crew.reports.at(-1)!.at : -1;
  const gone = new Set(
    crew.soldiers.flatMap(({ id, loan, status, revokedAt }) =>
      loan && status === 'retired' && !told.has(id) && !(typeof revokedAt === 'number' && revokedAt >= cutoff)
        ? [id]
        : [],
    ),
  );
  crew.soldiers = crew.soldiers.filter(({ id }) => !gone.has(id));
  crew.guns = crew.guns.filter(({ loanTo }) => !gone.has(loanTo as string));
}

/** Settles `sortie` with `crew`, once: whether it did. It is nothing to a crew that has settled it already, or that
 *  had no one there. */
export function debrief(crew: Roster, sortie: Sortie, now: number, pending: readonly Sortie[] = []): boolean {
  if (crew.reports.some(({ id }) => id === sortie.id)) return false;
  // Someone is off duty from the mission's end, however long after it their crew hears of it.
  const ended = Math.min(sortie.at, now);
  const people = new Map(deployed(crew).map((person) => [person.id, person]));
  const team = sortie.team.map((sent, pad): Member => {
    const person = people.get(sent.id);
    return { sent, person, found: diagnose(sent, person?.bionics ?? [], sortie.id, pad) };
  });
  const own = team.filter((member): member is Member & { person: Applicant } => !!member.person);
  if (!own.length) return false;
  const cargo = sortie.cargo && recover(crew, sortie);
  const saved = hasten(crew, new Set(own.map(({ sent }) => sent.id)), ended);
  const results = own.map((member) => settle(member, team, sortie, ended));
  remember(team, sortie);
  const unarmed = loseGuns(crew, sortie, own);
  // Only once everyone who went has their points, as a mentor's are given to their junior too.
  for (const member of own) if (member.found.outcome === 'dead') memorialize(crew, member, own, sortie, ended);
  // Standard issue is free to those who live.
  for (const person of unarmed) if (person.status === 'active' && crew.soldiers.includes(person)) issue(crew, person);
  // Even if a desk stowed one meanwhile, the serials that flew are never surplus.
  const flights = [sortie, ...pending];
  const brought = cargo && settleArmory(crew, flights, cargo);
  const { id, place, objective, primary, credits, weapon } = sortie;
  const home = own.some(({ sent }) => sent.status !== 'left');
  const [first] = brought?.weapons ?? [];
  const find = brought ? first : home && weapon !== undefined ? storeFind(crew, sortie, weapon, flights) : undefined;
  const found = {
    ...(find && { found: { ...find, ...(brought?.recycled.length && { recycled: brought.recycled }) } }),
    ...(first && { recovered: brought!.weapons }),
    ...(brought?.loot.length && { loot: brought.loot }),
    ...(brought?.lost.length && { lost: brought.lost }),
  };
  const success = primary && sortie.team.some(({ status }) => status === 'standing');
  file(
    crew,
    {
      id,
      at: ended,
      place,
      objective,
      primary,
      credits,
      success,
      results,
      saved,
      ...found,
    },
    pending,
  );
  // Whoever is fit goes first, and the reserves step up to the places of the fallen.
  const fit = (who: string) => (people.get(who)?.recoveryUntil ?? 0) <= now;
  const reserves = crew.soldiers.flatMap((one) =>
    one.status === 'active' && !crew.squad.includes(one.id) && fit(one.id) ? [one.id] : [],
  );
  crew.squad = [...crew.squad.filter(fit), ...crew.squad.filter((who) => !fit(who))];
  crew.squad.push(...reserves.slice(0, 4 - crew.squad.length));
  if (own.some(({ person, found }) => person.status === 'loan' && found.injury)) returnLoan(crew, now);
  keepManned(crew, now);
  return true;
}
