import {
  type CargoMove,
  type CargoOrder,
  gearLimit,
  type CargoGrid,
  splitBlocked,
  fitAt,
  footprint,
  roomToBreak,
} from '../../../shared/cargo.ts';
import { moveAndStack } from '../../../shared/stackMove.ts';
import { type Selection, adjacent, answered, filledBy, gesture, LIFT, sameBreakdown } from './cargoSelection.ts';
import {
  blockedStack,
  combineMove,
  placementHint,
  rotation,
  markTransfer,
  cargoTools,
  type Drag,
  type CargoTool,
} from './cargoTools.ts';
import { isReward } from '../../../shared/crew/cargo.ts';
import { isProtection, protectionSlot } from '../../../shared/crew/protection.ts';
import { goodsName } from '../platform/itemFacts.ts';
import { type CargoPanel, cargoTransfer, cargoDialog, cargoHint, cells, inspectCargo } from './cargoPanel.ts';
import { equipment, fittingOrder, issueChoices, reinforcement, type EquipRequest } from './cargoLoadout.ts';
import { isUtility, isThrowable } from '../../../shared/crew/supplies.ts';
import { full, shortCount } from './quantity.ts';
import { inspect, navigateGrid } from './inspect.ts';
import { isMelee } from '../../../shared/crew/melee.ts';
import { standardBlade, wornBlade } from './meleeView.ts';

export function cargoDesk(
  root: HTMLElement,
  initial: CargoPanel,
  send: (order: CargoOrder) => void,
  onClose?: () => void,
  equip?: (request: EquipRequest) => void,
  manage?: (action: CargoTool) => void,
) {
  let data = initial,
    selected: Selection | undefined,
    drag: Drag<HTMLButtonElement> | undefined,
    lift: ReturnType<typeof setTimeout> | undefined,
    preview: HTMLElement | undefined;
  let pocket: 'utility' | 'throwable' | 'melee' | undefined;
  let hovering: HTMLElement | undefined;
  let confirming: false | 'dismantle' | 'upgrade' = false;
  let available: HTMLButtonElement[] = [];
  function ask(next: typeof confirming) {
    confirming = next;
    for (const button of available) button.disabled = !!next;
  }
  let placing = false;
  let suppressClick = false;
  let tapped: HTMLButtonElement | undefined;
  let returnFocus: string | undefined;
  let mergedInto: string | undefined;
  let origin: HTMLButtonElement | undefined;
  const aboard = data.materials !== undefined;
  root.insertAdjacentHTML('beforeend', cargoDialog(aboard));
  const dialog = inspect(root, '#cg', undefined, () => origin);
  const body = dialog.querySelector<HTMLElement>('.cgBody')!;
  const status = dialog.querySelector<HTMLElement>('[role=status]')!;
  const total = dialog.querySelector<HTMLElement>('.cgBar b')!;
  const say = (message = cargoHint(data)) => {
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
    pocket = undefined;
    body
      .querySelectorAll('.cgPocket,[data-mount=melee]')
      .forEach((button) => button.setAttribute('aria-pressed', 'false'));
    selected = choice;
    placing = false;
    ask(false);
    say();
    mergedInto = undefined;
    returnFocus = undefined;
    const plan = choice && cargoTransfer(data, choice.bay, choice.slot);
    const { recipients, arrival } = markTransfer(data, plan);
    body.querySelector('.cgArrival')?.remove();
    if (arrival) body.querySelector(arrival.host)!.insertAdjacentHTML('beforeend', arrival.html);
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
  function choosePocket(key: NonNullable<typeof pocket>) {
    select();
    pocket = key;
    const mount = body.querySelector('[data-mount="' + key + '"]')!;
    mount.setAttribute('aria-pressed', 'true');
    mount.closest('.cgBay')!.setAttribute('data-active', '');
    const melee = key === 'melee';
    body.querySelector<HTMLElement>('.cgInfo')!.innerHTML = melee ? standardBlade(data) : issueChoices(data, key);
    if (!melee) return say('Select an item to change standard issue.');
    const spare = data.lockers.some((bay) => bay.grid.items.some(({ kind }) => isMelee(kind)));
    say(
      spare ? 'Choose a spare blade, then Equip melee.' : 'No spare blade. Search containers or visit a faction desk.',
    );
  }
  function cancelDrag() {
    hovering?.removeAttribute('data-accept');
    hovering = undefined;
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
    const panes = '.cgScroll,.cgKit,.cgPack';
    const scroll = Array.from(body.querySelectorAll(panes), (pane) => ({ top: pane.scrollTop, left: pane.scrollLeft }));
    const focused = body.contains(active);
    // A late answer can put a blade in the slot while its standard issue is read.
    const fitted = pocket === 'melee' ? wornBlade(data)?.id : undefined;
    const change = fitted ? undefined : pocket;
    const gear = active?.getAttribute('data-issue');
    const card = (i: number) => cells(data, data.lockers[i]!, i);
    const tool = active?.getAttribute('data-cargo-tool');
    const pack = data.lockers.findIndex((b) => b.key !== 'vessel' && b.key !== 'source' && !b.fixed);
    const other = data.lockers.findIndex((b) => b.key === 'vessel' || b.key === 'source');
    const wide = other >= 0 && data.lockers[other]!.grid.width > 7;
    body.toggleAttribute('data-solo', other < 0);
    body.toggleAttribute('data-wide', wide);
    body.innerHTML = `${other >= 0 ? card(other) : ''}<div class="cgPack">${card(pack)}${equipment(data)}</div><aside class="cgInfo" aria-label="Inspect item"></aside>`;
    const tools = manage && cargoTools(data);
    dialog.querySelector('.cgTools')?.remove();
    if (tools && manage) {
      dialog.querySelector(tools.host)!.insertAdjacentHTML('beforeend', tools.html);
      for (const control of dialog.querySelectorAll<HTMLButtonElement>('[data-cargo-tool]'))
        control.onclick = (event) => {
          event.stopPropagation();
          if (!drag && !confirming && !(event.detail > 1)) manage(control.dataset['cargoTool'] as CargoTool);
        };
    }
    available = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-cargo-tool]:enabled'));
    const { materials: stock, gearUsed } = data;
    const count = gearUsed === undefined ? '' : `Gear ${gearUsed}/${gearLimit} · `;
    total.textContent = stock === undefined ? 'Unbanked' : `${count}${full(stock)} ${goodsName('material', stock)}`;
    body.querySelectorAll(panes).forEach((pane, i) => {
      pane.scrollTop = scroll[i]?.top ?? 0;
      pane.scrollLeft = scroll[i]?.left ?? 0;
    });
    const { choice, line } = answered(data, selected, fitted ?? target, mergedInto);
    mergedInto = undefined;
    const same = !!choice && choice.slot.id === target;
    const reading = same && selected?.slot.id === target;
    // A pickup or consumption can change a stack while the confirmation dialog is open.
    const asking = confirming === 'dismantle' && same && sameBreakdown(selected, choice);
    if (change && data.kit) {
      choosePocket(change);
      if (tool || focused)
        (
          (tool ? dialog.querySelector<HTMLButtonElement>(`[data-cargo-tool="${tool}"]:enabled`) : null) ??
          body.querySelector<HTMLButtonElement>('[data-issue="' + gear + '"]:enabled') ??
          body.querySelector<HTMLButtonElement>('[data-mount="' + change + '"]')
        )?.focus();
      return;
    }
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
    if (tool && !asking) {
      const nextTool = dialog.querySelector<HTMLButtonElement>(`[data-cargo-tool="${tool}"]:enabled`);
      (nextTool ?? current ?? dialog.querySelector<HTMLButtonElement>('#cgClose')!).focus();
    } else if (focused && !asking) {
      const again = restore && same ? body.querySelector<HTMLButtonElement>(`[data-do="${restore}"]:enabled`) : null;
      (again ?? current ?? dialog.querySelector<HTMLButtonElement>('#cgClose')!).focus({ preventScroll: true });
    }
    // A fixed cell size can put the last column outside a phone's visible hold. Reveal both axes,
    // including the outer scroll area when moving between the pack and a mounted weapon.
    if (!asking && !tool) current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function submit(move: CargoMove, result?: Record<string, CargoGrid>) {
    const old = selected?.slot;
    if (
      move.from === move.to &&
      old &&
      old.id === move.item &&
      move.x === old.x &&
      move.y === old.y &&
      move.turned === !!old.turned
    )
      return say();
    if (move.to === 'source' && move.from === 'pack' && selected?.slot.locked)
      return say('Unlock this item before leaving it behind.');
    if (old && isReward(old.kind) && move.to !== 'vessel') return say('Keep faction rewards in vessel storage.');
    const shown = grids();
    const next = result ?? moveAndStack(shown, move, undefined, data.gearUsed);
    if (!next && old && splitBlocked(old, move.to, data.gearUsed))
      return say('Gear full: make room before splitting this stack.');
    if (!next) return say('That space is occupied or too small.');
    const filled = filledBy(shown[move.to]!, next[move.to]!);
    placing = false;
    mergedInto = (filled.find(({ x, y }) => x === move.x && y === move.y) ?? filled[0])?.id;
    send({ ...move, action: 'move' });
  }
  function transfer(choice: Selection) {
    if (choice.bay.fixed || !data.lockers.some((bay) => bay !== choice.bay && !bay.fixed)) return;
    const { bay, slot } = choice;
    if (isReward(slot.kind)) return say('Keep faction rewards in vessel storage.');
    if (slot.locked && bay.key === 'pack') return say('Unlock this item before leaving it behind.');
    const plan = cargoTransfer(data, bay, slot);
    if (!plan && splitBlocked(slot, 'pack', data.gearUsed))
      return say('Gear full: make room before splitting this stack.');
    if (!plan) return say('No room there. Rearrange the destination first.');
    submit(plan.move, plan.result);
  }
  function rotate({ bay, slot }: Selection) {
    if (bay.fixed || footprint(slot).width === footprint(slot).height) return;
    const move = rotation(grids(), bay, slot);
    if (move) submit(move);
    else say('No room to rotate this item.');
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
    const { mount, issue, fit } = button.dataset;
    if (data.kit && equip && (event.detail ?? 0) <= 1) {
      if (issue) {
        if (button.getAttribute('aria-pressed') === 'true') return;
        if (isUtility(issue)) return equip({ utility: issue });
        if (isThrowable(issue)) return equip({ throwable: issue });
      }
      if (fit && selected && !confirming) {
        if (fit === 'remove') return equip({ protection: fit, item: selected.slot.id });
        if (fit === 'upgrade') {
          const plan = reinforcement(data, selected.slot);
          if (!plan?.ready) return;
          placing = false;
          ask('upgrade');
          const actions = body.querySelector<HTMLElement>('.cgActions')!;
          actions.setAttribute('data-confirm', 'upgrade');
          actions.innerHTML = `<p>Spend ${plan.spend} for +${plan.next}?<br>${plan.result}</p>
            <button type="button" data-do="cancel">Cancel</button><button type="button" data-do="spend">Confirm +${plan.next}</button>`;
          actions.querySelector<HTMLButtonElement>('[data-do=cancel]')!.focus();
          say('Confirm the upgrade to spend vessel materials.');
          return;
        }
        if (fit === 'stow' && selected.bay.position === 'secondary') return equip({ gun: null, slot: 'secondary' });
        const order = fittingOrder(data, fit, selected.slot);
        if (order) return equip(order);
      }
      if (mount && placing && selected && !confirming) {
        const order = fittingOrder(data, mount, selected.slot);
        if (order) return equip(order);
      }
      if (mount === 'utility' || mount === 'throwable' || (mount === 'melee' && !wornBlade(data)))
        return choosePocket(mount);
      if (mount && button.hasAttribute('data-vacant')) {
        if (mount === 'headgear' || mount === 'armor') {
          const match = buttons().find((button) => {
            const { bay, slot } = itemOf(button);
            return !bay.fixed && isProtection(slot.kind) && protectionSlot(slot.kind) === mount;
          });
          if (!match) return say('No spare ' + mount + '. Search containers or visit a faction desk.');
          select(itemOf(match));
          match.focus();
          match.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          return say('Select Equip to issue this ' + mount + '.');
        }
        const needPrimary = body.querySelector('[data-mount=primary][data-vacant]');
        return say(
          needPrimary ? 'Choose a spare weapon, then Equip primary.' : 'Choose a spare weapon, then Equip secondary.',
        );
      }
    }
    if (button.hasAttribute('data-n')) {
      const current = itemOf(button);
      let reason;
      if (placing && selected && !confirming && !current.bay.fixed && !event.shiftKey && (event.detail ?? 0) <= 1) {
        const move = combineMove(selected.bay.key, selected.slot, current.bay.key, current.slot);
        if (move) return submit(move);
        reason = blockedStack(selected.slot, current.slot, current.bay.key);
      }
      select(current);
      if (event.shiftKey || double) return transfer(current);
      if (event.detail === 1) tapped = button;
      if (!current.bay.fixed) {
        placing = true;
        say(reason || placementHint(data, current));
      }
      return;
    }
    if (!selected || event.detail > 1) return;
    const { slot, bay } = selected;
    const action = button.dataset['do'];
    if (action === 'transfer') return transfer(selected);
    if (action === 'rotate') return rotate(selected);
    if (confirming === 'upgrade') {
      if (action === 'cancel' || action === 'spend') {
        const spend = action === 'spend' && reinforcement(data, slot)?.ready;
        select(selected);
        body.querySelector<HTMLButtonElement>('[data-fit=upgrade]')?.focus();
        if (spend) equip?.({ protection: 'upgrade', item: slot.id });
      }
      return;
    }
    if (action === 'lock' || (action === 'confirm' && confirming)) {
      returnFocus = action === 'confirm' ? undefined : action;
      return send({ action: action === 'confirm' ? 'dismantle' : action, item: slot.id, from: bay.key });
    }
    if (action === 'dismantle' && !aboard && !roomToBreak(bay.grid, slot))
      return say('No room for its materials. Free one cell first.');
    if (action === 'dismantle' || action === 'cancel') {
      placing = false;
      ask(action === 'dismantle' ? 'dismantle' : false);
      say(confirming ? 'Check the quantity before dismantling.' : undefined);
      const detail = body.querySelector<HTMLElement>('.cgInfo')!;
      detail.innerHTML = inspectCargo(data, bay, slot, !!confirming);
      detail.querySelector<HTMLButtonElement>(confirming ? '[data-do=cancel]' : '[data-do=dismantle]')?.focus();
    }
  };
  // A gun in a mount is never a grid destination. Only typed equipment orders can assign a serial.
  function placement(x: number, y: number): CargoMove | undefined {
    preview?.remove();
    if (!drag) return;
    const over = root.ownerDocument.elementFromPoint(x, y);
    hovering?.removeAttribute('data-accept');
    hovering = undefined;
    const mount = over?.closest<HTMLElement>('[data-mount]');
    if (mount && equip && body.contains(mount)) {
      const order = fittingOrder(data, mount.dataset['mount']!, drag.slot);
      if (order) {
        hovering = mount;
        mount.setAttribute('data-accept', '');
      }
      say(order ? 'Release to equip' : 'Cannot equip in this slot');
      return;
    }
    const grid = over?.closest<HTMLElement>('[data-grid]');
    if (!grid || !body.contains(grid)) return void say('Release to cancel');
    const to = data.lockers[Number(grid.dataset['grid'])]!;
    if (to.fixed) return void say('Release to cancel');
    const rect = grid.getBoundingClientRect();
    const cell = rect.width / to.grid.width;
    const { slot, bay, u, v, touch } = drag;
    const button = over?.closest<HTMLButtonElement>('.cgSlot');
    const hovered = button && itemOf(button).slot;
    const merge = hovered && combineMove(bay.key, slot, to.key, hovered);
    const matching = merge && hovered;
    const reason = !merge && hovered && blockedStack(slot, hovered, to.key);
    if (reason) {
      say(reason);
      return;
    }
    const turned = matching ? !!matching.turned : drag.turned;
    const size = footprint(slot, turned);
    const left = matching?.x ?? Math.round((x - rect.left) / cell - size.width * u);
    const top = matching?.y ?? Math.round((y - rect.top) / cell - size.height * v);
    const move = merge ?? { from: bay.key, item: slot.id, to: to.key, x: left, y: top, turned };
    const valid = !!moveAndStack(grids(), move, undefined, data.gearUsed);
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
    const order = active && hovering && fittingOrder(data, hovering.dataset['mount']!, drag.slot);
    cancelDrag();
    if (order && equip) equip(order);
    else if (move) submit(move);
    else if (active && status.textContent?.includes('Release to cancel')) say('The item stayed in place.');
  };
  function interrupted(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (drag.active) say('Placement canceled.');
    suppressClick = true;
    cancelDrag();
  }
  body.onpointercancel = interrupted;
  body.addEventListener('lostpointercapture', interrupted);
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
      navigateGrid(event, dialog, cursor, (button) => {
        const { bay, slot } = itemOf(button);
        const nearby = adjacent(bay, slot, event.key);
        return nearby && buttons().find((other) => itemOf(other).slot === nearby);
      });
    },
    true,
  );
  dialog.addEventListener('close', () => {
    cancelDrag();
    onClose?.();
  });
  return {
    /** With `item` in hand, or as if the loadout's `slot` had been pressed. */
    open(button?: HTMLButtonElement, item?: string, slot?: string) {
      origin = button;
      selected = undefined;
      ask(false);
      mergedInto = returnFocus = undefined;
      pocket = undefined;
      suppressClick = false;
      if (!dialog.open) dialog.showModal();
      draw(item);
      const mount = slot && body.querySelector<HTMLButtonElement>(`[data-mount=${slot}]`);
      if (!mount)
        return (
          body.querySelector<HTMLButtonElement>('.cgSlot[aria-pressed=true]') ??
          dialog.querySelector<HTMLButtonElement>('#cgClose')!
        ).focus({ preventScroll: true });
      mount.scrollIntoView({ block: 'nearest' });
      mount.focus();
      mount.click();
    },
    update(next: CargoPanel) {
      if (dialog.open) draw(selected?.slot.id, next);
      else data = next;
    },
    notice(message: string) {
      say(message);
    },
    get moving() {
      return !!drag;
    },
    get openNow() {
      return dialog.open;
    },
  };
}
