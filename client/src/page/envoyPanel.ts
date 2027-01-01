import { weaponLabel, nameOfMark } from '../../../shared/crew/weaponNames.ts';
import { packSize } from '../../../shared/crew/storage.ts';
import { districtMarket, marketNames } from '../../../shared/crew/market.ts';
import { marketMark } from './marketArt.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { lootIcon, lootTier } from '../platform/loot.ts';
import { archetypeName, FOUNDRY_MODELS } from '../../../shared/armory.ts';
import { gunRecord } from '../../../shared/crew/marketWeapon.ts';
import { standardRoll } from '../../../shared/crew/recruitRoster.ts';
import { itemInfo, itemName } from '../../../shared/crew/cargo.ts';
import { issuedThrow, suppliesOf, throwables, utilities, utilityOf } from '../../../shared/crew/supplies.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { gradeInk } from './rarityFrame.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { RecruitBoard, RecruitCandidate, RecruitPayment } from '../../../shared/crew/recruitDesk.ts';
import { factionGlyph } from './starfarerArt.ts';
import { identityCard, idIcon, plainText as text, traitKind } from './starfarerCard.ts';

export const icon = (path: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="square" stroke-linejoin="round" stroke-width="1.9" fill="none"><path d="${path}"/></svg>`;
export const coin = lootIcon({ kind: 'credits', tier: 0 });
const pin = icon('M11 3l10 10M13 5l-6 5-3 1 9 9 1-3 5-6M8 16l-6 6');
export const clock = icon('M4 3v3h3M5 6a9 9 0 1 1-2 10M12 7v6l3 1');
export const location = icon('M12 21C9 17 5 13 5 9a7 7 0 0 1 14 0c0 4-4 8-7 12ZM10 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0');
const plus = icon('M12 5v14M5 12h14');
export const chevron = icon('m8 5 7 7-7 7');
export const tick = icon('M4 12l5 5L20 6');
export const back = icon('M20 12H4m7-7-7 7 7 7');

/** What a desk says to an order pressed while another is out. */
export const orderOut = 'Waiting for the previous order.';

/** A heading over a part of a desk, with a line on its right. */
export const rail = (title: string, note: string) =>
  `<div class="evRail"><h3>${title}</h3><i></i><div>${note}</div></div>`;

export function deskTime(resetsAt: number, now: number) {
  const seconds = Math.max(0, Math.ceil((resetsAt - now) / 1000));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export function greeting(data: EnvoyMenu, line: number) {
  const speech = data.lines[line] ?? '';
  const next =
    data.lines.length > 1
      ? `<span class="evTurn" aria-hidden="true">${line + 1}/${data.lines.length}${chevron}</span>`
      : '';
  return `<span>${text(speech)}</span>${next}`;
}
export function envoyStage(data: EnvoyMenu) {
  const ward = districts[data.index]!;
  const shop = data.market?.id;
  const district = shop && districtMarket(shop) ? shop : undefined;
  const mark = district ? factionGlyph(district) : shop ? marketMark(shop) : factionGlyph(factions[data.index]!);
  const address = district ? districts[factions.indexOf(district)]!.name : shop ? 'Town square' : ward.name;
  const name = shop ? marketNames[shop] : ward.faction;
  const job = district ? 'Faction supply' : shop ? 'Cosmetics' : 'Faction envoy';
  if (district)
    return `<section class="fxDesk">
  <header class="fxHeader"><div class="fxCrest">${mark}</div><div><small>${address} &nbsp; / &nbsp; ${text(data.name)}</small><h1 id="envoyName">${name}</h1></div>
  <div id="evAccess"></div><button type="button" id="evExit">${back} Leave</button></header>
  <div id="evBoard"></div><div id="evNotice" role="status"></div></section>`;
  return `<aside class="evScene">
  <div class="evPlace">${location} Sol Court <i></i> ${address}</div>
  <div class="evSpeaker"><div class="evLabel"><i></i>${job}</div><h1 id="envoyName">${text(data.name)}</h1>
  <button type="button" id="evTalk" title="Next line" aria-live="polite">${greeting(data, 0)}</button></div>
 </aside>
 <div class="evDesk"><div class="evInner"><header class="evBanner">
 <div class="evFlag">${mark}</div>
 <div class="evOffice"><div class="evLabel">Raum &nbsp; / &nbsp; ${shop ? 'Town square' : 'Recruitment'}</div><h2>${name}</h2><div id="evAccess"></div></div>
 ${shop ? '' : '<button id="evTrade" type="button">' + (data.reviewTrade ? '<span class="fxNext">Gear shop</span>' : '') + 'Trade &amp; requests ' + chevron + '</button>'}
 <span class="evGhost"  aria-hidden="true">${mark}</span></header>
 <div id="evBoard"></div>
 </div></div>
 <button id="evExit" type="button">${back} Leave</button><div id="evNotice" role="status"></div>`;
}

export function recruitmentLabel(board: RecruitBoard) {
  if (!board.pledge) return 'Inspection only';
  return board.pledge === board.faction ? tick + ' Your recruiting hall' : board.pledge + ' visitor';
}

function tile(person: RecruitCandidate, index: number, active: boolean, pinned: boolean) {
  return `<button type="button" class="evTile" data-candidate="${index}" aria-label="${text(person.call)} · ${text(person.name)}${pinned ? ', pinned' : ''}" aria-pressed="${active}" tabindex="${active ? 0 : -1}">
 <canvas aria-hidden="true"></canvas>${pinned ? `<span class="evPinMark">${pin}</span>` : ''}<b>${text(person.call)}</b></button>`;
}

/** Use the same rows on the counter, the ID and the payment confirmation. */
function slots(person: RecruitCandidate) {
  const { kind, tier } = issuedThrow(person, suppliesOf());
  const held = utilityOf(person);
  const vest = person.armor;
  const rows: { name: string; tier?: number; summary?: string }[] = [
    held === 'none'
      ? { name: utilities.none }
      : {
          name: held === 'medkit' ? 'Medpatches' : utilities[held],
          summary: itemFacts(held === 'medkit' ? 'medkit' : utilities[held])!.summary,
        },
    kind === 'frag'
      ? { name: 'Frags', summary: itemFacts(kind)!.summary }
      : { name: throwables[kind], tier, summary: itemFacts(kind, tier)!.summary },
    vest
      ? { name: itemName(vest.kind), tier: vest.tier, summary: itemInfo(vest.kind, vest.tier) }
      : { name: 'No armor' },
  ];
  return rows;
}

function model(person: RecruitCandidate) {
  const model = FOUNDRY_MODELS[person.faction][Math.floor(person.frame / 2)]!;
  const nickname = nameOfMark(person.kit.nameMark);
  return weaponLabel(model, nickname ? { nickname } : undefined);
}

function equipment(person: RecruitCandidate) {
  const { kit } = person;
  const item = (name: string, tier: number) =>
    `<span style="color:${gradeInk[tier]}">${lootTier(tier)} ${text(name)}</span>`;
  const gun = item(model(person), kit.rarity);
  const { under, sight, mag } = kit.attachments;
  const parts = [under, sight, mag].map((part) => (part ? item(itemName(part.item), part.tier) : '')).join('');
  const carried = slots(person).map(({ name, tier }) =>
    tier === undefined ? `<span>${text(name)}</span>` : item(name, tier),
  );
  return `<div class="evIssue" role="group" aria-label="Starting gear">
 <b>${gun} · ${archetypeName(kit.archetype)}</b><div>${parts || '<span>No attachments</span>'}</div><div>${carried.join('')}</div></div>`;
}

// Use the same trait validation and unlock levels as the serial the recruit brings aboard.
function issuedWeapon({ kit, faction, frame }: RecruitCandidate) {
  return gunRecord({ id: '', f: faction, type: frame, history: [], ...standardRoll(), ...kit });
}

const packOf = (person: RecruitCandidate) => {
  const { name, width, height } = packSize(person);
  return `${name} ${width}×${height}`;
};
function kitDetails(person: RecruitCandidate) {
  const weapon = issuedWeapon(person);
  const parts = Object.values(person.kit.attachments)
    .map(
      ({ item, tier }) =>
        `<p><b style="color:${gradeInk[tier]}">${lootTier(tier)} ${text(itemName(item))}</b> · ${text(itemInfo(item, tier))}</p>`,
    )
    .join('');
  const carried = slots(person)
    .map(({ summary, name, tier }) => {
      const label = tier === undefined ? name : `${lootTier(tier)} ${name}`;
      return `<p><b${tier === undefined ? '' : ` style="color:${gradeInk[tier]}"`}>${text(label)}</b>${summary ? ' · ' + text(summary) : ''}</p>`;
    })
    .join('');
  const perks = weapon?.perks
    .map(
      ({ name, level, text: effect }) =>
        `<li><div><div class="sfTrait"><b>${text(name)}</b><small>Level ${level}</small></div><p>${text(effect)}</p></div></li>`,
    )
    .join('');
  return `<h3>Starting gear</h3><div class="evIssue"><b>${lootTier(person.kit.rarity)} ${text(model(person))} · ${archetypeName(person.kit.archetype)}</b>${parts || '<p>No attachments</p>'}${carried}<p><b>Pack</b> · ${packOf(person)}</p></div>${perks ? '<h3>Weapon traits</h3><ul>' + perks + '</ul>' : '<p>No weapon traits.</p>'}`;
}

function detail(person: RecruitCandidate) {
  const props = [
    ['Birthplace', person.birthplace],
    ['Former trade', person.job],
    ['Personality', person.personality],
    ['Pack', packOf(person)],
  ];
  const traits = person.traits
    .map((trait) => {
      const [kind, badge] = traitKind(trait.id);
      return `<div title="${text(trait.text)}">${icon(badge)}<span><small>${kind}</small><b>${text(trait.name)}</b></span></div>`;
    })
    .join('');
  return `<section class="evFile" aria-label="Selected applicant">
 <div class="evName"><h3>${text(person.call)}</h3><strong>${text(person.name)}</strong><button type="button" id="sfOpen" aria-haspopup="dialog" aria-controls="sfCard" aria-label="View ID, trait effects and starting gear">${idIcon} ID &amp; gear</button></div>
 <p class="evQuote">“${text(person.quote)}”</p>
 <div class="evDetail">${props.map(([label, value]) => `<div><small>${label}</small><b>${text(value!)}</b></div>`).join('')}</div>
 ${equipment(person)}
 <div class="evTraits">${traits}</div>
 </section>`;
}

function actions(board: RecruitBoard, person: RecruitCandidate) {
  if (board.pledge === null) return '<p class="evWarning">A commander needs a Foundry to recruit here.</p>';
  if (board.pledge !== board.faction)
    return `<p class="evWarning">Visit ${districts[factions.indexOf(board.pledge)]!.name} to recruit ${board.pledge} Starfarers.</p>`;
  const full = board.active >= board.berths;
  const free = board.replacements ? 'Replacement' : board.offers ? 'Free offer' : '';
  const short = !free && board.credits < person.price;
  const keep = board.pinned === person.id;
  const reason = full
    ? 'No open berths'
    : board.armoryFull
      ? 'Armory full · Sell or dismantle a spare'
      : board.oneGearSlot && person.armor
        ? 'Make room for both the weapon and armor'
        : short
          ? 'Not enough Credits · Need ' + (person.price - board.credits).toLocaleString('en-US') + ' more'
          : '';
  return `<button type="button" id="evPin" aria-pressed="${keep}" title="Keep one applicant when the recruits refresh">${pin}${keep ? 'Unpin' : 'Pin'}</button>
 ${reason ? `<p class="evWarning">${reason}</p>` : ''}
 <button type="button" class="evPrimary" id="evHire" aria-haspopup="dialog" ${reason ? 'disabled' : ''}>${plus} Recruit <span>${free || coin + person.price}</span></button>`;
}
export function applicants(board: RecruitBoard, active: number) {
  const person = board.candidates[active];
  const seats = Array.from(
    { length: board.berths },
    (_seat, index) => `<i class="${index < board.active ? 'filled' : ''}"></i>`,
  ).join('');
  const member = board.returning;
  const berth = member
    ? `<button type="button" id="evMember" aria-label="View ${text(member.call)}’s Starfarer ID" aria-haspopup="dialog">${idIcon} ${text(member.call)}</button>`
    : `<div aria-hidden="true">${seats}</div>`;
  const manifest = board.pledge
    ? `<div class="evManifest"><span>Berths</span>${berth}<b>${board.active} / ${board.berths}</b>
 <span class="evFunds">${coin}<b>${board.credits.toLocaleString('en-US')}</b> Credits</span></div>`
    : '';
  const tiles = board.candidates
    .map((candidate, index) => tile(candidate, index, index === active, board.pinned === candidate.id))
    .join('');
  const refresh =
    board.pledge === board.faction
      ? `<button type="button" id="evRefresh" aria-haspopup="dialog" ${board.canRefresh ? '' : 'disabled'}
       title="Replace unpinned applicants once a day for free. Resets at midnight UTC.">Refresh ${board.canRefresh ? 1 : 0}/1</button>`
      : '';
  return `${manifest}
 <section class="evCandidates" aria-label="Recruitment board">
 <div class="evRail"><h3>New recruits</h3><i></i>${refresh}<div title="At midnight UTC the two longest-waiting unpinned applicants leave and new recruits fill every opening.">${clock} <time aria-label="Time to midnight UTC"></time></div></div>
 <div class="evStrip" role="group" aria-label="Applicants">${tiles}</div></section>
 ${person ? detail(person) : '<p>No applications available.</p>'}
 <div class="evActions">${person ? actions(board, person) : ''}</div>
 ${person ? identityCard(person, undefined, kitDetails(person)) : ''}`;
}

export function refreshConfirmation(board: RecruitBoard) {
  if (!board.canRefresh || board.pledge !== board.faction) return '';
  const kept = board.candidates.find((entry) => entry.id === board.pinned);
  const note = kept ? `${text(kept.call)} stays pinned.` : 'You can pin one recruit first to keep them.';
  return `<dialog class="evConfirm" aria-labelledby="evQuestion">
 <div class="evLabel">Daily refresh</div>
 <h3 id="evQuestion">Replace unpinned recruits?</h3>
 <p>All unpinned applicants will leave and new arrivals will fill the board. ${note}</p>
 <p>You get one free refresh each day at midnight UTC.</p>
 <div class="evChoices"><button type="button" id="evCancel" autofocus>Cancel</button>
 <button type="button" data-pay="refresh">Refresh for free</button></div></dialog>`;
}

export function confirmation(board: RecruitBoard, person: RecruitCandidate) {
  if (board.pledge !== board.faction || board.active >= board.berths || board.armoryFull) return '';
  if (board.oneGearSlot && person.armor) return '';
  const pay = (mode: RecruitPayment, label: string, disabled = false) =>
    `<button type="button" data-pay="${mode}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  const name = districts[factions.indexOf(board.faction)]!.faction;
  const remaining = board.credits - person.price;
  const balance =
    remaining < 0
      ? `Need ${(-remaining).toLocaleString('en-US')} more Credits to pay in cash.`
      : `Paying with Credits leaves ${remaining.toLocaleString('en-US')}.`;
  const payments = [
    board.replacements ? pay('replacement', 'Replacement · ' + board.replacements) : '',
    board.offers ? pay('offer', 'Free offer · ' + board.offers) : '',
    pay('credits', coin + person.price + ' Credits', person.price > board.credits),
  ].join('');
  const perks = issuedWeapon(person)
    ?.perks.map((perk) => text(perk.name) + ' (Lv ' + perk.level + ')')
    .join(' · ');
  return `<dialog class="evConfirm" aria-labelledby="evQuestion">
 <div class="evLabel">${name}</div>
 <h3 id="evQuestion">Recruit ${text(person.call)}?</h3>
 <p>${text(person.name)} will fill berth ${board.active + 1} of ${board.berths}.</p>
 ${equipment(person)}
 ${perks ? `<p>Weapon traits · ${perks}</p>` : ''}
 <p class="evBalance">${balance}</p>
 <div class="evChoices"><button type="button" id="evCancel" autofocus>Cancel</button>${payments}</div></dialog>`;
}

/** The same shelf, balance, previews and quote UI, without a merchant conversation. */
export function atelierStage() {
  return `<div class="evDesk"><div class="evInner"><header class="evBanner">
 <div class="evFlag">${marketMark('atelier')}</div><div class="evOffice"><div class="evLabel">Cosmetic Shop</div>
 <h2 id="envoyName">${marketNames.atelier}</h2><div id="evAccess"></div></div>
 <button type="button" id="evExit">${back} Back</button></header><div id="evBoard"></div></div></div>
 <div id="evNotice" role="status"></div>`;
}
