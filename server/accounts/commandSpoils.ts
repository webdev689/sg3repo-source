// A watch supplies an outcome, not a room replay. Simulate the search and extraction decisions here.
// Rolls, item grades, pack moves, payout, ownership and medical consequences stay with the player rules.
import type { Deeds } from '../../shared/crew/titleTasks.ts';
import { type CargoGrid, type CargoItem, moveCargo, transferFit } from '../../shared/cargo.ts';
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

function search(issued: readonly Mustered[], team: PilotResult['team'], seed: number, { level, order, won }: Watch) {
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
    function pick(item: CargoItem) {
      const moved = collect(pack, item);
      if (!moved) return 0;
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
    const cases = order === 'Expedition' ? 1 : manifest.perSeat;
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
  { won, level }: Watch,
): Pick<PilotResult, 'team' | 'primary'> {
  const wiped = !won && roll(seed, 'wipe') < 0.12;
  const primary = won || (wiped && roll(seed, 'objective') < 0.5);
  const leader = Math.floor(roll(seed, 'cover') * issued.length);
  const carried = won && issued.length > 1 && roll(seed, 'rescue') < 0.1 ? (leader + 1) % issued.length : -1;
  const team = issued.map(({ person, secondaryHeld }, pad): PilotResult['team'][number] => {
    const status = wiped ? 'left' : pad === carried ? 'carried' : 'standing';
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
      rescued: pad === leader && carried >= 0 ? [carried] : [],
      lastStand: pad === leader && carried >= 0 && issued.length === 2,
      cause: '',
    };
  });
  return { team, primary };
}

/** One independent commander per pad. Re-running the same watch yields the same signed-off result. */
export function pilotSpoils(issued: readonly Mustered[], mission: Watch): (PilotPayment & { deeds: Deeds })[] {
  const { hour, region, order, level, won } = mission;
  const kind = kinds.find((key) => objectives[key] === order);
  if (!kind || !issued.length || issued.length > PADS || issued.some((one) => one.unfit || !one.pack || !one.gun))
    throw Error('Invalid commander deployment.');
  const seed = Math.floor(roll(hour, region, order, ...issued.map(({ person }) => person.seed)) * 0x100000000);
  const receipt = { id: `watch-${hour.toString(36)}-${seed.toString(36)}`, at: hour * HOUR };
  const planned = { at: region, kind, level };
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
  const result = { won, ...action, ...search(issued, action.team, seed, mission) };
  const flight = { planned, team, result, ended: true };
  const home = result.team.every((member) => member.status !== 'left');
  return team.map(({ seat }) => {
    const own = result.team[seat]!;
    return {
      ...pilotPayment(flight, { seat, there: true }, receipt),
      deeds: {
        kind,
        level,
        region,
        won,
        home,
        jobs: [],
        kills: own.kills,
        rescues: own.rescued.length,
        stands: Number(own.lastStand && own.status !== 'left'),
      },
    };
  });
}
