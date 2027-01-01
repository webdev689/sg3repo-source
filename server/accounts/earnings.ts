import { unionFlight } from './unionFlight.ts';
/**
 * What missions have paid each commander, all told, and how far each of their titles' tasks is. The room that ran a
 * mission adds to it here (`server/rooms/`), so no page and no file has a say in it. A commander's file and crew each
 * hold how much of it they have had, and take the rest as they are next read: neither can lose any of it, or have any
 * of it twice, whichever is written last.
 */

import { comradeReport } from './commandRecords.ts';
import type { Receipt } from '../../shared/crew/deliveries.ts';
import { careerOf } from '../../shared/crew/commanderCareer.ts';
import { countDeeds, deedsOf, recordAt, type TitleRecord } from '../../shared/crew/titleTasks.ts';
import { addCurrency } from '../../shared/loot.ts';
import { validMissionPay } from '../../shared/missionPay.ts';
import { projectedWallet } from '../../shared/crew/commanderCrew.ts';
import { type CommanderFile, crewOwner, type MissionEarnings } from '../../shared/crew/crewOwner.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { firingBonus, type Sortie, sortieOf } from '../../shared/crew/sortie.ts';
import { type Db, keepBeside } from './database.ts';

interface Gains {
  readonly credits: number;
  readonly alloy: number;
  readonly shards: number;
}
/** When a commander's page was on a mission, in milliseconds since 1970. */
interface Times {
  readonly began: number;
  readonly until: number;
}
interface Fire {
  readonly gun: string;
  readonly bonus: number;
}
export interface Earnings extends Gains, MissionEarnings {
  readonly deliveries?: readonly Receipt[];
  /** When the last missions that gave them anything were flown, and what each gave. A row from before has none. */
  readonly flown?: readonly (Gains & Times & { readonly fire?: readonly Fire[] })[];
  /** A compact history survives removal of settled manifests from the queue. */
  readonly receipts?: readonly Pick<Sortie, 'id' | 'at'>[];
  /** End time of the newest discarded receipt. An older retry cannot become a new award. */
  readonly closedThrough?: number;
  /** Their titles and tasks. A row from before the tasks has none (`titlesOf`). */
  readonly titles?: TitleRecord;
}

/** Only pending manifests need full crew and loot details. A room reads its crew before each launch and again
 *  after paying. Refuse a stalled queue for retry rather than dropping the earliest unclaimed reward. */
const PENDING_MOST = 64;
// Keep overlapping awards for the same horizon as retries. Evicting an earlier payment
// while its receipt is still live can reopen its Credits when later rooms pay small increments.
const RECEIPTS_MOST = 128;
/** How long two missions of one commander's may seem to be flown at once and both be paid in full, milliseconds: no two
 *  rooms' clocks are quite the same, and a page's last word may be late. */
const AT_ONCE_MOST = 60_000;
const TRIES = 3;

const award = (kind: keyof Gains, value: unknown): number => (validMissionPay(kind, value) ? value : 0);

/** What `body` says, the row as it is kept, or nothing yet. */
export const earningsOf = (body: string | null | undefined): Earnings =>
  body ? (JSON.parse(body) as Earnings) : { credits: 0, alloy: 0, shards: 0, sorties: [] };

/** When the mission a room `said` was flown, or null from a room that does not say. */
function timesOf({ began, until }: Readonly<Record<string, unknown>>): Times | null {
  return typeof began === 'number' && typeof until === 'number' ? { began, until } : null;
}

/** What `had` gains by the mission a room `said`. A commander is on two at once only where two pages play as them in
 *  two rooms: together those give the most that either does of each thing. */
function gained({ flown = [] }: Earnings, said: Readonly<Record<string, unknown>>, times: Times | null) {
  const beside = flown.filter(
    ({ began, until }) => times && Math.min(until, times.until) - Math.max(began, times.began) > AT_ONCE_MOST,
  );
  const more = (kind: keyof Gains) =>
    Math.max(0, award(kind, said[kind]) - beside.reduce((sum, { [kind]: gave }) => sum + gave, 0));
  return {
    alone: !beside.length,
    gains: { credits: more('credits'), alloy: more('alloy'), shards: more('shards') },
    previous: beside.flatMap(({ fire }) => fire ?? []),
  };
}

/** Two simultaneous runs cannot duplicate the weapon, cargo or firing XP. The crew still faces both outcomes. */
function unarmed({ weapon: _weapon, team, ...sortie }: Sortie, credits: number): Sortie {
  const cargo = sortie.cargo?.map((pack) => ({
    ...pack,
    items: pack.items
      .filter(({ id }) => !id.startsWith('field-') || id.startsWith('field-scrap'))
      .map(({ found, ...item }) => (found ? { ...item, count: item.count - found } : item)),
  }));
  return {
    ...sortie,
    credits,
    ...(cargo && { cargo }),
    team: team.map((one) => ({ ...one, shots: 0, ...(one.secondary && { secondaryShots: 0 }) })),
  };
}

/** Failed objectives can pay zero Credits and still teach a gun. For overlapping rooms count only the
 *  larger firing bonus per serial. Keep the actual shots so a later paid run still earns its Credit XP. */
function training(sortie: Sortie, previous: readonly Fire[]) {
  const fire: Fire[] = [];
  const credit = (gun?: string, shots?: number) => {
    if (!gun || !shots) return;
    const bonus = firingBonus(shots);
    const prior = Math.max(0, ...previous.filter((entry) => entry.gun === gun).map((entry) => entry.bonus));
    if (bonus > prior) fire.push({ gun, bonus });
    return prior ? Math.max(0, bonus - prior) : undefined;
  };
  const team = sortie.team.map((one) => {
    const creditedShots = credit(one.gun, one.shots);
    const creditedSecondaryShots = credit(one.secondary, one.secondaryShots);
    return {
      ...one,
      ...(creditedShots !== undefined && { creditedShots }),
      ...(creditedSecondaryShots !== undefined && { creditedSecondaryShots }),
    };
  });
  return { kept: { ...sortie, team }, fire };
}

/** Adds what a mission left the commander `account` has in `game` with, its JSON (`server/rooms/missionPay.ts`), once;
 *  false for one who is deleted, whoever has their slot since, or for what is no mission's pay. */
export async function pay(database: Db, account: string, game: string, paid: string): Promise<boolean> {
  const said = JSON.parse(paid) as Record<string, unknown>,
    sortie = sortieOf(said['sortie']);
  if (!sortie) return false;
  // Only a launch owner has a personal soldier. Older receipts without an AI roster can lack pad ownership.
  if (Array.isArray(said['relief']) && said['relief'].length && sortie.team.every((one) => one.id.startsWith('other-')))
    return false;
  const times = timesOf(said);
  for (let tries = 0; tries < TRIES; tries++) {
    const row = await database
      .prepare(
        `SELECT saves.body AS file, json_extract(saves.body, '$.alias') AS alias, json_extract(saves.body, '$.intro.seed') AS seed,
         earnings.body AS body, crews.body AS crew FROM saves
         LEFT JOIN crews ON crews.account_id = saves.account_id AND crews.game = saves.game
         LEFT JOIN earnings ON earnings.account_id = saves.account_id AND earnings.game = saves.game
         WHERE saves.account_id = ?1 AND saves.game = ?2`,
      )
      .bind(account, game)
      .first<{ file: string; alias: string | null; seed: unknown; body: string | null; crew: string | null }>();
    if (!row || row.alias !== said['alias']) return false;
    // A room from before says no seed, and what is no number is none to a room.
    const seed = typeof row.seed === 'number' ? row.seed : null;
    if (said['seed'] !== undefined && said['seed'] !== seed) return false;
    const had = earningsOf(row.body);
    const receipts = [...(had.receipts ?? had.sorties.map(({ id, at }) => ({ id, at })))];
    if (sortie.at <= (had.closedThrough ?? -1) || receipts.some(({ id }) => id === sortie.id)) return true;
    const crew = row.crew ? (JSON.parse(row.crew) as Roster) : null;
    const pending = had.sorties.slice(had.sorties.findIndex(({ id }) => id === crew?.settledFlight) + 1);
    if (pending.length >= PENDING_MOST) throw Error('Crew settlement has not caught up with mission pay.');
    // Different rooms may finish out of order. The receipt clock bounds retries, never the order of debriefs.
    receipts.push({ id: sortie.id, at: sortie.at });
    receipts.sort((a, b) => b.at - a.at);
    const closedThrough = receipts.splice(RECEIPTS_MOST)[0]?.at ?? had.closedThrough;
    const { alone, gains, previous } = gained(had, said, times);
    const { kept, fire } = training(
      gains.credits < award('credits', said['credits'])
        ? unarmed(sortie, gains.credits)
        : { ...sortie, credits: gains.credits },
      previous,
    );
    const profile = JSON.parse(row.file) as Profile;
    // Two pages that play one commander at once do no task twice.
    const deeds = alone ? deedsOf(said['deeds']) : null;
    const titles = titlesOf(profile, had);
    const gave = times && (gains.credits || gains.alloy || gains.shards || fire.length || deeds);
    const sum = (kind: keyof Gains) => addCurrency(had[kind], gains[kind]);
    const next: Earnings = {
      ...{ credits: sum('credits'), alloy: sum('alloy'), shards: sum('shards') },
      sorties: [...pending, kept],
      ...(had.deliveries && { deliveries: had.deliveries }),
      receipts,
      ...(closedThrough !== undefined && { closedThrough }),
      titles: deeds ? countDeeds(titles, deeds) : titles,
      flown: [...(had.flown ?? []), ...(gave ? [{ ...times, ...gains, ...(fire.length && { fire }) }] : [])].slice(
        -RECEIPTS_MOST,
      ),
    };
    // Both the campaign and the spendable wallet must be able to settle a receipt, including earlier unpaid gains.
    const owner = crewOwner(deposit(profile, next) ?? profile, next);
    if (owner) projectedWallet(crew, owner);
    if (
      await keepBeside(
        database,
        'earnings',
        account,
        game,
        JSON.stringify(next),
        row.body,
        row.file,
        undefined,
        row.crew,
        alone
          ? comradeReport(
              database,
              account,
              game,
              sortie,
              said['relief'],
              JSON.stringify(next),
              said['reliefPads'],
              times?.began,
              said['reliefPay'],
              { alloy: said['alloy'], shards: said['shards'], deeds },
            )
          : undefined,
        deeds && times ? unionFlight(database, account, game, sortie, said, deeds, JSON.stringify(next)) : undefined,
      )
    )
      return true;
  }
  // The room asks again: it is as an outage to it.
  throw new Error('what a mission paid could not be added');
}

/** A commander's `file`, its JSON, with what missions have paid since it was written in its bank, and the titles that
 *  are theirs, where they have any. */
export function paidUp(file: string, body: string | null | undefined): string {
  const had = earningsOf(body);
  const { titles: said, ...profile } = JSON.parse(file) as Profile;
  const paid = had.credits || had.alloy ? deposit(profile, had) : undefined;
  const { earned } = titlesOf(profile, had);
  if (!paid && !earned.length && said === undefined) return file;
  return JSON.stringify({ ...(paid ?? profile), ...(earned.length && { titles: earned }) });
}

/** The titles and tasks of the commander with `profile`: until a mission first counts for them, what their level had
 *  given them, before that mission's pay. */
export function titlesOf(profile: Profile, had: Earnings): TitleRecord {
  if (had.titles) return had.titles;
  const { haul } = deposit(profile, had) ?? profile;
  return recordAt(careerOf(haul?.bank?.credits ?? 0).level);
}

export type Profile = CommanderFile & {
  readonly cleared?: boolean;
  /** Only `paidUp` says them: no file does. */
  readonly titles?: readonly number[];
  readonly haul?: {
    readonly bank: { readonly credits?: number; readonly alloy?: number };
    readonly paid?: readonly number[];
    readonly field?: { readonly credits?: number; readonly alloy?: number };
    readonly claims?: readonly number[];
  };
};

function deposit(said: Profile, { credits, alloy }: Gains) {
  const { haul } = said;
  const [had = 0, held = 0] = haul?.paid ?? [];
  if (had === credits && held === alloy) return;
  const bank = {
    ...haul?.bank,
    credits: addCurrency(haul?.bank?.credits ?? 0, Math.max(0, credits - had)),
    alloy: addCurrency(haul?.bank?.alloy ?? 0, Math.max(0, alloy - held)),
  };
  // A saved checkpoint can still have physical drops waiting for extraction. Reserve room without
  // crediting those drops here. A cleared file or one with no pickup receipts has no pending haul.
  if (!said.cleared && haul?.claims?.length && haul.claims.at(-1)) {
    addCurrency(bank.credits, haul.field?.credits ?? 0);
    addCurrency(bank.alloy, haul.field?.alloy ?? 0);
  }
  return { ...said, haul: { ...haul, bank, paid: [credits, alloy] } };
}
