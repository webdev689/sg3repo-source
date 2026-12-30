// The same service record, Commander ID bar and fitted armory copy as inspection. Only the change is new.
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { FACTION_NAMES, FOUNDRY_MODELS } from '../../../shared/armory.ts';
import { itemName } from '../../../shared/crew/cargo.ts';
import { difficultyLevels } from '../../../shared/crew/commanderCareer.ts';
import { rankNames, serviceThresholds, trainingSlots } from '../../../shared/crew/serviceRank.ts';
import { upgradePlan } from '../../../shared/crew/workshop.ts';
import { difficulties } from '../platform/difficulty.ts';
import { commanderExperience } from './commanderProgress.ts';
import { fetchCatalog } from './fieldArmory.ts';
import { fittedArt } from './fittedArt.ts';
import { promotionPainter, type PromotionCard } from './notice.ts';
import type { Promotion } from './promotionRecord.ts';
import { gradeInk, rarityFrame } from './rarityFrame.ts';
import { drawStarfarer, factionGlyph } from './starfarerArt.ts';
import { experience, plainText as text } from './starfarerService.ts';
import { mark, progress } from './weaponInspection.ts';

const titles = {
  commander: 'Commander level up',
  soldier: 'Starfarer promoted',
  weapon: 'Weapon level up',
  ready: 'Upgrade ready',
  overcharge: 'Overcharge rank up',
};
const count = (n: number) => n.toLocaleString('en-US');
type GunChange = Extract<Promotion, { weapon: unknown }>;

function gunTrack({ weapon: gun }: GunChange) {
  const charged = gun.level === gun.cap;
  const [current, target] = charged ? [gun.plus ?? 0, 10] : [gun.xp, gun.perLevel];
  const label = charged ? 'Overcharge' : 'Weapon XP';
  const reading = charged ? '+' + current + ' / +10' : current + ' / ' + target + ' XP';
  const next = charged
    ? current === target
      ? 'Maximum power'
      : 'Next rank +' + (current + 1)
    : current === target
      ? 'XP bar full'
      : target - current + ' XP to level ' + (gun.level + 1);
  return `<div class="sfXP"><div><small>${label}</small><b>${reading}</b><span>${next}</span></div>
    ${progress(label, current, target, reading + '. ' + next)}</div>`;
}

function gunDetails(change: GunChange) {
  const { weapon, faction, person, kind, unlocked, damageBonus } = change;
  const plan = upgradePlan(weapon);
  const level = kind === 'overcharge' ? ' · Level ' + weapon.level : '';
  const info: string[] = [];
  if (kind === 'ready' && plan) {
    info.push('Workshop · ' + plan.target + ' requires ' + plan.cost + ' ' + itemName(plan.item));
  } else {
    info.push('+' + damageBonus + '% base damage');
    if (unlocked.length) info.push('Unlocked ' + unlocked.join(', '));
    if (plan?.kind === 'upgrade' && plan.ready) info.push('Next upgrade ready');
    if (plan?.kind === 'push' && kind === 'weapon') info.push('Overcharge available');
  }
  return {
    name: weaponLabel(FOUNDRY_MODELS[faction][weapon.variant >> 1]!, weapon),
    sub: `<span style="color:${gradeInk[weapon.tier]}">${text(weapon.rarity)}</span>${level} · ${text(person.call)} · ${text(change.slot)}`,
    gain: 'Serial ' + text(weapon.id),
    art: `${rarityFrame(weapon.tier)}<span class="prFit">${factionGlyph(faction)}</span>`,
    track: gunTrack(change),
    info: info.join(' · '),
  };
}

function details(change: Promotion) {
  const { kind, from, to, commander, faction } = change;
  if (kind === 'commander') {
    const opened = difficulties.filter((_difficulty, i) => from < difficultyLevels[i]! && to >= difficultyLevels[i]!);
    return {
      name: commander,
      sub: FACTION_NAMES[faction],
      gain: '+' + count(change.gain) + ' XP',
      art: factionGlyph(faction),
      track: commanderExperience(change.progress, true),
      info: opened.length ? 'Unlocked ' + opened.join(', ') + ' missions' : '',
    };
  }
  if (kind === 'soldier') {
    const { person } = change;
    const slots = trainingSlots(person.points) - trainingSlots(serviceThresholds[from]!);
    return {
      name: person.call,
      sub: text(person.name) + ' · ' + text(faction),
      gain: '+' + count(change.gain) + ' SP',
      art: '<canvas width="61" height="60"></canvas>',
      track: experience(person),
      info: slots ? (slots === 1 ? 'Training slot unlocked' : slots + ' training slots unlocked') : '',
    };
  }
  return gunDetails(change);
}

function changeOf({ kind, from, to }: Promotion) {
  if (kind === 'ready') return `<span>Current level</span><strong>${from}</strong>`;
  const label = (n: number) => (kind === 'soldier' ? rankNames[n] : kind === 'overcharge' ? '+' + n : 'LV ' + n);
  return `<span>${label(from)}</span><i aria-hidden="true"></i><span class="sr">to</span><strong>${label(to)}</strong>`;
}

export function promotionPanel(change: Promotion) {
  const { kind } = change;
  const { name, sub, gain, art, track, info } = details(change);
  // Reserve a full line for long aliases. Keep the level beside the faction so neither loses digits.
  const wide = (kind === 'commander' || 'weapon' in change) && name.length > 11;
  return `<div class="prCard" data-kind="${kind}">
    <div class="prHead"><i aria-hidden="true"></i>${titles[kind]}<b>${gain}</b></div>
    <div class="prBody">
      <div class="prBadge" aria-hidden="true">${art}</div>
      <div class="prDetails">
        <div class="prRow"${wide ? ' data-wide' : ''}><div class="prPerson"><strong>${text(name)}</strong><div>${sub}</div></div>
        <div class="prChange">${changeOf(change)}</div></div>
        ${track}
      </div>
    </div>
    ${info ? `<div class="prUnlock">${mark('perk')}<span>${text(info)}</span></div>` : ''}
  </div>`;
}

function painter(change: Promotion) {
  const panel = () => promotionPanel(change);
  if (change.kind === 'soldier')
    return promotionPainter(panel, {
      portrait: (canvas) => drawStarfarer(canvas, change.person, 'portrait'),
      fallback: factionGlyph(change.faction),
    });
  if ('weapon' in change)
    return promotionPainter(panel, {
      gun: async (fallback) =>
        fittedArt(await fetchCatalog(), change.faction, change.weapon.variant, change.weapon, fallback),
    });
  return promotionPainter(panel);
}

export function promotionCards(changes: readonly Promotion[]): PromotionCard[] {
  return changes.map((change) => ({
    ...('weapon' in change && { serial: change.weapon.id }),
    ready: change.kind === 'ready',
    paint: painter(change),
  }));
}
