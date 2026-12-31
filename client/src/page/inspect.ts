import {
  bindingError,
  bindingKeys,
  bindingRows,
  bindKey,
  captureKey,
  conflictFor,
  resetKeys,
  type BindingId,
  type CustomKeys,
} from '../platform/keyBindings.ts';
import type { Prefs } from '../platform/messages.ts';
import { selectedPreset } from './settingsPanel.ts';
import { isMovingSkin, type Foundry, type WeaponSkin } from '../../../shared/armory.ts';
import { itemName } from '../../../shared/crew/cargo.ts';
import { finishStep } from '../platform/weaponMotion.ts';
import type { Catalog } from './fieldArmory.ts';
import { prepareFinish, sampleModels } from './finishPreview.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { itemContents, type ItemReading } from './itemInspection.ts';
import type { MeleeId } from '../../../shared/crew/melee.ts';
import { meleeContents } from './meleeView.ts';

/** The buttons of a card that can take the focus: none on a rack that is not the open one. */
export const REACHED = 'button:enabled:not([inert] *)';

/** Dialogs and full-page inspections use the same close keys and restore the opener. */
export const dismissInspection = (key: string) => ['Escape', 'i', 'I', 'p', 'P'].includes(key);

export function restoreInspection(opener: HTMLButtonElement | null) {
  if (opener?.isConnected) opener.focus({ preventScroll: true });
}

export function showInspection(dialog: HTMLDialogElement) {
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
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && dialog.querySelector('.mkSamples:not([hidden])')) {
      event.preventDefault();
      dialog.querySelectorAll<HTMLButtonElement>('.mkSamples button')[event.key === 'ArrowLeft' ? 0 : 1]?.click();
    } else if (['#so', '#ev', '#ti'].includes(prefix) && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const controls = Array.from(dialog.querySelectorAll<HTMLButtonElement>(REACHED));
      const index = controls.indexOf(event.target as HTMLButtonElement);
      controls[(index + controls.length + (event.key === 'ArrowUp' ? -1 : 1)) % controls.length]?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      dialog.scrollTop += event.key === 'ArrowDown' ? 48 : -48;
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
export function itemInspector(root: HTMLElement, foundry?: Foundry, { meleeTier = 0, meleePlus = 0 } = {}) {
  let origin: HTMLButtonElement;
  const dialog = inspect(root, '#sfItem', undefined, () => origin);
  const body = dialog.querySelector<HTMLElement>('[data-inspection-body]')!;
  return (reading: ItemReading | MeleeId, button: HTMLButtonElement) => {
    if (dialog.open) return;
    origin = button;
    body.innerHTML =
      typeof reading === 'string' ? meleeContents(reading, foundry, meleeTier, meleePlus) : itemContents(reading);
    showInspection(dialog);
  };
}

/** The pad's buttons on a `card` open over a menu or a desk: B or Start answers its question with the cancel, else
 *  closes it; LB and RB scroll what is read there; a card of choices walks its buttons and what opens to be read, and
 *  presses the one in focus, and any other scrolls. */
export function cardPad(card: HTMLDialogElement, tap: (button: number) => boolean): void {
  if (tap(1) || tap(9)) {
    const cancel = card.querySelector<HTMLElement>('[data-do=cancel]');
    if (cancel) cancel.click();
    else card.close();
  } else if (tap(4) || tap(5)) {
    const parts = Array.from(card.querySelectorAll<HTMLElement>('.cgReading, .wkMain main, .wkStock, .wkVeil section'));
    const read = parts.find((part) => part.offsetWidth && !part.closest('[inert]')) ?? card;
    read.scrollTop += read.clientHeight * (tap(4) ? -0.65 : 0.65);
  } else if (
    ['cgCard', 'ccCard', 'soCard', 'evCard', 'tiCard', 'bindCard'].includes(card.id) ||
    card.querySelector('.sfFitting,.mkSamples:not([hidden])')
  ) {
    const stops = Array.from(card.querySelectorAll<HTMLElement>(REACHED + ', summary'));
    const focused = card.ownerDocument.activeElement;
    const index = Math.max(0, stops.indexOf(focused as HTMLElement));
    if (tap(0)) stops[index]?.click();
    else if (tap(12) || tap(13) || tap(14) || tap(15)) {
      if (card.id === 'cgCard') {
        const key = tap(12) ? 'ArrowUp' : tap(13) ? 'ArrowDown' : tap(14) ? 'ArrowLeft' : 'ArrowRight';
        (stops[index] ?? card).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        return;
      }
      const step = tap(12) || tap(14) ? -1 : 1;
      stops[(index + step + stops.length) % stops.length]?.focus();
    }
  } else if (tap(0)) card.close();
  else if (tap(12) || tap(13)) card.scrollTop += card.clientHeight * (tap(12) ? -0.65 : 0.65);
}

/** Bind the fitting mirror and offer tiles after each change of selection. */
export function bindStock(listing: HTMLElement, data: EnvoyMenu, present: (index: number) => void) {
  for (const canvas of listing.querySelectorAll<HTMLCanvasElement>('[data-fitting]')) {
    const outfit = data.market?.outfits?.[Number(canvas.dataset['fitting'])];
    if (outfit) canvas.getContext('2d')?.putImageData(outfit, 0, 0);
    else canvas.hidden = true;
  }
  for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-section]'))
    button.onclick = () => present(Number(button.dataset['section']));
  for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-item]')) {
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') listing.querySelector<HTMLButtonElement>('#sfOpen')?.click();
      else present(Number(button.dataset['item']));
    };
  }
}

export function cycleStock(listing: HTMLElement, direction: number, present: (index: number) => void) {
  const active = document.activeElement;
  if (active?.hasAttribute('data-section')) {
    const tabs = Array.from(listing.querySelectorAll<HTMLButtonElement>('[data-section]'));
    const index = tabs.findIndex((button) => button === active);
    tabs[(index + direction + tabs.length) % tabs.length]?.focus();
  } else if (active?.hasAttribute('data-item')) {
    const rack = Array.from(listing.querySelectorAll<HTMLButtonElement>('[data-item]'));
    const index = rack.findIndex((button) => button.getAttribute('aria-pressed') === 'true');
    const next = rack[(index + direction + rack.length) % rack.length];
    if (next) present(Number(next.dataset['item']));
  } else return false;
  return true;
}

/** Arrows follow cells within each grid, then move onto the controls beside it. */
export function navigateGrid(
  event: KeyboardEvent,
  dialog: HTMLDialogElement,
  cursor: HTMLButtonElement | undefined,
  adjacent: (button: HTMLButtonElement) => HTMLButtonElement | undefined,
) {
  if (event.key === 'PageDown' || event.key === 'PageUp') {
    event.preventDefault();
    const reading = dialog.querySelector<HTMLElement>('.cgReading');
    if (reading) reading.scrollTop += (event.key === 'PageDown' ? 1 : -1) * reading.clientHeight * 0.8;
    return;
  }
  if (event.key !== 'Tab' && !event.key.startsWith('Arrow')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const all = Array.from(dialog.querySelectorAll<HTMLElement>(REACHED + ', summary'));
  if (cursor && event.key !== 'Tab') {
    const nearby = adjacent(cursor);
    if (nearby) return nearby.focus();
    const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
    const grid = cursor.closest('[data-grid]')!;
    const index = all.indexOf(cursor);
    const next = forward
      ? all.slice(index + 1).find((button) => !grid.contains(button))
      : all.slice(0, index).findLast((button) => !grid.contains(button));
    return (next ?? all[0])?.focus();
  }
  const index = all.findIndex((b) => b === dialog.ownerDocument.activeElement);
  const step = (event.key === 'Tab' && event.shiftKey) || event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
  all[(index + all.length + step) % all.length]?.focus();
}

// A counter or workbench has at most one selected weapon. Decode its original
// profile once. If the art cannot be loaded the original tin or static fit stays.
export async function paintFinish(
  targets: HTMLElement[],
  data: string,
  skin: WeaponSkin | undefined,
  label: string,
  current: () => boolean = () => true,
) {
  if (!data || !targets.some((node) => node.isConnected)) return false;
  const image = new Image();
  image.src = 'data:image/png;base64,' + data;
  await image.decode();
  if (!current() || !targets.some((node) => node.isConnected)) return false;
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const work = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!work) return false;
  work.drawImage(image, 0, 0);
  const frame = work.getImageData(0, 0, w, h);
  const update = prepareFinish(frame, skin);
  const moving = isMovingSkin(skin);
  const surfaces = targets.flatMap((node) => {
    if (!node.isConnected) return [];
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.className = 'mkGun';
    canvas.setAttribute('aria-label', label + ' · ' + (skin ? itemName(skin) : 'Standard finish'));
    const context = canvas.getContext('2d');
    if (!context) return [];
    node.replaceWith(canvas);
    return [context];
  });
  if (!surfaces.length) return false;
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  let last = -1;
  const draw = () => {
    const first = surfaces.find((ctx) => ctx.canvas.isConnected);
    if (!first) return;
    const paused =
      document.hidden ||
      surfaces.every(({ canvas }) => !canvas.isConnected || canvas.closest('dialog:not([open]),[inert]'));
    const steady = !moving || system.matches || !!first.canvas.closest('[data-steady],[data-reduced-motion]');
    const step = finishStep(performance.now() / 1000, steady);
    if (last === -1 || (!paused && last !== step)) {
      last = step;
      update(step);
      for (const context of surfaces) if (context.canvas.isConnected) context.putImageData(frame, 0, 0);
    }
    if (moving) window.setTimeout(draw, steady || paused ? 300 : 100);
  };
  draw();
  return true;
}

/** Begin with the pledged carbine. Selection is visual only, never a change to the offer or roster. */
export async function sampleFinish(bays: HTMLElement[], book: Catalog, maker: Foundry, skin: WeaponSkin) {
  const models = sampleModels(book);
  if (!models.length) return;
  const mirror = bays.find((bay) => bay.closest('dialog'));
  const controls = mirror?.closest('dialog')?.querySelector<HTMLElement>('.mkSamples');
  const start = Math.max(
    0,
    models.findIndex((model) => model.foundry === maker),
  );
  const initial = models[start]!;
  const tins = bays.flatMap((bay) => [...bay.querySelectorAll<HTMLElement>('.mkCargo')]);
  if (!(await paintFinish(tins, initial.data, skin, initial.name)) || !controls || !mirror) return;
  const [back, next, compare] = controls.querySelectorAll<HTMLButtonElement>('button');
  const label = controls.querySelector('b')!;
  const caption = controls.querySelector('small')!;
  let selected = start,
    standard = false,
    serial = 0;
  function describe(index: number, bare: boolean) {
    const model = models[index]!;
    label.textContent = model.name;
    caption.textContent = model.foundry + ' / ' + model.family;
    compare!.setAttribute('aria-pressed', String(bare));
    compare!.textContent = bare ? 'Show ' + itemName(skin) : 'Show standard finish';
  }
  const change = (delta: number) => {
    const revision = ++serial;
    selected = (selected + delta + models.length) % models.length;
    if (!delta) standard = !standard;
    const model = models[selected]!;
    const target = mirror.querySelector<HTMLElement>('canvas.mkGun')!;
    const current = () => revision === serial && controls.isConnected;
    void paintFinish([target], model.data, standard ? undefined : skin, model.name, current)
      .then((done) => {
        if (done && current()) describe(selected, standard);
      })
      .catch(() => {
        if (current()) caption.textContent = 'Preview unavailable';
      });
  };
  describe(start, false);
  back!.onclick = () => change(-1);
  next!.onclick = () => change(1);
  compare!.onclick = () => change(0);
  controls.hidden = false;
}

const nameOf = (action: BindingId) => bindingRows.find(({ id }) => id === action)!.name;

/** Only the dialog listens for keys. Native modal focus excludes chat, the pause tabs and the game below them. */
export function bindingDialog(section: HTMLElement, current: () => Prefs, apply: (keys: CustomKeys) => void) {
  const dialog = section.querySelector<HTMLDialogElement>('#bindCard')!;
  const title = dialog.querySelector('#bindTitle')!;
  const prompt = dialog.querySelector('#bindPrompt')!;
  const accept = dialog.querySelector<HTMLButtonElement>('#bindConfirm')!;
  const cancel = dialog.querySelector<HTMLButtonElement>('#bindCancel')!;
  const restore = section.querySelector<HTMLButtonElement>('#restoreKeys')!;
  let action: BindingId | undefined;
  let pending: CustomKeys | undefined;
  let releasing = '';

  function open(label: string, instruction: string, id?: BindingId) {
    action = id;
    pending = undefined;
    releasing = '';
    accept.hidden = accept.disabled = true;
    title.textContent = label;
    prompt.textContent = instruction;
    showInspection(dialog);
  }
  function ask(label: string, proposal: CustomKeys) {
    action = undefined;
    pending = proposal;
    accept.textContent = label;
    accept.hidden = accept.disabled = false;
    accept.focus();
  }
  function finish() {
    if (releasing || !dialog.open) return;
    if (pending) apply(pending);
    dialog.close();
  }
  cancel.onclick = () => dialog.close();
  accept.onclick = finish;
  restore.onclick = () => {
    const prefs = current();
    if (restore.getAttribute('aria-disabled') === 'true') return;
    open(
      'Restore preset?',
      `Remove custom keys for ${selectedPreset(prefs).name}? Other presets and settings will stay as they are.`,
    );
    ask('Restore keys', resetKeys(prefs));
  };
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    const { key } = event;
    if (!key || event.isComposing || /^F\d+$/.test(key)) return;
    if (event.repeat) return event.preventDefault();
    if (key === 'Escape') {
      event.preventDefault();
      return dialog.close();
    }
    if (releasing) return event.preventDefault();
    if (!action) {
      if (key === 'Tab' || key.startsWith('Arrow')) {
        event.preventDefault();
        (event.target === cancel ? accept : cancel).focus();
      } else if (key !== 'Enter' && key !== ' ') event.preventDefault();
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey) event.preventDefault();
    const next = captureKey(event);
    if (!next) {
      prompt.textContent = 'That key or shortcut is unavailable. Press another key or Esc to cancel.';
      return;
    }
    const prefs = current();
    const error = bindingError(prefs, action, next);
    if (error) {
      prompt.textContent = error + ' Press another key or Esc to cancel.';
      return;
    }
    const from = bindingKeys(prefs)[action];
    const other = conflictFor(prefs, action, next);
    // A binding can itself be Space. Do not let the same release confirm a swap.
    releasing = event.code || key;
    if (other) {
      title.textContent = 'Swap keys?';
      prompt.textContent = `${next} is assigned to ${nameOf(other)}. Give ${next} to ${nameOf(action)} and ${from} to ${nameOf(other)}?`;
      return ask('Swap keys', bindKey(prefs, action, next));
    }
    if (next !== from) pending = bindKey(prefs, action, next);
    prompt.textContent = `Release ${next} to finish.`;
  });
  dialog.addEventListener('keyup', (event) => {
    event.stopPropagation();
    if (!releasing || releasing !== (event.code || event.key)) return;
    event.preventDefault();
    releasing = '';
    if (action) finish();
  });

  return (id: BindingId) =>
    open(nameOf(id), `Current key · ${bindingKeys(current())[id]}. Press a new key or Esc to cancel.`, id);
}

/** The editor uses two columns on wide screens and one on phones. Follow the rendered rows across groups. */
export function bindingStop(list: HTMLElement[], index: number, key: string, rail?: HTMLElement) {
  const current = list[index]!;
  const next = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
  const sameRow = (a: HTMLElement, b?: HTMLElement) => b?.hasAttribute('data-bind') && a.offsetTop === b.offsetTop;
  const beside = list[index + next];
  if (key === 'ArrowLeft') return sameRow(current, beside) ? beside : rail;
  if (key === 'ArrowRight') return sameRow(current, beside) ? beside : current;
  const target = index + next * (sameRow(current, beside) ? 2 : 1);
  const first = list[target];
  if (!first?.hasAttribute('data-bind')) return first;
  const second = list[target + next];
  return sameRow(first, second) && second!.offsetLeft === current.offsetLeft ? second : first;
}
