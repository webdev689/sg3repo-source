import { arrive } from './pageMotion.ts';
// The vessel's large screen as the player works it: its tabs, what is picked in each, the ship shown as it would be,
// and the button held to buy. What the vessel has is the game's, which says it again as the rules change it.
import { commandFunds, commandRecord } from '../../../shared/crew/commandRecord.ts';
import { localCrew } from '../../../shared/crew/starfarer.ts';
import type { OperationsMenu, ShipWindow } from '../platform/operations.ts';
import { ordnance, rankOf } from '../platform/ordnance.ts';
import { drawOrdnanceEmblem } from '../platform/ordnanceEmblems.ts';
import { OrdnanceFilm } from './ordnanceFilm.ts';
import { LEVELS, levelsOf, modules, withLevel } from '../platform/vesselModules.ts';
import { type CrewBook, crewSaid } from './crewBook.ts';
import { Hold, letSlide } from './hold.ts';
import type { Menus } from './menu.ts';
import {
  heading,
  moduleDetail,
  moduleList,
  moduleOffer,
  operationsAdvice,
  operationsFrame,
  ordnanceDetail,
  ordnanceList,
  ordnanceOffer,
  ordnancePicture,
  packSwap,
  requiredModule,
  type Offer,
  type Picked,
  tabs,
  vesselDetail,
  vesselForm,
  workedBy,
} from './operationsPanel.ts';
import { type Registered, wireRegistry } from './registryForm.ts';

const [VESSEL, ORDNANCE, MODULES] = [0, 1, 2];
/** How long the button is held to buy, and how long the game has to answer, milliseconds. */
export const BUY_MS = 700;
const ANSWER_MS = 6000;
/** The most pixels across that the ship is drawn at. */
const WIDEST = 1440;

const HOLD_ON = 'Hold until the bar fills.';
const UNANSWERED = 'Nothing changed, so try once more.';
const UNSURE = 'The connection dropped, so this may not be saved.';
const UNSAVED = 'Leave again to drop your unsaved changes.';

/** What the pad's A and the Enter key work: a row of a list, or the button that buys what it shows. */
const AIMED = '.opRow,#opBuy';

/** Whether the vessel has all of `registry` already. */
const same = ({ name, livery, interior }: Registered, menu: OperationsMenu): boolean =>
  name === menu.name && livery === menu.livery && interior === menu.interior;

export class OperationsDesk {
  private menu: OperationsMenu;
  private tab = VESSEL;
  private readonly film = new OrdnanceFilm();
  private picked: Picked;
  /** The registry as the player tries it, and whether it is the vessel's inside they last changed. */
  private tried: Registered;
  private inside = false;
  private readonly buying = new Hold(BUY_MS);
  private readonly holding = new Set<'pointer' | 'key' | 'pad'>();
  /** What was just asked of the game until it answers, and whether what it says now has it. Once `late` the player may
   *  ask again, and an answer is still said. */
  private asked: {
    readonly said: (menu: OperationsMenu) => string;
    readonly at: number;
    readonly done: (menu: OperationsMenu) => boolean;
    readonly late?: true;
  } | null = null;
  /** Hears the last letters typed of the name. */
  private typed = (): void => undefined;
  private leaving = false;
  private share = 0;
  private readonly menus: Menus;
  private readonly send: (window: ShipWindow | Omit<ShipWindow, 'canvas'> | null, moved?: Transferable[]) => void;
  private readonly watch: ResizeObserver;
  /** The commander's crew, whose Credits are what is left of the bank's. */
  private readonly crew: CrewBook;
  private readonly unwatch: () => void;

  constructor(menus: Menus, menu: OperationsMenu, send: OperationsDesk['send']) {
    [this.menus, this.menu, this.send] = [menus, menu, send];
    this.tried = { name: menu.name, livery: menu.livery, interior: menu.interior };
    const module = Math.max(
      0,
      levelsOf(menu.modules).findIndex((level) => level < LEVELS.length),
    );
    const level = Math.min(LEVELS.length, levelsOf(menu.modules)[module]! + 1);
    const carried = menu.reviewOrdnance && ordnance.find((piece) => piece.id === menu.brought[0]);
    const best = carried || ordnance.find((piece) => ordnanceOffer(menu, piece).ready) || ordnance[0]!;
    this.picked = { module, level, ordnance: best.id };
    menus.panel.innerHTML = operationsFrame(menu, menus.prefs.steady);
    this.wire();
    this.watch = this.openWindow(menus.part<HTMLCanvasElement>('opShip'));
    this.crew = menus.crewBook({ alias: menu.commander, localCrew: !menu.online });
    this.unwatch = this.crew.watch(() => this.head());
    this.crew.ask().catch(() => undefined);
    this.head();
    this.turnTo(menu.reviewOrdnance ? ORDNANCE : VESSEL);
  }

  /** The vessel and the money as the game has them now. */
  update(menu: OperationsMenu): void {
    const before = this.menu;
    // The tour advances on entry. Subsequent room snapshots no longer carry the opening flag.
    if (before.reviewOrdnance) menu = { ...menu, reviewOrdnance: true };
    this.menu = menu;
    this.menus.part('pause').dataset['by'] = workedBy(menu);
    // Another way of working it alone rebuilds nothing: the button that is being pressed has to stay for its click.
    const { pad, touch, settled } = before;
    if (JSON.stringify({ ...menu, pad, touch, settled }) !== JSON.stringify(before)) {
      this.head();
      this.fill();
    }
    if (menu.settled && this.asked?.done(menu)) {
      const { said } = this.asked;
      this.asked = null;
      this.say(said(menu));
    }
  }

  /** The tab `step` along from the one open, round from the last to the first. */
  turn(step: number): void {
    if (this.film.close()) return;
    this.turnTo((this.tab + step + tabs.length) % tabs.length);
    this.menus.part('opTab' + this.tab).focus();
  }

  /** Leaves the screen; with a name or paint not saved, says so first. */
  back(): void {
    if (this.film.close()) return;
    this.typed();
    if (this.unsaved() && !this.leaving) {
      if (this.tab !== VESSEL) this.turnTo(VESSEL);
      this.leaving = true;
      this.say(UNSAVED);
      this.menus.part('opSave').focus();
    } else this.menus.choose({ kind: 'resume' });
  }

  /** Each page frame at `now`: the pad's A, `padDown` as it goes down and `padHeld` while it is, and the hold. */
  frame(now: number, padDown: boolean, padHeld: boolean): void {
    const { activeElement } = this.menus.page;
    if (padDown && activeElement?.matches(AIMED)) this.holding.add('pad');
    if (!padHeld || !activeElement?.matches(AIMED)) this.holding.delete('pad');
    if (this.asked && this.waits && now - this.asked.at > ANSWER_MS) {
      this.asked = { ...this.asked, late: true };
      this.fill();
      this.say(this.asked.done(this.menu) ? UNSURE : UNANSWERED);
    }
    const button = this.menus.panel.querySelector<HTMLElement>('#opBuy');
    const { share, done } = this.buying.hold(this.holding.size > 0 && !this.waits && !!this.offer()?.ready, now);
    if (share !== this.share) button?.style.setProperty('--held', String(share));
    if (this.share > 0 && share === 0 && !done) this.say(HOLD_ON);
    this.share = share;
    if (done) this.buy(now);
  }

  /** Lets go of the button: another window has the player, and hears what they let go of. */
  letGo(): void {
    this.holding.clear();
  }

  dispose(): void {
    this.film.clear();
    this.watch.disconnect();
    this.unwatch();
    this.send(null);
  }

  /** Whether the game has yet to answer, and still may in time. */
  private get waits(): boolean {
    return !!this.asked && !this.asked.late;
  }

  private unsaved(): boolean {
    return !same(this.tried, this.menu);
  }

  /** What can be bought of what is picked on the open tab. */
  private offer(): Offer | null {
    const { menu, picked, tab } = this;
    if (tab === MODULES) return moduleOffer(menu, picked.module, picked.level);
    return tab === ORDNANCE ? ordnanceOffer(menu, this.piece()) : null;
  }

  private piece() {
    return ordnance.find(({ id }) => id === this.picked.ordnance)!;
  }

  private buy(now: number): void {
    const { module, level, ordnance: id } = this.picked;
    // The next rank takes a press of its own.
    this.holding.clear();
    if (this.tab === MODULES) {
      const has = (menu: OperationsMenu) => levelsOf(menu.modules)[module]! >= level;
      this.asked = { said: () => `${modules[module]!.name} ${LEVELS[level - 1]} is fitted.`, at: now, done: has };
      this.menus.choose({ kind: 'module', module, level });
    } else {
      const piece = this.piece();
      const rank = (this.menu.ordnance[id] ?? piece.issued) + 1;
      const has = (menu: OperationsMenu) => (menu.ordnance[id] ?? piece.issued) >= rank;
      const said = ({ brought }: OperationsMenu) => {
        if (rank > 1) return `${piece.name} is now rank ${rank}.`;
        const place = brought.indexOf(id) + 1;
        return `${piece.name} is yours. ${place ? `You bring it in place ${place}.` : 'Pick a place to bring it in.'}`;
      };
      this.asked = { said, at: now, done: has };
      this.menus.choose({ kind: 'ordnance', id, rank });
    }
  }

  /** Brings the piece picked to missions, in the place `button` stands for. */
  private bring({ dataset }: HTMLElement): void {
    const [place, { id, name }] = [Number(dataset['place']), this.piece()];
    if (this.waits || this.menu.brought[place] === id || rankOf(this.piece(), this.menu.ordnance) < 1) return;
    const swap = packSwap(this.menu, id);
    if (swap && swap.place !== place) {
      this.say(`${swap.hint}.`);
      return;
    }
    const has = (menu: OperationsMenu) => menu.brought[place] === id;
    this.asked = { said: () => `${name} is brought in place ${place + 1}.`, at: performance.now(), done: has };
    this.menus.choose({ kind: 'bring', place, id });
  }

  /** Says `words` over the button, and in a line of the frame, as a screen reader may miss what comes with its line. */
  private say(words: string): void {
    for (const line of ['opSaid', 'opTold']) this.menus.part(line).textContent = words;
  }

  /** Has the game show the ship as it is tried: with the level picked, on the modules' tab. */
  private tell(): void {
    const { tab, picked, tried, menu } = this;
    const { module, level } = picked;
    const fitted = levelsOf(menu.modules)[module]!;
    this.menus.choose({
      ...{ kind: 'refit', vessel: tried.name, livery: tried.livery, interior: tried.interior },
      part: tab === MODULES ? modules[module]!.id : this.inside ? 'inside' : 'ship',
      modules: tab === MODULES ? withLevel(menu.modules, module, Math.max(fitted, level)) : menu.modules,
    });
  }

  private head(): void {
    const held = this.menus.page.activeElement?.id === 'opLeave';
    const { commander, bank } = this.menu;
    const { open } = this.crew;
    const funds = commandFunds(commandRecord(localCrew(open, commander), commander), bank, crewSaid(open));
    this.menus.panel.querySelector('header')!.innerHTML = heading(this.menu, funds);
    this.menus.click('opLeave', () => this.back());
    if (held) this.menus.part('opLeave').focus();
  }

  private turnTo(tab: number): void {
    this.typed();
    this.typed = () => undefined;
    if (tab !== this.tab) arrive(this.menus.part('opView'), true);
    if (this.tab === ORDNANCE && tab === MODULES && this.menu.reviewOrdnance) {
      const needed = requiredModule(this.menu, this.piece());
      if (needed) this.picked = { ...this.picked, ...needed };
    }
    this.tab = tab;
    this.leaving = false;
    this.holding.clear();
    const { menus } = this;
    for (const index of tabs.keys()) {
      const each = menus.part('opTab' + index);
      each.setAttribute('aria-selected', String(index === tab));
      each.tabIndex = index === tab ? 0 : -1;
    }
    const view = menus.part('opView');
    view.setAttribute('aria-labelledby', 'opTab' + tab);
    view.dataset['tab'] = tabs[tab]!.toLowerCase();
    menus.panel.querySelector<HTMLElement>('.opMain')?.scrollTo?.(0, 0);
    menus.part('opShip').hidden = tab === ORDNANCE;
    menus.part('opGear').hidden = tab !== ORDNANCE;
    if (tab !== ORDNANCE) this.film.clear();
    const list = menus.part('opList');
    list.scrollTop = 0;
    if (tab === VESSEL) {
      list.innerHTML = vesselForm;
      this.typed = wireRegistry(
        menus,
        this.tried,
        (registry, inside) => {
          this.tried = registry;
          [this.inside, this.leaving] = [inside, false];
          this.fill();
          this.tell();
        },
        (registry) => this.save(registry),
      );
    } else {
      this.fill();
      this.tell();
      list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    }
  }

  private save(registry: Registered): void {
    this.tried = registry;
    if (!this.unsaved() || this.waits) return;
    const has = (menu: OperationsMenu) => same(registry, menu);
    this.asked = { said: () => 'Your vessel is saved.', at: performance.now(), done: has };
    this.menus.choose({ kind: 'commission', ...registry });
  }

  /** Writes the open tab's list and details as they are now, the focus kept on the same control. A press that picks a
   *  row leaves the `list`, as the row has to stay for its click. */
  private fill(list = true): void {
    const { menus, menu, picked, tab, tried } = this;
    const held = menus.page.activeElement?.id;
    const inside = menus.part('opView').contains(menus.page.activeElement);
    if (list && tab !== VESSEL)
      menus.part('opList').innerHTML = (tab === MODULES ? moduleList : ordnanceList)(menu, picked);
    if (tab === ORDNANCE) {
      const piece = this.piece();
      this.film.show(menus.part('opGear'), piece, ordnancePicture(piece), menus.prefs.steady);
    }
    // Keep help beside the list, where it cannot push the mission slots or the price off a short screen.
    const offer = this.offer();
    menus.part('opAdvice').innerHTML = offer
      ? operationsAdvice(menu, offer, tab === ORDNANCE ? this.piece() : null, menus.prefs)
      : '';
    menus.part('opDetail').innerHTML =
      tab === MODULES
        ? moduleDetail(menu, picked)
        : tab === ORDNANCE
          ? ordnanceDetail(menu, this.piece())
          : vesselDetail(menu, tried, this.unsaved());
    this.share = 0;
    // Arrowing between pieces replaces the right pane only. Keep the catalogue
    // canvases intact, including when focus changes several times per frame.
    const figures = list ? 'canvas[data-icon]' : '.opMain canvas[data-icon]';
    for (const canvas of menus.panel.querySelectorAll<HTMLCanvasElement>(figures)) drawOrdnance(canvas);
    if (!inside || !held || menus.page.activeElement?.id === held) return;
    // A button that sold the last of something is gone, so the focus goes to what it sold.
    const kept = menus.page.getElementById(held) ?? menus.panel.querySelector<HTMLElement>('.opRow[aria-pressed=true]');
    kept?.focus({ preventScroll: true });
  }

  private pick(button: HTMLElement): void {
    const { module, level, ordnance: id } = button.dataset;
    const { picked } = this;
    const next = id ? { ...picked, ordnance: id } : { ...picked, module: Number(module), level: Number(level) };
    if (JSON.stringify(next) === JSON.stringify(picked)) return;
    this.picked = next;
    if (id) this.menus.panel.querySelector<HTMLElement>('.opMain')?.scrollTo?.(0, 0);
    this.holding.clear();
    for (const row of this.menus.panel.querySelectorAll('.opRow'))
      row.setAttribute('aria-pressed', String(row === button));
    this.fill(false);
    this.tell();
  }

  private wire(): void {
    const { menus } = this;
    for (const index of tabs.keys())
      menus.click('opTab' + index, () => {
        this.turnTo(index);
        menus.part('opTab' + index).focus();
      });
    // The keycaps follow the player from the pad to the keys, as a press does to the pointer.
    menus.part('pause').addEventListener('keydown', () => {
      if (this.menu.pad) menus.choose({ kind: 'pointer', touch: false });
    });
    const view = menus.part('opView');
    const aimed = (event: Event) => (event.target as Element).closest<HTMLElement>(AIMED);
    // The keys and the pad pick a row as they reach it, and a press as it lands.
    view.addEventListener('focusin', (event) => {
      const row = aimed(event);
      if (row?.matches('.opRow')) this.pick(row);
    });
    view.addEventListener('click', (event) => {
      const place = (event.target as Element).closest<HTMLElement>('.opBring');
      if (place) this.bring(place);
      const button = aimed(event);
      if (!button) return;
      if (button.id !== 'opBuy') {
        menus.choose({ kind: 'click' });
        // Safari focuses no button that is pressed.
        this.pick(button);
        menus.page.getElementById(button.id)?.focus({ preventScroll: true });
      } else if (event.isTrusted && !event.detail && !this.waits && this.offer()?.ready) {
        // A screen reader presses a button whole, with no way to hold it. A key's own press never comes this far.
        this.buy(performance.now());
      }
    });
    view.addEventListener('pointerdown', (event) => {
      if (event.button || aimed(event)?.id !== 'opBuy') return;
      letSlide(event);
      this.holding.add('pointer');
    });
    const letGo = () => this.holding.delete('pointer');
    view.addEventListener('pointerup', letGo);
    view.addEventListener('pointercancel', letGo);
    view.addEventListener('pointerout', (event) => {
      const button = aimed(event);
      if (button?.id === 'opBuy' && !button.contains(event.relatedTarget as Node | null)) letGo();
    });
    view.addEventListener('contextmenu', (event) => aimed(event) && event.preventDefault());
    for (const type of ['keydown', 'keyup'] as const)
      view.addEventListener(type, (event) => {
        // A Mac says nothing of a key let go while Command is down.
        if (event.metaKey) this.holding.delete('key');
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (type === 'keyup') this.holding.delete('key');
        if (!aimed(event)) return;
        event.preventDefault();
        if (type === 'keydown' && !event.repeat && !event.metaKey) this.holding.add('key');
      });
    view.addEventListener('focusout', () => this.holding.delete('key'));
  }

  /** Hands the ship's canvas to the game, and its size each time the page lays it out anew: none while it is hidden. */
  private openWindow(canvas: HTMLCanvasElement): ResizeObserver {
    const view = this.menus.page.defaultView ?? window;
    const size = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const scale = Math.min(view.devicePixelRatio, WIDEST / Math.max(1, width));
      return { width: Math.round(width * scale), height: Math.round(height * scale) };
    };
    const drawn = canvas.transferControlToOffscreen();
    this.send({ canvas: drawn, ...size() }, [drawn]);
    const watch = new ResizeObserver(() => this.send(size()));
    watch.observe(canvas);
    return watch;
  }
}

/** The same badge on the purchase list, mission slots, vessel and squad briefing. */
export function drawOrdnance(canvas: HTMLCanvasElement): void {
  const pen = canvas.getContext('2d');
  const piece = ordnance.find((one) => one.id === canvas.dataset['icon']);
  if (!pen || !piece) return;
  pen.clearRect(0, 0, canvas.width, canvas.height);
  drawOrdnanceEmblem(pen, piece.id, piece.tint);
}
