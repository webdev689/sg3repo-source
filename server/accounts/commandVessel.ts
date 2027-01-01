import { kitAdvice } from './commandTrends.ts';
import { wishlist } from './commandGoals.ts';
import { motivation, spending, tradeHistory } from './commandAmbition.ts';
// The public watch only needs readiness and the pilot's career. Serial numbers, purchases,
// balances, packs and medical histories stay in the vessel, including across worker restarts.
import { habits } from './commandHabits.ts';
import type { Pilot } from '../../shared/commanders.ts';
import { addCurrency } from '../../shared/loot.ts';
import { LEVEL_ALLOY } from '../../shared/modulePrices.ts';
import type { Deeds, TitleRecord } from '../../shared/crew/titleTasks.ts';
import { earn, projectHonours } from './commandHonours.ts';
import type { PilotPayment } from '../../shared/crew/commandPayment.ts';
import { spareCargo } from '../../shared/crew/cargo.ts';
import { grantService } from '../../shared/crew/debrief.ts';
import { mustered } from '../../shared/crew/muster.ts';
import { utcDay } from '../../shared/crew/recruitDesk.ts';
import {
  aboard,
  fitsRecruit,
  hire,
  keepManned,
  newRoster,
  pledge,
  refresh,
  type Roster,
} from '../../shared/crew/recruitRoster.ts';
import { ledger, policy } from './commandCampaign.ts';
import { settlePilot } from './commandDebrief.ts';
import { attachment } from './commandExperience.ts';
import { equipCrew, provision } from './commandMarket.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { HOUR } from './limits.ts';

export interface Vessel {
  titles?: TitleRecord;
  crew: Roster;
  alloy: number;
  day: number;
  through: number;
  modules: number;
  // A launch can migrate a ship in the middle of a watch. Retain the mapping until
  // its first hourly save also commits the corresponding social record.
  intake?: [former: number, serial: number, call: string][];
}

// A day can turn before a pilot's private vessel is loaded. The database
// still contains yesterday's balance until the entire watch commits. Keep
// this override on the in-flight record only, never on the public checkpoint.
type WatchUpdate = Pick<Roster, 'credits' | 'unionKit'>;
const staged = new WeakMap<RecordOfService, WatchUpdate>();
function applyWatch(crew: Roster, { credits, unionKit }: WatchUpdate) {
  crew.credits = credits;
  // Never add an empty slot to a vessel that has not received Union gear.
  if (unionKit || crew.unionKit !== undefined) crew.unionKit = unionKit ?? null;
}
export function stageWatch(record: RecordOfService, kit: Roster['unionKit']) {
  const pending = { credits: record.bank, unionKit: kit ?? null };
  if (record.hold) applyWatch(record.hold.crew, pending);
  else staged.set(record, pending);
}
export function clearWatch(record: RecordOfService) {
  staged.delete(record);
}

type Identity = Pick<Pilot, 'name' | 'role' | 'seed' | 'pledge'>;

// Pre-inventory records already paid for four enlistments. Port those berths once through
// the faction issuer. The first roster is today's intake. Don't roll decades of missed offers.
export function enlist(record: RecordOfService, pilot: Identity, now: number): Vessel {
  const old = record.crew;
  const crew = pledge(newRoster(pilot.name), pilot.pledge, 0, now, { seed: pilot.seed, points: old[0]?.[1] ?? 0 });
  crew.recruitDay = utcDay(pilot.name, pilot.pledge, now);
  crew.banked = record.xp;
  crew.credits = record.bank;
  crew.offers = Math.max(0, old.length - 1);
  for (const [position, [due, points]] of old.entries()) {
    if (position) {
      hire(crew, crew.candidates[0]!, 'offer', now);
      grantService(crew.soldiers[position]!, points, 'Prior service');
    }
    crew.soldiers[position]!.recoveryUntil = due * HOUR;
  }
  const intake = old.map((entry, index): [number, number, string] => {
    const person = crew.soldiers[index]!;
    return [entry[2], person.serial, person.call];
  });
  const vessel = { crew, alloy: 0, day: -1, through: 0, modules: record.modules, intake };
  record.hold = vessel;
  reconnect(record);
  return vessel;
}

// Reconcile the pre-inventory IDs once, before replaying the first live return.
// The original shared-room veteran used the sentinel -1.
export function reconnect(record: RecordOfService) {
  const { intake, crew } = record.hold!;
  const pending = staged.get(record);
  if (pending) {
    applyWatch(crew, pending);
    clearWatch(record);
  }
  const before = record.temper?.field;
  if (intake && before) {
    const match = (serial: number) => (serial === -1 ? intake[0] : intake.find((row) => row[0] === serial));
    // The original room recruit and the first simulated berth can refer to the same
    // soldier. Preserve their strongest attachment once, including on a second load.
    const bonds = new Map<number, number>();
    for (const [serial, score] of before.bonds) {
      const known = before.calls?.some(([id]) => id === serial);
      const next = known ? serial : match(serial)?.[1];
      if (next !== undefined) bonds.set(next, Math.max(bonds.get(next) ?? 0, score));
    }
    before.bonds = [...bonds];
    for (const battle of before.past) {
      if (battle[6] !== undefined) continue;
      const member = match(battle[3]);
      if (member) {
        battle[3] = member[1];
        battle[6] = member[2];
      }
    }
  }
  project(record);
}

// No separate AI wallet. These are the compact read model used in planning and on the bridge.
export function project(record: RecordOfService, hour?: number) {
  const { crew, modules } = record.hold!;
  record.modules = modules;
  const onboard = aboard(crew);
  record.bank = crew.credits;
  record.crew = onboard.map((person) => [Math.ceil(person.recoveryUntil / HOUR), person.points, person.serial]);
  record.kit = 0;
  for (const person of onboard) {
    const gun = crew.guns.find((one) => one.id === person.weapon && !one.lost);
    if (typeof gun?.rarity === 'number') record.kit = Math.max(record.kit, gun.rarity);
  }
  ledger(record).stock = Math.min(3, spareCargo(crew, 'material'));
  projectHonours(record);
  wishlist(record, hour);
  const mind = record.temper?.field;
  if (mind) {
    mind.bonds = mind.bonds.filter(([serial]) => onboard.some((member) => member.serial === serial));
    if (mind.bonds.length)
      mind.calls = mind.bonds.map(([serial]) => [serial, onboard.find((member) => member.serial === serial)!.call]);
    else delete mind.calls;
  }
}

export function prepare(record: RecordOfService, pilot: Identity, now: number, level?: number, frozen = false) {
  // A reconnect can inspect an existing launch across midnight, but it cannot
  // recruit, rotate a loan, or spend the next day's supplies during that flight.
  if (frozen && !record.hold) return;
  const vessel = record.hold ?? enlist(record, pilot, now);
  const { crew } = vessel;
  const day = utcDay(pilot.name, pilot.pledge, now);
  const hour = Math.floor(now / HOUR);
  const plan = policy(record, hour);
  const training =
    (record.temper!.goal === 'Train the crew' || motivation(record).recruit || record.campaign?.mentor !== undefined) &&
    level !== undefined &&
    level < 3 &&
    plan.danger >= 0;
  const score = (member: Roster['soldiers'][number]) =>
    training ? -member.points : member.points + attachment(record.temper!, member.serial);
  const ready = () =>
    aboard(crew)
      .filter((person) => person.recoveryUntil <= now)
      .sort((first, second) => score(second) - score(first));
  let hired = false;
  if (!frozen && crew.soldiers.filter((person) => person.status === 'active').length < 4) {
    refresh(crew, day);
    while (crew.soldiers.filter((person) => person.status === 'active').length < 4) {
      const saving = ready().some((member) => !member.loan) ? plan.reserve : 0;
      const candidate = crew.candidates.find(
        (person) =>
          fitsRecruit(crew, person) && (crew.offers || crew.replacements || crew.credits >= person.price + saving),
      );
      if (!candidate) break;
      hire(crew, candidate, crew.replacements ? 'replacement' : crew.offers ? 'offer' : 'credits', now);
      hired = true;
    }
  }
  if (!frozen) keepManned(crew, now);
  const preferred = ready()[0]?.id;
  const tastes = () => ({ ...habits(record, hour), ...kitAdvice(record, hour, pilot.role) });
  if (!frozen && day > vessel.day) {
    const before = crew.credits;
    provision(
      crew,
      pilot.role,
      now,
      preferred,
      Math.max(0, plan.reserve + spending(record)),
      tastes(),
      wishlist(record, hour),
    );
    tradeHistory(record, before, crew.credits, spareCargo(crew, 'material'));
    vessel.day = day;
  } else if (hired) equipCrew(crew, pilot.role, preferred, tastes());
  if (!frozen) project(record, hour);
  const lineup = mustered(crew, now);
  if (!lineup) return;
  const issued =
    lineup.crew.find((row) => !row.unfit && row.person.id === preferred) ?? lineup.crew.find((row) => !row.unfit);
  if (!issued?.gun) return;
  const member = crew.soldiers.find((person) => person.id === issued.person.id)!;
  return { issued, supplies: lineup.supplies, member };
}

export function settle(record: RecordOfService, payment: PilotPayment & { deeds?: Deeds }) {
  const vessel = record.hold!;
  const { crew } = vessel;
  const member = crew.soldiers.find((person) => payment.sortie.team.some((sent) => sent.id === person.id));
  if (!member || !settlePilot(crew, payment)) return;
  earn(record, payment.sortie, payment.deeds);
  vessel.alloy = addCurrency(vessel.alloy, payment.alloy);
  // The pilot alternates bays, drives and bridge. Each level uses the same Alloy price as the ship screen.
  const price = LEVEL_ALLOY[Math.floor(vessel.modules / 3)];
  if (price !== undefined && vessel.alloy >= price) {
    vessel.alloy -= price;
    vessel.modules++;
  }
  const outcome = crew.reports[0]?.results.find((row) => row.id === member.id)?.outcome;
  project(record);
  return { member, injury: !!outcome && outcome !== 'fit', dead: outcome === 'dead' };
}
