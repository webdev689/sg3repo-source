// Commander ID and every account banner share the original Pause v2 art.
import { commanderTitles, noTitle, type TitleList } from '../platform/commanderCareer.ts';
import { fabric, presetId, bannerChoice, type BannerBook } from './commanderBanner.ts';
import { crest } from './menuText.ts';
import { line, symbol } from './pauseInventory.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';
import {
  socialActions,
  socialGroups,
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
      ...(titles && { title: titles.current === noTitle ? '' : (commanderTitles[titles.current] ?? '') }),
    };
  };
  view.game = view.game.map(own);
  if (view.union) view.union = view.union.map(own);
  return view;
}

const labels = { game: 'Game', friends: 'Friends', union: 'Union' };
const locations = { mission: 'Co-op squad', space: 'Social space', orbit: 'Orbit' };
const actions = { request: 'Add friend', invite: 'Invite to Company', join: 'Join game' };
const icons = { request: 10, invite: 1, join: 12 };

export function socialPanel() {
  return socialGroups
    .map(
      (key) =>
        `<article data-group="${key}" class="soColumn" aria-labelledby="so-${key}"><div class="soHeading"></div><div class="soList"></div></article>`,
    )
    .join('');
}
export function socialDialog() {
  return `<dialog id="soCard" aria-labelledby="soTitle">${inspectionTitle('so', 'Player details', symbol(10))}<div id="soBody"></div></dialog>`;
}

export function groupHeading(data: SocialView, key: SocialGroup) {
  const players = data[key];
  const total = players?.length ?? 0;
  const online = players?.filter((member) => member.online).length ?? 0;
  const count =
    key === 'game' ? `${total} ${total === 1 ? 'player' : 'players'}` : players ? `${online} / ${total} online` : '';
  const heading =
    key === 'game' ? text(data.location || locations[data.place]) : key === 'friends' ? 'Friends' : 'Union';
  const caption = key === 'game' ? locations[data.place] : key === 'friends' ? 'Friend list' : 'Union members';
  return `${line(`<span id="so-${key}">${labels[key]}</span>`, count ? `<span>${count}</span>` : '')}
 ${key === 'game' ? `<div class="soLocation">${symbol(12)}<b>${heading}</b><small>${caption}</small></div>` : ''}`;
}

function banner(person: SocialPlayer, data: SocialView, showTitle: boolean) {
  const own = person.id === data.selfId;
  const glyph = presetId(person.glyph);
  const role = person.title && person.title !== 'No title' ? person.title : '';
  const location = !person.online
    ? 'Offline'
    : person.location || (data.game.some((member) => member.id === person.id) ? data.location : 'Online');
  const sub = showTitle ? role : location;
  return `${fabric(glyph)}<span class="soIdentity"><strong>${text(person.name)}</strong>${sub ? `<small>${text(sub)}</small>` : ''}</span>
 ${own ? '<b class="soMe">You</b>' : `<i class="soPresence" role="img" aria-label="${person.online ? 'Online' : 'Offline'}"></i>`}`;
}

export function groupList(data: SocialView, key: SocialGroup) {
  const players = data[key];
  if (players === undefined)
    return `<div class="soDeferred"><div>${crest}</div><h3>Coming soon</h3><p>Your Union members will appear here.</p></div>`;
  if (!players.length)
    return `<div class="soEmpty">${symbol(key === 'game' ? 12 : 1)}<p>${key === 'game' ? 'No players in this instance.' : key === 'friends' ? 'Select a player banner to add a friend.' : 'No Union members.'}</p></div>`;
  return players
    .map((person) => {
      const own = person.id === data.selfId;
      const contents = banner(person, data, key === 'game');
      const cls = 'soBanner' + (person.online ? '' : ' soOffline');
      return own
        ? `<div class="${cls} soOwn" data-self>${contents}</div>`
        : `<button type="button" class="${cls}" data-player="${text(person.id)}" aria-controls="soCard" aria-haspopup="dialog">${contents}</button>`;
    })
    .join('');
}

export function playerDetails(
  data: SocialView,
  id: string,
  connected: boolean,
  busy: SocialAction | null,
  message: string,
  joining = false,
) {
  const person = playerById(data, id);
  if (!person) return '<p class="soStatus" role="status">This player is no longer available.</p>';
  const reasons = socialOptions(data, id, connected);
  const where = data.game.some((member) => member.id === id) ? data.location : person.location;
  const sub = person.online ? text(where || 'Online') : 'Offline';
  const lvl =
    person.level && Number.isInteger(person.level) && person.level >= 1 && person.level <= 100
      ? `<span>Level ${person.level}</span>`
      : '';
  const buttons = socialActions
    .map((action) => {
      const reason = busy === action ? 'Working…' : reasons[action] || (action === 'join' && joining ? 'Joining…' : '');
      return `<button data-social-action="${action}" type="button"${busy || reason ? ' disabled' : ''}>${symbol(icons[action])}<b>${actions[action]}</b>${reason ? `<small>${reason}</small>` : '<i></i>'}</button>`;
    })
    .join('');
  return `<div class="soBanner soHero${person.online ? '' : ' soOffline'}">${banner(person, data, true)}</div>
 <div class="soWhere">${symbol(12)}<b>${sub}</b>${lvl}</div>
 <div class="soButtons">${buttons}</div>
 ${message ? `<p class="soStatus" role="status">${text(message)}</p>` : ''}`;
}
