import { sigilKey } from '../platform/unionSigil.ts';
import { unionTag } from '../platform/unionTags.ts';
import { coatFor, passengerCoat } from '../platform/unionWear.ts';
import type { Sigil } from '../../../shared/union/types.ts';
import type { CourtGesture } from '../../../shared/rooms/courtGestures.ts';
import { courtHeight, courtSeats, seatedAt } from '../gpu/courtAnnex.ts';
import { benchPose } from '../mission/crew/benchPose.ts';
import { COURT_LIMIT, courtFrustum, type CourtFigure } from '../gpu/courtFigures.ts';
import type { City } from '../gpu/raumData.ts';
import type { V, View } from '../gpu/raumPath.ts';
import { rig } from '../mission/crew/atlas.ts';
import { actor } from '../mission/crew/body.ts';
import { style, type Config } from '../mission/crew/look.ts';
import { frameOf, pivot, scale, wardrobe, type Uniform, type Clip, type Pose } from '../mission/crew/native.ts';
import { canvas } from '../mission/crew/pen.ts';
import { blocked, commanderName, type CommanderPresence } from './commanderPlates.ts';

/** `account` is their account's username, null for a guest, absent for the city's own people. */
type Presence = CommanderPresence & CommanderPose & { account?: string | null };
export interface CommanderPose {
  name?: string;
  tag?: string;
  passenger?: string;
  x: number;
  z: number;
  gesture?: CourtGesture;
  gestureAge?: number;
  sprint?: boolean;
  ground?: number;
  look?: Config;
  yaw?: number;
  walking?: boolean;
  /** Distance actually walked by the local commander, including sliding along walls. */
  distance?: number;
}
/** How far apart in their stride two commanders are, seconds: three frames of the walk and a 24th of one. */
const AHEAD = 0.2433;
export function gestureDuration(gesture: 'salute' | 'wave') {
  const timing = rig?.timing[gesture];
  return timing ? (timing.frames * timing.ms) / 1000 : 0;
}
export function peerMotion(person: CommanderPose, time: number, eye: V) {
  const { gesture, walking, gestureAge = 0, x, z } = person;
  if (walking) {
    const clip = person.sprint ? 'sprint' : 'walk';
    const clock = rig.timing[clip];
    if (person.distance !== undefined && clock.travelPx)
      time = (person.distance * clock.frames * clock.ms) / (1000 * scale * clock.travelPx);
    return { clip, frame: frameOf(rig, clip, time) } as const;
  }
  if (gesture === 'sit') return { clip: 'sit', frame: 0 } as const;
  if (
    (gesture === 'wave' || gesture === 'salute') &&
    gestureAge >= 0 &&
    gestureAge < gestureDuration(gesture) &&
    (eye[0] - x) ** 2 + (eye[2] - z) ** 2 <= 18 ** 2
  ) {
    return { clip: gesture, frame: frameOf(rig, gesture, gestureAge) } as const;
  }
  return { clip: 'idle', frame: 0 } as const;
}

type VisibleFigure = CourtFigure & { readonly person: Presence };

/** How near a commander is drawn, metres: nearer, they would fill the view. */
const NEAREST = 0.55;
/** How many spots there are to land on at Arrivals. */
export const LANDINGS = 24;
/** One of them, from the middle, metres: no two are so near that those who land together would not see each other.
 *  shortcut: two may land on the same spot, 1 landing in 24, unseen until either steps away; a room could deal the
 *  spots out once squads land together. */
export function landing(spot: number) {
  const [out, round] = [0.56 * Math.sqrt(spot), 2.4 * spot];
  return { x: out * Math.cos(round), z: out * Math.sin(round) };
}

/** The city measures yaw clockwise from -Z, while native view zero faces the observer. */
export function courtFacing(yaw: number | undefined, x: number, z: number, eye: V) {
  if (yaw === undefined || !Number.isFinite(yaw)) return 0;
  const toward = Math.atan2(eye[0] - x, eye[2] - z);
  return Math.round(((Math.PI - yaw - toward) * 4) / Math.PI) & 7;
}

/** Cull before reserving a rig or a GPU layer. Keep the exact winning record for its plate too. */
export function visibleCommanders(
  people: readonly Presence[],
  selfId: string,
  eye: V,
  view?: View,
  aspect = 16 / 9,
  blocks: City['blocks'] = [],
) {
  if (!people.length) return [];
  const inFrame = view && courtFrustum(view, aspect);
  const candidates: { person: Presence; distance: number }[] = [];
  for (const person of people) {
    if (!person || !person.id || person.id === selfId || !Number.isFinite(person.x) || !Number.isFinite(person.z))
      continue;
    const distance = (person.x - eye[0]) ** 2 + (person.z - eye[2]) ** 2;
    if (!(distance > NEAREST ** 2 && distance < 60 ** 2)) continue;
    if (inFrame && !inFrame(person.x, 1 + (person.ground ?? 0), person.z, 0.735, 0.98, true)) continue;
    if (
      commanderName(person.id) !== person.id ||
      /[\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(person.id) ||
      !commanderName(person.name) ||
      !Number.isFinite(person.level)
    )
      continue;
    candidates.push({ person, distance });
  }
  candidates.sort(
    (a, b) => a.distance - b.distance || (a.person.id < b.person.id ? -1 : a.person.id > b.person.id ? 1 : 0),
  );
  const selected = new Map<string, Presence>();
  for (const { person } of candidates) {
    if (selected.has(person.id) || (view && blocked(view, person, blocks))) continue;
    selected.set(person.id, person);
    if (selected.size === COURT_LIMIT) break;
  }
  return [...selected.values()];
}

/** Draws one commander, `ahead` of the city's clock by a time of their own, seconds, so a crowd walks out of step and
 *  no one frame paints all of them. */
function member(ahead: number) {
  const show = commanderCard();
  return (person: Presence, time: number, eye: V): VisibleFigure => {
    const figure = show(person.id, person, time + ahead, eye);
    const ground = person.ground ?? 0;
    const seated = person.gesture === 'sit' && !person.walking;
    const y = (seated ? 1.51 : 1.85) + ground;
    return { ...figure, person: ground || seated ? { ...person, y } : person };
  };
}

/** Local and visiting commanders share the directional rig and all its poses. */
export function commanderCard() {
  const card = actorCard();
  return (id: string, person: CommanderPose, time: number, eye: V): CourtFigure => {
    const { x, z, yaw } = person;
    const { name, tag, passenger } = person;
    const worn = () => (name ? coatFor(name, id.startsWith('ai:') ? unionTag(name) : tag) : undefined);
    const sigil = id === 'local/commander' ? coatFor() : passenger ? passengerCoat(passenger) : worn();
    const look = sigil ? { ...person.look, outfit: 7 } : person.look;
    const facing = courtFacing(yaw, x, z, eye);
    const { clip, frame } = peerMotion(person, time, eye);
    const ground = person.ground ?? 0;
    // Use the same cached native pose sampler as the crew behind the vessel doors.
    const figure =
      clip === 'sit'
        ? card(look, facing, 'walk', 0, { key: 'sit', pose: () => benchPose(rig, facing) }, sigil)
        : card(look, facing, clip, frame, undefined, sigil);
    return {
      id,
      x,
      z,
      ...figure,
      ...(ground && { y: ground }),
    };
  };
}

// Hall try-on and pause rotation use the exact same dyed cloth and placement as walking bodies.
export function uniformCard(look: Config, sigil: Sigil, facing = 0, readback = false) {
  return actorCard(readback)({ ...look, outfit: 7 }, facing, 'idle', 0, undefined, sigil).portrait;
}

/** A native cell shared by walking commanders and recruits. Pose samples are built only on a new frame. */
export function actorCard(readback = false) {
  const portrait = canvas(48, 64);
  const pen = portrait.getContext('2d', { willReadFrequently: readback })!;
  pen.imageSmoothingEnabled = false;
  const draw = actor();
  let previous: (Uniform & { facing: number; frame: number; clip: string }) | undefined;
  let revision = 0;
  return (
    look: Config,
    facing: number,
    clip: Clip,
    frame: number,
    custom?: { key: string; pose: () => Pose },
    sigil?: Sigil,
  ) => {
    const key = (custom?.key ?? clip) + (sigil ? sigilKey(sigil) : '');
    const lookKey = wardrobe(style(look));
    // Face is a portrait-only field. Compare the native costume so in-place edits repaint correctly.
    if (
      !previous ||
      previous.facing !== facing ||
      previous.clip !== key ||
      previous.frame !== frame ||
      previous.tone !== lookKey.tone ||
      previous.hair !== lookKey.hair ||
      previous.color !== lookKey.color ||
      previous.beard !== lookKey.beard ||
      previous.hat !== lookKey.hat ||
      previous.outfit !== lookKey.outfit
    ) {
      const cell = draw(look, clip, frame, facing, custom?.pose(), undefined, sigil);
      pen.clearRect(0, 0, 48, 64);
      pen.drawImage(cell, pivot[0] - 24, pivot[1] - 64, 48, 64, 0, 0, 48, 64);
      revision++;
      previous = { ...lookKey, facing, clip: key, frame };
    }
    return { portrait, revision };
  };
}

export class CourtActors {
  private readonly inCourt: boolean;
  constructor(inCourt = true) {
    this.inCourt = inCourt;
  }
  private readonly cache = new Map<string, ReturnType<typeof member>>();
  figures(
    people: readonly Presence[],
    selfId: string,
    time: number,
    eye: V,
    view?: View,
    aspect = 16 / 9,
    blocks: City['blocks'] = [],
    reserveLocal = false,
  ): VisibleFigure[] {
    if (!rig || !Number.isFinite(time) || !people.length) {
      this.cache.clear();
      return [];
    }
    const raised = this.inCourt
      ? people.map((person) => {
          const ground = courtHeight(person.x, person.z);
          if (!person.walking && person.gesture === 'sit') {
            // Only latch to the occupied seat. Looking around from it must
            // never rotate the hips or drag the legs through the backrest.
            const seat = courtSeats.find(({ x, z }) => Math.hypot(x - person.x, z - person.z) < 0.34);
            if (seat) return { ...person, ...seatedAt(seat), yaw: seat.yaw, ground };
          }
          return ground ? { ...person, ground } : person;
        })
      : people;
    const nearby = visibleCommanders(raised, selfId, eye, view, aspect, blocks);
    // Never paint a plate for a visitor whose layer is occupied by the local body.
    if (reserveLocal && nearby.length === COURT_LIMIT) nearby.pop();
    const active = new Set(nearby.map((person) => person.id));
    // Reuse both canvases when crossing a crowd. Empty slots are released when the roster clears.
    const displaced: string[] = [];
    for (const id of this.cache.keys()) if (!active.has(id)) displaced.push(id);
    return nearby.map((person) => {
      let render = this.cache.get(person.id);
      if (!render) {
        if (this.cache.size >= COURT_LIMIT) {
          const prior = displaced.shift()!;
          render = this.cache.get(prior)!;
          this.cache.delete(prior);
        } else render = member(this.cache.size * AHEAD);
        this.cache.set(person.id, render);
      }
      return render(person, time, eye);
    });
  }
}
