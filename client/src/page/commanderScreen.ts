import { turnMenu } from './pageMotion.ts';
// The title's commander screen, as No Shores' character screen works, in the pause menu's own frame: the chosen
// commander at full height in the hangar, the four slots down the side as banner glyphs, and Play, Delete (held) and
// the way back along the foot. Choosing is the page's, as it must answer at once; what the slots keep is the game's.
import type { FoundryMenu } from '../platform/foundry.ts';
import type { ToGame } from '../platform/messages.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import type { RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { restoreInspection } from './inspect.ts';
import { checkCrew } from '../../../shared/crew/commanderCrew.ts';
import { type Catalog, fetchCatalog } from './fieldArmory.ts';
import { type Briefing, type FoundryView, foundryPanel } from './foundryPanel.ts';
import { drawStarfarer } from './starfarerArt.ts';
import { founderGlyph } from '../../../shared/crew/marketBanners.ts';
import { localMarketGlyphs } from '../../../shared/crew/marketDesk.ts';
import { stageOf } from '../platform/introStage.ts';
import type { Commanders, CommanderSaid } from '../platform/accountMessages.ts';
import type { Choice } from '../platform/messages.ts';
import { localCrew } from '../../../shared/crew/starfarer.ts';
import { artAt } from '../platform/art.ts';
import { vesselName } from '../platform/vesselName.ts';
import { bannerChoice, fabric, personalBanner } from './commanderBanner.ts';
import { titleCaption, titleList } from './commanderProgress.ts';
import { commanderStorage, forgetCommander } from './commanderStorage.ts';
import { Hold, letSlide } from './hold.ts';
import { recordActions } from './menuText.ts';
import { symbol } from './pauseInventory.ts';
import { plainText } from './starfarerService.ts';

/** The pad's button that deletes, held: X, in the standard mapping. */
export const DELETE_BUTTON = 2;

const NEW_COMMANDER = 'A fresh start begins the prologue.';
const DELETE_WARNING = 'Deletes this commander, their campaign and their crew for good.';
const WAITING = {
  reading: 'Loading commanders…',
  entering: 'Entering the campaign…',
  deleting: 'Deleting…',
} as const;

/** The banner glyph a slot's commander flies: the one they chose, where this browser keeps it, else the first. */
export type Glyphs = (slot: number, commander: CommanderSaid) => number;

/** Where a commander's file resumes, in the pause menu's words. */
export const placeOf = ({ save, cleared, intro }: CommanderSaid): string =>
  cleared || stageOf(save).screen === 'hub' ? vesselName(intro) : (recordActions[save] ?? 'The Hollow Orbit');

/** The name a slot shows: a commander the story has not met yet has none, as in the pause menu. */
const nameOf = ({ alias, intro }: CommanderSaid): string => (intro?.commander === false ? 'Commander' : alias);

const slotButton = (menu: Commanders, slot: number, glyphs: Glyphs): string => {
  const commander = menu.slots?.[slot] ?? null;
  const [place, name] = commander
    ? [plainText(placeOf(commander)), plainText(nameOf(commander))]
    : menu.slots
      ? ['Empty', '+ Create commander']
      : ['', '—'];
  return `<button type="button" class="cmSlot${commander ? '' : ' pEmpty'}" id="cmSlot${slot}" data-slot="${slot}" aria-pressed="${!!menu.slots && slot === menu.chosen}"${menu.slots && !menu.busy ? '' : ' disabled'}>${commander ? fabric(glyphs(slot, commander)) : ''}<small>Slot ${slot + 1}${place && ` <b>/</b> ${place}`}</small><strong>${name}</strong></button>`;
};

/** The key that does what a button does, as the player last played: none for a finger. */
const keycap = ({ pad, touch }: Commanders, key: string, button: string): string =>
  touch ? '' : `<kbd>${pad ? button : key}</kbd>`;

/** The screen's markup for `menu`, each slot's banner in the glyph `glyphs` gives it. */
export function commanderScreen(menu: Commanders, glyphs: Glyphs, steady: boolean): string {
  const commander = menu.slots?.[menu.chosen] ?? null;
  const idle = !!menu.slots && !menu.busy;
  const whose = menu.online ? (menu.username ?? 'Guest') : 'This device';
  // The head and foot of the pause menu's own commander profile.
  const [caption, name, facts] = commander
    ? [
        titleCaption(titleList(commander.level, commander.title)),
        plainText(nameOf(commander)),
        `<div><small>Checkpoint</small><h3>${recordActions[commander.save] ?? plainText(placeOf(commander))}</h3></div>${commander.intro?.commander === false ? '' : `<div><small>Level</small><h3>${commander.level}</h3></div>`}`,
      ]
    : menu.slots
      ? [`Slot ${menu.chosen + 1}`, 'New commander', `<p>${NEW_COMMANDER}</p>`]
      : ['Commander', '—', ''];
  const said = menu.refused ?? (menu.busy ? WAITING[menu.busy] : (menu.note ?? ''));
  return `<section id="pause" class="cmScreen" role="dialog" aria-modal="true" aria-labelledby="cmTitle" tabindex="-1" aria-busy="${!!menu.busy}"${steady ? ' data-reduced-motion' : ''}>
 <header><img src="${artAt('pause/logo')}" alt="Stargrim"><h1 class="pPaused" id="cmTitle">Commanders</h1><span class="cmWhose">${plainText(whose)}</span>
 <button type="button" id="cmBack">Title${keycap(menu, 'Esc', 'B')}</button></header>
 <div class="cmBody"><article class="pPane pCard ccProfile" aria-live="polite">
 <div class="sfHero"><div class="pHead"><div><h4>${caption}</h4><h2>${name}</h2></div>${symbol(2)}</div></div>
 <div class="pDock"${commander ? '' : ' data-empty'}><canvas class="pauseActor" aria-label="${commander ? name : 'Empty slot'}"${commander ? '' : ' hidden'}></canvas></div>
 <div class="sfOrigin">${facts}</div></article>
 <div class="cmSlots" role="group" aria-label="Commander slots">${Array.from({ length: 4 }, (_none, slot) => slotButton(menu, slot, glyphs)).join('')}</div></div>
 <footer><p id="cmSaid" role="status"${menu.refused ? ' data-refused' : ''}>${plainText(said)}</p>${idle && !menu.touch ? `<div class="cmKeys" aria-hidden="true">${keycap(menu, '↑ ↓', 'D-pad')}Choose</div>` : ''}
 ${menu.slots || menu.busy ? '' : '<button type="button" id="cmRetry">Try again</button>'}
 ${commander ? `<button type="button" id="cmDelete" aria-describedby="cmSaid"${idle ? '' : ' disabled'}><i></i><span>Hold to delete</span>${keycap(menu, 'Del', 'X')}</button>` : ''}
 ${menu.slots ? `<button type="button" id="cmPlay"${idle ? '' : ' disabled'}>${commander ? 'Play' : 'Create'}${keycap(menu, 'Enter', 'A')}</button>` : ''}</footer></section>`;
}

/** The screen open in `panel`, from its first state to its last. */
export class CommanderPanel {
  private menu: Commanders;
  private readonly panel: HTMLElement;
  private readonly storage: () => Storage;
  private readonly steady: boolean;
  private readonly choose: (choice: Choice) => void;
  private readonly deleting = new Hold();
  /** What holds Delete down now: each counts only from a press made on this screen. */
  private readonly holding = new Set<'pointer' | 'key' | 'pad'>();
  private dropped: CommanderSaid | null = null;
  /** The markup shown, and the commander its figure is of. */
  private shown = { html: '', figure: '' };

  constructor(
    panel: HTMLElement,
    menu: Commanders,
    storage: () => Storage,
    steady: boolean,
    choose: (choice: Choice) => void,
  ) {
    [this.panel, this.menu, this.storage] = [panel, menu, storage];
    [this.steady, this.choose] = [steady, choose];
    this.paint(null);
  }

  /** The screen as the game has it now. A commander gone from their slot takes what this browser kept for them. */
  update(menu: Commanders): void {
    const { chosen } = this.menu;
    if (this.dropped && menu.slots && !menu.slots[chosen])
      forgetCommander(this.kept(chosen), this.dropped.alias, this.menu.online);
    if (menu.busy !== 'deleting') this.dropped = null;
    this.menu = menu;
    this.paint(this.panel.ownerDocument.activeElement?.id ?? null);
  }

  /** Each page frame at `now`: the pad's button, `padDown` as it goes down and `padHeld` while it is, and the hold. */
  frame(now: number, padDown: boolean, padHeld: boolean): void {
    if (padDown) this.holding.add('pad');
    if (!padHeld) this.holding.delete('pad');
    const button = this.panel.querySelector<HTMLButtonElement>('#cmDelete:enabled');
    const { share, done } = this.deleting.hold(this.holding.size > 0 && !!button, now);
    if (!button) return;
    button.style.setProperty('--held', String(share));
    const said = this.panel.querySelector('#cmSaid');
    // A screen reader is told of every write to this line, the same words among them.
    if (said && share > 0) {
      if (said.textContent !== DELETE_WARNING) said.textContent = DELETE_WARNING;
    } else if (said?.textContent === DELETE_WARNING) said.textContent = this.menu.refused ?? '';
    if (!done) return;
    this.dropped = this.menu.slots?.[this.menu.chosen] ?? null;
    this.act('delete');
    this.waits('deleting');
  }

  /** The Delete key, anywhere on the screen: a Mac's own says Backspace. */
  key(event: KeyboardEvent): void {
    // A Mac says nothing of a key let go while Command is down.
    if (event.metaKey) return void this.holding.delete('key');
    if (event.key !== 'Delete' && event.key !== 'Backspace') return;
    if (event.type === 'keydown') this.holding.add('key');
    else this.holding.delete('key');
  }

  /** Lets go of Delete: another window has the player, and hears what they let go of. */
  letGo(): void {
    this.holding.clear();
  }

  back(): void {
    this.act('back');
  }

  /** The storage of the commander in `slot`. */
  private kept(slot: number): ReturnType<typeof commanderStorage> {
    return commanderStorage(this.storage, slot);
  }

  private act(action: Extract<Choice, { kind: 'commander' }>['action'], slot = this.menu.chosen): void {
    this.choose({ kind: 'commander', action, slot });
  }

  private play(): void {
    const { chosen, slots, username } = this.menu;
    // A new commander starts with none of what an earlier one of the same name left in this slot.
    if (slots && !slots[chosen] && username) forgetCommander(this.kept(chosen), username, this.menu.online);
    const commander = slots?.[chosen];
    const glyph = commander ? this.glyph(chosen, commander) : 0;
    this.choose({ kind: 'commander', action: 'play', slot: chosen, ...(glyph && { glyph }) });
    this.waits('entering');
  }

  /** Says at once what was asked of the game, whose own answer may be a busy graphics card away. */
  private waits(busy: Commanders['busy']): void {
    this.menu = { ...this.menu, busy };
    this.paint(null);
  }

  private select(slot: number): void {
    if (slot === this.menu.chosen) return;
    this.menu = { ...this.menu, chosen: slot };
    this.act('choose', slot);
    this.paint(`cmSlot${slot}`);
  }

  private glyph(slot: number, { alias }: CommanderSaid): number {
    const kept = this.kept(slot);
    const earned = this.menu.online
      ? [...(this.menu.purchases?.[slot] ?? [])]
      : [...localMarketGlyphs(localCrew(kept, alias), alias)];
    if (this.menu.online && this.menu.founder) earned.push(founderGlyph);
    return bannerChoice(personalBanner(alias, earned, kept, undefined, this.menu.online));
  }

  private paint(focus: string | null): void {
    const { panel, menu } = this;
    const html = commanderScreen(menu, (slot, commander) => this.glyph(slot, commander), this.steady);
    if (html !== this.shown.html) this.draw(html);
    // While it waits, the screen itself has the focus: a second press of Enter or A must not take the way back.
    const chosen = menu.busy ? 'pause' : menu.slots ? `cmSlot${menu.chosen}` : 'cmRetry';
    const kept =
      focus && focus !== 'cmBack' && focus !== 'pause' ? panel.querySelector<HTMLElement>(`#${focus}:enabled`) : null;
    (kept ?? panel.querySelector<HTMLElement>(`#${chosen}`))?.focus({ preventScroll: true });
  }

  /** Writes `html` in place of what is shown, and hears its buttons. A figure drawn stays while it is of the same
   *  commander, as the game sends its picture only after. */
  private draw(html: string): void {
    const { panel, menu } = this;
    const commander = menu.slots?.[menu.chosen];
    const figure = commander ? JSON.stringify([menu.chosen, commander.alias, commander.look, commander.intro]) : '';
    const drawn = figure && figure === this.shown.figure ? panel.querySelector('.pauseActor') : null;
    this.shown = { html, figure };
    panel.innerHTML = html;
    if (drawn) panel.querySelector('.pauseActor')?.replaceWith(drawn);
    this.holding.clear();
    const press = (id: string, does: () => void) => {
      const button = panel.querySelector<HTMLButtonElement>(`#${id}`);
      if (button)
        button.onclick = () => {
          this.choose({ kind: 'click' });
          does();
        };
    };
    press('cmBack', () => this.back());
    press('cmRetry', () => this.act('retry'));
    press('cmPlay', () => this.play());
    for (const button of panel.querySelectorAll<HTMLButtonElement>('.cmSlot')) {
      const slot = Number(button.dataset['slot']);
      // The keys and the pad choose as they move; a press chooses, and on the one chosen, plays.
      button.onfocus = () => {
        if (button.matches(':focus-visible') || panel.hasAttribute('data-pad')) this.select(slot);
      };
      press(button.id, () => (slot === this.menu.chosen ? this.play() : this.select(slot)));
    }
    const remove = panel.querySelector<HTMLButtonElement>('#cmDelete');
    if (remove) {
      remove.onpointerdown = (event) => {
        letSlide(event);
        this.holding.add('pointer');
      };
      remove.onpointerup = remove.onpointerleave = remove.onpointercancel = () => this.holding.delete('pointer');
      remove.oncontextmenu = (event) => event.preventDefault();
      remove.onkeydown = (event) => {
        if (['Enter', ' '].includes(event.key)) this.holding.add('key');
      };
      remove.onkeyup = remove.onblur = () => this.holding.delete('key');
    }
  }
}

let nextFilm = 0;

/** Browse without changing the draft or saving any crew. Even on a touch screen the
 * signature occupies a different position from the button that opens the review. */
export class FoundryPanel {
  private readonly panel: HTMLElement;
  private readonly menu: FoundryMenu;
  private readonly send: (message: ToGame, transfer?: Transferable[]) => void;
  private readonly kept: () => RecruitStore;
  private readonly view: FoundryView;
  private book: Catalog | null = null;
  private readonly positions = new Map<number, { tab: Briefing; variant: number }>();
  private restoreCard: string | undefined;
  private last: Briefing = 'weapons';
  private showing = false;
  private session = 0;
  private hull = false;
  private closed = false;
  private signed = false;
  private shownPage = '';

  constructor(
    panel: HTMLElement,
    menu: FoundryMenu,
    send: (message: ToGame, transfer?: Transferable[]) => void,
    kept: () => RecruitStore,
    steady: boolean,
  ) {
    this.panel = panel;
    this.menu = menu;
    this.kept = kept;
    this.send = send;
    this.view = {
      index: -1,
      tab: 'weapons',
      variant: 0,
      sound: false,
      paused: steady,
      steady,
      loading: true,
      error: '',
      fixed: null,
    };
    this.load();
    if (!this.signed) void this.catalog();
  }

  private async catalog() {
    try {
      this.book = await fetchCatalog();
    } catch {
      this.book = null;
    }
    this.view.loading = false;
    if (this.closed || this.signed || this.view.error) return;
    const focus = this.panel.ownerDocument.activeElement?.getAttribute('data-fo');
    this.paint(focus ?? undefined);
  }

  private load() {
    const crew = this.menu.online ? { faction: null } : checkCrew(this.kept, this.menu.alias);
    this.view.error = crew.error ?? '';
    this.view.fixed = crew.faction;
    if (this.menu.returning && crew.faction) {
      this.view.index = factions.indexOf(crew.faction);
      this.commit();
      return;
    }
    this.paint(crew.error ? 'retry' : this.restoreCard);
    if (!crew.error) this.restoreCard = undefined;
  }

  private commit() {
    const faction = factions[this.view.index];
    if (!faction || this.closed || this.signed) return;
    if (!this.menu.online) {
      const crew = checkCrew(this.kept, this.menu.alias);
      if (crew.error || (crew.faction && crew.faction !== faction)) {
        this.view.error = crew.error ?? 'This crew has already pledged: reload the crew record.';
        this.positions.set(this.view.index, { tab: this.last, variant: this.view.variant });
        this.restoreCard = 'card' + this.view.index;
        this.view.index = -1;
        this.view.tab = 'weapons';
        return this.paint('retry');
      }
    }
    this.signed = true;
    this.stop();
    this.panel.innerHTML = '<p role="status">Recording allegiance…</p>';
    this.send({ kind: 'choice', choice: { kind: 'signPledge', faction } });
  }

  back() {
    if (this.closed || this.signed) return;
    const view = this.view;
    if (view.index < 0) return;
    if (view.tab === 'review') {
      view.tab = this.last;
      return this.paint('review');
    }
    const previous = view.index;
    this.positions.set(previous, { tab: view.tab, variant: view.variant });
    view.index = -1;
    this.paint('card' + previous);
  }

  private pick(key: string) {
    if (this.closed || this.signed) return;
    const view = this.view;
    if (key === 'back' || key === 'close') return this.back();
    if (key === 'reload' && !view.loading) {
      view.loading = true;
      this.paint('weapons');
      void this.catalog();
      return;
    }
    if (key === 'retry') return this.load();
    if (view.tab === 'review') {
      if (key === 'sign') this.commit();
      return;
    }
    if (key === 'review') {
      this.last = view.tab;
      view.tab = 'review';
      return this.paint('back');
    }
    if (/^card[0-3]$/.test(key)) {
      view.index = Number(key.slice(-1));
      const previous = this.positions.get(view.index);
      view.variant = previous?.variant ?? 0;
      view.tab = previous?.tab ?? 'weapons';
      return this.paint(view.tab);
    }
    if (key === view.tab || key === 'gun' + (view.variant >> 1) || key === 'mode' + (view.variant & 1)) return;
    if (key === 'weapons' || key === 'lore' || key === 'vessel') view.tab = key;
    else if (/^gun[0-4]$/.test(key)) view.variant = Number(key.slice(-1)) * 2 + (view.variant & 1);
    else if (/^mode[01]$/.test(key)) view.variant = (view.variant & ~1) + Number(key.slice(-1));
    else if (key === 'sound') view.sound = !view.sound;
    else if (key === 'motion') view.paused = !view.paused;
    else return;
    this.paint(key);
  }

  private paint(focus?: string) {
    const { view, menu, panel } = this;
    const previous = panel.querySelector<HTMLElement>('.foCopy');
    const scroll = focus?.match(/^(mode|gun|motion|sound)/) ? previous?.scrollTop : 0;
    const ship = view.index >= 0 && !view.error && (view.tab === 'vessel' || view.tab === 'review');
    const hull = ship && this.hull && this.showing ? panel.querySelector<HTMLCanvasElement>('#foMovie') : null;
    const continuing = this.showing && (focus === 'motion' || focus === 'sound');
    if (!continuing && !hull) this.stop();
    this.hull = ship;
    const page = view.index < 0 ? 'cards' : view.tab;
    if (this.shownPage) turnMenu(panel, this.shownPage, page);
    this.shownPage = page;
    panel.innerHTML = foundryPanel(menu, this.book, view);
    const buttons = panel.querySelectorAll<HTMLButtonElement>('button[data-fo]');
    for (const button of buttons) {
      const key = button.dataset.fo!;
      button.onclick = () => this.pick(key);
      if (key === focus) restoreInspection(button);
    }
    if (!panel.contains(panel.ownerDocument.activeElement)) buttons[0]?.focus({ preventScroll: true });
    const copy = panel.querySelector<HTMLElement>('.foCopy');
    if (copy && scroll) copy.scrollTop = scroll;
    const faction = factions[view.index];
    if (!faction) return;
    const recruit = panel.querySelector<HTMLCanvasElement>('#foRecruit');
    if (recruit && menu.survivor) {
      const { seed } = openingRecruit(menu.alias, menu.survivor);
      void drawStarfarer(recruit, { seed, faction, bionics: [], points: menu.survivor.points }, 'body').catch(() => {
        recruit.hidden = true;
      });
    }
    const movie = panel.querySelector<HTMLCanvasElement>('#foMovie');
    if (!movie) return;
    // Review and the ship tab share the same live WebGPU surface.
    if (hull) return movie.replaceWith(hull);
    if (!continuing) this.session = nextFilm + 1;
    try {
      const canvas = movie.transferControlToOffscreen();
      const { vessel, livery } = menu;
      const { paused, variant } = view;
      this.send(
        {
          kind: 'foundryFilm',
          film: {
            canvas,
            id: ++nextFilm,
            session: this.session,
            sound: view.sound && view.tab === 'weapons' && !paused,
            vessel,
            livery,
            faction,
            paused,
            variant,
            mode: view.tab === 'weapons' ? 'weapon' : 'ship',
          },
        },
        [canvas],
      );
      this.showing = true;
    } catch {
      if (focus === 'motion' || focus === 'sound')
        restoreInspection(panel.querySelector<HTMLButtonElement>('[data-fo="weapons"]'));
      movie.hidden = true;
      this.stop();
      for (const button of panel.querySelectorAll<HTMLButtonElement>('.foFilm button')) button.hidden = true;
      movie.insertAdjacentText('afterend', 'Preview unavailable');
    }
  }

  private stop() {
    if (this.showing) this.send({ kind: 'foundryFilm', film: null });
    this.showing = false;
  }

  dispose() {
    this.closed = true;
    this.stop();
  }
}
