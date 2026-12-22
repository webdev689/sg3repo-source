import { marketNames } from '../platform/market.ts';
import { marketMark } from './marketArt.ts';
import { districts, type EnvoyMenu } from '../platform/envoys.ts';
import { lootIcon } from '../platform/loot.ts';
import { factions } from '../platform/portrait/config.ts';
import type { RecruitBoard, RecruitCandidate } from '../platform/recruitDesk.ts';
import { factionGlyph } from './starfarerArt.ts';
import { identityCard, idIcon, plainText as text, traitKind } from './starfarerCard.ts';

export const icon = (path: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="square" stroke-linejoin="round" stroke-width="1.9" fill="none"><path d="${path}"/></svg>`;
export const coin = lootIcon({ kind: 'credits', tier: 0 });
const pin = icon('M11 3l10 10M13 5l-6 5-3 1 9 9 1-3 5-6M8 16l-6 6');
export const clock = icon('M4 3v3h3M5 6a9 9 0 1 1-2 10M12 7v6l3 1');
const location = icon('M12 21C9 17 5 13 5 9a7 7 0 0 1 14 0c0 4-4 8-7 12ZM10 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0');
const plus = icon('M12 5v14M5 12h14');
export const chevron = icon('m8 5 7 7-7 7');
export const tick = icon('M4 12l5 5L20 6');
const back = icon('M20 12H4m7-7-7 7 7 7');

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
  const mark = shop ? marketMark(shop) : factionGlyph(factions[data.index]!);
  const address = shop ? 'High Market' : ward.name;
  const name = shop ? marketNames[shop] : ward.faction;
  const job = shop
    ? { armory: 'Quartermaster', black: 'Throwables dealer', convenience: 'Field supplier', tailor: 'Tailor' }[shop]
    : 'Faction envoy';
  return `<aside class="evScene">
  <div class="evPlace">${location} Sol Court <i></i> ${address}</div>
  <div class="evSpeaker"><div class="evLabel"><i></i>${job}</div><h1 id="envoyName">${text(data.name)}</h1>
  <button type="button" id="evTalk" title="Next line" aria-live="polite">${greeting(data, 0)}</button></div>
 </aside>
 <div class="evDesk"><div class="evInner"><header class="evBanner">
 <div class="evFlag">${mark}</div>
 <div class="evOffice"><div class="evLabel">Raum &nbsp; / &nbsp; ${shop ? 'High Market' : 'Recruitment'}</div><h2>${name}</h2><div id="evPledge"></div></div>
 <span class="evGhost" aria-hidden="true">${mark}</span></header>
 <div id="evBoard"></div>
 </div></div>
 <button id="evExit" type="button">${back} Leave</button><div id="evNotice" role="status"></div>`;
}

export function pledgeLabel(data: EnvoyMenu, board: RecruitBoard) {
  if (!data.localCrew) return 'Visiting commander';
  if (!board.pledge) return 'No faction pledged';
  return board.pledge === board.faction ? tick + ' Pledged' : 'Pledged to ' + board.pledge;
}

function tile(person: RecruitCandidate, index: number, active: boolean, pinned: boolean) {
  return `<button type="button" class="evTile" data-candidate="${index}" aria-label="${text(person.call)} · ${text(person.name)}${pinned ? ', pinned' : ''}" aria-pressed="${active}" tabindex="${active ? 0 : -1}">
 <canvas aria-hidden="true"></canvas>${pinned ? `<span class="evPinMark">${pin}</span>` : ''}<b>${text(person.call)}</b></button>`;
}

// Holds the second row's space, so the panel keeps its height from one applicant to the next.
const emptyRow = `<div class="evHold" aria-hidden="true">${icon('')}<span><small>&nbsp;</small><b>&nbsp;</b></span></div>`;

function detail(person: RecruitCandidate) {
  const props = [
    ['Birthplace', person.birthplace],
    ['Former trade', person.job],
    ['Personality', person.personality],
  ];
  const traits = person.traits
    .map((trait) => {
      const [kind, badge] = traitKind(trait.id);
      return `<div title="${text(trait.text)}">${icon(badge)}<span><small>${kind}</small><b>${text(trait.name)}</b></span></div>`;
    })
    .join('');
  return `<section class="evFile" aria-label="Selected applicant">
 <div class="evName"><h3>${text(person.call)}</h3><strong>${text(person.name)}</strong><button type="button" id="sfOpen" aria-haspopup="dialog">${idIcon} View ID</button></div>
 <p class="evQuote">“${text(person.quote)}”</p>
 <div class="evDetail">${props.map(([label, value]) => `<div><small>${label}</small><b>${text(value!)}</b></div>`).join('')}</div>
 <div class="evTraits">${traits}${person.traits.length < 3 ? emptyRow : ''}</div>
 </section>`;
}

function actions(board: RecruitBoard, person: RecruitCandidate, local: boolean) {
  if (!local) return '<p class="evWarning">Inspection only. Enlistment requires a local crew record.</p>';
  if (board.pledge === null)
    return `<p>${person.price} Credits per recruit.</p><button id="evJoin" class="evPrimary" type="button" aria-haspopup="dialog">Pledge to ${board.faction} ${chevron}</button>`;
  if (board.pledge !== board.faction)
    return `<p class="evWarning">Visit ${districts[factions.indexOf(board.pledge)]!.name} to recruit from ${board.pledge}.</p>`;
  const full = board.active >= board.berths;
  const free = board.offers + board.replacements;
  const short = !free && board.credits < person.price;
  const keep = board.pinned === person.id;
  const reason = full ? 'No open berths' : short ? 'Insufficient Credits' : '';
  return `<button type="button" id="evPin" aria-pressed="${keep}" title="Keep one applicant through rotation">${pin}${keep ? 'Unpin' : 'Pin'}</button>
 ${reason ? `<p class="evWarning">${reason}</p>` : ''}
 <button type="button" class="evPrimary" id="evHire" aria-haspopup="dialog" ${reason ? 'disabled' : ''}>${plus} Recruit <span>${free ? 'Free offer' : coin + person.price}</span></button>`;
}
export function applicants(data: EnvoyMenu, board: RecruitBoard, active: number) {
  const person = board.candidates[active];
  const seats = Array.from(
    { length: board.berths },
    (_seat, index) => `<i class="${index < board.active ? 'filled' : ''}"></i>`,
  ).join('');
  const member = board.returning;
  const berth = member
    ? `<button type="button" id="evMember" aria-label="View ${text(member.call)}’s Starfarer ID" aria-haspopup="dialog">${idIcon} ${text(member.call)}</button>`
    : `<div aria-hidden="true">${seats}</div>`;
  const manifest = data.localCrew
    ? `<div class="evManifest"><span>Berths</span>${berth}<b>${board.active} / ${board.berths}</b>
 <span class="evFunds">${coin}<b>${board.credits.toLocaleString('en-US')}</b> ${board.pledge ? 'Credits' : 'starting Credits'}</span></div>`
    : '';
  const tiles = board.candidates
    .map((candidate, index) => tile(candidate, index, index === active, board.pinned === candidate.id))
    .join('');
  return `${manifest}
 <section class="evCandidates" aria-label="Recruitment board">
 <div class="evRail"><h3>New recruits</h3><i></i><div title="At midnight UTC the two longest-waiting unpinned applicants leave and new recruits fill every opening.">${clock} Refresh <time></time></div></div>
 <div class="evStrip" role="group" aria-label="Applicants">${tiles}</div></section>
 ${person ? detail(person) : '<p>No applications available.</p>'}
 <div class="evActions">${person ? actions(board, person, data.localCrew) : ''}</div>
 ${person ? identityCard(person) : ''}`;
}

export function confirmation(board: RecruitBoard, person: RecruitCandidate) {
  const join = board.pledge === null;
  const pay = (mode: string, label: string, disabled = false) =>
    `<button type="button" data-pay="${mode}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  const name = districts[factions.indexOf(board.faction)]!.faction;
  const assignment = board.survivor
    ? text(board.survivor) + ' takes the first berth at no charge and receives standard faction gear.'
    : 'You choose who to hire after pledging.';
  return `<dialog class="evConfirm" aria-labelledby="evQuestion">
 <div class="evLabel">${name}</div>
 <h3 id="evQuestion">${join ? 'Pledge allegiance?' : 'Recruit ' + text(person.call) + '?'}</h3>
 <p>${join ? `This pledge is permanent. You can only recruit from the ${name}. ${assignment}` : `${text(person.name)} will take one berth aboard your vessel and receive standard field equipment.`}</p>
 <div class="evChoices"><button type="button" id="evCancel" autofocus>Cancel</button>
 ${
   join
     ? pay('pledge', 'Confirm pledge')
     : [
         board.replacements ? pay('replacement', 'Replacement · ' + board.replacements) : '',
         board.offers ? pay('offer', 'Free offer · ' + board.offers) : '',
         pay('credits', coin + person.price + ' Credits', person.price > board.credits),
       ].join('')
 }</div></dialog>`;
}
