// Inventory reads a single pause snapshot. Inspecting and sorting never alter the haul.
import type { CommandRecord } from '../platform/commandRecord.ts';
import { inMission } from '../platform/missionAccess.ts';
import { lootIcon, lootName } from '../platform/loot.ts';
import type { Starfarer } from '../platform/starfarer.ts';
import { starfarerPanel } from './starfarerCard.ts';
import { recovered, shortCount, wallet } from './recovery.ts';
import type { Choice, GunCarried, Paused } from '../platform/messages.ts';
import { effectDetails } from './weaponEffects.ts';
import { plainText } from './starfarerService.ts';
import { stampMask } from './menuText.ts';

export function symbol(index: number): string {
  return `<i class="pSymbol" aria-hidden="true" style="--at:${(index % 6) * 20}% ${Math.floor(index / 6) * 50}%"></i>`;
}
export function cell(index: number): string {
  return `<i class="pObject" aria-hidden="true" style="--at:${((index % 7) * 100) / 6}% ${Math.floor(index / 7) * 100}%"></i>`;
}
export const line = (name: string, extra = '') => `<div class="pLine"><h3>${name}</h3><i></i>${extra}</div>`;

// Segmented frag with a steel spoon, matching the slot on the field HUD.
export const fragArt = `<svg class="pFrag" viewBox="0 0 22 20" shape-rendering="crispEdges" aria-hidden="true">
<path fill="#070d17" d="M6 1H14V0H19L21 2V5L19 7H16L18 9V15L14 19H9L5 15V10H2L6 2Z"/>
<path fill="#bfc7c6" d="M15 2L16 1H19L20 2V5L19 6H16L15 5ZM16 2V5H19V2Z" fill-rule="evenodd"/>
<path fill="#5b6866" d="M7 2H15V4H8L5 10H3Z"/><path fill="#e4e5cb" d="M7 2H13V3H8L4 10H3Z"/>
<path fill="#302d20" d="M9 6H14L17 9V15L14 18H9L6 15V9Z"/>
<path fill="#a99d6b" d="M6 8H9V10H6ZM6 11H9V13H6ZM7 14H9V16H7Z"/>
<path fill="#83774d" d="M10 8H13V10H10ZM10 11H13V13H10ZM10 14H13V16H10Z"/>
<path fill="#636049" d="M14 8H17V10H14ZM14 11H17V13H14ZM14 14H16V16H14ZM9 17H14V18H9Z"/>
<path fill="#dfcb8e" d="M7 8H9V9H7ZM7 11H9V12H7ZM7 14H9V15H7Z"/>
<path fill="#c3ad7b" d="M10 8H13V9H10ZM10 11H13V12H10ZM10 14H13V15H10Z"/>
<path fill="#bb8046" d="M7 6H16V7H7Z"/><path fill="#f5c580" d="M8 5H15V6H8Z"/></svg>`;

export type Item = {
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
  available: boolean;
  action?: Extract<Choice, { kind: 'packAction' }>['action'];
};

export function firearmArt(gun: GunCarried): string {
  if (gun.foundry) return '<i class="pGun" data-field-icon aria-hidden="true"></i>';
  return `<i class="pGun" style="--row:${(gun.icon * 100) / 16}%"></i>`;
}

function firearm(gun: GunCarried | null, support: boolean, canOperate: boolean): Item {
  const label = support ? 'Support' : 'Primary';
  const id = label;
  if (!gun)
    return {
      id,
      label,
      name: support ? 'Gatling' : 'Weapon',
      art: symbol(8),
      detail: support ? 'Call in the Gatling before entering the vault.' : 'Recover your weapon at the supply rack.',
      available: false,
    };
  const action = !canOperate
    ? undefined
    : gun.active
      ? gun.ammo < gun.mag && gun.action !== 'reload'
        ? 'reload'
        : undefined
      : support
        ? 'secondary'
        : 'primary';
  const state = gun.active ? (gun.action === 'reload' ? 'Reloading' : 'In hand') : 'Stowed';
  return {
    id,
    label,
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

/** Quick calls use the order displayed in the Orbitals shortcut. */
export function orbitalGuide(run: Paused) {
  const field = run.step === 'pad' || run.step === 'siege';
  const gatling = run.step === 'throw' || (run.drill && run.step === 'heavy');
  const relay = run.step === 'breach' && run.boost === null && !run.practice && !run.drill;
  const control = run.touch ? 'Cast' : run.pad ? 'D-pad up' : 'Q';
  const hold = 'Hold ' + control;
  const first = hold + (run.pad ? ' and press A' : ' and press 1');
  const ready = run.ordnance === 'ready';
  const inbound = run.ordnance === 'inbound';
  const id = run.orbital || (gatling || run.step === 'inbound' ? 1 : 0);
  const name =
    ['Orbital support', 'Gatling', 'Field supplies', 'Kinetic strike', 'Boost pack'][id] ?? 'Orbital support';
  const call = ready
    ? `Aim and tap ${control} to throw the Gatling beacon.`
    : run.touch
      ? 'Tap Orbitals, then Gatling.'
      : `${first} to call the Gatling.`;
  const boost =
    !relay && !field
      ? 'Call the boost pack at the west relay or outside.'
      : run.touch
        ? 'Tap Orbitals, then Boost Pack' + (relay ? ' at the west relay.' : '.')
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
  } else if (run.step === 'heavy') {
    status = 'Awaiting pickup';
    detail = 'Collect the Gatling at the drop.';
  } else if (run.step === 'breach' && run.boost !== null) {
    status = 'Boost fitted';
    detail = 'Boost pack fitted. Jump again in midair.';
  }
  return { name, status, detail, call, boost };
}

export function packItems(run: Paused): Item[] {
  if (!inMission(run.step, run.practice, run.drill)) return [];
  const guide = orbitalGuide(run);
  const items: Item[] = [
    firearm(run.primary, false, run.canOperate),
    firearm(run.support, true, run.canOperate),
    {
      id: 'Frag',
      name: 'Fragmentation grenade',
      label: 'Throw',
      art: fragArt,
      count: String(run.frags),
      available: run.frags > 0,
      detail: run.frags
        ? 'Throw at the striped pressure seal to breach it.'
        : 'Restock at the demolition locker or a supply crate.',
    },
    {
      id: 'Beacon',
      name: 'Orbital beacon',
      label: 'Beacon',
      art: cell(7),
      available: true,
      detail: guide.detail,
    },
    {
      id: 'Boost',
      name: 'Boost pack',
      label: 'Pack',
      art: cell(3),
      count: run.boost === null ? '' : run.boost + '%',
      available: run.boost !== null,
      detail:
        run.boost === null
          ? run.orbital === 4
            ? guide.detail
            : guide.boost
          : `${run.boost}% charge · Jump again in midair.`,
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
      item.detail = 'Unavailable during field care.';
    }
    items[0]!.name = plainText(order).replaceAll('"', '&quot;');
    items[0]!.art = symbol(8);
    items[0]!.detail = plainText(hint ? action + ' ' + hint : action);
    items[1]!.name = 'Support';
    return items;
  }
  if (run.tags)
    items.push({
      id: 'Tags',
      name: 'Service tags',
      label: 'Tags',
      art: cell(8),
      available: true,
      count: String(stampMask(run.tags)),
      detail: 'Read the search team’s recovered transmissions.',
    });
  if (run.haul) items.push(...recovered(run.haul.field, false));
  return items;
}

// The strip holds equipped gear. Only recovered stacks and tags use pack cells.
export const fieldPack = (items: Item[]) =>
  items.filter((item) => item.available && (item.group || item.id === 'Tags'));

/** Starfarer shares its visible slots with input. Orbital equipment stays in the mission record. */
export function fieldInventory(run: Paused): { equipment: Item[]; bag: Item[] } {
  const items = packItems(run);
  const primary = items.find((item) => item.id === 'Primary');
  const frag = items.find((item) => item.id === 'Frag');
  if (!primary || !frag) return { equipment: [], bag: [] };
  // Match the HUD total across carried grades. The pack still inspects each grade separately.
  const stock = run.rescue ? 0 : (run.haul?.field.medkit.reduce((sum, count) => sum + count, 0) ?? 0);
  const patch = { kind: 'medkit', tier: 0 } as const;
  const utility: Item = {
    id: 'Utility',
    name: lootName(patch),
    label: 'Utility',
    art: `<i class="pLoot" aria-hidden="true">${lootIcon(patch)}</i>`,
    count: String(stock),
    available: stock > 0,
    detail: stock ? `${stock} carried. Inspect each grade in the field pack.` : 'No Medpatches carried.',
  };
  return { equipment: [primary, utility, frag], bag: fieldPack(items) };
}

function positioned(item: Item): string {
  const { id, name, gun, label, art, count, available } = item;
  const weapon = id === 'Primary';
  const state = gun?.active ? (gun.action === 'reload' ? 'Reloading' : 'In hand') : '';
  const ammo = gun ? `<b class="pRounds">${gun.ammo}<small> / ${gun.mag}</small></b>` : '';
  const title = available ? name : 'Empty';
  const text = weapon
    ? `<span class="pGunLabel">${label}${state ? `<em>${state}</em>` : ''}</span>
       ${available ? art : symbol(8)}
       <span class="pGunName"><strong>${title}</strong>${ammo}</span>`
    : `${available ? art : symbol(8)}<span>${label}</span>${count ? `<b>${shortCount(count)}</b>` : ''}`;
  const slot = `<button id="equip${id}" data-item="${id}" class="pEquip ${weapon ? 'pWeapon' : 'pTool'}${available ? '' : ' pEmpty'}" aria-label="${label}${weapon && !available ? ' Empty' : ''}, ${available || weapon ? name : 'empty'}${count ? ', ' + count : ''}${state ? ', ' + state : ''}">${text}</button>`;
  if (!weapon) return slot;
  const inspect = gun
    ? '<button id="sfGunOpen" class="sfGunOpen" type="button" aria-haspopup="dialog" aria-controls="sfGunCard">Inspect</button>'
    : '';
  return `<div class="pPrimary">${slot}${inspect}</div>`;
}

export function inspectItem(item: Item): string {
  const gun = item.gun;
  if (gun?.interval && gun.reload) {
    const stat = (label: string, value: string) => `<div class="pStat"><span>${label}</span><b>${value}</b></div>`;
    return (
      `<div class="pSelected"><span>${item.label}</span><b>${item.name}</b></div>` +
      stat('Feed', gun.feed.charAt(0).toUpperCase() + gun.feed.slice(1)) +
      stat('Fire rate', Math.round(60 / gun.interval) + ' RPM') +
      stat('Reload', gun.reload.toFixed(2) + ' s')
    );
  }
  return `${item.art}<div class="pDescription"><b>${item.name}</b><span>${item.detail}</span></div>`;
}

export function commanderPreview(hidden: boolean): string {
  return `<div class="pDock">${
    hidden
      ? symbol(2)
      : `<canvas id="commanderActor" class="pauseActor" aria-label="Commander preview"></canvas>
  <button id="turnCrewPrev" data-turn="left" aria-label="Turn left"></button>
  <button id="turnCrewNext" data-turn="right" aria-label="Turn right"></button>`
  }</div>`;
}

export function inventory(run: Paused, starfarer: Starfarer | null, record: CommandRecord | null = null): string {
  if (!inMission(run.step, run.practice, run.drill)) return '';
  const { equipment, bag } = fieldInventory(run);
  const active = run.support?.active ? run.support : run.primary;
  const effects = !run.rescue && active?.active ? active.effects : undefined;
  const inspect = effects
    ? '<button id="inspectBuffs" aria-controls="packBuffs" aria-expanded="false" class="pSmall" type="button">Buffs</button>'
    : '';
  const count = bag.length;
  const stacks = count + (count === 1 ? ' stack' : ' stacks');
  return `${starfarerPanel(starfarer, run, wallet(run.haul, false, record, run.commandBank))}
 <article class="pPane pPack">
 ${line('Equipment', inspect)}
 <div class="pGear">${equipment.map(positioned).join('')}</div>
 ${line('Field pack', `<span>${stacks}</span><button class="pSmall" id="sortPack" aria-label="Sort by name" aria-pressed="false" ${count < 2 ? 'disabled' : ''}>Sort</button>`)}
 <div class="pGrid" id="packGrid"></div>
 ${effects ? '<div class="pScroll" id="packBuffs" tabindex="0" hidden>' + effectDetails(effects) + '</div>' : ''}
 <div class="pInspect"><div id="itemInfo" aria-live="polite"></div><button id="packAction" class="pSmall" hidden></button>${run.tags ? '<button id="pTagsOpen" class="pSmall" type="button" aria-haspopup="dialog" aria-controls="pTagsCard" hidden>Read</button>' : ''}</div>
 </article>`;
}
