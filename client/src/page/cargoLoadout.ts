// Weapons and protective gear are assigned by serial from the crew record.
// A physical supply stack stays available for packing after a change of standard issue.
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import {
  isProtection,
  protectionCap,
  protectionCost,
  protectionInfo,
  protectionSlot,
  protectionStats,
  protectionSummary,
  protectionTotal,
  type ProtectionStats,
  type WornPiece,
  type ProtectionSlot,
} from '../../../shared/crew/protection.ts';
import { goodsName, itemFacts } from '../platform/itemFacts.ts';
import type { CargoSlot } from '../../../shared/cargo.ts';
import type { WeaponSlot, CrewGun, GearBoard } from '../../../shared/crew/gearDesk.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { isMelee, meleeOf, type MeleeId } from '../../../shared/crew/melee.ts';
import { meleeMount } from './meleeView.ts';
import {
  gradeOf,
  issuedThrow,
  issueOf,
  isThrowable,
  isUtility,
  issueUtilities,
  isDrone,
  issuedUtility,
  utilityGrade,
  utilityCount,
  type Supplies,
  type Utility,
  type Throwable,
} from '../../../shared/crew/supplies.ts';
import { lootTier } from '../platform/loot.ts';
import { itemArt } from './itemInspection.ts';
import { cargoInk } from './cargoIcon.ts';
import { progress } from './weaponInspection.ts';
import { rarityFrame } from './rarityFrame.ts';
import { plainText as text } from './starfarerCard.ts';
import { artwork, cargoName } from './cargoArt.ts';
import type { CargoPanel, Locker } from './cargoPanel.ts';

export type EquipRequest =
  | { melee: MeleeId; item?: string }
  | { gun: string; slot: WeaponSlot }
  | { gun: null; slot: 'secondary' }
  | { protection: 'equip' | 'remove' | 'upgrade'; item: string }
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

/** The console and the storage desk both issue the best grade the commander has unlocked. */
export function utilityOptions({ person, supplies }: Loadout) {
  const holding = issuedUtility(person, supplies).kind;
  return issueUtilities.flatMap((kind) => {
    const tier = utilityGrade(person, supplies, kind);
    if (tier === undefined) return [];
    return [{ kind, tier, count: utilityCount(kind, tier, supplies), active: kind === holding }];
  });
}

function issued(kit: Loadout, pocket: Pocket) {
  if (pocket === 'utility') return utilityOptions(kit);
  const { person, supplies } = kit;
  const { kind: throwing } = issuedThrow(person, supplies);
  return (['frag', 'inferno', 'vortex'] as const).flatMap((kind) => {
    const tier = gradeOf(person, supplies, kind);
    if (tier === undefined) return [];
    return [{ kind, tier, count: issueOf(supplies).frags, active: kind === throwing }];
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
    const title = text(label + ' · ' + weaponLabel(name, slot?.weapon) + (slot?.locked ? ' · Locked' : ''));
    return `<button type="button" data-mount="${bay.position}" class="cgMount${slot ? ' cgSlot' : ''}" data-grid="${data.lockers.indexOf(bay)}"
     ${slot ? 'data-n="0" data-kind="weapon" aria-pressed="false"' : 'data-vacant'} aria-label="${title}" title="${title}" style="--grade:${grade}">
     ${slot ? rarityFrame(slot.tier) : ''}<small>${label}</small><i class="cgProfile">${slot ? artwork(data, slot) : '+'}</i>
     <strong>${text(name)}</strong>${slot?.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
  };
  const pocket = (key: Pocket, label: string) => {
    const item = issued(kit, key).find((option) => option.active);
    if (!item)
      return `<button type="button" data-mount="${key}" aria-pressed="false" class="cgPocket" title="Choose ${label}">
      <i>+</i><small>${label}</small><strong>Empty</strong></button>`;
    const { kind, tier, count } = item;
    const facts = itemFacts(kind, tier)!;
    const name = text(facts.name);
    // The slot takes ten letters. A longer name keeps its first word.
    const short = kind === 'repairTool' ? 'Drill' : name.length > 10 ? name.split(' ')[0] : name;
    const grade = kind === 'repairTool' ? '' : lootTier(tier) + ' ';
    const title = `Change ${label} · ${grade}${name} × ${count}`;
    return `<button type="button" data-mount="${key}" aria-pressed="false" class="cgPocket" title="${title}" aria-label="${title}">
      <i>${itemArt(facts, tier)}</i><small>${label}</small><strong>${short}</strong><b>×${count}</b></button>`;
  };
  const guard = (key: ProtectionSlot) => {
    const bay = data.lockers.find((one) => one.protection === key);
    if (!bay) return '';
    const slot = bay.grid.items[0];
    const label = slot ? cargoName(data, slot) : 'Empty';
    const hint =
      slot && isProtection(slot.kind)
        ? lootTier(slot.tier) +
          ' · ' +
          protectionInfo(slot.kind, slot.tier, slot.plus) +
          (slot.locked ? ' · Locked' : '')
        : 'Find compatible gear';
    const title = text(bay.name + ' · ' + label + ' · ' + hint);
    return `<button type="button" data-mount="${key}" data-grid="${data.lockers.indexOf(bay)}" class="cgPocket${slot ? ' cgSlot' : ''}"
      ${slot ? `data-n="0" data-kind="${slot.kind}"` : 'data-vacant'} aria-pressed="false" title="${title}" aria-label="${title}"
      style="--grade:${cargoInk(slot?.kind ?? 'weapon', slot?.tier ?? 0)}">
      <i>${slot ? artwork(data, slot) : '+'}</i><small>${bay.name}</small><strong>${text(label)}</strong>${slot?.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
  };
  const penalty = paired(data);
  const warning = secondary
    ? `<small class="cgTrade"${penalty ? ' data-paired' : ''}>${penalty ? '−25% reserves' : 'Two guns · −25% reserves'}<span>${penalty ? ' per weapon' : ''}</span></small>`
    : '';
  return `<section class="cgBay cgKit" data-fixed aria-label="Equipped by ${text(kit.person.call)}">
   <div class="cgRail"><strong>Loadout</strong>${secondary ? '<small>Cross-Trained</small>' : ''}</div>
   <div class="cgMounts">${weapon(position(data, 'primary')!)}${secondary ? weapon(secondary) : ''}
   ${meleeMount(data)}${pocket('utility', 'Utility')}${pocket('throwable', 'Throw')}${guard('armor')}${guard('headgear')}</div>${warning}</section>`;
}

export function issueChoices(data: CargoPanel, pocket: Pocket) {
  const kit = data.kit!;
  const label = pocket === 'utility' ? 'Utility' : 'Throw';
  const choices = issued(kit, pocket)
    .map(({ kind, tier, count, active }) => {
      const grade = kind === 'repairTool' ? 'Standard issue' : lootTier(tier);
      const facts = itemFacts(kind, tier)!;
      const payload = isDrone(kind) ? ' · ' + facts.stats[0]!.value : '';
      return `<button class="cgIssue" type="button" data-issue="${kind}" aria-pressed="${active}" title="${text(facts.summary)}">
      <i>${itemArt(facts, tier)}</i><strong>${text(facts.name)} ×${count}</strong>
      <small>${grade}${payload} · ${active ? 'Equipped' : 'Equip'}</small></button>`;
    })
    .join('');
  const hint =
    pocket === 'utility'
      ? 'Choose one utility. Unlock drones and extra Ammo Boxes at a faction desk.'
      : 'Recruits can use grenades they brought or your crew unlocked at a faction desk.';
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
  if (isMelee(kind) && mount === 'melee')
    return data.lockers.find((bay) => bay.melee)?.grid.items[0]?.id === id
      ? { melee: 'honorblade' }
      : { melee: kind, item: id };
  if (isProtection(kind) && mount === protectionSlot(kind)) {
    const bay = data.lockers.find((locker) => locker.protection === mount);
    if (bay && bay.grid.items[0]?.id !== id) return { protection: 'equip', item: id };
  }
  if (kind === 'weapon' && (mount === 'primary' || mount === 'secondary')) {
    if (mount === 'secondary' && (!mounted(data, 'primary') || (!paired(data) && mounted(data, 'primary') === id)))
      return;
    if (position(data, mount) && mounted(data, mount) !== id) return { gun: id, slot: mount };
  }
  const { person, supplies } = data.kit;
  if (
    mount === 'utility' &&
    isUtility(kind) &&
    issuedUtility(person, supplies).kind !== kind &&
    utilityGrade(person, supplies, kind) !== undefined
  )
    return { utility: kind };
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
  const plan = reinforcement(data, item);
  const upgrade = plan
    ? `<button type="button" data-fit="upgrade"${plan.ready ? '' : ' disabled'}>${item.locked ? 'Unlock first' : 'Upgrade +' + plan.next}</button>`
    : '';
  if (isMelee(item.kind)) return button('melee', from.melee ? 'Use standard issue' : 'Equip melee') + upgrade;
  if (isProtection(item.kind)) {
    const mount = protectionSlot(item.kind);
    const bay = data.lockers.find((one) => one.protection === mount);
    if (!bay) return '';
    const wear = from.fixed
      ? button('remove', 'Unequip')
      : button(mount, (bay.grid.items.length ? 'Swap ' : 'Equip ') + mount);
    return wear + upgrade;
  }
  if (from.position === 'secondary') return button('stow', 'Stow secondary') + button('primary', 'Swap weapons');
  if (from.position === 'primary') return paired(data) ? button('secondary', 'Swap weapons') : '';
  if (item.kind === 'weapon')
    return (
      button('primary', 'Equip primary') +
      (fittingOrder(data, 'secondary', item) ? button('secondary', 'Equip secondary') : '')
    );
  const pocket = isUtility(item.kind) ? 'utility' : isThrowable(item.kind) ? 'throwable' : undefined;
  if (!pocket) return '';
  if (issued(kit, pocket).some(({ kind, active }) => active && item.kind === kind))
    return '<p>Already issued · Extra stock stays here.</p>';
  if (!fittingOrder(data, pocket, item)) return '<p>Reserve only · Unlock at a faction desk to issue.</p>';
  return button(pocket, pocket === 'utility' ? 'Equip utility' : 'Equip throw');
}

/** The quote and confirmation both count only unlocked stock aboard. */
export function reinforcement(data: CargoPanel, item: CargoSlot) {
  const { kind, tier, plus = 0 } = item;
  if (!(isProtection(kind) || isMelee(kind)) || !data.kit) return;
  const cost = protectionCost(tier, plus);
  if (!cost) return;
  const have =
    data.lockers
      .find((locker) => locker.key === 'vessel')
      ?.grid.items.reduce((n, part) => n + (!part.locked && part.kind === cost.item ? part.count : 0), 0) ?? 0;
  const next = plus + 1;
  const { quick, heavy } = isMelee(kind) ? meleeOf(kind, tier, next) : { quick: null, heavy: null };
  return {
    next,
    result: isProtection(kind) ? protectionInfo(kind, tier, next) : `Quick ${quick!.damage} · Heavy ${heavy!.damage}`,
    spend: cost.count + ' ' + goodsName(cost.item, cost.count),
    have,
    missing: Math.max(0, cost.count - have),
    ready: !item.locked && have >= cost.count,
  };
}

// This is the gear contribution sent to the field. Conditioning stays with the soldier.
function compareProtection(data: CargoPanel, from: Locker, piece: WornPiece) {
  const { kind, tier, plus } = piece;
  const slot = protectionSlot(kind);
  const worn = data.lockers.flatMap((bay) => {
    const item = bay.protection && bay.grid.items[0];
    return item && isProtection(item.kind) ? [{ ...item, kind: item.kind }] : [];
  });
  const row = (label: string, { hp, stamina }: ProtectionStats) => {
    const cell = (value: number) =>
      `<td data-trend="${Math.sign(value)}">${value < 0 ? '−' + -value : value > 0 ? '+' + value : '0'}</td>`;
    return `<tr><th scope="row">${label}</th>${cell(hp)}${cell(stamina)}</tr>`;
  };
  let rows = row('This piece', protectionStats(kind, tier, plus));
  let note = '';
  if (data.kit) {
    const current = protectionTotal(worn);
    rows += row('Worn now', current);
    if (!from.fixed) {
      const keep = worn.filter((item) => protectionSlot(item.kind) !== slot);
      const next = protectionTotal([...keep, piece]);
      rows += row('If fitted', next);
      const delta = protectionSummary({ hp: next.hp - current.hp, stamina: next.stamina - current.stamina });
      const replaced = worn.find((item) => protectionSlot(item.kind) === slot);
      if (replaced) note = `<small>Swap ${text(cargoName(data, replaced))} · ${delta || 'Same stats'}</small>`;
    }
  }
  return `<div class="cgPlan cgArmor"><table aria-label="Armor and headgear bonuses"><thead><tr><th scope="col">Bonus</th><th scope="col">HP</th><th scope="col">Stamina</th></tr></thead><tbody>${rows}</tbody></table>${note}</div>`;
}

export function plateDetails(data: CargoPanel, from: Locker, item: CargoSlot) {
  const { kind, tier, plus = 0 } = item;
  return isProtection(kind) ? compareProtection(data, from, { kind, tier, plus }) + gearLevel(data, item) : '';
}

/** How far a piece of armor or a blade is reinforced, and what its next + gives and spends. */
export function gearLevel(data: CargoPanel, item: CargoSlot) {
  const { plus = 0 } = item;
  const track = '+' + plus + ' / +' + protectionCap;
  const level = `<div class="cgRail"><small>${plus === protectionCap ? 'Fully reinforced' : 'Reinforcement'}</small><b>${track}</b></div>
    ${progress('Reinforcement', plus, protectionCap, track)}`;
  const plan = reinforcement(data, item);
  const next = plan
    ? `<div class="cgNext"><strong>Next +${plan.next} · ${plan.result}</strong>
    <small>${plan.spend} · ${plan.have} available</small>${plan.missing ? `<small class="cgUnlock">Need ${plan.missing} more aboard</small>` : ''}</div>`
    : '';
  const help = data.kit
    ? 'Extract to keep worn and packed gear.'
    : data.materials === undefined
      ? 'Extract with this piece to store it aboard. Equip and upgrade at the crew console.'
      : 'Select a permanent recruit to equip or upgrade this piece.';
  return `${level}${next}<p>${help}</p>`;
}
