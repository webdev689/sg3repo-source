// How a mission to hold a place ended. The words are stand-ins until the owner says what a mission's end shows.
import type { Menu } from '../platform/messages.ts';
import type { Menus } from './menu.ts';
import { badge, button, card, title } from './menuText.ts';

type Outcome = Extract<Menu, { kind: 'outcome' }>;

const words: Readonly<Record<Outcome['how'], readonly [string, string, string]>> = {
  out: ['Extraction complete', 'Place held', 'The machine finished and you got out.'],
  left: ['Transmat gone', 'Left behind', 'The place was held, but the transmat left without you.'],
  lost: ['Signal lost', 'Machine destroyed', 'The mission failed with the machine.'],
  down: ['Signal lost', 'Soldier down', 'No one was left to bring you back.'],
};

export function outcomeCard({ how, machine, seconds }: Outcome): string {
  const [top, name, line] = words[how],
    time = Math.floor(seconds);
  return card(
    badge(top, 'Operation') +
      title(name) +
      `<p>${line}</p><p class="note">Machine ${machine}% · ${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}</p>` +
      '<div class="row tail">' +
      button('retry', 'Go again', true) +
      button('finish', 'Leave') +
      '</div>',
  );
}

export function openOutcome(menus: Menus, menu: Outcome): void {
  menus.panel.innerHTML = outcomeCard(menu);
  menus.click('retry', () => menus.choose({ kind: 'retry' }));
  menus.click('finish', () => menus.choose({ kind: 'finish' }));
}
