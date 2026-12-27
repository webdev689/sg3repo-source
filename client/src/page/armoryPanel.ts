import { activeControl } from './pageMotion.ts';
// The fitting of a weapon from the pause menu's inventory: its presses, in the weapon's own inspection dialog.
import { skinFilter, type ArmoryChoice } from '../platform/armory.ts';
import { mountedPicture } from './fittedArt.ts';
import type { Paused } from '../platform/messages.ts';
import { fetchCatalog, fitting, nextOption, picture } from './fieldArmory.ts';

// Extend the original inspection dialog so focus, escape and pad navigation stay with the pause menu.
export function wireArmory(
  root: HTMLElement,
  dialog: HTMLDialogElement,
  { primary: gun, shared, canOperate }: Paused,
  equip: (selection: ArmoryChoice) => void,
) {
  const foundry = gun?.foundry;
  if (!foundry) return;
  const busy = canOperate ? null : 'Finish your current action and sheathe the blade to change weapons.';
  const refused = shared ? 'On a mission you keep the weapon you came with.' : busy;
  const box = dialog.querySelector<HTMLElement>('.sfIssued')!;
  void fetchCatalog().then(
    (book) => {
      if (!activeControl(dialog)) return;
      root.style.setProperty(
        '--field-icon',
        gun.armory ? mountedPicture(book, gun.name, gun.armory) : picture(book, gun.name, 0),
      );
      if (gun.armory?.tuning) {
        if (!gun.armory.skin) return;
        const filter = skinFilter(gun.armory.skin) + ' drop-shadow(0 .41em .26em #03091499)';
        for (const icon of root.querySelectorAll<HTMLElement>('[data-field-icon]')) icon.style.filter = filter;
        return;
      }
      if (refused) {
        box.querySelector('p')!.textContent = refused;
        return;
      }
      const update = (selection: ArmoryChoice, focus?: number) => {
        box.innerHTML = fitting(book, selection, gun.armory);
        const buttons = box.querySelectorAll('button');
        buttons.forEach((button, index) => {
          button.onclick = () =>
            index === buttons.length - 1 ? equip(selection) : update(nextOption(book, selection, index), index);
        });
        if (focus !== undefined) buttons[focus]?.focus({ preventScroll: true });
      };
      update(gun.armory ?? { foundry, variant: 0, sight: 0 });
    },
    () => {
      box.querySelector('p')!.textContent = 'The weapons did not load: reopen the inventory to retry.';
    },
  );
}
