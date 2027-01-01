// A loan uses an existing AI's input stream for the remainder of one Company flight.
// The launch roster stays separate. Only it can draw pay, own cargo or vote.
import type { Foundry } from '../../shared/armory.ts';
import type { Clock } from '../../shared/rooms/clock.ts';
import type { CompanyDoor } from '../../shared/rooms/companyDoor.ts';
import type { FlownGround, Start } from '../../shared/rooms/rally.ts';
import { badgeOf } from './commanderBadge.ts';
import { accountReply } from './missionOrders.ts';
import type { Gone, Result } from './missionPay.ts';
import type { Reservations } from './missionReservations.ts';
import { type AtPads, ownsSeat, type Seat, seatsOf, type Whose } from './missionSeats.ts';

export type Reinforce = (whose: Whose) => Promise<boolean>;

export interface Flown {
  start: Start;
  readonly loans: Loans;
  readonly ground: FlownGround;
  readonly door: CompanyDoor;
  /** Whose each seat is, and who they went as: they may leave and come back to it. */
  readonly seats: readonly Seat[];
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

interface Guest {
  readonly owner: Seat;
  readonly tag: string;
  readonly name: string;
  readonly badge: ReturnType<typeof badgeOf>;
  /** A guest has a limited time to board or reclaim a lost link. Only fresh turns extend a loan. */
  seen: number;
  received: number;
  away: boolean;
}

export class Loans {
  private readonly issued = new Map<number, Guest>();
  private readonly seated: Reservations['seated'];
  private reporting = false;
  private pending: string[] | undefined;
  private readonly asking = new Map<string, number>();
  private openings = 0;

  constructor(seated?: Reservations['seated']) {
    this.seated = seated;
  }

  /** Send a complete snapshot in order. A slow accounts service must never block simulation ticks. */
  private async report(receipt: string) {
    const send = this.seated;
    if (!send || this.reporting) return;
    this.reporting = true;
    while (this.pending) {
      const inactive = this.pending;
      this.pending = undefined;
      await accountReply(() => send(receipt, inactive)).catch((error: unknown) => {
        console.error('Could not report AI relief duty', error);
      });
    }
    this.reporting = false;
  }

  private publish(flight: Flown) {
    const { names, soldiers, reserveFrom, receipt } = flight.start;
    if (reserveFrom === undefined) return;
    const next = names.slice();
    const tags = flight.start.tags?.slice() ?? names.map(() => '');
    const badges = flight.start.badges?.slice() ?? [];
    const inactive: string[] = [];
    for (let seat = reserveFrom; seat < names.length; seat++) {
      const guest = this.issued.get(seat);
      const soldier = soldiers[seat]!;
      tags[seat] = guest && !guest.away ? guest.tag : (soldier.relief?.tag ?? '');
      if (guest && !guest.away) {
        next[seat] = guest.name;
        badges[seat] = guest.badge;
        inactive.push(soldier.relief!.id);
      } else {
        const { name, level } = soldier.relief!;
        next[seat] = name;
        badges[seat] = { level };
      }
    }
    flight.start = {
      ...flight.start,
      names: next,
      badges,
      ...((flight.start.tags || tags.some(Boolean)) && { tags }),
    };
    if (receipt && this.seated) {
      this.pending = inactive;
      void this.report(receipt);
    }
  }

  /** A lost connection holds the chair briefly. Choosing to return frees it at once. */
  leave(flight: Flown, seat: number) {
    const guest = this.issued.get(seat);
    if (!guest || guest.away) return;
    if (flight.left.delete(seat)) this.issued.delete(seat);
    else {
      guest.away = true;
      guest.seen = flight.clock;
      guest.received = flight.door.received(seat);
    }
    this.publish(flight);
  }

  board(flight: Flown, seat: number) {
    const guest = this.issued.get(seat);
    if (!guest?.away) return;
    guest.away = false;
    this.publish(flight);
  }

  get count() {
    return this.issued.size;
  }

  seatOf(flight: Flown, each: AtPads): number {
    const seat = flight.seats.findIndex((owner) => ownsSeat(owner, each));
    if (seat >= 0) return seat;
    const side = flight.start.planned.cause?.sides?.ours;
    if (side && side !== each.pledge) return -1;
    for (const [index, { owner }] of this.issued) if (ownsSeat(owner, each)) return index;
    return -1;
  }

  private eligible({ start, seats, over, clock, deserted }: Flown, each: AtPads) {
    if (start.reserveFrom === undefined || over || deserted || !clock || each.say.down) return false;
    if (!each.account || typeof each.file.alias !== 'string') return false;
    const side = start.planned.cause?.sides?.ours;
    if (side && side !== each.pledge) return false;
    // Switching commander slots cannot put one account in two chairs.
    for (const { owner } of this.issued.values()) if (owner.account === each.account) return false;
    return !seats.some((owner) => owner.account === each.account);
  }

  private next({ start }: Flown, mask: number) {
    return start.names.findIndex(
      (_name, seat) => seat >= start.reserveFrom! && !!(mask & (1 << seat)) && !this.issued.has(seat),
    );
  }

  offered(flight: Flown, each: AtPads) {
    return this.eligible(flight, each) && this.next(flight, this.openings) >= 0;
  }

  /** Poll once a second, only when someone could take an opening. Recheck before issuing it. */
  refresh(flight: Flown, people: Iterable<AtPads>, grace: number) {
    if (flight.start.reserveFrom === undefined) return false;
    const previous = this.count;
    for (const [seat, guest] of this.issued) {
      const received = flight.door.received(seat);
      if (!guest.away && guest.received !== received) {
        guest.received = received;
        guest.seen = flight.clock;
      } else if (flight.clock - guest.seen >= grace) {
        flight.door.leave(seat);
        this.issued.delete(seat);
      }
    }
    const expired = this.count !== previous;
    if (expired) this.publish(flight);
    const needed = [...people].some((person) => this.eligible(flight, person));
    const mask = needed ? ((JSON.parse(flight.door.result()) as Result).joinable ?? 0) : 0;
    const changed = this.openings !== mask;
    this.openings = mask;
    return changed || expired;
  }

  async claim(
    flight: Flown,
    each: AtPads,
    receipt: string,
    check: Reinforce,
    after: Clock['after'],
    now: () => number,
    current: () => boolean,
  ) {
    if (receipt !== flight.start.receipt || !this.offered(flight, each)) return false;
    const { account, slot } = each;
    const began = now();
    if ((this.asking.get(account) ?? 0) > began) return false;
    this.asking.set(account, began + 6000);
    const admitted = await accountReply(() => check({ account, slot }), after).catch(() => false);
    if (!admitted || !current() || !this.eligible(flight, each)) return false;
    const result = JSON.parse(flight.door.result()) as Result;
    const seat = this.next(flight, result.joinable ?? 0);
    if (seat < 0) return false;
    this.issued.set(seat, {
      owner: seatsOf([each], began)[0]!,
      name: each.name,
      tag: each.tag ?? '',
      badge: badgeOf(each.file, each.username),
      seen: flight.clock,
      received: flight.door.received(seat),
      away: false,
    });
    this.publish(flight);
    return true;
  }
}
