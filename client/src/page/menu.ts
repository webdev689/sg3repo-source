import { localMarketGlyphs } from '../platform/marketDesk.ts';
import type { ArmoryChoice } from '../platform/armory.ts';
import { fetchCatalog, fitting, nextOption, picture } from './fieldArmory.ts';
// The Hollow Orbit's menus on the page, as ChatGPT built them (`src/interface.js`, `src/style.css` and the menus' part
// of `src/shell.html` and `src/game.js`): the stage that holds the game's canvas, the record's panel over it, the skip
// and practice buttons, the line a screen reader is told and the covering line. The game opens each menu with the
// state it shows; each choice goes back to it. The settings are kept in the browser, as the reference keeps them.
import type { Choice, Loading, Menu, MenuSaid, Paused, Prefs, SkipLabel, ToGame } from '../platform/messages.ts';
import {
  openAccount,
  openCreate,
  openHistory,
  openLocalPilot,
  wireStarfarer,
  wireWeapon,
  wireCommander,
  wireSocial,
  wireSettings,
  updateSetting,
} from './menuForms.ts';
import { PREFS_KEY, readPrefs, withVolume } from '../platform/preferences.ts';
import { faces } from '../platform/fonts.ts';
import { MARKUP, STYLE } from './menuLook.ts';
import {
  bindInventory,
  flipMute,
  cardPad,
  menuPad,
  PadEdges,
  type Panel,
  recordFocus,
  recordKeys,
  TAB_COUNT,
} from './menuKeys.ts';
import { inMission } from '../platform/missionAccess.ts';
import { commandRecord, type CommandRecord } from '../platform/commandRecord.ts';
import { localCrew, selectedStarfarer, type Starfarer } from '../platform/starfarer.ts';
import { titleList } from './commanderProgress.ts';
import { soloRoster, type SocialHost } from '../platform/social.ts';
import { personalBanner } from './commanderBanner.ts';
import { CommanderPanel, DELETE_BUTTON } from './commanderScreen.ts';
import { commanderStorage, forgetCommander } from './commanderStorage.ts';
import type { DesktopBridge } from '../platform/desktop.ts';
import { AppPart } from './menuDesktop.ts';
import { showEven } from './evenPixels.ts';
import { pausedCard } from './menuPauseText.ts';
import { clearCard, completeCard, defeatCard, freshPrefs } from './menuText.ts';
import { stageOf } from '../platform/introStage.ts';

export { readPrefs };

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
  drill: 'Throw drill. Hold Q and press 1 to call the Gatling. G for frag, H for hands, P for menu.',
  orbit:
    'Aboard Iron Vow in orbit. P opens the pause menu. Hold N, Y on a controller, or the Sol Court button to transmat back.',
  court:
    'Sol Court on Raum. P or Start opens Social. Hold N, Y on a controller, or the Vessel button to board Iron Vow.',
  raum: 'Raum. Move with WASD. Hold Q and press a displayed number to call an orbital. M for map and tasks, I for Starfarer, P for controls.',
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
  /** Settings' App part, where the page runs in the desktop app. */
  private readonly app: AppPart | null;
  private deviceSettings: boolean | undefined;
  private settingGroup = 'audio';
  private readonly edges = new PadEdges();
  /** Snapshot restored when the player cancels a settings reset. */
  private paused: Paused | null = null;
  private picture: ImageBitmap | null = null;
  private lead: Starfarer | null = null;
  private command: CommandRecord | null = null;
  social?: SocialHost;
  private roster: ReturnType<typeof wireSocial> | null = null;
  private fieldTab = false;
  private actor: ImageBitmap | null = null;
  /** The title's commander screen, while it is open. */
  private commanders: CommanderPanel | null = null;
  /** The slot of the commander played, whose own banner, title and crew the browser keeps. */
  private slot = 0;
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
    this.app = desktop && new AppPart(page, desktop);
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
      this.deviceSettings = false;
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
    page.addEventListener('keyup', (event) => this.commanders?.key(event));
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
  heard(said: Exclude<MenuSaid, { kind: 'envoy' }>): void {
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
    const pad = pads.find((each) => each?.connected);
    this.commanders?.frame(performance.now(), !!tap?.(DELETE_BUTTON), !!pad?.buttons[DELETE_BUTTON]?.pressed);
    if (!tap || !this.route) return;
    const card = this.panel.querySelector<HTMLDialogElement>('#pause dialog[open]');
    if (card) cardPad(card, tap);
    else menuPad(this, tap);
  }
  /** The element `id` on the stage. */
  part<Element extends HTMLElement = HTMLElement>(id: string): Element {
    const found = this.page.getElementById(id);
    if (!found) throw new Error(`the menus have no #${id}`);
    return found as Element;
  }
  /** Tells the game what the player chose. */
  choose(choice: Choice): void {
    if (choice.kind === 'commander' && choice.action === 'play') this.slot = choice.slot;
    // A pilot named alone is new to their slot, and starts with nothing an earlier one of that name kept there.
    if (choice.kind === 'localPilot') forgetCommander(() => this.commanderKept(), choice.alias);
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

  /** The browser's storage, as the commander played has it. */
  commanderKept(): ReturnType<ReturnType<typeof commanderStorage>> {
    return commanderStorage(this.storage, this.slot)();
  }

  private drawActor(): void {
    if (!this.actor || !['paused', 'commanders'].includes(this.route)) return;
    for (const canvas of this.panel.querySelectorAll<HTMLCanvasElement>('canvas.pauseActor'))
      showEven(canvas, this.actor);
  }

  get firstPauseTab(): number {
    return this.fieldTab ? 0 : 1;
  }

  pauseSelect(index: number, focus = true): void {
    const first = this.firstPauseTab;
    const count = TAB_COUNT - first;
    this.pauseTab = first + ((index - first + count) % count);
    for (let j = first; j < TAB_COUNT; j++) {
      const tab = this.part('pauseTab' + j);
      tab.setAttribute('aria-selected', String(j === this.pauseTab));
      tab.tabIndex = j === this.pauseTab ? 0 : -1;
      this.part('pauseView' + j).hidden = j !== this.pauseTab;
    }
    if (this.pauseTab === 2) this.roster?.refresh();
    if (focus) recordFocus(this.part('pauseTab' + this.pauseTab));
  }

  back(): void {
    if (this.commanders) this.commanders.back();
    else if (this.route === 'history') this.part('editLook').click();
    else if (this.route === 'clear') this.part('keep').click();
    else this.action('escape');
  }

  resume(): void {
    this.choose({ kind: 'resume' });
  }

  changed(control: HTMLInputElement): void {
    const name = control.id as keyof Prefs;
    this.prefs =
      name === 'volume'
        ? withVolume(this.prefs, Number(control.value))
        : { ...this.prefs, [name]: control.type === 'checkbox' ? control.checked : +control.value };
    this.send({ kind: 'prefs', prefs: this.prefs });
    if (name === 'steady') this.part('pause').toggleAttribute('data-reduced-motion', this.prefs.steady);
    updateSetting(control);
    this.keep();
  }
  /** Keeps the settings in the browser, where it keeps anything. */
  keep(): void {
    try {
      this.storage().setItem(PREFS_KEY, JSON.stringify(this.prefs));
      this.deviceSettings = true;
    } catch {
      this.deviceSettings = false;
    }
    this.storageNote();
  }

  private storageNote() {
    const note = this.panel.querySelector('.stFoot [role="status"]')?.lastChild;
    if (note && this.deviceSettings !== undefined)
      note.textContent = this.deviceSettings ? 'Saved on this device.' : 'Session only. Device storage unavailable.';
  }

  private restoreSettings() {
    if (!this.paused) return;
    this.open(this.paused);
    this.pauseSelect(TAB_COUNT - 1);
    recordFocus(this.part('clear'));
  }
  /** Opens `kind`, in place of any menu open. */
  open(menu: Menu | { readonly kind: 'clear' }): void {
    if (menu.kind === 'commanders' && this.commanders) return this.commanders.update(menu);
    this.commanders = null;
    this.roster?.dispose();
    this.roster = null;
    const { kind } = menu;
    const { panel } = this;
    this.route = kind;
    panel.hidden = false;
    this.part('skip').hidden = true;
    const field = ['create', 'history', 'account', 'policy'].includes(kind);
    panel.className = (field ? 'field' : kind === 'complete' ? 'end' : 'center') + ' view-' + kind;
    switch (menu.kind) {
      case 'commanders':
        // The pause menu's frame, and its place on every screen size.
        panel.classList.add('view-paused');
        this.commanders = new CommanderPanel(panel, menu, this.storage, this.prefs.steady, (choice) =>
          this.choose(choice),
        );
        return;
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
        this.click('keep', () => this.restoreSettings());
        this.click('erase', () => {
          try {
            this.storage().removeItem(PREFS_KEY);
            this.deviceSettings = undefined;
          } catch {
            this.deviceSettings = false;
          }
          const view = this.page.defaultView ?? window;
          this.prefs = freshPrefs(view.matchMedia('(prefers-reduced-motion: reduce)').matches);
          this.send({ kind: 'prefs', prefs: this.prefs });
          // A device reset must not invoke the worker's return-to-title action.
          this.restoreSettings();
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
        panel.innerHTML = completeCard(menu.tags, menu.practice, menu.bank);
        this.click('finish', () => this.choose({ kind: 'finish' }));
        if (!menu.practice) this.click('board', () => this.choose({ kind: 'board' }));
        break;
    }
    // Keep keyboard focus inside the active panel. Never open a touch keyboard on entry.
    if (menu.kind === 'paused' && this.fieldTab && menu.focus === 'utility') {
      const slot = panel.querySelector<HTMLElement>('#packGrid button[aria-pressed="true"]');
      if (slot) {
        recordFocus(slot);
        this.part('itemInfo').parentElement?.scrollIntoView({ block: 'nearest' });
        return;
      }
    }
    if (menu.kind === 'paused' && this.fieldTab && menu.inspectBuffs) {
      const buffs = panel.querySelector<HTMLButtonElement>('#inspectBuffs');
      if (buffs) return recordFocus(buffs);
    }
    const first = menu.kind === 'complete' && !menu.practice ? 'board' : FIRST[kind];
    if (first) this.part(first).focus();
    else (panel.firstChild as HTMLElement | null)?.focus?.({ preventScroll: true });
  }

  private openPaused(run: Paused): void {
    this.fieldTab = inMission(run.step, run.practice, run.drill);
    const kept = () => this.commanderKept();
    const crew = run.localCrew ? localCrew(kept, run.alias) : null;
    if (this.paused !== run) {
      this.lead = this.fieldTab && crew ? selectedStarfarer(crew, run.alias) : null;
      this.command = crew ? commandRecord(crew, run.alias) : null;
    }
    this.paused = run;
    const grants = [...(run.earnedGlyphs ?? []), ...localMarketGlyphs(crew, run.alias)];
    const banner = personalBanner(run.alias, grants, kept);
    const titles = titleList(run.alias, run.earnedTitles, kept);
    this.panel.innerHTML = pausedCard(run, this.prefs, this.touchScreen, this.lead, this.command, banner, titles);
    wireCommander(
      this.part('pause'),
      run.commanderLook,
      banner,
      titles,
      run.canDress
        ? (outfit, headset) => {
            this.choose({ kind: 'wardrobe', outfit, headset });
            if (run.commanderLook) this.paused = { ...run, commanderLook: { ...run.commanderLook, outfit, headset } };
            return true;
          }
        : undefined,
    );
    for (const name of this.panel.querySelectorAll('[data-alias]')) name.textContent = run.alias;
    for (const arrow of this.panel.querySelectorAll<HTMLButtonElement>('[data-turn]')) {
      this.click(arrow.id, () =>
        this.choose({ kind: 'turnCommander', direction: arrow.dataset['turn'] === 'left' ? -1 : 1 }),
      );
    }
    this.drawActor();
    if (this.fieldTab) {
      bindInventory(this, run);
      if (this.lead) wireStarfarer(this.part('pause'), this.lead, run);
      if (run.primary && !run.rescue) {
        const root = this.part('pause');
        wireArmory(root, wireWeapon(root), run.primary, run.canOperate, (selection) =>
          this.choose({ kind: 'armory', selection }),
        );
      }
    }
    const hub = stageOf(run.step).screen === 'hub';
    this.roster = wireSocial(
      this.part('pause'),
      this.social,
      run.social ?? soloRoster(run.alias, hub ? 'orbit' : 'mission', hub ? 'Iron Vow' : 'The Hollow Orbit'),
      banner,
      titles,
    );
    this.pauseSelect(run.openSocial ? 2 : this.firstPauseTab, false);
    for (let i = this.firstPauseTab; i < TAB_COUNT; i++) this.click('pauseTab' + i, () => this.pauseSelect(i));
    const settings = this.part('pauseView3');
    settings.dataset['category'] = this.settingGroup;
    wireSettings(settings);
    this.storageNote();
    for (const input of settings.querySelectorAll<HTMLInputElement>('input')) {
      input.oninput = () => this.changed(input);
    }
    this.click('continue', () => this.resume());
    this.click('return', () => this.choose({ kind: 'saveTitle' }));
    if (!run.practice) {
      this.click('switch', () => this.choose({ kind: 'switchCommander' }));
      this.click('clear', () => {
        this.settingGroup = settings.dataset['category'] ?? 'audio';
        this.open({ kind: 'clear' });
      });
    }
    this.app?.fill();
  }

  /** The menu closes, as the game leaves it. Focus left inside it goes back to the game's canvas. */
  private close(): void {
    this.commanders = null;
    this.roster?.dispose();
    this.roster = null;
    const held = this.panel.contains(this.page.activeElement);
    this.panel.hidden = true;
    this.panel.innerHTML = '';
    this.actor?.close();
    this.actor = null;
    this.lead = null;
    this.command = null;
    this.fieldTab = false;
    this.paused = null;
    this.settingGroup = 'audio';
    this.route = '';
    if (held) this.canvas.focus({ preventScroll: true });
  }

  /** M mutes on menus, U also mutes in pause. Escape and P close the pause
   *  menu, and Escape leaves a policy. */
  private action(key: string): void {
    const paused = this.route === 'paused';
    if (key === 'escape' && this.commanders) return this.commanders.back();
    if ((key === 'u' && paused) || key === 'm') {
      // In pause, wherever focus is, as from the panel itself.
      if (paused && flipMute(this)) return;
      this.prefs = withVolume(this.prefs);
      this.send({ kind: 'prefs', prefs: this.prefs });
      if (paused) this.keep();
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
    const key = (event.key ?? '').toLowerCase();
    this.commanders?.key(event);
    if (target.matches?.('button') && ['enter', ' '].includes(key)) return;
    if (!event.repeat) this.action(key);
  }
}

// Extend the original inspection dialog so focus, escape and pad navigation stay with the pause menu.
export function wireArmory(
  root: HTMLElement,
  dialog: HTMLDialogElement,
  gun: NonNullable<Paused['primary']>,
  available: boolean,
  equip: (selection: ArmoryChoice) => void,
) {
  const foundry = gun.foundry;
  if (!foundry) return;
  const box = dialog.querySelector<HTMLElement>('.sfIssued')!;
  void fetchCatalog().then(
    (book) => {
      if (!dialog.isConnected) return;
      root.style.setProperty('--field-icon', picture(book, gun.name, gun.armory?.sight ?? 0));
      if (!available) {
        box.querySelector('p')!.textContent = 'Finish your current action and sheathe the blade to change weapons.';
        return;
      }
      function update(selection: ArmoryChoice, focus?: number) {
        box.innerHTML = fitting(book, selection, gun.armory);
        const buttons = box.querySelectorAll('button');
        buttons.forEach((button, index) => {
          button.onclick = () =>
            index === buttons.length - 1 ? equip(selection) : update(nextOption(book, selection, index), index);
        });
        if (focus !== undefined) buttons[focus]?.focus({ preventScroll: true });
      }
      update(gun.armory ?? { foundry, variant: 0, sight: 0 });
    },
    () => {
      box.querySelector('p')!.textContent = 'Weapon catalog unavailable. Reopen the inventory to retry.';
    },
  );
}
