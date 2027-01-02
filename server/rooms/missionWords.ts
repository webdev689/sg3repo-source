// What crosses between a Company's pages and the room of its mission, written and read, and what of a commander's
// file and of their crew's names the others are told.

import { Builder, ByteBuffer } from 'flatbuffers';
import { Frames, FromRoomBody, Ground, Rally as Rallied, Stretch } from '../../generated/messages/ts/from_room.ts';
import { Say as Said, ToRoom, ToRoomBody, Turns } from '../../generated/messages/ts/to_room.ts';
import { type ArmoryChoice, FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import type { Pilot } from '../../shared/commanders.ts';
import { commandRecord } from '../../shared/crew/commandRecord.ts';
import { flightCargo } from '../../shared/crew/flightCargo.ts';
import { going, type Muster, mustered } from '../../shared/crew/muster.ts';
import { openingRecruit } from '../../shared/crew/recruitRoster.ts';
import { recruitFile } from '../../shared/crew/recruitSave.ts';
import { crewKeys, fieldRecord, type Starfarer, starfarerRecord } from '../../shared/crew/starfarer.ts';
import { suppliesOf } from '../../shared/crew/supplies.ts';
import { type FlownGround, type Rally, type Say, sayOf, type Soldier } from '../../shared/rooms/rally.ts';
import type { Perk } from '../../shared/war/perks.ts';
import { blocked, callsignOf, reserved } from '../accounts/names.ts';
import { finished } from './fromRoom.ts';
import type { Gone } from './missionPay.ts';
import type { Sent } from './missionMinds.ts';
import { flownPack, issueFor } from './missionIssue.ts';
import { reliefOf } from './missionRelief.ts';

/** The file of a commander who has none a mission can be made from. */
const RECRUIT = { version: 3, alias: 'Kestrel', save: 'orbit', cleared: true };
/** The vessel their pieces come down from. It is nobody's own: only what it sends down is told. */
const VESSEL = { seed: 0, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0 };

/** A commander as the accounts hand them to the room where they fly: which of their account's they are, their file, and
 *  their crew, each its JSON, or null for none. */
export interface Arrived {
  readonly tag?: string;
  readonly slot: number;
  readonly file: string | null;
  readonly crew: string | null;
  readonly relief?: readonly Pilot[];
}
/** One of those a commander takes down: their id in the crew and their gun's, and what the rest are told of them. */
export interface Goer {
  readonly id: string;
  readonly held: string | null;
  readonly soldier: Soldier;
}

/** What the rest of the Company may be told of a commander's file, which is all a mission is made from. */
const TOLD = ['look', 'origin', 'path', 'soldierServicePoints', 'haul'];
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
  const { slot, file: kept, crew: held, relief, tag } = read(saved),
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
      const { crew: kept } = recruitFile(() => store, alias);
      crew = kept && mustered(kept, now);
      wins = commandRecord(kept, alias)?.wins ?? 0;
    } catch (error) {
      console.error('A crew could not be read, and its commander goes without it:', error);
    }
  }
  const pledge = isFoundry(file.pledge) ? file.pledge : null;
  const picked = typeof alias === 'string' ? reliefOf(relief) : [];
  // Only the room binding may supply a tag, never the commander's save.
  const badge = typeof tag === 'string' && /^[A-Z]{4}$/.test(tag) ? tag : '';
  return { slot: Number(slot ?? 0), tag: badge, file, crew, wins, name: callsignOf(alias), pledge, relief: picked };
}

/** The seed of the intro in a commander's file, null for none. */
export function seedOf({ intro }: Record<string, unknown>): number | null {
  const seed = row(intro) && intro['seed'];
  return typeof seed === 'number' ? seed : null;
}

/** Who goes down for a commander: those of their crew they named as `ids` who can, their crew's own squad where they
 *  named nobody, or, with no crew, the soldier of their file. */
export function goersOf(
  { file, crew }: { file: Record<string, unknown>; crew: Muster | null },
  ids: Say['squad'],
): Goer[] {
  const told = (person: Starfarer, gun: ArmoryChoice | null, held: string | null): Goer => {
    const { id, name, call, faction, seed, points, uniform } = person;
    return {
      ...{ id, held },
      soldier: clean({
        ...{ name, call, faction: isFoundry(faction) ? faction : 'Crimson', seed, points, gun },
        ...(uniform && { uniform }),
        field: fieldRecord(person),
      }),
    };
  };
  if (crew) return going(crew, ids.length ? ids : crew.squad).map(({ person, gun, held }) => told(person, gun, held));
  const { alias, soldierServicePoints: points } = file,
    seed = seedOf(file) ?? 0;
  const selected = row(file['armory']) ? (file['armory'] as unknown as ArmoryChoice) : undefined;
  const own = selected && { foundry: selected.foundry, variant: selected.variant, sight: selected.sight };
  const served = {
    seed: Number.isSafeInteger(seed) ? seed : 0,
    points: Number.isSafeInteger(points) ? Number(points) : 0,
  };
  const name = typeof alias === 'string' ? alias : RECRUIT.alias,
    one = starfarerRecord(openingRecruit(name, served), name);
  return one ? [told(one, own ?? null, null)] : [];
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

type Seated = Goer & { readonly seat: number };
/** One of the squad as their own crew has them: two commanders can have the same soldier id. */
const aboard = (all: readonly { crew: Muster | null }[], { seat, id }: Seated) =>
  all[seat]!.crew?.crew.find(({ person }) => person.id === id);

/** The squad as it goes down, for whoever settles the mission, with what each commander's mind comes home by. */
export const goneOf = (
  all: readonly { crew: Muster | null }[],
  team: readonly Seated[],
  lives: readonly (Sent | undefined)[] = [],
  foe?: number,
): Gone[] =>
  team.map((goer, pad) => {
    const { seat, id, held, soldier } = goer;
    // Orders use the sponsoring seat. Ownership never does, even in Last Stand.
    if (soldier.relief) {
      const own = issueFor(soldier)?.issued;
      if (own) {
        const { person, held, secondaryHeld, down, pack } = own;
        const life = lives[pad]?.kept;
        return {
          seat: -2 - pad,
          id: person.id,
          name: person.name,
          call: person.call,
          held,
          ...(secondaryHeld && { secondaryHeld }),
          ...(down && { down }),
          cargoKeys: pack?.items.map(({ id }) => id) ?? [],
          ...(soldier.relief.tactics?.backup && { backup: soldier.relief.tactics.backup }),
          ...(soldier.relief.tactics?.reserve && { reserve: soldier.relief.tactics.reserve }),
          ...(soldier.relief.tactics?.plan && { plan: soldier.relief.tactics.plan }),
          ...(soldier.relief.tactics?.drill && { drill: { ...soldier.relief.tactics.drill } }),
          relief: soldier.relief.id,
          ...(life && { life: { ...life, ...(foe !== undefined && { foe }) } }),
        };
      }
      return { seat: -1, id, name: soldier.name, call: soldier.call, held: null, relief: soldier.relief.id };
    }
    const { down, secondaryHeld } = aboard(all, goer) ?? {};
    return {
      seat,
      id,
      held,
      ...(secondaryHeld && { secondaryHeld }),
      name: soldier.name,
      call: soldier.call,
      ...(down && { down }),
    };
  });

/** The same manifest goes to every page and the room. The gun in hand is identified by its serial only at
 *  settlement, and a mind knows people by their seats alone. */
export function manifestOf(
  all: readonly { file: Record<string, unknown>; crew: Muster | null; options: number }[],
  team: readonly Seated[],
  drawn: number,
  level: number,
  perks: readonly Perk[],
  lives: readonly (Sent | undefined)[] = [],
): string {
  const options = (bits: number) => ({ assist: !!(bits & 1), story: !!(bits & 2), steady: !!(bits & 4) });
  const pilots = team.map(({ soldier }) => issueFor(soldier)?.supplies ?? null);
  return JSON.stringify({
    commanders: all.map((each, seat) => ({
      saved: flownFile(each.file, pilots[seat] ?? each.crew?.supplies),
      options: options(each.options),
      kit: team[seat]!.soldier.gun,
    })),
    mates: team.slice(all.length).map(({ seat, soldier }) => ({ owner: seat, kit: soldier.gun })),
    soldiers: team.map(({ soldier: { field, relief } }, pad) => {
      if (!relief) return field;
      const life = lives[pad];
      const own = { ...field, role: relief.role, tactics: relief.tactics };
      return life ? { ...own, mind: life.mind, nature: life.nature } : own;
    }),
    cargo: {
      ...(pilots.some(Boolean) && { pilots }),
      ...flightCargo(
        team.map((goer) => {
          const { seat, soldier } = goer;
          const pilot = issueFor(soldier)?.issued;
          const own = soldier.relief ? pilot : aboard(all, goer);
          return {
            seat,
            faction: soldier.faction,
            person: own?.person ?? { seed: soldier.seed, traits: [] },
            ...(pilot && { independent: true }),
            ...(own?.pack && { pack: pilot ? flownPack(own.pack) : own.pack }),
          };
        }),
        drawn,
        level,
      ),
    },
    perks,
  });
}

/** A soldier's name as others may read it. */
const clean = (soldier: Soldier): Soldier => {
  const fit = (text: string, otherwise: string) => (blocked(text) || reserved(text) ? otherwise : text);
  return { ...soldier, name: fit(soldier.name, 'Starfarer'), call: fit(soldier.call, 'Trooper') };
};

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
