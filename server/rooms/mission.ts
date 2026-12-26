// The room where a Company musters at its transmat pads and goes down to one mission. Whoever leads chooses it and
// locks it in, the rest hear of it wherever they are and are waited for a while, everyone at the pads is ready, and
// the room makes its ground and runs it (`companyDoor.ts`): it takes a turn of each commander there a tick, tells
// every page what it took, and brings one who dropped out back to where the mission is. Once it is over it pays
// everyone who went (`missionPay.ts`) and has the war count it. A player in no Company has the same pads to
// themselves.

import { FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import { careerOf, hardestAt } from '../../shared/crew/commanderCareer.ts';
import { type Muster, mustersAt } from '../../shared/crew/muster.ts';
import { suppliesOf } from '../../shared/crew/supplies.ts';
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
import { type Clock, realClock } from '../../shared/rooms/clock.ts';
import { ANSWER, type RoomDoor } from '../../shared/rooms/roomDoor.ts';
import { type Barred, type Cause, causeOf } from '../../shared/war/cause.ts';
import { perksOf } from '../../shared/war/perks.ts';
import type { Result as Fought, War } from '../../shared/war/war.ts';
import type { Counted } from '../accounts/war.ts';
import { callsignOf } from '../accounts/names.ts';
import { welcomeBytes } from './fromRoom.ts';
import { type Gone, type Paid, payOf, type Result, type Went } from './missionPay.ts';
import {
  arrivedOf,
  flownFile,
  framesBytes,
  type Goer,
  goersOf,
  groundBytes,
  heardOf,
  rallyBytes,
  seedOf,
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
/** Seconds a mission waits with nobody there whose it is, and may have ended after a commander was last on it for them
 *  to be paid; once all of them have left it by choice, only as long as their last turns take to come. */
const DESERTED = 60;
const LEFT = 0.5;
/** Seconds it stands still with nobody joined to the room at all: time for a page to be loaded anew. A timer keeps an
 *  empty room in memory, though not for much longer than a quarter of an hour. */
const FORSAKEN = 300;
/** Seconds that those who are ready wait at the pads for the rest: elsewhere aboard, in the city, or not back from the
 *  last. */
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
 *  times, a second in all, before it is told of no turns: a few bytes, where how things stand is thousands. */
const QUIET_MOST = TICK_HZ / TOLD_EVERY;

export interface MissionRoom {
  /** Starts the mission of a manifest on its ground; null where the rules refuse it. */
  readonly open: (ground: FlownGround, manifest: string, seed: number) => CompanyDoor | null;
  readonly ground: MakeGround;
  /** The account that leads the Company, null until it is known. */
  readonly leader: () => string | null;
  /** Has the accounts keep what a mission left a commander with: whether they did. */
  readonly pay: (whose: Whose, paid: Paid) => Promise<boolean>;
  /** The war as the accounts last told of it, null until they have, and has them count a mission for it. */
  readonly war: () => War | null;
  readonly count: (result: Fought) => Promise<Counted>;
  /** A commander as the accounts have them now (`Arrived`). */
  readonly load: (whose: Whose) => Promise<string | null>;
  readonly after?: Clock['after'];
  /** The day it is, by which a landing site's mission changes. */
  readonly today?: () => number;
  readonly seed?: () => number;
  readonly now?: () => number;
}

interface Whose {
  readonly account: string;
  readonly slot: number;
}

interface Commander extends Whose {
  readonly player: number;
  readonly username: string | null;
  readonly name: string;
  readonly pledge: Foundry | null;
  /** Their file and crew, and the missions they ever won, each of which leaves its landing site with another. */
  file: Record<string, unknown>;
  crew: Muster | null;
  wins: number;
  readonly options: number;
  say: Say;
  /** Those of their crew they said stand on their pads, who can go. */
  goers: readonly Goer[];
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
  /** Whose each seat is, and who they went as: they may leave and come back to it. */
  readonly seats: readonly (Whose & { readonly went: Omit<Went, 'until'> })[];
  /** Everyone who went, by their pad, and as of which tick each commander was last on it. */
  readonly team: readonly Gone[];
  /** The factions of those who went down. */
  readonly pledges: readonly Foundry[];
  readonly last: number[];
  /** When each commander's page was last heard from on it, by the time everyone has. */
  readonly heard: number[];
  /** The seats whose commanders came back from it by their own choice, there still or not. */
  readonly left: Set<number>;
  /** What was taken lately, a stretch for each time the pages were told, by its first tick. */
  readonly recent: { readonly first: number; readonly taken: Uint8Array }[];
  /** Ticks it has had, and as of when the pages were last told. */
  clock: number;
  told: number;
  begun: boolean;
  waited: number;
  deserted: number;
  over: number;
}

/** The hardest difficulty a commander's own level opens, by what their file says their missions paid. */
function hardestFor({ file }: Commander): number {
  const haul = file['haul'] as { readonly bank?: { readonly credits?: unknown } } | null | undefined;
  return hardestAt(careerOf(Number(haul?.bank?.credits ?? 0)).level);
}
/** Seconds before the accounts are asked again to count a mission, each time they could not be: they may be starting
 *  over, as when the game is deployed. */
const COUNTED_AGAIN = [1, 2, 4, 8, 15, 30];

const EMPTY: Uint8Array = new Uint8Array();
/** One who has just joined and has yet to say where they are is not at the pads. */
const NOTHING: Say = { at: 'vessel', locked: false, ready: false, squad: [], flight: null, mark: null, down: null };
/** The crew of a commander the accounts would not say anything of, none of whom can go. */
const NOBODY: Muster = { crew: [], squad: [], supplies: suppliesOf() };

export interface MissionDoor extends RoomDoor {
  /** Whether `account` is one of those whose mission is under way. */
  readonly flying: (account: string) => boolean;
}

/** Opens the pads of a Company with nobody at them. */
export function openMissionDoor(parts: MissionRoom): MissionDoor {
  const { open, ground, leader, war } = parts,
    after: Clock['after'] = parts.after ?? ((millis, fire) => realClock.after(millis, fire)),
    today = parts.today ?? (() => Math.floor(Date.now() / 86_400_000)),
    seed = parts.seed ?? (() => crypto.getRandomValues(new Uint32Array(1))[0]!),
    now = parts.now ?? Date.now;
  const there = new Map<number, Commander>();
  let joins = 0,
    ticks = 0,
    missions = 0;
  /** The last mission each account has been paid for. */
  const paid = new Map<string, number>();
  /** The accounts still to be told what a mission left them with, none of whom goes on another meanwhile. */
  const settling = new Set<string>();
  /** Stops the wait for somebody to come back to a mission they have all lost. */
  let forsaken: (() => void) | undefined;
  /** The war `planned` was last held against, and who led then, wherever they were. */
  let against: War | null = null,
    under: string | null = null;
  let planned: Planned | null = null,
    /** Whoever leads has locked it in. */
    locked = false,
    /** Whoever leads, while they are at the pads: nobody goes down without them. */
    led: Commander | undefined;
  /** Ticks left before they go down. */
  let count: number | null = null;
  /** Ticks everyone at the pads has been ready with somebody yet to come to them. */
  let late = 0;
  let flown: Flown | null = null,
    refused: 'ground' | Barred | null = null,
    told: Told | null = null;

  /** Those at the pads, whoever leads first and the rest as they came. */
  function atPads(): Commander[] {
    const all = [...there.values()].filter(({ say }) => say.at === 'pads' && !say.down),
      first = all.find(({ account }) => account === leader());
    return first ? [first, ...all.filter((each) => each !== first)] : all;
  }
  /** The factions of those who would go down. */
  const pledges = () => atPads().map(({ pledge }) => pledge);
  const leads = () => atPads().find(({ account }) => account === leader());
  const news = () => {
    for (const each of there.values()) each.owedRally = true;
  };
  const seatOf = ({ account, slot }: Whose) =>
    flown?.seats.findIndex((seat) => seat.account === account && seat.slot === slot) ?? -1;

  function rallyFor(commander: Commander): Rally {
    const seat = seatOf(commander);
    const all = atPads(),
      away = [...there.values()].filter((each) => !all.includes(each));
    const chief = (each: Commander) => Number(each.account === leader());
    const everyone = [...all, ...away].sort((one, other) => chief(other) - chief(one));
    const commanders = everyone.map(({ player, account, username, name, pledge, say, goers }): Mustered => ({
      ...{ player, account: username, name, pledge, leads: account === leader() },
      ...{ at: say.at, ready: say.ready, down: !!say.down, mark: say.mark },
      squad: goers.map(({ soldier }) => soldier),
    }));
    return {
      ...{ player: commander.player, seat: seat < 0 ? null : seat, commanders, planned, locked, refused, told },
      ...{ count: count === null ? null : Math.ceil(count / TICK_HZ), start: flown?.start ?? null },
      wait: late && late < LATE * TICK_HZ ? Math.ceil(LATE - late / TICK_HZ) : null,
      paid: paid.get(commander.account) ?? 0,
    };
  }

  /** The mission whoever leads has chosen, by what they said last, from the pads or before they come to them. */
  function plan() {
    const fought = war(),
      first = [...there.values()].find(({ account, say }) => account === leader() && !say.down);
    if (led !== leads() || under !== leader()) news();
    [against, under, led] = [fought, leader(), leads()];
    // On the deck they say whether they have a mission. At the pads or the console, one who names none has yet to hear
    // that they lead, and goes on from the mission there is.
    const said = first && first.say !== NOTHING ? first.say : undefined,
      none = said && !said.flight;
    if (planned && none && said.at !== 'pads' && said.at !== 'console') {
      [planned, locked] = [null, false];
      calm();
      return news();
    }
    const lock = said && !(none && said.at === 'pads') ? said.locked : locked;
    if (lock !== locked) {
      locked = lock;
      if (!locked) calm();
      news();
    }
    const asked: Flight | null = first?.say.flight ?? planned,
      // Whoever leads chooses for their own side, at the pads or before they come to them.
      sided = [...new Set([...(first ? [first] : []), ...atPads()])].map(({ pledge }) => pledge);
    // What stands in the way of a mission is known only once the war is.
    if (!asked || !sided.length || !fought) return;
    // No harder than the leader's own level opens, whatever their page asks.
    const level = first ? Math.min(asked.level, hardestFor(first)) : asked.level;
    const same = !!planned && planned.at === asked.at && planned.kind === asked.kind && planned.level === level;
    const cause = causeOf(fought, asked.at, asked.kind, sided),
      barred = typeof cause === 'string' ? cause : null;
    // A mission chosen before midnight is the one they fly.
    const next = {
      ...{ ...asked, level, day: same ? planned!.day : today(), won: first?.wins ?? planned!.won },
      cause: barred ? null : (cause as Cause),
    };
    // One the rules refused is not tried again until another is chosen.
    const unchanged = JSON.stringify(next) === JSON.stringify(planned),
      still = refused === 'ground' && unchanged ? refused : barred;
    if (unchanged && still === refused) return;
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
    // Each commander's crew stands on the pads that are theirs to fill, in the order they were put there.
    const team = whose.flatMap((seat, pad) => {
      const goer = all[seat]!.goers[whose.slice(0, pad).filter((other) => other === seat).length];
      return goer ? [{ ...goer, seat }] : [];
    });
    const options = (bits: number) => ({ assist: !!(bits & 1), story: !!(bits & 2), steady: !!(bits & 4) });
    const manifest = JSON.stringify({
      commanders: all.map((each, seat) => ({
        ...{
          saved: flownFile(each.file, each.crew?.supplies),
          options: options(each.options),
          kit: team[seat]!.soldier.gun,
        },
      })),
      mates: team.slice(all.length).map(({ seat, soldier }) => ({ owner: seat, kit: soldier.gun })),
      soldiers: team.map(({ soldier }) => soldier.field),
      perks: perksOf(war()!, pledges()),
    });
    return { all, manifest, team };
  };

  /** Everyone goes down: the ground is made, which holds the room for a second, and the mission opened on it. */
  function launch() {
    count = null;
    const { all, manifest, team } = mission(),
      [drawn, began] = [seed(), now()],
      made = ground(planned!),
      door = made && open(made, manifest, drawn);
    news();
    // Nobody is ready any more, whatever came of it.
    for (const each of all) each.say = { ...each.say, ready: false };
    refused = door ? null : 'ground';
    if (!made || !door) return;
    const start: Start = {
      ...{ number: ++missions, planned: planned!, seed: drawn, manifest, ground: markOf(made) },
      soldiers: team.map(({ seat, soldier }) => ({ ...soldier, seat })),
      names: all.map(({ name }) => name),
    };
    told = null;
    flown = {
      ...{ start, ground: made, door, recent: [], clock: 0, told: 0 },
      seats: all.map(({ account, slot, file }) => {
        const { alias } = file;
        const went = { alias: typeof alias === 'string' ? alias : null, seed: seedOf(file), began };
        return { account, slot, went };
      }),
      ...{ last: all.map(() => 0), heard: all.map(() => began), left: new Set() },
      team: team.map(({ seat, id, held, soldier: { name, call } }) => ({ seat, id, held, name, call })),
      pledges: all.flatMap(({ pledge }) => pledge ?? []),
      ...{ begun: false, waited: 0, deserted: 0, over: 0 },
    };
  }

  /** Whether a commander is on the mission or on their way to it, and whether their page stands on its own ground. */
  const bound = (each: Commander) => seatOf(each) >= 0 && each.say.down?.mission === flown?.start.number;
  const landed = (each: Commander) => bound(each) && each.say.down?.ground === flown?.start.ground;

  /** Pays `whose` what they are `owed` of the mission numbered `flown`. They may stay at the pads, or be there already:
   *  who of theirs goes next is judged by what became of them on this one. */
  async function settleOne(whose: Whose, owed: Paid, flown: number) {
    settling.add(whose.account);
    if (await parts.pay(whose, owed)) paid.set(whose.account, flown);
    news();
    const since = await parts.load(whose).then(
      (saved) => arrivedOf(saved, now()),
      (error: unknown) => {
        console.error('The crew of one back from a mission could not be read:', error);
        return { crew: NOBODY };
      },
    );
    settling.delete(whose.account);
    for (const each of there.values()) {
      if (each.account !== whose.account || each.slot !== whose.slot) continue;
      Object.assign(each, since);
      each.goers = goersOf(each, each.say.squad);
    }
    plan();
    news();
  }

  /** Has the war count a mission whose work was done, and tells everyone what it did. */
  async function counts({ start: { number, planned }, pledges }: Flown, id: string, out: boolean) {
    const { at, level, cause } = planned;
    if (!cause) return;
    const fought = { id, region: at, opened: cause.front, level, out, pledges };
    for (const again of [...COUNTED_AGAIN, null])
      try {
        const { moved, bar, settled } = await parts.count(fought);
        told = { number, at, moved, bar, settled };
        return news();
      } catch (error) {
        console.error('A mission was not counted for the war:', error);
        if (again !== null) await new Promise<void>((goes) => void after(again * 1000, goes));
      }
    told = { number, at, moved: null, bar: 0, settled: undefined };
    news();
  }

  /** Pays everyone who went, for a mission that has just `ended`, or that all of them left. */
  function settle(flight: Flown, ended: boolean) {
    const { start, door, seats, team, clock, last, heard } = flight;
    const result = JSON.parse(door.result()) as Result,
      done = { id: crypto.randomUUID(), at: now() };
    for (const [seat, whose] of seats.entries()) {
      const there = clock - last[seat]! <= DESERTED * TICK_HZ;
      const went = { ...whose.went, until: heard[seat]! };
      const owed = payOf({ planned: start.planned, team, result, ended }, { seat, there, went }, done);
      void settleOne(whose, owed, start.number);
    }
    if (ended && result.primary) void counts(flight, done.id, result.won);
  }

  /** Nobody is joined, so the room has no more ticks: a mission they were on waits as it is for one of them. */
  function forsake(flight: Flown) {
    forsaken = after(FORSAKEN * 1000, () => {
      settle(flight, false);
      [flown, planned, locked] = [null, null, false];
    });
  }

  function fly(flight: Flown) {
    const company = [...there.values()].filter((each) => seatOf(each) >= 0);
    // Once they have all come back by their own choice it is over. One who only lost the room may still return to it.
    const patience = (flight.left.size < flight.seats.length ? DESERTED : LEFT) * TICK_HZ;
    flight.begun ||= company.every(landed) || ++flight.waited >= LANDS * TICK_HZ;
    if (!flight.begun) return;
    flight.clock = flight.door.tick();
    const down = company.filter(bound),
      ended = flight.door.ended();
    for (const each of down) flight.last[seatOf(each)] = flight.clock;
    if (ended !== null && !flight.over++) settle(flight, true);
    flight.deserted = down.length ? 0 : flight.deserted + 1;
    if (flight.over ? down.length && flight.over < ENDS * TICK_HZ : flight.deserted < patience) return;
    if (!flight.over) settle(flight, false);
    flown = null;
    for (const each of there.values()) [each.next, each.owedGround, each.grounds] = [0, false, 0];
    // The next one is chosen anew, unless whoever leads came back before the rest and has chosen it already.
    [planned, locked] = [null, false];
    plan();
    news();
  }

  function muster() {
    const all = atPads();
    // One that the rules refused is not tried again until another is chosen.
    const set = !!led && !!planned && locked && !refused && !flown;
    if (!set || !all.every(({ account, say, goers }) => say.ready && goers.length > 0 && !settling.has(account))) {
      if (late) news();
      late = 0;
      return calm();
    }
    // The rest of the Company are waited for, though not for good.
    late = all.length < there.size ? late + 1 : 0;
    if (late % TICK_HZ === 1) news();
    if (late && late < LATE * TICK_HZ) return calm();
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
      forsaken?.();
      const { slot, file, ...known } = arrivedOf(saved, now()),
        { alias, pledge } = file;
      // Whoever comes back as another of their commanders has left what the first was on.
      for (const [seat, whose] of flown?.seats.entries() ?? [])
        if (whose.account === account && whose.slot !== slot) flown!.left.add(seat);
      there.set(++joins, {
        ...{ player: joins, account, username, name: callsignOf(alias), slot, file, ...known, options },
        ...{ say: NOTHING, goers: [], heard: 0 },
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
      // One that has ended and been paid for has nothing to wait for.
      if (flown && !flown.over && !there.size) forsake(flown);
      plan();
      news();
      return true;
    },
    input: (player, message) => {
      const commander = there.get(player);
      if (!commander) return ANSWER.noSuchPlayer;
      const heard = heardOf(message);
      if (!heard) return ANSWER.notAMessage;
      if (bound(commander)) flown!.heard[seatOf(commander)] = now();
      if (heard instanceof Uint8Array) {
        commander.heard += 1;
        // Turns of a mission that is over were on their way as it ended.
        return landed(commander) ? flown!.door.hear(seatOf(commander), heard) : ANSWER.taken;
      }
      commander.heard += SAID_FOR;
      const was = JSON.stringify(commander.say),
        before = bound(commander);
      const say = (commander.say = heard);
      const crew = commander.crew && mustersAt(commander.crew, now());
      if (crew !== commander.crew) {
        // Somebody is back on duty, though the page may say no more than it did.
        commander.crew = crew;
        commander.goers = goersOf(commander, say.squad);
        news();
      }
      if (JSON.stringify(say) === was) return ANSWER.taken;
      commander.goers = goersOf(commander, say.squad);
      if (bound(commander)) flown!.left.delete(seatOf(commander));
      else if (before) {
        flown!.left.add(seatOf(commander));
        flown!.door.leave(seatOf(commander));
      }
      commander.next = landed(commander) ? say.down!.from || 1 : 0;
      commander.owedGround = bound(commander) && say.down?.ground !== '' && !commander.next;
      plan();
      news();
      return ANSWER.taken;
    },
    received: (player) => there.get(player)?.heard ?? 0,
    tick: () => {
      // The accounts may have said who leads, or how the war stands, since the last.
      if (led !== leads() || under !== leader() || against !== war()) plan();
      if (flown) fly(flown);
      muster();
      if (++ticks % TOLD_EVERY) return false;
      if (flown?.begun) share(flown);
      return true;
    },
    // A mission of one steps for each turn of its commander's, no faster than time goes by, so it is told of the time
    // let go, or it stays that far behind them for good. One of more takes the turns that wait together.
    letGo: (ticks) => {
      if (flown?.clock && flown.seats.length === 1) for (let tick = 0; tick < ticks; tick++) flown.door.tick();
    },
    steppedFor: (player) => {
      const commander = there.get(player);
      if (!commander) return EMPTY;
      const { quiet } = commander;
      commander.quiet = 0;
      if (commander.owedRally) {
        commander.owedRally = false;
        return rallyBytes(rallyFor(commander));
      }
      if (flown && commander.owedGround) {
        commander.owedGround = false;
        if (++commander.grounds <= GROUNDS) return groundBytes(flown.ground);
      }
      const all = flown ? stretches(flown, commander) : [];
      if (all.length || quiet >= QUIET_MOST) {
        const seat = seatOf(commander);
        return framesBytes(seat < 0 ? 0 : flown!.door.received(seat), all);
      }
      commander.quiet = quiet + 1;
      return EMPTY;
    },
    disagreed: () => false,
    kept: () => null,
    welcome: (player) => welcomeBytes(player, TICK_HZ),
    flying: (account) => !!flown?.seats.some((seat) => seat.account === account),
  };
}
