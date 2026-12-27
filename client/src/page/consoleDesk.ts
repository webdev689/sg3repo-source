// The crew console as the player works it: a Starfarer and a weapon chosen, and the weapon handed to them.
import { openWorkshop } from './workshopDesk.ts';
import { cargoDesk } from './cargoDesk.ts';
import { stores } from './cargoScreens.ts';
import { type GearBoard, gearDesk } from '../../../shared/crew/gearDesk.ts';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import { type Quarters, quarters, type QuartersOrder } from '../../../shared/crew/quarters.ts';
import { localCrew } from '../../../shared/crew/starfarer.ts';
import { type Throwable, throwables, type Utility } from '../../../shared/crew/supplies.ts';
import { drills } from '../../../shared/crew/training.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { consoleBoard, gunName, modelOf, noOneAboard } from './consolePanel.ts';
import type { CrewBook } from './crewBook.ts';
import { type Catalog, fetchCatalog } from './fieldArmory.ts';
import { deskTime } from './envoyPanel.ts';
import { inspect } from './inspect.ts';
import type { PanelCue } from './panelSound.ts';
import { pressed, resting } from './quartersPanel.ts';
import { drawStarfarer } from './starfarerArt.ts';

/** What the console works with of the screen it is open on (`envoyScreen.ts`). */
export interface Desk {
  readonly root: HTMLElement;
  readonly listing: HTMLElement;
  readonly data: EnvoyMenu;
  readonly crew: CrewBook;
  readonly sound: (cue: PanelCue) => void;
  readonly notify: (message: string) => void;
  /** Closes the dialog open over the board, as the board changes under it. */
  readonly closeModal: () => void;
  readonly carry: (order: CrewOrder, done: () => void) => Promise<void>;
  /** Says why the board cannot be shown, with a way to try again. */
  readonly fail: (error: unknown) => void;
}

type Unrevised = QuartersOrder extends infer Each
  ? Each extends QuartersOrder
    ? Omit<Each, 'revision'>
    : never
  : never;

export function consoleDesk({ root, listing, data, crew, sound, notify, closeModal, carry, fail }: Desk) {
  let board: GearBoard | null = null;
  let life: Quarters | null = null;
  /** Who was off duty as the board was drawn. */
  let off = '';
  let book: Catalog | undefined;
  let loading = false;
  let drawn = false;
  let [who, gun] = ['', ''];
  const read = () => {
    board = gearDesk(crew.open, data.commander);
    life = quarters(crew.open, data.commander);
  };
  const resters = () => (life?.bunks ?? []).flatMap((bunk) => (resting(bunk, crew.now()) ? [bunk.id] : [])).join();
  const leave = () => root.querySelector<HTMLElement>('#evExit')!.focus({ preventScroll: true });
  const carried = (id: string) => board?.guns.find(({ carrier }) => carrier === id)?.id;

  /** Draws the board, with the focus on what `focus` finds in it. */
  function present(focus = '') {
    if (!board || !life || !book) return;
    off = resters();
    const view = { crew: localCrew(crew.open, data.commander), board, life, now: crew.now(), who, gun };
    listing.innerHTML = consoleBoard(data, view, book);
    const draw = (canvas: HTMLCanvasElement, id: string) => {
      const person = board!.crew.find((each) => each.id === id)!;
      void drawStarfarer(canvas, person, 'portrait').catch(() => (canvas.hidden = true));
    };
    for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-who]')) {
      const id = button.dataset['who']!;
      draw(button.querySelector('canvas')!, id);
      button.onclick = () => choose(id);
    }
    for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-gun]'))
      button.onclick = () => {
        gun = button.dataset['gun']!;
        present(chosen('gun'));
      };
    const photo = listing.querySelector<HTMLCanvasElement>('#sfCard canvas');
    if (photo) {
      draw(photo, who);
      inspect(root, '#sf');
    }
    if (gun) inspect(root, '#sfGun');
    for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-utility][aria-pressed=false]'))
      button.onclick = () => issue({ utility: button.dataset['utility'] as Utility });
    for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-throwable][aria-pressed=false]'))
      button.onclick = () => issue({ throwable: button.dataset['throwable'] as Throwable });
    const storage = listing.querySelector<HTMLButtonElement>('#cgOpen');
    if (storage) {
      let pending = false;
      const desk = cargoDesk(
        listing,
        stores(board, who, book),
        (cargo) => {
          if (!board || !book) return;
          if (pending) return desk.notice('Waiting for the crew console.');
          pending = true;
          desk.notice('Updating storage…');
          void carry({ desk: 'gear', order: { id: who, revision: board.revision, cargo } }, () => {
            read();
            if (!board || !book) return;
            if (!board.guns.some((entry) => entry.id === gun)) gun = carried(who) ?? board.guns[0]?.id ?? '';
            if (desk.openNow) desk.update(stores(board, who, book));
            else present('#cgOpen');
            sound('menu.wear');
          }).finally(() => {
            pending = false;
          });
        },
        () => {
          if (storage.isConnected) present('#cgOpen');
        },
      );
      storage.onclick = () => desk.open(storage, gun);
    }
    const equip = listing.querySelector<HTMLButtonElement>('#cnEquip');
    if (equip) equip.onclick = hand;
    const bench = listing.querySelector<HTMLButtonElement>('#cnWorkshop');
    if (bench)
      bench.onclick = () => {
        const show = listing.querySelector<HTMLDialogElement>('#wk')!;
        openWorkshop(
          show,
          board!,
          book!,
          gun,
          who,
          async (order) => {
            let next: GearBoard | null = null;
            await carry({ desk: 'workshop', order }, () => {
              read();
              next = board;
              sound('menu.wear');
            });
            if (!next) throw Error('Reopen the workshop to check stock.');
            return next;
          },
          (chosenGun, pack) => {
            read();
            gun = chosenGun;
            if (pack) who = pack;
            present('#cnWorkshop');
          },
        );
      };
    const dossier = listing.querySelector<HTMLDialogElement>('#sfGunCard');
    if (bench && dossier) {
      const change = document.createElement('button');
      change.className = 'evPrimary';
      change.type = 'button';
      change.textContent = 'Open workshop';
      change.onclick = () => {
        dossier.close();
        bench.click();
      };
      dossier.querySelector('.sfGunFile')?.append(change);
    }
    const master = listing.querySelector<HTMLButtonElement>('#cnMaster');
    if (master) master.onclick = raise;
    const bunk = life.bunks.find(({ id }) => id === who);
    for (const drill of drills) {
      const button = listing.querySelector<HTMLButtonElement>(`[data-drill=${drill}]`);
      if (button && bunk)
        button.onclick = () => {
          const kept = pressed(bunk, drill);
          const said = kept.includes(drill) ? `learned ${drill}` : `set ${drill} aside`;
          live({ kind: 'train', id: who, drills: kept }, `[data-drill=${drill}]`, said);
        };
    }
    for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-mentor]')) {
      const mentor = button.dataset['mentor']!;
      const said = mentor ? `trains with ${button.textContent}` : 'trains alone';
      button.onclick = () => live({ kind: 'mentor', id: who, mentor }, `[data-mentor="${mentor}"]`, said);
    }
    for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-fallen]')) {
      const { fallen, author } = button.dataset;
      button.onclick = () => live({ kind: 'reply', id: author!, fallen: fallen! }, '#sfOpen', 'left a reply');
    }
    if (focus) listing.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }
  const chosen = (row: 'who' | 'gun') => `[data-${row}][aria-pressed=true]`;
  /** Does an order of the quarters, then says what its Starfarer did, with the focus left on `focus`. */
  function live(order: Unrevised, focus: string, said: string) {
    if (!board) return;
    const person = board.crew.find(({ id }) => id === order.id)!;
    void carry({ desk: 'quarters', order: { ...order, revision: board.revision } }, () => {
      read();
      present(focus);
      sound('menu.wear');
      notify(`${person.call} ${said}.`);
    });
  }
  function choose(id: string) {
    who = id;
    gun = carried(id) ?? gun;
    present(chosen('who'));
  }
  function hand() {
    if (!board || !book) return;
    const person = board.crew.find(({ id }) => id === who)!;
    const weapon = gunName(
      board,
      book,
      board.guns.find(({ id }) => id === gun)!,
    );
    void carry({ desk: 'gear', order: { revision: board.revision, id: who, gun } }, () => {
      read();
      present(chosen('gun'));
      sound('menu.wear');
      notify(`${person.call} carries the ${weapon}.`);
    });
  }
  function issue(slot: { utility: Utility } | { throwable: Throwable }) {
    if (!board) return;
    const { call } = board.crew.find(({ id }) => id === who)!;
    void carry({ desk: 'gear', order: { revision: board.revision, id: who, ...slot } }, () => {
      read();
      const [[kind, chosen]] = Object.entries(slot) as [[string, string]];
      present(`[data-${kind}=${chosen}]`);
      sound('menu.wear');
      const names = { medkit: 'Medpatches', repairTool: 'the Repair Tool', frag: 'Frags' };
      const name =
        'utility' in slot
          ? names[slot.utility]
          : slot.throwable === 'frag'
            ? names.frag
            : `${throwables[slot.throwable]} grenades`;
      notify(`${call} carries ${name}.`);
    });
  }
  function raise() {
    if (!board || !book) return;
    const model = board.guns.find(({ id }) => id === gun)!;
    const { name } = modelOf(board, book, model);
    void carry({ desk: 'mastery', order: { revision: board.revision, variant: model.variant } }, () => {
      read();
      present(chosen('gun'));
      // Another full bar is claimed by the same button.
      listing.querySelector<HTMLElement>('#cnMaster:enabled')?.focus({ preventScroll: true });
      sound('court.buy');
      notify(`${name} mastery is now level ${model.mastery.level + 1}.`);
    });
  }
  function update(message = '') {
    if (!root.isConnected || loading) return;
    try {
      const shown = board?.revision;
      read();
      if (!board?.pledge) {
        listing.innerHTML = noOneAboard;
        return leave();
      }
      if (!book) {
        loading = true;
        listing.innerHTML = '<p class="evLoading" role="status">Checking the armory…</p>';
        leave();
        void fetchCatalog()
          .then((catalog) => (book = catalog))
          .finally(() => (loading = false))
          .then(() => update(), fail);
        return;
      }
      if (drawn && board.revision === shown) return;
      closeModal();
      if (!board.crew.some(({ id }) => id === who)) who = board.crew[0]?.id ?? '';
      if (!board.guns.some(({ id }) => id === gun)) gun = carried(who) ?? board.guns[0]?.id ?? '';
      present(chosen('who'));
      drawn = true;
      if (!who) leave();
      if (message) notify(message);
    } catch (error) {
      [board, drawn] = [null, false];
      fail(error);
    }
  }
  return {
    update,
    /** Each second: the time until the chosen Starfarer is back, and the board anew as someone is. */
    refresh() {
      if (!drawn || root.querySelector('dialog[open]')) return;
      if (resters() !== off)
        return present(document.activeElement?.hasAttribute('data-gun') ? chosen('gun') : chosen('who'));
      for (const timer of listing.querySelectorAll<HTMLElement>('[data-until]'))
        timer.textContent = deskTime(Number(timer.dataset['until']), crew.now());
    },
    /** Along the row the focus is in: the weapons', or the Starfarers'. */
    cycle(direction: number) {
      if (!board) return false;
      const guns = document.activeElement?.hasAttribute('data-gun');
      const row = guns ? board.guns : board.crew;
      const place = row.findIndex(({ id }) => id === (guns ? gun : who));
      const next = row[(place + direction + row.length) % row.length]?.id;
      if (!next) return false;
      if (!guns) choose(next);
      else {
        gun = next;
        present(chosen('gun'));
      }
      return true;
    },
  };
}
