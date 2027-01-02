// Sol Court, or the vessel a Company is aboard, as a room its commanders share: it says ten times a second who is there
// and where their pages last said they walk, and aboard whose vessel it is. It steps no run and keeps no file, as each
// player's own room does both. The commander's file supplies a callsign, Foundry, level, titles and wardrobe.
// The page chooses where they walk and which of their own headwear and outfits they wear.

import { Builder, ByteBuffer } from 'flatbuffers';
import { FromRoomBody, People, Person, Vessel as Ship } from '../../generated/messages/ts/from_room.ts';
import { ToRoom, ToRoomBody, Walk } from '../../generated/messages/ts/to_room.ts';
import { FACTION_NAMES } from '../../shared/armory.ts';
import { ANSWER, type RoomDoor } from '../../shared/rooms/roomDoor.ts';
import { gestures } from '../../shared/rooms/courtGestures.ts';
import { COURT_PLACES } from '../../shared/rooms/roomNames.ts';
import { canonicalOutfit, outfitBits, uniformOf } from '../../shared/crew/look.ts';
import { presetId } from '../../shared/crew/marketBanners.ts';
import { callsignOf } from '../accounts/names.ts';
import type { Flown } from '../accounts/vessels.ts';
import { earnedTitle, levelOf } from './commanderBadge.ts';
import { finished, welcomeBytes } from './fromRoom.ts';

/** How many times a second the city says who is there, as often as a page says where it is. */
const COURT_HZ = 10;
/** A denied Market selection cannot ask the accounts more than once per half minute. */
const RECEIPT_TICKS = COURT_HZ * 30;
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
  readonly gesture: number;
  readonly gestureAge: number;
  readonly sprint: boolean;
  readonly busy: boolean;
  readonly glyph: number;
  readonly look: Uint8Array;
  /** The title they chose, which they may not have earned. */
  readonly title: number;
}

interface Visitor {
  readonly id: string | undefined;
  readonly uniform: number;
  readonly outfits: number;
  /** The headwear they bought, a bit for each. */
  readonly headwear: number;
  readonly granted: Set<number>;
  checkAt: number;
  /** The username of their account, by which they are asked to be friends; null for a guest. */
  readonly account: string | null;
  readonly name: string;
  readonly pledge: string | null;
  /** What their missions have earned them, as they came in. */
  readonly level: number;
  /** The titles that are theirs, as the accounts said them. */
  readonly titles: readonly unknown[];
  /** Where they said they are last, or null until they have. */
  here: Here | null;
  /** How many times they have. */
  said: number;
}

/** A visitor as their file has them, whose callsign strangers may read. */
function visitorOf(saved: string | null, account: string | null, id?: string, glyphs?: readonly number[]): Visitor {
  let file: {
    readonly alias?: unknown;
    readonly save?: unknown;
    readonly intro?: unknown;
    readonly wardrobe?: { readonly outfit?: unknown; readonly headset?: unknown };
    readonly pledge?: unknown;
    readonly haul?: { bank?: { credits?: unknown } };
    readonly titles?: unknown;
  } = {};
  try {
    file = (JSON.parse(saved ?? 'null') ?? {}) as typeof file;
  } catch {
    // A file that is no JSON names no one.
  }
  const { alias, pledge, haul, titles } = file;
  const pledged = typeof pledge === 'string' && Object.hasOwn(FACTION_NAMES, pledge);
  return {
    id,
    uniform: uniformOf(file.save, file.intro),
    outfits: outfitBits(file.wardrobe?.outfit),
    headwear: Number.isInteger(file.wardrobe?.headset) ? Number(file.wardrobe?.headset) : 0,
    granted: new Set(glyphs),
    checkAt: 0,
    account,
    name: callsignOf(alias),
    pledge: pledged ? pledge : null,
    level: levelOf(haul),
    titles: Array.isArray(titles) ? titles : [],
    here: null,
    said: 0,
  };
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
    if (walk.gesture() >= gestures.length || walk.gestureAge() > 300) return null;
    const gesture = walk.walking() ? 0 : walk.gesture();
    return {
      gesture,
      gestureAge: gesture ? walk.gestureAge() : 0,
      sprint: walk.walking() && walk.sprint(),
      when: walk.when(),
      x,
      z,
      yaw,
      walking: walk.walking(),
      look: look.slice(),
      title: walk.title(),
      busy: walk.busy(),
      glyph: walk.glyph(),
    };
  } catch {
    // flatc's TypeScript reads without a verifier: what it throws on is no message.
    return null;
  }
}

/** Opens a Sol Court with no one in it, or, of fewer `places`, a deck: `vessel` answers whose, once it is known. */
export function openCourtDoor(
  places = COURT_PLACES,
  vessel: () => Flown | null = () => null,
  receipts?: (account: string) => Promise<readonly number[]>,
  tagOf?: (account: string) => string | undefined,
): RoomDoor {
  const visitors = new Map<number, Visitor>();
  let joins = 0;
  let tick = 0;
  let people: Uint8Array = new Uint8Array();
  return {
    messageMost: MESSAGE_MOST,
    tickHz: COURT_HZ,
    join: (_options, saved, account = null, id, glyphs) => {
      if (visitors.size >= places) return 0;
      visitors.set(++joins, visitorOf(saved, account, id, glyphs));
      return joins;
    },
    leave: (player) => visitors.delete(player),
    input: (player, message) => {
      const visitor = visitors.get(player);
      if (!visitor) return ANSWER.noSuchPlayer;
      const here = hereOf(message);
      if (!here) return ANSWER.notAMessage;
      // The account loaded this slot's current receipts on entry. A wardrobe change in that set is immediate.
      const outfit = canonicalOutfit(here.look[6]!);
      here.look[6] = visitor.outfits & (1 << outfit) ? outfit : visitor.uniform;
      if (!(visitor.headwear & (1 << here.look[5]!))) here.look[5] = 0;
      // A first selection after buying in this visit needs a new receipt. Keep the old grants while
      // the read is pending or fails. Founder is never a Market purchase.
      if (
        receipts &&
        visitor.id &&
        tick >= visitor.checkAt &&
        presetId(here.glyph) &&
        !visitor.granted.has(here.glyph)
      ) {
        visitor.checkAt = Infinity;
        void receipts(visitor.id)
          .catch(() => [])
          .then((bought) => {
            for (const glyph of bought) if (presetId(glyph)) visitor.granted.add(glyph);
            visitor.checkAt = tick + RECEIPT_TICKS;
          });
      }
      visitor.here = here;
      visitor.said += 1;
      return ANSWER.taken;
    },
    received: (player) => visitors.get(player)?.said ?? 0,
    // Everyone hears the same bytes, so they are made once a tick.
    tick: () => {
      tick++;
      const builder = new Builder(1024);
      const there = [...visitors].flatMap(([player, { id, account, name, pledge, level, titles, here, granted }]) => {
        if (!here) return [];
        const said = (text: string | null) => (text === null ? 0 : builder.createString(text));
        // The callsign grammar excludes spaces and brackets. Keep the wire
        // compatible and the account identity separate from the display name.
        const tag = id && tagOf?.(id);
        const [called, pledged, named] = [
          said(tag && /^[A-Z]{4}$/.test(tag) ? name + ' [' + tag + ']' : name),
          said(pledge),
          said(account),
        ];
        const look = Person.createLookVector(builder, here.look);
        const { when, x, z, yaw, walking } = here;
        const title = earnedTitle(here.title, titles);
        return [
          Person.createPerson(
            builder,
            player,
            called,
            pledged,
            when,
            x,
            z,
            yaw,
            walking,
            look,
            named,
            level,
            title,
            here.busy,
            granted.has(here.glyph) ? here.glyph : 0,
            here.gesture,
            here.gestureAge,
            here.sprint,
          ),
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
    welcome: (player) => welcomeBytes(player, COURT_HZ),
  };
}
