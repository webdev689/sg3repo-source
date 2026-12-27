// The mounted firearm or a verified service record supplies the roll. Catalog
// comparisons use the same dossier, but never synthesize rounds or active buffs.
import { archetypeName, archetypeOf, archetypesFor, weaponStats } from '../../../shared/armory.ts';
import { itemName } from '../../../shared/crew/cargo.ts';
import { glassNames } from '../platform/armory.ts';
import { effectDetails, type WeaponEffect } from './weaponEffects.ts';
import type { GunCarried } from '../platform/messages.ts';
import { firearmArt } from './pauseInventory.ts';
import { gradeInk, rarityFrame } from './rarityFrame.ts';
import { factionGlyph } from './starfarerArt.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';

// Original v13 Ready armory marks.
const paths = {
  focus: 'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M12 9a3 3 0 1 1-.01 0',
  perk: 'M12 2l9 5v10l-9 5-9-5V7zm0 5 4 5-4 5-4-5z',
  chart: 'M4 19V9m5 10V5m5 14v-8m5 8V2M2 22h20',
};
export function mark(id: keyof typeof paths) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id]}"/></svg>`;
}

type Perk = { name: string; level: number; active: boolean; text: string; remaining: number };

interface WeaponProgress {
  plus?: number;
  id: string;
  rarity: string;
  tier: number;
  level: number;
  cap: number;
  xp: number;
  banked?: number;
  perLevel: number;
  perks: readonly Perk[];
}
interface Intrinsic {
  faction: string;
  intrinsic: string;
  rule: string;
}
interface WeaponRecord extends WeaponProgress, Intrinsic {
  family: string;
  damage: number;
  range: number;
  reference: { damage: number; range: number; rpm: number; reload: number };
  effects?: readonly WeaponEffect[];
}

export interface GunReading {
  weapon: string;
  weaponIcon: string;
  ammo: number;
  capacity: number;
  mag: number;
  rounds: number;
  crimson: boolean;
  blade: boolean;
  heat: number;
  reloading: boolean;
  rpm: number;
  reloadSeconds: number;
  inspection: WeaponRecord | null;
}

const width = (ratio: number) => Math.min(1, Math.max(0, ratio)) * 100 + '%';
const value = (n: number) => String(+n.toFixed(2));
const stat = (name: string, reading: string | number) => `<div><small>${name}</small><b>${reading}</b></div>`;

// Bar lengths compare to the catalogue. Reload speed is the inverse of time.
// Always show the actual value, including boosts above the catalogue peak.
function meter(label: string, reading: string, ratio: number, hint: string) {
  return `<div class="sfReading" title="${hint}"><small>${label}</small><b>${reading}</b>
  <i aria-hidden="true"><em style="width:${width(ratio)}"></em></i></div>`;
}

function readings(data: GunReading) {
  if (data.blade) return '<div class="sfNumbers sfBlade">Melee</div>';
  const record = data.inspection;
  const ammo = data.crimson
    ? stat('Charge', data.ammo + ' / ' + data.capacity) + stat('Heat', Math.round((100 * data.heat) / data.mag) + '%')
    : stat('Magazine', data.rounds + ' / ' + data.mag) + stat('Reserve', data.ammo - data.rounds);
  const timing = data.crimson ? 'Vent' : 'Reload';
  const rpm = String(Math.round(data.rpm));
  const seconds = data.reloadSeconds.toFixed(2) + ' s';
  if (!record) return `<div class="sfNumbers sfBasic">${ammo}${stat('RPM', rpm)}${stat(timing, seconds)}</div>`;
  return `<div class="sfNumbers"><div class="sfAmmo">${ammo}</div>
    ${weaponMeters({ damage: record.damage, range: record.range, rpm: data.rpm, reload: data.reloadSeconds }, record.reference, timing)}</div>`;
}

type Base = WeaponRecord['reference'];

/** Compare every base frame against the full catalog. A shorter reload
 * is faster, so its reference is the minimum time. */
export function weaponReference(types: readonly Base[]): Base {
  return {
    damage: Math.max(...types.map((row) => row.damage)),
    range: Math.max(...types.map((row) => row.range)),
    rpm: Math.max(...types.map((row) => row.rpm)),
    reload: Math.min(...types.map((row) => row.reload)),
  };
}

export const baseReference = weaponReference(
  [0, 2, 4, 6, 8].flatMap((variant) => archetypesFor(variant).map((rate) => weaponStats(variant, rate))),
);

export function weaponMeters(base: Base, ref: Base, timing: string) {
  const rpm = String(Math.round(base.rpm));
  const seconds = base.reload.toFixed(2) + ' s';
  return ` <div class="sfMeters">
 ${meter('Damage', value(base.damage), base.damage / ref.damage, 'Damage per shot before range and target effects. Best of any weapon: ' + ref.damage)}
 ${meter('Range', value(base.range) + ' m', base.range / ref.range, 'Damage falloff starts at this distance. Best of any weapon: ' + ref.range + ' m')}
 ${meter('Fire rate', rpm + ' RPM', base.rpm / ref.rpm, 'Rounds per minute. Best of any weapon: ' + ref.rpm)}
 ${meter(timing + ' speed', seconds, ref.reload / base.reload, 'Longer bars mean faster ' + timing.toLowerCase() + 's. Fastest base time ' + ref.reload.toFixed(2) + ' s')}
 </div>`;
}

function bay(weapon: string, record: WeaponProgress | null, family: string, detail = false, artwork?: string) {
  const rank = record
    ? `<span class="sfGrade">${text(record.rarity)}</span><span>${text(family)}</span>`
    : family
      ? `<span>${text(family)}</span>`
      : '';
  const level = record ? `<b class="sfLevel">LV ${record.level}${record.plus ? ' +' + record.plus : ''}</b>` : '';
  const inspect =
    record && !detail
      ? `<button class="sfGunOpen" type="button" id="sfGunOpen" aria-label="Inspect ${text(weapon)}" aria-haspopup="dialog" aria-controls="sfGunCard">${mark('focus')} Inspect</button>`
      : '';
  return `${rarityFrame(record?.tier)}<div class="sfGunTitle"><div><h2>${text(weapon)}</h2>${rank ? '<div class="sfMake">' + rank + '</div>' : ''}</div>${level}${inspect}</div>
 <div class="sfRack">${artwork ?? `<img ${detail ? '' : 'id="sfWeapon"'} data-weapon-art alt="">`}</div>`;
}

export function fieldWeapon(data: GunReading) {
  return `<div class="sfWeapon${data.inspection ? ' sfLinked' : ''}" style="--grade:${gradeInk[data.inspection?.tier ?? 0]}">${bay(data.weapon, data.inspection, data.inspection?.family ?? '')}${readings(data)}</div>`;
}

export function progress(label: string, now: number, max: number, message: string) {
  return `<div class="sfAdvance" role="progressbar" aria-label="${text(label)}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${now}" aria-valuetext="${text(message)}"><i style="width:${width(now / max)}"></i></div>`;
}
function weaponLevel(gun: WeaponProgress) {
  if (gun.level >= gun.cap) {
    const current = gun.plus ?? 0;
    const rank = '+' + current + ' / +10';
    return `<div class="sfLevelTrack"><div><h3>Overcharge</h3><b>${rank}</b></div>
    ${progress('Overcharge rank', current, 10, rank)}
    <div><span>Level ${gun.level}</span><strong>${current === 10 ? 'Maximum power' : 'Next rank +' + (current + 1)}</strong></div></div>`;
  }
  const count = gun.xp + ' / ' + gun.perLevel + ' XP';
  const goal = gun.xp === gun.perLevel ? 'Upgrade ready' : gun.perLevel - gun.xp + ' XP to level ' + (gun.level + 1);
  return `<div class="sfLevelTrack"><div><h3>Weapon XP</h3><b>${count}</b></div>
 ${progress('Weapon level progress', gun.xp, gun.perLevel, count + '. ' + goal)}
 <div><span>Level ${gun.level} / ${gun.cap}</span><strong>${goal}</strong></div></div>`;
}

function perkRow(perk: Perk, gun: WeaponProgress, next: boolean) {
  const needed = perk.remaining ? perk.remaining + ' XP to unlock' : 'Upgrade to level ' + perk.level + ' to unlock';
  const span = (perk.level - 1) * gun.perLevel;
  const track = next ? progress(perk.name, span - perk.remaining, span, needed) : '';
  return `<li class="sfPerk${perk.active ? ' sfActive' : ''}"><i>${mark('perk')}</i>
 <div><div class="sfPerkHead"><b>${text(perk.name)}</b><small>LV ${perk.level}</small></div>
 <p>${text(perk.text)}</p>${track}
 <div class="sfPerkStatus"><span>${perk.active ? 'Unlocked' : 'Locked'}</span>${perk.active ? '' : '<strong>' + needed + '</strong>'}</div></div></li>`;
}

function perks(gun: WeaponProgress) {
  const first = gun.perks.find((perk) => !perk.active);
  const unlocked = gun.perks.filter((perk) => perk.active).length;
  const list = gun.perks.length
    ? `<ul>${gun.perks.map((perk) => perkRow(perk, gun, first === perk)).join('')}</ul>`
    : '<p class="sfNone">Common weapons have no perk slots.</p>';
  return `  <div class="sfPerksTitle"><h3>Weapon perks</h3><i></i>${gun.perks.length ? `<small>${unlocked} / ${gun.perks.length} unlocked</small>` : ''}</div>
  ${list}`;
}

function wrap(content: string, title = 'Weapon details') {
  return `<dialog id="sfGunCard" aria-labelledby="sfGunTitle">
  ${inspectionTitle('sfGun', title, mark('chart'))}
  ${content}</dialog>`;
}

// Same bay, XP track, intrinsic and perk requirements for Black Market and Starfarer inspections.
export interface WeaponSheet extends Intrinsic {
  name: string;
  family: string;
  numbers: string;
  progress: WeaponProgress | null;
  artwork?: string;
  effects?: readonly WeaponEffect[];
  frame?: { name: string; note: string; sights: readonly string[]; status: string; fitted?: readonly string[] };
}
export function weaponDossier(sheet: WeaponSheet) {
  const { progress: gun, frame } = sheet;
  const details = frame
    ? `<div class="sfFrameInfo">
  <div class="sfPerksTitle"><h3>${text(frame.name)}</h3><i></i><small>${text(frame.status)}</small></div>
  <p>${text(frame.note)}</p>
  ${frame.fitted?.length ? '<div class="sfGlass">' + mark('chart') + '<div><small>Fitted</small>' + frame.fitted.map((line) => text(line)).join('<br>') + '</div></div>' : ''}
  <div class="sfGlass">${mark('focus')}<div><small>Sights</small>${text(frame.sights.join(' · '))}</div></div>
  </div>`
    : '';
  const status = gun ? weaponLevel(gun) : '<p class="sfNoLink">No weapon XP recorded</p>';
  return wrap(`<div class="sfDossier" style="--grade:${gradeInk[gun?.tier ?? 0]}">
  <section class="sfGunFile"><div class="sfWeapon">${bay(sheet.name, gun, sheet.family, true, sheet.artwork)}${sheet.numbers}</div>
  ${status}${effectDetails(sheet.effects)}</section>
  ${intrinsic(sheet, details, gun)}</div>`);
}
export function intrinsicCard(maker: Intrinsic) {
  return `<div class="sfIntrinsic">${factionGlyph(maker.faction)}
  <div><small>${text(maker.faction)} · Intrinsic</small><h3>${text(maker.intrinsic)}</h3></div>
  <p>${text(maker.rule)}</p></div>`;
}

function intrinsic(maker: Intrinsic, details: string, gun: WeaponProgress | null) {
  return `<section class="sfPerks">${intrinsicCard(maker)}
  ${details}${gun ? perks(gun) : '<div class="sfPerksTitle"><h3>Weapon perks</h3><i></i></div><p class="sfNone">No perks recorded</p>'}</section>`;
}
export function weaponDialog(data: GunReading) {
  const gun = data.inspection;
  if (!gun) return '';
  return weaponDossier({
    name: data.weapon,
    family: gun.family,
    faction: gun.faction,
    intrinsic: gun.intrinsic,
    rule: gun.rule,
    numbers: readings(data),
    progress: gun,
    ...(gun.effects && { effects: gun.effects }),
  });
}

// The tutorial sends an issued model with no armory copy ID. A different
// gun in a local save cannot supply its XP, rarity or perks.
export function campaignWeapon(gun: GunCarried) {
  const arm = gun.armory;
  if (arm?.tuning) {
    const heat = arm.foundry === 'Crimson';
    const cadence = archetypeName(arm.archetype ?? archetypeOf(arm.variant));
    const ammo = heat
      ? stat('Charge', arm.reserve + ' / ' + arm.capacity) + stat('Heat', Math.round(arm.heat * 100) + '%')
      : stat('Magazine', arm.rounds + ' / ' + arm.mag) + stat('Reserve', arm.reserve);
    const stats =
      stat('Damage', value(arm.damage)) +
      stat('Range', value(arm.range) + ' m') +
      stat('Fire rate', Math.round(arm.rpm) + ' RPM') +
      stat(heat ? 'Vent' : 'Reload', value(arm.reload) + ' s');
    const { recoil, spread } = arm.tuning;
    const details = [
      arm.foundry,
      cadence,
      glassNames(arm.variant)[arm.sight],
      arm.under && itemName(arm.under),
      arm.feed && itemName(arm.feed),
      arm.skin && itemName(arm.skin) + ' finish',
      recoil && '−' + recoil + '% recoil',
      spread && '−' + spread + '% spread',
    ]
      .filter(Boolean)
      .join(' · ');
    const perks = arm.perks?.length ? '<p>' + text(arm.perks.join(' · ')) + '</p>' : '';
    return wrap(
      `<div class="sfIssued"><div class="sfWeapon">
        <div class="sfGunTitle"><h2>${text(gun.name)}</h2></div>
        <div class="sfRack">${firearmArt(gun)}</div>
        <div class="sfNumbers sfBasic">${ammo}${stats}</div></div>
        <p>${text(details)}</p>${perks}</div>`,
      'Weapon details',
    );
  }
  const ammo = stat('Magazine', gun.ammo + ' / ' + gun.mag) + stat('Feed', text(gun.feed));
  const timing =
    gun.interval && gun.reload
      ? stat('Fire rate', Math.round(arm?.rpm ?? 60 / gun.interval) + ' RPM') +
        stat('Reload', gun.reload.toFixed(2) + ' s')
      : '';
  return wrap(
    `<div class="sfIssued"><div class="sfWeapon">
  <div class="sfGunTitle"><h2>${text(gun.name)}</h2></div>
  <div class="sfRack">${firearmArt(gun)}</div>
  <div class="sfNumbers sfBasic">${ammo}${timing}</div></div>
  <p>Issued weapon · No XP or perks recorded</p></div>`,
    gun.foundry ? 'Armory' : 'Weapon details',
  );
}
