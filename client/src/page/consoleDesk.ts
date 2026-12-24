// The crew console as the player works it: a Starfarer and a weapon chosen, and the weapon handed to them.
import { type GearBoard, gearDesk } from '../../../shared/crew/gearDesk.ts';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import { localCrew } from '../../../shared/crew/starfarer.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { consoleBoard, gunName, modelOf, noOneAboard } from './consolePanel.ts';
import type { CrewBook } from './crewBook.ts';
import { type Catalog, fetchCatalog } from './fieldArmory.ts';
import { inspect } from './inspect.ts';
import type { PanelCue } from './panelSound.ts';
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

export function consoleDesk({ root, listing, data, crew, sound, notify, closeModal, carry, fail }: Desk) {
  let board: GearBoard | null = null;
  let book: Catalog | undefined;
  let loading = false;
  let [who, gun] = ['', ''];
  const read = () => gearDesk(crew.open, data.commander);
  const leave = () => root.querySelector<HTMLElement>('#evExit')!.focus({ preventScroll: true });
  const carried = (id: string) => board?.guns.find(({ carrier }) => carrier === id)?.id;

  function present(focus?: 'who' | 'gun') {
    if (!board || !book) return;
    listing.innerHTML = consoleBoard(data, localCrew(crew.open, data.commander), board, book, who, gun);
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
        present('gun');
      };
    const photo = listing.querySelector<HTMLCanvasElement>('#sfCard canvas');
    if (photo) {
      draw(photo, who);
      inspect(root, '#sf');
    }
    if (gun) inspect(root, '#sfGun');
    const equip = listing.querySelector<HTMLButtonElement>('#cnEquip');
    if (equip) equip.onclick = hand;
    const master = listing.querySelector<HTMLButtonElement>('#cnMaster');
    if (master) master.onclick = raise;
    if (focus) listing.querySelector<HTMLElement>(`[data-${focus}][aria-pressed=true]`)?.focus({ preventScroll: true });
  }
  function choose(id: string) {
    who = id;
    gun = carried(id) ?? gun;
    present('who');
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
      board = read();
      present('gun');
      sound('menu.wear');
      notify(`${person.call} carries the ${weapon}.`);
    });
  }
  function raise() {
    if (!board || !book) return;
    const chosen = board.guns.find(({ id }) => id === gun)!;
    const { name } = modelOf(board, book, chosen);
    void carry({ desk: 'mastery', order: { revision: board.revision, variant: chosen.variant } }, () => {
      board = read();
      present('gun');
      // Another full bar is claimed by the same button.
      listing.querySelector<HTMLElement>('#cnMaster:enabled')?.focus({ preventScroll: true });
      sound('court.buy');
      notify(`${name} mastery is now level ${chosen.mastery.level + 1}.`);
    });
  }
  function update(message = '') {
    if (!root.isConnected || loading) return;
    try {
      const fresh = read();
      if (!fresh?.pledge) {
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
      if (fresh.revision === board?.revision) return;
      closeModal();
      board = fresh;
      if (!fresh.crew.some(({ id }) => id === who)) who = fresh.crew[0]?.id ?? '';
      if (!fresh.guns.some(({ id }) => id === gun)) gun = carried(who) ?? fresh.guns[0]?.id ?? '';
      present('who');
      if (!who) leave();
      if (message) notify(message);
    } catch (error) {
      board = null;
      fail(error);
    }
  }
  return {
    update,
    refresh: () => undefined,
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
        present('gun');
      }
      return true;
    },
  };
}
