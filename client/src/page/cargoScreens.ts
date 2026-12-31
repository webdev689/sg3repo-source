import { activeControl } from './pageMotion.ts';
import { vessel } from '../../../shared/crew/cargo.ts';
import { protectionSlots } from '../../../shared/crew/protection.ts';
import { meleeSlot } from '../../../shared/crew/melee.ts';
import { type GearBoard } from '../../../shared/crew/gearDesk.ts';
import { equippedKey, gearCount, packSize, storageLimit } from '../../../shared/crew/storage.ts';
import { cargoCommand, quickCargo, samePack } from '../../../shared/fieldCargo.ts';
import { cargoDesk } from './cargoDesk.ts';
import { type CargoPanel, type Locker, cells, packCount } from './cargoPanel.ts';
import { fetchCatalog, type Catalog } from './fieldArmory.ts';
import type { Menus } from './menu.ts';
import { fieldInventory, inspectItem, repacked, worded } from './pauseInventory.ts';
import type { CargoView, Paused } from '../platform/messages.ts';

export function stores(board: GearBoard, id: string, book: Catalog): CargoPanel {
  const grids = board.storage;
  const person = board.crew.find((person) => person.id === id)!;
  const fixed = grids[equippedKey(id)];
  const ready = board.cargo.reduce(
    (sum, entry) => (entry.hold === vessel && entry.item === 'material' && !entry.locked ? sum + entry.count : sum),
    0,
  );
  const lockers: Locker[] = [
    { key: 'vessel', name: 'Vessel', grid: grids['vessel']! },
    { key: id, name: person.call + ' · ' + packSize(person).name, grid: grids[id]! },
  ];
  for (const position of ['primary', 'secondary'] as const) {
    const key = equippedKey(id, position);
    const grid = grids[key];
    if (grid)
      lockers.push({ key, name: position === 'primary' ? 'Primary' : 'Secondary', grid, fixed: true, position });
  }
  for (const slot of protectionSlots) {
    const key = slot + '-' + id,
      grid = grids[key];
    if (grid) lockers.push({ key, name: slot === 'armor' ? 'Armor' : 'Headgear', grid, fixed: true, protection: slot });
  }
  const key = meleeSlot(id);
  if (grids[key]) lockers.push({ key, name: 'Melee', grid: grids[key], fixed: true, melee: true });
  const used = Math.max(gearCount(grids), board.gearUsed ?? 0);
  const excess = used - storageLimit;
  const notice =
    excess > 0
      ? `Sell or dismantle ${excess} spare ${excess === 1 ? 'item' : 'items'} before your next mission.`
      : undefined;
  return {
    lockers,
    ...(fixed && !person.loan && { kit: { person, supplies: board.supplies } }),
    materials: ready,
    gearUsed: used,
    book,
    ...(board.pledge && { foundry: board.pledge }),
    ...(notice && { notice }),
  };
}

export function fieldPanel(view: CargoView, run: Paused, book?: Catalog): CargoPanel {
  const size = view.pack.width === 5 ? 'Small' : view.pack.width === 6 ? 'Medium' : 'Large';
  const lockers: Locker[] = [{ key: 'pack', name: (run.soldier?.call || 'Pack') + ' · ' + size, grid: view.pack }];
  if (view.source) lockers.unshift({ key: 'source', name: view.label, grid: view.source });
  return {
    lockers,
    ...(view.source && { canTake: quickCargo(view) !== null }),
    ...(!run.shared && { notice: 'Your pack and wallet stay unchanged in training.' }),
    ...(book && { book }),
    ...(run.pledge && { foundry: run.pledge }),
  };
}

/** The strip over the pack, once the pack is `cargo`: what each slot has and how much, and what is read of the one
 *  marked. */
function recount(panel: ParentNode, run: Paused, cargo: CargoView): void {
  const { equipment } = fieldInventory(repacked(run, cargo));
  // The presses on the slots read these same items.
  for (const [i, item] of fieldInventory(run).equipment.entries()) {
    const before = worded(item).said;
    Object.assign(item, equipment[i]);
    const { text, said } = worded(item);
    const slot = said !== before && panel.querySelector('#equip' + item.id);
    if (!slot) continue;
    slot.innerHTML = text;
    slot.setAttribute('aria-label', said);
    slot.classList.toggle('pEmpty', !item.available);
    if (slot.getAttribute('aria-pressed') === 'true') panel.querySelector('#itemInfo')!.innerHTML = inspectItem(item);
  }
}

export function bindCargo(menu: Menus, run: Paused) {
  if (!run.cargo) return;
  const root = menu.part('pause');
  const button = menu.part<HTMLButtonElement>('sortPack');
  const mini = menu.part('packGrid');
  const label = menu.part('cgCount');
  let view = run.cargo;
  let opener: string | undefined;
  let book: Catalog | undefined;
  const modal = cargoDesk(
    root,
    fieldPanel(view, run),
    (order) => {
      const command = cargoCommand(view, order);
      if (command !== null) menu.choose({ kind: 'cargo', command });
    },
    () => {
      if (!activeControl(root)) return;
      if (view.source) return menu.resume();
      const index = view.pack.items.findIndex((item) => item.id === opener);
      const slot = mini.querySelectorAll<HTMLButtonElement>('.cgSlot')[index];
      (slot ?? button).focus({ preventScroll: true });
    },
    undefined,
    (tool) => {
      const command = tool === 'take' && quickCargo(view);
      if (typeof command === 'number') menu.choose({ kind: 'cargo', command });
    },
  );
  const show = (next: CargoView) => {
    // A Medpatch or Frag spent beside the pack changes the strip alone: a drag or a focused cell under it stays.
    const counted = next !== view && samePack(next, view);
    view = next;
    recount(root, run, view);
    if (counted) return;
    const data = fieldPanel(view, run, book);
    label.textContent = packCount(view.pack);
    mini.innerHTML = cells(data, data.lockers.at(-1)!, 0, true);
    mini.querySelectorAll<HTMLButtonElement>('.cgSlot').forEach((slot, i) => {
      slot.onclick = () => {
        opener = view.pack.items[i]!.id;
        modal.open(slot, opener);
      };
    });
    modal.update(data);
  };
  button.onclick = () => {
    opener = undefined;
    modal.open(button);
  };
  show(view);
  if (view.source?.items.length) {
    const { opened, pad } = view;
    queueMicrotask(() => {
      if (
        activeControl(root) &&
        !modal.openNow &&
        view.pad === pad &&
        view.opened === opened &&
        view.source?.items.length
      )
        modal.open(button);
    });
  }
  void fetchCatalog().then(
    (result) => {
      book = result;
      if (activeControl(root)) show(view);
    },
    () => undefined,
  );
  return show;
}
