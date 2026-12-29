// A page's side of the messages for the tests, written and read with flatc's TypeScript as a page does, and a socket
// that keeps what the room sends it.

import { Builder, ByteBuffer } from 'flatbuffers';
import { FromRoom, FromRoomBody, People, Stepped, Welcome } from '../../generated/messages/ts/from_room.ts';
import {
  Acts,
  type Flags,
  Hello,
  Input,
  Inputs,
  type Options,
  ToRoom,
  ToRoomBody,
  Walk,
} from '../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import type { Close } from './closes.ts';
import type { Socket } from './roomHost.ts';

/** One tick's input as a page sends it: its number, its run's fingerprint after it, the move sideways (nothing else
 *  held), and its acts' JSON when it has any. */
export interface PageInput {
  readonly sequence: number;
  readonly fingerprint: bigint;
  readonly x?: number;
  readonly acts?: string;
}

export interface WelcomeRead {
  readonly protocol: number;
  readonly player: number;
  readonly tickHz: number;
  readonly saved: string | null;
  readonly seed: number;
}

export interface SteppedRead {
  readonly sequence: number;
  readonly fingerprint: bigint;
}

export function helloBytes(ticket: string, protocol = PROTOCOL, options = 0): Uint8Array {
  const builder = new Builder(128);
  const hello = Hello.createHello(builder, protocol, builder.createString(ticket), options as Options);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Hello, hello));
  return builder.asUint8Array().slice();
}

/** Inputs, oldest first, as a page sends its newest each time. */
export function inputsBytes(inputs: readonly PageInput[]): Uint8Array {
  const builder = new Builder(512);
  const acts = inputs.flatMap(({ sequence, acts: json }) =>
    json === undefined ? [] : [Acts.createActs(builder, sequence, builder.createString(json))],
  );
  const actsVector = Inputs.createActsVector(builder, acts);
  Inputs.startInputsVector(builder, inputs.length);
  for (const { sequence, fingerprint, x = 0 } of [...inputs].reverse())
    Input.createInput(builder, sequence, fingerprint, x, 0, 0, 0, 0, 0, 0 as Flags);
  const body = Inputs.createInputs(builder, builder.endVector(), actsVector);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
}

/** Where a page says its commander walks, wearing `look` and `title`. */
export function walkBytes({
  when = 0,
  x = 0,
  z = 20,
  yaw = 0,
  walking = false,
  look = [0, 2, 1, 1, 1, 0, 4],
  title = 0,
  busy = false,
  glyph = 0,
  gesture = 0,
  gestureAge = 0,
  sprint = false,
} = {}): Uint8Array {
  const builder = new Builder(128);
  const body = Walk.createWalk(
    builder,
    when,
    x,
    z,
    yaw,
    walking,
    Walk.createLookVector(builder, look),
    title,
    busy,
    glyph,
    gesture,
    gestureAge,
    sprint,
  );
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Walk, body));
  return builder.asUint8Array().slice();
}

/** A commander a shared place says is there. */
export interface PersonRead {
  readonly gesture?: number;
  readonly gestureAge?: number;
  readonly sprint?: boolean;
  readonly player: number;
  /** Their account's username; null for a guest. */
  readonly account: string | null;
  readonly name: string | null;
  readonly pledge: string | null;
  readonly x: number;
  readonly z: number;
  readonly walking: boolean;
  readonly look: number[];
  readonly level: number;
  readonly title: number;
  readonly busy: boolean;
  readonly glyph: number;
}

/** The vessel a Company is aboard, as its room says it. */
interface VesselRead {
  readonly name: string | null;
  readonly livery: number;
  readonly pledge: string | null;
  readonly modules: number;
  readonly planet: string | null;
  readonly hangar: number;
  readonly interior: number;
}

function peopleOf(message: FromRoom): { people: PersonRead[]; vessel: VesselRead | null } {
  const people = new People();
  message.body(people);
  const flown = people.vessel();
  const said = flown && { name: flown.name(), livery: flown.livery(), pledge: flown.pledge() };
  const vessel = said && {
    ...{ ...said, modules: flown.modules(), planet: flown.planet(), hangar: flown.hangar() },
    interior: flown.interior(),
  };
  const there = Array.from({ length: people.peopleLength() }, (_none, index) => {
    const person = people.people(index)!;
    const [player, account, name, pledge] = [person.player(), person.account(), person.name(), person.pledge()];
    const look = [...(person.lookArray() ?? [])];
    const [x, z, walking, level, title] = [person.x(), person.z(), person.walking(), person.level(), person.title()];
    return {
      player,
      account,
      name,
      pledge,
      x,
      z,
      walking,
      look,
      level,
      title,
      busy: person.busy(),
      glyph: person.glyph(),
      ...(person.gesture() && { gesture: person.gesture(), gestureAge: person.gestureAge() }),
      ...(person.sprint() && { sprint: true }),
    };
  });
  return { people: there, vessel };
}

/** A room's message: a welcome, how the player's run stands, or who is in a shared place. */
export function readFromRoom(
  bytes: Uint8Array,
): { welcome: WelcomeRead } | { stepped: SteppedRead } | ReturnType<typeof peopleOf> {
  const buffer = new ByteBuffer(bytes);
  if (!FromRoom.bufferHasIdentifier(buffer)) throw new Error('not a message from a room');
  const message = FromRoom.getRootAsFromRoom(buffer);
  if (message.bodyType() === FromRoomBody.Welcome) {
    const welcome = new Welcome();
    message.body(welcome);
    const [protocol, player, tickHz] = [welcome.protocol(), welcome.player(), welcome.tickHz()];
    return { welcome: { protocol, player, tickHz, saved: welcome.saved(), seed: welcome.seed() } };
  }
  if (message.bodyType() === FromRoomBody.People) return peopleOf(message);
  const stepped = new Stepped();
  message.body(stepped);
  return { stepped: { sequence: stepped.sequence(), fingerprint: stepped.fingerprint() } };
}

/** A socket that keeps what the room sends it, and how it was closed. */
export class PageSocket implements Socket {
  readonly received: Uint8Array[] = [];
  closed: Close | null = null;

  send(bytes: Uint8Array): void {
    this.received.push(bytes.slice());
  }

  close(code: number, reason: string): void {
    this.closed = { code, reason };
  }

  /** Everything received, read. */
  read(): ReturnType<typeof readFromRoom>[] {
    return this.received.map(readFromRoom);
  }

  /** The welcome received first. */
  welcome(): WelcomeRead {
    const first = this.read()[0];
    if (!first || !('welcome' in first)) throw new Error('no welcome');
    return first.welcome;
  }

  /** Who the shared place last said is there. */
  people(): PersonRead[] {
    return this.read().findLast((message) => 'people' in message)?.people ?? [];
  }

  /** Whose vessel the shared place last said it is. */
  vessel(): VesselRead | null {
    return this.read().findLast((message) => 'people' in message)?.vessel ?? null;
  }

  /** The answers received, read. */
  answers(): SteppedRead[] {
    return this.read().flatMap((message) => ('stepped' in message ? [message.stepped] : []));
  }
}
