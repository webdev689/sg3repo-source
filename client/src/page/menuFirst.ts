// The control each menu focuses as it opens; the others focus their card.
import type { Menu } from '../platform/messages.ts';
import { outcomeFirst } from './menuOutcome.ts';

const first: Readonly<Record<string, string>> = {
  paused: 'continue',
  clear: 'keep',
  complete: 'finish',
  defeat: 'retry',
};

export function firstOf(menu: Menu | { readonly kind: 'clear' }): string | undefined {
  if (menu.kind === 'outcome') return outcomeFirst(menu);
  return menu.kind === 'complete' && !menu.practice ? 'board' : first[menu.kind];
}
