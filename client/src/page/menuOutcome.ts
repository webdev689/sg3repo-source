// How a mission ended. The words are stand-ins until the owner says what a mission's end shows.
import type { Outcome } from '../platform/outcome.ts';
import type { Menus } from './menu.ts';
import { badge, button, card, title } from './menuText.ts';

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

export function outcomeCard(outcome: Outcome): string {
  const { how, seconds, shared } = outcome,
    jobs = 'jobs' in outcome,
    [top, name, line] = (jobs && open[how]) || held[how],
    said = jobs ? `Jobs ${outcome.jobs.join('/')}` : `Machine ${outcome.machine}%`,
    time = Math.floor(seconds);
  return card(
    badge(top, 'Operation') +
      title(name) +
      `<p>${line}</p><p class="note">${said} · ${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}</p>` +
      '<div class="row tail">' +
      (shared
        ? button('finish', 'Return to vessel', true)
        : button('retry', 'Go again', true) + button('finish', 'Leave')) +
      '</div>',
  );
}

export function openOutcome(menus: Menus, menu: Outcome): void {
  menus.panel.innerHTML = outcomeCard(menu);
  if (!menu.shared) menus.click('retry', () => menus.choose({ kind: 'retry' }));
  menus.click('finish', () => menus.choose({ kind: 'finish' }));
}
