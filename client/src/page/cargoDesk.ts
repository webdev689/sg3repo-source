import {
  type CargoMove,
  type CargoOrder,
  type CargoSlot,
  firstFit,
  type CargoGrid,
  stackSpace,
  fitAt,
  footprint,
  moveCargo,
  roomToBreak,
} from '../../../shared/cargo.ts';
import { isPart, materials } from '../../../shared/crew/cargo.ts';
import { goodsName } from '../platform/itemFacts.ts';
import {
  type CargoPanel,
  type Locker,
  cargoName,
  cargoTransfer,
  cargoDialog,
  cells,
  inspectCargo,
} from './cargoPanel.ts';
import { full, shortCount } from './quantity.ts';
import { inspect, REACHED } from './inspect.ts';

type Selection = { bay: Locker; slot: CargoSlot };
type Drag = Selection & {
  pointer: number;
  /** A finger's or a pen's, which scrolls the storage too. */
  touch: boolean;
  /** When it came down, milliseconds. */
  since: number;
  x: number;
  y: number;
  u: number;
  v: number;
  turned: boolean;
  button: HTMLButtonElement;
  active: boolean;
};
// The next cell in line must be in front of this entire footprint. Skip empty cells and
// prefer the largest overlap when two smaller items lie beside a tall or wide one.
function adjacent(bay: Locker, slot: CargoSlot, key: string) {
  const across = key === 'ArrowLeft' || key === 'ArrowRight';
  const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  const bounds = (item: CargoSlot) => {
    const { width, height } = footprint(item, item.turned);
    const [near, size, start, length]: [number, number, number, number] = across
      ? [item.x, width, item.y, height]
      : [item.y, height, item.x, width];
    return { near: sign > 0 ? near : -near - size, size, start, end: start + length };
  };
  const here = bounds(slot);
  let best: CargoSlot | undefined;
  let gap = Infinity,
    overlap = 0;
  for (const other of bay.grid.items) {
    const next = bounds(other);
    const distance = next.near - here.near - here.size;
    const shared = Math.min(here.end, next.end) - Math.max(here.start, next.start);
    if (distance < 0) continue;
    // In a sparse pack, an entire row can sit diagonally across a gap.
    const score = shared > 0 ? distance : distance + Math.max(bay.grid.width, bay.grid.height) * (1 - shared);
    if (score < gap || (score === gap && shared > overlap)) {
      best = other;
      gap = score;
      overlap = shared;
    }
  }
  return best;
}

/** How long a finger holds an item to lift it, milliseconds. */
const LIFT = 250;

/** The item a storage chooses once an order is answered: the one chosen `before`, wherever it lies now, else the stack
 *  it was `mergedInto`, else the materials that a breakdown in the field left in its place, else the first. The line
 *  says what became of it. */
export function answered(data: CargoPanel, before?: Selection, target = before?.slot.id, mergedInto?: string) {
  const all = data.lockers.flatMap((bay) => bay.grid.items.map((slot): Selection => ({ bay, slot })));
  const same = all.find(({ slot }) => slot.id === target);
  if (same || !before) return { choice: same ?? all[0], line: same && before && moved(data, before, same) };
  const merged = all.find(({ slot }) => slot.id === mergedInto);
  if (merged) {
    const { bay, slot } = merged;
    return { choice: merged, line: `${cargoName(data, slot)} combined · ${full(slot.count)} in ${bay.name}.` };
  }
  const { bay: hold, slot: gone } = before;
  const left =
    data.materials === undefined &&
    all.find(
      ({ bay, slot }) =>
        bay.key === hold.key && slot.x === gone.x && slot.y === gone.y && materials.some((kind) => kind === slot.kind),
    );
  if (!left) return { choice: all[0], line: undefined };
  const { count } = left.slot;
  const [name, them] = [goodsName('material', count), count === 1 ? 'it' : 'them'];
  const line =
    hold.key === 'source'
      ? `${name} left at the source. Move ${them} to your pack.`
      : `${name} packed. Extract to keep ${them}.`;
  return { choice: left, line };
}
// A refresh can move the serial to a different hold or change what dismantling it will destroy.
export function sameBreakdown(before?: Selection, after?: Selection) {
  if (!before || !after || before.bay.key !== after.bay.key || after.bay.fixed) return false;
  const old = before.slot;
  const slot = after.slot;
  return (
    !slot.locked &&
    old.id === slot.id &&
    old.kind === slot.kind &&
    old.tier === slot.tier &&
    old.count === slot.count &&
    old.variant === slot.variant &&
    JSON.stringify(old.weapon) === JSON.stringify(slot.weapon)
  );
}
function moved(data: CargoPanel, { bay: from, slot: old }: Selection, { bay, slot }: Selection) {
  if (!old.locked && slot.locked)
    return data.materials === undefined ? 'Locked. Extraction is still required.' : 'Locked.';
  if (old.locked && !slot.locked) return 'Unlocked.';
  if (from.key !== bay.key) return `${cargoName(data, slot)} moved to ${bay.name}.`;
  // A spare can leave this stack by moving or by dismantling.
  if (slot.count < old.count && isPart(slot.kind))
    return `${cargoName(data, slot)} · ${full(slot.count)} remaining here.`;
  return slot.count < old.count
    ? `Moved ${full(old.count - slot.count)} · ${full(slot.count)} remaining here.`
    : undefined;
}

/** What a press on an item is by now, `held` milliseconds on and `far` pixels off. A mouse drags as soon as it moves. A
 *  finger does once it has held the item for a moment, and scrolls the storage if it moves before that. */
export function gesture(touch: boolean, held: number, far: number): 'rest' | 'drag' | 'scroll' {
  if (!touch || held >= LIFT) return far < 5 ? 'rest' : 'drag';
  return far < 10 ? 'rest' : 'scroll';
}

export function cargoDesk(
  root: HTMLElement,
  initial: CargoPanel,
  send: (order: CargoOrder) => void,
  onClose?: () => void,
) {
  let data = initial,
    selected: Selection | undefined,
    drag: Drag | undefined,
    lift: ReturnType<typeof setTimeout> | undefined,
    preview: HTMLElement | undefined;
  let confirming = false;
  let placing = false;
  let suppressClick = false;
  let tapped: HTMLButtonElement | undefined;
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
    (aboard ? 'Select an item to move it. Packed gear is at risk.' : 'Select loot to pack it. Extract to keep it.');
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
  function filledBy(before: CargoGrid, after: CargoGrid) {
    const counts = new Map(before.items.map((item) => [item.id, item.count]));
    return after.items.filter((item) => item.count > (counts.get(item.id) ?? item.count));
  }
  function select(choice?: Selection) {
    selected = choice;
    placing = false;
    confirming = false;
    say();
    mergedInto = undefined;
    returnFocus = undefined;
    const plan = choice && cargoTransfer(data, choice.bay, choice.slot);
    const filled = plan && filledBy(plan.destination.grid, plan.result[plan.destination.key]!);
    const recipients = new Map(filled?.map(({ id, count }) => [id, count]));
    body.querySelector('.cgArrival')?.remove();
    if (plan) {
      const { destination, result } = plan;
      // The shared move appends at most one new stack after topping up existing ones.
      const added = result[destination.key]!.items[destination.grid.items.length];
      if (added) {
        const { width, height } = footprint(added, added.turned);
        const mark = root.ownerDocument.createElement('i');
        mark.className = 'cgArrival';
        mark.textContent = '+' + shortCount(String(added.count), true);
        mark.setAttribute('aria-hidden', 'true');
        mark.setAttribute('style', `grid-area:${added.y + 1}/${added.x + 1}/span ${height}/span ${width}`);
        body.querySelector('[data-grid="' + data.lockers.indexOf(destination) + '"]')!.append(mark);
      }
    }
    body.querySelectorAll('.cgBay[data-active]').forEach((bay) => bay.removeAttribute('data-active'));
    for (const button of buttons()) {
      const { slot } = itemOf(button);
      button.setAttribute('aria-pressed', String(slot === choice?.slot));
      const after = recipients.get(slot.id);
      if (after) button.setAttribute('data-receives', '+' + shortCount(String(after - slot.count), true));
      else button.removeAttribute('data-receives');
      if (slot === choice?.slot) button.closest('.cgBay')!.setAttribute('data-active', '');
    }
    body.querySelector<HTMLElement>('.cgInfo')!.innerHTML = choice
      ? inspectCargo(data, choice.bay, choice.slot, false, plan ?? null)
      : '<div class="cgVacant"><h3>No items</h3><p>Mine Alloy ore or search containers. Move what you find into your pack.</p></div>';
  }
  function cancelDrag() {
    clearTimeout(lift);
    preview?.remove();
    preview = undefined;
    drag?.button.removeAttribute('data-drag');
    drag = undefined;
  }
  function draw(target = selected?.slot.id, next = data) {
    const active = dialog.ownerDocument.activeElement;
    const cursor = buttons().find((button) => button === active);
    const pointed = cursor && itemOf(cursor).slot.id;
    const restore = returnFocus;
    const scrollReading = body.querySelector('.cgReading')?.scrollTop ?? 0;
    const details = Array.from(body.querySelectorAll<HTMLDetailsElement>('details'), (row) => row.open);
    data = next;
    tapped = undefined;
    if (drag) suppressClick = true;
    cancelDrag();
    const scroll = Array.from(body.querySelectorAll('.cgScroll'), (pane) => pane.scrollTop);
    const focused = body.contains(active);
    const fixed = data.lockers.findIndex((b) => b.fixed);
    const card = (i: number) => cells(data, data.lockers[i]!, i);
    const pack = data.lockers.findIndex((b) => b.key !== 'vessel' && b.key !== 'source' && !b.fixed);
    const other = data.lockers.findIndex((b) => b.key === 'vessel' || b.key === 'source');
    const wide = other >= 0 && data.lockers[other]!.grid.width > 7;
    body.toggleAttribute('data-solo', other < 0);
    body.toggleAttribute('data-wide', wide);
    body.innerHTML = `${other >= 0 ? card(other) : ''}<div class="cgPack">${card(pack)}${fixed >= 0 ? card(fixed) : ''}</div><aside class="cgInfo" aria-label="Inspect item"></aside>`;
    const { materials: stock } = data;
    total.textContent = stock === undefined ? 'Unbanked' : `${full(stock)} ${goodsName('material', stock)}`;
    body.querySelectorAll('.cgScroll').forEach((pane, i) => {
      pane.scrollTop = scroll[i] ?? 0;
    });
    const { choice, line } = answered(data, selected, target, mergedInto);
    mergedInto = undefined;
    const same = !!choice && choice.slot.id === target;
    const reading = same && selected?.slot.id === target;
    // A pickup or consumption can change a stack while the confirmation dialog is open.
    const asking = confirming && same && sameBreakdown(selected, choice);
    select(choice);
    say(line);
    if (asking) body.querySelector<HTMLButtonElement>('[data-do=dismantle]')?.click();
    if (reading) {
      body.querySelectorAll<HTMLDetailsElement>('details').forEach((row, index) => {
        row.open = details[index] ?? row.open;
      });
      body.querySelector<HTMLElement>('.cgReading')!.scrollTop = scrollReading;
    }
    // A player can be navigating to a second item when a late answer redraws the first.
    const slots = buttons();
    const current =
      (pointed && slots.find((button) => itemOf(button).slot.id === pointed)) ||
      slots.find((button) => itemOf(button).slot === choice?.slot);
    if (focused && !asking) {
      const again = restore && same ? body.querySelector<HTMLButtonElement>(`[data-do="${restore}"]:enabled`) : null;
      (again ?? current ?? dialog.querySelector<HTMLButtonElement>('#cgClose')!).focus({ preventScroll: true });
    }
    if (!current) return;
    const pane = current.closest('.cgScroll')!;
    const box = current.getBoundingClientRect();
    const bounds = pane.getBoundingClientRect();
    if (box.top < bounds.top || box.bottom > bounds.bottom)
      pane.scrollTop += box.top - bounds.top - Math.max(0, (bounds.height - box.height) / 2);
  }
  function submit(move: CargoMove, result?: Record<string, CargoGrid>) {
    const old = selected?.slot;
    if (move.from === move.to && old && move.x === old.x && move.y === old.y && move.turned === !!old.turned)
      return say();
    if (move.to === 'source' && move.from === 'pack' && selected?.slot.locked)
      return say('Unlock this item before leaving it behind.');
    const shown = grids();
    const next = result ?? moveCargo(shown, move);
    if (!next) return say('That space is occupied or too small.');
    const filled = filledBy(shown[move.to]!, next[move.to]!);
    placing = false;
    mergedInto = (filled.find(({ x, y }) => x === move.x && y === move.y) ?? filled[0])?.id;
    send({ ...move, action: 'move' });
  }
  function transfer(choice: Selection) {
    if (choice.bay.fixed || !data.lockers.some((bay) => bay !== choice.bay && !bay.fixed)) return;
    const { bay, slot } = choice;
    if (slot.locked && bay.key === 'pack') return say('Unlock this item before leaving it behind.');
    const plan = cargoTransfer(data, bay, slot);
    if (!plan) return say('No room there. Rearrange the destination first.');
    submit(plan.move, plan.result);
  }
  function rotate({ bay, slot }: Selection) {
    const size = footprint(slot);
    if (bay.fixed || size.width === size.height) return;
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
    const double = button && button === tapped && event.detail === 2;
    tapped = undefined;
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
        !current.bay.fixed &&
        !event.shiftKey &&
        (event.detail ?? 0) <= 1 &&
        stackSpace(selected.slot, current.slot, current.bay.key)
      ) {
        const { x, y, turned } = current.slot;
        return submit({ from: selected.bay.key, to: current.bay.key, item: selected.slot.id, x, y, turned: !!turned });
      }
      select(current);
      if (event.shiftKey || double) return transfer(current);
      if (event.detail === 1) tapped = button;
      if (!current.bay.fixed) {
        placing = true;
        say(
          data.lockers.some(
            (bay) => !bay.fixed && bay.grid.items.some((other) => stackSpace(current.slot, other, bay.key)),
          )
            ? 'Choose a matching stack to combine, or select a free cell.'
            : 'Select a free cell or drag the item into place.',
        );
      }
      return;
    }
    if (!selected || event.detail > 1) return;
    const { slot, bay } = selected;
    const action = button.dataset['do'];
    if (action === 'transfer') return transfer(selected);
    if (action === 'rotate') return rotate(selected);
    if (action === 'lock' || (action === 'confirm' && confirming)) {
      returnFocus = action === 'confirm' ? undefined : action;
      return send({ action: action === 'confirm' ? 'dismantle' : action, item: slot.id, from: bay.key });
    }
    if (action === 'dismantle' && !aboard && !roomToBreak(bay.grid, slot))
      return say('No room for its materials. Free one cell first.');
    if (action === 'dismantle' || action === 'cancel') {
      placing = false;
      confirming = action === 'dismantle';
      say(confirming ? 'Check the quantity before dismantling.' : hint());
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
    const { slot, bay, u, v, touch } = drag;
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
    const fits = matching ? 'Release to combine' : 'Release to place' + (touch ? '' : ' · R rotates');
    say(valid ? fits : 'No fit · Release to cancel');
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
    const touch = event.pointerType !== 'mouse';
    cancelDrag();
    drag = {
      ...choice,
      pointer: event.pointerId,
      touch,
      since: event.timeStamp,
      x,
      y,
      u: (x - rect.left) / rect.width,
      v: (y - rect.top) / rect.height,
      turned: !!choice.slot.turned,
      button,
      active: false,
    };
    button.setPointerCapture(event.pointerId);
    if (touch) lift = setTimeout(() => button.setAttribute('data-drag', ''), LIFT);
  };
  body.onpointermove = (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.active) {
      const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      const now = gesture(drag.touch, event.timeStamp - drag.since, far);
      if (now === 'scroll') {
        suppressClick = true;
        return cancelDrag();
      }
      if (now === 'rest') return;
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
  // The browser pans under a finger unless each move of a lifted item is kept from it.
  body.addEventListener(
    'touchmove',
    (event) => {
      if (drag && event.timeStamp - drag.since >= LIFT) event.preventDefault();
    },
    { passive: false },
  );
  // A long press lifts the item, and opens no menu of the browser's.
  body.oncontextmenu = (event) => {
    if ((event.target as Element).closest('.cgSlot')) event.preventDefault();
  };
  // Android Back raises a native cancel without a keyboard event. Keep the underlying inventory open.
  dialog.addEventListener('cancel', (event) => {
    const cancel = body.querySelector<HTMLButtonElement>('[data-do=cancel]');
    if (cancel) {
      event.preventDefault();
      cancel.click();
    }
  });
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        return;
      }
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
      const cursor = buttons().find((button) => button === dialog.ownerDocument.activeElement);
      if (event.key === 'Enter' && event.shiftKey && cursor && !confirming && !drag) {
        event.preventDefault();
        const choice = itemOf(cursor);
        select(choice);
        return transfer(choice);
      }
      if (event.key.toLowerCase() === 'r' && !event.repeat && !confirming) {
        event.preventDefault();
        if (drag?.active) {
          drag.turned = !drag.turned;
          placement(drag.x, drag.y);
        } else if (cursor) {
          const choice = itemOf(cursor);
          select(choice);
          rotate(choice);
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
      const all = Array.from(dialog.querySelectorAll<HTMLElement>(REACHED + ', summary'));
      if (cursor && event.key !== 'Tab') {
        const { bay, slot } = itemOf(cursor);
        const nearby = adjacent(bay, slot, event.key);
        if (nearby)
          return buttons()
            .find((button) => itemOf(button).slot === nearby)
            ?.focus();
        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
        const grid = cursor.closest('[data-grid]')!;
        const index = all.indexOf(cursor);
        const next = forward
          ? all.slice(index + 1).find((button) => !grid.contains(button))
          : all.slice(0, index).findLast((button) => !grid.contains(button));
        return (next ?? all[0])?.focus();
      }
      const index = all.findIndex((b) => b === dialog.ownerDocument.activeElement);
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
      if (dialog.open) draw(selected?.slot.id, next);
      else data = next;
    },
    notice(message: string) {
      say(message);
    },
    get openNow() {
      return dialog.open;
    },
  };
}
