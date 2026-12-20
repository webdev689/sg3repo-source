// The pause kit's 6 × 3 pack projects one room snapshot. The grid and the equipment
// strip select the same entry. Neither slot references nor sorting mutate counts.
import type { Choice, GunCarried, Paused } from '../platform/messages.ts';
import { briefingZ } from '../platform/briefings.ts';
import { originList, stampMask } from './menuText.ts';

export const plain = (text: unknown): string =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function symbol(index: number): string {
  return `<i class="pSymbol" aria-hidden="true" style="--at:${(index % 6) * 20}% ${Math.floor(index / 6) * 50}%"></i>`;
}
function cell(index: number): string {
  return `<i class="pObject" aria-hidden="true" style="--at:${((index % 7) * 100) / 6}% ${Math.floor(index / 7) * 100}%"></i>`;
}
export const line = (name: string, extra = '') => `<div class="pLine"><h3>${name}</h3><i></i>${extra}</div>`;

export type Item = {
  id: string;
  name: string;
  art: string;
  label: string;
  detail: string;
  count?: string;
  effects?: GunCarried['effects'];
  available: boolean;
  action?: Extract<Choice, { kind: 'packAction' }>['action'];
};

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
    art: `<i class="pGun" style="--row:${(gun.icon * 100) / 16}%"></i>`,
    detail: `${state} · ${gun.ammo} / ${gun.mag} ${gun.feed}`,
    available: true,
    count: String(gun.ammo),
    ...(action ? { action } : {}),
  };
}

/** Issue is available only during the breaker assignment. Use the same guidance in Controls. */
export function boostHint(run: Paused): string {
  if (run.drill || run.step === 'orbit' || run.step === 'meeting') return '';
  if (run.boost !== null) return 'Jump again in midair to launch forward.';
  if (run.step === 'breach' && (run.furthestZ === undefined || run.furthestZ <= briefingZ.breach))
    return 'Walk up to the ordnance rack in the west breaker bay to equip the boost pack.';
  return '';
}

export function packItems(run: Paused): Item[] {
  const boarded = ['meeting', 'orbit'].includes(run.step);
  const held = !boarded && !['survey', 'descent', 'wake', 'eyes'].includes(run.step);
  const payload = ['Select on your wrist', 'Gatling', 'Field supplies', 'Kinetic strike'][run.orbital ?? 0];
  const items: Item[] = [
    firearm(boarded ? null : run.primary, false, run.canOperate),
    firearm(boarded ? null : run.support, true, run.canOperate),
    {
      id: 'Frag',
      name: 'Fragmentation grenade',
      label: 'Frag',
      art: symbol(6),
      count: run.drill ? '∞' : String(run.frags),
      available: held && (run.drill || run.frags > 0),
      detail: run.drill
        ? 'Unlimited throws in this drill.'
        : run.frags
          ? 'Throw at the striped pressure seal to breach it.'
          : 'Restock at the demolition locker or a supply crate.',
    },
    {
      id: 'Beacon',
      name: 'Orbital beacon',
      label: 'Beacon',
      art: cell(7),
      available: held,
      detail:
        run.ordnance === 'inbound'
          ? `${payload} · ${Math.max(0, 2.39 - (run.flightAge ?? run.age)).toFixed(1)} s to impact`
          : run.ordnance === 'ready'
            ? `${payload} · Armed`
            : 'Choose and arm the payload on your wrist.',
    },
    {
      id: 'Boost',
      name: run.drill ? 'Back slot' : 'Boost pack',
      label: 'Pack',
      art: cell(3),
      count: run.boost === null ? '' : run.boost + '%',
      available: held && !run.drill && run.boost !== null,
      detail: run.drill
        ? 'Pack unavailable in this drill.'
        : run.boost === null
          ? boostHint(run) || 'No pack issued.'
          : `Field ordnance · ${run.boost}% charge. ${boostHint(run)}`,
    },
  ];
  if (run.rescue) {
    // The pack opens on the first empty slot. Keep the immediate task in
    // that readout and leave the beacon unavailable while the wrist shows care.
    const { order, action, hint } = run.rescue;
    for (const item of items) {
      item.available = false;
      delete item.action;
      item.detail = 'Unavailable during field care.';
    }
    items[0]!.name = plain(order).replaceAll('"', '&quot;');
    // The readout shows the order, not the rifle in that slot.
    items[0]!.art = symbol(8);
    items[0]!.detail = plain(hint ? action + ' ' + hint : action);
    items[1]!.name = 'Support';
    items[1]!.detail = 'Carry a squadmate to safety before giving aid.';
    return items;
  }
  const active = run.support?.active ? run.support : run.primary;
  if (held && active?.active && active.effects) items[run.support?.active ? 1 : 0]!.effects = active.effects;
  if (boarded) for (const item of items) item.detail = 'Field kit stowed aboard Iron Vow.';
  if (!held && !boarded) for (const item of items) item.detail = 'Identify yourself to access your gear.';
  if (run.tags)
    items.push({
      id: 'Tags',
      name: 'Service tags',
      label: 'Tags',
      art: cell(8),
      available: true,
      count: String(stampMask(run.tags)),
      detail: 'Read the recovered transmissions under Squad.',
    });
  return items;
}

// A spoken name starts with the words shown: an empty Primary reads "Primary Empty" before its order.
const positioned = (item: Item) =>
  `<button id="equip${item.id}" data-item="${item.id}" class="pEquip ${item.available ? '' : 'pEmpty'}" aria-label="${item.label}${item.id === 'Primary' && !item.available ? ' Empty' : ''}, ${item.name}">${item.available ? item.art : symbol(8)}<span>${item.label}${item.id === 'Primary' ? `<b>${item.available ? item.name : 'Empty'}</b>` : ''}</span></button>`;

export function character(crew = false, hidden = false): string {
  const suffix = crew ? 'Crew' : 'Pause';
  return `<div class="pDock">${
    hidden
      ? symbol(2)
      : `<canvas id="${crew ? 'commanderActor' : 'pauseActor'}" class="pauseActor" aria-label="Character preview"></canvas>
 <button id="turn${suffix}Prev" data-turn="left" aria-label="Turn left"></button><button id="turn${suffix}Next" data-turn="right" aria-label="Turn right"></button>`
  }</div>`;
}

export function inventory(run: Paused, hidden: boolean): string {
  const items = packItems(run);
  const count = items.filter((x) => x.available).length;
  const inspect = items.some((item) => item.effects)
    ? '<button class="pSmall" id="inspectBuffs" aria-controls="packBuffs" aria-expanded="false">Buffs</button>'
    : '';
  const gun = ['orbit', 'meeting'].includes(run.step) ? null : run.support?.active ? run.support : run.primary;
  const health = Math.max(0, Math.min(100, Math.ceil(run.hp)));
  return `<article class="pPane pCard">
 <div class="pHead">${symbol(10)}<div><h4>Unaffiliated</h4><h2 data-alias></h2></div><button class="pSmall" id="inspectSquad">Squad</button></div>
 ${character(false, hidden)}
 <div class="pVitals">${symbol(4)} ${health} / 100 <i><b style="width:${health}%"></b></i></div>
 <div class="pDetails"><div><span>Origin</span>${hidden ? 'Unknown' : originList[run.origin]}</div>
 <div><span>Outfit</span>${run.outfit || 'Militia fatigues'}</div>
 <div><span>${symbol(7)} Stamina</span>${Math.ceil(run.stamina)} / 100</div></div></article>
 <article class="pPane pPack">
 ${line('Equipment', gun ? `<span class="pAmmo">${symbol(7)} ${gun.ammo} / ${gun.mag}</span>` : '')}
 <div class="pGear">${items.slice(0, 5).map(positioned).join('')}</div>
 ${line('Field pack', `<span>${count} / 18</span>${inspect}<button class="pSmall" id="sortPack" ${count < 2 ? 'disabled' : ''}>Sort</button>`)}
 <div class="pGrid" id="packGrid"></div>
 ${inspect ? '<div class="pScroll" id="packBuffs" tabindex="0" hidden></div>' : ''}
 <div class="pInspect"><div id="itemInfo" aria-live="polite"></div><button id="packAction" class="pSmall" hidden></button></div>
 </article>`;
}
