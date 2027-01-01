// The mission an AI commander plans, for the player who answered their listing or took up their invitation. It is kept
// with the reservation, so it stands until the two have flown it or its front closes, whatever the hour.
import type { Foundry } from '../../shared/armory.ts';
import { challenges, type Connection, type Lead, type Pilot } from '../../shared/commanders.ts';
import { careerOf, hardestAt } from '../../shared/crew/commanderCareer.ts';
import { type MissionKind, siteAt } from '../../shared/rooms/rally.ts';
import { hasGround } from '../../shared/war/galaxy.ts';
import { causeOf, kindsOf } from '../../shared/war/cause.ts';
import { type Front, isContest, type War } from '../../shared/war/war.ts';
import { soughtKind } from './commandGoals.ts';
import { grade, identity, type RecordOfService } from './commandPopulation.ts';
import { posting } from './commandPosting.ts';
import { roll, seedOf } from './commandTemper.ts';
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';
import { theWar } from './war.ts';

const kinds: Readonly<Record<string, MissionKind>> = {
  Conquest: 'conquest',
  Defense: 'hold',
  Operation: 'open',
  Expedition: 'expedition',
};
/** How long they look at the chart before they choose, milliseconds. */
const THINKS = 20_000;
const orderOf = (kind: MissionKind) => Object.keys(kinds).find((name) => kinds[name] === kind)!;

/** What is kept of it: the plan, and how many runs the two had flown together as it was made. */
type Kept = Omit<Lead, 'by' | 'ready'> & { readonly runs: number };
interface Seat {
  readonly pilot: string;
  readonly since: number;
  readonly plan: string | null;
}
interface Player {
  readonly pledge: Foundry | null;
  readonly credits: number;
}
interface Known {
  readonly history: number;
  readonly feeling?: Connection;
}

/** The reservation of whoever leads: the last to have been answered. */
export const leading = <Each extends Seat>(assigned: readonly Each[]) => assigned.findLast(({ plan }) => plan !== null);

/** The fronts the two can fly to together, by the rule the room opens its pads by. */
const openTo = ({ pledge }: Player, own: Foundry, war: War) =>
  war.fronts.filter(
    (front) =>
      hasGround(front.region) &&
      (!isContest(front) || pledge === own) &&
      typeof causeOf(war, front.region, kindsOf(front)[0], [pledge]) !== 'string',
  );

/** What they plan next: the run they had posted, or the front they would choose for themselves, never the one the two
 *  have just flown while there is another. It is as hard as the two agreed, or as they would fly it, and no harder
 *  than the player's own level opens. */
function draft(index: number, record: RecordOfService, war: War, now: number, own: Player, known?: Known, last?: Kept) {
  const hour = Math.floor(now / HOUR),
    fronts = openTo(own, identity(index).pledge, war),
    fresh = fronts.filter(({ region }) => region !== last?.at);
  const posted: Front | undefined = last ? undefined : fronts.find(({ region }) => region === record.front);
  const front = posted ?? posting(index, hour, fresh.length ? fresh : fronts, '', record);
  if (!front) return;
  const may = kindsOf(front),
    runs = known?.history ?? 0,
    wanted = posted && kinds[record.order],
    kind =
      wanted && may.includes(wanted)
        ? wanted
        : (soughtKind(record, may) ?? may[roll(seedOf(index) + runs) % may.length]!),
    agreed = known?.feeling?.promise?.difficulty,
    level = Math.min(
      agreed ? challenges.indexOf(agreed) : grade(index, record, hour),
      hardestAt(careerOf(own.credits).level),
    );
  return { at: front.region, kind, level, made: now, runs } satisfies Kept;
}

/** The plan of whoever leads among the player's `assigned`, made or made anew where there is none that stands. */
export async function leadOf(
  database: Db,
  own: string,
  player: Player,
  assigned: readonly Seat[],
  ties: ReadonlyMap<string, Known>,
  records: readonly RecordOfService[],
  now: number,
): Promise<Lead | undefined> {
  const seat = leading(assigned);
  if (!seat) return;
  const war = await theWar(database, now),
    index = Number(seat.pilot.slice(1)),
    known = ties.get(seat.pilot),
    kept = seat.plan ? (JSON.parse(seat.plan) as Kept) : undefined;
  if (!records[index]) return;
  const open = openTo(player, identity(index).pledge, war).find(({ region }) => region === kept?.at);
  let plan = kept;
  if (!kept || !open || !kindsOf(open).includes(kept.kind) || kept.runs !== (known?.history ?? 0)) {
    plan = draft(index, records[index], war, now, player, known, kept);
    await database
      .prepare('UPDATE command_duty SET plan = ?4 WHERE owner = ?1 AND pilot = ?2 AND since = ?3')
      .bind(own, seat.pilot, seat.since, plan ? JSON.stringify(plan) : '')
      .run();
  }
  return plan ? leadBy(seat.pilot, plan, now) : undefined;
}

const leadBy = (pilot: string, { at, kind, level, made }: Kept, now: number): Lead => ({
  ...{ by: pilot, at, kind, level, made },
  ready: now - made >= THINKS,
});

/** The plan kept for `party`, as its chat may say it while a member reads, whom Social does not tell. */
export async function keptLead(database: Db, party: readonly Pilot[], now: number): Promise<Lead | undefined> {
  const seat = await database
    .prepare(
      `SELECT pilot, plan FROM command_duty WHERE pilot IN (SELECT value FROM json_each(?1)) AND until > ?2
         AND plan IS NOT NULL ORDER BY automatic DESC, since DESC, pilot DESC LIMIT 1`,
    )
    .bind(JSON.stringify(party.map(({ id }) => id)), now)
    .first<Pick<Seat, 'pilot' | 'plan'>>();
  return seat?.plan ? leadBy(seat.pilot, JSON.parse(seat.plan) as Kept, now) : undefined;
}

/** What they say of it, asked where the squad is going. */
export function tellLead({ at, kind, level }: Lead): string {
  const { site, world } = siteAt(at);
  return `${orderOf(kind)} at ${site}, ${world}. ${challenges[level]!}. See you at the pads.`;
}
