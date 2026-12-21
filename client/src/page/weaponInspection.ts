// The mounted firearm supplies its roll. No roster lookups by name or weapon family.
import { effectDetails, type WeaponEffect } from './weaponEffects.ts';
import type { GunCarried } from '../platform/messages.ts';
import { firearmArt } from './pauseInventory.ts';
import { factionGlyph } from './starfarerArt.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';

// Original v13 Ready armory marks and weapon rarity colours.
const ink = ['#d9e1e3', '#7fe6a9', '#80c2ff', '#ffd080', '#d9a3ff'];
const paths = {
  focus: 'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M12 9a3 3 0 1 1-.01 0',
  perk: 'M12 2l9 5v10l-9 5-9-5V7zm0 5 4 5-4 5-4-5z',
  chart: 'M4 19V9m5 10V5m5 14v-8m5 8V2M2 22h20',
};
export function mark(id: keyof typeof paths) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id]}"/></svg>`;
}

type Perk = { name: string; level: number; active: boolean; text: string; remaining: number };

interface WeaponRecord {
  id: string;
  faction: string;
  family: string;
  rarity: string;
  tier: number;
  level: number;
  cap: number;
  xp: number;
  perLevel: number;
  intrinsic: string;
  rule: string;
  damage: number;
  range: number;
  reference: { damage: number; range: number; rpm: number; reload: number };
  perks: readonly Perk[];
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
  const ref = record.reference;
  return `<div class="sfNumbers">
 <div class="sfAmmo">${ammo}</div>
 <div class="sfMeters">
 ${meter('Damage', value(record.damage), record.damage / ref.damage, 'Damage per shot before range and target effects. Catalogue high ' + ref.damage)}
 ${meter('Range', value(record.range) + ' m', record.range / ref.range, 'Damage falloff starts at this distance. Catalogue high ' + ref.range + ' m')}
 ${meter('Fire rate', rpm + ' RPM', data.rpm / ref.rpm, 'Rounds per minute. Catalogue high ' + ref.rpm)}
 ${meter(timing + ' speed', seconds, ref.reload / data.reloadSeconds, 'Longer bars mean faster ' + timing.toLowerCase() + 's. Fastest base time ' + ref.reload.toFixed(2) + ' s')}
 </div></div>`;
}

function bay(data: GunReading, detail = false) {
  const record = data.inspection;
  const rank = record ? `<span class="sfGrade">${text(record.rarity)}</span><span>${text(record.family)}</span>` : '';
  const level = record ? `<b class="sfLevel">LV ${record.level}</b>` : '';
  const inspect =
    record && !detail
      ? `<button class="sfGunOpen" type="button" id="sfGunOpen" aria-label="Inspect ${text(data.weapon)}" aria-haspopup="dialog" aria-controls="sfGunCard">${mark('focus')} Inspect</button>`
      : '';
  return `<div class="sfGunTitle"><div><h2>${text(data.weapon)}</h2>${rank ? '<div class="sfMake">' + rank + '</div>' : ''}</div>${level}${inspect}</div>
 <div class="sfRack"><img ${detail ? '' : 'id="sfWeapon"'} data-weapon-art alt=""></div>`;
}

export function fieldWeapon(data: GunReading) {
  return `<div class="sfWeapon${data.inspection ? ' sfLinked' : ''}" style="--grade:${ink[data.inspection?.tier ?? 0]}">${bay(data)}${readings(data)}</div>`;
}

function progress(label: string, now: number, max: number, message: string) {
  return `<div class="sfAdvance" role="progressbar" aria-label="${text(label)}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${now}" aria-valuetext="${text(message)}"><i style="width:${width(now / max)}"></i></div>`;
}
function weaponLevel(gun: WeaponRecord) {
  const capped = gun.level >= gun.cap;
  const count = capped ? 'Max level' : gun.xp + ' / ' + gun.perLevel + ' XP';
  const goal = capped ? 'Level ' + gun.cap : gun.perLevel - gun.xp + ' XP to level ' + (gun.level + 1);
  return `<div class="sfLevelTrack"><div><h3>Weapon XP</h3><b>${count}</b></div>
 ${progress('Weapon level progress', capped ? gun.perLevel : gun.xp, gun.perLevel, count + '. ' + goal)}
 <div><span>Level ${gun.level} / ${gun.cap}</span><strong>${goal}</strong></div></div>`;
}

function perkRow(perk: Perk, gun: WeaponRecord, next: boolean) {
  const needed = perk.remaining + ' XP to unlock';
  const span = (perk.level - 1) * gun.perLevel;
  const track = next ? progress(perk.name, span - perk.remaining, span, needed) : '';
  return `<li class="sfPerk${perk.active ? ' sfActive' : ''}"><i>${mark('perk')}</i>
 <div><div class="sfPerkHead"><b>${text(perk.name)}</b><small>LV ${perk.level}</small></div>
 <p>${text(perk.text)}</p>${track}
 <div class="sfPerkStatus"><span>${perk.active ? 'Unlocked' : 'Locked'}</span>${perk.active ? '' : '<strong>' + needed + '</strong>'}</div></div></li>`;
}

function perks(gun: WeaponRecord) {
  const first = gun.perks.find((perk) => !perk.active);
  const unlocked = gun.perks.filter((perk) => perk.active).length;
  const list = gun.perks.length
    ? `<ul>${gun.perks.map((perk) => perkRow(perk, gun, first === perk)).join('')}</ul>`
    : '<p class="sfNone">Common weapons have no perk slots.</p>';
  return `<section class="sfPerks"><div class="sfIntrinsic">${factionGlyph(gun.faction)}
  <div><small>${text(gun.faction)} · Intrinsic</small><h3>${text(gun.intrinsic)}</h3></div>
  <p>${text(gun.rule)}</p></div>
  <div class="sfPerksTitle"><h3>Weapon perks</h3><i></i>${gun.perks.length ? `<small>${unlocked} / ${gun.perks.length} unlocked</small>` : ''}</div>
  ${list}</section>`;
}

function wrap(content: string, title = 'Weapon details') {
  return `<dialog id="sfGunCard" aria-labelledby="sfGunTitle">
  ${inspectionTitle('sfGun', title, mark('chart'))}
  ${content}</dialog>`;
}

export function weaponDialog(data: GunReading) {
  const gun = data.inspection;
  if (!gun) return '';
  return wrap(`<div class="sfDossier" style="--grade:${ink[gun.tier]}">
  <section class="sfGunFile"><div class="sfWeapon">${bay(data, true)}${readings(data)}</div>
  ${weaponLevel(gun)}${effectDetails(gun.effects)}</section>${perks(gun)}</div>`);
}

// The tutorial sends an issued model with no armory copy ID. A different
// gun in a local save cannot supply its XP, rarity or perks.
export function campaignWeapon(gun: GunCarried) {
  const ammo = stat('Magazine', gun.ammo + ' / ' + gun.mag) + stat('Feed', text(gun.feed));
  const timing =
    gun.interval && gun.reload
      ? stat('Fire rate', Math.round(60 / gun.interval) + ' RPM') + stat('Reload', gun.reload.toFixed(2) + ' s')
      : '';
  return wrap(
    `<div class="sfIssued"><div class="sfWeapon">
  <div class="sfGunTitle"><h2>${text(gun.name)}</h2></div>
  <div class="sfRack">${firearmArt(gun)}</div>
  <div class="sfNumbers sfBasic">${ammo}${timing}</div></div>
  <p>Issued weapon · No linked XP or perk record</p></div>`,
    gun.foundry ? 'Armory' : 'Weapon details',
  );
}
