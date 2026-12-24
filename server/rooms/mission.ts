// The room where a Company musters at its transmat pads and goes down to one mission. Whoever leads chooses it,
// everyone is ready, and the room makes its ground and runs it (`companyDoor.ts`): it takes a turn of each commander
// there a tick, tells every page what it took, and brings one who dropped out back to where the mission is. It keeps
// no file: nothing done on a mission is saved.

import { FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import { type Clock, realClock } from '../../shared/rooms/clock.ts';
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
  type Told,
} from '../../shared/rooms/rally.ts';
import { ANSWER, type RoomDoor } from '../../shared/rooms/roomDoor.ts';
import { type Barred, type Cause, causeOf } from '../../shared/war/cause.ts';
import { perksOf } from '../../shared/war/perks.ts';
import type { Result, War } from '../../shared/war/war.ts';
import type { Counted } from '../accounts/war.ts';
import { callsignOf } from '../accounts/names.ts';
import {
  clean,
  fileOf,
  flownFile,
  framesBytes,
  groundBytes,
  heardOf,
  rallyBytes,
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
  /** The account that leads the Company, null until it is known. */
  readonly leader: () => string | null;
  /** The war as the accounts last told of it, null until they have, and has them count a mission for it. */
  readonly war: () => War | null;
  readonly count: (result: Result) => Promise<Counted>;
  readonly after?: Clock['after'];
  /** The day it is, by which a landing site's mission changes. */
  readonly today?: () => number;
  readonly seed?: () => number;
}

interface Commander {
  readonly player: number;
  readonly account: string;
  readonly username: string | null;
  readonly name: string;
  readonly pledge: Foundry | null;
  readonly file: Record<string, unknown>;
  readonly options: number;
  say: Say;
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
  /** The factions of those who went down. */
  readonly pledges: readonly Foundry[];
  /** What was taken lately, a stretch for each time the pages were told, by its first tick. */
  readonly recent: { readonly first: number; readonly taken: Uint8Array }[];
  /** Its one commander has it wait for them. */
  held: boolean;
  /** Ticks it has had, and as of when the pages were last told. */
  clock: number;
  told: number;
  begun: boolean;
  waited: number;
  deserted: number;
  over: number;
  ended: ReturnType<CompanyDoor['ended']>;
}

/** Seconds before the accounts are asked again to count a mission, each time they could not be: they may be starting
 *  over, as when the game is deployed. */
const COUNTED_AGAIN = [1, 2, 4, 8, 15, 30];

const EMPTY: Uint8Array = new Uint8Array();
const NOTHING: Say = { ready: false, holds: false, squad: [], brought: [], flight: null, down: null };

/** Opens the pads of a Company with nobody at them. */
export function openMissionDoor(parts: MissionRoom): RoomDoor {
  const { open, ground, leader, war } = parts,
    after = parts.after ?? ((...asked) => realClock.after(...asked)),
    today = parts.today ?? (() => Math.floor(Date.now() / 86_400_000)),
    seed = parts.seed ?? (() => crypto.getRandomValues(new Uint32Array(1))[0]!);
  const there = new Map<number, Commander>();
  let joins = 0,
    ticks = 0,
    missions = 0;
  /** The missions won here, each of which leaves its landing site with another. */
  let won = 0;
  /** The war `planned` was last held against. */
  let against: War | null = null;
  let planned: Planned | null = null,
    /** Whoever leads, while they are at the pads: nobody goes down without them. */
    led: Commander | undefined;
  /** Ticks left before they go down. */
  let count: number | null = null;
  /** Ticks everyone at the pads has been ready with somebody yet to come back. */
  let late = 0;
  let flown: Flown | null = null,
    refused: 'ground' | Barred | null = null,
    told: Told | null = null;
  /** This room's own name for its missions, which no other's have. */
  const named = crypto.randomUUID();

  /** Those at the pads, whoever leads first and the rest as they came. */
  function atPads(): Commander[] {
    const all = [...there.values()].filter(({ say }) => !say.down),
      first = all.find(({ account }) => account === leader());
    return first ? [first, ...all.filter((each) => each !== first)] : all;
  }
  /** The factions of those who would go down. */
  const pledges = () => atPads().map(({ pledge }) => pledge);
  const leads = () => atPads().find(({ account }) => account === leader());
  const news = () => {
    for (const each of there.values()) each.owedRally = true;
  };
  const seatOf = ({ account }: Commander) => flown?.seats.indexOf(account) ?? -1;

  function rallyFor(commander: Commander): Rally {
    const seat = seatOf(commander);
    const all = atPads(),
      away = [...there.values()].filter((each) => !all.includes(each));
    const commanders = [...all, ...away].map(({ player, username, name, pledge, say }): Mustered => ({
      ...{ player, account: username, name, pledge, ready: say.ready, down: !!say.down, squad: say.squad },
    }));
    return {
      ...{ player: commander.player, seat: seat < 0 ? null : seat, commanders, led: !!led, planned, refused, told },
      ...{ count: count === null ? null : Math.ceil(count / TICK_HZ), start: flown?.start ?? null },
    };
  }

  /** The mission whoever leads has chosen, by what they said last: where they have said none, the one there was. */
  function plan() {
    const fought = war(),
      first = leads();
    against = fought;
    if (led !== first) news();
    led = first;
    const asked: Flight | null = first?.say.flight ?? planned;
    if (!asked || !atPads().length) return;
    const same = !!planned && (['at', 'kind', 'level'] as const).every((key) => planned![key] === asked[key]);
    const cause = fought ? causeOf(fought, asked.at, asked.kind, pledges()) : 'quiet',
      barred = typeof cause === 'string' ? cause : null;
    // A mission chosen before midnight is the one they fly.
    const next = { ...asked, day: same ? planned!.day : today(), won, cause: barred ? null : (cause as Cause) };
    // One the rules refused is not tried again until another is chosen.
    const still = refused === 'ground' && same ? refused : barred;
    if (JSON.stringify(next) === JSON.stringify(planned) && still === refused) return;
    [planned, refused] = [next, still];
    calm();
    news();
  }
  function calm() {
    if (count !== null) news();
    count = null;
  }

  const mission = () => {
    const all = atPads(),
      whose = padsOf(all.length);
    const own = all.map(({ say }, seat) => ({ ...say.squad[0]!, seat })),
      mates = whose.slice(all.length).flatMap((seat, pad) => {
        // Each commander's crew stands on the pads that are theirs to fill, in the order they were put there.
        const nth = whose.slice(all.length, all.length + pad).filter((other) => other === seat).length;
        const mate = all[seat]!.say.squad[1 + nth];
        return mate?.gun ? [{ ...mate, seat }] : [];
      });
    const options = (bits: number) => ({ assist: !!(bits & 1), story: !!(bits & 2), steady: !!(bits & 4) });
    const manifest = JSON.stringify({
      commanders: all.map((each, seat) => ({
        ...{ saved: flownFile(each.file, each.say.brought), options: options(each.options), kit: own[seat]!.gun },
      })),
      mates: mates.map(({ seat, gun }) => ({ owner: seat, kit: gun })),
      soldiers: [...own, ...mates].map(({ field }) => field),
      perks: perksOf(war()!, pledges()),
    });
    return { all, manifest, soldiers: [...own, ...mates] };
  };

  /** Everyone goes down: the ground is made, which holds the room for a second, and the mission opened on it. */
  function launch() {
    count = null;
    const { all, manifest, soldiers } = mission(),
      drawn = seed(),
      made = ground(planned!),
      door = made && open(made, manifest, drawn);
    news();
    // Nobody is ready any more, whatever came of it.
    for (const each of all) each.say = { ...each.say, ready: false };
    refused = door ? null : 'ground';
    if (!made || !door) return;
    const start: Start = {
      ...{ number: ++missions, planned: planned!, seed: drawn, manifest, ground: markOf(made), soldiers },
      names: all.map(({ name }) => name),
    };
    const seats = all.map(({ account }) => account);
    told = null;
    flown = {
      ...{ start, ground: made, door, seats, recent: [], held: false, clock: 0, told: 0 },
      ...{ pledges: pledges().filter((pledge) => pledge !== null) },
      ...{ begun: false, waited: 0, deserted: 0, over: 0, ended: null },
    };
  }

  /** Whether a commander is on the mission or on their way to it, and whether their page stands on its own ground. */
  const bound = (each: Commander) => seatOf(each) >= 0 && each.say.down?.mission === flown?.start.number;
  const landed = (each: Commander) => bound(each) && each.say.down?.ground === flown?.start.ground;

  /** A mission nobody else is on waits for its commander from when they say so, also once their page is gone, until
   *  they are on it again and say otherwise. */
  function holds(commander: Commander) {
    if (flown?.seats.length !== 1 || seatOf(commander) < 0) return;
    flown.held = landed(commander) ? commander.say.holds : bound(commander) && flown.held;
  }

  function fly(flight: Flown) {
    const company = [...there.values()].filter((each) => seatOf(each) >= 0);
    if (flight.held && !flight.over) {
      if (company.length) flight.deserted = 0;
      // Whoever is at the pads meanwhile is not kept from a mission of their own for good.
      if (company.length || ++flight.deserted < DESERTED * TICK_HZ) return;
    }
    // Once they have all come back to the pads it is over. One who only lost the room may still return to it, and one
    // who has just joined again has yet to say where they are.
    const unheard = company.length < flight.seats.length || company.some(({ say }) => say === NOTHING);
    const patience = unheard ? DESERTED * TICK_HZ : 1;
    flight.begun ||= company.every(landed) || ++flight.waited >= LANDS * TICK_HZ;
    if (!flight.begun) return;
    flight.clock = flight.door.tick();
    const ended = flight.door.ended();
    if (ended !== null) [flight.ended, flight.over] = [ended, flight.over + 1];
    if (flight.over === 1 && ended !== 'lost') void counts(flight);
    flight.deserted = company.some(bound) ? 0 : flight.deserted + 1;
    if (flight.over < ENDS * TICK_HZ && flight.deserted < patience) return;
    flown = null;
    for (const each of there.values()) [each.next, each.owedGround, each.grounds] = [0, false, 0];
    // Another mission waits where they won this one.
    if (flight.ended === 'out' && planned) planned = { ...planned, won: ++won, drop: null };
    news();
  }

  /** Has the war count a mission whose work was done, and tells everyone what it did. */
  async function counts({ start: { number, planned }, pledges, ended }: Flown) {
    const { at, level, cause } = planned;
    if (!cause) return;
    const result = { id: `${named}-${number}`, region: at, opened: cause.front, level, out: ended === 'out', pledges };
    for (const again of [...COUNTED_AGAIN, null])
      try {
        const { moved, bar, settled } = await parts.count(result);
        told = { number, at, moved, bar, settled };
        return news();
      } catch (error) {
        console.error('A mission was not counted for the war:', error);
        if (again !== null) await new Promise<void>((goes) => void after(again * 1000, goes));
      }
    told = { number, at, moved: null, bar: 0, settled: undefined };
    news();
  }

  function muster() {
    const all = atPads();
    // One that the rules refused is not tried again until another is chosen.
    const set = !!led && !!planned && !refused && !flown;
    if (!set || !all.every(({ say }) => say.ready && say.squad.length > 0)) {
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
    join: (options, saved, username = null, account = '') => {
      if (there.size >= PADS) return 0;
      const file = fileOf(saved),
        { alias, pledge } = file;
      there.set(++joins, {
        ...{ player: joins, account, username, name: callsignOf(alias), file, options, say: NOTHING, heard: 0 },
        ...{ owedRally: true, owedGround: false, grounds: 0, next: 0, quiet: 0 },
        pledge: typeof pledge === 'string' && Object.hasOwn(FACTION_NAMES, pledge) ? (pledge as Foundry) : null,
      });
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
      const was = commander.say,
        before = landed(commander);
      const say = (commander.say = { ...heard, squad: heard.squad.map(clean) });
      if (JSON.stringify(say) === JSON.stringify(was)) return ANSWER.taken;
      const moved = JSON.stringify(say.down) !== JSON.stringify(was.down);
      // Back at the pads by their own choice.
      if (before && !bound(commander)) flown!.door.leave(seatOf(commander));
      holds(commander);
      if (moved) {
        commander.next = landed(commander) ? say.down!.from || 1 : 0;
        commander.owedGround = bound(commander) && say.down?.ground !== '' && !commander.next;
      }
      plan();
      news();
      return ANSWER.taken;
    },
    received: (player) => there.get(player)?.heard ?? 0,
    tick: () => {
      // The accounts may have said who leads, or how the war stands, since the last.
      if (led !== leads() || against !== war()) plan();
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
    waits: () => !!flown?.held && !flown.over,
    welcome: (player) => welcomeBytes(player, TICK_HZ),
  };
}
