// Stock, the field pack and the portable roster use the same item identity.
// Counts, purchases, equipped state and availability belong to the current view.
import { type ItemArt, lootName, lootTier, type LootKind } from './loot.ts';
import { type ItemKey, itemName } from '../../../shared/crew/cargo.ts';
import { fieldFrag } from '../../../shared/crew/market.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { utilities } from '../../../shared/crew/supplies.ts';
import { medpatchLimit, medpatchPercent, supplyTiers } from './supplyGrades.ts';

/** Seconds from starting the throw to release and recovery, then from release to burst and despawn. */
export const fragClock = { release: 0.62, recover: 1.12, fuse: 1.48, end: 3.68 };

export type ItemId = typeof fieldFrag.id | LootKind | 'shards' | 'Medical cartridge' | 'Repair Tool';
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
const blast = { peak: 8, radius: 4.8, danger: 3.75 };
const pickup = { reach: 1.5, lifetime: 120 };
const stat = (label: string, value: string) => ({ label, value });
const note = (title: string, text: string) => ({ title, text });

const frag = {
  ...fieldFrag,
  art: 'frag',
  slot: 'Throw',
  category: 'Throwable',
  purpose: 'Area damage',
  summary: 'Throw to damage enemies and destroy the environment.',
} as const;
const missionFrag: ItemFacts = {
  ...frag,
  stats: [
    stat('Peak damage', String(blast.peak)),
    stat('Blast radius', blast.radius + ' m'),
    stat('Fuse', fragClock.fuse + ' s'),
    stat('Release', fragClock.release + ' s'),
  ],
  notes: [
    note('Timed burst', 'The fuse starts at release. The grenade bounces off walls and floors until it detonates.'),
    note('Blast falloff', 'Damage drops with distance. Your own blast can hurt you within ' + blast.danger + ' m.'),
  ],
};

const fieldStats = [stat('Pickup range', pickup.reach + ' m'), stat('On ground', pickup.lifetime / 60 + ' min')];
const pickupNote = note('Field pickup', 'Move close once the drop lands. It goes straight into your field pack.');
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
    summary: 'A sealed dressing that restores a share of maximum HP. Bionic arms prevent use.',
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
  summary: 'Repairs the hull of your squad’s vehicles. Take it out, stand beside the hull and hold fire.',
  stats: [
    stat('Full repair', Math.round(1 / mending.rate) + ' s'),
    stat('Reach', mending.reach + ' m'),
    stat('Uses', 'No limit'),
  ],
  notes: [
    note('One utility', 'A Starfarer goes down with this or Medpatches, not both. Choose at the crew console.'),
    note('In the hand', 'It takes the place of your weapon until you put it away. Progress stays when you let go.'),
  ],
};

const resources: Record<Exclude<ItemId, 'Frag' | 'medkit' | 'Medical cartridge' | 'Repair Tool'>, ItemFacts> = {
  credits: {
    id: 'credits',
    name: supplies.credits,
    art: 'credits',
    slot: 'Field pack',
    category: 'Currency',
    purpose: 'Trade and recruitment',
    summary: 'Spend Credits at market counters, on recruits through a faction envoy, or on weapon mastery aboard.',
    stats: [stat('Pickup', 'Automatic'), ...fieldStats],
    notes: [pickupNote, note('Extraction', 'Extract to secure the Credits you collected on this mission.')],
  },
  alloy: {
    id: 'alloy',
    name: supplies.alloy,
    art: 'alloy',
    slot: 'Field pack',
    category: 'Material',
    purpose: 'Vessel upgrades',
    summary: 'Metal that pays for your vessel’s modules and its ordnance. Find it on missions.',
    stats: [stat('Pickup', 'By hand')],
    notes: [note('Extraction', 'Extract to transfer the recovered Alloy into the Commander’s reserves.')],
  },
  shards: {
    id: 'shards',
    name: supplies.shards,
    art: 'shards',
    slot: 'Field pack',
    category: 'Currency',
    purpose: 'Outfits and banner glyphs',
    summary: 'Hidden on missions. The Market takes them for outfits and glyphs. The Black Market sells weapon skins.',
    stats: [stat('Pickup', 'By hand')],
    notes: [
      note('Keeping them', 'Extract with the Shards in your pack to keep them.'),
      note('Storage', 'A stack of Shards occupies one cell.'),
    ],
  },
};

// Portable v18 uses its own range simulation. Reflect field.ts (fieldProfile,
// useCartridge) and range-mission.ts (Member, Healing, Throwing, grenades).
// These readouts never change live quantities or the controlled member.
type Member = Pick<Starfarer, 'traits' | 'drills' | 'pack'>;
function cartridge(person?: Member): ItemFacts {
  const fast = person?.traits.some((row) => row.id === 'C5');
  const trained = person?.drills.some((row) => row.id === 'Equipment');
  return {
    id: 'Medical cartridge',
    name: 'Medical cartridge',
    art: 'medkit',
    slot: 'Utility',
    category: 'Field care',
    purpose: 'Health recovery',
    summary: 'Restore missing health to the Starfarer carrying the cartridge.',
    stats: [
      stat('Max healing', (fast ? 50 : 40) + ' HP'),
      stat('Use time', (1.1 * (trained ? 0.9 : 1)).toFixed(2) + ' s'),
      stat('Issued', '1'),
    ],
    notes: [
      note('Field care', 'Use while wounded and standing. The cartridge is spent only when it restores health.'),
      note(
        'Training',
        fast || trained
          ? [fast ? 'Fast Healer increases healing.' : '', trained ? 'Equipment training shortens use time.' : '']
              .filter(Boolean)
              .join(' ')
          : 'Fast Healer improves recovery. Equipment training cuts the time needed to apply a cartridge.',
      ),
    ],
  };
}

function portableFrag(person?: Member): ItemFacts {
  const quick = person?.traits.some((row) => row.id === 'F4');
  const pack = person?.pack === 'Ordnance Pack';
  const release = 650 * (quick ? 0.88 : 1);
  return {
    ...frag,
    stats: [stat('Damage', '138'), stat('Blast radius', '5 m'), stat('Throw range', '24 m'), stat('Fuse', '0.95 s')],
    notes: [
      note(
        'Throw cycle',
        (quick ? 'Grenadier cuts release time to ' : 'Release takes ') +
          release +
          ' ms. Wait 2.5 s after release before throwing again.',
      ),
      note(
        'Loadout',
        pack
          ? 'Your Ordnance Pack doubles your starting supply to four grenades.'
          : 'Standard issue is two grenades. An Ordnance Pack raises that to four.',
      ),
    ],
  };
}

/** Unknown equipment stays unclassified. Never infer an effect from a slot name. */
export function itemFacts(
  id: string,
  tier?: number,
  scope: 'mission' | 'portable' = 'mission',
  person?: Member,
): ItemFacts | undefined {
  switch (id) {
    case fieldFrag.id:
    case fieldFrag.name:
      return scope === 'portable' ? portableFrag(person) : missionFrag;
    case 'medkit':
    case supplies.medkit:
      return medpatch(tier);
    case 'credits':
    case 'alloy':
    case 'shards':
      return resources[id];
    case utilities.medkit:
      return cartridge(person);
    case utilities.repairTool:
      return repairTool;
    default:
      return undefined;
  }
}
