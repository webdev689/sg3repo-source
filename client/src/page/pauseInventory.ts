// Inventory reads a single pause snapshot. Inspecting and sorting never alter the haul.
import { carriedItem, itemDialog, type ItemReading } from './itemInspection.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { artAt } from '../platform/art.ts';
import { pieceOf } from '../platform/ordnance.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import { lootIcon, lootName, lootTier, type ItemArt } from '../platform/loot.ts';
import { medpatchCounts, supplyTier } from '../platform/supplyGrades.ts';
import { fieldFrag } from '../../../shared/crew/market.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { utilities } from '../../../shared/crew/supplies.ts';
import { starfarerPanel } from './starfarerCard.ts';
import { recovered, shortCount } from './recovery.ts';
import { full } from './quantity.ts';
import type { CargoView, Choice, GunCarried, Paused } from '../platform/messages.ts';
import { effectDetails } from './weaponEffects.ts';
import { plainText } from './starfarerService.ts';
import { stageOf } from '../platform/introStage.ts';

export function symbol(index: number): string {
  return `<i class="pSymbol" aria-hidden="true" style="--at:${(index % 6) * 20}% ${Math.floor(index / 6) * 50}%"></i>`;
}
export const line = (name: string, extra = '') => `<div class="pLine"><h3>${name}</h3><i></i>${extra}</div>`;

export type Item = {
  inspection?: ItemReading | undefined;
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

function firearm(gun: GunCarried | null, canOperate: boolean): Item {
  const place = { id: 'Primary', label: 'Primary' };
  if (!gun)
    return {
      ...place,
      name: 'Weapon',
      art: symbol(8),
      detail: 'Find a weapon in the wreck.',
      available: false,
    };
  const action = !canOperate
    ? undefined
    : gun.active
      ? gun.ammo < gun.mag && gun.action !== 'reload'
        ? 'reload'
        : undefined
      : 'primary';
  const state = gun.active ? (gun.action === 'reload' ? 'Reloading' : 'In hand') : 'Stowed';
  return {
    ...place,
    name: gun.name,
    gun,
    ...(gun.active && gun.effects && { effects: gun.effects }),
    art: firearmArt(gun),
    detail: `${state} · ${gun.ammo} / ${gun.mag} ${gun.feed}`,
    available: true,
    count: String(gun.ammo),
    ...(action ? { action } : {}),
  };
}

/** What calls each of the four brought pieces on a pad. */
const PAD = ['A', 'B', 'X', 'Y'];
/** Quick calls use the order displayed in the Orbitals shortcut. */
export function orbitalGuide(run: Paused) {
  const stage = stageOf(run.step);
  const field = stage.fieldSupport;
  const gatling = stage.heavy || (run.drill && stage.heavyLanded);
  const relay = stage.relay && run.boost === null && !run.practice && !run.drill;
  const control = run.touch ? 'Cast' : run.pad ? 'D-pad up' : 'Q';
  const hold = 'Hold ' + control;
  const first = hold + (run.pad ? ' and press A' : ' and press 1');
  const ready = run.ordnance === 'ready';
  const inbound = run.ordnance === 'inbound';
  const id = run.orbital || (gatling || stage.heavyInbound ? 1 : 0);
  const name = pieceOf(id)?.name ?? 'Orbital support';
  const call = ready
    ? `Aim and tap ${control} to throw the Gatling beacon.`
    : run.touch
      ? 'Tap Orbitals, then Gatling.'
      : `${first} to call the Gatling.`;
  const boost =
    !relay && !field
      ? 'Call the boost pack at the west relay or outside.'
      : run.touch
        ? 'Tap Orbitals, then Boost pack' + (relay ? ' at the west relay.' : '.')
        : field
          ? `${hold} and press ${run.pad ? 'X' : '3'} for the boost pack.`
          : `${first} at the west relay for the boost pack.`;
  let status = run.ordnance === 'spent' ? 'Delivered' : 'Offline';
  let detail = 'Orbital support offline.';
  if (inbound) {
    const time = Math.max(0, 2.39 - (run.flightAge ?? run.age)).toFixed(1);
    status = `Inbound · ${time} s`;
    detail = `${name} · ${time} s to impact`;
  } else if (ready) {
    status = `Armed · Tap ${control}`;
    detail = `${name} · Armed · Tap ${control} to throw.`;
  } else if (run.brought) {
    status = run.touch ? 'Tap Orbitals' : hold;
    if (run.touch) detail = 'Tap Orbitals, then choose a payload.';
    else if (run.brought.length > 4) {
      detail =
        hold + (run.pad ? ' · A/B/X/Y personal · RB + A/B/X/Y field support' : ' · 1–4 personal · 5–8 field support');
    } else {
      const pieces = run.brought.map((slot, place) => `${run.pad ? PAD[place] : place + 1} ${pieceOf(slot)!.name}`);
      detail = `${hold} · ${pieces.join(' · ')}`;
    }
  } else if (gatling || field) {
    status = run.touch ? 'Tap Orbitals' : hold;
    const pack = run.boost === null && !run.practice && !run.drill;
    detail = gatling
      ? call
      : run.touch
        ? 'Tap Orbitals, then choose a payload.'
        : `${hold} · ${run.pad ? 'A supplies · B strike' : '1 supplies · 2 strike'}` +
          (pack ? (run.pad ? ' · X boost' : ' · 3 boost') : '');
  } else if (relay) {
    status = 'West bay relay';
    detail = boost;
  } else if (stage.heavyLanded) {
    status = 'Awaiting pickup';
    detail = 'Collect the Gatling at the drop.';
  } else if (stage.relay && run.boost !== null) {
    status = 'Boost fitted';
    detail = 'Boost pack fitted. Jump again in midair.';
  }
  return { name, status, detail, call, boost };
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
export function repacked({ grenade: _before, ...run }: Paused, cargo: CargoView): Paused {
  const { frags, grenade, medkit } = cargo,
    { haul } = run;
  const next = grenade && { grenade };
  return { ...run, ...next, cargo, frags, ...(haul && { haul: { ...haul, field: { ...haul.field, medkit } } }) };
}

/** The strip of each run shown: its markup, the presses on it and a change of its pack all read the same items. */
const strips = new WeakMap<Paused, Item[]>();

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
  const utility: Item = {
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
  const equipment = strips.get(run) ?? [primary, utility, frag];
  strips.set(run, equipment);
  // Beside a pack with cells of its own nothing of the haul is drawn: the strip's slot stands for every Medpatch.
  const bag = run.cargo ? equipment.filter((item) => item.id === 'Utility' && item.available) : fieldPack(items);
  return { equipment, bag };
}

/** What a slot of the strip shows, and what a screen reader says of it. */
export function worded({ id, name, gun, label, art, count, available, inspection }: Item) {
  const weapon = id === 'Primary';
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
  const weapon = id === 'Primary';
  const { text, said } = worded(item);
  const slot = `<button id="equip${id}" data-item="${id}" ${item.inspection ? 'aria-haspopup="dialog" aria-controls="sfItemCard" ' : ''}class="pEquip ${weapon ? 'pWeapon' : 'pTool'}${available ? '' : ' pEmpty'}" aria-label="${said}">${text}</button>`;
  if (!weapon) return slot;
  const inspect = gun
    ? '<button id="sfGunOpen" class="sfGunOpen" type="button" aria-haspopup="dialog" aria-controls="sfGunCard">Inspect</button>'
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
      stat('Fire rate', Math.round(60 / gun.interval) + ' RPM', true) +
      stat('Reload', gun.reload.toFixed(2) + ' s', true)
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
  const active = run.support?.active ? run.support : run.primary;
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
 <div class="pGear">${equipment.map(positioned).join('')}</div>
 ${line('Field pack', tools)}
 <div class="${run.cargo ? 'cgMini' : 'pGrid'}" id="packGrid"></div>
 ${effects ? '<div class="pScroll" id="packBuffs" tabindex="0" hidden>' + effectDetails(effects) + '</div>' : ''}
 <div class="pInspect"><div id="itemInfo" aria-live="polite"></div>${run.rescue ? '' : '<button id="sfItemOpen" type="button" class="pSmall" aria-haspopup="dialog" aria-controls="sfItemCard" hidden>Inspect</button>'}<button id="packAction" class="pSmall" hidden></button></div>
 </article>${run.rescue ? '' : itemDialog()}`;
}
