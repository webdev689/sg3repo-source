// What the pause menu asks again before it does it: the settings put back as they were on a new device, or a mission a
// room runs left before its end, which costs the player what it would have paid.
import type { Paused } from '../platform/messages.ts';
import { liveBadge } from './commanderBanner.ts';
import type { Menus } from './menu.ts';
import { welcomeLetter } from './welcome.ts';
import { badge, button, card, title } from './menuText.ts';

/** The question, `leaves` being how the player would go on from the mission they leave, and whether alone. */
export interface Asked {
  readonly kind: 'clear';
  readonly leaves?: { readonly to: 'saveTitle' | 'switchCommander'; readonly alone: boolean };
}

export function confirmCard({ leaves }: Asked, paused?: Paused | null): string {
  const [about, name, line, does] = leaves
    ? ([
        'Mission',
        'Leave the mission?',
        leaves.alone
          ? 'You give up mission pay and everything in your field packs. Any Starfarer who is down is left behind. ' +
            'Anyone with an enemy near comes back injured.'
          : 'You give up mission pay and everything in your field packs. Your Starfarers fight on with the squad.',
        'Leave',
      ] as const)
    : ([
        'Device settings',
        'Reset settings?',
        'Restore the default settings on this device? Your campaign progress will be kept.',
        'Reset',
      ] as const);
  const detail = paused?.shared && !paused.alone ? liveBadge(paused.returnIn) : 'Confirm';
  return card(
    `${badge(about, detail)}${title(name)}<p>${line}</p><div class="row tail">` +
      `${button('keep', 'Cancel', true)}${button('erase', does)}</div>`,
  );
}

/** Asks it, and goes back to the settings at the control that asked. */
export function openConfirm(menus: Menus, asked: Asked, paused: Paused | null): void {
  const { leaves } = asked;
  menus.panel.innerHTML = confirmCard(asked, paused);
  menus.click('keep', () => menus.restoreSettings(!leaves ? 'clear' : leaves.to === 'saveTitle' ? 'return' : 'switch'));
  menus.click('erase', () => {
    if (leaves) return menus.choose({ kind: leaves.to });
    menus.resetSettings();
    // A device reset must not invoke the worker's return-to-title action.
    menus.restoreSettings('clear');
  });
}

export function openWelcome(menu: Pick<Menus, 'panel' | 'click' | 'choose'>) {
  menu.panel.innerHTML = welcomeLetter;
  menu.click('beginWatch', () => menu.choose({ kind: 'welcome', guide: true }));
  menu.click('exploreCourt', () => menu.choose({ kind: 'welcome', guide: false }));
}
