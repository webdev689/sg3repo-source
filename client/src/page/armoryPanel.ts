// The fitting of a weapon from the pause menu's inventory: its presses, in the weapon's own inspection dialog.
import type { ArmoryChoice } from '../platform/armory.ts';
import type { Paused } from '../platform/messages.ts';
import { fetchCatalog, fitting, nextOption, picture } from './fieldArmory.ts';

// Extend the original inspection dialog so focus, escape and pad navigation stay with the pause menu.
export function wireArmory(
  root: HTMLElement,
  dialog: HTMLDialogElement,
  gun: NonNullable<Paused['primary']>,
  available: boolean,
  equip: (selection: ArmoryChoice) => void,
) {
  const foundry = gun.foundry;
  if (!foundry) return;
  const box = dialog.querySelector<HTMLElement>('.sfIssued')!;
  void fetchCatalog().then(
    (book) => {
      if (!dialog.isConnected) return;
      root.style.setProperty('--field-icon', picture(book, gun.name, gun.armory?.sight ?? 0));
      if (!available) {
        box.querySelector('p')!.textContent = 'Finish your current action and sheathe the blade to change weapons.';
        return;
      }
      function update(selection: ArmoryChoice, focus?: number) {
        box.innerHTML = fitting(book, selection, gun.armory);
        const buttons = box.querySelectorAll('button');
        buttons.forEach((button, index) => {
          button.onclick = () =>
            index === buttons.length - 1 ? equip(selection) : update(nextOption(book, selection, index), index);
        });
        if (focus !== undefined) buttons[focus]?.focus({ preventScroll: true });
      }
      update(gun.armory ?? { foundry, variant: 0, sight: 0 });
    },
    () => {
      box.querySelector('p')!.textContent = 'The weapons did not load: reopen the inventory to retry.';
    },
  );
}
