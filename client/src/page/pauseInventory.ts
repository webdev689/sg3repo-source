import { carriedItem, itemDialog, type ItemReading } from './itemInspection.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { pieceOf } from '../platform/ordnance.ts';
// Inventory reads a single pause snapshot. Inspecting and sorting never alter the haul.
import { pauseContext } from '../platform/missionAccess.ts';
import { lootIcon, lootName } from '../platform/loot.ts';
import { fragArt } from './starfarerArt.ts';
export { fragArt } from './starfarerArt.ts';
import { fieldFrag } from '../../../shared/crew/market.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { starfarerPanel } from './starfarerCard.ts';
import { recovered, shortCount } from './recovery.ts';
import type { Choice, GunCarried, Paused } from '../platform/messages.ts';
import { effectDetails } from './weaponEffects.ts';
import { plainText } from './starfarerService.ts';
import { stampMask } from './menuText.ts';
import { stageOf } from '../platform/introStage.ts';

export function symbol(index: number): string {
  return `<i class="pSymbol" aria-hidden="true" style="--at:${(index % 6) * 20}% ${Math.floor(index / 6) * 50}%"></i>`;
}
export function cell(index: number): string {
  return `<i class="pObject" aria-hidden="true" style="--at:${((index % 7) * 100) / 6}% ${Math.floor(index / 7) * 100}%"></i>`;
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

export function firearmArt(gun: Pick<GunCarried, 'icon' | 'foundry'>): string {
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
      detail: support ? 'Call in the Gatling before entering the vault.' : 'Find a weapon in the wreck.',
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
/** What calls each of the four brought pieces on a pad. */
const PAD = ['A', 'B', 'X', 'Y'];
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
    const pieces = run.brought.map((slot, place) => `${run.pad ? PAD[place] : place + 1} ${pieceOf(slot)!.name}`);
    detail = run.touch ? 'Tap Orbitals, then choose a payload.' : `${hold} · ${pieces.join(' · ')}`;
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

export function packItems(run: Paused): Item[] {
  if (pauseContext(run) !== 'deployment') return [];
  const guide = orbitalGuide(run);
  const items: Item[] = [
    firearm(run.primary, false, run.canOperate),
    firearm(run.support, true, run.canOperate),
    {
      ...fieldFrag,
      label: 'Throw',
      art: fragArt,
      count: String(run.frags),
      available: run.frags > 0,
      detail: itemFacts(fieldFrag.id)!.summary,
      inspection: carriedItem(fieldFrag.id, run.frags),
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
      delete item.inspection;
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
      name: 'Team tags',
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
  const frag = items.find((item) => item.id === fieldFrag.id);
  if (!primary || !frag) return { equipment: [], bag: [] };
  // Match the HUD total across carried grades. The pack still inspects each grade separately.
  const stock = run.rescue ? 0 : (run.haul?.field.medkit.reduce((sum, count) => sum + count, 0) ?? 0);
  const patch = { kind: 'medkit', tier: 0 } as const;
  const utility: Item = {
    id: 'Utility',
    ...(!run.rescue && { inspection: carriedItem(patch.kind, stock, undefined, run.haul?.field.medkit) }),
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
  const slot = `<button id="equip${id}" data-item="${id}" ${item.inspection ? 'aria-haspopup="dialog" aria-controls="sfItemCard" ' : ''}class="pEquip ${weapon ? 'pWeapon' : 'pTool'}${available ? '' : ' pEmpty'}" aria-label="${label}${weapon && !available ? ' Empty' : ''}, ${available || weapon ? name : 'empty'}${count ? ', ' + count : ''}${state ? ', ' + state : ''}">${text}</button>`;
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
  const stacks = count + (count === 1 ? ' stack' : ' stacks');
  return `${starfarerPanel(starfarer, run)}
 <article class="pPane pPack">
 ${line('Equipment', inspect)}
 <div class="pGear">${equipment.map(positioned).join('')}</div>
 ${line('Field pack', `<span>${stacks}</span><button class="pSmall" id="sortPack" aria-label="Sort by name" aria-pressed="false" ${count < 2 ? 'disabled' : ''}>Sort</button>`)}
 <div class="pGrid" id="packGrid"></div>
 ${effects ? '<div class="pScroll" id="packBuffs" tabindex="0" hidden>' + effectDetails(effects) + '</div>' : ''}
 <div class="pInspect"><div id="itemInfo" aria-live="polite"></div>${run.rescue ? '' : '<button id="sfItemOpen" type="button" class="pSmall" aria-haspopup="dialog" aria-controls="sfItemCard" hidden>Inspect</button>'}<button id="packAction" class="pSmall" hidden></button>${run.tags ? '<button id="pTagsOpen" class="pSmall" type="button" aria-haspopup="dialog" aria-controls="pTagsCard" hidden>Read</button>' : ''}</div>
 </article>${run.rescue ? '' : itemDialog()}`;
}
