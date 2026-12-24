// What crosses between a Company's pages and the room of its mission, written and read, and what of a commander's
// file and of their crew the others are told.

import { Builder, ByteBuffer } from 'flatbuffers';
import {
  Frames,
  FromRoom,
  FromRoomBody,
  Ground,
  Rally as Rallied,
  Stretch,
  Welcome,
} from '../../generated/messages/ts/from_room.ts';
import { Say as Said, ToRoom, ToRoomBody, Turns } from '../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import type { Fit } from '../../shared/crew/muster.ts';
import { type FlownGround, type Rally, type Say, sayOf, type Soldier } from '../../shared/rooms/rally.ts';
import { blocked, callsignOf, reserved } from '../accounts/names.ts';

/** The file of a commander who has none a mission can be made from. */
const RECRUIT = { version: 3, alias: 'Kestrel', save: 'orbit', cleared: true };
/** The vessel their pieces come down from. It is nobody's own: only what it sends down is told. */
const VESSEL = { seed: 0, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0 };
/** What the rest of the Company may be told of a commander's file, which is all a mission is made from. */
const TOLD = ['look', 'origin', 'path', 'soldierServicePoints', 'boostPack', 'haul'];

export function fileOf(saved: string | null): Record<string, unknown> {
  try {
    const file: unknown = JSON.parse(saved ?? 'null');
    if (file && typeof file === 'object') return file as Record<string, unknown>;
  } catch {
    // A file that is no JSON is nobody's.
  }
  return {};
}

const isFoundry = (value: unknown): value is Foundry =>
  typeof value === 'string' && Object.hasOwn(FACTION_NAMES, value);

const row = (value: unknown) => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

/** The file the rules make a commander's soldier from, who brings the ordnance `brought` names, each at the rank their
 *  vessel has it: one the rules take whatever is in `file`. */
export function flownFile(file: Record<string, unknown>, brought: readonly string[]): Record<string, unknown> {
  const { alias, starter, pledge } = file,
    armed = isFoundry(starter),
    foundry = armed ? starter : 'Crimson';
  const told = armed ? Object.fromEntries(TOLD.filter((key) => key in file).map((key) => [key, file[key]])) : {};
  const ranks = row(row(file['intro'])['ordnance']),
    ordnance = Object.fromEntries(brought.flatMap((id) => (Object.hasOwn(ranks, id) ? [[id, ranks[id]]] : [])));
  return {
    ...{ ...RECRUIT, ...told, starter: foundry, armory: { foundry, variant: 0, sight: 0 } },
    // Only a callsign strangers may read is told.
    ...(armed && typeof alias === 'string' && callsignOf(alias) === alias && { alias }),
    ...(armed && isFoundry(pledge) && { pledge }),
    intro: { ...VESSEL, ordnance, brought },
  };
}

/** A soldier as others are told of them, by a name they may read. */
export const clean = ({ name, call, faction, seed, points, gun, field }: Soldier): Soldier => {
  const fit = (text: string, otherwise: string) => (blocked(text) || reserved(text) ? otherwise : text);
  return { name: fit(name, 'Starfarer'), call: fit(call, 'Trooper'), faction, seed, points, gun, field };
};

/** Who stands on the pads of a commander who names `chosen` of those of their crew who can go: whoever goes first where
 *  they name none, and with no crew the soldier of their file. The first has the sight their file has on that gun. */
export function standing(fit: readonly Fit[] | null, chosen: readonly string[], file: Record<string, unknown>): Fit[] {
  const { alias, starter, armory } = file,
    call = callsignOf(alias);
  if (!fit) {
    const faction = isFoundry(starter) ? starter : 'Crimson';
    return [{ id: '', name: call, call, faction, seed: 0, points: 0, gun: null, field: null }];
  }
  const known = chosen.flatMap((id) => fit.find((one) => one.id === id) ?? []),
    [own, ...mates] = known.length ? known : fit.slice(0, 1);
  if (!own) return [];
  const { foundry, variant, sight } = row(armory),
    same = own.gun?.foundry === foundry && own.gun?.variant === variant && [1, 2, 3].includes(sight as number);
  return [{ ...own, gun: own.gun && same ? { ...own.gun, sight: sight as number } : own.gun }, ...mates];
}

function finished(builder: Builder, type: FromRoomBody, body: number): Uint8Array {
  FromRoom.finishFromRoomBuffer(builder, FromRoom.createFromRoom(builder, type, body));
  return builder.asUint8Array().slice();
}

/** The welcome a page is given as it joins. */
export function welcomeBytes(player: number, tickHz: number): Uint8Array {
  const builder = new Builder(64);
  return finished(builder, FromRoomBody.Welcome, Welcome.createWelcome(builder, PROTOCOL, player, tickHz, 0, 0));
}

export function rallyBytes(rally: Rally): Uint8Array {
  const builder = new Builder(1024),
    said = builder.createString(JSON.stringify(rally));
  return finished(builder, FromRoomBody.Rally, Rallied.createRally(builder, said));
}

export function groundBytes({ land, orders }: FlownGround): Uint8Array {
  const builder = new Builder(land.length + 1024),
    [made, work] = [Ground.createLandVector(builder, land), Ground.createOrdersVector(builder, orders)];
  return finished(builder, FromRoomBody.Ground, Ground.createGround(builder, made, work));
}

/** Stretches of the turns the room took, for a page the newest turn of whose own it has is numbered `received`. */
export function framesBytes(received: number, stretches: readonly Uint8Array[]): Uint8Array {
  const builder = new Builder(1024);
  const all = stretches.map((each) => Stretch.createStretch(builder, Stretch.createBytesVector(builder, each)));
  const told = Frames.createStretchesVector(builder, all);
  return finished(builder, FromRoomBody.Frames, Frames.createFrames(builder, received, told));
}

/** A page's word or its turns; null for anything else. */
export function heardOf(bytes: Uint8Array): Say | Uint8Array | null {
  const buffer = new ByteBuffer(bytes);
  try {
    if (bytes.length < 8 || !ToRoom.bufferHasIdentifier(buffer)) return null;
    const message = ToRoom.getRootAsToRoom(buffer),
      [said, turns] = [new Said(), new Turns()];
    if (message.bodyType() === ToRoomBody.Turns && message.body(turns)) return turns.bytesArray();
    if (message.bodyType() !== ToRoomBody.Say || !message.body(said)) return null;
    return sayOf(said.json() ?? '');
  } catch {
    // flatc's TypeScript reads without a verifier: what it throws on is no message.
    return null;
  }
}
