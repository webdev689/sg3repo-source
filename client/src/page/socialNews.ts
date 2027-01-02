// The Company room, Social and the Union register supply the public fields. Never guess a face or a faction.
import { isPilotId, pilotName } from '../platform/pilotGlyph.ts';
import type { PlayerNews, SocialRequest } from '../platform/playerNews.ts';
import { difficulties } from '../platform/difficulty.ts';
import { missionNames } from '../platform/warWords.ts';
import { playerPainter } from './notice.ts';
import { crest } from './menuText.ts';
import { symbol } from './pauseInventory.ts';
import { plainText as text } from './starfarerService.ts';
import { badge } from './unionArt.ts';
import { mark } from './weaponInspection.ts';

const requests = {
  company: ['Company invitation', 'Invited you to join their Company.', 1],
  friend: ['Friend request', 'Wants to add you as a friend.', 10],
  deploy: ['Deployment invitation', 'Invited you to deploy together.', 1],
  volunteer: ['Group Finder', 'Wants to join your Company.', 1],
} as const;
const phases = {
  course: 'Course set',
  planning: 'Mission prep',
  locked: 'Mission locked',
  ready: 'Company ready',
  departing: 'Transmat',
  relief: 'Relief duty',
  rejoin: 'Rejoin squad',
  away: 'Company deployed',
};

const commander = (name: string, pilot?: string) => (isPilotId(pilot) ? pilotName(text(name)) : text(name));

function social(batch: readonly SocialRequest[]) {
  const { action, name, pilot } = batch[0]!;
  const [title, detail, icon] = requests[action];
  const finder = batch.some((row) => row.action === 'volunteer');
  const hint = finder ? 'Sol Relay → Group Finder' : 'Pause → Social';
  if (batch.length === 1)
    return { title, name, heading: commander(name, pilot), detail, hint, art: symbol(icon), reading: '' };
  // One person can send both a Company invite and a friend request. Count requests, but show each sender once.
  const senders = new Map(batch.map((row) => [row.pilot ? 'pilot:' + row.pilot : 'player:' + row.name, row]));
  const shown = [...senders.values()].slice(0, 2);
  const more = senders.size - shown.length;
  const actions = [...new Set(batch.map((row) => requests[row.action][0]))];
  return {
    title: 'Incoming requests',
    name: shown.map((row) => row.name).join(' · '),
    heading: shown.map((row) => commander(row.name, row.pilot)).join(' · '),
    detail: more ? `And ${more} more waiting for your answer.` : actions.join(' · '),
    hint: finder && batch.some((row) => row.action !== 'volunteer') ? 'Social · Sol Relay → Group Finder' : hint,
    art: symbol(1),
    reading: String(batch.length),
  };
}

function contents(news: PlayerNews) {
  if (news.kind === 'social') return social(news.requests);
  if (news.kind === 'union')
    return {
      title: 'Union invitation',
      reading: '[' + news.tag + ']',
      name: news.house ?? news.tag,
      detail: news.by ? 'Invited by ' + commander(news.by, news.pilot) : 'Invited you to join their Union.',
      hint: 'Social → Union hall',
      art: news.sigil ? badge(news.sigil) : crest,
    };
  if (news.phase === 'pads')
    return {
      title: 'Transmat pads',
      reading: '',
      name: news.by,
      detail: 'Waiting at the pads.',
      hint: 'Choose a mission at the galaxy map.',
      art: symbol(1),
    };
  const { phase, site, world, by: sender, hint, level, mode, seconds } = news;
  const timed = seconds !== null;
  const detail = [sender && 'Led by ' + commander(sender, news.pilot), timed && missionNames[mode], difficulties[level]]
    .filter(Boolean)
    .join(' · ');
  return {
    title: phases[phase],
    reading: timed ? seconds + ' s' : missionNames[mode],
    name: site + ', ' + world,
    detail,
    hint,
    art: symbol(12),
  };
}

export function playerPanel(news: PlayerNews): string {
  const card = contents(news);
  const { title, name, detail, hint, art, reading } = card;
  const heading = 'heading' in card ? card.heading : text(name);
  const phase = news.kind === 'mission' ? news.phase : news.kind;
  const timed = phase === 'ready' || phase === 'departing';
  const clock = timed ? `<span class="sr">, ${text(reading)} at announcement</span>` : '';
  return `<div class="prCard" data-kind="${phase}">
    <div class="prHead"><i aria-hidden="true"></i>${title}${clock}${reading ? `<b${timed ? ' aria-hidden="true"' : ''}>${text(reading)}</b>` : ''}</div>
    <div class="prBody">
      <div class="prBadge" aria-hidden="true">${art}</div>
      <div class="prDetails"><div class="prRow"${name.length > 17 ? ' data-wide' : ''}>
        <div class="prPerson"><strong>${heading}</strong><div>${detail}</div></div>
      </div></div>
    </div>
    ${hint ? `<div class="prUnlock">${mark('perk')}<span>${text(hint)}</span></div>` : ''}
  </div>`;
}

export const paintPlayerNews = playerPainter(playerPanel);
