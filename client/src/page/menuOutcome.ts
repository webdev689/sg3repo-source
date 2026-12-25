// How a mission ended. The words are stand-ins until the owner says what a mission's end shows.
import type { MenuSaid } from '../platform/messages.ts';
import type { Outcome } from '../platform/outcome.ts';
import type { Menus } from './menu.ts';
import { badge, button, card, title } from './menuText.ts';
import { lootList } from './recovery.ts';
import { plainText } from './starfarerService.ts';

const held: Readonly<Record<Outcome['how'], readonly [string, string, string]>> = {
  out: ['Extraction complete', 'Place held', 'The machine finished and you got out.'],
  left: ['Transmat gone', 'Left behind', 'The place was held, but the transmat left without you.'],
  lost: ['Signal lost', 'Machine destroyed', 'The mission failed with the machine.'],
  down: ['Signal lost', 'Soldier down', 'No one was left to bring you back.'],
};
/** An open mission's, where they are not the same. */
const open: Partial<typeof held> = {
  out: ['Extraction complete', 'Mission complete', 'Every job is done and you got out.'],
  left: ['Transmat gone', 'Left behind', 'Every job is done, but the transmat left without you.'],
};
/** A fight's for posts. */
const fought: Partial<typeof held> = {
  out: ['Extraction complete', 'Field won', 'The enemy broke and you got out.'],
  left: ['Transmat gone', 'Left behind', 'The field was won, but the transmat left without you.'],
  lost: ['Signal lost', 'Field lost', 'Your army has nobody left to send.'],
};
/** One a room ran, the same way. */
const together: Partial<typeof held> = { down: ['Signal lost', 'Squad down', 'Nobody was left standing.'] };

/** The button the card has the focus on: one a room ran has no other, as the next is chosen at the pads. */
export const outcomeFirst = ({ shared }: Outcome) => (shared ? 'finish' : 'retry');

export function outcomeCard(outcome: Outcome): string {
  const { how, seconds, shared, paid } = outcome,
    kind = 'jobs' in outcome ? open : 'posts' in outcome ? fought : held,
    [top, name, line] = (shared && together[how]) || kind[how] || held[how],
    said =
      'jobs' in outcome
        ? `Jobs ${outcome.jobs.join('/')}`
        : 'posts' in outcome
          ? `Posts ${outcome.posts.join('/')} · Yours ${outcome.left[0]} · Enemy ${outcome.left[1]}`
          : `Machine ${outcome.machine}%`,
    time = Math.floor(seconds);
  return card(
    badge(top, 'Operation') +
      title(name) +
      `<p>${line}</p><p class="note">${said} · ${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}</p>` +
      (paid ? lootList('Paid', paid) || '<p class="note">No pay for work left undone.</p>' : '') +
      (shared ? '<div id="outcomeFront" role="status"></div>' : '') +
      '<div class="row tail">' +
      (shared
        ? button('finish', 'Return to vessel', true)
        : button('retry', 'Go again', true) + button('finish', 'Leave')) +
      '</div>',
  );
}

/** What the mission did in the war, once it is counted, a moment after the card opens: false where no card is up. */
export function outcomeFront(panel: ParentNode, { text, front }: Extract<MenuSaid, { kind: 'news' }>): boolean {
  const part = front && panel.querySelector('#outcomeFront');
  if (!part) return false;
  const [was, now] = (front.share ?? []).map((share) => `${(share * 100).toFixed(1)}%`),
    bar = now ? `<div class="pFront" style="--was:${was};--now:${now}" aria-hidden="true"></div>` : '';
  part.innerHTML = `<div class="pRecovered">${plainText(front.site)}${bar}<p>${plainText(text)}</p></div>`;
  return true;
}

export function openOutcome(menus: Menus, menu: Outcome): void {
  menus.panel.innerHTML = outcomeCard(menu);
  if (!menu.shared) menus.click('retry', () => menus.choose({ kind: 'retry' }));
  menus.click('finish', () => menus.choose({ kind: 'finish' }));
}
