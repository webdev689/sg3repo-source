// A page of a Company for the rooms' tests: it musters, makes the mission's ground, and plays its own run of the
// mission through the mission's own WebAssembly, as the game's page does (`client/src/rules/company.ts` and
// `client/src/net/squadLink.ts`, which shared code may not import).

import { Builder, ByteBuffer } from 'flatbuffers';
import { Frames, FromRoom, FromRoomBody, Ground, Rally as Rallied } from '../../generated/messages/ts/from_room.ts';
import { Say as Said, ToRoom, ToRoomBody, Turns } from '../../generated/messages/ts/to_room.ts';
import { takeOut } from '../doors.ts';
import type { FieldAction, FieldOrder } from '../war/cause.ts';
import type { FlownGround, MakeGround, Rally, Say } from './rally.ts';
import { markOf } from './rally.ts';
import { helloBytes } from './pageForTests.ts';
import type { RoomHost } from './roomHost.ts';
import { MISSION_WASM } from './roomWasmForTests.ts';

interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  company_join(...lent: number[]): number;
  company_joined(received: number): void;
  company_wants(): number;
  company_hear(address: number, length: number): number;
  company_tick(address: number, length: number): bigint;
  company_state(): bigint;
}

interface SeenFletcher {
  readonly at: readonly [number, number, number];
  readonly nose: readonly [number, number, number];
  readonly crossingY: number;
  readonly release?: readonly [number, number, number];
}

/** What a test reads of a page's state. */
export interface SeenState {
  readonly sortie?: {
    readonly order?: number;
    readonly jobs: readonly { readonly task: string; readonly locked?: boolean }[];
  };
  readonly front?: FieldOrder & {
    readonly phase: string;
    readonly friends: readonly { readonly id: number; readonly x: number; readonly z: number }[];
    readonly lost: number;
    readonly sites: readonly (FieldAction & { readonly x: number; readonly z: number })[];
  };
  readonly t: number;
  readonly soldier: { readonly maxHp: number };
  readonly brought: readonly {
    readonly id: string;
    readonly wait: number;
    readonly left?: number;
    readonly ready: boolean;
  }[];
  readonly works?: readonly {
    readonly slot: number;
    readonly anothers?: true;
    readonly y: number;
    readonly jet?: SeenFletcher;
    readonly bomber?: SeenFletcher;
    readonly fired?: number;
  }[];
  readonly vehicles?: readonly {
    readonly x: number;
    readonly z: number;
    readonly frame: string;
    readonly side: FieldOrder['ours'] | null;
    readonly roam?: { readonly arms: string; readonly crew: number; readonly supplies?: readonly number[] };
  }[];
  readonly ride?: { readonly rounds?: readonly number[] };
  readonly tail?: { readonly left: number };
  readonly p: { readonly x: number; readonly z: number; readonly hp: number };
  readonly squad: {
    readonly me: number;
    readonly mates: readonly {
      readonly slot: number;
      readonly seat?: number;
      readonly away?: boolean;
      readonly automated?: boolean;
      readonly p: { readonly x: number; readonly z: number; readonly most: number };
    }[];
  };
}

/** What a page says of where it is and what it would do, as it sends it. */
export const sayBytes = (say: Say): Uint8Array => {
  const builder = new Builder(256);
  const said = Said.createSay(builder, builder.createString(JSON.stringify(say)));
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Say, said));
  return builder.asUint8Array().slice();
};
const turnsBytes = (turns: Uint8Array): Uint8Array => {
  const builder = new Builder(128);
  const body = Turns.createTurns(builder, Turns.createBytesVector(builder, turns));
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Turns, body));
  return builder.asUint8Array().slice();
};

export class CompanyPage {
  rally: Rally | undefined;
  closed: number | null = null;
  /** How many bytes each message of the room's had. */
  readonly sizes: number[] = [];
  /** The ground the room sent, where the page's own was another. */
  sent: FlownGround | undefined;
  /** The mission the page is on, once it has its ground. */
  flown: Exports | undefined;
  private say: Say = { at: 'pads', locked: true, ready: false, squad: [], flight: null, mark: null, down: null };
  private joined = false;
  private readonly host: RoomHost;
  private readonly ground: MakeGround;
  private readonly socket = {
    send: (bytes: Uint8Array) => this.hear(bytes),
    close: (code: number) => void (this.closed = code),
  };

  constructor(host: RoomHost, ground: MakeGround, ticket: string) {
    [this.host, this.ground] = [host, ground];
    host.open(this.socket, `address of ${ticket}`);
    host.message(this.socket, helloBytes(ticket));
  }

  /** Says what has changed, or, with nothing changed, that the page is still there. */
  says(change: Partial<Say> = {}): void {
    this.say = { ...this.say, ...change };
    this.host.message(this.socket, sayBytes(this.say));
  }

  reinforce(receipt: string): void {
    this.host.message(this.socket, sayBytes({ ...this.say, relieve: receipt }));
  }

  leaves(): void {
    this.host.closed(this.socket);
  }

  /** Goes down to the mission the room has started, the way a page does. */
  lands(ground = this.ground(this.rally!.start!.planned)!): void {
    const { number, manifest, seed } = this.rally!.start!,
      exports = new WebAssembly.Instance(MISSION_WASM, {}).exports as unknown as Exports;
    const squad = new TextEncoder().encode(manifest);
    const held = [ground.land, ground.orders, squad].flatMap((bytes) => {
      const address = exports.reserve(bytes.length);
      new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
      return [address, bytes.length];
    });
    if (exports.company_join(...held, seed | 0, this.rally!.seat!) !== 1) throw new Error('refused to join');
    this.flown = exports;
    this.follows({ mission: number, ground: markOf(ground), from: exports.company_wants() });
  }

  /** Follows the mission from where the page has it, in the room for the first time or again. */
  follows(down: Say['down'] = { ...this.say.down!, from: this.flown!.company_wants() }): void {
    this.joined = false;
    this.says({ ready: false, down });
  }

  /** The page takes the run it has into the room again, from another page of the same account. */
  takesOver(from: CompanyPage): void {
    [this.flown, this.say] = [from.flown, from.say];
  }

  /** A tick of the page on the mission: what it has its commander do is told to the room. */
  tick(input: object = {}): void {
    if (!this.flown || !this.joined) return;
    const turns = this.lent(new TextEncoder().encode(JSON.stringify(input)), (address, length) =>
      takeOut(this.flown!, this.flown!.company_tick(address, length)),
    );
    if (turns.length) this.host.message(this.socket, turnsBytes(turns));
  }

  state(): SeenState {
    return JSON.parse(new TextDecoder().decode(takeOut(this.flown!, this.flown!.company_state()))) as SeenState;
  }

  private lent<T>(bytes: Uint8Array, call: (address: number, length: number) => T): T {
    const exports = this.flown!,
      address = exports.reserve(bytes.length);
    new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
    const answer = call(address, bytes.length);
    exports.release(address, bytes.length);
    return answer;
  }

  private hear(bytes: Uint8Array): void {
    this.sizes.push(bytes.length);
    const message = FromRoom.getRootAsFromRoom(new ByteBuffer(bytes.slice()));
    const [rally, ground, frames] = [new Rallied(), new Ground(), new Frames()];
    if (message.bodyType() === FromRoomBody.Rally && message.body(rally))
      this.rally = JSON.parse(rally.json()!) as Rally;
    if (message.bodyType() === FromRoomBody.Ground && message.body(ground))
      this.sent = { land: ground.landArray()!.slice(), orders: ground.ordersArray()!.slice() };
    if (message.bodyType() !== FromRoomBody.Frames || !message.body(frames) || !this.flown) return;
    if (!this.joined) this.flown.company_joined(frames.received() | 0);
    this.joined = true;
    for (let index = 0; index < frames.stretchesLength(); index++) {
      const heard = this.lent(frames.stretches(index)!.bytesArray()!, (address, length) =>
        this.flown!.company_hear(address, length),
      );
      if (heard !== 1) throw new Error('the page and the room parted');
    }
  }
}
