// Personal history comes from the campaign. The roster supplies only settled command records.
import type { EvidenceBook } from './evidenceBook.ts';
import { evidenceButton, evidenceDialog } from './evidenceCard.ts';
import type { CommanderProgress } from '../../../shared/crew/commanderCareer.ts';
import { commanderExperience } from './commanderProgress.ts';
import { titleCaption, type TitleList } from './titleBand.ts';
import { titlesButton, titlesDialog } from './titlesCard.ts';
import { collection, type BannerBook } from './commanderBanner.ts';
import { dressingRoom } from './commanderWardrobe.ts';
import { commandFunds, type CommandRecord, type CommandReport } from '../../../shared/crew/commandRecord.ts';
import { resourceButton, resourceGuide } from './resourceGuide.ts';
import type { Look, Paused, Prefs } from '../platform/messages.ts';
import { style } from '../../../shared/crew/look.ts';
import type { Wardrobe } from '../platform/wardrobe.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import { historyList, memoryOf, originList, recordActions } from './menuText.ts';
import { currencies, lootIcon, lootName, type CommandBank } from '../platform/loot.ts';
import { mark } from './weaponInspection.ts';
import { commanderPreview, line, symbol } from './pauseInventory.ts';
import { factionGlyph } from './starfarerArt.ts';
import { idIcon, inspectionTitle, plainText as text } from './starfarerCard.ts';
import { DEFAULT_VESSEL } from '../platform/vesselName.ts';

export interface CommandView {
  record: CommandRecord | null;
  profile: {
    bank?: CommandBank;
    look?: Look;
    wardrobe?: Wardrobe;
    origin: number;
    path: number;
    pledge?: RecruitFaction;
  } | null;
  banner?: BannerBook;
  archive?: EvidenceBook;
  titles?: TitleList;
  progress?: CommanderProgress;
  canDress?: boolean;
  /** False while the accounts have not said the commander's crew, which has their Credits. */
  crewSaid?: boolean;
}

const count = (value: number) => value.toLocaleString('en-US');

// A shelter in the commander's background never grants a faction. Legacy
// commanders can still have a verified roster without a campaign pledge.
function allegiance(faction: string | null | undefined) {
  if (faction === undefined) return 'Unrecorded';
  return districts[factions.findIndex((name) => name === faction)]?.faction ?? 'Unpledged';
}

function face({ profile }: CommandView) {
  return profile?.look ? '<canvas data-command-face aria-label="Commander portrait"></canvas>' : symbol(2);
}

function banner(title: string, label: string, faction: string | null) {
  const row = factions.findIndex((name) => name === faction);
  return `<div class="ccBanner" style="--sky:${row < 0 ? 0 : ((row + 1) * 100) / 9}%">
    <div class="ccMark">${faction ? factionGlyph(faction) : symbol(2)}</div>
    <div><small>${label}</small><h2>${text(title)}</h2></div></div>`;
}

function heading(view: CommandView, anonymous = false) {
  const profile = view.profile;
  return `<article class="pPane pCard ccProfile">
   <div class="sfHero"><div class="pHead"><span class="ccMini">${face(view)}</span>
   <div><h4>${titleCaption(view.titles?.current)}</h4><h2 data-alias></h2></div>${symbol(2)}</div>
   ${profile ? commanderExperience(view.progress) : ''}</div>
   ${commanderPreview(!profile, anonymous)}
   <div class="sfOrigin"><div><small>Family origin</small><b>${profile ? (originList[profile.origin] ?? 'Unknown') : 'Unknown'}</b></div>
   ${profile ? `<div class="ccActions">${titlesButton(view.titles)}<button id="ccOpen" aria-haspopup="dialog" aria-controls="ccCard" type="button">${idIcon} View ID</button></div>` : ''}</div>
   </article>`;
}

const metric = (name: string, amount: number) => `<div><small>${name}</small><b>${count(amount)}</b></div>`;

function result(entry: CommandReport) {
  const state = entry.success ? 'Success' : entry.primary ? 'Partial' : 'Failed';
  return `<span class="ccResult ${state.toLowerCase()}">${state}</span>`;
}

/** A balance, or a dash for one that is not known. */
export const balance = (amount: number | null): string =>
  amount === null ? '<span aria-label="Unavailable">—</span>' : count(amount);

function balances(record: CommandRecord | null, bank?: CommandBank, crewSaid = true) {
  const held = commandFunds(record, bank, crewSaid);
  return `<span class="ccFunds">${currencies
    .map((kind) => {
      const item = { kind, tier: 0 };
      return `<span>${lootIcon(item)} ${lootName(item)} <b>${balance(held[kind])}</b></span>`;
    })
    .join('')}<span data-writs hidden></span></span>`;
}

function overview(data: CommandRecord, bank?: CommandBank, pledge?: RecruitFaction, archive?: EvidenceBook) {
  const { reports, active, berths } = data;
  const faction = pledge ?? data.faction;
  const current = reports[0];
  const roster = `<div class="ccBerths sfHero"><div><small>Starfarer roster</small><b>${active} / ${berths}</b></div>
    <div class="sfProgress" role="meter" aria-label="Starfarer roster slots used" aria-valuemin="0" aria-valuemax="${berths}" aria-valuenow="${active}">${Array.from({ length: berths }, (_slot, index) => (index < active ? '<i class="filled"></i>' : '<i></i>')).join('')}</div></div>`;
  return `${line('Command record', balances(data, bank) + resourceButton)}
    <div class="ccPlate">${banner(allegiance(faction), 'Allegiance', faction)}
    <div class="ccMetrics">${metric('Missions', data.missions)}${metric('Victories', data.wins)}${metric('Squad kills', data.kills)}${metric('Rescues', data.rescues)}</div>
    ${roster}</div>
    ${line('Latest mission', evidenceButton(archive))}
    <div class="ccLatest">${
      current
        ? `<div><div><h3>${text(current.place)}</h3>${result(current)}</div><p>${text(current.objective)}</p></div>
    <button type="button" id="ccLogOpen" aria-haspopup="dialog" aria-controls="ccLogCard">${mark('chart')} Reports</button>`
        : '<p>No completed missions.</p>'
    }</div>`;
}

// Hosted campaigns may have a personal file without an attached local crew. Only show fields the room supplied.
function campaign(run: Paused, { profile, crewSaid, archive }: CommandView, bank?: CommandBank) {
  const context = pauseContext(run);
  const location =
    context === 'city'
      ? (run.frigate?.name ?? 'Sol Court')
      : context === 'vessel'
        ? (run.vesselName ?? DEFAULT_VESSEL)
        : 'Raum';
  const checkpoint = recordActions[run.save] ?? location;
  return `${line('Campaign record', (bank ? balances(null, bank, crewSaid) : '') + (profile ? resourceButton : ''))}
    <div class="ccPlate">${banner(location, profile?.pledge ? allegiance(profile.pledge) : 'Location', profile?.pledge ?? null)}
    <div class="ccMission"><div><small>Checkpoint</small><h3>${text(checkpoint)}</h3></div></div></div>
    ${line('Personal history', evidenceButton(archive))}
    <div class="ccLatest"><p>${profile ? memoryOf(profile) : run.anonymous ? 'Meet your commander aboard the ship.' : 'Recover your field record.'}</p></div>`;
}

export function commanderPanel(view: CommandView, run: Paused) {
  const bank = run.haul?.bank ?? run.commandBank;
  const body = view.record
    ? overview(view.record, bank, view.profile?.pledge, view.archive)
    : campaign(run, view, bank);
  return heading(view, run.anonymous) + `<article class="pPane ccSummary">${body}</article>`;
}

function reportCard(entry: CommandReport, number: number) {
  const row = (call: string, status: string, kills: string, rescues: string) =>
    `<div class="ccUnit"><b>${call}</b><span>${status}</span><span>${kills}</span><span>${rescues}</span></div>`;
  return `<article class="ccReport">
   <div class="ccEvent"><small>#${String(number).padStart(2, '0')}</small><h3>${text(entry.place)}</h3>${result(entry)}</div>
   <p>${text(entry.objective)}</p>
   ${row('Callsign', 'Status', 'Kills', 'Rescues')}
   ${entry.results.map((member) => row(text(member.call), text(member.status), count(member.kills), count(member.rescues))).join('')}
   <div class="ccPay">+${count(entry.credits)} Credits</div>
  </article>`;
}

export function commanderDialogs(view: CommandView, run: Paused, prefs: Prefs) {
  const { profile, record } = view;
  const faction = profile?.pledge ?? record?.faction;
  const list = record?.reports ?? [];
  const flown = record?.missions ?? 0;
  // A look on its own says only what is worn.
  const worn = style(profile?.look);
  const wardrobe = profile?.wardrobe ?? { outfit: [worn.outfit], headset: [...new Set([0, worn.headset])] };
  const identity = profile
    ? `<dialog id="ccCard" aria-labelledby="ccTitle"${profile.look ? ' class="ccPersonal"' : ''}>
   ${inspectionTitle('cc', 'Commander ID', idIcon)}
   <div class="ccCredential"><div class="sfPaper">
    <div class="sfSeal">${faction ? factionGlyph(faction) : symbol(2)}
     <div><small>Allegiance</small><strong>${allegiance(faction)}</strong></div></div>
    <div class="sfIdentity"><div class="ccPhoto">${face(view)}</div>
    <div class="sfName"><small>${titleCaption(view.titles?.current)}</small><h2 data-alias></h2></div></div>
    ${commanderExperience(view.progress, true)}
    <div class="sfInfo"><div><small>Family origin</small><b>${originList[profile.origin] ?? 'Unknown'}</b></div>
    <div><small>Shelter or faith</small><b>${historyList[profile.path] ?? 'Unknown'}</b></div></div>
    <blockquote>${memoryOf(profile)}</blockquote>
   </div>${profile.look ? dressingRoom(profile.look, !!view.canDress, wardrobe, view.titles) : ''}</div>${collection(view.banner)}</dialog>`
    : '';
  const log = list.length
    ? `<dialog id="ccLogCard" aria-labelledby="ccLogTitle">
   ${inspectionTitle('ccLog', 'Mission reports', mark('chart'))}
   <div class="ccArchive">${list.map((entry, i) => reportCard(entry, flown - i)).join('')}</div></dialog>`
    : '';
  // The ID opens the titles over itself. Before it here, they are the open card that a pad's buttons find first.
  return (
    (profile ? titlesDialog(view.titles) : '') +
    identity +
    log +
    evidenceDialog(view.archive) +
    (profile || record ? resourceGuide(view, run, prefs, balance) : '')
  );
}
