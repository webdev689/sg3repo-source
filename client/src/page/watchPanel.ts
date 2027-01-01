import { unionName } from '../platform/unionTags.ts';
// AI commanders share the Social and Relay surfaces. Their IDs and actions stay out of account lookups.
import { describePlanRule } from '../../../shared/commandPlan.ts';
import { FACTION_NAMES } from '../../../shared/armory.ts';
import {
  describeDrill,
  describePlan,
  describeTactics,
  type Contact,
  type Lead,
  type Pilot,
  type Watch,
} from '../../../shared/commanders.ts';
import { presets } from '../../../shared/crew/marketBanners.ts';
import { COURT_PLACES, ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { SocialGroup, SocialView } from '../platform/social.ts';
import { fabric } from './commanderBanner.ts';
import { channelNames } from './chatBook.ts';
import { plainText as text } from './starfarerCard.ts';

export function contactById(data: SocialView, id: string): Contact | undefined {
  if (!id.startsWith('ai:')) return;
  return data.watch?.contacts.find((row) => row.id === id.slice(3));
}

const waiting = (row: Contact) => row.bond !== 'blocked' && !row.muted && (row.invited || row.bond === 'request');
export const watchRequests = (data: SocialView) =>
  data.account === 'named' && data.watch?.invites ? data.watch.contacts.filter(waiting).length : 0;

function banner(row: Pilot, detail: string) {
  const image = fabric(Math.abs(row.seed) % presets.length);
  return `${image}<span class="soIdentity"><strong>${text(unionName(row.name))}</strong><small>${text(detail)}</small></span><b class="soMe">AI</b>`;
}

function roster(row: Contact, detail: string) {
  const state = waiting(row) ? ' soWaits' : row.online ? '' : ' soOffline';
  return `<button class="soBanner${state}" type="button" data-player="ai:${text(row.id)}" aria-controls="soCard" aria-haspopup="dialog">${banner(row, detail)}</button>`;
}

function relation(row: Contact, lead?: Lead) {
  if (row.bond === 'blocked') return 'Blocked';
  if (row.bond === 'request') return 'Friend request';
  if (row.invited) return 'Deployment invitation';
  if (row.task === 'In the field') return row.task;
  if (row.assigned) return (row.id === lead?.by ? 'Leading · ' : 'Assigned · ') + row.role;
  if (row.auxiliary) return 'Union auxiliary';
  if (row.muted) return 'Muted';
  if (row.shared) return row.shared + ' together · ' + (row.online ? row.task : 'Off duty');
  return row.online ? row.task : 'Off duty';
}

const heading = (title: string) => `<div class="soLocation"><b>${text(title)}</b></div>`;
type Option = [verb: string, label: string];
const button = ([verb, label]: Option, busy = false) =>
  `<button type="button" data-watch="${verb}"${busy ? ' disabled' : ''}><b>${text(label)}</b></button>`;

function settings(data: Watch, leads?: boolean): Option[] {
  const choices: Option[] = [
    ['invites', data.invites ? 'AI requests · On' : 'AI requests · Off'],
    ['radio', data.radio ? 'AI radio · On' : 'AI radio · Off'],
  ];
  if (data.leader) choices.unshift(['fill', data.fill ? 'Auto-fill · On' : 'Auto-fill · Off']);
  if (data.hosted && !data.deployed) choices.push(['standdown', 'Stop hosting']);
  else if (!leads && data.leader && !data.deployed && data.party.length) choices.push(['host', 'Host reinforcements']);
  if (!data.registered && data.union) choices.push(['leave', 'Leave AI Union']);
  return choices;
}

/** Global commands have no target. Every other command needs the current contact and the latest permission. */
function options(data: Watch, row: Contact): Option[] {
  if (row.bond === 'blocked') return [['unblock', 'Unblock commander']];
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
  else if (row.bond === 'none') choices.push(['friend', 'Add AI friend']);
  if (row.online && !row.muted)
    choices.push(
      ['hail', 'Check in'],
      ['plan', 'Ask about orders'],
      ['recall', (row.connection?.episodes.length ?? 0) > 1 ? 'Recall another run' : 'Recall a mission'],
    );
  if (!data.registered && !data.union && row.union) choices.push(['enlist', 'Join ' + row.union]);
  if (!data.registered && data.union && row.bond === 'friend')
    choices.push(['auxiliary', row.auxiliary ? 'Release auxiliary' : 'Add Union auxiliary']);
  if (row.bond === 'friend') choices.push(['remove', 'Remove AI friend']);
  choices.push(['mute', row.muted ? 'Unmute' : 'Mute'], ['block', 'Block commander']);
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
    const caption = data.place === 'orbit' && !row.assigned ? row.vessel : row.task;
    return [roster(row, row.role + ' · ' + caption)];
  });
  return list.length ? heading('AI commanders · ' + list.length) + list.join('') : '';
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
          row.connection?.promise ||
          row.task === 'In the field',
      )
      .sort((a, b) => Number(waiting(b)) - Number(waiting(a)) || Number(b.assigned) - Number(a.assigned));
    const controls = settings(watch, data.leads).map((choice) => button(choice));
    const status = watch.note ? `<p>${text(watch.note)}</p>` : '';
    const hint = watch.deployed
      ? 'In the field. Changes to the squad apply on the next flight.'
      : watch.hosted
        ? 'Hosting. Invite a player before launch. They can join an AI in the field with borrowed kit and no pay.'
        : watch.leader
          ? 'Players and selected crew take priority. Host before launch to allow late arrivals.'
          : 'The leader manages AI assignments.';
    return (
      `${heading('AI contacts')}<div class="soBoard"><div class="soMore">${controls.join('')}</div><p>${hint}</p>${status}<p role="status" data-watch-status></p></div>` +
      contacts.map((row) => roster(row, relation(row, watch.lead))).join('')
    );
  }
  const active = watch.contacts.filter((row) => row.bond !== 'blocked');
  const postings = active.filter((row) => row.online && row.listing && !row.assigned);
  const offers = postings.map((row) => roster(row, row.wing + ' · ' + row.listing));
  const units = active.filter((row) => row.union === watch.union || row.auxiliary);
  const union = watch.union
    ? heading(watch.union + (watch.registered ? ' · Union' : ' · AI Union')) +
      units.map((row) => roster(row, row.auxiliary ? 'Auxiliary' : relation(row, watch.lead))).join('')
    : `${heading('AI Unions')}<div class="soBoard"><p>${named ? 'Select a commander to join their Union.' : 'Name your account in Settings to join.'}</p></div>`;
  const empty = '<div class="soBoard"><p>No AI wings recruiting.</p></div>';
  return heading('AI departures') + (offers.join('') || empty) + union;
}

function historyOf(row: Contact, connected: boolean) {
  const mind = row.mind;
  const bond = connected ? row.connection : undefined;
  const field = mind?.field;
  const crew = mind?.campaign;
  const profile = mind
    ? [
        mind.mood + ' · ' + mind.goal,
        mind.friend && 'Wingmate · ' + mind.friend,
        mind.rival && 'Rival · ' + mind.rival,
        !row.muted && mind.memory,
      ]
    : [];
  const stories = bond && bond.episodes.filter((note) => note !== row.memory).slice(0, 2);
  const shared = bond
    ? [
        row.shared && 'Trust ' + bond.trust + ' · Respect ' + bond.respect + ' · Resentment ' + bond.resentment,
        bond.promise && describePlan(bond.promise) + '. ' + (bond.outcome ?? 'Agreed for our next run.'),
        bond.lesson,
        row.memory,
        ...(stories || []),
      ]
    : connected
      ? [row.memory]
      : [];
  const section = (label: string, lines: (string | undefined | false | number)[]) => {
    const body = lines
      .filter(Boolean)
      .map((line) => `<span>${text(String(line))}</span>`)
      .join('');
    return body ? `<div class="soRecord"><b>${text(label)}</b>${body}</div>` : '';
  };
  const next = bond && row.approach;
  if (connected && row.reference && !row.muted)
    shared.push(
      row.reference === 'endorsed'
        ? 'A wingmate vouched for you.'
        : 'Their wing has reservations about flying with you.',
    );
  const orders = field
    ? section('Field tactics', [
        describeTactics(field) + ' · ' + field.reason,
        field.plan && 'Field discovery · ' + describePlanRule(field.plan),
        field.backup && 'Alternative · ' + describePlanRule(field.backup),
        field.reserve && 'Alternative · ' + describePlanRule(field.reserve),
        field.drill && 'Field drill · ' + describeDrill(field.drill),
        row.assigned && !row.muted && 'Private Company chat · Try “When pinned, flank.” or “What have you learned?”',
        row.assigned && !row.muted && 'Ask “What have you discovered?” or “How sure are you?”',
        field.veteran && 'Veteran · ' + field.veteran,
        field.landmark,
        next && 'With you · ' + describeTactics(next, true),
      ])
    : '';
  const career = crew
    ? section('Campaign', [
        [crew.standing, crew.strategy, crew.economy].filter(Boolean).join(' · '),
        crew.rationale,
        crew.mentor && 'Mentor · ' + crew.mentor,
        crew.protege && 'Trainee · ' + crew.protege,
        crew.neighbors?.length && 'Flying with ' + crew.neighbors.join(', '),
        !row.muted && crew.history?.[0],
      ])
    : '';
  return section('Disposition', profile) + section('Between you', shared) + orders + career;
}

function channelFor(data: SocialView, row: Contact) {
  const watch = data.watch!;
  if (!watch.radio || !row.online || row.muted || row.bond === 'blocked') return;
  const present = (pilot: Pilot) => pilot.id === row.id;
  if ((watch.deployed ?? watch.party).some(present)) return channelNames.company;
  if (data.localPilots && !data.localPilots.includes(row.id)) return;
  if (data.place === 'space' && watch.court.some(present)) return channelNames.court;
  if (data.place === 'orbit' && watch.orbit.some(present)) return channelNames.orbit;
  return undefined;
}

export function watchDetails(data: SocialView, row: Contact, connected: boolean, busy: boolean, message: string) {
  const watch = data.watch!;
  const call = banner(row, row.role + ' · ' + row.trait);
  const signedIn = connected && data.account === 'named';
  const controls = signedIn
    ? options(watch, row)
        .map((item) => button(item, busy))
        .join('')
    : '';
  const service = [
    FACTION_NAMES[row.pledge] + ' · Level ' + row.level,
    row.vessel + ' · ' + row.planet,
    row.wing + (row.union ? ' · ' + row.union : ''),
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
  const channel = channelFor(data, row);
  const hint =
    channel === channelNames.company &&
    !watch.deployed &&
    watch.leader &&
    !watch.hosted &&
    !data.leads &&
    !data.friends.some((player) => player.company) &&
    watch.party.length < 3
      ? 'In Company chat with only AI, try “@' + row.name + ' bring a medic”. Confirm with “yes” to invite them.'
      : channel
        ? 'In ' + channel + ' chat, try “@' + row.name + ' what are your goals?” Then ask “Why?”'
        : '';
  const notice = signedIn ? message || hint : 'Name your account in Settings to interact.';
  const radio =
    signedIn && row.line && !row.muted
      ? `<div class="soRecord"><b>AI radio</b><span>${text(row.line)}</span></div>`
      : '';
  const profile = `<div class="soRecord"><b>${text(row.online ? row.task : 'Off duty')}</b>${report}</div>${radio}${historyOf(row, signedIn)}`;
  return `<div class="soBanner soHero">${call}</div>
    ${row.bond === 'blocked' ? '<p class="soStatus">Blocked</p>' : profile}
    <p class="soStatus" role="status">${text(busy ? 'Working…' : notice)}</p>
    <div class="soMore">${controls}</div>`;
}
