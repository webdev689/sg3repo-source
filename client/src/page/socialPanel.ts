import { inspected, showcase } from './inspectionView.ts';
import { unionName } from '../platform/unionTags.ts';
// Commander ID and every account banner share the original Pause v2 art.
import { contactById, watchDetails, watchList, watchName } from './watchPanel.ts';
import { departureBoard, newNotice, publicCard } from './departureBoard.ts';
import { titleOf } from '../../../shared/crew/titles.ts';
import { ribbon, type TitleList } from './titleBand.ts';
import { fabric, presence, bannerId, bannerChoice, type BannerBook } from './commanderBanner.ts';
import { crest } from './menuText.ts';
import { line, symbol } from './pauseInventory.ts';
import { idIcon, inspectionTitle, plainText as text } from './starfarerCard.ts';
import {
  canInspect,
  canReadService,
  companySeat,
  socialActions,
  socialGroups,
  socialMore,
  socialOptions,
  playerById,
  socialView,
  type SocialSnapshot,
  type SocialAction,
  type SocialGroup,
  type SocialView,
  type SocialPlayer,
} from '../platform/social.ts';

// The host's last snapshot can predate a local change, including clearing
// a title. Use the same Commander selection in every row for this account.
export function equippedRoster(entry: SocialSnapshot, banner?: BannerBook, titles?: TitleList): SocialView {
  const view = socialView(entry);
  const own = (player: SocialPlayer) => {
    if (player.id !== view.selfId) return player;
    return {
      ...player,
      ...(banner && { glyph: bannerChoice(banner) }),
      ...(titles && { title: titleOf(titles.current)?.name ?? '' }),
    };
  };
  view.game = view.game.map(own);
  // Rows supplied by the friends service carry the username and relationship. Match by account
  // to show the same verified glyph as in Game, without replacing that username with a callsign.
  const present = new Map(view.game.map(({ id, glyph }) => [id, glyph]));
  const dressed = (player: SocialPlayer) => {
    const glyph = present.get(player.id);
    return player.online && glyph !== undefined ? { ...player, glyph } : player;
  };
  view.friends = view.friends.map(dressed);
  if (view.union) view.union = view.union.map((player) => dressed(own(player)));
  return view;
}

const labels = { game: 'Game', friends: 'Friends', union: 'Union' };
const locations = { mission: 'Co-op squad', space: 'Social space', orbit: 'Orbit' };
/** Each action as its button names it, and what is said once it is done. */
const actions: Readonly<Record<SocialAction, readonly [label: string, done: string]>> = {
  watch: ['Commander', ''],
  post: ['Post', 'Updated.'],
  interest: ['Interested', 'Interest sent.'],
  retract: ['Withdraw interest', 'Interest withdrawn.'],
  inspect: ['Inspect', ''],
  request: ['Add friend', 'Friend request sent.'],
  invite: ['Invite to Company', 'Company invitation sent.'],
  join: ['Join game', ''],
  accept: ['Join their Company', 'You joined their Company.'],
  decline: ['Decline invitation', 'Invitation declined.'],
  unfriend: ['Remove friend', 'Removed from your friends.'],
  leave: ['Leave Company', 'You left the Company.'],
  remove: ['Remove from Company', 'Removed from your Company.'],
  lead: ['Make them leader', 'They lead the Company now.'],
  block: ['Block', 'Blocked.'],
  unblock: ['Unblock', 'Unblocked.'],
};
const icons = { request: 10, invite: 1, accept: 1, join: 12 };

/** An action's words for one player: a request that waits is accepted, declined or canceled rather than sent. */
export function actionWords(person: SocialPlayer | undefined, action: SocialAction): readonly [string, string] {
  if (action === 'request' && person?.asking) return ['Accept friend request', 'You are friends now.'];
  if (action === 'unfriend' && person?.asking) return ['Decline friend request', 'Friend request declined.'];
  if (action === 'unfriend' && person?.requested) return ['Cancel friend request', 'Friend request canceled.'];
  return actions[action];
}

/** Outside the list, which is written afresh as players come and go, so a name half typed is kept. */
const addForm = `<form class="soAdd" autocomplete="off" hidden><label class="sr" for="soName">Username</label><input type="text" id="soName" maxlength="20" placeholder="Add by username" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-describedby="soAdded"><button type="submit">Add friend</button><p id="soAdded" class="soStatus" role="status"></p></form>`;

export function socialPanel() {
  return socialGroups
    .map(
      (key) =>
        `<article data-group="${key}" class="soColumn" aria-labelledby="so-${key}"><div class="soHeading"></div>${key === 'friends' ? addForm : ''}<div class="soList"></div>${key === 'union' ? '<button type="button" class="foAction" id="unionOpen" aria-haspopup="dialog">Union hall</button>' : ''}</article>`,
    )
    .join('');
}
export function socialDialog() {
  return `<dialog id="soCard" aria-labelledby="soTitle">${inspectionTitle('so', 'Player details', symbol(10))}<div id="soBody"></div></dialog>`;
}

export function groupHeading(data: SocialView, key: SocialGroup, finder = false) {
  if (
    key === 'union' &&
    (data.place === 'space' || (data.place === 'orbit' && data.departures !== undefined)) &&
    !data.union
  )
    return line(
      finder ? '<span id="so-union">Listings</span>' : '<span id="so-union">Group Finder</span>',
      data.place === 'orbit' ? '<span>Orbit</span>' : '<span>Sol Court</span>',
    );
  const players = data[key];
  const met = key === 'friends' && data.account === 'named' ? data.watch?.contacts : undefined;
  const counted = [
    ...(players?.filter((member) => member.friend !== false) ?? []),
    ...(met?.filter((row) => row.bond === 'friend') ?? []),
  ];
  const total = counted.length;
  const online = counted.filter((member) => member.online).length;
  const count =
    key === 'game' ? `${total} ${total === 1 ? 'player' : 'players'}` : players ? `${online} / ${total} online` : '';
  const heading =
    key === 'game' ? text(data.location || locations[data.place]) : key === 'friends' ? 'Friends' : 'Union';
  const caption = key === 'game' ? locations[data.place] : key === 'friends' ? 'Friend list' : 'Union members';
  return `${line(`<span id="so-${key}">${labels[key]}</span>`, count ? `<span>${count}</span>` : '')}
 ${key === 'game' ? `<div class="soLocation">${symbol(12)}<b>${heading}</b><small>${caption}</small></div>` : ''}`;
}

/** What stands between the player and `person`, where that says more than where they are. */
function tieOf(person: SocialPlayer, place: string) {
  const tie = person.inviting
    ? 'Invites you to their Company'
    : person.asking
      ? 'Wants to be friends'
      : person.blocked
        ? 'Blocked'
        : person.friend === false && person.requested
          ? 'Request sent'
          : '';
  return person.company ? `Company · ${tie || place}` : tie;
}

const companyClass = (person: SocialPlayer) => (person.company ? ' soCompany' : '');

function banner(person: SocialPlayer, data: SocialView, showTitle: boolean) {
  const own = person.id === data.selfId;
  const glyph = bannerId(person.glyph);
  const role = person.title && person.title !== 'No title' ? person.title : '';
  const location = !person.online
    ? 'Offline'
    : person.location || (data.game.some((member) => member.id === person.id) ? data.location : 'Online');
  const sub = showTitle ? role || person.vessel : tieOf(person, location) || location;
  // The Friends column shows usernames. A matching callsign belongs to a potentially different account.
  const tag = person.tag ?? (data.friends.includes(person) ? '' : undefined);
  return `${fabric(glyph)}<span class="soIdentity"><strong>${text(unionName(person.name, tag))}</strong>${sub ? `<small${showTitle ? ribbon(role) : ''}>${text(sub)}</small>` : ''}</span>
 ${own ? '<b class="soMe">You</b>' : knownAway(person) || person.online ? presence(person.online) : ''}`;
}

/** Offline, as the accounts say only of friends and the Company: whether anyone else plays is not told. */
const knownAway = (person: SocialPlayer) => !person.online && (person.friend !== false || !!person.company);

export function groupList(data: SocialView, key: SocialGroup, draft = newNotice()) {
  const extra = watchList(data, key);
  if (
    key === 'union' &&
    (data.place === 'space' || (data.place === 'orbit' && data.departures !== undefined)) &&
    !data.union
  )
    return departureBoard(data, draft) + extra;
  const players = data[key];
  if (!players?.length && extra) return extra;
  if (players === undefined)
    return `<div class="soDeferred"><div>${crest}</div><h3>Union registry</h3><p>View your roster, invitations and open Unions in the hall.</p></div>`;
  if (!players.length)
    return `<div class="soEmpty">${symbol(key === 'game' ? 12 : 1)}<p>${key === 'game' ? 'No other players here.' : key === 'friends' ? noFriends(data) : 'No Union members.'}</p></div>`;
  const accounts = players
    .map((person) => {
      const own = person.id === data.selfId;
      const contents = banner(person, data, key === 'game');
      const waits = person.asking || person.inviting ? ' soWaits' : '';
      const away = !person.online && (!waits || person.company) ? ' soOffline' : '';
      const cls = 'soBanner' + companyClass(person) + waits + away;
      const badge = key === 'game' && person.company ? '<b class="soMe">Company</b>' : '';
      if (own && !companySeat(data)) return `<div class="${cls} soOwn" data-self>${contents}</div>`;
      return `<button type="button" class="${cls}${own ? ' soOwn' : ''}"${own ? ' data-self' : ''} data-player="${text(person.id)}" aria-controls="soCard" aria-haspopup="dialog">${contents}${badge}</button>`;
    })
    .join('');
  return accounts + extra;
}

const noFriends = (data: SocialView) =>
  data.account === 'guest'
    ? 'Name your account in Settings to add friends.'
    : data.account
      ? 'Add a friend by username, or select a player banner.'
      : 'Select a player banner to add a friend.';

// Inspect changes only the contents of the existing dialog. Human service
// records use the nearby account lookup. A contact stays on the local watch.
function profileButton(open: boolean, busy: boolean) {
  return `<div class="soButtons"><button type="button" data-profile aria-expanded="${open}"${busy ? ' disabled' : ''}>${idIcon}<b>${open ? 'Back to actions' : actions.inspect[0]}</b><i></i></button></div>`;
}
function companyControls(data: SocialView, active: boolean, busy: boolean, message: string) {
  if (!active || !socialMore(data, data.selfId).includes('leave')) {
    const reason = !active
      ? 'Connection unavailable.'
      : companySeat(data)
        ? 'Wait until your squad is back on deck.'
        : 'You are no longer in a Company.';
    return `<p class="soStatus" role="status">${text(message || reason)}</p>`;
  }
  const party = data.watch?.party ?? [];
  const mates = data.friends.filter((member) => member.company).map((member) => member.name);
  const names = [...mates.map((name) => text(name)), ...party.map((member) => watchName(data, member))];
  const lead = party.find((member) => member.id === data.watch?.lead?.by);
  const role = lead
    ? 'Led by ' + watchName(data, lead)
    : data.leads || !mates.length
      ? 'Company leader'
      : 'Company member';
  const note = data.watch?.fill ? ' Auto-fill will switch off.' : '';
  return `<div class="soRecord"><b>${role}</b>${names.length ? '<span>' + names.join(' · ') + '</span>' : ''}
  <span>Union membership stays unchanged.${note}</span></div>
  <div class="soButtons"><button data-social-action="leave" type="button"${busy ? ' disabled' : ''}><b>${busy ? 'Leaving…' : actions.leave[0]}</b><i></i></button></div>
  ${message ? '<p class="soStatus" role="status">' + text(message) + '</p>' : ''}`;
}

export function playerDetails(
  data: SocialView,
  id: string,
  connected: boolean,
  busy: SocialAction | null,
  message: string,
  joining = false,
  inspecting = false,
  display = inspecting ? inspected(data, id, connected) : undefined,
) {
  const contact = contactById(data, id);
  if (contact) {
    const open = inspecting && contact.bond !== 'blocked';
    const control = contact.bond === 'blocked' ? '' : profileButton(open, busy !== null);
    return watchDetails(data, contact, connected, busy !== null, message, control, open, display);
  }
  const person = playerById(data, id);
  if (!person) return '<p class="soStatus" role="status">This player is no longer available.</p>';
  const reasons = socialOptions(data, id, connected);
  const where = data.game.some((member) => member.id === id) ? data.location : person.location;
  const place = person.online ? where || 'Online' : 'Offline';
  const sub = text(tieOf(person, place) || place);
  const lvl =
    person.level && Number.isInteger(person.level) && person.level >= 1 && person.level <= 100
      ? person.busy
        ? '<span aria-label="In menu">...</span>'
        : `<span>Level ${person.level}</span>`
      : '';
  const identity = display
    ? { ...person, name: display.alias, tag: display.union?.tag ?? '', vessel: display.vessel }
    : person;
  const header = `<div class="soBanner soHero${companyClass(person)}${knownAway(person) ? ' soOffline' : ''}">${banner(identity, data, true)}</div>
  <div class="soWhere">${symbol(12)}<b>${sub}</b>${lvl}</div>`;
  if (id === data.selfId) return header + companyControls(data, connected, !!busy, message);
  const control = canInspect(data, id) ? profileButton(inspecting, !!busy) : '';
  if (inspecting && control) {
    const here = connected && canReadService(data, id);
    const record = here && person.service && '@' + person.service.name === id ? publicCard(person.service) : '';
    const details = [
      id.startsWith('@') ? id : '',
      !display && person.vessel,
      person.company ? 'Company member' : '',
      data.friends.some((member) => member.id === id && member.friend !== false) ? 'Friend' : '',
    ].filter(Boolean);
    const caption = here
      ? message || 'No public record available.'
      : data.account !== 'named'
        ? 'Name your account in Settings to view service records.'
        : 'Service records are available in the same Sol Court or orbit.';
    return (
      header +
      control +
      (display ? showcase(display) : '') +
      (details.length ? `<div class="soRecord"><span>${text(details.join(' · '))}</span></div>` : '') +
      (record || `<p class="soStatus" role="status">${text(caption)}</p>`)
    );
  }
  const buttons = socialActions
    .map((key) => {
      const action = key === 'invite' && person.inviting ? 'accept' : key;
      const reason = busy === action ? 'Working…' : reasons[key] || (action === 'join' && joining ? 'Joining…' : '');
      return `<button data-social-action="${action}" type="button"${busy || reason ? ' disabled' : ''}>${symbol(icons[action])}<b>${actionWords(person, action)[0]}</b>${reason ? `<small>${reason}</small>` : '<i></i>'}</button>`;
    })
    .join('');
  const more = (connected ? socialMore(data, id) : [])
    .map(
      (action) =>
        `<button data-social-action="${action}" type="button"${busy ? ' disabled' : ''}><b>${busy === action ? 'Working…' : actionWords(person, action)[0]}</b></button>`,
    )
    .join('');
  return `${header}${control}
 <div class="soButtons">${buttons}</div>
 ${more ? `<div class="soMore">${more}</div>` : ''}
 ${message ? `<p class="soStatus" role="status">${text(message)}</p>` : ''}`;
}
