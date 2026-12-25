// The briefing at a transmat pad, run on the page: its map, its keys, controller and touch, and the count before the
// squad goes down. What the mission is, and where a soldier can land, is the game's to say (`game/briefing.ts`), and in
// a Company so are the others at the pads and the count, which their room keeps for all of them.
import { type Muster, muster } from '../../../shared/crew/muster.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { suppliesOf } from '../../../shared/crew/supplies.ts';
import type {
  BriefCompany,
  BriefDrop,
  BriefingChoice,
  BriefingMenu,
  BriefingSaid,
  BriefMap,
  MissionKind,
} from '../platform/briefing.ts';
import type { Pad } from '../platform/input.ts';
import type { Choice } from '../platform/messages.ts';
import { companyCue, type Foot, leading, marked, marksOf, matesPanel, sharedFoot, spotsOf } from './briefingCompany.ts';
import { landingDrive, letters, ways } from './briefingDrive.ts';
import { focusAmong } from './briefingFocus.ts';
import { keyMark, nearMark, onMap, paintMap } from './briefingMap.ts';
import {
  backButton,
  briefStage,
  footWords,
  landingRead,
  nextButton,
  ordersPanel,
  readAloud,
  readPanel,
} from './briefingPanel.ts';
import {
  everyone,
  goersOf,
  kept,
  numbersOf,
  type Pads,
  padsOf,
  planPanel,
  put,
  squadPanel,
  squadWords,
  within,
} from './briefingSquad.ts';
import { briefingStyle } from './briefingStyle.ts';
import type { CrewBook } from './crewBook.ts';
import { fetchCatalog, type Catalog } from './fieldArmory.ts';
import type { PanelCue } from './panelSound.ts';
import { drawStarfarer } from './starfarerArt.ts';

/** Seconds the squad is given to think again. */
export const COUNT = 3;

/** Who stood on the pads the last time, for the commander whose they are. */
interface Left {
  readonly commander: string;
  readonly on: Pads['on'];
}

function openBriefing(
  menu: BriefingMenu,
  crewed: CrewBook,
  left: Left | undefined,
  ask: (asked: BriefingChoice) => void,
  sound: (cue: PanelCue) => void,
) {
  const root = document.createElement('section');
  root.id = 'briefing';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'brTitle');
  root.toggleAttribute('data-steady', menu.steady);
  root.toggleAttribute('data-touch', menu.touch);
  root.innerHTML = briefStage(menu);
  const style = document.createElement('style');
  style.textContent = briefingStyle;
  root.append(style);
  const origin = document.activeElement;
  (document.getElementById('stage') ?? document.body).append(root);
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const canvas = get<HTMLCanvasElement>('#brMap'),
    orders = get('#brOrders'),
    squad = get('#brStep1'),
    next = get<HTMLButtonElement>('[data-do=next]'),
    closed = new AbortController(),
    { signal } = closed;

  let { kind, level, world, site } = menu;
  let map: BriefMap | undefined, drop: BriefDrop | undefined, aim: BriefDrop | undefined, lit: number | undefined;
  /** The map shown is of the mission picked, which the game may still be making. */
  let ready = false,
    failed = '',
    step = 0,
    /** A landing is being moved: what is said of one after it was let go is late. */
    aiming = false,
    book: Catalog | undefined;
  /** The crew, null for a commander with none, and who of it stands where. */
  let aboard: Muster | null | undefined,
    pads: Pads = { on: [null, null, null, null], chosen: 0 };
  /** The seconds left before the transmat, and its next. */
  let clock: number | undefined,
    ticking = 0;
  /** How the Company stands, nothing until its room is heard, and whether the player has said they are ready. */
  let company: BriefCompany | null = null,
    up = false,
    notice = '';
  const leads = () => !menu.shared || leading(company),
    spots = () => spotsOf(company),
    mine = () => within(pads, numbersOf(spots()).length),
    /** The player has a say in where the squad lands: they pick it, or mark it for whoever does. */
    lands = () => !drop?.fixed && (leads() || !!company?.plan);

  // The map is painted once a frame at most, whatever moved.
  let due = 0;
  function paint() {
    due ||= requestAnimationFrame(() => {
      due = 0;
      const pen = canvas.getContext('2d'),
        dense = Math.min(2, window.devicePixelRatio || 1),
        size = Math.round(canvas.clientWidth * dense);
      if (!pen || !map || !drop || !size) return;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      paintMap(pen, { map, drop, aim: ready ? aim : undefined, job: lit, marks: marksOf(company) }, size, dense);
    });
  }
  const resized = new ResizeObserver(paint);
  resized.observe(canvas);

  const shown = new Map<HTMLElement, string>();
  /** Puts `html` in place, with the focus and the scroll as they were. What is there already is left alone, as a press
   *  on a part that is replaced under it is lost. */
  function fill(part: HTMLElement, html: string) {
    if (shown.get(part) === html) return;
    shown.set(part, html);
    const act = document.activeElement,
      held = part.contains(act) && (act as HTMLElement).dataset['do'],
      { scrollTop } = part;
    part.innerHTML = html;
    part.scrollTop = scrollTop;
    if (held) part.querySelector<HTMLElement>(`[data-do="${held}"]`)?.focus({ preventScroll: true });
  }
  /** The way on: to the squad once there is a map, and down with somebody on the player's own pad. */
  function footNow(): Foot {
    const all = spots(),
      others = everyone(menu, aboard, mine(), all).filter((one, pad) => one && all[pad]!.mate).length,
      squad = squadWords(aboard, mine(), { first: numbersOf(all)[0]!, others }),
      fixed = !!drop?.fixed;
    if (menu.shared) return sharedFoot(company && { ...company, ready: up }, step, ready, { squad, fixed });
    const [act, said] = footWords(step, clock, ready, { fixed, squad: squad[1] });
    return { act, said, can: ready && (!step || squad[0]), counting: clock !== undefined };
  }
  function foot() {
    const { act, said, can, counting = false } = footNow(),
      line = get('#brSaid'),
      words = failed || notice || said;
    fill(next, nextButton(act));
    fill(get('[data-do=back]'), backButton(step));
    next.disabled = !can;
    next.toggleAttribute('data-counting', counting);
    if ((menu.shared || failed) && words !== line.textContent) get('#brHeard').textContent = words;
    line.textContent = words;
    line.toggleAttribute('data-refused', !!failed);
    line.toggleAttribute('data-counting', counting && !failed && !notice);
  }
  function read(aloud = false) {
    const spot = aim ?? drop,
      reading = map && spot && landingRead(map, spot);
    get('#brRead').innerHTML = reading ? readPanel(reading) : '';
    if (aloud && map && drop) get('#brHeard').textContent = readAloud(landingRead(map, drop));
  }
  function brief() {
    const own = leads() ? menu.commanderLevel : null;
    fill(orders, ordersPanel(kind, level, ready ? map : undefined, own, marksOf(company)));
    for (const part of ['.brMap', '#brRead']) get(part).toggleAttribute('data-wait', !ready);
    get('#brWait').textContent = failed ? 'No map' : ready ? '' : world ? 'Surveying the land' : 'No landing yet';
    canvas.toggleAttribute('data-fixed', !lands());
    for (const mark of orders.querySelectorAll<HTMLCanvasElement>('[data-mark]')) {
      mark.width = mark.height = 48;
      const pen = mark.getContext('2d');
      if (pen) keyMark(pen, mark.dataset['mark']!);
    }
  }
  function crew() {
    const shared = (company?.mates.length ?? 0) > 1,
      set = menu.shared ? up : clock !== undefined,
      row = squad.querySelector('.brCrew')?.scrollLeft;
    fill(squad, squadPanel(menu, aboard, mine(), { spots: spots(), shared, ready: set, book }));
    if (row) squad.querySelector('.brCrew')?.scrollTo({ left: row });
    plan();
    const stood = everyone(menu, aboard, mine(), spots());
    const draw = (canvas: HTMLCanvasElement, person: Starfarer | null | undefined, how: 'body' | 'portrait') =>
      person && void drawStarfarer(canvas, person, how).catch(() => (canvas.hidden = true));
    for (const canvas of squad.querySelectorAll<HTMLCanvasElement>('[data-body]'))
      draw(canvas, stood[Number(canvas.dataset['body'])]?.record, 'body');
    for (const canvas of squad.querySelectorAll<HTMLCanvasElement>('[data-face]'))
      draw(canvas, aboard?.crew.find(({ person }) => person.id === canvas.dataset['face'])?.person, 'portrait');
  }
  function plan() {
    const many = everyone(menu, aboard, mine(), spots()).filter(Boolean).length;
    get('#brPlan').innerHTML = planPanel(kind, level, map && drop && landingRead(map, drop), many);
  }
  /** Reads the crew as it is now, and stands on the pads whoever stood there, or else its own squad. */
  function readCrew() {
    let now: Muster | null;
    try {
      now = muster(crewed.open, menu.commander, Date.now());
    } catch {
      return;
    }
    if (clock !== undefined) calm();
    const was = aboard ? pads.on : left?.on;
    aboard = now;
    if (now) pads = padsOf(now, was?.some(Boolean) ? was : undefined);
    if (step) crew();
    foot();
    tell();
  }
  const goers = () => (aboard ? goersOf(mine(), aboard, menu.gun.fit) : []);
  /** Tells a Company who stands on the player's pads, and whether they are ready. */
  function tell(set = false) {
    up = set;
    if (menu.shared && aboard !== undefined) ask({ action: 'stand', squad: goers(), ready: up });
  }
  function show(to: number) {
    step = to;
    for (const n of [0, 1]) {
      get(`#brStep${n}`).hidden = n !== step;
      const tab = get(`#brTab${n}`);
      tab.setAttribute('aria-selected', String(n === step));
      tab.tabIndex = n === step ? 0 : -1;
    }
    if (step) crew();
    foot();
    paint();
  }

  /** Another mission, or the same one harder or easier. */
  function pick(to: MissionKind, hard: number) {
    if (to === kind && hard === level && !failed) return;
    [kind, level, ready, failed, aim, lit] = [to, hard, false, '', undefined, undefined];
    ask({ action: 'mission', mission: kind, level });
    brief();
    foot();
  }
  /** Lands the squad at `spot`, or at the mark somebody has there; one who does not choose marks it, or takes back the
   *  mark they have there. */
  function land(spot: { x: number; z: number }) {
    if (!ready || !map || !lands()) return;
    const near = nearMark(marksOf(company), spot, map.reach);
    if (leads()) {
      const { x, z } = near ?? spot;
      ask({ action: 'drop', x, z });
    } else ask(near?.yours ? { action: 'unmark' } : { action: 'mark', x: spot.x, z: spot.z });
  }

  function calm() {
    clearInterval(ticking);
    clock = undefined;
    crew();
    foot();
    get('#brHeard').textContent = 'Countdown stopped.';
  }
  function count() {
    clock = COUNT;
    sound('menu.open');
    crew();
    foot();
    get('#brHeard').textContent = `Ready. Transmat in ${COUNT} seconds.`;
    ticking = window.setInterval(() => {
      if (--clock!) {
        sound('menu.move');
        return foot();
      }
      clearInterval(ticking);
      ask({ action: 'go', squad: goers(), supplies: aboard?.supplies ?? suppliesOf() });
    }, 1000);
  }
  /** Another pad chosen, or somebody put on one. */
  function stand(to: Pads) {
    pads = kept(to, pads);
    sound('menu.move');
    tell();
    if (clock !== undefined) calm();
    else {
      crew();
      foot();
    }
  }
  /** The player is ready with the rest of the Company, or is not after all. */
  function readied(set: boolean) {
    sound(set ? 'menu.open' : 'menu.close');
    notice = '';
    tell(set);
    crew();
    foot();
  }
  function back() {
    if (clock !== undefined) {
      sound('menu.close');
      calm();
    } else if (up) readied(false);
    else if (step) show(0);
    else ask({ action: 'leave' });
  }
  function forward() {
    if (clock !== undefined) back();
    else if (!footNow().can) return;
    else if (company?.flown === 'yours') ask({ action: 'rejoin' });
    else if (step && menu.shared) readied(!up);
    else if (step) count();
    else {
      show(1);
      next.focus({ preventScroll: true });
    }
  }
  function turn(to: number) {
    if (to === step || (to && !ready)) return;
    if (clock !== undefined) calm();
    show(to);
    next.focus({ preventScroll: true });
  }

  root.addEventListener(
    'click',
    (event) => {
      const act = event.target instanceof Element && event.target.closest<HTMLElement>('button')?.dataset['do'];
      if (!act) return;
      const [what, which] = act.split(':'),
        n = Number(which);
      if (what === 'back') back();
      else if (what === 'next') forward();
      else if (what === 'step') turn(n);
      else if (what === 'kind') pick(which as MissionKind, level);
      else if (what === 'level') pick(kind, n);
      else if (what === 'job' && map) land(map.jobs[n]!);
      else if (what === 'mark') land(company!.mates[n]!.mark!);
      else if (what === 'unmark') ask({ action: 'unmark' });
      else if (what === 'pad' || what === 'who') stand(what === 'pad' ? { ...mine(), chosen: n } : put(mine(), which!));
    },
    { signal },
  );
  for (const [came, over] of [
    ['pointerover', true],
    ['pointerout', false],
    ['focusin', true],
    ['focusout', false],
  ] as const)
    orders.addEventListener(
      came,
      ({ target }) => {
        const act = target instanceof Element && target.closest<HTMLElement>('[data-do^="job:"]')?.dataset['do'];
        lit = over && act ? Number(act.slice(4)) : undefined;
        paint();
      },
      { signal },
    );

  /** The point of the ground under the pointer. */
  const under = ({ clientX, clientY }: PointerEvent) => {
    const { left, top, width } = canvas.getBoundingClientRect();
    return onMap(map!, width).ground(clientX - left, clientY - top);
  };
  const open = () => ready && map && lands();
  function aimAt({ x, z }: { x: number; z: number }) {
    aiming = true;
    ask({ action: 'aim', x, z });
  }
  /** The map is being pressed, from a press that began on it. */
  let held = false;
  function forget() {
    [aim, aiming, held] = [undefined, false, false];
    read();
    paint();
  }
  canvas.addEventListener('pointermove', (event) => open() && aimAt(under(event)), { signal });
  canvas.addEventListener('pointerdown', ({ button }) => (held = !button), { signal });
  canvas.addEventListener(
    'pointerup',
    (event) => {
      if (held && !event.button && open()) land(under(event));
      held = false;
    },
    { signal },
  );
  canvas.addEventListener('pointerleave', forget, { signal });
  canvas.addEventListener('pointercancel', forget, { signal });

  const drive = landingDrive({
    map: () => (open() && !step ? map : undefined),
    from: () => (aim ?? drop)!.asked,
    aim: aimAt,
    land,
  });

  /** The button with the focus, unless it is a choice already made: the press goes on from there. */
  function pressed(): HTMLButtonElement | undefined {
    const one = document.activeElement;
    if (!(one instanceof HTMLButtonElement) || !root.contains(one)) return undefined;
    return failed || !one.matches('[aria-pressed=true], [aria-selected=true]') ? one : undefined;
  }
  const { along, toward } = focusAmong(root, (one) => one === canvas && !lands());
  /** Moves whichever part of the step shown has more than fits, by so many pixels. */
  function scroll(far: number) {
    for (const part of [orders, get('#brStep0'), squad]) part.scrollTop += far;
  }

  // Heard on the page before the game's window: every key is the briefing's while it is open.
  document.addEventListener(
    'keydown',
    (event) => {
      event.stopPropagation();
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const { key, code, repeat } = event,
        onMapNow = document.activeElement === canvas,
        way = letters[code] ?? (onMapNow && key in ways ? key : undefined);
      drive.hurry(event.shiftKey);
      if (way && !step && open()) {
        event.preventDefault();
        if (repeat) return;
        drive.press(way);
      } else if (key === 'Escape' || key === 'Backspace') {
        event.preventDefault();
        if (!repeat) back();
      } else if (key === 'Tab') {
        event.preventDefault();
        along(event.shiftKey ? -1 : 1);
      } else if (key in ways) {
        event.preventDefault();
        toward(ways[key]!);
      } else if (key === 'PageUp' || key === 'PageDown') {
        event.preventDefault();
        scroll(orders.clientHeight * (key === 'PageUp' ? -0.8 : 0.8));
      } else if (code === 'KeyQ' || code === 'KeyE') {
        if (!repeat) turn(code === 'KeyQ' ? 0 : 1);
      } else if (key === 'Enter' || key === ' ') {
        // On a control, the press is its own.
        const own = pressed();
        if (repeat || !own) event.preventDefault();
        if (!repeat && !own && key === 'Enter') forward();
      }
    },
    { signal },
  );
  document.addEventListener(
    'keyup',
    (event) => {
      event.stopPropagation();
      drive.release(letters[event.code] ?? event.key);
      drive.release(event.key);
      drive.hurry(event.shiftKey);
    },
    { signal },
  );
  window.addEventListener('blur', () => drive.rest(), { signal });
  // Nobody goes down while the player looks away.
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!document.hidden) return;
      if (up) readied(false);
      if (clock !== undefined) calm();
    },
    { signal },
  );

  show(0);
  brief();
  get('#brTab0').focus({ preventScroll: true });
  readCrew();
  const unwatch = crewed.watch(readCrew);
  // The accounts may have written the crew since the page last read it, or never say it; one that cannot be read at all
  // leaves the soldier of the commander's file.
  const unread = () => {
    if (aboard !== undefined || !root.isConnected) return;
    aboard = null;
    if (step) crew();
    foot();
    tell();
  };
  crewed.ask().then(unread, unread);
  fetchCatalog().then(
    (catalog) => {
      book = catalog;
      if (root.isConnected && step) crew();
    },
    () => undefined,
  );
  /** Names the place of the mission, which in a Company only whoever leads has set. */
  function place() {
    get('#brTitle').textContent = world || 'Transmat';
    get('.brWhere').textContent = site;
  }
  place();
  /** How the Company stands now, as its room has it. */
  function gather(now: BriefCompany | null) {
    const was = company,
      had = numbersOf(spots()).length,
      plan = now?.plan;
    company = now;
    up = !!now?.ready;
    if (up) notice = '';
    else if (now?.changed) notice = 'The mission changed, so ready up again.';
    if (plan && (!leads() || !world)) {
      const same = plan.kind === kind && plan.level === level && plan.world === world && plan.site === site;
      if (!same) [ready, failed, aim, lit] = [false, '', undefined, undefined];
      ({ kind, level, world, site } = plan);
      place();
    }
    const heard = companyCue(was, now),
      landing = marked(was, now);
    if (heard) sound(heard);
    if (landing) get('#brHeard').textContent = landing;
    if (had !== numbersOf(spots()).length) tell(up);
    fill(get('#brMates'), matesPanel(now));
    brief();
    if (step) crew();
    foot();
    paint();
  }
  return {
    left: (): Left => ({ commander: menu.commander, on: pads.on }),
    heard(said: Exclude<BriefingSaid, { open: BriefingMenu }>) {
      if ('company' in said) return gather(said.company);
      if ('failed' in said) [failed, ready] = [said.failed, false];
      else if ('map' in said) {
        // One picked since is still on its way.
        if (said.map.kind !== kind || said.map.level !== level) return said.map.picture.close();
        map?.picture.close();
        [map, drop, aim, ready, failed] = [said.map, said.drop, undefined, true, ''];
      } else if ('drop' in said) [drop, aim, aiming] = [said.drop, undefined, false];
      else if (aiming) aim = said.aim;
      if (!('aim' in said) && !('drop' in said && !('map' in said))) {
        brief();
        foot();
        // The way on is what a player wants first, once it is open to them.
        if (document.activeElement === get('#brTab0')) next.focus({ preventScroll: true });
      }
      read(!('aim' in said));
      if (step) plan();
      paint();
    },
    pad(sample: Pad, tap: (i: number) => boolean) {
      const [x = 0, y = 0, , down = 0] = sample.axes;
      drive.push(x, y);
      if (Math.abs(down) > 0.25) scroll(down * 16);
      if (tap(1) || tap(9)) back();
      else if (tap(0)) {
        const own = pressed();
        if (own) own.click();
        else forward();
      } else if (tap(4) || tap(5)) turn(tap(4) ? 0 : 1);
      else for (const [n, key] of Object.keys(ways).entries()) if (tap(12 + n)) toward(ways[key]!);
    },
    dispose() {
      closed.abort();
      unwatch();
      resized.disconnect();
      clearInterval(ticking);
      cancelAnimationFrame(due);
      drive.stop();
      map?.picture.close();
      root.remove();
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    },
  };
}

/** The briefing's screen, opened and told of its map as the game says. */
export function briefingScreen(
  choose: (choice: Choice) => void,
  sound: (cue: PanelCue) => void,
  crewOf: (menu: BriefingMenu) => CrewBook,
) {
  let live: ReturnType<typeof openBriefing> | undefined, left: Left | undefined;
  let buttons: readonly boolean[] = [];
  return {
    show(said: BriefingSaid | null) {
      if (said && !('open' in said)) {
        if (live) live.heard(said);
        else if ('map' in said) said.map.picture.close();
        return;
      }
      const was = live;
      left = was?.left() ?? left;
      was?.dispose();
      const menu = said?.open,
        stood = left?.commander === menu?.commander ? left : undefined;
      live = menu && openBriefing(menu, crewOf(menu), stood, (asked) => choose({ kind: 'briefing', asked }), sound);
      if (live) sound('menu.open');
      else if (was) sound('menu.close');
    },
    pad(sample: Pad | null) {
      const held = sample?.pressed ?? [],
        was = buttons;
      buttons = held;
      if (sample) live?.pad(sample, (i) => !!held[i] && !was[i]);
    },
  };
}
