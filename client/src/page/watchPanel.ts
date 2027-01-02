import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import { showcase } from './inspectionView.ts';
import { unionName } from '../platform/unionTags.ts';
// Watch contacts use the same cards as nearby commanders. Their actions stay out of account lookups.
import { FACTION_NAMES } from '../../../shared/armory.ts';
import type { Contact, Lead, Pilot, Watch } from '../../../shared/commanders.ts';
import { titleOf } from '../../../shared/crew/titles.ts';
import { COURT_PLACES, ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { SocialGroup, SocialView } from '../platform/social.ts';
import { bannerId, fabric, presence } from './commanderBanner.ts';
import { pilotName } from '../platform/pilotGlyph.ts';
import { plainText as text } from './starfarerCard.ts';

export function contactById(data: SocialView, id: string): Contact | undefined {
  if (!id.startsWith('ai:')) return;
  return data.watch?.contacts.find((row) => row.id === id.slice(3));
}

const waiting = (row: Contact) => row.bond !== 'blocked' && !row.muted && (row.invited || row.bond === 'request');
export const recruiting = (row: Contact) => row.bond !== 'blocked' && row.online && !!row.listing && !row.assigned;
export const watchRequests = (data: SocialView) =>
  data.account === 'named' && data.watch?.invites ? data.watch.contacts.filter(waiting).length : 0;

// A pilot's inspected profile is keyed by ID. A different commander may have the same callsign.
export function watchName(data: SocialView, row: Pilot, display = data.pilotDisplays?.[row.id]) {
  return pilotName(text(unionName(row.name, display?.union?.tag ?? '')));
}

function banner(data: SocialView, row: Pilot, detail: string, display?: CommanderDisplay) {
  const image = fabric(bannerId(row.glyph));
  return `${image}<span class="soIdentity"><strong>${watchName(data, row, display)}</strong><small>${text(detail)}</small></span>${presence(row.online)}`;
}

function roster(data: SocialView, row: Contact, detail: string) {
  const state = waiting(row) ? ' soWaits' : row.online ? '' : ' soOffline';
  return `<button class="soBanner${state}" type="button" data-player="ai:${text(row.id)}" aria-controls="soCard" aria-haspopup="dialog">${banner(data, row, detail)}</button>`;
}

function relation(row: Contact, lead?: Lead) {
  if (row.bond === 'blocked') return 'Blocked';
  if (row.bond === 'request') return 'Friend request';
  if (row.invited) return 'Deployment invitation';
  if (row.task === 'In the field') return row.task;
  if (row.assigned) return row.id === lead?.by ? 'Company leader' : 'Company member';
  if (row.auxiliary) return 'Union auxiliary';
  if (row.muted) return 'Muted';
  return row.online ? row.planet || 'Online' : 'Offline';
}

const heading = (title: string) => `<div class="soLocation"><b>${text(title)}</b></div>`;
type Option = [verb: string, label: string];
const button = ([verb, label]: Option, busy = false) =>
  `<button type="button" data-watch="${verb}"${busy ? ' disabled' : ''}><b>${text(label)}</b></button>`;

function settings(data: Watch, leads?: boolean): Option[] {
  const choices: Option[] = [
    ['invites', data.invites ? 'Commander requests · On' : 'Commander requests · Off'],
    ['radio', data.radio ? 'Radio · On' : 'Radio · Off'],
  ];
  if (data.leader) choices.unshift(['fill', data.fill ? 'Auto-fill · On' : 'Auto-fill · Off']);
  if (data.hosted && !data.deployed) choices.push(['standdown', 'Stop hosting']);
  else if (!leads && data.leader && !data.deployed && data.party.length) choices.push(['host', 'Host reinforcements']);
  if (!data.registered && data.union) choices.push(['leave', 'Leave Union']);
  return choices;
}

/** Global commands have no target. Every other command needs the current contact and the latest permission. */
function options(data: Watch, row: Contact): Option[] {
  if (row.bond === 'blocked') return [['unblock', 'Unblock']];
  const choices: Option[] = [];
  if (data.leader) {
    if (row.assigned) choices.push(['dismiss', 'Dismiss from squad']);
    else if (!data.deployed && (row.invited || (row.available ?? row.online)))
      choices.push(
        row.invited
          ? ['invite', 'Accept deployment']
          : row.listing
            ? ['answer', 'Answer listing']
            : ['invite', 'Invite to squad'],
      );
  }
  if (row.invited) choices.push(['pass', 'Decline deployment']);
  if (row.bond === 'request') choices.push(['friend', 'Accept friend request'], ['decline', 'Decline request']);
  else if (row.bond === 'none') choices.push(['friend', 'Add friend']);
  if (!data.registered && !data.union && row.union) choices.push(['enlist', 'Join ' + row.union]);
  if (!data.registered && data.union && row.bond === 'friend')
    choices.push(['auxiliary', row.auxiliary ? 'Release auxiliary' : 'Add Union auxiliary']);
  if (row.bond === 'friend') choices.push(['remove', 'Remove friend']);
  choices.push(['mute', row.muted ? 'Unmute' : 'Mute'], ['block', 'Block']);
  return choices;
}

export function watchOrder(data: SocialView, id: string, verb: string) {
  const watch = data.watch;
  if (!watch || data.account !== 'named') return;
  const row = contactById(data, id);
  if (id && !row) return;
  const choices = row ? options(watch, row) : settings(watch, data.leads);
  if (!choices.some(([key]) => key === verb)) return;
  return verb + ':' + (row?.id ?? '');
}

function present(data: SocialView, watch: Watch) {
  const people = data.game.filter((member) => member.vessel === undefined).length;
  const ships = new Set(data.game.flatMap((member) => (member.vessel ? [member.vessel] : []))).size + 1;
  const squad = (watch.deployed ?? watch.party).slice(0, Math.max(0, 4 - people));
  const here =
    data.place === 'space'
      ? watch.court.slice(0, Math.max(0, COURT_PLACES - people))
      : data.place === 'orbit'
        ? [...squad, ...watch.orbit.slice(0, Math.max(0, ORBIT_PLACES - ships))]
        : squad;
  const rows = new Map(watch.contacts.map((row) => [row.id, row]));
  const seen = new Set<string>();
  const list = (data.localPilots ?? here.map((pilot) => pilot.id)).flatMap((id) => {
    const row = rows.get(id);
    if (!row || row.bond === 'blocked' || seen.has(id)) return [];
    seen.add(id);
    return [roster(data, row, titleOf(row.title)?.name || row.vessel)];
  });
  return list.join('');
}

export function watchList(data: SocialView, key: SocialGroup) {
  const watch = data.watch;
  if (!watch) return '';
  if (key === 'game') return present(data, watch);
  const named = data.account === 'named';
  if (key === 'friends') {
    if (!named) return '';
    const contacts = watch.contacts
      .filter(
        (row) =>
          row.bond !== 'none' ||
          row.invited ||
          row.assigned ||
          row.muted ||
          row.auxiliary ||
          row.shared > 0 ||
          row.agreed ||
          row.task === 'In the field',
      )
      .sort((a, b) => Number(waiting(b)) - Number(waiting(a)) || Number(b.assigned) - Number(a.assigned));
    const controls = settings(watch, data.leads).map((choice) => button(choice));
    const hint = watch.deployed
      ? 'In the field. Changes to the squad apply on the next flight.'
      : watch.hosted
        ? 'Hosting. Invite a player before launch. They can join your squad in the field with borrowed kit and no pay.'
        : watch.leader
          ? 'Host before launch to allow late arrivals.'
          : 'The leader manages squad assignments.';
    return (
      `${heading('Contacts')}<div class="soBoard"><div class="soMore">${controls.join('')}</div><p>${hint}</p><p role="status" data-watch-status></p></div>` +
      contacts.map((row) => roster(data, row, relation(row, watch.lead))).join('')
    );
  }
  const offers = watch.contacts.filter(recruiting).map((row) => roster(data, row, row.listing));
  const units = watch.contacts.filter((row) => row.bond !== 'blocked' && (row.union === watch.union || row.auxiliary));
  const union = watch.union
    ? heading(watch.union) +
      units.map((row) => roster(data, row, row.auxiliary ? 'Auxiliary' : relation(row, watch.lead))).join('')
    : `${heading('Unions')}<div class="soBoard"><p>${watch.registered ? 'Use the Union hall to join or found a Union.' : named ? 'Select a commander to join their Union.' : 'Name your account in Settings to join.'}</p></div>`;
  return offers.join('') + union;
}

export function watchDetails(
  data: SocialView,
  row: Contact,
  connected: boolean,
  busy: boolean,
  message: string,
  control: string,
  inspecting: boolean,
  display?: CommanderDisplay,
) {
  const watch = data.watch!;
  const call = banner(data, row, titleOf(row.title)?.name || row.vessel, display);
  const signedIn = connected && data.account === 'named';
  const controls = signedIn
    ? options(watch, row)
        .map((item) => button(item, busy))
        .join('')
    : '';
  const service = [
    FACTION_NAMES[row.pledge] + ' · Level ' + row.level,
    row.planet,
    display ? '' : row.union,
    row.sorties + ' sorties · ' + row.wins + ' wins' + (signedIn ? ' · ' + row.shared + ' together' : ''),
    !signedIn || !row.assigned
      ? row.listing
      : row.id === watch.lead?.by
        ? 'Leads your squad'
        : 'Assigned to your squad',
  ];
  const report = service
    .filter(Boolean)
    .map((line) => `<span>${text(line)}</span>`)
    .join('');
  const notice = signedIn ? message : 'Name your account in Settings to interact.';
  const profile = `<div class="soRecord"><b>Service record</b>${report}</div>`;
  return `<div class="soBanner soHero">${call}</div>
    ${control}
    ${inspecting && display && row.bond !== 'blocked' ? showcase(display, row.union, true) : ''}
    ${row.bond === 'blocked' ? '<p class="soStatus">Blocked</p>' : inspecting ? profile : ''}
    ${
      inspecting
        ? ''
        : `<p class="soStatus" role="status">${text(busy ? 'Working…' : notice)}</p>
    <div class="soMore">${controls}</div>`
    }`;
}
