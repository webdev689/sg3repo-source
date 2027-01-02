import { liveBadge } from './commanderBanner.ts';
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
    training: !run.shared,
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

/** Search and mining use only the cargo dialog. Ordinary pause owns a separate strip and a miniature pack. */
export function bindCargo(menu: Menus, run: Paused, looting = false) {
  if (!run.cargo) return;
  if (looting) {
    menu.panel.className = 'view-paused view-loot';
    menu.panel.innerHTML = '<div id="pause"></div>';
  }
  const root = menu.part('pause');
  const strip = looting
    ? null
    : {
        button: menu.part<HTMLButtonElement>('sortPack'),
        mini: menu.part('packGrid'),
        label: menu.part('cgCount'),
      };
  let view = run.cargo;
  let opener: string | undefined;
  let book: Catalog | undefined;
  const controls = run.pad
    ? 'D-pad to move · A to select · LB / RB for details'
    : run.touch
      ? 'Tap to select · Hold and drag to place'
      : 'Drag to place · Shift + click to transfer · R to rotate';
  const panel = () => ({ ...fieldPanel(view, run, book), ...(looting && { controls }) });
  const modal = cargoDesk(
    root,
    panel(),
    (order) => {
      const command = cargoCommand(view, order);
      if (command !== null) menu.choose({ kind: 'cargo', command });
    },
    () => {
      if (!activeControl(root)) return;
      if (!strip || view.source) return menu.resume();
      const index = view.pack.items.findIndex((item) => item.id === opener);
      const slot = strip.mini.querySelectorAll<HTMLButtonElement>('.cgSlot')[index];
      (slot ?? strip.button).focus({ preventScroll: true });
    },
    undefined,
    (tool) => {
      const command = tool === 'take' && quickCargo(view);
      if (typeof command === 'number') menu.choose({ kind: 'cargo', command });
    },
  );
  const draw = () => {
    const data = panel();
    if (strip) {
      strip.label.textContent = packCount(view.pack);
      strip.mini.innerHTML = cells(data, data.lockers.at(-1)!, 0, true);
      strip.mini.querySelectorAll<HTMLButtonElement>('.cgSlot').forEach((slot, i) => {
        slot.onclick = () => {
          opener = view.pack.items[i]!.id;
          modal.open(slot, opener);
        };
      });
    }
    modal.update(data);
  };
  if (strip) {
    strip.button.onclick = () => {
      opener = undefined;
      modal.open(strip.button);
    };
    draw();
  } else {
    const card = menu.part<HTMLDialogElement>('cgCard');
    const source = view.source!;
    card.style.setProperty('--source-cols', String(source.width));
    card.style.setProperty('--pack-cols', String(view.pack.width));
    card.style.setProperty('--depth', String(Math.max(5, view.pack.height, source.height + 1)));
    const status = run.shared && !run.alone ? liveBadge(run.returnIn) : '<strong class="pPaused">Paused</strong>';
    card.querySelector('.sfTop')!.insertAdjacentHTML('beforeend', status);
    modal.open();
  }
  // An ordinary search needs no armory download. A gun can also arrive on a subsequent room update.
  let fetching = false;
  function loadWeapon() {
    if (
      book ||
      fetching ||
      ![view.pack, view.source].some((grid) => grid?.items.some((item) => item.kind === 'weapon'))
    )
      return;
    fetching = true;
    void fetchCatalog().then(
      (result) => {
        book = result;
        // Never replace the pointer's target on a late art response. A stock change still wins immediately.
        const ready = () => {
          if (!activeControl(root) || (looting && !modal.openNow)) return;
          if (modal.moving) setTimeout(ready, 80);
          else draw();
        };
        ready();
      },
      () => {
        fetching = false;
      },
    );
  }
  loadWeapon();
  return (next: CargoView) => {
    // Losing reach or changing soldiers must retire this visit, even when a late reply still names the old source.
    const stale = looting && (!next.source || next.pad !== view.pad || next.opened !== view.opened);
    if (stale) return root.querySelector<HTMLDialogElement>('#cgCard[open]')?.close();
    const counted = samePack(next, view);
    view = next;
    if (strip) recount(root, run, view);
    if (!counted) draw();
    loadWeapon();
  };
}
