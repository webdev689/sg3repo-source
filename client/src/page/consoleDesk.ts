import { activeControl } from './pageMotion.ts';
// The crew console as the player works it: a Starfarer and a weapon chosen, and the weapon handed to them.
import { openWorkshop } from './workshopDesk.ts';
import type { EquipRequest } from './cargoLoadout.ts';
import { cargoDesk } from './cargoDesk.ts';
import { stores } from './cargoScreens.ts';
import { type GearBoard, gearDesk } from '../../../shared/crew/gearDesk.ts';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import { type Quarters, quarters, type QuartersOrder } from '../../../shared/crew/quarters.ts';
import { localCrew } from '../../../shared/crew/starfarer.ts';
import { type Throwable, throwables, type Utility, utilities } from '../../../shared/crew/supplies.ts';
import { drills } from '../../../shared/crew/training.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { modelOf } from './consoleLoadout.ts';
import { consoleBoard, gunName, noOneAboard } from './consolePanel.ts';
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
  /** Draws the board anew, once no dialog is open over it. */
  readonly redraw: (draw: () => void) => void;
  /** Does an order, then `done`. Gives why it was refused, which the player has been told, or nothing. */
  readonly carry: (order: CrewOrder, done: () => void) => Promise<string>;
  /** Says why the board cannot be shown, with a way to try again. */
  readonly fail: (error: unknown) => void;
}

type Unrevised = QuartersOrder extends infer Each
  ? Each extends QuartersOrder
    ? Omit<Each, 'revision'>
    : never
  : never;

export function consoleDesk({ root, listing, data, crew, sound, notify, redraw, carry, fail }: Desk) {
  let board: GearBoard | null = null;
  let life: Quarters | null = null;
  /** Who was off duty as the board was drawn. */
  let off = '';
  let book: Catalog | undefined;
  let loading = false;
  let drawn = false;
  let [who, gun] = ['', ''];
  let storage: ReturnType<typeof cargoDesk> | undefined;
  let storageOwner = '';
  let workshop: ReturnType<typeof openWorkshop> | undefined;
  /** Reads the crew as it is now, and chooses anew where who or what was chosen is gone. */
  const read = () => {
    board = gearDesk(crew.open, data.commander);
    life = quarters(crew.open, data.commander);
    const [people = [], guns = []] = [board?.crew, board?.guns];
    if (!people.some(({ id }) => id === who)) who = people[0]?.id ?? '';
    if (!guns.some(({ id }) => id === gun)) gun = carried(who) ?? guns[0]?.id ?? '';
  };
  const resters = () => (life?.bunks ?? []).flatMap((bunk) => (resting(bunk, crew.now()) ? [bunk.id] : [])).join();
  const leave = () => root.querySelector<HTMLElement>('#evExit')!.focus({ preventScroll: true });
  const carried = (id: string) => board?.guns.find(({ carrier, slot }) => carrier === id && slot !== 'secondary')?.id;

  /** Shows the crew as it was last read: in the storage or the workshop where either is open, else on the board. */
  function show(...focus: string[]) {
    if (storage?.openNow && storageOwner !== who) {
      // Another session retired the owner. Do not retarget taps or a pending confirmation to another pack.
      listing.querySelector<HTMLDialogElement>('#cgCard')!.close();
      present(chosen('who'));
      if (!who) leave();
    } else if (storage?.openNow) storage.update(stores(board!, who, book!));
    else if (workshop?.openNow) workshop.update(board!);
    else redraw(() => present(...focus));
  }
  /** Draws the board, with the focus on the first of `focus` that finds anything in it. */
  function present(...focus: string[]) {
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
    storage = workshop = undefined;
    const pack = listing.querySelector<HTMLButtonElement>('#cgOpen');
    if (pack) {
      let opener = '#cgOpen';
      const change = (request: EquipRequest) => {
        if (!board) return;
        desk.notice('Updating loadout…');
        void carry({ desk: 'gear', order: { ...request, id: who, revision: board.revision } }, () => {
          if ('gun' in request && request.gun) gun = request.gun;
          read();
          show('#cgOpen');
          desk.notice('Loadout updated.');
          sound('menu.wear');
        }).then((refused) => {
          if (refused) desk.notice(refused);
        });
      };
      const desk = cargoDesk(
        listing,
        stores(board, who, book),
        (cargo) => {
          if (!board) return;
          desk.notice('Updating storage…');
          void carry({ desk: 'gear', order: { id: who, revision: board.revision, cargo } }, () => {
            read();
            show('#cgOpen');
            sound('menu.wear');
          });
        },
        () => {
          if (activeControl(pack)) present(opener);
        },
        change,
      );
      storage = desk;
      storageOwner = who;
      pack.onclick = () => {
        opener = '#cgOpen';
        desk.open(pack, gun);
      };
      for (const button of listing.querySelectorAll<HTMLButtonElement>('[data-gear]'))
        button.onclick = () => {
          const slot = button.dataset['gear']!;
          opener = `[data-gear=${slot}]`;
          desk.open(button, undefined, slot);
        };
    }
    const equip = listing.querySelector<HTMLButtonElement>('#cnEquip');
    if (equip) equip.onclick = () => hand();
    const alternate = listing.querySelector<HTMLButtonElement>('#cnSecondary');
    if (alternate) alternate.onclick = () => hand('secondary');
    const bench = listing.querySelector<HTMLButtonElement>('#cnWorkshop');
    if (bench)
      bench.onclick = () => {
        workshop = openWorkshop(
          listing.querySelector<HTMLDialogElement>('#wk')!,
          board!,
          book!,
          gun,
          who,
          async (order) => {
            const refused = await carry({ desk: 'workshop', order }, () => {
              read();
              sound('menu.wear');
            });
            if (refused) throw Error(refused);
            return board!;
          },
          (chosenGun, person) => {
            gun = chosenGun;
            if (person) who = person;
            read();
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
    const found = focus.map((selector) => listing.querySelector<HTMLElement>(selector)).find(Boolean);
    found?.focus({ preventScroll: true });
  }
  const chosen = (row: 'who' | 'gun') => `[data-${row}][aria-pressed=true]`;
  /** Does an order of the quarters, then says what its Starfarer did, with the focus left on `focus`. */
  function live(order: Unrevised, focus: string, said: string) {
    if (!board) return;
    const person = board.crew.find(({ id }) => id === order.id)!;
    void carry({ desk: 'quarters', order: { ...order, revision: board.revision } }, () => {
      read();
      show(focus);
      sound('menu.wear');
      notify(`${person.call} ${said}.`);
    });
  }
  function choose(id: string) {
    who = id;
    gun = carried(id) ?? gun;
    present(chosen('who'));
  }
  function hand(slot: 'primary' | 'secondary' = 'primary') {
    if (!board || !book) return;
    const person = board.crew.find(({ id }) => id === who)!;
    const weapon = gunName(
      board,
      book,
      board.guns.find(({ id }) => id === gun)!,
    );
    void carry(
      { desk: 'gear', order: { revision: board.revision, id: who, gun, ...(slot === 'secondary' && { slot }) } },
      () => {
        read();
        show(chosen('gun'));
        sound('menu.wear');
        notify(`${person.call} carries the ${weapon}.`);
      },
    );
  }
  function issue(slot: { utility: Utility } | { throwable: Throwable }) {
    if (!board) return;
    const { call } = board.crew.find(({ id }) => id === who)!;
    void carry({ desk: 'gear', order: { revision: board.revision, id: who, ...slot } }, () => {
      read();
      const [[kind, chosen]] = Object.entries(slot) as [[string, string]];
      show(`[data-${kind}=${chosen}]`);
      sound('menu.wear');
      const names = { ...utilities, medkit: 'Medpatches', repairTool: 'the Repair Tool', frag: 'Frags' };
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
      // Another full bar is claimed by the same button.
      show('#cnMaster:enabled', chosen('gun'));
      sound('court.buy');
      notify(`${name} mastery is now level ${model.mastery.level + 1}.`);
    });
  }
  function update(message = '') {
    if (root.inert || !root.isConnected || loading) return;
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
      show(chosen('who'));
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
