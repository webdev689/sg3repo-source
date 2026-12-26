import { archetypeName, archetypeOf, weaponStats } from '../../../shared/armory.ts';
import {
  gridSize,
  hardware,
  isPart,
  isSkin,
  itemInfo,
  itemName,
  materials,
  slots,
  vessel,
  type Address,
  type ItemKey,
  type Slot,
  type Stack,
} from '../../../shared/crew/cargo.ts';
import type { CrewGun, GearBoard } from '../../../shared/crew/gearDesk.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { compatible, tuningOf } from '../../../shared/crew/weaponKit.ts';
import { upgradePlan, yieldFor } from '../../../shared/crew/workshop.ts';
import { lootTier } from '../../../shared/loot.ts';
import type { Catalog } from './fieldArmory.ts';
import { fittedArt, partIcon } from './fittedArt.ts';
import { gradeInk } from './rarityFrame.ts';
import { plainText as text } from './starfarerCard.ts';

export interface Bench {
  gun: string;
  pack: string;
  picked?: Address;
  slot?: Slot;
  confirm?: 'skin' | 'dismantle' | 'push';
  message?: string;
}
const keys = Object.keys(slots) as Slot[];
const number = (n: number) => Number(n.toFixed(2)).toString();
const amount = (board: GearBoard, item: ItemKey) =>
  board.cargo?.find((value) => value.item === item && value.hold === vessel)?.count ?? 0;
const rate = ({ weapon, variant }: CrewGun) => archetypeName(weapon?.archetype ?? archetypeOf(variant));
const family = ['Carbine', 'Heavy carbine', 'Sniper', 'Shotgun', 'Handgun'];
const badge = (tier: number) => `<b class="wkGrade" style="color:${gradeInk[tier]}">${lootTier(tier)}</b>`;
const tag = (level: number, plus = 0) => 'LV ' + level + (plus ? ' +' + plus : '');
const cmd = (action: string, title: string, disabled = false, style = '') =>
  `<button type="button" data-wk="${action}" class="${style}"${disabled ? ' disabled' : ''}>${title}</button>`;
export const atCell = (board: GearBoard, a?: Address) =>
  a && board.cargo?.find((value) => value.hold === a.hold && value.cell === a.cell);

function comparison(variant: number, w: MarketWeapon, next: MarketWeapon) {
  const values = (gun: MarketWeapon) => {
    const mod = tuningOf(gun);
    const value = weaponStats(variant, gun.archetype, mod);
    return [
      value.damage,
      value.rpm,
      value.range,
      value.reload,
      value.mag,
      value.capacity,
      100 - (mod.recoil ?? 0),
      100 - (mod.spread ?? 0),
    ];
  };
  const after = values(next);
  const units = ['', ' rpm', ' m', ' s', '', '', '%', '%'];
  const labels = ['Damage', 'Fire rate', 'Range', 'Reload', 'Magazine', 'Total ammo', 'Recoil', 'Spread'];
  return values(w)
    .map((before, i) => {
      const n = after[i]!,
        delta = n - before,
        better = i === 3 || i >= 6 ? delta < 0 : delta > 0;
      const diff = delta ? `<b class="${better ? 'wkGain' : 'wkLoss'}">→ ${number(n)}</b>` : '';
      return `<div><span>${labels[i]}</span><strong>${number(before)}${units[i]} ${diff}</strong></div>`;
    })
    .join('');
}

function progression(board: GearBoard, gun: CrewGun, w: MarketWeapon) {
  const plan = upgradePlan(w);
  const leveling = plan?.kind === 'upgrade';
  const short = plan ? Math.max(0, plan.cost - amount(board, plan.item)) : 0;
  const label = plan
    ? leveling
      ? '+1% base damage'
      : '+' + 3 + '% base damage · ' + plan.chance + '% success'
    : 'Maximum power';
  const action = plan
    ? cmd(plan.kind, (leveling ? 'Upgrade to ' : 'Attempt ') + plan.target, !plan.ready || !!short, 'wkGo')
    : '';
  const cost = plan
    ? `${plan.cost} × ${itemName(plan.item)}${short ? ' · Need ' + short + ' more' : ''}`
    : 'All upgrades complete';
  const progress = leveling ? Math.floor((w.xp / w.perLevel) * 100) : (w.plus ?? 0) * 10;
  const perks = w.perks
    .map(
      (entry) =>
        `<details><summary>${text(entry.name)} <span>${entry.active ? 'Active' : 'Level ' + entry.level}</span></summary><p>${text(entry.text)}</p></details>`,
    )
    .join('');
  return `<section class="wkDevelopment"><div class="wkPair"><h3>Weapon level ${w.level}${w.plus ? ' +' + w.plus : ''}</h3>
 <small>${leveling ? w.xp + ' / ' + w.perLevel + ' XP' : 'Overcharge · +' + (w.plus ?? 0) + ' / 10'}</small></div>
 <div class="wkXp"><i style="width:${progress}%"></i></div>
 <div class="wkPair"><p>${cost}<br><span>${label}</span></p>${action}</div>
 ${perks ? '<h3>Weapon traits</h3>' + perks : '<p>No rolled traits on this copy.</p>'}
 <div class="wkPair wkBreak"><span>${
   gun.carrier
     ? 'Equip a different weapon to dismantle this one.'
     : yieldFor(w.tier)
         .map(([k, n]) => n + ' × ' + itemName(k))
         .join(' · ')
 }</span>${cmd('dismantle', 'Dismantle', !!gun.carrier, 'wkRisk')}</div></section>`;
}

function receiver(board: GearBoard, book: Catalog, gun: CrewGun, name: string, state: Bench, picked?: Stack) {
  const w = gun.weapon;
  if (!w) return '<p>Weapon record unavailable.</p>';
  const { variant } = gun;
  const preview = picked?.hold === vessel ? picked : undefined;
  let next = w;
  if (preview && isPart(preview.item) && compatible(variant, preview.item)) {
    const { tier } = preview,
      slot = hardware[preview.item][1];
    next = { ...w, attachments: { ...w.attachments, [slot]: { item: preview.item, tier } } };
  } else if (preview && isSkin(preview.item)) next = { ...w, skin: preview.item };
  else if (state.slot) {
    const attachments = { ...w.attachments };
    delete attachments[state.slot];
    next = { ...w, attachments };
  }
  const operator = board.crew.find((entry) => entry.id === gun.carrier)?.call;
  const fitted = keys
    .map((slot) => {
      const part = w.attachments?.[slot];
      const selected = slot === state.slot || (preview && isPart(preview.item) && hardware[preview.item][1] === slot);
      const icon = part ? partIcon(book, name, part.item, part.tier) : '+';
      return `<button type="button" aria-pressed="${!!selected}" data-mount="${slot}" style="--tier:${part ? gradeInk[part.tier] : 'var(--line)'}">
 <span class="wkMount">${icon}</span><span><small>${slots[slot]}</small><b>${part ? itemName(part.item) : 'Empty'}</b></span></button>`;
    })
    .join('');
  return `<div class="wkPair"><div><small>${text(board.pledge!)} / ${family[variant >> 1]} · ${rate(gun)}</small><h2>${text(name)}</h2></div>
 <div class="wkSerial">${badge(w.tier)}<small>${text(gun.id)} · ${text(operator ?? 'Spare')}</small></div></div>
 <div class="wkRender" style="--tier:${gradeInk[w.tier]}">${fittedArt(book, board.pledge!, variant, next)}
 <small>${next !== w ? 'Preview · ' : ''}${next.skin ? itemName(next.skin) : 'Standard finish'}</small></div>
 <div class="wkSlots">${fitted}</div>
 <section class="wkData">${comparison(variant, w, next)}</section>${progression(board, gun, w)}`;
}

function grid(board: GearBoard, book: Catalog, name: string, hold: string, picked?: Stack) {
  const cells = Array.from({ length: gridSize(hold) }, (_empty, cell) => {
    const value = atCell(board, { hold, cell });
    const label = value
      ? itemName(value.item) + (isPart(value.item) ? ' · ' + lootTier(value.tier) : '') + ' ×' + value.count
      : 'Empty ' + (cell + 1);
    const tone =
      value &&
      (isPart(value.item)
        ? gradeInk[value.tier]
        : isSkin(value.item)
          ? gradeInk[4]
          : value.item === 'anomalous'
            ? gradeInk[4]
            : value.item === 'highGrade'
              ? gradeInk[3]
              : materials.some((material) => material === value.item)
                ? 'var(--ice)'
                : '#9baab9');
    const show = value
      ? partIcon(book, name, value.item, value.tier) + (value.count > 1 ? '<b>' + value.count + '</b>' : '')
      : '';
    return `<button type="button" data-cell="${cell}" draggable="${!!value}" aria-label="${label}" title="${label}"
 ${value ? 'style="--tier:' + tone + '"' : ''} aria-pressed="${!!value && value === picked}">${show}</button>`;
  }).join('');
  return `<div class="wkGrid" data-hold="${text(hold)}">${cells}</div>`;
}
function selection(gun: CrewGun | undefined, state: Bench, picked?: Stack) {
  const part = state.slot && gun?.weapon?.attachments?.[state.slot];
  const current = picked ?? part;
  if (!current)
    return `<p>${state.slot ? 'Select a ' + slots[state.slot].toLowerCase() + ' fitting in vessel storage.' : 'Select a part to compare it. Drag between grids or select an item, then its destination.'}</p>`;
  const { item, tier } = current;
  let action = '',
    info = itemInfo(item, tier);
  if (!picked) action = cmd('remove', 'Remove');
  else if (picked.hold !== vessel) action = cmd('store', 'Store');
  else if (isPart(item) && gun?.weapon) {
    const old = gun.weapon.attachments?.[hardware[item][1]];
    const already = old?.item === item && old.tier === tier;
    const fit = compatible(gun.variant, item);
    action = cmd('fit', !fit ? 'Snipers only' : already ? 'Fitted' : old ? 'Swap' : 'Fit', already || !fit, 'wkGo');
  } else if (isSkin(item) && gun?.weapon) action = cmd('skin', 'Apply', gun.weapon.skin === item, 'wkGo');
  else if (!materials.some((material) => material === item)) info += ' Sell at Pawn.';
  if (picked?.hold === vessel && state.pack) action += cmd('pack', 'Pack');
  return `<div class="wkPair"><div>${isPart(item) ? badge(tier) : ''}<h3>${itemName(item)}</h3></div><div class="wkBtns">${action}</div></div><p>${info}</p>`;
}

function confirmation(state: Bench, w: MarketWeapon, selected?: Stack) {
  const plan = upgradePlan(w);
  const note =
    state.confirm === 'dismantle'
      ? 'This destroys the weapon and its finish. Mounted parts return to storage. You receive ' +
        yieldFor(w.tier)
          .map(([key, n]) => n + ' × ' + itemName(key))
          .join(', ') +
        '.'
      : state.confirm === 'skin' && selected
        ? 'Consume one ' + itemName(selected.item) + ' skin? The current finish will be replaced permanently.'
        : 'Spend ' +
          plan?.cost +
          ' Anomalous Material for a ' +
          plan?.chance +
          '% chance at ' +
          plan?.target +
          '? Failure keeps your rank and raises your next chance. The fifth attempt is guaranteed.';
  return `<div class="wkVeil"><section role="alertdialog" aria-label="Confirm change"><h2>${state.confirm === 'dismantle' ? 'Dismantle ' + text(w.id) + '?' : state.confirm === 'skin' ? 'Apply finish?' : 'Attempt overcharge?'}</h2><p>${note}</p>
 <div class="wkBtns">${cmd('cancel', 'Cancel')}${cmd('confirm', 'Confirm', false, state.confirm === 'dismantle' ? 'wkRisk' : 'wkGo')}</div></section></div>`;
}

export function workshopPanel(board: GearBoard, book: Catalog, state: Bench) {
  const gun = board.guns.find((copy) => copy.id === state.gun);
  const people = board.crew.filter((entry) => !entry.loan);
  const nameOf = (copy: CrewGun) => book.founders[board.pledge!].arms[copy.variant >> 1]!;
  const name = gun ? nameOf(gun) : '';
  const picked = atCell(board, state.picked);
  const supplies = materials.map((key) => `<span>${itemName(key)} <b>${amount(board, key)}</b></span>`).join('');
  const rack = board.guns
    .map(
      (
        copy,
      ) => `<button type="button" data-serial="${text(copy.id)}" aria-pressed="${copy === gun}" style="--tier:${gradeInk[copy.weapon?.tier ?? 0]}">
 ${fittedArt(book, board.pledge!, copy.variant, copy.weapon)}<b>${text(nameOf(copy))}</b><small>${copy.weapon ? tag(copy.weapon.level, copy.weapon.plus) : '–'} · ${text(copy.id)}</small></button>`,
    )
    .join('');
  const options = people
    .map(
      (entry) =>
        `<option value="${text(entry.id)}" ${entry.id === state.pack ? 'selected' : ''}>${text(entry.call)}</option>`,
    )
    .join('');
  const pack = state.pack
    ? `<div class="wkPair wkPack"><h3>Starfarer pack</h3><select aria-label="Starfarer">${options}</select></div>
 ${grid(board, book, name, state.pack, picked)}`
    : '';
  return `<div class="wkShell" ${state.confirm ? 'inert' : ''}>
 <header><h1>Weapon workshop</h1><div class="wkSupplies">${supplies}</div>${cmd('close', 'Close ×')}</header>
 <div class="wkMain">
 <aside class="wkRack"><h3>Armory <span>${board.guns.length}</span></h3>${rack}</aside>
 <main>${gun ? receiver(board, book, gun, name, state, picked) : '<h2>Armory empty</h2><p>Recruit a Starfarer or buy a weapon.</p>'}</main>
 <aside class="wkStock">
 <div class="wkPair"><h3>Vessel storage</h3><small>${board.cargo?.filter((value) => value.hold === vessel).length ?? 0} / 64</small></div>
 <section class="wkPick">${selection(gun, state, picked)}</section>
 ${grid(board, book, name, vessel, picked)}${pack}</aside>
 </div><footer role="status">${text(state.message || 'Select a mounted part to remove it. Use vessel storage for upgrades and trade.')}</footer></div>
 ${state.confirm && gun?.weapon ? confirmation(state, gun.weapon, picked) : ''}`;
}
