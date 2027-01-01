// Sol Court as the players in it share it, and the deck a Company is aboard: the page joins the place as its commander
// lands, says ten times a second where they walk, and draws everyone else gliding between the room's words of them. The
// place is the page's own all the while: with no room to reach, it is walked alone, and nothing is said of it.

import type { Clock } from '../../../shared/rooms/clock.ts';
import { noTitle, titleOf } from '../../../shared/crew/titles.ts';
import type { MissionOptions } from '../rules/mission.ts';
import type { Dial } from './channels.ts';
import { Connection } from './connection.ts';
import { Glide } from './glide.ts';
import { type Flown, type Here, type Person, walkBytes } from './wire.ts';

/** Where the city has the commander, which the link says with the time. */
type Standing = Omit<Here, 'when'>;

/** How far apart the page says where its commander is, milliseconds. */
const SAY_MS = 100;
/** A shared place runs no mission, so the settings a hello carries are nothing to it. */
const OPTIONS: MissionOptions = { assist: false, story: false, steady: false };

/** Another commander, as the city draws them and their name. */
export interface Visitor extends Omit<Here, 'title'> {
  readonly id: string;
  /** Their account's username; null for a guest. */
  readonly account: string | null;
  readonly name: string;
  readonly tag?: string;
  /** The title they wear, as it reads; absent for none. */
  readonly title?: string;
  readonly level: number;
  readonly faction?: 'crimson' | 'jovian' | 'saturnian' | 'dorset';
}

// The shared room's legacy wire has one display string. Extract only an
// authenticated callsign followed by the exact Union suffix, leaving the
// name used for invitations, wardrobe lookup and the roster untouched.
function callsign(text: string) {
  const tagged = /^([A-Za-z0-9_-]{3,18}) \[([A-Z]{4})\]$/u.exec(text);
  return tagged ? { name: tagged[1]!, tag: tagged[2]! } : { name: text };
}

export class CourtLink {
  glyph = 0;
  /** The player's own number in the copy joined, or none while not in one. */
  selfId = '';
  /** The friend whose copy the next join asks for, if any. */
  beside: string | null = null;
  /** The vessel the player is aboard, once its room has said; none in the city. */
  vessel: Flown | null = null;
  localPilots: readonly string[] = [];
  private readonly arrived: (() => void) | undefined;
  private cancelArrival: (() => void) | undefined;
  private readonly dial: Dial;
  private readonly clock: Clock;
  private connection: Connection | null = null;
  private here: Standing | null = null;
  private saidAt = -Infinity;
  private others: { readonly person: Person; readonly glide: Glide }[] = [];
  private drawnAt = 0;

  constructor(dial: Dial, clock: Clock, arrived?: () => void) {
    [this.dial, this.clock, this.arrived] = [dial, clock, arrived];
  }

  /** Where the commander is, each frame the city is drawn from their landing on: the first joins it. */
  stands(here: Standing): void {
    this.here = here;
    this.connection ??= this.join();
  }

  /** Joins the copy of the city the friend `name` is in: as the commander lands, or at once from another copy. */
  goTo(name: string): void {
    this.beside = name;
    if (!this.connection) return;
    this.connection.close();
    this.alone();
    this.connection = this.join();
  }

  private join(): Connection {
    return new Connection(
      this.dial,
      {
        welcomed: ({ player }) => {
          [this.selfId, this.beside] = [String(player), null];
          // The room publishes attendance asynchronously, retrying a failed registration after one second.
          // Read again once that first retry has had time to land, unless we already switched copies.
          this.cancelArrival?.();
          if (this.arrived) this.cancelArrival = this.clock.after(1250, this.arrived);
        },
        people: ({ people, vessel }) => {
          this.vessel = vessel;
          const before = new Map(this.others.map(({ person, glide }) => [person.player, glide]));
          this.others = people
            .filter(({ player }) => String(player) !== this.selfId)
            .map((person) => ({ person, glide: before.get(person.player) ?? new Glide() }));
        },
        options: () => OPTIONS,
        // The player's own room says what a player needs to read; a city they are out of has no one else in it.
        said: () => this.alone(),
        outdated: () => undefined,
      },
      this.clock,
    );
  }

  /** A menu freezes the last drawn pose, but a new title can be equipped or cleared while it stays open. */
  frame(still: boolean, busy = false, title = this.here?.title): void {
    const now = this.clock.now();
    if (!this.connection || !this.here || now - this.saidAt < SAY_MS) return;
    this.saidAt = now;
    this.connection.played();
    this.connection.send(
      walkBytes({
        ...this.here,
        title: title ?? noTitle,
        glyph: this.glyph,
        when: now,
        busy,
        walking: this.here.walking && !still,
        ...(still && this.here.gesture !== 'sit' && { gesture: 'idle' as const }),
      }),
    );
  }

  /** The page's network came back: join the city again now rather than at the next wait's end. */
  networkBack(): void {
    this.connection?.networkBack();
  }

  /** The commander left the city. */
  leave(): void {
    this.connection?.close();
    [this.connection, this.here, this.beside] = [null, null, null];
    this.alone();
  }

  /** Resolve only the account named by the Company, without advancing anyone's glide. */
  commander(account: string): Pick<Visitor, 'name' | 'tag'> | undefined {
    const present = this.others.find(({ person }) => person.account === account);
    return present && callsign(present.person.name);
  }

  /** Everyone else in the city, where to draw them now. */
  roster(): readonly Visitor[] {
    const now = this.clock.now();
    const elapsed = now - this.drawnAt;
    this.drawnAt = now;
    return this.others.map(({ person: { title, busy, glyph, ...person }, glide }) => ({
      ...glide.follow(person, elapsed),
      look: person.look,
      id: String(person.player),
      account: person.account,
      ...callsign(person.name),
      level: person.level,
      // The latest status and insignia take effect at once, even if motion is interpolating older samples.
      ...(busy && { busy }),
      ...(glyph !== undefined && { glyph }),
      ...(title !== noTitle && { title: titleOf(title)?.name ?? '' }),
      ...(person.pledge && { faction: person.pledge.toLowerCase() as NonNullable<Visitor['faction']> }),
    }));
  }

  private alone(): void {
    this.cancelArrival?.();
    this.cancelArrival = undefined;
    this.localPilots = [];
    [this.selfId, this.others, this.vessel] = ['', [], null];
  }
}
