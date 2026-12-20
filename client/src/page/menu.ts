// The Hollow Orbit's menus on the page, as ChatGPT built them (`src/interface.js`, `src/style.css` and the menus' part
// of `src/shell.html` and `src/game.js`): the stage that holds the game's canvas, the record's panel over it, the skip
// and practice buttons, the line a screen reader is told and the covering line. The game opens each menu with the
// state it shows; each choice goes back to it. The settings are kept in the browser, as the reference keeps them.
import type { Choice, Loading, Menu, MenuSaid, Paused, Prefs, SkipLabel, ToGame } from '../platform/messages.ts';
import { openAccount, openCreate, openHistory, openLocalPilot } from './menuForms.ts';
import type { DesktopBridge } from '../platform/desktop.ts';
import { faces } from '../platform/fonts.ts';
import { MARKUP, STYLE } from './menuLook.ts';
import { menuPad, PadEdges, type Panel, recordFocus, recordKeys, TAB_COUNT } from './menuKeys.ts';
import { packItems, type Item } from './pauseInventory.ts';
import { effectDetails } from './weaponEffects.ts';
import { appPart, bindApp } from './menuDesktop.ts';
import { showEven } from './evenPixels.ts';
import { pausedCard } from './menuPauseText.ts';
import { clearCard, completeCard, defeatCard, freshPrefs } from './menuText.ts';

/** Where the reference keeps the settings in the browser. */
export const PREFS_KEY = 'stargrim.hollow-orbit.3.mix';

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(value, high));

/** The settings as the reference reads them from `kept`, the browser's copy: fresh, reduced motion as `steady`, where
 *  there is none it can read. */
export function readPrefs(kept: string | null, steady: boolean): Prefs {
  const prefs = freshPrefs(steady);
  try {
    const read = JSON.parse(kept ?? 'null') as Partial<Record<keyof Prefs, unknown>> | null;
    if (read && typeof read.volume === 'number')
      return {
        steady: !!read.steady,
        assist: read.assist !== false,
        story: !!read.story,
        volume: clamp(read.volume),
        ...(typeof read.speech === 'number' ? { speech: clamp(read.speech) } : {}),
        sens: clamp(Number(read.sens) || 1, 0.25, 2),
        saver: !!read.saver,
      };
  } catch {
    // A copy it cannot read leaves the settings fresh.
  }
  return prefs;
}

/** What the skip button reads, by its label. */
const SKIP: Readonly<Record<SkipLabel, string>> = {
  scene: 'Skip scene ››',
  cancel: 'Cancel transfer',
  pad: 'A &nbsp; Skip',
  touch: 'Skip ››',
  keys: 'Enter &nbsp; Skip ››',
};

/** What the canvas is named while the player takes the controls, by where. */
const PLAYING = {
  title: 'Stargrim. Press Enter to start, B for the throw drill or V for the vault encounter.',
  drill:
    'Throw drill. Press O to select the Gatling, Enter to arm and Q to throw. G for frag, H for hands, P for menu.',
  orbit: 'Aboard Iron Vow in orbit. E or A on a controller returns to Sol Court.',
  court: 'Sol Court on Raum. Hold N, Y on a controller, or the Vessel button to board Iron Vow.',
  raum: 'Raum. Move with WASD. Press M for map, I for inventory, O for orbitals or P for controls.',
} as const;

/** What covers the stage, by why. */
const covering = (loading: Loading): string =>
  loading.kind === 'signal'
    ? 'ACQUIRING SIGNAL'
    : loading.kind === 'failed'
      ? 'Could not enter Raum. ' + loading.why
      : 'Display connection lost. Reload to resume your last checkpoint.';

/** The control each menu focuses as it opens; the others focus their card. */
const FIRST: Readonly<Record<string, string>> = {
  paused: 'continue',
  clear: 'keep',
  complete: 'finish',
  defeat: 'retry',
};

export class Menus implements Panel {
  route = '';
  pauseTab = 0;
  readonly panel: HTMLElement;
  /** The 2D layer's canvas over the game's, which the game draws its HUD on. */
  readonly overlay: HTMLCanvasElement;
  readonly foreground: HTMLCanvasElement;
  readonly page: Document;
  prefs: Prefs;
  /** Whether the screen is touched, where the settings offer the battery saver. */
  private readonly touchScreen: boolean;
  private readonly canvas: HTMLCanvasElement;
  private readonly send: (message: ToGame) => void;
  private readonly gesture: (event: Event) => void;
  private readonly storage: () => Storage;
  /** The desktop app's bridge, where the page runs in the app. */
  private readonly desktop: DesktopBridge | null;
  /** The App part as last filled, and what it was filled with. */
  private appShown: HTMLElement | null = null;
  private appMarkup = '';
  private readonly edges = new PadEdges();
  /** The pause menu's look at the run, kept so the record's erasing, kept back, returns to it. */
  private paused: Paused | null = null;
  private picture: ImageBitmap | null = null;
  private actor: ImageBitmap | null = null;

  /** Builds the stage round `canvas` on `page`, its settings read from `storage` and sent with `send`; `gesture` hears
   *  each key and press in a menu, as the browser lets sound start only on one. */
  constructor(
    page: Document,
    canvas: HTMLCanvasElement,
    send: (message: ToGame) => void,
    gesture: (event: Event) => void,
    storage: () => Storage = () => localStorage,
    desktop: DesktopBridge | null = null,
  ) {
    [this.page, this.canvas, this.send, this.gesture, this.storage] = [page, canvas, send, gesture, storage];
    this.desktop = desktop;
    // What the app tells changes as an update downloads or a choice waits on a restart: Settings shows it as it is.
    desktop?.onInfo(() => this.fillApp());
    const stage = page.createElement('main');
    stage.id = 'stage';
    stage.setAttribute('aria-label', 'Stargrim · The Hollow Orbit');
    canvas.before(stage);
    stage.append(canvas);
    stage.insertAdjacentHTML('beforeend', MARKUP);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLE);
    page.adoptedStyleSheets = [...page.adoptedStyleSheets, sheet];
    for (const face of faces()) {
      page.fonts.add(face);
      face.load().catch(() => {});
    }
    this.panel = this.part('panel');
    this.overlay = this.part<HTMLCanvasElement>('overlay');
    this.foreground = this.part<HTMLCanvasElement>('foreground');
    const view = page.defaultView ?? window;
    let kept: string | null = null;
    try {
      kept = this.storage().getItem(PREFS_KEY);
    } catch {
      // A browser that keeps nothing starts with fresh settings.
    }
    this.prefs = readPrefs(kept, view.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.touchScreen = view.matchMedia('(pointer: coarse)').matches;
    this.send({ kind: 'prefs', prefs: this.prefs });
    this.panel.addEventListener('keydown', (event) => {
      this.gesture(event);
      recordKeys(this, event);
    });
    // The opening can reach the first playable frame entirely through menus.
    // Carry the player's input method into the HUD before they touch the canvas.
    for (const part of [this.panel, this.part('skip'), this.part('practice')]) {
      part.addEventListener('pointerdown', (event) => {
        this.panel.removeAttribute('data-pad');
        this.choose({ kind: 'pointer', touch: event.pointerType === 'touch' });
      });
      part.addEventListener('mousedown', (event) => this.gesture(event));
    }
    // Heard before the window, where the game hears its keys: while a menu is open, every key pressed is the menu's.
    page.addEventListener('keydown', (event) => this.routeKeys(event));
    this.part('cut').onclick = () => this.choose({ kind: 'skip' });
    for (const [id, drill] of [
      ['drillJump', true],
      ['vaultJump', false],
    ] as const) {
      const jump = this.part(id);
      jump.onclick = () => this.choose({ kind: 'practice', drill });
    }
  }

  /** What the game said. */
  heard(said: MenuSaid): void {
    switch (said.kind) {
      case 'menu':
        this.prefs = said.prefs;
        if (said.menu) this.open(said.menu);
        else this.close();
        return;
      case 'pauseActor':
        this.actor?.close();
        this.actor = said.picture;
        this.drawActor();
        return;
      case 'portrait':
        this.picture?.close();
        this.picture = said.picture;
        this.drawPortrait();
        return;
      case 'accountRefused': {
        // Kept for the form while a policy covers it; the name field is focused once the form is shown.
        const words = this.page.getElementById('err');
        if (words) words.textContent = said.why;
        if (this.route === 'account') this.part('alias').focus();
        return;
      }
      case 'announce':
        this.part('announce').textContent = said.text;
        return;
      case 'skip':
        if (said.label) {
          const button = this.part('cut');
          button.innerHTML = SKIP[said.label];
          button.setAttribute('aria-keyshortcuts', said.label === 'cancel' ? 'Escape' : 'Enter Space');
        }
        this.part('skip').hidden = !said.label;
        return;
      case 'practice':
        this.part('drillJump').hidden = this.part('vaultJump').hidden = !said.shown;
        this.part('drillKey').textContent = said.pad ? 'X' : 'B';
        this.part('vaultKey').textContent = said.pad ? 'Y' : 'V';
        return;
      case 'loading': {
        const cover = this.part('loading');
        cover.hidden = !said.loading;
        if (said.loading) cover.textContent = covering(said.loading);
        return;
      }
      case 'playing':
        this.canvas.setAttribute('aria-label', PLAYING[said.where]);
        if (said.where !== 'title') this.canvas.focus({ preventScroll: true });
        return;
      case 'cursor':
        this.canvas.style.cursor = said.cursor;
        return;
    }
  }

  /** Each page frame: the pad's presses work the menu open. */
  frame(pads: readonly (Gamepad | null)[]): void {
    const tap = this.edges.read(pads);
    if (tap && this.route) menuPad(this, tap);
  }

  /** The element `id` on the stage. */
  part<Element extends HTMLElement = HTMLElement>(id: string): Element {
    const found = this.page.getElementById(id);
    if (!found) throw new Error(`the menus have no #${id}`);
    return found as Element;
  }

  /** Tells the game what the player chose. */
  choose(choice: Choice): void {
    this.send({ kind: 'choice', choice });
  }

  /** Has the button `id` do `act`, its click heard first. */
  click(id: string, act: () => void): void {
    this.part(id).onclick = (event) => {
      event.preventDefault();
      this.choose({ kind: 'click' });
      act();
    };
  }

  /** Paints the portrait the game last sent in the open menu's picture, if it shows one. */
  drawPortrait(): void {
    const face = this.page.getElementById('face') as HTMLCanvasElement | null;
    if (!face || this.panel.hidden || !this.picture) return;
    showEven(face, this.picture);
  }

  private drawActor(): void {
    if (!this.actor || this.route !== 'paused') return;
    for (const canvas of this.panel.querySelectorAll<HTMLCanvasElement>('canvas.pauseActor'))
      showEven(canvas, this.actor);
  }

  pauseSelect(index: number, focus = true): void {
    this.pauseTab = (index + TAB_COUNT) % TAB_COUNT;
    for (let j = 0; j < TAB_COUNT; j++) {
      const tab = this.part('pauseTab' + j);
      tab.setAttribute('aria-selected', String(j === this.pauseTab));
      tab.tabIndex = j === this.pauseTab ? 0 : -1;
      this.part('pauseView' + j).hidden = j !== this.pauseTab;
    }
    if (focus) recordFocus(this.part('pauseTab' + this.pauseTab));
  }

  back(): void {
    if (this.route === 'history') this.part('editLook').click();
    else if (this.route === 'clear') this.part('keep').click();
    else this.action('escape');
  }

  resume(): void {
    this.choose({ kind: 'resume' });
  }

  changed(control: HTMLInputElement): void {
    const name = control.id as keyof Prefs;
    this.prefs = { ...this.prefs, [name]: control.type === 'checkbox' ? control.checked : +control.value };
    this.send({ kind: 'prefs', prefs: this.prefs });
    this.values();
    this.keep();
  }

  /** Keeps the settings in the browser, where it keeps anything. */
  keep(): void {
    try {
      this.storage().setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      // Kept for the session alone.
    }
  }

  /** Opens `kind`, in place of any menu open. */
  open(menu: Menu | { readonly kind: 'clear' }): void {
    const { kind } = menu;
    const { panel } = this;
    this.route = kind;
    panel.hidden = false;
    this.part('skip').hidden = true;
    const field = ['create', 'history', 'account', 'policy'].includes(kind);
    panel.className = (field ? 'field' : kind === 'complete' ? 'end' : 'center') + ' view-' + kind;
    switch (menu.kind) {
      case 'account':
        if (menu.online) openAccount(this, menu.storable);
        else openLocalPilot(this, menu.storable);
        break;
      case 'create':
        openCreate(this, menu);
        break;
      case 'history':
        openHistory(this, menu);
        break;
      case 'paused':
        this.openPaused(menu);
        break;
      case 'clear':
        panel.innerHTML = clearCard();
        this.click('keep', () => {
          if (this.paused) this.open(this.paused);
          this.pauseSelect(TAB_COUNT - 1);
          recordFocus(this.part('clear'));
        });
        this.click('erase', () => {
          try {
            this.storage().removeItem(PREFS_KEY);
          } catch {
            // Nothing was kept.
          }
          const view = this.page.defaultView ?? window;
          this.prefs = freshPrefs(view.matchMedia('(prefers-reduced-motion: reduce)').matches);
          this.send({ kind: 'prefs', prefs: this.prefs });
          this.choose({ kind: 'erase' });
        });
        break;
      case 'defeat':
        panel.innerHTML = defeatCard(menu.respawn, this.prefs.story);
        this.click('retry', () => this.choose({ kind: 'retry' }));
        this.click('easy', () => {
          this.prefs = { ...this.prefs, story: !this.prefs.story };
          this.keep();
          this.send({ kind: 'prefs', prefs: this.prefs });
          this.choose({ kind: 'retry' });
        });
        break;
      case 'complete':
        panel.innerHTML = completeCard(menu.tags, menu.practice);
        this.click('finish', () => this.choose({ kind: 'finish' }));
        if (!menu.practice) this.click('board', () => this.choose({ kind: 'board' }));
        break;
    }
    // Keep keyboard focus inside the active panel. Never open a touch keyboard on entry.
    const first = menu.kind === 'complete' && !menu.practice ? 'board' : FIRST[kind];
    if (first) this.part(first).focus();
    else (panel.firstChild as HTMLElement | null)?.focus?.({ preventScroll: true });
  }

  private openPaused(run: Paused): void {
    this.paused = run;
    this.panel.innerHTML = pausedCard(run, this.prefs, this.touchScreen);
    for (const name of this.panel.querySelectorAll('[data-alias]')) name.textContent = run.alias;
    for (const arrow of this.panel.querySelectorAll<HTMLButtonElement>('[data-turn]')) {
      this.click(arrow.id, () =>
        this.choose({ kind: 'turnCommander', direction: arrow.dataset['turn'] === 'left' ? -1 : 1 }),
      );
    }
    this.drawActor();
    bindInventory(this, run);
    this.click('inspectSquad', () => this.pauseSelect(1));
    this.pauseSelect(0, false);
    for (let i = 0; i < TAB_COUNT; i++) this.click('pauseTab' + i, () => this.pauseSelect(i));
    this.values();
    for (const name of [
      'volume',
      'speech',
      'sens',
      'steady',
      'assist',
      'story',
      ...(this.touchScreen ? ['saver'] : []),
    ])
      this.part<HTMLInputElement>(name).oninput = (event) => this.changed(event.target as HTMLInputElement);
    this.click('continue', () => this.resume());
    this.click('return', () => this.choose({ kind: 'saveTitle' }));
    const clear = this.part('clear');
    if (run.practice) {
      clear.hidden = true;
      const blurb = clear.previousElementSibling;
      if (blurb)
        blurb.textContent = run.drill
          ? 'Throw drill · Campaign save protected.'
          : 'Vault practice · Campaign save protected.';
    }
    this.click('clear', () => this.open({ kind: 'clear' }));
    this.fillApp();
  }

  /** Settings' App part, where the page runs in the desktop app, as the app last told. */
  private fillApp(): void {
    const part = this.page.getElementById('app');
    if (!part || !this.desktop) return;
    const markup = appPart(this.desktop.info());
    // Told again with nothing changed, the part stands, its focus and an open choice kept; rebuilt, its focus is put
    // back on the control of the same name.
    if (part === this.appShown && markup === this.appMarkup) return;
    const focused = part.contains(this.page.activeElement) ? this.page.activeElement?.id : undefined;
    part.innerHTML = markup;
    this.appShown = part;
    this.appMarkup = markup;
    bindApp(part, this.desktop);
    if (focused) this.page.getElementById(focused)?.focus();
  }

  /** The settings' readings beside their sliders. */
  private values(): void {
    const volume = this.page.getElementById('valvolume');
    const sens = this.page.getElementById('valsens');
    const speech = this.page.getElementById('valspeech');
    if (speech) speech.textContent = Math.round((this.prefs.speech ?? 1) * 100) + '%';
    if (volume) volume.textContent = Math.round(this.prefs.volume * 100) + '%';
    if (sens) sens.textContent = this.prefs.sens.toFixed(2) + '×';
  }

  /** The menu closes, as the game leaves it. Focus left inside it goes back to the game's canvas. */
  private close(): void {
    const held = this.panel.contains(this.page.activeElement);
    this.panel.hidden = true;
    this.panel.innerHTML = '';
    this.actor?.close();
    this.actor = null;
    this.route = '';
    if (held) this.canvas.focus({ preventScroll: true });
  }

  /** What the reference's game does with a key pressed while a menu is open: M mutes, Escape and P close the pause
   *  menu, and Escape leaves a policy. */
  private action(key: string): void {
    if (key === 'm') {
      this.prefs = { ...this.prefs, volume: this.prefs.volume ? 0 : 0.78 };
      this.send({ kind: 'prefs', prefs: this.prefs });
    } else if (['escape', 'p', 'i'].includes(key) && this.route === 'paused') this.resume();
    else if (key === 'escape' && this.route === 'policy') this.page.getElementById('backPolicy')?.click();
  }

  /** A key pressed anywhere while a menu is open, as the reference's game hears it: kept from the game. */
  private routeKeys(event: KeyboardEvent): void {
    // At the title, Tab is the browser's, to reach the practice buttons: the game does not hear it.
    if (!this.route && event.key === 'Tab' && !this.part('drillJump').hidden) event.stopPropagation();
    if (!this.route) return;
    event.stopPropagation();
    const target = event.target as Element;
    if (!this.panel.contains(target)) this.gesture(event);
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (target.matches?.('input, select, textarea') && event.key !== 'Escape') return;
    const key = event.key.toLowerCase();
    if (target.matches?.('button') && ['enter', ' '].includes(key)) return;
    if (!event.repeat) this.action(key);
  }
}

function bindInventory(menu: Menus, run: Paused): void {
  const items = packItems(run);
  const bag = items.filter((item) => item.available);
  const action = menu.part<HTMLButtonElement>('packAction');
  const inspect = menu.panel.querySelector<HTMLButtonElement>('#inspectBuffs');
  let selected = bag.find((item) => item.id === (run.support?.active ? 'Support' : 'Primary')) ?? bag[0] ?? items[0]!;
  function showBuffs(requested: boolean) {
    if (!inspect) return;
    const open = requested && !!selected.effects;
    const details = menu.part('packBuffs');
    menu.part('packGrid').hidden = open;
    details.hidden = !open;
    details.innerHTML = open ? effectDetails(selected.effects) : '';
    inspect.hidden = !selected.effects;
    inspect.setAttribute('aria-expanded', String(open));
    inspect.textContent = open ? 'Close' : 'Buffs';
  }
  function select(item: Item) {
    selected = item;
    showBuffs(false);
    menu.part('itemInfo').innerHTML = `${item.art}<div><b>${item.name}</b><span>${item.detail}</span></div>`;
    for (const element of menu.panel.querySelectorAll<HTMLElement>('[data-item]'))
      element.setAttribute('aria-pressed', String(element.dataset['item'] === item.id));
    action.hidden = !item.action && item.id !== 'Tags';
    action.textContent = item.id === 'Tags' ? 'Read' : item.action === 'reload' ? 'Reload' : 'Equip';
  }
  function grid() {
    const rows = bag.map(
      (item) =>
        `<button id="slot${item.id}" class="pSlot" data-item="${item.id}" aria-label="Inspect ${item.name}">${item.art}${item.count ? `<b>${item.count}</b>` : ''}</button>`,
    );
    menu.part('packGrid').innerHTML =
      rows.join('') + '<span class="pSlot" aria-hidden="true"></span>'.repeat(18 - rows.length);
    for (const item of bag) menu.click('slot' + item.id, () => select(item));
    select(selected);
  }
  for (const item of items.slice(0, 5)) menu.click('equip' + item.id, () => select(item));
  grid();
  if (inspect) {
    menu.click('inspectBuffs', () => showBuffs(menu.part('packBuffs').hidden === true));
    if (run.inspectBuffs) showBuffs(true);
  }
  let sorted = false;
  menu.click('sortPack', () => {
    sorted = !sorted;
    bag.sort((a, b) => (sorted ? a.name.localeCompare(b.name) : items.indexOf(a) - items.indexOf(b)));
    menu.part('sortPack').setAttribute('aria-pressed', String(sorted));
    grid();
  });
  menu.click('packAction', () => {
    if (selected.action) menu.choose({ kind: 'packAction', action: selected.action });
    else if (selected.id === 'Tags') menu.pauseSelect(1);
  });
}
