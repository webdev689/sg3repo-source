// A Foundry briefing is read-only. Command enters the room only from the last, signed sheet.
import { artAt } from '../platform/art.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { FoundryMenu } from '../platform/foundry.ts';
import { liveryOf, patternOf } from '../platform/liveries.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { openingRecruit, type RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import { picture, type Catalog } from './fieldArmory.ts';
import { foundryReadings } from './foundryReadings.ts';
import { line, symbol } from './pauseInventory.ts';
import { inspectionTitle } from './starfarerCard.ts';
import { intrinsicCard, mark } from './weaponInspection.ts';
import { factionGlyph } from './starfarerArt.ts';
import { plainText as text } from './starfarerService.ts';

const archives = {
  Crimson: {
    home: 'Mars',
    tech: 'Photonic',
    tactic: 'Vent before the core locks up.',
    motto: 'Strength through unity. Survival through control.',
    past: 'Mateo Raum built Sol’s strongest colony on Mars. Its factories armed a military trained to fight as one.',
    present: 'Turbines turn above the twin-ram presses. Irena Kade represents the Crimson Foundry here.',
    contact: 'Irena Kade',
    sky: '33.333% 0%',
  },
  Jovian: {
    home: 'Jupiter',
    tech: 'Fluid',
    tactic: 'Pace your shots to build pressure.',
    motto: 'Everything has a price. Even survival.',
    past: 'Fuel, mining and trade made the Syndicate rich. Ambassador Yuki Tanaka’s descendants still influence its corporate council.',
    present:
      'Ren Ishii handles recruitment at the Exchange. Here, a shipment of fuel and a favor owed can carry the same weight.',
    contact: 'Ren Ishii',
    sky: '66.667% 33.333%',
  },
  Saturnian: {
    home: 'Saturn',
    tech: 'Beam',
    tactic: 'Land repeat hits on one target.',
    motto: 'We grow together, or we starve alone.',
    past: 'The orbital farms of Saturn fed the colonies of Sol. Growers settled the fate of a harvest together, down to the last liter of water.',
    present:
      'Mara Solis keeps a cutting from every tray in the glasshouses. Lose the last shoot and that plant may be gone for good.',
    contact: 'Mara Solis',
    sky: '66.667% 66.667%',
  },
  Dorset: {
    home: 'Mercury & Venus',
    tech: 'Projectile',
    tactic: 'Line up unarmored targets.',
    motto: 'Trust no one. Defend everything.',
    past: 'From Mercury and Venus, Dorset forces policed the colonies. Generations later, the descendants of Elise Voss still hold command.',
    present: 'Orin Vale represents the Consortium here. Even in the city, Dorset crews train to defend every approach.',
    contact: 'Orin Vale',
    sky: '100% 66.667%',
  },
} as const;

export type Briefing = 'weapons' | 'lore' | 'vessel' | 'review';
export interface FoundryView {
  index: number;
  tab: Briefing;
  variant: number;
  paused: boolean;
  sound: boolean;
  error: string;
  fixed: RecruitFaction | null;
  loading?: boolean;
  steady?: boolean;
}
const crest = (faction: RecruitFaction) => `<span class="foCrest">${factionGlyph(faction)}</span>`;
function tint(index: number) {
  const ward = districts[index]!;
  return `--trim:${ward.trim};--grade:${ward.light};--sky:${archives[factions[index]!].sky}`;
}
const icon = (book: Catalog | null, arm: string) => (book && arm ? picture(book, arm, 0) : 'none');
const back = (title: string) => `<button type="button" data-fo="back" class="foBack">‹ &nbsp; ${title}</button>`;
const motto = (faction: RecruitFaction) => `<blockquote>“${archives[faction].motto}”</blockquote>`;
const heading = (menu: FoundryMenu) => `<header><img src="${artAt('pause/logo')}" alt="Stargrim">
   <strong class="pPaused">Command record <b>/</b> ${menu.returning ? 'Allegiance' : '03 / 03'}</strong>
   <span class="foIdentity"><span>${text(menu.alias)} &nbsp; / &nbsp; </span>${text(menu.vessel)}</span></header>`;

function slate(menu: FoundryMenu, book: Catalog | null, view: FoundryView) {
  const cards = factions
    .map((faction, index) => {
      const record = archives[faction],
        maker = book?.founders[faction],
        arm = maker?.arms[0];
      const title = districts[index]!.faction;
      return `<button type="button" class="foCard" data-fo="card${index}" style="${tint(index)}" aria-label="View ${title} briefing" aria-describedby="foTip${index}">
     <span class="foBanner"><span class="foOrigin">${text(record.home)}</span>${crest(faction)}</span>
     <span class="foName"><strong>${faction}</strong><span>${title.split(' ')[1]}</span></span>
     <span class="foBay sfRack"><span class="foGun" style="background-image:${icon(book, arm ?? '')}">${arm ? '' : view.loading ? 'Loading…' : 'Art unavailable'}</span></span>
     <span class="foTip" id="foTip${index}"><b>${text(maker?.tech ?? record.tech)}</b><span>${record.tactic}</span></span>
     <span class="foAction">${mark('focus')}View briefing</span>
     </button>`;
    })
    .join('');
  return `${heading(menu)}<div class="foBody">
    <div class="pLine"><h1 id="foSelectTitle">Choose your Foundry</h1><i></i></div>
    <div class="foGrid">${cards}</div></div><footer>${menu.returning ? '' : back('Background')}
    <span class="foWarning">${symbol(8)}${view.fixed ? 'Your crew serves ' + view.fixed + '.' : 'Your pledge becomes permanent when you sign.'}</span></footer>`;
}

function film(faction: RecruitFaction, label: string, view?: FoundryView) {
  const controls = view
    ? `<button type="button" data-fo="motion" aria-label="${view.paused ? 'Play' : 'Pause'} weapon preview"><i aria-hidden="true"></i>${view.paused ? 'Play' : 'Pause'}</button>
    <button type="button" data-fo="sound" aria-pressed="${view.sound}">Sound ${view.sound ? 'on' : 'off'}</button>`
    : '';
  return `<div class="foFilm">${crest(faction)}<canvas width="768" height="432" id="foMovie" role="img" aria-label="${text(label)}"></canvas>${controls}</div>`;
}

function weapons(book: Catalog | null, faction: RecruitFaction, view: FoundryView) {
  const { variant } = view;
  const maker = book?.founders[faction];
  const type = book?.types[variant];
  const model = variant >> 1;
  const name = maker?.arms[model];
  if (!book || !maker || !name || !type || !book.types[variant ^ 1]) {
    return `<div class="foBrief foUnavailable" role="status">${view.loading ? 'Loading weapons…' : '<p>Try History or Your vessel while the armory is offline.</p><button type="button" class="foAction" data-fo="reload">Retry armory</button>'}</div>`;
  }
  const choices = maker.arms
    .map(
      (
        arm,
        index,
      ) => `<button type="button" data-fo="gun${index}" aria-pressed="${index === model}" aria-label="${text(arm)} · ${text(book.types[index * 2]?.family ?? '')}">
    <span style="background-image:${icon(book, arm)}"></span>${text(arm)}</button>`,
    )
    .join('');
  const fire = [0, 1]
    .map(
      (index) =>
        `<button type="button" data-fo="mode${index}" aria-pressed="${index === (variant & 1)}">${text(book.types[model * 2 + index]!.name)}</button>`,
    )
    .join('');
  return `<div class="foBrief foRange"><div class="foStage">${film(faction, name + ' firing on the range', view)}
   <div class="foRack" role="group" aria-label="Weapon models">${choices}</div></div>
   <div class="foCopy sfPerks">
    <div class="foKind"><h2>${text(name)}</h2><small>${text(maker.tech)} · ${text(type.family)}</small></div>
    <div class="foSwitch" role="group" aria-label="Weapon variants">${fire}</div>
    ${foundryReadings(book, faction, variant)}
    ${intrinsicCard({ faction, intrinsic: maker.intrinsic, rule: maker.rule })}</div></div>`;
}

function archive(faction: RecruitFaction, index: number) {
  const record = archives[faction];
  return `<div class="foBrief foLore"><div class="foFlag">${crest(faction)}${motto(faction)}</div>
   <div class="foCopy sfPerks"><div><small>Origins · Sol</small><h2>${text(record.home)}</h2></div><p>${record.past}</p>
   ${line(districts[index]!.name, '<small>Raum</small>')}<p>${record.present}</p>
   <div class="foContact">${symbol(10)}<span>Recruitment</span><strong>${record.contact}</strong></div></div></div>`;
}

function commission(menu: FoundryMenu, book: Catalog | null, faction: RecruitFaction, review: boolean) {
  const record = archives[faction];
  const weapon = book?.founders[faction]?.arms[0];
  const service = !menu.online && menu.survivor ? menu.survivor : null;
  const person = service ? openingRecruit(menu.alias, service) : null;
  const kills = service?.kills;
  const issue = person
    ? `<div class="foIssue"><canvas id="foRecruit" aria-hidden="true"></canvas><div><small>First Starfarer</small><b>${text(person.name)}</b>
    <span>${kills === undefined ? 'Field kills unavailable' : kills + ' field ' + (kills === 1 ? 'kill' : 'kills')}</span></div></div>
    ${weapon ? `<div class="foIssued"><span>Standard issue</span><strong>${text(weapon)}</strong></div>` : ''}`
    : '';
  const terms = menu.online
    ? 'Your command record and vessel will bear this insignia.'
    : `Recruit through ${record.contact} in ${districts[factions.indexOf(faction)]!.name}.`;
  return `<div class="foBrief foShip"><div class="foStage">${film(faction, menu.vessel + ' bearing the ' + faction + ' insignia')}
    <div class="foKeel"><strong>${text(menu.vessel)}</strong><small>${liveryOf(menu.livery).name} / ${patternOf(menu.livery).name}</small></div></div>
    <div class="foCopy sfPerks"><div><small>${review ? 'Confirm pledge' : 'Commander'}</small><h2>${text(menu.alias)}</h2></div>
    ${issue}<p>${terms}</p>
    ${review ? `<p class="foWarn">${symbol(8)}This pledge permanently binds ${text(menu.alias)} to ${faction}.</p>` : motto(faction)}
    </div></div>`;
}

export function foundryPanel(menu: FoundryMenu, book: Catalog | null, view: FoundryView) {
  const { index, tab, error, fixed } = view;
  const faction = factions[index];
  const review = tab === 'review';
  const open = `<section id="pause" class="fo ${!faction || error ? 'foSelect' : review ? 'foReview' : 'foDetails'}" role="dialog" aria-modal="true" aria-labelledby="${!faction || error ? 'foSelectTitle' : 'foTitle'}" ${view.steady ? 'data-reduced-motion' : ''} style="${faction ? tint(index) : ''}">`;
  if (error)
    return `${open}${heading(menu)}<div class="foBody"><h1 id="foSelectTitle">Crew record unavailable</h1><p role="alert">${text(error)}</p></div><footer>${menu.returning ? '' : back('Background')}<button type="button" class="foAction" data-fo="retry">Retry</button></footer></section>`;
  if (!faction) return open + slate(menu, book, view) + '</section>';
  const title = inspectionTitle('fo', districts[index]!.faction, crest(faction));
  const tabs = (
    [
      ['weapons', 'Weapons', 12],
      ['lore', 'History', 9],
      ['vessel', 'Your vessel', 13],
    ] as const
  )
    .map(
      ([key, label, art]) =>
        `<button type="button" class="pTab" data-fo="${key}" aria-pressed="${tab === key}" ${tab === key ? 'aria-current="page"' : ''}>${symbol(art)} ${label}</button>`,
    )
    .join('');
  const body =
    tab === 'weapons'
      ? weapons(book, faction, view)
      : tab === 'lore'
        ? archive(faction, index)
        : commission(menu, book, faction, review);
  const local = !menu.online && menu.survivor && book?.founders[faction]?.arms[0];
  const footer = review
    ? back('Briefing')
    : `<span class="foHint">${tab === 'weapons' ? (local ? 'Standard issue · ' + text(local) : 'Weapon preview') : tab === 'vessel' ? 'Your paint and pattern stay the same.' : districts[index]!.name + ' · Raum'}</span>`;
  return `${open}${title}${review ? '' : `<nav aria-label="Briefing">${tabs}</nav>`}${body}
    <footer>${footer}${fixed && fixed !== faction ? `<span>Your crew already serves ${fixed}.</span>` : `<button type="button" class="foAction" data-fo="${review ? 'sign' : 'review'}">${review ? 'Pledge to ' + faction : 'Review pledge'}<span aria-hidden="true">›</span></button>`}</footer></section>`;
}
