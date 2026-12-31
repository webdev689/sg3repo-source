// Stock and the field pack use the same item identity.
// Counts, purchases, equipped state and availability belong to the current view.
import { type ItemArt, lootName, lootTier, type LootKind } from './loot.ts';
import { type ItemKey, itemName } from '../../../shared/crew/cargo.ts';
import { fieldFrag } from '../../../shared/crew/market.ts';
import {
  type Grenade,
  type Drone,
  isDrone,
  isThrowable,
  throwables,
  utilities,
  utilityCount,
} from '../../../shared/crew/supplies.ts';
import { medpatchLimit, medpatchPercent, supplyTier, supplyTiers } from './supplyGrades.ts';

/** Seconds from starting the throw to release and recovery, then from release to burst and despawn. */
export const fragClock = { release: 0.62, recover: 1.12, fuse: 1.48, end: 3.68 };

export type ItemId = typeof fieldFrag.id | Grenade | LootKind | 'shards' | 'Repair Tool' | 'ammoCrate' | Drone;
export interface ItemFacts {
  readonly id: ItemId;
  readonly art: ItemArt;
  readonly name: string;
  readonly slot: 'Throw' | 'Utility' | 'Field pack';
  readonly category: string;
  readonly purpose: string;
  readonly summary: string;
  readonly stats: readonly { label: string; value: string }[];
  readonly notes: readonly { title: string; text: string }[];
}

/** The name of so many of a good. Only the workshop's materials have a plural. */
export const goodsName = (item: ItemKey, count: number) =>
  itemName(item).replace(/Materials?$/, count === 1 ? 'Material' : 'Materials');

// Client readouts only. itemFacts.test.ts checks these projections against the room,
// including the thresholds that are inline in explode_frag.
export const grenadeReach = [4.8, 5.6, 6.4] as const;
const blast = { peak: 8, danger: 3.75 };
const pickup = { reach: 1.5, lifetime: 120 };
const stat = (label: string, value: string) => ({ label, value });
const note = (title: string, text: string) => ({ title, text });

const frags: readonly ItemFacts[] = grenadeReach.map((radius): ItemFacts => ({
  ...fieldFrag,
  art: 'frag',
  slot: 'Throw',
  category: 'Throwable',
  purpose: 'Area damage',
  summary: 'Throw to damage enemies and destroy the environment.',
  stats: [
    stat('Peak damage', String(blast.peak)),
    stat('Blast radius', radius + ' m'),
    stat('Fuse', fragClock.fuse + ' s'),
    stat('Release', fragClock.release + ' s'),
  ],
  notes: [
    note('Timed burst', 'The fuse starts at release. The grenade bounces off walls and floors until it detonates.'),
    note(
      'Blast falloff',
      'Damage drops with distance. Your own blast can hurt you within ' +
        (blast.danger * radius) / grenadeReach[0] +
        ' m.',
    ),
  ],
}));

/** Fire spread by grade as measured in `crates/mission/tests/grenades.rs`. */
const fireReach = [4.9, 5.5, 6.1] as const;
const grenades = {
  inferno: {
    purpose: 'Area denial',
    summary: 'Throw to spread fire. It burns whatever stands in it.',
    reach: fireReach,
    lasts: stat('Burns for', '9 s'),
    about: note('Fire', 'The burst throws burning fuel all round. It burns you too, so keep out of it.'),
  },
  vortex: {
    purpose: 'Crowd control',
    summary: 'Throw to pull enemies together. It wears them down and holds their attacks back.',
    reach: grenadeReach,
    lasts: stat('Pulls for', '2 s'),
    about: note('Pull', 'It draws in every enemy in reach. A Bulwark stands its ground but still takes damage.'),
  },
};
function grenade(kind: Grenade, tier?: number): ItemFacts {
  const { purpose, summary, reach, lasts, about } = grenades[kind];
  return {
    ...{ id: kind, art: kind, name: throwables[kind] + ' grenade', slot: 'Throw', category: 'Throwable' },
    ...{ purpose, summary },
    stats: [
      stat('Reach', tier === undefined ? 'By grade' : reach[supplyTier(tier)] + ' m'),
      lasts,
      stat('Fuse', fragClock.fuse + ' s'),
      stat('Release', fragClock.release + ' s'),
    ],
    notes: [about, note('Reach by grade', supplyTiers.map((each) => `${lootTier(each)} ${reach[each]} m`).join(' · '))],
  };
}

const fieldStats = [stat('Pickup range', pickup.reach + ' m'), stat('On ground', pickup.lifetime / 60 + ' min')];
const pickupNote = note(
  'Field pickup',
  'Walk over dropped Credits to collect them. Move Credits from containers into your pack.',
);
const supplies = {
  medkit: lootName({ kind: 'medkit', tier: 0 }),
  credits: lootName({ kind: 'credits', tier: 0 }),
  alloy: lootName({ kind: 'alloy', tier: 0 }),
  shards: lootName({ kind: 'shards', tier: 0 }),
};

const healing = supplyTiers.map((tier) => lootTier(tier) + ' ' + medpatchPercent(tier) + '%').join(' · ');
function medpatch(tier?: number): ItemFacts {
  return {
    id: 'medkit',
    art: 'medkit',
    name: supplies.medkit,
    category: 'Field dressing',
    purpose: 'Health recovery',
    slot: 'Utility',
    summary: 'A sealed dressing that restores part of your maximum HP. A Starfarer with a bionic arm cannot use it.',
    stats: [
      stat('Healing', tier === undefined ? 'By grade' : medpatchPercent(tier) + '%'),
      stat('Stack limit', String(medpatchLimit)),
      ...fieldStats,
    ],
    notes: [
      note('Healing by grade', healing),
      note('Field pack', 'Each stack holds one grade. The utility slot shows the total across all grades.'),
    ],
  };
}

/** What the Repair Tool does, as the rules have it (`repairs.rs`): its reach in metres, and a hull a second. */
const mending = { reach: 2.1, rate: 0.055 };
const repairTool: ItemFacts = {
  id: utilities.repairTool,
  name: utilities.repairTool,
  art: 'repair',
  slot: 'Utility',
  category: 'Field tool',
  purpose: 'Vehicle repair',
  summary:
    'On foot, stand beside a damaged friendly vehicle. Draw the Repair Tool and hold fire to mend the hull and running gear.',
  stats: [
    stat('Full repair', Math.round(1 / mending.rate) + ' s'),
    stat('Reach', mending.reach + ' m'),
    stat('Uses', 'No limit'),
  ],
  notes: [
    note('One utility', 'Equip the Repair Tool in the utility slot in place of Medpatches.'),
    note('In the hand', 'It takes the place of your weapon until you put it away. Progress stays when you let go.'),
  ],
};

/** Equipment projections only. The deployed soldier owns both the flight clock and reserve. */
export const flightSeconds = 45;
export const droneReserve = (kind: Drone, tier: number) => (kind === 'medDrone' ? 50 : 30) * (1 + supplyTier(tier));

function drone(kind: Drone, tier?: number): ItemFacts {
  const medical = kind === 'medDrone';
  const capacity = (grade: number) => droneReserve(kind, grade) + (medical ? ' HP' : ' rounds');
  return {
    id: kind,
    art: kind,
    name: utilities[kind],
    slot: 'Utility',
    category: 'Drone',
    purpose: medical ? 'Linked healing' : 'Covering fire',
    summary: medical
      ? 'Flies beside you. The healing link pauses at full health, saving the rest of its charge.'
      : 'Flies beside you and fires up to 4 rounds per second at nearby enemies in sight.',
    stats: [
      stat(medical ? 'Healing' : 'Ammo', tier === undefined ? 'By grade' : capacity(tier)),
      medical ? stat('Heal rate', '12 HP/s') : stat('Range', '22 m'),
      stat('Flight limit', flightSeconds + ' s'),
      stat('Per mission', '1'),
    ],
    notes: [
      note('Reserve by grade', supplyTiers.map((grade) => lootTier(grade) + ' ' + capacity(grade)).join(' · ')),
      note(
        'Deployment',
        'Launch on foot. The drone goes idle while you ride and self-destructs when its reserve or time runs out.',
      ),
    ],
  };
}

function ammoBox(tier?: number): ItemFacts {
  const boxes = (grade: number) => utilityCount('ammoCrate', supplyTier(grade));
  return {
    id: 'ammoCrate',
    art: 'ammo',
    name: utilities.ammoCrate,
    slot: 'Utility',
    category: 'Supply',
    purpose: 'Personal resupply',
    summary:
      'Fills ammunition for your personal weapons, including a stowed second gun. A full load leaves the box intact.',
    stats: [stat('Refill', '100%'), stat('Boxes per mission', tier === undefined ? 'By grade' : String(boxes(tier)))],
    notes: [
      note('Boxes by grade', supplyTiers.map((grade) => lootTier(grade) + ' × ' + boxes(grade)).join(' · ')),
      note('Compatibility', 'Vehicles, drones and ordnance weapons use separate ammunition.'),
    ],
  };
}

const resources: Record<Exclude<LootKind, 'medkit'> | 'shards', ItemFacts> = {
  credits: {
    id: 'credits',
    name: supplies.credits,
    art: 'credits',
    slot: 'Field pack',
    category: 'Currency',
    purpose: 'Trade and recruitment',
    summary: 'Spend Credits at market counters, on recruits through a faction envoy, or on weapon mastery aboard.',
    stats: [stat('Pickup', 'Drops and containers'), ...fieldStats],
    notes: [pickupNote, note('Extraction', 'Extract to secure the Credits you collected on this mission.')],
  },
  alloy: {
    id: 'alloy',
    name: supplies.alloy,
    art: 'alloy',
    slot: 'Field pack',
    category: 'Currency',
    purpose: 'Vessel upgrades',
    summary: 'Mine Alloy ore and move it into your pack. Spend Alloy on vessel modules and ordnance.',
    stats: [stat('Pickup', 'Ore and containers')],
    notes: [note('Extraction', 'If anyone extracts, every commander receives the squad’s Alloy.')],
  },
  shards: {
    id: 'shards',
    name: supplies.shards,
    art: 'shards',
    slot: 'Field pack',
    category: 'Currency',
    purpose: 'Outfits and banner glyphs',
    summary: 'Hidden on missions. Spend Shards at the Shard Atelier for outfits, banner glyphs and weapon finishes.',
    stats: [stat('Pickup', 'By hand')],
    notes: [
      note('Keeping them', 'If anyone extracts, every commander receives the squad’s Shards.'),
      note('Storage', 'A stack of Shards occupies one cell.'),
    ],
  },
};

/** Unknown equipment stays unclassified. Never infer an effect from a slot name. */
export function itemFacts(id: string, tier?: number): ItemFacts | undefined {
  if (isDrone(id)) return drone(id, tier);
  const thrown = id.toLowerCase();
  if (isThrowable(thrown) && thrown !== 'frag') return grenade(thrown, tier);
  switch (id) {
    case 'frag':
    case fieldFrag.id:
    case fieldFrag.name:
      return frags[supplyTier(tier ?? 0)]!;
    case 'medkit':
    case supplies.medkit:
      return medpatch(tier);
    case 'credits':
    case 'alloy':
    case 'shards':
      return resources[id];
    case utilities.medDrone:
      return drone('medDrone', tier);
    case utilities.supportDrone:
      return drone('supportDrone', tier);
    case 'ammoCrate':
    case utilities.ammoCrate:
      return ammoBox(tier);
    case 'repairTool':
    case utilities.repairTool:
      return repairTool;
    default:
      return undefined;
  }
}
