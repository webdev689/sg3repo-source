import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { salvage } from '../../../shared/cargo.ts';
import { archetypeName, archetypeOf, weaponStats } from '../../../shared/armory.ts';
import {
  countCargo,
  gridSize,
  hardware,
  isPart,
  isScrap,
  isSkin,
  itemInfo,
  itemName,
  materials,
  resale,
  slots,
  spareCargo,
  vessel,
  type Address,
  type ItemKey,
  type Slot,
  type Stack,
} from '../../../shared/crew/cargo.ts';
import { capacityOf, issuedPair } from './cargoLoadout.ts';
import type { CrewGun, GearBoard } from '../../../shared/crew/gearDesk.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { isStock, stowStock } from '../../../shared/crew/storage.ts';
import { compatible, tuningOf } from '../../../shared/crew/weaponKit.ts';
import { upgradePlan, yieldFor } from '../../../shared/crew/workshop.ts';
import { lootTier } from '../../../shared/loot.ts';
import { goodsName } from '../platform/itemFacts.ts';
import { stackBadge, full, pawnQuote } from './quantity.ts';
import { cargoInk } from './cargoIcon.ts';
import { packCount } from './cargoPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { fittedArt, partIcon } from './fittedArt.ts';
import { GUNS_MOST } from '../../../shared/crew/weaponFind.ts';
import { baseReference, mark, progress } from './weaponInspection.ts';
import { factionGlyph } from './starfarerArt.ts';
import { gradeInk, rarityFrame } from './rarityFrame.ts';
import { plainText as text } from './starfarerCard.ts';

export interface Bench {
  gun: string;
  pack: string;
  picked?: Address;
  slot?: Slot;
  confirm?: 'skin' | 'dismantle' | 'push';
  message?: string;
  units?: number;
  filter?: string;
  pane?: 'weapon' | 'storage';
}
const keys = Object.keys(slots) as Slot[];
const number = (n: number) => Number(n.toFixed(2)).toString();
/** How much of it lies in the vessel, `held` there in all or free to spend. */
function amount({ storage }: GearBoard, item: ItemKey, held = false) {
  const goods = storage[vessel]!.items.flatMap((one) => (isStock(one) ? [one] : []));
  return (held ? countCargo : spareCargo)({ goods }, item);
}
export const rate = ({ weapon, variant }: CrewGun) => archetypeName(weapon?.archetype ?? archetypeOf(variant));
export const family = ['Carbine', 'Heavy carbine', 'Sniper', 'Shotgun', 'Handgun'];
const badge = (tier: number) => `<b class="wkGrade" style="color:${gradeInk[tier]}">${lootTier(tier)}</b>`;
const tag = (level: number, plus = 0) => 'LV ' + level + (plus ? ' +' + plus : '');
const cmd = (action: string, title: string, disabled = false, style = '') =>
  `<button type="button" data-wk="${action}" class="${style}"${disabled ? ' disabled' : ''}>${title}</button>`;
export const atCell = (board: GearBoard, a?: Address): Stack | undefined =>
  a && board.cargo.find((value) => value.hold === a.hold && value.cell === a.cell);
/** Whether the workshop can use it where it lies. */
const usable = (stack?: Stack) => stack?.hold === vessel && !stack.locked;

/** What the player reads where a pack cannot take what they chose. */
export const noRoom = 'No room in this pack. Free some space first.';
/** Whether `units` of a stack can go to `hold`, onto what is there of the same or into cells of their own, as the move
 *  itself puts them there. The vessel always makes room. */
export function roomFor({ storage }: GearBoard, hold: string, stack: Stack, units = stack.count) {
  if (!Number.isSafeInteger(units) || units <= 0 || units > stack.count) return false;
  const pack = storage[hold];
  if (hold === vessel || !pack) return hold === vessel;
  // Only the desk knows the next real serial. Keep candidate IDs distinct from the destination's
  // existing serials so firstFit does not mistake a new stack for a duplicate of a packed one.
  const serial = pack.items.reduce(
    (highest, { id }) => (id.startsWith('i') ? Math.max(highest, Number.parseInt(id.slice(1), 36)) : highest),
    0,
  );
  try {
    stowStock({ ...storage }, hold, { ...stack, count: units }, !!stack.locked, serial);
    return true;
  } catch {
    return false;
  }
}

/** Test the same stow operation as a move. Partial piles, locks and remaining cells all count. */
export function packable(board: GearBoard, hold: string, stack: Stack) {
  if (roomFor(board, hold, stack)) return stack.count;
  let low = 0,
    high = stack.count;
  while (high - low > 1) {
    const size = low + Math.floor((high - low) / 2);
    if (roomFor(board, hold, stack, size)) low = size;
    else high = size;
  }
  return low;
}

function comparison(heat: boolean, paired: boolean, variant: number, w: MarketWeapon, next: MarketWeapon) {
  const values = (gun: MarketWeapon) => {
    const mod = tuningOf(gun);
    const value = weaponStats(variant, gun.archetype, mod);
    return [
      value.damage,
      Math.round(value.rpm),
      value.range,
      value.reload,
      value.mag,
      capacityOf(value, heat, paired),
      100 - (mod.recoil ?? 0),
      100 - (mod.spread ?? 0),
    ];
  };
  const after = values(next);
  const units = ['', ' RPM', ' m', ' s', '', '', '%', '%'];
  const labels = [
    'Damage',
    'Fire rate',
    'Range',
    heat ? 'Vent time' : 'Reload time',
    heat ? 'Heat limit' : 'Magazine',
    heat ? 'Charge' : 'Total ammo',
    'Recoil',
    'Spread',
  ];
  const ref = [baseReference.damage, baseReference.rpm, baseReference.range, baseReference.reload];
  const tips = [
    'Damage per shot before falloff',
    'Rounds per minute',
    'Full damage range',
    'Shorter time is faster',
    'A full load',
    paired ? 'Cross-Trained · −25% reserve ammo' : heat ? 'Full charge' : 'Includes loaded rounds',
    'Lower is better. Base recoil is 100%.',
    'Lower is better. Base spread is 100%.',
  ];
  return values(w)
    .map((before, i) => {
      const n = after[i]!,
        delta = n - before;
      const better = i === 3 || i >= 6 ? delta < 0 : delta > 0;
      const line = ref[i];
      const fill =
        line === undefined
          ? ''
          : `<i aria-hidden="true"><em style="width:${Math.min(100, (i === 3 ? line / n : n / line) * 100)}%"></em></i>`;
      const diff = delta ? `<b class="${better ? 'wkGain' : 'wkLoss'}"> → ${number(n)}${units[i]}</b>` : '';
      return `<div title="${tips[i]}"><span>${labels[i]}</span><strong>${number(before)}${delta ? '' : units[i]}${diff}</strong>${fill}</div>`;
    })
    .join('');
}

function context(board: GearBoard, gun: CrewGun, book: Catalog) {
  const maker = book.founders[board.pledge!];
  const person = board.crew.find((entry) => entry.id === gun.carrier);
  const handling = person?.traits.find((trait) => trait.id.startsWith('H'));
  const innate = maker.intrinsic ? `<p><b>${text(maker.intrinsic)}</b> · ${text(maker.rule)}</p>` : '';
  const carrier =
    person && handling ? `<p><b>${text(person.call)} · ${text(handling.name)}</b> · ${text(handling.text)}</p>` : '';
  return `<details data-trait="context"><summary>${mark('perk')}Field effects <span>Mastery ${gun.mastery.level}</span></summary>
  <p>Stats show the weapon and its fittings before field effects.</p>${innate}${carrier}
  <p><b>Mastery</b> · +${gun.mastery.level * 10}% weapon XP from mission Credits. Raise mastery at the crew console.</p></details>`;
}
function progression(board: GearBoard, gun: CrewGun, w: MarketWeapon, book: Catalog) {
  const plan = upgradePlan(w);
  const leveling = plan?.kind === 'upgrade';
  const short = plan ? Math.max(0, plan.cost - amount(board, plan.item)) : 0;
  const locked = plan && amount(board, plan.item, true) >= plan.cost;
  const following = w.perks.find((perk) => !perk.active);
  const rank = w.plus ?? 0;
  const readout = leveling ? w.xp + ' / ' + w.perLevel + ' XP' : 'Overcharge · +' + rank + ' / 10';
  const ready = plan?.ready && !short;
  const nextDamage = plan
    ? weaponStats(
        gun.variant,
        w.archetype,
        tuningOf(leveling ? { ...w, level: w.level + 1 } : { ...w, plus: rank + 1 }),
      ).damage
    : 0;
  const label = plan
    ? leveling
      ? '+1% base damage'
      : '+3% base damage · ' + plan.chance + '% success'
    : 'Maximum power';
  const action = plan
    ? cmd(plan.kind, (leveling ? 'Upgrade to ' : 'Attempt ') + plan.target, !plan.ready || !!short, 'wkGo')
    : '';
  const wanted = plan && (locked ? `Unlock your ${itemName(plan.item)} in storage first.` : `Need ${short} more`);
  const cost = plan ? `${plan.cost} × ${itemName(plan.item)}${short ? ' · ' + wanted : ''}` : 'All upgrades complete';
  const next =
    plan && !leveling
      ? `<small class="wkMiss">Attempt ${(w.failures ?? 0) + 1} / 5 · ${plan.chance === 100 ? 'Guaranteed' : 'No rank lost if it fails'}</small>`
      : '';
  const perkLine = (entry: MarketWeapon['perks'][number]) =>
    entry.active ? 'Active' : entry === following && !entry.remaining ? 'Upgrade to unlock' : 'Level ' + entry.level;
  const perks = w.perks
    .map(
      (entry) =>
        `<details data-trait="${text(entry.name)}"><summary>${mark('perk')}${text(entry.name)} <span class="${entry.active ? 'wkActive' : ''}">${perkLine(entry)}</span></summary><p>${text(entry.text)}</p></details>`,
    )
    .join('');
  const shut = Object.values(board.storage).some(({ items }) =>
    items.some(({ id, locked }) => id === gun.id && locked),
  );
  const kept = gun.carrier
    ? 'Equip a different weapon to dismantle this one.'
    : shut && 'Unlock this weapon in storage first.';
  return `<section class="wkDevelopment"><div class="wkPair"><h3>Weapon level ${w.level}${w.plus ? ' +' + w.plus : ''}</h3>
 <small>${readout}</small></div>
 <div class="wkXp ${ready ? 'wkReady' : ''}">${progress(leveling ? 'Weapon XP' : 'Overcharge', leveling ? w.xp : rank, leveling ? w.perLevel : 10, readout)}</div>
 <div class="wkPair"><p>${cost}<br><span>${label}</span>${plan ? `<br>Damage ${number(weaponStats(gun.variant, w.archetype, tuningOf(w)).damage)} → ${number(nextDamage)}` : ''}${next}</p>${action}</div>
 ${context(board, gun, book)}
 ${perks ? '<h3>Weapon traits</h3>' + perks : '<p>No rolled traits on this copy.</p>'}
 <div class="wkPair wkBreak"><span>${
   kept ||
   yieldFor(w.tier)
     .map(([k, n]) => n + ' × ' + itemName(k))
     .join(' · ')
 }</span>${cmd('dismantle', 'Dismantle', !!kept, 'wkRisk')}</div></section>`;
}

function receiver(board: GearBoard, book: Catalog, gun: CrewGun, name: string, state: Bench, picked?: Stack) {
  const w = gun.weapon;
  if (!w) return '<p>Weapon record unavailable.</p>';
  const { variant } = gun;
  const preview = usable(picked) ? picked : undefined;
  let next = w;
  if (preview && isPart(preview.item) && compatible(variant, preview.item)) {
    const { tier } = preview,
      slot = hardware[preview.item][1];
    const old = w.attachments?.[slot];
    if (old?.item !== preview.item || old.tier !== tier)
      next = { ...w, attachments: { ...w.attachments, [slot]: { item: preview.item, tier } } };
  } else if (preview && isSkin(preview.item) && preview.item !== w.skin) next = { ...w, skin: preview.item };
  else if (state.slot && w.attachments?.[state.slot]) {
    const attachments = { ...w.attachments };
    delete attachments[state.slot];
    next = { ...w, attachments };
  }
  const liveSlot = state.slot ?? (preview && isPart(preview.item) ? hardware[preview.item][1] : undefined);
  const mounted = liveSlot && w.attachments?.[liveSlot];
  const target = liveSlot && next.attachments?.[liveSlot];
  const descriptor = (fit?: typeof mounted) => (fit ? lootTier(fit.tier) + ' ' + itemName(fit.item) : 'Empty');
  const change = next === w ? '' : liveSlot ? descriptor(mounted) + ' → ' + descriptor(target) : 'Finish preview';
  const paired = issuedPair(board, gun);
  const operator = board.crew.find((entry) => entry.id === gun.carrier)?.call;
  const fitted = keys
    .map((slot) => {
      const part = w.attachments?.[slot];
      const selected = slot === state.slot || (preview && isPart(preview.item) && hardware[preview.item][1] === slot);
      const icon = part ? partIcon(book, name, part.item, part.tier) : '+';
      const hint = part
        ? lootTier(part.tier) + ' ' + itemName(part.item) + ' · ' + itemInfo(part.item, part.tier)
        : 'Select a fitting';
      return `<button type="button" title="${hint}" aria-pressed="${!!selected}" data-mount="${slot}" style="--tier:${part ? gradeInk[part.tier] : 'var(--line)'}">
 <span class="wkMount">${icon}</span><span><small>${slots[slot]}</small><b>${part ? itemName(part.item) : 'Empty'}</b><small class="wkMountGrade">${part ? lootTier(part.tier) : 'Available'}</small></span></button>`;
    })
    .join('');
  return `<div class="wkPair wkIdentity"><span class="wkCrest">${factionGlyph(board.pledge!)}</span><div><small>${text(board.pledge!)} / ${family[variant >> 1]} · ${rate(gun)}</small><h2>${text(weaponLabel(name, w))}</h2></div>
 <div class="wkSerial">${badge(w.tier)}<small>${text(gun.id)} · ${text(operator ?? 'Spare')}${paired ? (gun.slot === 'secondary' ? ' · Secondary' : ' · Primary') : ''}</small></div></div>
 <div class="wkRender" style="--tier:${gradeInk[w.tier]}">${rarityFrame(w.tier)}${fittedArt(book, board.pledge!, variant, next, '', true)}
 <small>${change ? 'Preview · ' + change : next.skin ? itemName(next.skin) : 'Standard finish'}${change === 'Finish preview' && next.skin ? ' · ' + itemName(next.skin) : ''}</small></div>
 <div class="wkSlots">${fitted}</div>
 <section class="wkData">${comparison(board.pledge === 'Crimson', paired, variant, w, next)}</section>${paired ? '<p class="wkWarning">Cross-Trained · −25% reserve ammo per weapon</p>' : ''}${progression(board, gun, w, book)}`;
}

function matching(value: Stack, gun?: CrewGun, slot?: Slot) {
  return (
    usable(value) &&
    !!slot &&
    isPart(value.item) &&
    hardware[value.item][1] === slot &&
    !!gun &&
    compatible(gun.variant, value.item)
  );
}

function grid(
  board: GearBoard,
  book: Catalog,
  name: string,
  hold: string,
  state: Bench,
  gun?: CrewGun,
  picked?: Stack,
) {
  const matchCell =
    hold === vessel && state.slot ? board.cargo.find((stack) => matching(stack, gun, state.slot)) : undefined;
  const first = matchCell ?? board.cargo.find((stack) => stack.hold === hold);
  const occupied = board.cargo.filter((stack) => stack.hold === hold).length;
  const cells = Array.from({ length: gridSize(hold, occupied) }, (_empty, cell) => {
    const value = atCell(board, { hold, cell });
    const label = value
      ? itemName(value.item) +
        (isPart(value.item) ? ' · ' + lootTier(value.tier) : '') +
        ' ×' +
        full(value.count) +
        (value.locked ? ' · Locked' : '')
      : 'Empty ' + (cell + 1);
    const show = value
      ? `<i class="wkArt">${partIcon(book, name, value.item, value.tier)}</i>` +
        stackBadge(value.count) +
        (value.locked ? '<i class="cgLock" aria-hidden="true"></i>' : '')
      : '';
    const selected = !!value && value === picked;
    const match = value && matching(value, gun, state.slot);
    const focusCell = picked?.hold === hold ? selected : cell === (first?.cell ?? 0);
    return `<button type="button" class="${match ? 'wkMatch' : state.slot && value ? 'wkDim' : ''}" tabindex="${focusCell ? '0' : '-1'}" data-cell="${cell}" draggable="${!!value}" aria-label="${label}" title="${label}"
 ${value ? 'style="--tier:' + cargoInk(value.item, value.tier) + '"' : ''} aria-pressed="${!!value && value === picked}">${show}</button>`;
  }).join('');
  return `<div class="wkGrid" role="group" aria-label="${hold === vessel ? 'Vessel storage' : 'Starfarer pack'}" data-hold="${text(hold)}">${cells}</div>`;
}
function selection(board: GearBoard, gun: CrewGun | undefined, state: Bench, picked?: Stack) {
  const part = state.slot && gun?.weapon?.attachments?.[state.slot];
  const current = picked ?? part;
  if (!current)
    return `<p>${state.slot ? 'Select a compatible part for this mount in vessel storage.' : 'Select a stack to move or compare. These trays show workshop stock. Cell counts include all gear.'}</p>`;
  const { item, tier } = current;
  let action = '',
    info = itemInfo(item, tier);
  if (!picked) action = cmd('remove', 'Remove');
  else if (picked.hold !== vessel) action = cmd('store', 'Store');
  else if (picked.locked) action = '';
  else if (isPart(item) && gun?.weapon) {
    const old = gun.weapon.attachments?.[hardware[item][1]];
    const already = old?.item === item && old.tier === tier;
    const fit = compatible(gun.variant, item);
    action = cmd('fit', !fit ? 'Snipers only' : already ? 'Fitted' : old ? 'Swap' : 'Fit', already || !fit, 'wkGo');
  } else if (isSkin(item) && gun?.weapon) action = cmd('skin', 'Apply', gun.weapon.skin === item, 'wkGo');
  const quote = resale(item);
  if (picked && isScrap(item)) {
    const count = salvage({ kind: item, tier, count: picked.count })[0]!;
    info = picked.locked
      ? 'Unlock in storage before dismantling.'
      : `Dismantle in storage for ${full(count)} ${goodsName('material', count)}.`;
  } else if (picked) {
    if (quote) info = pawnQuote(quote, picked.count);
    if (!usable(picked)) {
      const use = quote ? 'selling' : isPart(item) || isSkin(item) ? 'fitting' : 'upgrading';
      info += picked.locked ? ` · Unlock in storage before ${use}.` : ` · Store before ${use}.`;
    }
  }
  if (usable(picked) && isPart(item) && gun?.weapon && compatible(gun.variant, item)) {
    const old = gun.weapon.attachments?.[hardware[item][1]];
    if (old && (old.item !== item || old.tier !== tier))
      info += ' · Replaces ' + lootTier(old.tier) + ' ' + itemName(old.item);
  }
  const capacity = picked?.hold === vessel && state.pack ? packable(board, state.pack, picked) : (picked?.count ?? 0);
  const amount = state.units ?? picked?.count ?? 0;
  let warning = '';
  if (picked?.hold === vessel && state.pack) {
    action += cmd('pack', 'Pack', amount > capacity);
    if (amount > capacity) warning = capacity ? 'Pack space · ' + full(capacity) + ' of ' + full(picked.count) : noRoom;
  }
  const quantity = (size: number, prefix = '') =>
    `<button type="button" data-quantity="${size}" aria-pressed="${size === amount}">${prefix}${full(size)}</button>`;
  const partial = picked && capacity < picked.count;
  const middle = partial ? capacity : Math.floor(capacity / 2);
  const units =
    picked && state.pack && picked.count > 1 && capacity
      ? `<div class="wkAmount" role="group" aria-label="Move quantity">${quantity(1, partial && capacity === 1 ? 'Max · ' : '')}${middle > 1 ? quantity(middle, partial ? 'Max · ' : '') : ''}${quantity(picked.count, 'All · ')}</div>`
      : '';
  const held = picked ? `<b class="wkCount">× ${full(picked.count)}</b>` : '';
  const status = picked?.locked ? '<span class="wkLocked">Locked</span>' : '';
  return `<div class="wkPair"><div>${isPart(item) ? badge(tier) : ''}<h3>${itemName(item)} ${held}</h3></div><div class="wkBtns">${action}</div></div><p>${status}${info}</p>${warning ? '<p class="wkWarning" role="note">' + warning + '</p>' : ''}${units}`;
}

function confirmation(state: Bench, w: MarketWeapon, name: string, selected?: Stack) {
  const plan = upgradePlan(w);
  const returned = Object.values(w.attachments ?? {}).map(({ item, tier }) => lootTier(tier) + ' ' + itemName(item));
  const note =
    state.confirm === 'dismantle'
      ? 'This destroys the weapon and its finish. ' +
        (returned.length ? 'Returned to storage · ' + returned.join(', ') + '. ' : '') +
        'You receive ' +
        yieldFor(w.tier)
          .map(([key, n]) => n + ' × ' + itemName(key))
          .join(', ') +
        '.'
      : state.confirm === 'skin' && selected
        ? 'Consume one ' +
          itemName(selected.item) +
          ' skin? ' +
          (w.skin ? 'This permanently replaces ' + itemName(w.skin) + '.' : 'The skin will be bound to this weapon.')
        : 'Spend ' +
          plan?.cost +
          ' ' +
          goodsName('anomalous', plan?.cost ?? 0) +
          ' for a ' +
          plan?.chance +
          '% chance at ' +
          plan?.target +
          (plan?.chance === 100
            ? '? This attempt is guaranteed.'
            : '? Failure consumes the materials but keeps your rank and raises your next chance. The fifth attempt is guaranteed.');
  return `<div class="wkVeil"><section role="alertdialog" aria-modal="true" aria-labelledby="wkQuestion" aria-describedby="wkTerms"><h2 id="wkQuestion">${state.confirm === 'dismantle' ? 'Dismantle ' + text(name) + '?' : state.confirm === 'skin' ? 'Apply finish?' : 'Attempt overcharge?'}</h2><small>${text(name)} · ${tag(w.level, w.plus)} · ${text(w.id)}</small><p id="wkTerms">${note}</p><p role="status"></p>
 <div class="wkBtns">${cmd('cancel', 'Cancel')}${cmd('confirm', state.confirm === 'skin' ? 'Apply finish' : state.confirm === 'push' ? 'Attempt ' + plan?.target : 'Dismantle', false, state.confirm === 'dismantle' ? 'wkRisk' : 'wkGo')}</div></section></div>`;
}

export function matchesFilter(copy: CrewGun, filter?: string) {
  return (
    !filter ||
    (filter === 'carried' ? !!copy.carrier : filter === 'spare' ? !copy.carrier : family[copy.variant >> 1] === filter)
  );
}
export function workshopPanel(board: GearBoard, book: Catalog, state: Bench) {
  const gun = board.guns.find((copy) => copy.id === state.gun);
  const people = board.crew.filter((entry) => !entry.loan);
  const nameOf = (copy: CrewGun) => book.founders[board.pledge!].arms[copy.variant >> 1]!;
  const name = gun ? nameOf(gun) : '';
  const picked = atCell(board, state.picked);
  const pick = selection(board, gun, state, picked);
  const matches = state.slot && board.cargo.some((stack) => matching(stack, gun, state.slot));
  const supplies = materials.map((key) => `<span>${itemName(key)} <b>${full(amount(board, key))}</b></span>`).join('');
  const visible = board.guns.filter((copy) => matchesFilter(copy, state.filter));
  const filters = ['', 'carried', 'spare', ...family]
    .map(
      (choice) =>
        `<option value="${choice}" ${choice && !board.guns.some((copy) => matchesFilter(copy, choice)) ? 'disabled' : ''} ${state.filter === choice ? 'selected' : ''}>${choice === 'carried' ? 'Equipped' : choice === 'spare' ? 'Spare' : choice || 'All weapons'}</option>`,
    )
    .join('');
  const rack = visible
    .map(
      (
        copy,
      ) => `<button type="button" data-serial="${text(copy.id)}" title="${text(weaponLabel(nameOf(copy), copy.weapon))}" aria-pressed="${copy === gun}" style="--tier:${gradeInk[copy.weapon?.tier ?? 0]}">
 ${fittedArt(book, board.pledge!, copy.variant, copy.weapon)}<b>${text(nameOf(copy))}</b>${copy.weapon?.nickname ? `<small class="wkAlias">${text(weaponLabel('', copy.weapon).trim())}</small>` : ''}<small>${copy.weapon ? tag(copy.weapon.level, copy.weapon.plus) : '–'} · ${text(copy.id)}</small><small class="wkCadence">${rate(copy).replace(' fire rate', '')} · ${copy.carrier ? 'Equipped' : 'Spare'}</small></button>`,
    )
    .join('');
  const options = people
    .map(
      (entry) =>
        `<option value="${text(entry.id)}" ${entry.id === state.pack ? 'selected' : ''}>${text(entry.call)}</option>`,
    )
    .join('');
  const pack = state.pack
    ? `<div class="wkPair wkPack"><div><h3>Starfarer pack</h3><small>${packCount(board.storage[state.pack]!)}</small></div><select data-pack aria-label="Starfarer">${options}</select></div>
 ${grid(board, book, name, state.pack, state, gun, picked)}`
    : '';
  return `<div class="wkShell" data-pane="${state.pane ?? 'weapon'}" ${state.confirm ? 'inert' : ''}>
 <header><h1>Weapon workshop</h1><div class="wkSupplies" role="group" aria-label="Available materials">${supplies}</div>${cmd('close', 'Close ×')}</header>
 <div class="wkNav"><button type="button" data-wk="weapon" aria-pressed="${state.pane !== 'storage'}">${text(name || 'Armory')}</button>
 <button type="button" data-wk="storage" aria-pressed="${state.pane === 'storage'}">Storage &amp; pack</button></div>
 <div class="wkMain">
 <aside class="wkRack"><div class="wkFilter"><h3>Armory <span>${board.guns.length} / ${GUNS_MOST}</span></h3><select aria-label="Filter armory" data-filter>${filters}</select></div><div class="wkList">${rack || '<p>No matching weapons.</p>'}</div></aside>
 <main>${(picked || (state.slot && gun?.weapon?.attachments?.[state.slot])) && state.pane === 'weapon' ? `<div class="wkMobilePick">${pick}</div>` : ''}${gun ? receiver(board, book, gun, name, state, picked) : '<h2>Armory empty</h2><p>Recruit a Starfarer or buy a weapon.</p>'}</main>
 <aside class="wkStock">
 <div class="wkPair"><h3>Vessel storage</h3><small>${packCount(board.storage[vessel]!)}</small></div>
 <section class="wkPick" aria-label="Selected item">${pick}</section>
 ${grid(board, book, name, vessel, state, gun, picked)}${pack}</aside>
 </div><footer role="status">${text(state.message || (state.slot ? (matches ? 'Matching parts are highlighted in storage.' : 'No matching parts in vessel storage.') : picked ? 'Select a destination or choose an item action.' : 'Select a mount to see matching parts. Select a stored part to preview it.'))}</footer></div>
 ${state.confirm && gun?.weapon ? confirmation(state, gun.weapon, weaponLabel(name, gun.weapon), picked) : ''}`;
}
