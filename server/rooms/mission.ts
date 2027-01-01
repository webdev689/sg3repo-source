// The room locks the mission, runs each turn, restores returning players, pays the squad and reports to the war.
import { mustersAt } from '../../shared/crew/muster.ts';
import type { CompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { missionForRadio, type RadioMission } from '../../shared/rooms/radioMission.ts';
import {
  type Flight,
  type FlownGround,
  LANDS,
  type MakeGround,
  markOf,
  PADS,
  type Planned,
  type Rally,
  sameField,
  SAY_MOST,
  type Say,
  SILENT,
  type Told,
} from '../../shared/rooms/rally.ts';
import { type Clock, realClock } from '../../shared/rooms/clock.ts';
import { ANSWER, type RoomDoor } from '../../shared/rooms/roomDoor.ts';
import { type Cause, causeOf } from '../../shared/war/cause.ts';
import type { War } from '../../shared/war/war.ts';
import type { Fought } from '../accounts/ballots.ts';
import type { Counted } from '../accounts/war.ts';
import { welcomeBytes } from './fromRoom.ts';
import { accountReply, type MissionOrders, revised } from './missionOrders.ts';
import { countFor, type Paid, payOf, type Result } from './missionPay.ts';
import { type Flown, Loans, type Reinforce } from './missionGuests.ts';
import { FlightReservations, type Reservations } from './missionReservations.ts';
import type { AtPads, Seat, Whose } from './missionSeats.ts';
import {
  beacons,
  equipmentOf,
  hardestFor,
  leave,
  NOBODY,
  ownsSeat,
  rollOf,
  rosterOf,
  seatsOf,
  turns,
  votersOf,
} from './missionSeats.ts';
import { arrivedOf, framesBytes, goersOf, goneOf, groundBytes, heardOf, rallyBytes } from './missionWords.ts';

/** The rules' own rate, and every other tick the pages are told what was taken. */
const TICK_HZ = 60;
const TOLD_EVERY = 2;
/** Seconds everyone has to think again once all are ready. */
const COUNT = 3;
/** Seconds a mission goes on after it has ended for the last of it to be seen. */
const ENDS = 4;
/** How long a deserted mission waits for a reconnect or the last turn of one leaving by choice. */
const DESERTED = 60;
const LEFT = 0.5;
/** Seconds a disconnected mission can wait without anyone in the room. */
const FORSAKEN = 300;
/** Seconds ready players wait for others on the ship, in the city or finishing a mission. */
const LATE = 30;
/** The most times one page is sent a mission's ground, which is half a megabyte: it needs it once, if at all. */
const GROUNDS = 3;
/** A one-second status update counts as one second of inputs. Chart pings never extend the heartbeat. */
const SAID_FOR = TICK_HZ;
/** Late pages receive recent turns. Returning pages catch up in whole pieces (`Host::piece`). */
const RECENT = 30;
const PIECE = 2 * TICK_HZ;
const PIECES = 8;
/** One second of quiet before a heartbeat frame. */
const QUIET_MOST = TICK_HZ / TOLD_EVERY;
const EMPTY: Uint8Array = new Uint8Array();

export interface MissionRoom extends Reservations {
  /** Starts the mission of a manifest on its ground; null where the rules refuse it. */
  readonly open: (ground: FlownGround, manifest: string, seed: number) => CompanyDoor | null;
  readonly ground: MakeGround;
  readonly reinforce?: Reinforce;
  readonly leader: () => string | null;
  readonly pay: (whose: Whose, paid: Paid) => Promise<boolean>;
  /** The war as the accounts last told of it, null until they have, and has them count a mission for it. */
  readonly orders: Pick<MissionOrders, 'war' | 'check' | 'cancel'>;
  readonly count: (result: Fought) => Promise<Counted>;
  /** A commander as the accounts have them now (`Arrived`). */
  readonly load: (whose: Whose) => Promise<string | null>;
  readonly after?: Clock['after'];
  readonly today?: () => number;
  readonly seed?: () => number;
  readonly now?: () => number;
}

interface Commander extends AtPads {
  readonly player: number;
  readonly username: string | null;
  /** A ready heartbeat from an earlier assignment cannot accept a new one. */
  review?: true;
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

export interface MissionDoor extends RoomDoor {
  /** Whether `account` is one of those whose mission is under way. */
  readonly flying: (account: string) => boolean;
  readonly radioMission: (account: string) => RadioMission | null;
}

export function openMissionDoor(parts: MissionRoom): MissionDoor {
  const { open, ground, leader, orders } = parts,
    after: Clock['after'] = parts.after ?? ((millis, fire) => realClock.after(millis, fire)),
    today = parts.today ?? (() => Math.floor(Date.now() / 86_400_000)),
    seed = parts.seed ?? (() => crypto.getRandomValues(new Uint32Array(1))[0]!),
    now = parts.now ?? Date.now;
  const there = new Map<number, Commander>();
  const reservations = new FlightReservations(parts);
  let joins = 0,
    ticks = 0,
    missions = 0;
  const paid = new Map<string, { seat: Seat; number: number; id: string }>();
  /** The accounts still to be told what a mission left them with, none of whom goes on another meanwhile. */
  const settling = new Set<string>();
  /** Stops the wait for somebody to come back to a mission they have all lost. */
  let forsaken: (() => void) | undefined;
  /** The war `planned` was last held against, and who led then, wherever they were. */
  let against: War | null = null,
    under: string | null = null;
  let planned: Planned | null = null,
    locked = false,
    review = false,
    /** Whoever leads, while they are at the pads: nobody goes down without them. */
    led: Commander | undefined;
  let count: number | null = null;
  /** Ticks everyone at the pads has been ready with somebody yet to come to them. */
  let late = 0;
  let flown: Flown | null = null,
    refused: Rally['refused'] = null,
    told: Told | null = null;

  const onPad = (say: Say) => say.at === 'pads' && !say.down;
  /** Those at the pads, whoever leads first and the rest as they came. */
  function atPads(): Commander[] {
    const all = [...there.values()].filter(({ say }) => onPad(say)),
      first = all.find(({ account }) => account === leader());
    return first ? [first, ...all.filter((each) => each !== first)] : all;
  }
  const leads = () => atPads().find(({ account }) => account === leader());
  const news = () => {
    for (const each of there.values()) each.owedRally = true;
  };
  const seatOf = (each: Commander) => (flown ? flown.loans.seatOf(flown, each) : -1);

  function rallyFor(commander: Commander): Rally {
    const seat = seatOf(commander),
      slip = paid.get(commander.account);
    const commanders = rollOf(atPads(), there.values(), leader(), commander.player, planned?.cause?.sides?.ours);
    return {
      ...(flown?.loans.offered(flown, commander) && { canRelieve: true }),
      ...{ player: commander.player, seat: seat < 0 ? null : seat, commanders, planned, locked, refused, told },
      ...{ count: count === null ? null : Math.ceil(count / TICK_HZ), start: flown?.start ?? null },
      wait: late && late < LATE * TICK_HZ ? Math.ceil(LATE - late / TICK_HZ) : null,
      ...(slip && ownsSeat(slip.seat, commander) ? { paid: slip.number, paidReceipt: slip.id } : { paid: 0 }),
    };
  }

  /** Keep every old ready signal on hold until that commander stands down. Only the leader can name a new flight. */
  function reviewSeats(chosenBy?: Commander) {
    for (const each of atPads()) if (each.say.ready && each !== chosenBy) each.review = true;
  }

  function plan(returned?: Seat) {
    const fought = orders.war,
      first = [...there.values()].find(({ account, say }) => account === leader() && !say.down);
    if (under && under !== leader()) [locked, review] = [false, true];
    if (led !== leads() || under !== leader()) calm(true);
    [against, under, led] = [fought, leader(), leads()];
    // On the deck they say whether they have a mission. At the pads or the console, one who names none has yet to hear
    // that they lead, and goes on from the mission there is.
    const said = first && first.say !== SILENT ? first.say : undefined,
      none = said && !said.flight;
    if (said && !said.locked && !said.ready) review = false;
    if (planned && none && said.at !== 'pads' && said.at !== 'console') {
      // The leader can post new orders before a wing receives the empty briefing.
      if (!flown) reviewSeats();
      [planned, locked] = [null, false];
      calm();
      return news();
    }
    const lock = !review && (said && !(none && said.at === 'pads') ? said.locked : locked);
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
      still = (refused === 'ground' || (refused === 'war' && locked)) && unchanged ? refused : barred;
    if (unchanged && still === refused) return;
    const ownReturn = !!(returned && first && ownsSeat(returned, first));
    if (!flown && planned?.cause && revised(planned, next, ownReturn)) {
      // A refusal loses the old front. It could change again before the Company is eligible to launch.
      if (locked && (same || barred)) [locked, review] = [false, true];
      reviewSeats(same || barred ? undefined : first);
    }
    // A second Company's mark may arrive during countdown. Keep the pads ready and update the launch snapshot.
    const sameDrop =
      planned &&
      sameField(planned, next) &&
      refused === still &&
      planned.drop?.x === next.drop?.x &&
      planned.drop?.z === next.drop?.z;
    [planned, refused] = [next, still];
    if (!sameDrop) calm();
    news();
  }
  function calm(changed = false) {
    if (changed || count !== null) news();
    orders.cancel();
    reservations.cancel();
    count = null;
  }

  /** Everyone goes down: the ground is made, which can hold the room for seconds, and the mission opened on it. */
  function launch() {
    const all = atPads(),
      side = planned!.cause?.sides?.ours,
      receipt = reservations.take(all, side);
    if (!receipt) {
      [locked, review] = [false, true];
      return calm(true);
    }
    calm();
    const [drawn, began] = [seed(), now()],
      { manifest, team, names, badges } = rosterOf(all, orders.war!, drawn, planned!.level, side, !!parts.reinforce),
      made = ground(planned!),
      door = made && open(made, manifest, drawn);
    news();
    // Nobody is ready any more, whatever came of it.
    for (const each of all) each.say = { ...each.say, ready: false };
    refused = door ? null : 'ground';
    if (!made || !door) {
      if (team.some(({ soldier }) => soldier.relief)) reservations.release(receipt);
      return;
    }
    const start: Flown['start'] = {
      receipt,
      ...{ number: ++missions, planned: planned!, seed: drawn, manifest, ground: markOf(made) },
      soldiers: team.map(({ seat, soldier }) => ({ ...soldier, seat })),
      ...{ names, badges },
      ...(names.length > all.length && { reserveFrom: all.length }),
    };
    for (let seat = all.length; seat < names.length; seat++) door.leave(seat);
    told = null;
    flown = {
      loans: new Loans(parts.seated),
      ...{ start, ground: made, door, recent: [], clock: 0, told: 0 },
      seats: seatsOf(all, began),
      ...{ last: all.map(() => 0), heard: all.map(() => began), left: new Set() },
      team: goneOf(all, team),
      pledges: all.flatMap(({ pledge }) => pledge ?? []),
      ...{ begun: false, waited: 0, deserted: 0, over: 0 },
    };
  }

  /** Whether a commander is on the mission or on their way to it, and whether their page stands on its own ground. */
  const bound = (each: Commander) => seatOf(each) >= 0 && each.say.down?.mission === flown?.start.number;
  const landed = (each: Commander) => bound(each) && each.say.down?.ground === flown?.start.ground;

  /** Pays `whose` what they are `owed` of the mission numbered `flown`. They may stay at the pads, or be there already:
   *  who of theirs goes next is judged by what became of them on this one. */
  async function settleOne(whose: Seat, owed: Paid, flown: number) {
    settling.add(whose.account);
    if (await parts.pay(whose, owed)) paid.set(whose.account, { seat: whose, number: flown, id: owed.sortie.id });
    news();
    // The receipt may arrive just as the account service restarts. Keep the pads closed through one retry.
    const load = () => accountReply(() => parts.load(whose), after);
    const since = await load()
      .catch(async () => {
        await new Promise<void>((resume) => void after(1000, resume));
        return load();
      })
      .then(
        (saved) => arrivedOf(saved, now()),
        (error: unknown) => {
          console.error('The crew of one back from a mission could not be read:', error);
          return { crew: NOBODY };
        },
      );
    settling.delete(whose.account);
    for (const each of there.values()) {
      if (!ownsSeat(whose, each)) continue;
      // A slot may have been replaced while the original pilot was still connected.
      if ('file' in since && !ownsSeat(whose, { account: whose.account, ...since })) each.crew = NOBODY;
      else Object.assign(each, since);
      each.goers = goersOf(each, each.say.squad);
    }
    plan(whose);
    news();
  }

  async function counts(flight: Flown, id: string, result: Result) {
    const voters = votersOf(flight, result, [...there.values()].filter(landed).map(seatOf), TICK_HZ);
    const receipt = await countFor(parts, after, flight.start, { id, pledges: flight.pledges, voters }, result);
    if (!receipt || receipt.number !== missions) return;
    told = receipt;
    news();
  }

  /** Pays everyone who went, for a mission that has just `ended`, or that all of them left. */
  function settle(flight: Flown, ended: boolean) {
    const { start, door, seats, team, clock, last, heard } = flight;
    const result = JSON.parse(door.result()) as Result,
      done = { id: start.receipt ?? crypto.randomUUID(), at: now() };
    // Relief settles on an eligible launch commander's receipt. A borrowed seat can
    // finish the fight but never issues a payment if every original commander deserts.
    const pays = seats.map((whose, seat) => {
      const there = clock - last[seat]! <= DESERTED * TICK_HZ;
      const went = { ...whose.went, until: heard[seat]! };
      const owed = payOf({ planned: start.planned, team, result, ended }, { seat, there, went }, done);
      return settleOne(whose, owed, start.number);
    });
    void Promise.allSettled(pays).then(() => {
      if (team.some((one) => one.relief)) reservations.release(done.id);
    });
    if (ended && (result.primary || (start.planned.kind === 'hold' && result.machineLost === true)))
      void counts(flight, done.id, result);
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
    const attending = flight.seats.length + flight.loans.count;
    const patience = (flight.left.size < attending ? DESERTED : LEFT) * TICK_HZ;
    flight.begun ||= company.every(landed) || ++flight.waited >= LANDS * TICK_HZ;
    if (!flight.begun) return;
    flight.clock = flight.door.tick();
    const down = company.filter(bound),
      ended = flight.door.ended();
    for (const each of down) flight.last[seatOf(each)] = flight.clock;
    if (ended !== null && !flight.over++) settle(flight, true);
    flight.deserted = down.length ? 0 : flight.deserted + 1;
    if (flight.clock % TICK_HZ === 0 && flight.loans.refresh(flight, there.values(), DESERTED * TICK_HZ)) news();
    if (flight.over ? down.length && flight.over < ENDS * TICK_HZ : flight.deserted < patience) return;
    if (!flight.over) settle(flight, false);
    flown = null;
    for (const each of there.values()) [each.next, each.owedGround, each.grounds] = [0, false, 0];
    // The next one is chosen anew, unless whoever leads came back before the rest and has chosen it already.
    [planned, locked] = [null, false];
    plan();
    news();
  }

  async function checkEquipment() {
    const all = atPads(),
      side = planned?.cause?.sides?.ours;
    const [apply, held] = await Promise.all([equipmentOf(all, parts.load, now, side), reservations.check(all, side)]);
    return () => {
      if (apply() || !held) {
        // A ready heartbeat still names the old kit. Ask the leader to lock the revised plan.
        [locked, review] = [false, true];
        calm(true);
      }
      plan();
    };
  }

  function muster() {
    const all = atPads();
    // One that the rules refused is not tried again until another is chosen.
    const set = !!led && !!planned && locked && !refused && !flown;
    if (
      !set ||
      !all.every(
        ({ account, say, goers, review }) => say.ready && !review && goers.length > 0 && !settling.has(account),
      )
    ) {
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
    } else if (count > 1) {
      if (--count % TICK_HZ === 0) news();
    } else {
      // The next tick replans against the new report before launch.
      if (count) news();
      count = 0;
      const checked = orders.check(checkEquipment);
      if (checked === 'ready') launch();
      else if (checked === 'failed') {
        refused = 'war';
        calm();
      }
    }
  }

  function share(flight: Flown) {
    if (flight.clock === flight.told) return;
    flight.recent.push({ first: flight.told + 1, taken: flight.door.news() });
    flight.told = flight.clock;
    if (flight.recent.length > RECENT) flight.recent.shift();
  }

  /** What a page that follows the mission is told of it now: all it has yet to hear of the last half second, or the
   *  next pieces of what it missed. */
  function stretches(flight: Flown, commander: Commander): Uint8Array[] {
    if (!commander.next || commander.next > flight.told || !landed(commander)) return [];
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
      const known = arrivedOf(saved, now());
      // Whoever comes back as another of their commanders has left what the first was on.
      for (const [seat, whose] of flown?.seats.entries() ?? [])
        if (whose.account === account && !ownsSeat(whose, { account, ...known })) flown!.left.add(seat);
      there.set(++joins, {
        ...{ player: joins, account, username, ...known, options },
        ...{ say: SILENT, goers: [], heard: 0 },
        ...{ owedRally: true, owedGround: false, grounds: 0, next: 0, quiet: 0 },
      });
      // The first bulletin should offer a vacant place instead of telling the arrival they missed departure.
      if (flown) flown.loans.refresh(flown, there.values(), DESERTED * TICK_HZ);
      news();
      return joins;
    },
    leave: (player) => {
      const commander = there.get(player);
      if (!commander) return false;
      there.delete(player);
      if (count !== null) calm();
      const seat = seatOf(commander);
      if (seat >= 0) {
        leave(flown!, seat);
        flown!.loans.leave(flown!, seat);
      }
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
      if (!(heard instanceof Uint8Array) && heard.relieve) {
        const flight = flown;
        if (flight && parts.reinforce) {
          const current = () => flight === flown && there.get(player) === commander;
          const claim = flight.loans.claim(flight, commander, heard.relieve, parts.reinforce, after, now, current);
          void claim.then((issued) => {
            if (issued) news();
            else commander.owedRally = true;
          });
        }
        return ANSWER.taken;
      }
      if (!(heard instanceof Uint8Array) && heard.beacon) {
        if (there.size > 1 && !bound(commander) && beacons.place(commander, heard.beacon, ticks, TICK_HZ)) news();
        return ANSWER.taken;
      }
      if (bound(commander)) flown!.heard[seatOf(commander)] = now();
      if (heard instanceof Uint8Array) {
        commander.heard += 1;
        // Turns of a mission that is over were on their way as it ended.
        return landed(commander) ? turns(flown!, seatOf(commander), heard, TICK_HZ) : ANSWER.taken;
      }
      commander.heard += SAID_FOR;
      if (heard.down) delete commander.beacon;
      const was = JSON.stringify(commander.say),
        before = bound(commander);
      if (
        count !== null &&
        (onPad(commander.say) !== onPad(heard) ||
          (commander.say.ready && !heard.ready) ||
          (onPad(heard) && JSON.stringify(commander.say.squad) !== JSON.stringify(heard.squad)))
      )
        calm();
      const say = (commander.say = heard);
      if (!say.ready) delete commander.review;
      const crew = commander.crew && mustersAt(commander.crew, now());
      if (crew !== commander.crew) {
        // Somebody is back on duty, though the page may say no more than it did.
        commander.crew = crew;
        commander.goers = goersOf(commander, say.squad);
        news();
      }
      if (JSON.stringify(say) === was) return ANSWER.taken;
      commander.goers = goersOf(commander, say.squad);
      const seat = seatOf(commander);
      if (bound(commander)) {
        flown!.left.delete(seat);
        flown!.loans.board(flown!, seat);
      } else if (before) {
        flown!.left.add(seat);
        leave(flown!, seat);
        flown!.loans.leave(flown!, seat);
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
      if (led !== leads() || under !== leader() || against !== orders.war) plan();
      if (flown) fly(flown);
      muster();
      if (++ticks % TOLD_EVERY) return false;
      if (beacons.expire(there.values(), ticks, TICK_HZ)) news();
      if (flown?.begun) share(flown);
      return true;
    },
    // A solo run catches up on skipped ticks. A Company takes the waiting turns together.
    letGo: (ticks) => {
      if (flown?.clock && flown.start.names.length === 1) for (let tick = 0; tick < ticks; tick++) flown.door.tick();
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
      if (flown && commander.owedGround && bound(commander)) {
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
    radioMission: (account) => missionForRadio(account, there.values(), { planned, locked, refused }, flown),
  };
}
