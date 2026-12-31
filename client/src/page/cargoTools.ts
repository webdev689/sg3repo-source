import {
  firstFit,
  moveCargo,
  type CargoGrid,
  footprint,
  stackLimit,
  stackSpace,
  type CargoSlot,
} from '../../../shared/cargo.ts';
import { organizeStorage, type Organization } from '../../../shared/crew/storage.ts';
import type { CargoPanel, cargoTransfer } from './cargoPanel.ts';
import { filledBy, type Selection } from './cargoSelection.ts';
import { shortCount } from './quantity.ts';

export type CargoTool = Organization | 'take';

/** The pack and the vessel each keep their layout. Preview the same order the crew book will apply. */
export function cargoTools(data: CargoPanel) {
  const button = (key: CargoTool, label: string, hint: string, enabled: boolean) =>
    `<button type="button" data-cargo-tool="${key}" title="${hint}" aria-label="${label}. ${hint}"${enabled ? '' : ' disabled'}>${label}</button>`;
  const first = data.lockers[0]!;
  if (first.key === 'source') {
    const label = !first.grid.items.length ? 'Empty' : data.canTake ? 'Take what fits' : 'No room';
    return { host: '.cgBay', html: button('take', label, 'Leave the rest here', !!data.canTake) };
  } else if (first.key === 'vessel') {
    const other = data.lockers[1]!;
    const { moved, freed } = organizeStorage({ vessel: first.grid, [other.key]: other.grid }, other.key, 'stack');
    const loose = other.grid.items.filter((item) => !item.locked).length;
    const detail = moved
      ? `Combine matching stacks in each hold. Free ${freed} ${freed === 1 ? 'cell' : 'cells'}`
      : 'No matching partial stacks';
    const actions =
      button('stack', 'Stack all', detail, moved > 0) +
      button(
        'stow',
        'Stow unlocked' + (loose ? ' (' + loose + ')' : ''),
        'Move unlocked pack contents to vessel storage',
        loose > 0,
      );
    return { host: '.sfTop', html: `<div class="cgTools" role="group" aria-label="Organize storage">${actions}</div>` };
  }
  return;
}

/** Show incoming cells and stack increases before sending an order. */
export function markTransfer(data: CargoPanel, plan: ReturnType<typeof cargoTransfer>) {
  const filled = plan && filledBy(plan.destination.grid, plan.result[plan.destination.key]!);
  const recipients = new Map(filled?.map(({ id, count }) => [id, count]));
  let arrival: { host: string; html: string } | undefined;
  if (plan) {
    const { destination, result } = plan;
    // The shared move appends at most one new stack after topping up existing ones.
    const added = result[destination.key]!.items[destination.grid.items.length];
    if (added) {
      const { width, height } = footprint(added, added.turned);
      const area = `${added.y + 1}/${added.x + 1}/span ${height}/span ${width}`;
      arrival = {
        host: '[data-grid="' + data.lockers.indexOf(destination) + '"]',
        html: `<i class="cgArrival" aria-hidden="true" style="grid-area:${area}">+${shortCount(String(added.count), true)}</i>`,
      };
    }
  }
  return { recipients, arrival };
}

// A deployed serial must come home intact. When the player grabs it first, move the fresh
// units onto it instead. The room still validates the transfer and tracks what was found.
export function combineMove(from: string, slot: CargoSlot, to: string, target: CargoSlot) {
  const move = (item: CargoSlot, onto: CargoSlot) => ({
    from,
    item: item.id,
    to,
    x: onto.x,
    y: onto.y,
    turned: !!onto.turned,
  });
  if (stackSpace(slot, target, to)) return move(slot, target);
  if (from === 'pack' && to === from && target.count < stackLimit(target) && stackSpace(target, slot, to))
    return move(target, slot);
  return;
}

export function blockedStack(slot: CargoSlot, hovered: CargoSlot, to: string) {
  if (hovered === slot || hovered.kind !== slot.kind || stackLimit(slot, to) <= 1) return;
  if (hovered.tier !== slot.tier) return 'Different grades stay separate.';
  if (!!hovered.locked !== !!slot.locked) return 'Locked and unlocked items stay separate.';
  if (hovered.count >= stackLimit(slot, to)) return 'That stack is full.';
  return 'Keep these stacks separate.';
}

export function rotation(grids: Record<string, CargoGrid>, bay: Selection['bay'], slot: CargoSlot) {
  const move = { from: bay.key, to: bay.key, item: slot.id, x: slot.x, y: slot.y, turned: !slot.turned };
  if (moveCargo(grids, move)) return move;
  const grid = { ...bay.grid, items: bay.grid.items.filter((i) => i !== slot) };
  const pos = firstFit(grid, { ...slot, turned: !slot.turned });
  if (pos && !!pos.turned !== !!move.turned) return;
  return pos ? { ...move, x: pos.x, y: pos.y } : undefined;
}

export function placementHint(data: CargoPanel, current: Selection) {
  const matching = data.lockers.some(
    (bay) => !bay.fixed && bay.grid.items.some((other) => combineMove(current.bay.key, current.slot, bay.key, other)),
  );
  return matching
    ? 'Choose a matching stack to combine, or select a free cell.'
    : 'Select a free cell or drag the item into place.';
}

export type Drag<Control> = Selection & {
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
  button: Control;
  active: boolean;
};
