import { itemContents, type ItemReading } from './itemInspection.ts';

/** The buttons of a card that can take the focus: none on a rack that is not the open one. */
export const REACHED = 'button:enabled:not([inert] *)';

/** Dialogs and full-page inspections use the same close keys and restore the opener. */
export const dismissInspection = (key: string) => ['Escape', 'i', 'I', 'p', 'P'].includes(key);

export function restoreInspection(opener: HTMLButtonElement | null) {
  if (opener?.isConnected) opener.focus({ preventScroll: true });
}

function showInspection(dialog: HTMLDialogElement) {
  if (dialog.open) return;
  dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector<HTMLButtonElement>('button[autofocus]')?.focus({ preventScroll: true });
}
export function inspect(root: HTMLElement, prefix: string, surfaces?: string, focusReturn?: () => HTMLButtonElement) {
  const dialog = root.querySelector<HTMLDialogElement>(prefix + 'Card')!;
  const button =
    root.querySelector<HTMLButtonElement>(prefix + 'Open') ??
    root.querySelector<HTMLButtonElement>('[aria-controls="' + dialog.id + '"]');
  const close = root.querySelector<HTMLButtonElement>(prefix + 'Close')!;
  const show = () => showInspection(dialog);
  if (!focusReturn && button) button.onclick = show;
  if (surfaces) for (const part of root.querySelectorAll<HTMLElement>(surfaces)) part.onclick = show;
  close.onclick = () => dialog.close();
  dialog.onclose = () => {
    const opener = focusReturn?.() ?? button;
    restoreInspection(opener);
  };
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)
      dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if ((prefix === '#so' || prefix === '#ev') && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const controls = Array.from(dialog.querySelectorAll<HTMLButtonElement>(REACHED));
      const index = controls.indexOf(event.target as HTMLButtonElement);
      controls[(index + controls.length + (event.key === 'ArrowUp' ? -1 : 1)) % controls.length]?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const list = (event.target as HTMLElement).closest('.ccNames');
      (list ?? dialog).scrollTop += event.key === 'ArrowDown' ? 48 : -48;
    }
    event.stopPropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      const controls = Array.from(dialog.querySelectorAll<HTMLButtonElement>(REACHED));
      const current = controls.indexOf(event.target as HTMLButtonElement);
      controls[(current + controls.length + (event.shiftKey ? -1 : 1)) % controls.length]?.focus();
    }
    if (dismissInspection(event.key)) {
      event.preventDefault();
      if (!event.repeat) dialog.close();
    }
  });
  return dialog;
}

// One persistent dialog per pause menu. Restore focus to the exact slot that opened it.
export function itemInspector(root: HTMLElement) {
  let origin: HTMLButtonElement;
  const dialog = inspect(root, '#sfItem', undefined, () => origin);
  const body = dialog.querySelector<HTMLElement>('[data-inspection-body]')!;
  return (reading: ItemReading, button: HTMLButtonElement) => {
    if (dialog.open) return;
    origin = button;
    body.innerHTML = itemContents(reading);
    showInspection(dialog);
  };
}
