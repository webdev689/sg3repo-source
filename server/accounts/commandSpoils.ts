// A watch supplies an outcome, not a room replay. Simulate the search and extraction decisions here.
// Rolls, item grades, pack moves, payout, ownership and medical consequences stay with the player rules.
import { deedsAt, evidenceOf, type MissionResult } from '../../shared/crew/missionDeeds.ts';
import type { Planned } from '../../shared/rooms/rally.ts';
import { aid } from './commandAid.ts';
import { hasHunt } from './commandOrdersField.ts';
import { objectivesAt } from './commandObjectives.ts';
import type { Deeds } from '../../shared/crew/titleTasks.ts';
import { type CargoGrid, type CargoItem, countsAsGear, moveCargo, transferFit } from '../../shared/cargo.ts';
import { objectives, type PilotResult, type PilotPayment, pilotPayment } from '../../shared/crew/commandPayment.ts';
import { flightCargo } from '../../shared/crew/flightCargo.ts';
import type { Mustered } from '../../shared/crew/muster.ts';
import { roll } from '../../shared/crew/recruitIdentity.ts';
import { type MissionKind, PADS } from '../../shared/rooms/rally.ts';
import { findsAt, pile } from '../../shared/missionPay.ts';
import { HOUR } from './limits.ts';

interface Watch {
  hour: number;
  region: string;
  order: string;
  level: number;
  won: boolean;
  plan?: Planned;
  /** Unreserved vessel slots at launch, in pad order. */
  room?: readonly number[];
}

const kinds = Object.keys(objectives) as MissionKind[];
// The share searched in the economy pacing tests. As on the ground, finding something guarantees no pack space.
const SEARCH = 0.7;
// spoils.rs keeps just one Shard pile in one flight out of four.
const SHARD_FREQUENCY = 4;

/** Use the same quick transfer as a player. A partial merge accounts only for the units that actually fit. */
function collect(pack: CargoGrid, { id, kind, tier, count, variant, weapon }: CargoItem) {
  const slot = { id, kind, tier, count, ...(weapon && variant !== undefined && { weapon, variant }), x: 0, y: 0 };
  const fit = transferFit(pack, slot, 'pack');
  if (!fit) return;
  return moveCargo(
    { pack, source: { width: 5, height: 3, items: [slot] } },
    { from: 'source', to: 'pack', item: id, x: fit.x, y: fit.y, turned: !!fit.turned },
  );
}

function search(
  issued: readonly Mustered[],
  team: PilotResult['team'],
  seed: number,
  { level, order, won, room }: Watch,
  unlocked: boolean,
) {
  const manifest =
    won &&
    flightCargo(
      issued.map(({ person, pack, gun }, seat) => ({ seat, person, pack: pack!, faction: gun!.foundry })),
      seed,
      level,
      'loose',
    );
  const sites = findsAt(level);
  const shared = { alloy: 0, shards: 0 };
  // Search results are private to the pad. Only the original units in each loose pile are shared.
  const picked = new Map<number, number>();
  const cargo = issued.map(({ pack: brought }, seat) => {
    const deployed = brought!.items.map(({ id }) => id);
    if (!manifest || team[seat]!.status === 'left') return { deployed, items: [] };
    let pack = brought!;
    const lots = manifest.lots[seat]!;
    let spare = room?.[seat] ?? Infinity;
    function pick(item: CargoItem) {
      // A returning pilot with more than 300 pieces cannot muster. Leave
      // excess equipment in the field, including a stack needing another slot.
      const gear = countsAsGear(item.kind);
      if (gear && spare <= 0) return 0;
      const moved = collect(pack, item);
      if (!moved) return 0;
      if (gear) spare -= Math.max(0, moved.pack!.items.length - pack.items.length);
      pack = moved.pack!;
      return item.count - (moved.source!.items[0]?.count ?? 0);
    }
    function deposit(kind: 'alloy' | 'shards', index: number) {
      const spot = kind === 'alloy' ? index : sites.alloy;
      if (roll(seed, seat, kind, index) >= SEARCH) return;
      const took = pick({ id: `field-${seat}-${spot}`, kind, count: pile[kind], tier: 0 });
      const other = picked.get(spot) ?? 0;
      if (took > other) {
        shared[kind] += took - other;
        picked.set(spot, took);
      }
      for (const item of lots[kind][index]!) pick(item);
    }
    if (seed % SHARD_FREQUENCY === 0) deposit('shards', 0);
    // An Expedition has one guarded case, even on Grim.
    const cases = order === 'Expedition' ? Number(unlocked) : manifest.perSeat;
    for (let index = 0; index < cases; index++) {
      if (roll(seed, seat, 'weapon', index) >= SEARCH) continue;
      pick(manifest.weapons[seat * manifest.perSeat + index]!);
      for (const item of lots.weapon[index]!) pick(item);
    }
    for (let index = 0; index < sites.alloy; index++) deposit('alloy', index);
    return { deployed, items: pack.items };
  });
  return { cargo, ...shared };
}

/** A failed order is usually an early withdrawal. A wipe can follow a completed primary.
 * Every carried soldier needs a survivor. A squadmate's report names the very same rescue. */
function field(
  issued: readonly Mustered[],
  seed: number,
  { won, level, plan }: Watch,
): Pick<PilotResult, 'team' | 'primary'> {
  const wiped = !won && roll(seed, 'wipe') < 0.12;
  const primary = won || (wiped && roll(seed, 'objective') < 0.5);
  const team = issued.map(({ person, secondaryHeld }, pad): PilotResult['team'][number] => {
    const status = wiped ? 'left' : 'standing';
    // crates/mission/src/soldier.rs: max_hp includes both worn plates and conditioning.
    const has = (mark: string) => person.traits.some(({ id }) => id === mark);
    const maxHp = 100 + (person.protection?.hp ?? 0) + (has('C1') ? 10 : 0) - (has('C2') ? 5 : 0);
    const downs = status === 'standing' ? Number(!won && roll(seed, pad, 'down') < 0.45) : 1;
    const harm = Math.floor(roll(seed, pad, 'damage') * (won ? 50 : 90));
    const damage = downs * maxHp + (status === 'standing' ? Math.min(maxHp - 1, harm) : 0);
    const rounds = 10 + Math.floor(roll(seed, pad, 'shots') * (60 + 10 * level));
    const secondaryShots = secondaryHeld ? Math.floor((roll(seed, pad, 'second') * rounds) / 2) : 0;
    return {
      status,
      maxHp,
      damage,
      downs,
      shots: rounds - secondaryShots,
      secondaryShots,
      kills: Math.floor(roll(seed, pad, 'kills') * Math.min(rounds, 5 + level)),
      rescued: [],
      lastStand: false,
      cause: '',
    };
  });
  // Taking down the marked creature is mandatory for a completed hunt. Attribute
  // that kill to the firing pad if its combat tally would otherwise omit it.
  if (primary && plan && hasHunt(plan) && !team.some((pad) => pad.kills)) {
    const hunter = Math.floor(roll(seed, 'hunter') * team.length);
    team[hunter] = { ...team[hunter]!, kills: 1 };
  }
  return { team: aid(team, seed, level, won), primary };
}

/** One independent commander per pad. Re-running the same watch yields the same signed-off result. */
export function simulateFlight(issued: readonly Mustered[], mission: Watch) {
  const { hour, region, order, level, won } = mission;
  const kind = kinds.find((key) => objectives[key] === order);
  if (!kind || !issued.length || issued.length > PADS || issued.some((one) => one.unfit || !one.pack || !one.gun))
    throw Error('Invalid commander deployment.');
  const seed = Math.floor(roll(hour, region, order, ...issued.map(({ person }) => person.seed)) * 0x100000000);
  const receipt = { id: `watch-${hour.toString(36)}-${seed.toString(36)}`, at: hour * HOUR };
  const planned = mission.plan ?? { at: region, kind, level, cause: null };
  if (planned.at !== region || planned.kind !== kind || planned.level !== level)
    throw Error('The order does not match the deployment.');
  const team = issued.map(({ person: { id, name, call }, held, secondaryHeld, down }, seat) => ({
    seat,
    id,
    name,
    call,
    held,
    ...(secondaryHeld && { secondaryHeld }),
    ...(down && { down }),
  }));
  const action = field(issued, seed, mission);
  const tasks = mission.plan ? objectivesAt(mission.plan, seed, { ...action, won }) : {};
  const result: MissionResult = {
    won,
    ...action,
    ...tasks,
    ...search(issued, action.team, seed, mission, !mission.plan || !!tasks.recorder),
  };
  const flight = { planned, team, result, ended: true };
  const payments = team.map(({ seat }) => ({
    ...pilotPayment(flight, { seat, there: true }, receipt),
    deeds: deedsAt(planned, team, result, seat),
  }));
  return { payments, report: evidenceOf(planned, result), result };
}

export function pilotSpoils(issued: readonly Mustered[], mission: Watch): (PilotPayment & { deeds: Deeds })[] {
  return simulateFlight(issued, mission).payments;
}
