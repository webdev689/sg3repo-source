// Inventory reads a single pause snapshot. Inspecting and sorting never alter the haul.
import { carriedItem, itemDialog, type ItemReading } from './itemInspection.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { artAt } from '../platform/art.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import { lootIcon, lootName, lootTier, type ItemArt } from '../platform/loot.ts';
import { medpatchCounts, supplyTier } from '../platform/supplyGrades.ts';
import { fieldFrag } from '../../../shared/crew/market.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { isMelee, meleeOf, type MeleeId } from '../../../shared/crew/melee.ts';
import { bladeName } from './meleeView.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { utilities } from '../../../shared/crew/supplies.ts';
import { starfarerPanel } from './starfarerCard.ts';
import { recovered, shortCount } from './recovery.ts';
import { full } from './quantity.ts';
import type { CargoView, Choice, GunCarried, Paused } from '../platform/messages.ts';
import { effectDetails } from './weaponEffects.ts';
import { plainText } from './starfarerService.ts';

export function symbol(index: number): string {
  return `<i class="pSymbol" aria-hidden="true" style="--at:${(index % 6) * 20}% ${Math.floor(index / 6) * 50}%"></i>`;
}
export const line = (name: string, extra = '') => `<div class="pLine"><h3>${name}</h3><i></i>${extra}</div>`;

export type Item = {
  inspection?: ItemReading | undefined;
  melee?: MeleeId;
  gun?: GunCarried;
  effects?: GunCarried['effects'];
  id: string;
  name: string;
  /** Keep rarities of the same item together when sorting by name. */
  group?: string;
  art: string;
  label: string;
  detail: string;
  count?: string;
  stacks?: number;
  available: boolean;
  action?: Extract<Choice, { kind: 'packAction' }>['action'];
};

/** The ordnance weapons as their side views lie on their sheet, one under the other. */
const HEAVY = ['Gatling', 'Flamethrower', 'Lobber'];
/** An ordnance weapon's side view, or nothing for any other piece. */
export function heavyArt(name: string): string | undefined {
  const row = HEAVY.indexOf(name) * 50;
  if (row < 0) return;
  return `<i class="pGun" style="background:url(${artAt('mission/ordnance/icons')}) 0 ${row}% / 100% 300%"></i>`;
}

export function firearmArt(gun: Pick<GunCarried, 'icon' | 'foundry' | 'name'>): string {
  if (gun.foundry) return '<i class="pGun" data-field-icon aria-hidden="true"></i>';
  return heavyArt(gun.name) ?? `<i class="pGun" style="--row:${(gun.icon * 100) / 16}%"></i>`;
}

function firearm(gun: GunCarried | null, canOperate: boolean, secondary = false): Item {
  const id = secondary ? 'Secondary' : 'Primary';
  const place = { id, label: id };
  if (!gun)
    return {
      ...place,
      name: 'Weapon',
      art: symbol(8),
      detail: '',
      available: false,
    };
  const action = !canOperate
    ? undefined
    : gun.active
      ? gun.ammo < (gun.armory?.loadedRounds ?? gun.mag) && gun.action !== 'reload'
        ? 'reload'
        : undefined
      : secondary
        ? 'secondary'
        : 'primary';
  return {
    ...place,
    name: gun.name,
    gun,
    ...(gun.active && gun.effects && { effects: gun.effects }),
    art: firearmArt(gun),
    // Its readings say it.
    detail: '',
    available: true,
    count: String(gun.ammo),
    ...(action ? { action } : {}),
  };
}

/** What a slot of the equipment strip holds. */
export const slotArt = (kind: ItemArt, tier = 0) =>
  `<i class="pLoot" aria-hidden="true">${lootIcon({ kind, tier })}</i>`;

export function packItems(run: Paused): Item[] {
  if (pauseContext(run) !== 'deployment') return [];
  const { kind, grade } = run.grenade ?? { kind: 'frag' };
  const thrown = itemFacts(kind, grade)!;
  const items: Item[] = [
    firearm(run.primary, run.canOperate),
    ...(run.secondary ? [firearm(run.secondary, run.canOperate, true)] : []),
    {
      id: fieldFrag.id,
      name: (grade === undefined ? '' : lootTier(grade) + ' ') + thrown.name,
      label: 'Throw',
      art: slotArt(kind, grade),
      count: String(run.frags),
      available: run.frags > 0,
      detail: thrown.summary,
      inspection: carriedItem(kind, run.frags, grade),
    },
  ];
  if (run.rescue) {
    const { order, action, hint } = run.rescue;
    for (const item of items) {
      item.available = false;
      delete item.action;
      delete item.gun;
      delete item.effects;
      delete item.count;
      delete item.inspection;
      item.detail = 'Unavailable during field care.';
    }
    items[0]!.name = plainText(order).replaceAll('"', '&quot;');
    items[0]!.art = symbol(8);
    items[0]!.detail = plainText(hint ? action + ' ' + hint : action);
    return items;
  }
  if (run.haul) items.push(...recovered(run.haul.field, false));
  return items;
}

// The strip holds equipped gear. Only recovered stacks use pack cells.
export const fieldPack = (items: Item[]) => items.filter((item) => item.available && item.group);

const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0);
/** The unlocked Medpatches in the pack, by grade: what the mission spends beside the issued ones. */
function spares(cargo: CargoView | undefined): number[] {
  const counts = [0, 0, 0];
  for (const item of cargo?.pack.items ?? [])
    if (item.kind === 'medkit' && !item.locked) counts[supplyTier(item.tier)]! += item.count;
  return counts;
}

/** `run` once its soldier carries what `cargo` says. */
export function repacked({ grenade: _before, device: _device, ...run }: Paused, cargo: CargoView): Paused {
  const { frags, grenade, medkit, device } = cargo,
    { haul } = run;
  const next = grenade && { grenade };
  return {
    ...run,
    ...next,
    ...(device && { device }),
    cargo,
    frags,
    ...(haul && { haul: { ...haul, field: { ...haul.field, medkit } } }),
  };
}

/** The strip of each run shown: its markup, the presses on it and a change of its pack all read the same items. */
const strips = new WeakMap<Paused, Item[]>();

function issuedSlot({ kind, grade, stock, flying }: NonNullable<Paused['device']>): Item {
  const facts = itemFacts(kind, grade)!;
  return {
    id: 'Utility',
    label: 'Utility',
    name: lootTier(grade) + ' ' + facts.name,
    art: slotArt(facts.art, grade),
    count: flying ? 'Live' : stock ? String(stock) : 'Spent',
    inspection: carriedItem(kind, stock, grade),
    available: true,
    detail: flying ? 'In flight. ' + facts.summary : stock ? facts.summary : 'Spent for this mission.',
  };
}

/** Starfarer shares its visible slots with input. Orbital equipment stays in the mission record. */
export function fieldInventory(run: Paused): { equipment: Item[]; bag: Item[] } {
  const items = packItems(run);
  const primary = items.find((item) => item.id === 'Primary');
  const frag = items.find((item) => item.id === fieldFrag.id);
  if (!primary || !frag) return { equipment: [], bag: [] };
  // Match the HUD total across carried grades: the issued ones and the pack's unlocked ones.
  const packed = spares(run.cargo);
  const grades = medpatchCounts(run.haul?.field.medkit ?? []).map((count, tier) => count + packed[tier]!);
  const stock = run.rescue ? 0 : sum(grades);
  const patch = { kind: 'medkit', tier: 0 } as const;
  const tool = itemFacts(utilities.repairTool)!;
  const issued: Item = {
    id: 'Utility',
    ...(!run.rescue && { inspection: carriedItem(patch.kind, stock, undefined, grades) }),
    name: lootName(patch),
    label: 'Utility',
    art: slotArt(patch.kind),
    count: String(stock),
    available: stock > 0,
    detail: stock ? `${full(stock)} carried. Inspect to see each grade.` : 'No Medpatches to use.',
    ...(run.tool && {
      ...(!run.rescue && { inspection: carriedItem(tool.id, 1) }),
      ...{ name: tool.name, art: slotArt(tool.art), count: '1', available: !run.rescue, detail: tool.summary },
    }),
  };
  const utility: Item =
    run.utilityEmpty && !run.tool
      ? {
          id: 'Utility',
          label: 'Utility',
          name: 'Empty',
          art: symbol(8),
          available: false,
          detail: 'No utility equipped.',
        }
      : run.device && !run.rescue
        ? issuedSlot(run.device)
        : issued;
  const secondary = items.find((item) => item.id === 'Secondary');
  const blade = !run.rescue && isMelee(run.melee) && meleeOf(run.melee, run.meleeTier, run.meleePlus);
  const melee: Item[] = blade
    ? [
        {
          id: 'Melee',
          label: 'Melee · ' + lootTier(blade.tier),
          name: bladeName(blade),
          melee: blade.id,
          art: `<i class="pLoot mlBlade" aria-hidden="true">${meleeArt(blade.id, run.primary?.foundry ?? run.pledge, blade.tier)}</i>`,
          detail: blade.description,
          available: true,
        },
      ]
    : [];
  const equipment = strips.get(run) ?? [primary, ...(secondary ? [secondary] : []), ...melee, utility, frag];
  strips.set(run, equipment);
  // Beside a pack with cells of its own nothing of the haul is drawn: the strip's slot stands for every Medpatch.
  const bag = run.cargo ? equipment.filter((item) => item.id === 'Utility' && item.available) : fieldPack(items);
  return { equipment, bag };
}

/** What a slot of the strip shows, and what a screen reader says of it. */
export function worded({ id, name, gun, label, art, count, available, inspection }: Item) {
  const weapon = id === 'Primary' || id === 'Secondary';
  const state = gun?.active ? (gun.action === 'reload' ? 'Reloading' : 'In hand') : '';
  const ammo = gun ? `<b class="pRounds">${gun.ammo}<small> / ${gun.mag}</small></b>` : '';
  const grade = available && inspection?.tier !== undefined ? ' · ' + lootTier(inspection.tier) : '';
  const title = available ? (inspection?.facts.name ?? name) : 'Empty';
  const text = weapon
    ? `<span class="pGunLabel">${label}${state ? `<em>${state}</em>` : ''}</span>
       ${available ? art : symbol(8)}
       <span class="pGunName"><strong>${title}</strong>${ammo}</span>`
    : `${available ? art : symbol(8)}<span class="pToolName"><small>${label}${grade}</small><strong>${title}</strong></span>${count ? `<b>${shortCount(count)}</b>` : ''}`;
  const said = `${label}${weapon && !available ? ' Empty' : ''}, ${available || weapon ? name : 'empty'}${count ? ', ' + count : ''}${state ? ', ' + state : ''}`;
  return { text, said };
}

function positioned(item: Item): string {
  const { id, gun, available } = item;
  const weapon = id === 'Primary' || id === 'Secondary';
  const { text, said } = worded(item);
  const slot = `<button id="equip${id}" data-item="${id}" ${item.inspection || item.melee ? 'aria-haspopup="dialog" aria-controls="sfItemCard" ' : ''}class="pEquip ${weapon ? 'pWeapon' : 'pTool'}${available ? '' : ' pEmpty'}" aria-label="${said}">${text}</button>`;
  if (!weapon) return slot;
  const inspect = gun
    ? `<button id="${id === 'Secondary' ? 'sfSecondaryOpen' : 'sfGunOpen'}" class="sfGunOpen" type="button" aria-label="Inspect ${id} · ${plainText(gun.name)}" aria-haspopup="dialog" aria-controls="sfGunCard">Inspect</button>`
    : '';
  return `<div class="pPrimary">${slot}${inspect}</div>`;
}

export function inspectItem(item: Item): string {
  const gun = item.gun;
  if (gun?.interval && gun.reload) {
    const stat = (label: string, value: string, reading = false) =>
      `<div class="pStat"><span>${label}</span><b${reading ? ' class="pReading"' : ''}>${value}</b></div>`;
    return (
      `<div class="pSelected"><span>${item.label}</span><b>${item.name}</b></div>` +
      stat('Feed', gun.feed.charAt(0).toUpperCase() + gun.feed.slice(1)) +
      stat('Fire rate', Math.round(gun.armory?.rpm ?? 60 / gun.interval) + ' RPM', true) +
      stat(gun.armory?.foundry === 'Crimson' ? 'Vent' : 'Reload', gun.reload.toFixed(2) + ' s', true)
    );
  }
  const amount =
    item.label === 'Currency' && item.count ? `<strong class="pAmount">${full(Number(item.count))}</strong> · ` : '';
  return `${item.art}<div class="pDescription"><b>${item.name}</b><span>${amount}${item.detail}</span></div>`;
}

export function commanderPreview(hidden: boolean, anonymous = false): string {
  if (anonymous)
    return '<div class="pDock"><canvas class="pauseActor" aria-label="Commander silhouette"></canvas></div>';
  return `<div class="pDock">${
    hidden
      ? symbol(2)
      : `<canvas id="commanderActor" class="pauseActor" aria-label="Commander preview"></canvas>
  <button id="turnCrewPrev" data-turn="left" aria-label="Turn left"></button>
  <button id="turnCrewNext" data-turn="right" aria-label="Turn right"></button>`
  }</div>`;
}

export function inventory(run: Paused, starfarer: Starfarer | null): string {
  if (pauseContext(run) !== 'deployment') return '';
  const { equipment, bag } = fieldInventory(run);
  const active = run.support?.active ? run.support : run.secondary?.active ? run.secondary : run.primary;
  const effects = !run.rescue && active?.active ? active.effects : undefined;
  const inspect = effects
    ? '<button id="inspectBuffs" aria-controls="packBuffs" aria-expanded="false" class="pSmall" type="button">Buffs</button>'
    : '';
  const count = bag.reduce((sum, item) => sum + (item.stacks ?? 1), 0);
  const stacks = full(count) + (count === 1 ? ' stack' : ' stacks');
  const tools = run.cargo
    ? '<span id="cgCount"></span><button class="pSmall" id="sortPack" aria-haspopup="dialog" aria-controls="cgCard">Manage</button>'
    : `<span>${stacks}</span><button class="pSmall" id="sortPack" aria-label="Sort by name" aria-pressed="false" ${count < 2 ? 'disabled' : ''}>Sort</button>`;
  return `${starfarerPanel(starfarer, run)}
 <article class="pPane pPack">
 ${line('Equipment', inspect)}
 <div class="pGear"${run.secondary ? ' data-paired' : ''}>${equipment.map(positioned).join('')}</div>
 ${line('Field pack', tools)}
 <div class="${run.cargo ? 'cgMini' : 'pGrid'}" id="packGrid"></div>
 ${effects ? '<div class="pScroll" id="packBuffs" tabindex="0" hidden>' + effectDetails(effects) + '</div>' : ''}
 <div class="pInspect"><div id="itemInfo" aria-live="polite"></div>${run.rescue ? '' : '<button id="sfItemOpen" type="button" class="pSmall" aria-haspopup="dialog" aria-controls="sfItemCard" hidden>Inspect</button>'}<button id="packAction" class="pSmall" hidden></button></div>
 </article>${run.rescue ? '' : itemDialog()}`;
}
