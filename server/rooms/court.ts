// Sol Court, or the vessel a Company is aboard, as a room its commanders share: it says ten times a second who is there
// and where their pages last said they walk, and aboard whose vessel it is. It steps no run and keeps no file, as each
// player's own room does both. A callsign, a Foundry and a level come from the commander's file; where they walk and
// what they wear are their page's word, held to what an honest page sends: they change nothing but how one is drawn. A
// title they have not earned is not shown.

import { Builder, ByteBuffer } from 'flatbuffers';
import {
  FromRoom,
  FromRoomBody,
  People,
  Person,
  Vessel as Ship,
  Welcome,
} from '../../generated/messages/ts/from_room.ts';
import { ToRoom, ToRoomBody, Walk } from '../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { FACTION_NAMES } from '../../shared/armory.ts';
import { ANSWER, type RoomDoor } from '../../shared/rooms/roomDoor.ts';
import { COURT_PLACES } from '../../shared/rooms/roomNames.ts';
import { careerOf, titleWorn } from '../../shared/crew/commanderCareer.ts';
import { callsignOf } from '../accounts/names.ts';
import type { Flown } from '../accounts/vessels.ts';

/** How many times a second the city says who is there, as often as a page says where it is. */
const COURT_HZ = 10;
/** The most bytes a page's message may have: an honest one has near a hundred, and a hello near two hundred. */
const MESSAGE_MOST = 512;
/** How far from the city's or the deck's middle anyone can walk, and more, metres. */
const EDGE = 100;
/** How many parts a look has, and more choices than any of them has. */
const [LOOK_PARTS, CHOICES] = [7, 32];

interface Here {
  /** When, by their page's clock, which the pages that draw them glide them along. */
  readonly when: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly walking: boolean;
  readonly look: Uint8Array;
  /** The title they chose, which they may not have earned. */
  readonly title: number;
}

interface Visitor {
  /** The username of their account, by which they are asked to be friends; null for a guest. */
  readonly account: string | null;
  readonly name: string;
  readonly pledge: string | null;
  /** What their missions have earned them, as they came in. */
  readonly level: number;
  /** Where they said they are last, or null until they have. */
  here: Here | null;
  /** How many times they have. */
  said: number;
}

/** A visitor as their file has them, whose callsign strangers may read. */
function visitorOf(saved: string | null, account: string | null): Visitor {
  let file: { readonly alias?: unknown; readonly pledge?: unknown; readonly haul?: { bank?: { credits?: unknown } } } =
    {};
  try {
    file = (JSON.parse(saved ?? 'null') ?? {}) as typeof file;
  } catch {
    // A file that is no JSON names no one.
  }
  const { alias, pledge, haul } = file;
  const { level } = careerOf(Number(haul?.bank?.credits ?? 0));
  const pledged = typeof pledge === 'string' && Object.hasOwn(FACTION_NAMES, pledge);
  return { account, name: callsignOf(alias), pledge: pledged ? pledge : null, level, here: null, said: 0 };
}

/** Where a page says its commander is, or null for bytes that say nothing an honest page would. */
function hereOf(bytes: Uint8Array): Here | null {
  const buffer = new ByteBuffer(bytes);
  try {
    if (bytes.length < 8 || !ToRoom.bufferHasIdentifier(buffer)) return null;
    const message = ToRoom.getRootAsToRoom(buffer);
    const walk = new Walk();
    if (message.bodyType() !== ToRoomBody.Walk || message.body(walk) === null) return null;
    const [x, z, yaw, look] = [walk.x(), walk.z(), walk.yaw(), walk.lookArray()];
    if (!(Math.abs(x) <= EDGE && Math.abs(z) <= EDGE) || !Number.isFinite(yaw)) return null;
    if (look?.length !== LOOK_PARTS || look.some((part) => part >= CHOICES)) return null;
    return { when: walk.when(), x, z, yaw, walking: walk.walking(), look: look.slice(), title: walk.title() };
  } catch {
    // flatc's TypeScript reads without a verifier: what it throws on is no message.
    return null;
  }
}

function finished(builder: Builder, type: FromRoomBody, body: number): Uint8Array {
  FromRoom.finishFromRoomBuffer(builder, FromRoom.createFromRoom(builder, type, body));
  return builder.asUint8Array().slice();
}

/** Opens a Sol Court with no one in it, or, of fewer `places`, a deck: `vessel` answers whose, once it is known. */
export function openCourtDoor(places = COURT_PLACES, vessel: () => Flown | null = () => null): RoomDoor {
  const visitors = new Map<number, Visitor>();
  let joins = 0;
  let people: Uint8Array = new Uint8Array();
  return {
    messageMost: MESSAGE_MOST,
    tickHz: COURT_HZ,
    join: (_options, saved, account = null) => {
      if (visitors.size >= places) return 0;
      visitors.set(++joins, visitorOf(saved, account));
      return joins;
    },
    leave: (player) => visitors.delete(player),
    input: (player, message) => {
      const visitor = visitors.get(player);
      if (!visitor) return ANSWER.noSuchPlayer;
      const here = hereOf(message);
      if (!here) return ANSWER.notAMessage;
      visitor.here = here;
      visitor.said += 1;
      return ANSWER.taken;
    },
    received: (player) => visitors.get(player)?.said ?? 0,
    // Everyone hears the same bytes, so they are made once a tick.
    tick: () => {
      const builder = new Builder(1024);
      const there = [...visitors].flatMap(([player, { account, name, pledge, level, here }]) => {
        if (!here) return [];
        const said = (text: string | null) => (text === null ? 0 : builder.createString(text));
        const [called, pledged, named] = [said(name), said(pledge), said(account)];
        const look = Person.createLookVector(builder, here.look);
        const { when, x, z, yaw, walking } = here;
        const title = titleWorn(here.title, level);
        return [
          Person.createPerson(builder, player, called, pledged, when, x, z, yaw, walking, look, named, level, title),
        ];
      });
      const [all, whose] = [People.createPeopleVector(builder, there), vessel()];
      const mark = whose?.pledge ? builder.createString(whose.pledge) : 0;
      const [ship, planet] = whose ? [whose.name, whose.planet].map((text) => builder.createString(text)) : [0, 0];
      const flown =
        whose &&
        Ship.createVessel(
          ...([builder, ship!, whose.livery, mark, whose.modules, planet!, whose.hangar, whose.interior] as const),
        );
      People.startPeople(builder);
      People.addPeople(builder, all);
      if (flown) People.addVessel(builder, flown);
      const body = People.endPeople(builder);
      people = finished(builder, FromRoomBody.People, body);
      return true;
    },
    letGo: () => undefined,
    steppedFor: () => people,
    disagreed: () => false,
    kept: () => null,
    welcome: (player) => {
      const builder = new Builder(64);
      const body = Welcome.createWelcome(builder, PROTOCOL, player, COURT_HZ, 0, 0);
      return finished(builder, FromRoomBody.Welcome, body);
    },
  };
}
