// The server and solo desk reconstruct deliveries and rewards from the saved crew.
import type { Foundry } from '../armory.ts';
import { gearLimit } from '../cargo.ts';
import {
  addCargo,
  countCargo,
  itemName,
  parts,
  salvage,
  scrap,
  spareCargo,
  STACK_MOST,
  takeCargo,
  trinkets,
  type ItemKey,
} from './cargo.ts';
import { grantService } from './debrief.ts';
import { cap, marketDay, remaining, reserve, thresholds } from './marketLimits.ts';
import { factions } from './portrait.ts';
import { isProtection, protection } from './protection.ts';
import { roll } from './recruitIdentity.ts';
import { reservedGear, type PersonalMarket, type Roster } from './recruitRoster.ts';
import { serviceThresholds } from './serviceRank.ts';

export const badgeXP = 5;
export const crateKey = (id: Foundry) => `crate${id}` as const;
export interface FactionTask {
  readonly key: string;
  readonly title: string;
  readonly item: ItemKey;
  readonly tier: number;
  readonly count: number;
  readonly held: number;
  readonly locked: number;
  readonly points: number;
  readonly done: boolean;
  readonly blocked?: string;
}
interface Supply {
  readonly item: ItemKey;
  readonly tier: number;
  readonly count: number;
}
export interface FactionBoard {
  readonly standing: { level: number; points: number; floor: number; next?: number };
  readonly tasks: readonly FactionTask[];
  /** Includes equipped and packed gear, and any legacy guns waiting for serials. */
  readonly gearCount: number;
  readonly crates: number;
  readonly badges: number;
  readonly lockedBadges?: number;
  readonly lockedCrates?: number;
  readonly crateBlocked?: string;
  readonly contents: readonly Supply[];
  readonly needed: Partial<Record<ItemKey, Foundry>>;
  readonly recipients: readonly {
    seed: number;
    faction: Foundry;
    bionics: readonly string[];
    id: string;
    call: string;
    name: string;
    rank: string;
    points: number;
  }[];
}

// The daily order names the work each recovered object is needed for.
const jobs = {
  rationTin: 'Feed the night watch',
  enamelMug: 'A place at the mess',
  playingCards: 'Pass the time in triage',
  workLamp: 'Light the loading bay',
  harmonica: 'A tune for the wounded',
  fieldCompass: 'Guide the relief patrol',
  pocketRadio: 'Reach the stranded crew',
  wristwatch: 'Time the next crossing',
  surveyCamera: 'Map the breach',
  brassTelescope: 'Watch the eastern ridge',
  bentPlate: 'Patch the barricades',
  cableBundle: 'Reconnect the generators',
  crackedVisor: 'Repair a pressure seal',
  deadBattery: 'Salvage the terminals',
  burntBoard: 'Rebuild the transceiver',
  seizedMotor: 'Restart the freight lift',
  brokenPump: 'Drain the lower decks',
  wire: 'Restore the alarms',
  coil: 'Rewind the flight motor',
  lens: 'Refocus the rangefinder',
  regulator: 'Cool the gun batteries',
  archive: 'Trace the missing convoy',
  prism: 'Decode a distress signal',
  relic: 'Recover the vault seal',
  core: 'Study the resonance',
};

// Neither list contains anything for sale or obtained by opening a crate. A shipment
// never asks two districts for the same item. Locked stacks and packs cannot pay.
export function requests(crew: Roster, id: Foundry, now: number): FactionTask[] {
  const day = Math.floor(now / marketDay);
  const routine = [...trinkets.slice(0, 8), ...scrap];
  const priority = [...salvage, ...trinkets.slice(8)];
  const offset = factions.indexOf(id);
  const full = countCargo(crew, crateKey(id)) >= STACK_MOST;
  return [routine[(day + offset * 4) % routine.length]!, priority[(day * 3 + offset) % priority.length]!].map(
    (item, index) => {
      const key = 'request/' + index;
      const held = spareCargo(crew, item);
      const done = remaining(crew.market, id, key, now) === 0;
      return {
        key,
        title: jobs[item],
        item,
        tier: 0,
        count: 1,
        held,
        locked: countCargo(crew, item) - held,
        points: index === 0 ? 10 : 15,
        done,
        ...(full && !done && { blocked: 'Crate limit reached' }),
      };
    },
  );
}

// Each sealed crate retains its place in the sequence. Midnight, spending credits and
// moving stacks between holds never reroll an unopened reward.
function nextCrate(crew: Roster, id: Foundry, serial: number): Supply[] {
  const draw = (what: string) => roll('faction crate', crew.seed, id, serial, what);
  const pool = draw('kit') < 0.4 ? protection : parts;
  const tier = [0, 0, 0, 1, 1, 1, 1, 2, 2, 3][Math.floor(draw('tier') * 10)]!;
  const refined = draw('refined') < 0.2;
  return [
    { item: 'badge', count: 1, tier: 0 },
    { item: refined ? 'highGrade' : 'material', count: refined ? 1 : 2 + Math.floor(draw('quantity') * 3), tier: 0 },
    { item: pool[Math.floor(draw('item') * pool.length)]!, count: 1, tier },
  ];
}

// Show the exact blocker before asking for a confirmation. A sealed crate never
// loses its place if even one of its three rewards cannot be stowed.
function obstruction(crew: Roster, contents: readonly Supply[], used = reservedGear(crew)) {
  for (const { item, tier, count } of contents) {
    if (isProtection(item) && used >= gearLimit) return 'Gear full: sell a spare first.';
    if (countCargo(crew, item, tier) + count > STACK_MOST) return 'Storage limit reached for ' + itemName(item) + '.';
  }
  return;
}

export function factionBoard(crew: Roster, id: Foundry, now: number): FactionBoard {
  const { points = 0, opened = 0 } = crew.market?.factions?.[id] ?? {};
  const level = thresholds.filter((floor) => points >= floor).length;
  const next = thresholds[level];
  const gearCount = reservedGear(crew);
  const crates = spareCargo(crew, crateKey(id));
  const badges = spareCargo(crew, 'badge');
  const lockedCrates = countCargo(crew, crateKey(id)) - crates;
  const lockedBadges = countCargo(crew, 'badge') - badges;
  const contents = nextCrate(crew, id, opened);
  const crateBlocked = crates ? obstruction(crew, contents, gearCount) : undefined;
  return {
    standing: { level, points, floor: thresholds[level - 1]!, ...(next !== undefined && { next }) },
    tasks: requests(crew, id, now),
    needed: Object.fromEntries(
      factions.flatMap((faction) =>
        requests(crew, faction, now)
          .filter((task) => !task.done)
          .map((task) => [task.item, faction]),
      ),
    ),
    gearCount,
    crates,
    badges,
    ...(lockedCrates && { lockedCrates }),
    ...(lockedBadges && { lockedBadges }),
    ...(crateBlocked && { crateBlocked }),
    contents,
    recipients: crew.soldiers
      .filter((person) => person.status === 'active' && !person.loan)
      .map(({ id, call, name, rank, points, seed, faction, bionics }) => ({
        id,
        call,
        name,
        rank,
        points,
        seed,
        faction,
        bionics,
      })),
  };
}

/** Each action operates on a private decoded copy. A failure discards the whole transaction. */
export function factionOrder(crew: Roster, stores: PersonalMarket, id: Foundry, now: number, key: string) {
  const ledger = (stores.factions ??= {});
  const record = (ledger[id] ??= { points: 0, opened: 0 });
  if (key === 'open') {
    const contents = nextCrate(crew, id, record.opened);
    const blocked = obstruction(crew, contents);
    if (blocked) throw Error(blocked);
    takeCargo(crew, crateKey(id), 0, 1);
    for (const { item, tier, count } of contents) addCargo(crew, item, tier, count);
    record.opened++;
    return;
  }
  if (key.startsWith('badge/')) {
    const person = crew.soldiers.find((one) => one.id === key.slice(6) && one.status === 'active' && !one.loan);
    if (!person) throw Error('Choose a permanent recruit.');
    const gain = Math.min(badgeXP, serviceThresholds.at(-1)! - person.points);
    if (gain <= 0) throw Error('This recruit has reached Veteran.');
    takeCargo(crew, 'badge', 0, 1);
    grantService(person, gain, 'Badge of Honor', true);
    return;
  }
  const task = requests(crew, id, now).find((request) => request.key === key);
  if (!task) throw Error('That item is not available here.');
  if (task.done) throw Error('This request is already complete.');
  if (task.blocked) throw Error(task.blocked);
  reserve(stores, id, task.key, now);
  takeCargo(crew, task.item, task.tier, task.count);
  addCargo(crew, crateKey(id), 0, 1);
  record.points = Math.min(cap, record.points + task.points);
}
