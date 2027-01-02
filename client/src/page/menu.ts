import type { UnionRecord } from '../platform/union.ts';
import { openCommission, unionFields, unionChoice } from './registryForm.ts';
// The worker owns game state. The page owns focus, accessible names and browser preferences.
import { type solRelay, terminalOf } from './solRelay.ts';

import { vesselBook } from './evidenceBook.ts';
import { bindCargo } from './cargoScreens.ts';
import { AccountPart } from './accountPart.ts';
import type { Choice, Menu, MenuSaid, Paused, Prefs, ToGame } from '../platform/messages.ts';
import { openCreate, openHistory, noteSettings, refreshReturn, updateSetting } from './menuForms.ts';
import { wireBindings, wireCommander, wireSettings, wireSocial, wireStarfarer, wireWeapon } from './menuForms.ts';
import { openAccount, openLocalPilot } from './menuAccount.ts';
import { PREFS_KEY, withVolume } from '../platform/preferences.ts';
import { mountStage } from './menuStage.ts';
import { stageControl, pausePages, visible } from './menuLook.ts';
import { cardPad } from './inspect.ts';
import { bindInventory, flipMute, menuPad, PadEdges, recordFocus, recordKeys } from './menuKeys.ts';
import { type Panel, pauseStart, resumeKey, showsCrew, TAB_COUNT } from './menuKeys.ts';
import { wireArmory } from './armoryPanel.ts';
import { pauseContext } from '../platform/missionAccess.ts';
import { commandRecord } from '../../../shared/crew/commandRecord.ts';
import { localCrew, selectedStarfarer } from '../../../shared/crew/starfarer.ts';
import { titleList } from './titleBand.ts';
import { soloRoster } from '../platform/social.ts';
import { SocialDesk } from './socialDesk.ts';
import { type CrewBook, CrewBooks, type CrewReader, crewSaid } from './crewBook.ts';
import { pausedBanner } from './commanderBanner.ts';
import { CommanderPanel, FoundryPanel, DELETE_BUTTON } from './commanderScreen.ts';
import { commanderStorage, forgetCommander } from './commanderStorage.ts';
import type { DesktopBridge } from '../platform/desktop.ts';
import { AppPart } from './menuDesktop.ts';
import { type Asked, openConfirm, openWelcome } from './menuConfirm.ts';
import { firstOf } from './menuFirst.ts';
import { openOutcome } from './menuOutcome.ts';
import { OperationsDesk } from './operationsDesk.ts';
import { PauseFigures, showEven } from './evenPixels.ts';
import { pausedCard } from './menuPauseText.ts';
import { repacked } from './pauseInventory.ts';
import { turnMenu, depart, steadyPage } from './pageMotion.ts';
import { playingLabels, completeCard, defeatCard, freshPrefs } from './menuText.ts';

// The page handles crew storage, conversations and dedicated screens before forwarding menu events.
type PageEvent = 'mail' | 'readWatch' | 'courtRecords' | 'enlist' | 'chatAnswer' | 'chatState' | 'amendNews';
type Heard = Exclude<MenuSaid, { kind: PageEvent | 'union' | 'envoy' | 'briefing' | 'news' | 'evidence' }>;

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
  private playing: Extract<Heard, { kind: 'playing' }>['where'] = 'title';
  private readonly send: (message: ToGame, transfer?: Transferable[]) => void;
  private readonly gesture: (event: Event) => void;
  private readonly storage: () => Storage;
  /** Settings' App part, where the page runs in the desktop app. */
  private readonly app: AppPart | null;
  private deviceSettings: boolean | undefined;
  private settingGroup = 'audio';
  terminalAudio: Pick<Parameters<typeof solRelay>[0], 'sound' | 'voice'> = { voice: () => {}, sound: () => {} };
  private relay: ReturnType<typeof solRelay> | undefined;
  private readonly edges = new PadEdges();
  /** Shows the pack in the open pause menu as the game last said it, where there is one. */
  private cargo: ReturnType<typeof bindCargo>;
  /** The run the open pause menu shows, which it is drawn again from. */
  private paused: Paused | null = null;
  private picture: ImageBitmap | null = null;
  readonly social = new SocialDesk((choice) => this.choose(choice));
  readonly crews = new CrewBooks((choice) => this.choose(choice));
  private roster: ReturnType<typeof wireSocial> | null = null;
  /** Stops the open pause menu from following the crew. */
  private unwatch: (() => void) | null = null;
  /** Whether the crew changed while the open pause menu could not be drawn again. */
  private behind = false;
  firstPauseTab: number = TAB_COUNT - 1;
  private readonly figures = new PauseFigures();
  private foundry: FoundryPanel | null = null;
  private account: AccountPart | null = null;
  /** The title's commander screen, while it is open. */
  private commanders: CommanderPanel | null = null;
  /** The vessel's large screen, while it is open. */
  private operations: OperationsDesk | null = null;
  /** Says what the accounts, or the browser's storage, refused, on the account or callsign form or in Settings. */
  refused: ((why: string) => void) | null = null;
  private slot = 0; // The slot of the commander played, whose own banner, title and crew the browser keeps.
  private slidFrom = 0; // The volume as its slider was last taken hold of.
  /** Builds the stage round `canvas` on `page`, its settings read from `storage` and sent with `send`; `gesture` hears
   *  each key and press in a menu, as the browser lets sound start only on one. */
  constructor(
    page: Document,
    canvas: HTMLCanvasElement,
    send: (message: ToGame, transfer?: Transferable[]) => void,
    gesture: (event: Event) => void,
    storage: () => Storage = () => localStorage,
    desktop: DesktopBridge | null = null,
  ) {
    [this.page, this.canvas, this.send, this.gesture, this.storage] = [page, canvas, send, gesture, storage];
    this.app = desktop && new AppPart(page, desktop);
    const { prefs, touchScreen, unavailable } = mountStage(page, canvas, storage);
    this.prefs = prefs;
    this.touchScreen = touchScreen;
    if (unavailable) this.deviceSettings = false;
    this.panel = this.part('panel');
    this.overlay = this.part<HTMLCanvasElement>('overlay');
    this.foreground = this.part<HTMLCanvasElement>('foreground');
    this.send({ kind: 'prefs', prefs: this.prefs });
    this.panel.addEventListener('keydown', (event) => {
      this.gesture(event);
      if (!this.relay) recordKeys(this, event);
    });
    // What came of the crew while a card was open is drawn as the card closes, once its button has the focus again.
    this.panel.addEventListener('close', () => setTimeout(() => this.behind && this.redraw()), true);
    this.panel.addEventListener('click', (event) => {
      const union = unionChoice(event.target as Element);
      if (union) return this.choose(union);
      if (this.route === 'welcome' && !(event.target as Element).closest('button'))
        this.part('beginWatch').focus({ preventScroll: true });
    });
    for (const part of [this.panel, this.part('skip')]) {
      part.addEventListener('pointerdown', (event) => {
        this.panel.removeAttribute('data-pad');
        this.choose({ kind: 'pointer', touch: event.pointerType === 'touch' });
      });
      part.addEventListener('mousedown', (event) => this.gesture(event));
    }
    // Heard before the window, where the game hears its keys: while a menu is open, every key pressed is the menu's.
    page.addEventListener('keydown', (event) => this.routeKeys(event));
    page.addEventListener('keyup', (event) => this.commanders?.key(event));
    page.defaultView?.addEventListener('blur', () => {
      (this.commanders ?? this.operations)?.letGo();
      this.panel.querySelector<HTMLDialogElement>('#bindCard[open]')?.close();
    });
    this.part('cut').onclick = () => this.choose({ kind: 'skip' });
  }
  heard(said: Heard): void {
    switch (said.kind) {
      case 'menu':
        this.prefs = said.prefs;
        steadyPage(this.page, this.prefs.steady);
        if (said.menu) this.open(said.menu);
        else this.close();
        return;
      case 'returnClock':
        this.paused = refreshReturn(this.panel, this.paused, said.reading);
        return;
      case 'cargoView':
        if (this.paused) this.paused = repacked(this.paused, said.cargo);
        return this.cargo?.(said.cargo);
      case 'pauseActor':
        this.figures.set(said.picture, said.soldier);
        if (['paused', 'commanders'].includes(this.route)) this.figures.show(this.panel);
        return;
      case 'portrait':
        this.picture?.close();
        this.picture = said.picture;
        this.drawPortrait();
        return;
      case 'roster':
      case 'inspection':
      case 'socialAnswer':
        return this.social.heard(said);
      case 'crew':
        return this.crews.heard(said);
      case 'account':
        this.account?.heard(said.account, said.done);
        return;
      case 'accountRefused':
        this.refused?.(said.why);
        return;
      case 'announce':
        this.part('announce').textContent = said.text;
        return;
      case 'skip':
      case 'loading':
        return stageControl(this, said);
      case 'playing':
        this.playing = said.where;
        this.canvas.setAttribute('aria-label', playingLabels(this.prefs)[this.playing]);
        if (said.where !== 'title' && !this.route) this.canvas.focus({ preventScroll: true });
        return;
      case 'cursor':
        this.canvas.style.cursor = said.cursor;
        return;
    }
  }
  /** Each page frame: the pad works the menu that is open, unless another screen `covered` it. */
  frame(pads: readonly (Gamepad | null)[], covered = false): void {
    const tap = this.edges.read(pads);
    if (covered) return;
    this.commanders?.frame(performance.now(), !!tap?.(DELETE_BUTTON), this.edges.held(DELETE_BUTTON));
    this.account?.frame(performance.now(), this.edges.held(0));
    this.operations?.frame(performance.now(), !!tap?.(0), this.edges.held(0));
    if (!tap || !this.route) return;
    if (this.relay) return this.relay.pad(tap);
    const card = this.panel.querySelector<HTMLDialogElement>('#pause dialog[open]:not(.opFilm)');
    if (card) cardPad(card, tap);
    else menuPad(this, tap);
  }
  part<Element extends HTMLElement = HTMLElement>(id: string): Element {
    const found = this.page.getElementById(id);
    if (!found) throw new Error(`the menus have no #${id}`);
    return found as Element;
  }
  choose(choice: Choice): void {
    if (choice.kind === 'commander' && choice.action === 'play') {
      this.slot = choice.slot;
      this.crews.progress.select(this.slot);
    }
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
    return this.commanderShelf()();
  }

  /** Keep late crew refreshes on the same slot as the original visit. */
  commanderShelf() {
    return commanderStorage(this.storage, this.slot);
  }

  /** The crew of the commander played, wherever it is kept. */
  crewBook(who: CrewReader, slot = this.slot): CrewBook {
    return this.crews.book(who, slot, commanderStorage(this.storage, slot));
  }

  pauseSelect(index: number, focus = true): void {
    const first = this.firstPauseTab;
    const count = TAB_COUNT - first;
    this.pauseTab = first + ((index - first + count) % count);
    if (this.behind && showsCrew(this.pauseTab)) this.redraw();
    pausePages(this, focus);
    if (this.pauseTab === 2) this.roster?.refresh();
    if (focus) recordFocus(this.part('pauseTab' + this.pauseTab));
  }

  back(): void {
    if (this.foundry) this.foundry.back();
    else if (this.commanders) this.commanders.back();
    else if (this.operations) this.operations.back();
    else if (this.route === 'history') this.part('editLook').click();
    else if (this.route === 'clear') this.part('keep').click();
    else this.action('escape');
  }

  turnOperations(step: number): void {
    this.operations?.turn(step);
  }

  resume(): void {
    this.choose({ kind: 'resume' });
  }

  changed(control: HTMLInputElement, muting = false): void {
    const name = control.id as keyof Prefs;
    this.prefs =
      name === 'volume'
        ? withVolume(this.prefs, Number(control.value), muting ? 0 : this.slidFrom)
        : { ...this.prefs, [name]: control.type === 'checkbox' ? control.checked : +control.value };
    this.send({ kind: 'prefs', prefs: this.prefs });
    if (name === 'steady') {
      this.part('pause').toggleAttribute('data-reduced-motion', this.prefs.steady);
      steadyPage(this.page, this.prefs.steady);
    }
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
    if (this.deviceSettings !== undefined) noteSettings(this.panel, this.deviceSettings);
  }

  /** Back to the settings from a question asked over them, at the control `asker` that asked it. */
  restoreSettings(asker: string) {
    if (!this.paused) return;
    this.reopen(this.paused);
    this.pauseSelect(TAB_COUNT - 1, false);
    recordFocus(this.part(asker));
  }
  /** Puts this device's settings back as they were at first. */
  resetSettings() {
    try {
      this.storage().removeItem(PREFS_KEY);
      this.deviceSettings = undefined;
    } catch {
      this.deviceSettings = false;
    }
    const view = this.page.defaultView ?? window;
    this.prefs = freshPrefs(view.matchMedia('(prefers-reduced-motion: reduce)').matches);
    steadyPage(this.page, this.prefs.steady);
    this.send({ kind: 'prefs', prefs: this.prefs });
  }
  /** Lets go of the parts of the menu open that hold something, as it closes or another opens over it. */
  private letGo(): void {
    this.relay?.dispose();
    this.relay = undefined;
    this.foundry?.dispose();
    this.roster?.dispose();
    this.operations?.dispose();
    this.cargo = undefined;
    this.unwatch?.();
    this.behind = false;
    this.foundry = this.roster = this.commanders = this.refused = this.account = this.unwatch = null;
    this.operations = null;
  }
  /** Opens `kind`, in place of any menu open; `again` where it is the pause menu drawn anew. */
  open(menu: Menu | Asked, again = false): void {
    if (menu.kind === 'commanders' && this.commanders) return this.commanders.update(menu);
    if (menu.kind === 'operations' && this.operations) return this.operations.update(menu);
    this.letGo();
    const { kind } = menu;
    const { panel } = this;
    if (kind === 'clear') this.settingGroup = this.part('pauseView3').dataset['category'] ?? 'audio';
    turnMenu(panel, this.route, kind);
    [this.route, panel.hidden] = [kind, false];
    visible(this.part('skip'), false);
    const field = ['commission', 'create', 'history', 'account', 'policy'].includes(kind);
    panel.className = (field ? 'field' : kind === 'complete' ? 'end' : 'center') + ' view-' + kind;
    if (['commission', 'create', 'history'].includes(kind)) panel.classList.add('creator');
    switch (menu.kind) {
      case 'welcome':
        openWelcome(this);
        break;
      case 'foundry':
        this.foundry = new FoundryPanel(panel, menu, this.send, () => this.commanderKept(), this.prefs.steady);
        return;
      case 'commanders':
        this.crews.progress.select(null);
        // The pause menu's frame, and its place on every screen size.
        panel.classList.add('view-paused');
        this.commanders = new CommanderPanel(panel, menu, this.storage, this.prefs.steady, (choice) =>
          this.choose(choice),
        );
        return;
      case 'operations':
        panel.classList.add('view-paused');
        this.operations = new OperationsDesk(this, menu, (window, moved) =>
          this.send({ kind: 'shipWindow', window }, moved),
        );
        this.part(this.part('opView').getAttribute('aria-labelledby')!).focus();
        return;
      case 'account':
        if (menu.online) openAccount(this, menu);
        else openLocalPilot(this);
        break;
      case 'commission':
        openCommission(this, menu);
        break;
      case 'create':
        openCreate(this, menu);
        break;
      case 'history':
        openHistory(this, menu);
        break;
      case 'paused':
        if (menu.terminal) {
          this.relay = terminalOf(this, menu, this.social);
          return;
        }
        this.openPaused(menu, again);
        break;
      case 'clear':
        openConfirm(this, menu, this.paused);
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
      case 'outcome':
        openOutcome(this, menu);
        break;
      case 'complete':
        panel.innerHTML = completeCard(menu.practice, menu.bank, menu.vesselName);
        this.click('finish', () => this.choose({ kind: 'finish' }));
        if (!menu.practice) this.click('board', () => this.choose({ kind: 'board' }));
        break;
    }
    // Keep keyboard focus inside the active panel. Never open a touch keyboard on entry.
    if (menu.kind === 'paused' && this.firstPauseTab === 0) {
      const marked = '#packGrid [aria-pressed="true"], #equipUtility[aria-pressed="true"]';
      const slot = menu.focus === 'utility' && panel.querySelector<HTMLElement>(marked);
      if (slot) {
        recordFocus(slot);
        this.part('itemInfo').parentElement?.scrollIntoView({ block: 'nearest' });
        return;
      }
      const buffs = menu.inspectBuffs && panel.querySelector<HTMLButtonElement>('#inspectBuffs');
      if (buffs) return recordFocus(buffs);
    }
    const first = firstOf(menu);
    if (first) this.part(first).focus();
    else (panel.firstChild as HTMLElement | null)?.focus?.({ preventScroll: true });
  }

  private openPaused(run: Paused, again: boolean): void {
    this.firstPauseTab = pauseStart(run);
    const intro = this.firstPauseTab === TAB_COUNT - 1;
    if (intro) this.panel.innerHTML = pausedCard(run, this.prefs, this.touchScreen);
    else this.openCrew(run, again);
    this.paused = run;
    this.pauseSelect(!intro && run.openSocial ? 2 : this.firstPauseTab, false);
    for (let i = this.firstPauseTab; i < TAB_COUNT; i++) this.click('pauseTab' + i, () => this.pauseSelect(i));
    const settings = this.part('pauseView3');
    settings.dataset['category'] = this.settingGroup;
    wireSettings(settings);
    wireBindings(settings, run, this, this.send);
    this.storageNote();
    for (const input of settings.querySelectorAll<HTMLInputElement>('input')) {
      input.oninput = () => this.changed(input);
      if (input.id === 'volume') input.onfocus = input.onpointerdown = () => (this.slidFrom = this.prefs.volume);
    }
    const part = this.page.getElementById('account');
    if (part) {
      const account = (this.account = new AccountPart(part, (choice) => this.choose(choice)));
      this.refused = (why) => account.refused(why);
    }
    this.click('continue', () => this.resume());
    const action = run.firstWatch;
    if (action && settings.querySelector('#firstWatch'))
      this.click('firstWatch', () => this.choose({ kind: 'firstWatch', action }));
    const goes = (to: 'saveTitle' | 'switchCommander') => () =>
      run.shared ? this.open({ kind: 'clear', leaves: { to, alone: !!run.alone } }) : this.choose({ kind: to });
    this.click('return', goes('saveTitle'));
    if (!run.practice) {
      this.click('switch', goes('switchCommander'));
      this.click('clear', () => this.open({ kind: 'clear' }));
    }
    this.app?.fill();
  }

  /** Draws the open pause menu again as the crew is now: once a tab that shows the crew is chosen, where the one open
   *  does not or something is inspected over it. */
  private redraw(): void {
    if (!this.paused) return;
    this.behind = !showsCrew(this.pauseTab) || !!this.panel.querySelector('dialog[open]');
    if (this.behind) return;
    const { pauseTab } = this;
    const held = this.page.activeElement?.id;
    this.settingGroup = this.part('pauseView3').dataset['category'] ?? 'audio';
    this.reopen(this.paused);
    this.pauseSelect(pauseTab, false);
    if (held) this.page.getElementById(held)?.focus({ preventScroll: true });
  }

  /** Opens the pause menu over itself, on what it was opened with but for the people there, whom the desk has as the
   *  game last said them. */
  private reopen(run: Paused): void {
    this.open({ ...run, social: this.social.snapshot(), openSocial: false, inspectBuffs: false }, true);
  }

  unionNames(run = this.paused, record?: UnionRecord | null): void {
    unionFields(this.panel, this.slot, run, record);
    if (this.pauseTab === 2) this.roster?.refresh();
  }
  private openCrew(run: Paused, again: boolean): void {
    const context = pauseContext(run);
    const book = this.crewBook({ ...run, localCrew: !run.online });
    const crew = localCrew(book.open, run.alias);
    this.unwatch = book.watch(() => this.redraw());
    // The accounts may have paid the crew since the page last read it, which one ask as the menu opens finds out.
    if (!again) book.ask().catch(() => undefined);
    const picked = () => (crew ? selectedStarfarer(crew, run.alias, book.now()) : null);
    const lead = context === 'deployment' ? (run.soldier ?? picked()) : null;
    const [command, said] = [crew ? commandRecord(crew, run.alias) : null, crewSaid(book.open)];
    // The card keeps what the commander puts on, as it may be drawn again before the game's next word.
    const wear = (choice: Choice, worn: Partial<Paused>) => {
      this.choose(choice);
      if (this.paused) this.unionNames((this.paused = { ...this.paused, ...worn }));
    };
    const sendGlyph = (glyph: number) => wear({ kind: 'wearGlyph', glyph }, { glyph });
    const banner = pausedBanner(run, crew, () => this.commanderKept(), sendGlyph);
    const titles = titleList(
      { alias: run.alias, record: book.titles(), worn: run.title, online: !!run.online },
      (title) => wear({ kind: 'wearTitle', title }, { title }),
      () => this.commanderKept(),
    );
    const archive = vesselBook(run, () => this.commanderKept());
    this.panel.innerHTML = pausedCard(run, this.prefs, this.touchScreen, lead, command, banner, titles, said, archive);
    if (!run.anonymous)
      wireCommander(
        this.part('pause'),
        run.commanderLook,
        banner,
        titles,
        run.canDress
          ? (outfit, headset, trying) => {
              const commanderLook = { ...run.commanderLook, outfit, headset };
              wear({ kind: 'wardrobe', outfit, headset, trying }, trying ? {} : { commanderLook });
            }
          : undefined,
        archive,
      );
    this.unionNames(run);
    for (const arrow of this.panel.querySelectorAll<HTMLButtonElement>('[data-turn]')) {
      this.click(arrow.id, () =>
        this.choose({ kind: 'turnCommander', direction: arrow.dataset['turn'] === 'left' ? -1 : 1 }),
      );
    }
    this.figures.show(this.panel);
    if (context === 'deployment') {
      bindInventory(this, run);
      this.cargo = bindCargo(this, run);
      if (lead) wireStarfarer(this.part('pause'), lead, run);
      if (run.primary && !run.rescue) {
        const root = this.part('pause');
        wireArmory(root, wireWeapon(root), run, (selection) => this.choose({ kind: 'armory', selection }));
      }
    }
    // The game says who is in the city and aboard the vessel; alone, a deployment has the player only.
    const social = run.social ?? soloRoster(run.alias, 'mission', 'The Hollow Orbit');
    this.social.heard({ kind: 'roster', social });
    this.roster = wireSocial(this.part('pause'), this.social, social, banner, titles);
  }

  /** The menu closes, as the game leaves it. Focus left inside it goes back to the game's canvas. */
  private close(): void {
    this.letGo();
    const held = this.panel.contains(this.page.activeElement);
    depart(this.panel);
    this.panel.hidden = true;
    this.panel.innerHTML = '';
    this.figures.clear();
    this.firstPauseTab = TAB_COUNT - 1;
    this.paused = null;
    this.settingGroup = 'audio';
    this.route = '';
    this.canvas.setAttribute('aria-label', playingLabels(this.prefs)[this.playing]);
    if (held) this.canvas.focus({ preventScroll: true });
  }

  /** M mutes on menus, U also mutes in pause. Escape and P close the pause
   *  menu, and Escape leaves a policy or a screen that may be left. */
  private action(key: string): void {
    const paused = this.route === 'paused';
    if (key === 'escape' && this.route === 'welcome') return this.part('exploreCourt').focus();
    if (key === 'escape' && (this.commanders ?? this.operations)) return this.back();
    if ((key === 'u' && paused) || key === 'm') {
      // In pause, wherever focus is, as from the panel itself.
      if (paused && flipMute(this)) return;
      this.prefs = withVolume(this.prefs);
      this.send({ kind: 'prefs', prefs: this.prefs });
      if (paused) this.keep();
    } else if (paused && resumeKey(this, key)) this.resume();
    else if (key === 'escape' && this.route === 'policy') this.page.getElementById('backPolicy')?.click();
  }

  /** A key pressed anywhere while a menu is open, as the reference's game hears it: kept from the game. */
  private routeKeys(event: KeyboardEvent): void {
    if (!this.route) return;
    event.stopPropagation();
    const target = event.target as Element;
    if (!this.panel.contains(target)) this.gesture(event);
    if (this.relay) return this.relay.key(event);
    if (event.metaKey) this.commanders?.key(event);
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (target.matches?.('input, select, textarea') && event.key !== 'Escape') return;
    const key = (event.key ?? '').toLowerCase();
    this.commanders?.key(event);
    if (target.matches?.('button') && ['enter', ' '].includes(key)) return;
    if (!event.repeat) this.action(key);
  }
}
