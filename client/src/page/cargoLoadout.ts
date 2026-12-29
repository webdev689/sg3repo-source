// Equipment is issued from the crew record. Only the two weapon positions contain individual serials.
// A physical supply stack stays available for packing after a change of standard issue.
import type { CargoSlot } from '../../../shared/cargo.ts';
import type { WeaponSlot, CrewGun, GearBoard } from '../../../shared/crew/gearDesk.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import {
  gradeOf,
  issuedThrow,
  issueOf,
  isThrowable,
  isUtility,
  utilityOf,
  type Supplies,
  type Utility,
  type Throwable,
} from '../../../shared/crew/supplies.ts';
import { lootTier } from '../platform/loot.ts';
import { cargoInk, isGraded } from './cargoIcon.ts';
import { rarityFrame } from './rarityFrame.ts';
import { plainText as text } from './starfarerCard.ts';
import { artwork, cargoName } from './cargoArt.ts';
import type { CargoPanel, Locker } from './cargoPanel.ts';

export type EquipRequest =
  | { gun: string; slot: WeaponSlot }
  | { gun: null; slot: 'secondary' }
  | { utility: Utility }
  | { throwable: Throwable };

export interface Loadout {
  readonly person: Starfarer;
  readonly supplies: Supplies;
}
type Pocket = 'utility' | 'throwable';
const position = (data: CargoPanel, slot: WeaponSlot) => data.lockers.find((bay) => bay.position === slot);
const mounted = (data: CargoPanel, slot: WeaponSlot) => position(data, slot)?.grid.items[0]?.id;
export const paired = (data: CargoPanel) => !!mounted(data, 'primary') && !!mounted(data, 'secondary');

export const issuedPair = (board: GearBoard, gun: CrewGun) =>
  !!gun.carrier && board.guns.some((copy) => copy.carrier === gun.carrier && copy.slot === 'secondary');

/** Match Loadout::stats after upgrades. The heat limit is not a loaded magazine. */
export function capacityOf(stats: { mag: number; capacity: number }, heat: boolean, pair: boolean) {
  if (!pair) return stats.capacity;
  const loaded = heat ? 0 : stats.mag;
  return loaded + Math.floor(((stats.capacity - loaded) * 3) / 4);
}

function issued({ person, supplies }: Loadout, pocket: Pocket) {
  const { patches, frags } = issueOf(supplies);
  const { kind: throwing } = issuedThrow(person, supplies);
  const holding = utilityOf(person);
  const options: (Utility | Throwable)[] =
    pocket === 'utility' ? ['medkit', 'repairTool'] : ['frag', 'inferno', 'vortex'];
  return options.flatMap((kind) => {
    const tier = isThrowable(kind) ? gradeOf(person, supplies, kind) : kind === 'medkit' ? supplies.patch : 0;
    if (tier === undefined) return [];
    const count = isThrowable(kind) ? frags : kind === 'medkit' ? patches : 1;
    const item: CargoSlot = { id: kind, kind, tier, count, x: 0, y: 0 };
    return [{ item, active: kind === holding || kind === throwing }];
  });
}

export function equipment(data: CargoPanel) {
  const kit = data.kit;
  if (!kit) return '';
  const secondary = position(data, 'secondary');
  const weapon = (bay: Locker) => {
    const slot = bay.grid.items[0];
    const label = bay.name;
    const name = slot ? cargoName(data, slot) : 'Empty';
    const grade = cargoInk('weapon', slot?.tier ?? 0);
    const title = text(label + ' · ' + name + (slot?.locked ? ' · Locked' : ''));
    return `<button type="button" data-mount="${bay.position}" class="cgMount${slot ? ' cgSlot' : ''}" data-grid="${data.lockers.indexOf(bay)}"
     ${slot ? 'data-n="0" data-kind="weapon" aria-pressed="false"' : 'data-vacant'} aria-label="${title}" title="${title}" style="--grade:${grade}">
     ${slot ? rarityFrame(slot.tier) : ''}<small>${label}</small><i class="cgProfile">${slot ? artwork(data, slot) : '+'}</i>
     <strong>${text(name)}</strong>${slot?.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
  };
  const pocket = (key: Pocket, label: string) => {
    const { item } = issued(kit, key).find((option) => option.active)!;
    const name = text(cargoName(data, item));
    const short = item.kind === 'repairTool' ? 'Drill' : item.kind === 'medkit' ? 'Medpatch' : name.split(' ')[0];
    return `<button type="button" data-mount="${key}" aria-pressed="false" class="cgPocket" title="Change ${label} · ${name} × ${item.count}">
      <i>${artwork(data, item)}</i><small>${label}</small><strong>${short}</strong><b>×${item.count}</b></button>`;
  };
  const penalty = paired(data);
  const warning = secondary
    ? `<small class="cgTrade"${penalty ? ' data-paired' : ''}>${penalty ? '−25% reserves' : 'Two guns · −25% reserves'}<span>${penalty ? ' per weapon' : ''}</span></small>`
    : '';
  return `<section class="cgBay cgKit" data-fixed aria-label="Equipped by ${text(kit.person.call)}">
   <div class="cgRail"><strong>Loadout</strong>${secondary ? '<small>Cross-Trained</small>' : ''}</div>
   <div class="cgMounts">${weapon(position(data, 'primary')!)}${secondary ? weapon(secondary) : ''}${pocket('utility', 'Utility')}${pocket('throwable', 'Throw')}</div>${warning}</section>`;
}

export function issueChoices(data: CargoPanel, pocket: Pocket) {
  const kit = data.kit!;
  const label = pocket === 'utility' ? 'Utility' : 'Throw';
  const choices = issued(kit, pocket)
    .map(({ item, active }) => {
      const grade = isGraded(item.kind) ? lootTier(item.tier) : 'Standard issue';
      return `<button class="cgIssue" type="button" data-issue="${item.kind}" aria-pressed="${active}">
      <i>${artwork(data, item)}</i><strong>${text(cargoName(data, item))} ×${item.count}</strong>
      <small>${grade} · ${active ? 'Equipped' : 'Equip'}</small></button>`;
    })
    .join('');
  const hint =
    pocket === 'utility'
      ? 'Choose Medpatches or the Repair Tool. On foot, draw the tool and hold fire beside a damaged vehicle.'
      : 'Recruits can use grenades they brought or your crew unlocked at the Market.';
  return `<div class="cgReading"><div class="cgLocation">${text(kit.person.call)} · Loadout</div><h3>${label}</h3>${choices}<p>${hint}</p><p>Issued separately from packed reserves.</p></div>`;
}

/** Inspection, tap and drag all ask the same question before issuing a change. */
export function fittingOrder(
  data: CargoPanel,
  mount: string,
  item: Pick<CargoSlot, 'kind' | 'id'>,
): EquipRequest | undefined {
  if (!data.kit) return;
  const { kind, id } = item;
  if (kind === 'weapon' && (mount === 'primary' || mount === 'secondary')) {
    if (mount === 'secondary' && (!mounted(data, 'primary') || (!paired(data) && mounted(data, 'primary') === id)))
      return;
    if (position(data, mount) && mounted(data, mount) !== id) return { gun: id, slot: mount };
  }
  const { person, supplies } = data.kit;
  if (mount === 'utility' && isUtility(kind) && utilityOf(person) !== kind) return { utility: kind };
  if (
    mount === 'throwable' &&
    isThrowable(kind) &&
    issuedThrow(person, supplies).kind !== kind &&
    gradeOf(person, supplies, kind) !== undefined
  )
    return { throwable: kind };
  return;
}

export function fitButtons(data: CargoPanel, from: Locker, item: CargoSlot) {
  const kit = data.kit;
  if (!kit) return '';
  const button = (mount: string, label: string) => `<button type="button" data-fit="${mount}">${label}</button>`;
  if (from.position === 'secondary') return button('stow', 'Stow secondary') + button('primary', 'Swap weapons');
  if (from.position === 'primary') return paired(data) ? button('secondary', 'Swap weapons') : '';
  if (item.kind === 'weapon')
    return (
      button('primary', 'Equip primary') +
      (fittingOrder(data, 'secondary', item) ? button('secondary', 'Equip secondary') : '')
    );
  const pocket = isUtility(item.kind) ? 'utility' : isThrowable(item.kind) ? 'throwable' : undefined;
  if (!pocket) return '';
  if (issued(kit, pocket).some(({ item: piece, active }) => active && item.kind === piece.kind))
    return '<p>Already issued · Extra stock stays here.</p>';
  if (!fittingOrder(data, pocket, item)) return '<p>Reserve only · Unlock at the Market to issue.</p>';
  return button(pocket, pocket === 'utility' ? 'Equip utility' : 'Equip throw');
}
