import {
  type CargoMove,
  type CargoOrder,
  type CargoSlot,
  firstFit,
  transferFit,
  materialLimit,
  stackSpace,
  fitAt,
  footprint,
  moveCargo,
  roomToBreak,
} from '../../../shared/cargo.ts';
import { type CargoPanel, type Locker, cargoName, cargoDialog, cells, inspectCargo } from './cargoPanel.ts';
import { inspect } from './inspect.ts';

type Selection = { bay: Locker; slot: CargoSlot };
type Drag = Selection & {
  pointer: number;
  x: number;
  y: number;
  u: number;
  v: number;
  turned: boolean;
  button: HTMLButtonElement;
  active: boolean;
};
const controls = 'button:enabled';

export function cargoDesk(
  root: HTMLElement,
  initial: CargoPanel,
  send: (order: CargoOrder) => void,
  onClose?: () => void,
) {
  let data = initial,
    selected: Selection | undefined,
    drag: Drag | undefined,
    preview: HTMLElement | undefined;
  let confirming = false;
  let placing = false;
  let suppressClick = false;
  let returnFocus: string | undefined;
  let mergedInto: string | undefined;
  let origin: HTMLButtonElement;
  const aboard = data.materials !== undefined;
  root.insertAdjacentHTML('beforeend', cargoDialog(aboard));
  const dialog = inspect(root, '#cg', undefined, () => origin);
  const body = dialog.querySelector<HTMLElement>('.cgBody')!;
  const status = dialog.querySelector<HTMLElement>('[role=status]')!;
  const total = dialog.querySelector<HTMLElement>('.cgBar b')!;
  const hint = () =>
    data.notice ??
    (aboard
      ? 'Drag gear or select it and tap a free cell. Packed gear is at risk.'
      : 'Drag or tap to pack loot. Extract to keep it.');
  const say = (message = hint()) => {
    status.textContent = message;
  };
  const grids = () => Object.fromEntries(data.lockers.map((bay) => [bay.key, bay.grid]));
  const buttons = () => Array.from(body.querySelectorAll<HTMLButtonElement>('.cgSlot'));
  function itemOf(button: HTMLButtonElement) {
    const index = Number(button.closest<HTMLElement>('[data-grid]')!.dataset['grid']);
    const bay = data.lockers[index]!;
    return { bay, slot: bay.grid.items[Number(button.dataset['n'])]! };
  }
  function select(choice?: Selection) {
    selected = choice;
    placing = false;
    confirming = false;
    say();
    for (const button of buttons()) button.setAttribute('aria-pressed', String(itemOf(button).slot === choice?.slot));
    body.querySelector<HTMLElement>('.cgInfo')!.innerHTML = choice
      ? inspectCargo(data, choice.bay, choice.slot)
      : '<div class="cgVacant"><h3>No items</h3><p>Search nearby storage or collect loose items to fill your pack.</p></div>';
  }
  function cancelDrag() {
    preview?.remove();
    preview = undefined;
    drag?.button.removeAttribute('data-drag');
    drag = undefined;
  }
  function draw(target = selected?.slot.id) {
    cancelDrag();
    const scroll = Array.from(body.querySelectorAll('.cgScroll'), (pane) => pane.scrollTop);
    const before = selected;
    const focused =
      dialog.contains(document.activeElement) && document.activeElement !== dialog.querySelector('#cgClose');
    const fixed = data.lockers.findIndex((b) => b.fixed);
    const card = (i: number) => cells(data, data.lockers[i]!, i);
    const pack = data.lockers.findIndex((b) => b.key !== 'vessel' && b.key !== 'source' && !b.fixed);
    const other = data.lockers.findIndex((b) => b.key === 'vessel' || b.key === 'source');
    const wide = other >= 0 && data.lockers[other]!.grid.width > 7;
    body.toggleAttribute('data-solo', other < 0);
    body.toggleAttribute('data-wide', wide);
    body.innerHTML = `${other >= 0 ? card(other) : ''}<div class="cgPack">${card(pack)}${fixed >= 0 ? card(fixed) : ''}</div><aside class="cgInfo" aria-label="Inspect item"></aside>`;
    total.textContent = aboard ? `${data.materials} Materials` : 'Unbanked';
    body.querySelectorAll('.cgScroll').forEach((pane, i) => {
      pane.scrollTop = scroll[i] ?? 0;
    });
    const items = buttons();
    const same = items.find((b) => itemOf(b).slot.id === target);
    const merged = !same && mergedInto && items.find((button) => itemOf(button).slot.id === mergedInto);
    mergedInto = undefined;
    const scrap =
      before &&
      !same &&
      items.find((button) => {
        const { bay, slot } = itemOf(button);
        return (
          slot.id.startsWith('field-scrap') &&
          bay.key === before.bay.key &&
          slot.x === before.slot.x &&
          slot.y === before.slot.y
        );
      });
    const current = same ?? (merged || scrap || items[0]);
    select(current && itemOf(current));
    if (focused) {
      const again =
        returnFocus && same ? body.querySelector<HTMLButtonElement>(`[data-do="${returnFocus}"]:enabled`) : null;
      (again ?? current ?? dialog.querySelector<HTMLButtonElement>('#cgClose')!)?.focus({ preventScroll: true });
    }
    returnFocus = undefined;
    if (!current) return;
    const { slot, bay } = itemOf(current);
    if (same && before) {
      const old = before.slot;
      if (!!old.locked !== !!slot.locked) say(slot.locked ? 'Locked. Extraction is still required.' : 'Unlocked.');
      else if (before.bay.key !== bay.key) say(`${cargoName(data, slot)} moved to ${bay.name}.`);
      else if (slot.count < old.count) say(`Moved ${old.count - slot.count} · ${slot.count} remaining here.`);
    } else if (merged) say(`${cargoName(data, slot)} combined · ${slot.count} in ${bay.name}.`);
    else if (scrap)
      say(
        bay.key === 'source'
          ? 'Materials left at the source. Move them to your pack.'
          : 'Materials packed. Extract to keep them.',
      );
    const pane = current.closest('.cgScroll')!;
    const box = current.getBoundingClientRect();
    const bounds = pane.getBoundingClientRect();
    if (box.top < bounds.top || box.bottom > bounds.bottom)
      pane.scrollTop += box.top - bounds.top - Math.max(0, (bounds.height - box.height) / 2);
  }
  function submit(move: CargoMove) {
    const old = selected?.slot;
    if (move.from === move.to && old && move.x === old.x && move.y === old.y && move.turned === !!old.turned)
      return say();
    if (move.to === 'source' && move.from === 'pack' && selected?.slot.locked)
      return say('Unlock this item before leaving it behind.');
    const shown = grids();
    const next = moveCargo(shown, move);
    if (!next) return say('That space is occupied or too small.');
    const previousCounts = new Map(shown[move.to]!.items.map((item) => [item.id, item.count]));
    mergedInto = next[move.to]!.items.find((item) => item.count > (previousCounts.get(item.id) ?? item.count))?.id;
    send({ ...move, action: 'move' });
  }
  function transfer({ bay, slot }: Selection) {
    const other = data.lockers.find((b) => b !== bay && !b.fixed);
    if (!other || bay.fixed) return;
    const position = transferFit(other.grid, slot, other.key);
    if (!position) return say('No space available. Rearrange the destination first.');
    submit({ from: bay.key, to: other.key, item: slot.id, x: position.x, y: position.y, turned: !!position.turned });
  }
  function rotate({ bay, slot }: Selection) {
    if (bay.fixed) return;
    const move = { from: bay.key, to: bay.key, item: slot.id, x: slot.x, y: slot.y, turned: !slot.turned };
    if (moveCargo(grids(), move)) return submit(move);
    const space = { ...bay.grid, items: bay.grid.items.filter((i) => i !== slot) };
    const pos = firstFit(space, { ...slot, turned: !slot.turned });
    if (!pos || !!pos.turned === !!slot.turned) return say('No room to rotate this item.');
    submit({ ...move, x: pos.x, y: pos.y });
  }
  body.onclick = (event) => {
    if (suppressClick && event.detail) {
      suppressClick = false;
      return;
    }
    const target = event.target as Element;
    const button = target.closest('button');
    if (!button) {
      const grid = target.closest<HTMLElement>('[data-grid]');
      if (!grid || !selected || selected.bay.fixed || confirming) return;
      const to = data.lockers[Number(grid.dataset['grid'])]!;
      if (to.fixed) return;
      if (!placing) return say('Select a movable item first, then tap a free cell.');
      const { bay, slot } = selected;
      const rect = grid.getBoundingClientRect();
      const col = Math.floor(((event.clientX - rect.left) * to.grid.width) / rect.width);
      const row = Math.floor(((event.clientY - rect.top) * to.grid.height) / rect.height);
      const where = fitAt(to.grid, slot, col, row, bay.key === to.key);
      if (!where) return say('No fit at that cell. Try a different space.');
      return submit({ from: bay.key, to: to.key, item: slot.id, ...where });
    }
    if (button.hasAttribute('data-n')) {
      const current = itemOf(button);
      if (
        placing &&
        selected &&
        !confirming &&
        selected.bay !== current.bay &&
        !current.bay.fixed &&
        !event.shiftKey &&
        event.detail === 1 &&
        stackSpace(selected.slot, current.slot, current.bay.key)
      ) {
        const { x, y, turned } = current.slot;
        return submit({ from: selected.bay.key, to: current.bay.key, item: selected.slot.id, x, y, turned: !!turned });
      }
      select(current);
      if (event.shiftKey || event.detail === 2) return transfer(current);
      if (!current.bay.fixed) {
        placing = true;
        say(
          materialLimit(current.slot)
            ? 'Tap a matching stack in the other grid or a free cell.'
            : 'Tap a free cell to place here or transfer. Drag for exact placement.',
        );
      }
      return;
    }
    if (!selected) return;
    const { slot, bay } = selected;
    const action = button.dataset['do'];
    if (action === 'transfer') return transfer(selected);
    if (action === 'rotate') return rotate(selected);
    if (action === 'lock' || (action === 'confirm' && confirming)) {
      confirming = false;
      returnFocus = action === 'confirm' ? undefined : action;
      return send({ action: action === 'confirm' ? 'dismantle' : action, item: slot.id, from: bay.key });
    }
    if (action === 'dismantle' && !aboard && !roomToBreak(bay.grid, slot))
      return say('No room for its materials. Free one cell first.');
    if (action === 'dismantle' || action === 'cancel') {
      confirming = action === 'dismantle';
      const detail = body.querySelector<HTMLElement>('.cgInfo')!;
      detail.innerHTML = inspectCargo(data, bay, slot, confirming);
      detail.querySelector<HTMLButtonElement>(confirming ? '[data-do=cancel]' : '[data-do=dismantle]')?.focus();
    }
  };
  // The grab point follows the mouse or finger proportionally, even between unlike cell sizes.
  function placement(x: number, y: number): CargoMove | undefined {
    preview?.remove();
    if (!drag) return;
    const over = root.ownerDocument.elementFromPoint(x, y);
    const grid = over?.closest<HTMLElement>('[data-grid]');
    if (!grid || !body.contains(grid)) return;
    const to = data.lockers[Number(grid.dataset['grid'])]!;
    if (to.fixed) return;
    const rect = grid.getBoundingClientRect();
    const cell = rect.width / to.grid.width;
    const { slot, bay, u, v } = drag;
    const button = over?.closest<HTMLButtonElement>('.cgSlot');
    const hovered = button && itemOf(button).slot;
    const matching = hovered && stackSpace(slot, hovered, to.key) ? hovered : undefined;
    const turned = matching ? !!matching.turned : drag.turned;
    const size = footprint(slot, turned);
    const left = matching?.x ?? Math.round((x - rect.left) / cell - size.width * u);
    const top = matching?.y ?? Math.round((y - rect.top) / cell - size.height * v);
    const move = { from: bay.key, item: slot.id, to: to.key, x: left, y: top, turned };
    const valid = !(to.key === 'source' && bay.key === 'pack' && slot.locked) && !!moveCargo(grids(), move);
    preview = root.ownerDocument.createElement('i');
    preview.className = 'cgDrop';
    const art = drag.button.querySelector('.cgArt')!.cloneNode(true) as Element;
    art.toggleAttribute('data-turn', turned && size.width < size.height);
    preview.setAttribute('aria-hidden', 'true');
    preview.append(art);
    preview.toggleAttribute('data-valid', valid);
    Object.assign(preview.style, {
      left: left * cell + 'px',
      top: top * cell + 'px',
      width: size.width * cell + 'px',
      height: size.height * cell + 'px',
    });
    grid.append(preview);
    say(valid ? (matching ? 'Release to combine' : 'Release to place · R rotates') : 'No fit · Release to cancel');
    return valid ? move : undefined;
  }
  body.onpointerdown = (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('.cgSlot');
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    if (!button) return;
    const choice = itemOf(button);
    if (choice.bay.fixed) return;
    const rect = button.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    drag = {
      ...choice,
      pointer: event.pointerId,
      x,
      y,
      u: (x - rect.left) / rect.width,
      v: (y - rect.top) / rect.height,
      turned: !!choice.slot.turned,
      button,
      active: false,
    };
    button.setPointerCapture(event.pointerId);
  };
  body.onpointermove = (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
      select(drag);
      drag.active = true;
      drag.button.setAttribute('data-drag', '');
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    placement(drag.x, drag.y);
  };
  body.onpointerup = (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const active = drag.active;
    suppressClick = active;
    const move = active && placement(event.clientX, event.clientY);
    cancelDrag();
    if (move) submit(move);
    else if (active) say('The item stayed in place.');
  };
  body.onpointercancel = cancelDrag;
  body.addEventListener('lostpointercapture', cancelDrag);
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape' && (drag || confirming)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const cancel = body.querySelector<HTMLButtonElement>('[data-do=cancel]');
        if (cancel) cancel.click();
        else {
          cancelDrag();
          placing = false;
          suppressClick = true;
          say('Placement canceled.');
        }
        return;
      }
      if (event.key.toLowerCase() === 'r' && !event.repeat && !confirming) {
        event.preventDefault();
        if (drag?.active) {
          drag.turned = !drag.turned;
          placement(drag.x, drag.y);
        } else if (selected) rotate(selected);
      }
      if (event.key === 'PageDown' || event.key === 'PageUp') {
        event.preventDefault();
        const reading = body.querySelector<HTMLElement>('.cgReading');
        if (reading) reading.scrollTop += (event.key === 'PageDown' ? 1 : -1) * reading.clientHeight * 0.8;
        return;
      }
      if (event.key !== 'Tab' && !event.key.startsWith('Arrow')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const all = Array.from(dialog.querySelectorAll<HTMLElement>(controls + ', summary'));
      const index = all.findIndex((b) => b === document.activeElement);
      const step =
        (event.key === 'Tab' && event.shiftKey) || event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
      all[(index + all.length + step) % all.length]?.focus();
    },
    true,
  );
  dialog.addEventListener('close', () => {
    cancelDrag();
    onClose?.();
  });
  return {
    open(button: HTMLButtonElement, item?: string) {
      origin = button;
      selected = undefined;
      suppressClick = false;
      if (!dialog.open) dialog.showModal();
      draw(item);
      dialog.querySelector<HTMLButtonElement>('#cgClose')!.focus();
    },
    update(next: CargoPanel) {
      data = next;
      if (dialog.open) draw();
    },
    notice(message: string) {
      say(message);
    },
    get openNow() {
      return dialog.open;
    },
  };
}
