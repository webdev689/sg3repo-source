// The room where a Company musters at its transmat pads and goes down to one mission, or a commander in none by
// themselves. Whoever leads chooses it, everyone is ready, and the room makes its ground and runs it
// (`companyDoor.ts`): it takes a turn of each commander there a tick, tells every page what it took, and brings one
// who dropped out back to where the mission is. Who can go down is the accounts' to say, and they are told what it did
// to each crew.

import { FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import type { Fit } from '../../shared/crew/muster.ts';
import type { Sortie } from '../../shared/crew/sortie.ts';
import type { CompanyDoor } from '../../shared/rooms/companyDoor.ts';
import {
  type Flight,
  type FlownGround,
  type MakeGround,
  markOf,
  type Mustered,
  PADS,
  padsOf,
  type Planned,
  type Rally,
  SAY_MOST,
  type Say,
  type Start,
} from '../../shared/rooms/rally.ts';
import { ANSWER, type RoomDoor } from '../../shared/rooms/roomDoor.ts';
import { callsignOf } from '../accounts/names.ts';
import { sortieFor, type Went } from './aftermath.ts';
import {
  clean,
  fileOf,
  flownFile,
  framesBytes,
  groundBytes,
  heardOf,
  rallyBytes,
  standing,
  welcomeBytes,
} from './missionWords.ts';

/** The rules' own rate, and every other tick the pages are told what was taken. */
const TICK_HZ = 60;
const TOLD_EVERY = 2;
/** Seconds everyone has to think again once all are ready. */
const COUNT = 3;
/** Seconds a mission waits for the pages to be on its ground, and goes on after it has ended for the last of it to be
 *  seen. */
const LANDS = 10;
const ENDS = 4;
/** Seconds a mission goes on with nobody there whose it is, and that those who are ready wait at the pads for one who
 *  is not back from the last. */
const DESERTED = 60;
const LATE = 30;
/** Seconds before the accounts are asked again about one commander's crew. */
const ASKS = 5;
/** The most times one page is sent a mission's ground, which is half a megabyte: it needs it once, if at all. */
const GROUNDS = 3;
/** How many of a page's inputs its word counts as: a page says something each second, and one that plays sends sixty
 *  inputs in it, which is what the host judges whether a player is away by. */
const SAID_FOR = TICK_HZ;
/** A page a little behind is told what was taken lately, this many times back. One further back, as it comes to the
 *  mission or comes back to it, is brought on by whole pieces of it (`Host::piece`), some of them a message. */
const RECENT = 30;
const PIECE = 2 * TICK_HZ;
const PIECES = 8;
/** A page that hears nothing for some seconds takes the room for lost, so there may be nothing to tell it this many
 *  times, a second in all, before it is told again how things stand. */
const QUIET_MOST = TICK_HZ / TOLD_EVERY;

export interface MissionRoom {
  /** Starts the mission of a manifest on its ground; null where the rules refuse it. */
  readonly open: (ground: FlownGround, manifest: string, seed: number) => CompanyDoor | null;
  readonly ground: MakeGround;
  /** Whether the galaxy map has a landing site by this name. */
  readonly isPlace: (at: string) => boolean;
  /** The account that leads the Company, null until it is known. */
  readonly leader: () => string | null;
  /** Who of a commander's crew can go down now; null for one with no crew. */
  readonly fitFor: (account: string, slot: number) => Promise<readonly Fit[] | null>;
  /** Tells a commander's crew what a mission did to it. */
  readonly flown: (account: string, slot: number, sortie: Sortie) => void;
  /** The day it is, by which a landing site's mission changes. */
  readonly today?: () => number;
  readonly seed?: () => number;
  readonly now?: () => number;
}

interface Commander {
  readonly player: number;
  readonly account: string;
  readonly slot: number;
  readonly username: string | null;
  readonly name: string;
  readonly pledge: Foundry | null;
  readonly file: Record<string, unknown>;
  readonly options: number;
  say: Say;
  /** Who of their crew can go down, nothing until the accounts have said, null for one with no crew; when the accounts
   *  were last asked, by the room's ticks, and whether they have yet to answer. */
  fit?: readonly Fit[] | null;
  asked: number;
  asking: boolean;
  /** Who stands on their pads, the one they go down as first: nobody until the accounts have said. */
  squad: readonly Fit[];
  /** Their inputs, and what their words count as. */
  heard: number;
  /** What they have yet to be told: how it stands, and the mission's ground. */
  owedRally: boolean;
  owedGround: boolean;
  /** How many times they have been sent this mission's ground. */
  grounds: number;
  /** The next tick of the mission they are to be told of, 0 for one who does not follow it. */
  next: number;
  /** How many times in a row there was nothing to tell them. */
  quiet: number;
}

interface Flown {
  readonly start: Start;
  readonly ground: FlownGround;
  readonly door: CompanyDoor;
  /** Whose each seat is, by account: they may leave and come back to it. */
  readonly seats: readonly string[];
  /** The mission's name in every crew's file, the commander at each seat, and who went down, by their pads. */
  readonly id: string;
  readonly slots: readonly number[];
  readonly went: readonly Went[];
  /** The seats whose crew is yet to be told what it did, and those whose commander left it by their own choice. */
  readonly owed: Set<number>;
  readonly quit: Set<number>;
  /** What was taken lately, a stretch for each time the pages were told, by its first tick. */
  readonly recent: { readonly first: number; readonly taken: Uint8Array }[];
  /** Ticks it has had, and as of when the pages were last told. */
  clock: number;
  told: number;
  begun: boolean;
  waited: number;
  deserted: number;
  over: number;
  won: boolean;
}

const EMPTY: Uint8Array = new Uint8Array();
const NOTHING: Say = { ready: false, squad: [], brought: [], flight: null, down: null, paused: false };

/** Opens the pads of a Company with nobody at them. */
export function openMissionDoor(parts: MissionRoom): RoomDoor {
  const { open, ground, isPlace, leader, fitFor, flown: tell } = parts,
    now = parts.now ?? Date.now,
    today = parts.today ?? (() => Math.floor(now() / 86_400_000)),
    seed = parts.seed ?? (() => crypto.getRandomValues(new Uint32Array(1))[0]!);
  const there = new Map<number, Commander>();
  let joins = 0,
    ticks = 0,
    missions = 0;
  /** The missions won here, each of which leaves its landing site with another. */
  let won = 0;
  let planned: Planned | null = null,
    /** Whoever leads, while they are at the pads: nobody goes down without them. */
    led: Commander | undefined;
  /** Ticks left before they go down. */
  let count: number | null = null;
  /** Ticks everyone at the pads has been ready with somebody yet to come back. */
  let late = 0;
  let flown: Flown | null = null,
    refused = false;

  /** Those at the pads, whoever leads first and the rest as they came. */
  function atPads(): Commander[] {
    const all = [...there.values()].filter(({ say }) => !say.down),
      first = all.find(({ account }) => account === leader());
    return first ? [first, ...all.filter((each) => each !== first)] : all;
  }
  const leads = () => atPads().find(({ account }) => account === leader());
  const news = () => {
    for (const each of there.values()) each.owedRally = true;
  };
  const seatOf = ({ account }: Commander) => flown?.seats.indexOf(account) ?? -1;

  function rallyFor(commander: Commander): Rally {
    const seat = seatOf(commander);
    const all = atPads(),
      away = [...there.values()].filter((each) => !all.includes(each));
    const commanders = [...all, ...away].map(({ player, username, name, pledge, say, squad }): Mustered => ({
      ...{ player, account: username, name, pledge, ready: say.ready, down: !!say.down, squad: squad.map(clean) },
    }));
    return {
      ...{ player: commander.player, seat: seat < 0 ? null : seat, commanders, led: !!led, planned, refused },
      ...{ count: count === null ? null : Math.ceil(count / TICK_HZ), start: flown?.start ?? null },
    };
  }

  /** The mission whoever leads has chosen, by what they said last: where they have said none, the one there was. */
  function plan() {
    const first = leads();
    if (led !== first) news();
    led = first;
    const asked: Flight | null = first?.say.flight ?? null;
    // Everyone is shown the name of the place, so it is one of the map's.
    if (!asked || !isPlace(asked.at)) return;
    const same = !!planned && (['at', 'kind', 'level'] as const).every((key) => planned![key] === asked[key]);
    // A mission chosen before midnight is the one they fly.
    const next = { ...asked, day: same ? planned!.day : today(), won };
    if (JSON.stringify(next) === JSON.stringify(planned)) return;
    [planned, refused] = [next, false];
    calm();
    news();
  }
  function calm() {
    if (count !== null) news();
    count = null;
  }

  /** Asks the accounts who of a commander's crew can go down: as they come, and while they name somebody else, who may
   *  have joined or recovered since. */
  function asks(commander: Commander) {
    const { account, slot, fit } = commander;
    if (commander.asking || (commander.asked && ticks - commander.asked < ASKS * TICK_HZ)) return;
    if (fit === null || (fit && commander.say.squad.every((id) => fit.some((each) => each.id === id)))) return;
    [commander.asking, commander.asked] = [true, ticks || 1];
    fitFor(account, slot).then(
      (said) => {
        [commander.asking, commander.fit] = [false, said];
        stands(commander);
        news();
      },
      (error: unknown) => {
        commander.asking = false;
        console.error('The room could not ask who can go down:', error);
      },
    );
  }
  function stands(commander: Commander) {
    const { fit, say, file } = commander;
    if (fit !== undefined) commander.squad = standing(fit, say.squad, file);
  }

  const mission = () => {
    const all = atPads(),
      whose = padsOf(all.length);
    const own = all.map(({ squad }, seat) => ({ ...squad[0]!, seat })),
      mates = whose.slice(all.length).flatMap((seat, pad) => {
        // Each commander's crew stands on the pads that are theirs to fill, in the order they were put there.
        const nth = whose.slice(all.length, all.length + pad).filter((other) => other === seat).length;
        const mate = all[seat]!.squad[1 + nth];
        return mate ? [{ ...mate, seat }] : [];
      });
    const options = (bits: number) => ({ assist: !!(bits & 1), story: !!(bits & 2), steady: !!(bits & 4) });
    const manifest = JSON.stringify({
      commanders: all.map((each, seat) => ({
        ...{ saved: flownFile(each.file, each.say.brought), options: options(each.options), kit: own[seat]!.gun },
      })),
      mates: mates.map(({ seat, gun }) => ({ owner: seat, kit: gun })),
      soldiers: [...own, ...mates].map(({ field }) => field),
    });
    return { all, manifest, went: [...own, ...mates] };
  };

  /** Everyone goes down: the ground is made, which holds the room for a second, and the mission opened on it. */
  function launch() {
    count = null;
    const { all, manifest, went } = mission(),
      drawn = seed(),
      made = ground(planned!),
      door = made && open(made, manifest, drawn);
    news();
    // Nobody is ready any more, whatever came of it.
    for (const each of all) each.say = { ...each.say, ready: false };
    refused = !door;
    if (!made || !door) return;
    const start: Start = {
      ...{ number: ++missions, planned: planned!, seed: drawn, manifest, ground: markOf(made) },
      soldiers: went.map((one) => ({ ...clean(one), seat: one.seat })),
      names: all.map(({ name }) => name),
    };
    const seats = all.map(({ account }) => account);
    flown = {
      ...{ start, ground: made, door, seats, recent: [], clock: 0, told: 0 },
      ...{ id: crypto.randomUUID(), slots: all.map(({ slot }) => slot), went },
      ...{ owed: new Set(seats.keys()), quit: new Set() },
      ...{ begun: false, waited: 0, deserted: 0, over: 0, won: false },
    };
  }

  /** Whether a commander is on the mission or on their way to it, and whether their page stands on its own ground. */
  const bound = (each: Commander) => seatOf(each) >= 0 && each.say.down?.mission === flown?.start.number;
  const landed = (each: Commander) => bound(each) && each.say.down?.ground === flown?.start.ground;

  /** Tells the crews of the commanders at `seats` what the mission did to them, once. */
  function settle({ door, id, start, seats, slots, went, owed }: Flown, whose: Iterable<number>) {
    const due = [...whose].filter((seat) => owed.delete(seat));
    if (!due.length) return;
    const did = door.aftermath(),
      flight = { id, planned: start.planned, went, at: now() };
    for (const seat of due) tell(seats[seat]!, slots[seat]!, sortieFor(seat, flight, did));
  }

  /** The mission is over for everyone. Whoever left it by their own choice before its end has left their soldiers
   *  there; one who only lost the room is not held to that. */
  function close(flight: Flown) {
    if (flight.begun) settle(flight, flight.quit);
    flown = null;
    for (const each of there.values()) [each.next, each.owedGround, each.grounds] = [0, false, 0];
    // Another mission waits where they won this one.
    if (flight.won && planned) planned = { ...planned, won: ++won, drop: null };
    news();
  }

  function fly(flight: Flown) {
    const company = [...there.values()].filter((each) => seatOf(each) >= 0);
    // Once they have all come back to the pads it is over. One who only lost the room may still return to it, and one
    // who has just joined again has yet to say where they are.
    const unheard = company.length < flight.seats.length || company.some(({ say }) => say === NOTHING);
    const patience = unheard ? DESERTED * TICK_HZ : 1;
    flight.begun ||= company.every(landed) || ++flight.waited >= LANDS * TICK_HZ;
    // It waits for one who is on it alone.
    if (!flight.begun || (flight.seats.length === 1 && company[0]?.say.paused)) return;
    flight.clock = flight.door.tick();
    const ended = flight.door.ended();
    if (ended !== null) {
      settle(flight, flight.seats.keys());
      [flight.won, flight.over] = [ended, flight.over + 1];
    }
    flight.deserted = company.some(bound) ? 0 : flight.deserted + 1;
    if (flight.over >= ENDS * TICK_HZ || flight.deserted >= patience) close(flight);
  }

  function muster() {
    const all = atPads();
    // One that the rules refused is not tried again until another is chosen.
    const set = !!led && !!planned && !refused && !flown;
    if (!set || !all.every(({ say, squad }) => say.ready && squad.length > 0)) {
      late = 0;
      return calm();
    }
    // Those still on their way back from the last are waited for, though not for good.
    if (all.length < there.size && ++late < LATE * TICK_HZ) return calm();
    if (count === null) {
      count = COUNT * TICK_HZ;
      news();
    } else if (--count <= 0) launch();
    else if (count % TICK_HZ === 0) news();
  }

  /** Keeps what was taken since the pages were last told. */
  function share(flight: Flown) {
    if (flight.clock === flight.told) return;
    flight.recent.push({ first: flight.told + 1, taken: flight.door.news() });
    flight.told = flight.clock;
    if (flight.recent.length > RECENT) flight.recent.shift();
  }

  /** What a page that follows the mission is told of it now: all it has yet to hear of the last half second, or the
   *  next pieces of what it missed. */
  function stretches(flight: Flown, commander: Commander): Uint8Array[] {
    if (!commander.next || commander.next > flight.told) return [];
    const lately = flight.recent.filter(
      (_stretch, index) => (flight.recent[index + 1]?.first ?? Infinity) > commander.next,
    );
    if (flight.recent[0]!.first <= commander.next) {
      commander.next = flight.told + 1;
      return lately.map(({ taken }) => taken);
    }
    const pieces: Uint8Array[] = [];
    for (let piece; pieces.length < PIECES && (piece = flight.door.piece(commander.next));) {
      pieces.push(piece);
      commander.next = Math.min(flight.clock + 1, commander.next - ((commander.next - 1) % PIECE) + PIECE);
    }
    return pieces;
  }

  return {
    messageMost: SAY_MOST + 256,
    tickHz: TICK_HZ,
    join: (options, saved, username = null, account = '', slot = 0) => {
      if (there.size >= PADS) return 0;
      const file = fileOf(saved),
        { alias, pledge } = file;
      there.set(++joins, {
        ...{ player: joins, account, slot, username, name: callsignOf(alias), file, options, say: NOTHING, heard: 0 },
        ...{ squad: [], asked: 0, asking: false, owedRally: true, owedGround: false, grounds: 0, next: 0, quiet: 0 },
        pledge: typeof pledge === 'string' && Object.hasOwn(FACTION_NAMES, pledge) ? (pledge as Foundry) : null,
      });
      asks(there.get(joins)!);
      news();
      return joins;
    },
    leave: (player) => {
      const commander = there.get(player);
      if (!commander) return false;
      there.delete(player);
      const seat = seatOf(commander);
      if (seat >= 0) flown!.door.leave(seat);
      plan();
      news();
      return true;
    },
    input: (player, message) => {
      const commander = there.get(player);
      if (!commander) return ANSWER.noSuchPlayer;
      const heard = heardOf(message);
      if (!heard) return ANSWER.notAMessage;
      if (heard instanceof Uint8Array) {
        commander.heard += 1;
        // Turns of a mission that is over were on their way as it ended.
        return landed(commander) ? flown!.door.hear(seatOf(commander), heard) : ANSWER.taken;
      }
      commander.heard += SAID_FOR;
      const { say: was } = commander,
        before = bound(commander),
        same = JSON.stringify(heard) === JSON.stringify(was);
      commander.say = heard;
      asks(commander);
      if (same) return ANSWER.taken;
      stands(commander);
      if (JSON.stringify(heard.down) !== JSON.stringify(was.down)) {
        commander.next = landed(commander) ? heard.down!.from || 1 : 0;
        commander.owedGround = bound(commander) && heard.down?.ground !== '' && !commander.next;
      }
      const seat = seatOf(commander);
      if (bound(commander)) flown!.quit.delete(seat);
      else if (before) {
        // Back at the pads by their own choice. Once all of them are, nothing is left to wait for, and nobody may stay
        // for the room to tick on.
        flown!.door.leave(seat);
        flown!.quit.add(seat);
        if (flown!.quit.size === flown!.seats.length) close(flown!);
      }
      plan();
      news();
      return ANSWER.taken;
    },
    received: (player) => there.get(player)?.heard ?? 0,
    tick: () => {
      // The accounts may have said who leads since the last.
      if (led !== leads()) plan();
      if (flown) fly(flown);
      muster();
      if (++ticks % TOLD_EVERY) return false;
      if (flown?.begun) share(flown);
      return true;
    },
    letGo: () => undefined,
    steppedFor: (player) => {
      const commander = there.get(player);
      if (!commander) return EMPTY;
      const quiet = commander.quiet;
      commander.quiet = 0;
      const follows = bound(commander);
      if (commander.owedRally || (quiet >= QUIET_MOST && !follows)) {
        commander.owedRally = false;
        return rallyBytes(rallyFor(commander));
      }
      if (flown && commander.owedGround) {
        commander.owedGround = false;
        if (++commander.grounds <= GROUNDS) return groundBytes(flown.ground);
      }
      const all = flown ? stretches(flown, commander) : [];
      if (all.length || quiet >= QUIET_MOST) return framesBytes(flown!.door.received(seatOf(commander)), all);
      commander.quiet = quiet + 1;
      return EMPTY;
    },
    disagreed: () => false,
    kept: () => null,
    welcome: (player) => welcomeBytes(player, TICK_HZ),
  };
}
