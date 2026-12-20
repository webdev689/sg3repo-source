// The messages between the game and its room, written and read with flatc's code from the schemas both sides share,
// so the page and the room cannot read them apart. An input crosses as the page's run took it: each number as the
// JSON its run read, and its acts as that JSON itself, so the room's run is stepped with what the page's was.

import { Builder, ByteBuffer } from 'flatbuffers';
import {
  FromRoom,
  FromRoomBody,
  Stepped as Answer,
  Welcome as Greeting,
} from '../../../generated/messages/ts/from_room.ts';
import {
  Acts,
  Flags,
  Hello,
  Input,
  Inputs,
  Options,
  ToRoom,
  ToRoomBody,
} from '../../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import type { MissionInput, MissionOptions } from '../rules/mission.ts';

/** A player's first message from the room: its protocol, their number, its rate, and what it made their run from:
 *  the file it resumes (its JSON, or null for none) and the seed. */
export interface Welcome {
  readonly kind: 'welcome';
  readonly protocol: number;
  readonly player: number;
  readonly tickHz: number;
  readonly saved: string | null;
  readonly seed: number;
}

/** How the player's run stands in the room: the number of the newest input it was stepped with (0 before the
 *  first), and its fingerprint after it. */
export interface Stepped {
  readonly kind: 'stepped';
  readonly sequence: number;
  readonly fingerprint: bigint;
}

/** One tick's input as it is sent: its number, the page's run's fingerprint after it, and what the run took. */
export interface Sent {
  readonly sequence: number;
  readonly fingerprint: bigint;
  readonly input: MissionInput;
}

/** The bits of the flags that are on. */
const flagsOf = (wanted: readonly [boolean | undefined, number][]): number =>
  wanted.reduce<number>((all, [held, bit]) => (held ? all | bit : all), 0);

/** The first message on a socket: this build's protocol, the ticket to join with (empty alone), and the settings the
 *  player's run is made with. */
export function helloBytes(ticket: string, options: MissionOptions): Uint8Array<ArrayBuffer> {
  const builder = new Builder(128);
  const wanted: [boolean, number][] = [
    [options.assist, Options.Assist],
    [options.story, Options.Story],
    [options.steady, Options.Steady],
  ];
  const hello = Hello.createHello(builder, PROTOCOL, builder.createString(ticket), flagsOf(wanted) as Options);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Hello, hello));
  return builder.asUint8Array().slice();
}

/** A number as the page's run read it from its JSON: absent as 0, and a zero below zero as zero, which JSON writes
 *  without its sign. */
const asRead = (number: number | undefined): number => (number ?? 0) + 0;

/** Inputs, oldest first. */
export function inputsBytes(inputs: readonly Sent[]): Uint8Array<ArrayBuffer> {
  const builder = new Builder(128 + inputs.length * 96);
  const acts = inputs.flatMap(({ sequence, input }) =>
    input.acts?.length ? [Acts.createActs(builder, sequence, builder.createString(JSON.stringify(input.acts)))] : [],
  );
  const actsVector = Inputs.createActsVector(builder, acts);
  Inputs.startInputsVector(builder, inputs.length);
  // A vector of structs is written from its end.
  for (const { sequence, fingerprint, input } of [...inputs].reverse()) {
    const held: [boolean | undefined, number][] = [
      [input.sprint, Flags.Sprint],
      [input.aim, Flags.Aim],
      [input.fire, Flags.Fire],
      [input.interact, Flags.Interact],
      [input.look !== undefined, Flags.Look],
    ];
    const flags = flagsOf(held) as Flags;
    const [yaw, pitch] = input.look ?? [0, 0];
    const [x, z, turn, tilt] = [input.x, input.z, input.turn, input.tilt].map(asRead) as [
      number,
      number,
      number,
      number,
    ];
    Input.createInput(builder, sequence, fingerprint, x, z, turn, tilt, asRead(yaw), asRead(pitch), flags);
  }
  const body = Inputs.createInputs(builder, builder.endVector(), actsVector);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
}

function welcomeOf(message: FromRoom): Welcome | null {
  const read = message.body(new Greeting()) as Greeting | null;
  if (read === null) return null;
  const [protocol, player, tickHz] = [read.protocol(), read.player(), read.tickHz()];
  return { kind: 'welcome', protocol, player, tickHz, saved: read.saved(), seed: read.seed() };
}

function steppedOf(message: FromRoom): Stepped | null {
  const read = message.body(new Answer()) as Answer | null;
  return read && { kind: 'stepped', sequence: read.sequence(), fingerprint: BigInt.asUintN(64, read.fingerprint()) };
}

/** A room's message, or null for bytes that are none: flatc's TypeScript reads without a verifier, so whatever it
 *  throws on is none too. */
export function readFromRoom(bytes: Uint8Array): Welcome | Stepped | null {
  const buffer = new ByteBuffer(bytes);
  try {
    if (bytes.length < 8 || !FromRoom.bufferHasIdentifier(buffer)) return null;
    const message = FromRoom.getRootAsFromRoom(buffer);
    switch (message.bodyType()) {
      case FromRoomBody.Welcome:
        return welcomeOf(message);
      case FromRoomBody.Stepped:
        return steppedOf(message);
      case FromRoomBody.NONE:
      default:
        return null;
    }
  } catch {
    return null;
  }
}
