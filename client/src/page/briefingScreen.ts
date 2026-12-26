// The planning of a mission, run on the page over the galaxy map: its map, its squad, its keys, controller and touch,
// up to where it is locked in. What the mission is, and where a soldier can land, is the game's to say
// (`game/briefing.ts`), and in a Company so is what the others chose, which their room keeps for all of them.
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
import {
  companyCue,
  type Foot,
  marked,
  marksOf,
  matesPanel,
  nexts,
  pickWords,
  sharedFoot,
  spotsOf,
} from './briefingCompany.ts';
import { landingDrive, letters, ways } from './briefingDrive.ts';
import { focusAmong, refills } from './briefingFocus.ts';
import { keyMark, nearMark, onMap, paintMap } from './briefingMap.ts';
import {
  backButton,
  briefStage,
  keysPanel,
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

/** The longest wait for somebody to be back on duty, milliseconds: one past 24 days would not wait at all. */
const WAIT_MOST = 3_600_000;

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

  let { kind, level, world, site, war } = menu;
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
  /** How the Company stands, nothing until its room is heard, and whether the mission shown is locked in. */
  let company: BriefCompany | null = null,
    locked = menu.locked;
  const leads = () => company?.mates[company.you]?.leads ?? menu.leads,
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

  const fill = refills();
  /** The way on: to the squad once there is a map, and to locked in with somebody on the player's own pad. */
  function footNow(): Foot {
    const all = spots(),
      others = everyone(menu, aboard, mine(), all).filter((one, pad) => one && all[pad]!.mate).length,
      squad = squadWords(aboard, mine(), { first: numbersOf(all)[0]!, others }),
      fixed = !!drop?.fixed;
    if (menu.shared)
      return sharedFoot(company && { ...company, locked }, step, ready, { squad, fixed, leads: leads() });
    const said = step ? squad[1] : pickWords({ shown: ready, fixed, locked });
    return { act: nexts.at(step)!, said, can: ready && (!step || squad[0]) };
  }
  function foot() {
    const { act, said, can } = footNow(),
      line = get('#brSaid'),
      words = failed || said;
    fill(next, nextButton(act));
    fill(get('[data-do=back]'), backButton(step));
    next.disabled = !can;
    if ((menu.shared || failed) && words !== line.textContent) get('#brHeard').textContent = words;
    line.textContent = words;
    line.toggleAttribute('data-refused', !!failed);
    line.toggleAttribute('data-locked', !failed && locked);
  }
  function read(aloud = false) {
    const spot = aim ?? drop,
      reading = map && spot && landingRead(map, spot);
    get('#brRead').innerHTML = reading ? readPanel(reading) : '';
    if (aloud && map && drop) get('#brHeard').textContent = readAloud(landingRead(map, drop));
  }
  function brief() {
    const own = leads() ? menu.commanderLevel : null;
    fill(orders, ordersPanel(kind, level, ready ? map : undefined, own, war, marksOf(company)));
    fill(get('#brKeys'), keysPanel(kind));
    for (const part of ['.brMap', '#brRead']) get(part).toggleAttribute('data-wait', !ready);
    get('#brWait').textContent = failed ? 'No map' : ready ? '' : world ? 'Surveying the land' : 'No landing yet';
    canvas.toggleAttribute('data-fixed', !lands());
    for (const key of get('#brKeys').querySelectorAll<HTMLCanvasElement>('[data-mark]')) {
      key.width = key.height = 48;
      const pen = key.getContext('2d');
      if (pen) keyMark(pen, key.dataset['mark']!);
    }
  }
  /** What each picture of a soldier shows: it is drawn again only once it would show another. */
  const drawn = new WeakMap<HTMLCanvasElement, string>();
  function draw(canvas: HTMLCanvasElement, person: Starfarer | null | undefined, how: 'body' | 'portrait') {
    if (!person) return;
    const { seed, faction, bionics, points } = person,
      shown = JSON.stringify([how, seed, faction, bionics, points]);
    if (drawn.get(canvas) === shown) return;
    drawn.set(canvas, shown);
    void drawStarfarer(canvas, person, how).catch(() => (canvas.hidden = true));
  }
  function crew() {
    const shared = (company?.mates.length ?? 0) > 1,
      row = squad.querySelector('.brCrew')?.scrollLeft;
    fill(squad, squadPanel({ ...menu, ...(war && { war }) }, aboard, mine(), { spots: spots(), shared, book }));
    if (row) squad.querySelector('.brCrew')?.scrollTo({ left: row });
    plan();
    const stood = everyone(menu, aboard, mine(), spots());
    for (const canvas of squad.querySelectorAll<HTMLCanvasElement>('[data-body]'))
      draw(canvas, stood[Number(canvas.dataset['body'])]?.record, 'body');
    for (const canvas of squad.querySelectorAll<HTMLCanvasElement>('[data-face]'))
      draw(canvas, aboard?.crew.find(({ person }) => person.id === canvas.dataset['face'])?.person, 'portrait');
  }
  function plan() {
    const many = everyone(menu, aboard, mine(), spots()).filter(Boolean).length;
    fill(get('#brPlan'), planPanel(kind, level, map && drop && landingRead(map, drop), many, war?.perks));
  }
  let rested: ReturnType<typeof setTimeout> | undefined;
  /** Reads the crew as it is now, and again as the next of it is back on duty. Whoever stood on the pads stands there,
   *  or else its own squad. Where only somebody's `rest` is over, the pads stay as the player has them, unless nobody
   *  could go before. */
  function readCrew(rest = false) {
    const time = crewed.now();
    let now: Muster | null;
    try {
      now = muster(crewed.open, menu.commander, time);
    } catch {
      return;
    }
    clearTimeout(rested);
    const back = Math.min(...(now?.crew ?? []).flatMap((one) => one.back ?? []));
    if (back < Infinity) rested = setTimeout(readCrew, Math.min(back - time, WAIT_MOST), true);
    const was = aboard ? pads.on : menu.squad.length ? menu.squad : left?.on,
      stay = rest && aboard?.crew.some(({ unfit }) => !unfit);
    aboard = now;
    if (now && !stay) pads = padsOf(now, was?.some(Boolean) ? was : undefined);
    if (step) crew();
    foot();
    if (!stay) tell();
  }
  /** Who stands on the player's pads, those they have in no fuller Company too. */
  const chosen = () => (aboard ? pads.on.filter((id) => id !== null) : []);
  /** Says who stands on the player's pads. Others than were locked in are a change. */
  function tell() {
    if (aboard === undefined) return;
    if (chosen().join() !== menu.squad.join()) locked = false;
    ask({ action: 'stand', squad: chosen() });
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
    [kind, level, ready, failed, aim, lit, locked] = [to, hard, false, '', undefined, undefined, false];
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
      locked = false;
      ask({ action: 'drop', x, z });
      foot();
    } else ask(near?.yours ? { action: 'unmark' } : { action: 'mark', x: spot.x, z: spot.z });
  }

  /** Another pad chosen, or somebody put on one. */
  function stand(to: Pads) {
    pads = kept(to, pads);
    sound('menu.move');
    tell();
    crew();
    foot();
  }
  function back() {
    if (step) show(0);
    else ask({ action: 'leave' });
  }
  function forward() {
    if (!footNow().can) return;
    if (step) return ask({ action: 'lock', squad: chosen() });
    show(1);
    next.focus({ preventScroll: true });
  }
  function turn(to: number) {
    if (to === step || (to && !ready)) return;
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
      else if (what === 'post' && map) land(map.posts[n]!);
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
  /** Names the place of the mission, which in a Company is whoever leads' to choose. */
  function place() {
    get('#brTitle').textContent = world;
    get('.brWhere').textContent = site;
  }
  place();
  /** How the Company stands now, as its room has it. */
  function gather(now: BriefCompany | null) {
    const was = company,
      plan = now?.plan;
    company = now;
    locked = !!now?.locked;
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
    fill(get('#brMates'), matesPanel(now));
    brief();
    if (step) crew();
    foot();
    paint();
  }
  return {
    left: (): Left => ({ commander: menu.commander, on: pads.on }),
    locked: () => locked,
    heard(said: Exclude<BriefingSaid, { open: BriefingMenu } | AtPads>) {
      if ('company' in said) return gather(said.company);
      if ('war' in said) {
        const sent = said.war.perks.join() !== war?.perks.join();
        war = said.war;
        brief();
        if (step && sent) crew();
        return;
      }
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
      clearTimeout(rested);
      unwatch();
      resized.disconnect();
      cancelAnimationFrame(due);
      drive.stop();
      map?.picture.close();
      root.remove();
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    },
  };
}

/** What is asked and sounded while the player stands ready on a pad, with no screen. */
type AtPads = Extract<BriefingSaid, { gather: unknown } | { count: number }>;

/** The planning screen, opened and told of its map as the game says, and what the page does for a player at the pads.
 *  */
export function briefingScreen(
  choose: (choice: Choice) => void,
  sound: (cue: PanelCue) => void,
  crewOf: (menu: BriefingMenu) => CrewBook,
) {
  let live: ReturnType<typeof openBriefing> | undefined, left: Left | undefined, last: BriefingMenu | undefined;
  let buttons: readonly boolean[] = [],
    counted = 0;
  const ask = (asked: BriefingChoice) => choose({ kind: 'briefing', asked });
  /** Those of the squad locked in who can go now, as the crew is at this moment. */
  function gather({ gather: ids, fit }: Extract<BriefingSaid, { gather: unknown }>) {
    let now: Muster | null = null;
    try {
      if (last) {
        const book = crewOf(last);
        now = muster(book.open, last.commander, book.now());
      }
    } catch {
      // Nobody can be named from a crew that is not read.
    }
    ask({
      action: 'go',
      squad: now ? goersOf({ on: ids, chosen: 0 }, now, fit) : [],
      supplies: now?.supplies ?? suppliesOf(),
    });
  }
  return {
    show(said: BriefingSaid | null) {
      if (said && 'gather' in said) return gather(said);
      if (said && 'count' in said) {
        if (said.count) sound(said.count > counted ? 'menu.open' : 'menu.move');
        else if (counted) sound('menu.close');
        counted = said.count;
        return;
      }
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
      last = menu ?? last;
      live = menu && openBriefing(menu, crewOf(menu), stood, ask, sound);
      if (live) sound('menu.open');
      else if (was) sound(was.locked() ? 'menu.open' : 'menu.close');
    },
    pad(sample: Pad | null) {
      const held = sample?.pressed ?? [],
        was = buttons;
      buttons = held;
      if (sample) live?.pad(sample, (i) => !!held[i] && !was[i]);
    },
  };
}
