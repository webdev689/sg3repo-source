import { unionName } from '../platform/unionTags.ts';
import { modes, type PublicService } from '../../../shared/rooms/departures.ts';
import { difficultyLevels } from '../../../shared/crew/commanderCareer.ts';
import { difficulties } from '../platform/difficulty.ts';
import { playerById, type SocialAction, type SocialView } from '../platform/social.ts';
import { plainText as text } from './starfarerCard.ts';
import { recruiting } from './watchPanel.ts';

export interface NoticeDraft {
  mode: number;
  difficulty: number;
  pending: boolean;
  status: string;
}
export const newNotice = (): NoticeDraft => ({ mode: 0, difficulty: 1, pending: false, status: '' });

export function departureBoard(data: SocialView, draft: NoticeDraft) {
  const board = data.departures;
  if (!board)
    return `<div class="soEmpty" tabindex="-1"><p>${data.account === 'guest' ? 'Name your account in Settings to recruit.' : data.account ? 'Waiting for the local roster.' : 'Connect online to find a Company.'}</p></div>`;
  if (draft.difficulty > board.hardest) draft.difficulty = board.hardest;
  const next = difficulties[board.hardest + 1];
  const unlock = next ? `<p>${next} opens at commander level ${difficultyLevels[board.hardest + 1]}.</p>` : '';
  const own = board.notices.find((row) => row.name === data.postedBy);
  const company = data.friends.some((player) => player.company);
  const asked = board.notices.find((row) => row.interested);
  const action = (name: string, label: string, id = '') =>
    `<button type="button" data-notice="${name}" data-target="${text(id)}"${draft.pending ? ' disabled' : ''}><b>${text(label)}</b></button>`;
  const lines = board.notices.map((row) => {
    const id = '@' + row.name;
    const person = playerById(data, id);
    const caption = row === own ? 'Your Company' : person ? unionName(person.name, person.tag) : row.name;
    const details = `${modes[row.mode]} · ${difficulties[row.difficulty]} · ${row.seats} open`;
    const offer =
      row === own
        ? action('close', 'Close notice')
        : person?.inviting
          ? action('accept', 'Accept invitation', id)
          : row.interested
            ? action('retract', 'Withdraw interest', id)
            : !own && !asked && !company
              ? action('interest', 'Interested', id)
              : '';
    return `<section class="soNotice">${row === own ? '<strong>Your Company</strong>' : `<button type="button" data-player="${text(id)}" aria-haspopup="dialog" aria-controls="soCard">${text(caption)}</button>`}<small>${text(details)}</small>${offer}</section>`;
  });
  const waiting = own
    ? board.volunteers
        .map((name) => {
          const id = '@' + name;
          const person = playerById(data, id);
          if (!person || person.company || person.blocked || person.invited) return '';
          return `<section class="soNotice"><button type="button" data-player="${text(id)}" aria-haspopup="dialog" aria-controls="soCard">${text(unionName(person.name, person.tag))}</button>${action('invite', 'Invite to Company', id)}</section>`;
        })
        .join('')
    : '';
  const post =
    board.canPost && !own && !asked
      ? `<div class="soComposer">${action('mode', 'Mode · ' + modes[draft.mode])}${action('difficulty', 'Difficulty · ' + difficulties[draft.difficulty])}${action('post', 'Post for 10 minutes')}${unlock}</div>`
      : '';
  const help =
    company && !data.leads
      ? 'Your leader manages recruitment.'
      : !board.canPost
        ? 'Your Company is full.'
        : asked
          ? 'Wait for an invitation or withdraw your interest.'
          : own
            ? 'Invitations need acceptance.'
            : 'Find a Company here. Plan the mission aboard the leader’s vessel.';
  const empty = !lines.length && !data.watch?.contacts.some(recruiting);
  return `<div class="soBoard">${post}<p role="status">${text(draft.status || help)}</p>${waiting ? '<strong>Interested commanders</strong>' + waiting : ''}${empty ? '<p>No open departures here.</p>' : lines.join('')}</div>`;
}

export function publicCard(data: PublicService) {
  if (data.recordUnavailable) return '<p class="soStatus" role="status">Service record unavailable.</p>';
  const kit = data.kit;
  return `<div class="soRecord soService">
    <b>${text(data.faction)} · Service</b>
    <span>${data.missions} missions · ${data.wins} wins</span>
    <span>${data.kills} kills · ${data.rescues} rescues</span>
    <b>Squad lead · Field equipment</b>
    ${kit ? `<span>${text([kit.rarity, kit.weapon].filter(Boolean).join(' '))}</span><span>${text(kit.utility)} · ${text(kit.throwable)}</span>` : '<span>Unavailable</span>'}
  </div>`;
}

export async function handleNotice(
  draft: NoticeDraft,
  control: string,
  id: string,
  ask: (action: SocialAction, id: string) => Promise<string | null>,
  refresh: () => void,
  hardest: number,
) {
  if (draft.pending) return;
  draft.status = '';
  if (control === 'mode') draft.mode = (draft.mode + 1) % modes.length;
  else if (control === 'difficulty') draft.difficulty = (draft.difficulty + 1) % (hardest + 1);
  else {
    const target = control === 'post' ? '@' + draft.mode + '/' + draft.difficulty : control === 'close' ? '@close' : id;
    if (!target.startsWith('@')) return;
    const action = control === 'close' ? 'post' : control;
    if (
      action !== 'post' &&
      action !== 'invite' &&
      action !== 'accept' &&
      action !== 'interest' &&
      action !== 'retract'
    )
      return;
    draft.pending = true;
    draft.status = 'Working…';
    refresh();
    const reason = await ask(action, target).catch(() => 'Connection lost.');
    draft.pending = false;
    draft.status =
      reason ??
      (control === 'invite' ? 'Company invitation sent.' : control === 'accept' ? 'You joined their Company.' : '');
  }
  refresh();
}
