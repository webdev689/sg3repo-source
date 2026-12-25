// What crosses between a Company's pages and the room of its mission, written and read, and what of a commander's
// file and of their crew's names the others are told.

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
import { type ArmoryChoice, FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import { commandRecord } from '../../shared/crew/commandRecord.ts';
import { going, type Muster, muster } from '../../shared/crew/muster.ts';
import { openingRecruit } from '../../shared/crew/recruitRoster.ts';
import { crewKeys, fieldRecord, type Starfarer, starfarerRecord } from '../../shared/crew/starfarer.ts';
import { suppliesOf } from '../../shared/crew/supplies.ts';
import { type FlownGround, type Rally, type Say, sayOf, type Soldier } from '../../shared/rooms/rally.ts';
import { blocked, callsignOf, reserved } from '../accounts/names.ts';

/** The file of a commander who has none a mission can be made from. */
const RECRUIT = { version: 3, alias: 'Kestrel', save: 'orbit', cleared: true };
/** The vessel their pieces come down from. It is nobody's own: only what it sends down is told. */
const VESSEL = { seed: 0, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0 };

/** A commander as the accounts hand them to the room where they fly: which of their account's they are, their file, and
 *  their crew, each its JSON, or null for none. */
export interface Arrived {
  readonly slot: number;
  readonly file: string | null;
  readonly crew: string | null;
}
/** One of those a commander takes down: their id in the crew, and what the rest are told of them. */
export interface Goer {
  readonly id: string;
  readonly soldier: Soldier;
}

/** What the rest of the Company may be told of a commander's file, which is all a mission is made from. */
const TOLD = ['look', 'origin', 'path', 'soldierServicePoints', 'boostPack', 'haul'];
const row = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function read(json: unknown): Record<string, unknown> {
  try {
    const said: unknown = JSON.parse(typeof json === 'string' ? json : 'null');
    if (row(said)) return said;
  } catch {
    // What is no JSON is nobody's.
  }
  return {};
}

/** What the room goes by of a commander as they arrive (`Arrived`): their crew as it is at `now`, null for none, and
 *  how many missions it has won. */
export function arrivedOf(saved: string | null, now: number) {
  const { slot, file: kept, crew: held } = read(saved),
    file = read(kept),
    { alias } = file;
  let crew: Muster | null = null,
    wins = 0;
  if (typeof alias === 'string' && typeof held === 'string') {
    const store = {
      getItem: (key: string) => (key === crewKeys(alias).primary ? held : null),
      setItem: () => undefined,
    };
    try {
      crew = muster(() => store, alias, now);
      wins = commandRecord(JSON.parse(held), alias)?.wins ?? 0;
    } catch (error) {
      console.error('A crew could not be read, and its commander goes without it:', error);
    }
  }
  return { slot: Number(slot ?? 0), file, crew, wins };
}

/** Who goes down for a commander: those of their crew they named as `ids` who can, their crew's own squad where they
 *  named nobody, or, with no crew, the soldier of their file. */
export function goersOf(
  { file, crew }: { file: Record<string, unknown>; crew: Muster | null },
  ids: Say['squad'],
): Goer[] {
  const own = row(file['armory']) ? (file['armory'] as unknown as ArmoryChoice) : undefined;
  const told = (
    { id, name, call, faction, seed, points }: Starfarer,
    gun: ArmoryChoice | null,
    who: Starfarer | null,
  ) => ({
    id,
    soldier: clean({
      ...{ name, call, faction: isFoundry(faction) ? faction : 'Crimson', seed, points, gun },
      field: who && fieldRecord(who),
    }),
  });
  if (crew) return going(crew, ids.length ? ids : crew.squad, own).map(({ person, gun }) => told(person, gun, person));
  const { alias, intro, soldierServicePoints: points } = file,
    seed = row(intro) ? Number(intro['seed'] ?? 0) : 0;
  const served = {
    seed: Number.isSafeInteger(seed) ? seed : 0,
    points: Number.isSafeInteger(points) ? Number(points) : 0,
  };
  const name = typeof alias === 'string' ? alias : RECRUIT.alias,
    one = starfarerRecord(openingRecruit(name, served), name);
  return one ? [told(one, own ?? null, one)] : [];
}

const isFoundry = (value: unknown): value is Foundry =>
  typeof value === 'string' && Object.hasOwn(FACTION_NAMES, value);

/** The file the rules make a commander's soldier from, who brings what their vessel does and is issued the `supplies`
 *  of their crew: one they take whatever is in `file`. */
export function flownFile(file: Record<string, unknown>, supplies = suppliesOf()): Record<string, unknown> {
  const { alias, starter, pledge, intro } = file,
    armed = isFoundry(starter),
    foundry = armed ? starter : 'Crimson';
  const told = armed ? Object.fromEntries(TOLD.filter((key) => key in file).map((key) => [key, file[key]])) : {};
  const { ordnance, brought } = row(intro) ? intro : {};
  return {
    ...{ ...RECRUIT, ...told, starter: foundry, armory: { foundry, variant: 0, sight: 0 } },
    // Only a callsign strangers may read is told.
    ...(armed && typeof alias === 'string' && callsignOf(alias) === alias && { alias }),
    ...(armed && isFoundry(pledge) && { pledge }),
    supplies,
    intro: { ...VESSEL, ...(ordnance ? { ordnance } : {}), ...(brought ? { brought } : {}) },
  };
}

/** A soldier's name as others may read it. */
const clean = (soldier: Soldier): Soldier => {
  const fit = (text: string, otherwise: string) => (blocked(text) || reserved(text) ? otherwise : text);
  return { ...soldier, name: fit(soldier.name, 'Starfarer'), call: fit(soldier.call, 'Trooper') };
};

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
