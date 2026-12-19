import { COURT_LIMIT, courtFrustum, type CourtFigure } from '../gpu/courtFigures.ts';
import type { City } from '../gpu/raumData.ts';
import type { V, View } from '../gpu/raumPath.ts';
import { rig } from '../mission/crew/atlas.ts';
import { actor } from '../mission/crew/body.ts';
import { style, type Config } from '../mission/crew/look.ts';
import { frameOf, pivot, wardrobe, type Uniform } from '../mission/crew/native.ts';
import { canvas } from '../mission/crew/pen.ts';
import { blocked, commanderName, type CommanderPresence } from './commanderPlates.ts';

type Presence = CommanderPresence & { look?: Config; yaw?: number; walking?: boolean };
type VisibleFigure = CourtFigure & { readonly person: Presence };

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
    if (!(distance > 0.55 ** 2 && distance < 60 ** 2)) continue;
    if (inFrame && !inFrame(person.x, 1, person.z, 0.735, 0.98, true)) continue;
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

function member() {
  const portrait = canvas(48, 64);
  const pen = portrait.getContext('2d')!;
  pen.imageSmoothingEnabled = false;
  const draw = actor();
  let previous: (Uniform & { facing: number; frame: number; clip: string }) | undefined;
  let revision = 0;
  return (person: Presence, time: number, eye: V): VisibleFigure => {
    const { id, x, z, yaw, walking, look } = person;
    const facing = courtFacing(yaw, x, z, eye);
    const clip = walking ? 'walk' : 'idle';
    const frame = frameOf(rig, clip, time);
    const lookKey = wardrobe(style(look));
    // Face is a portrait-only field. Compare the native costume so in-place edits repaint correctly.
    if (
      !previous ||
      previous.facing !== facing ||
      previous.clip !== clip ||
      previous.frame !== frame ||
      previous.tone !== lookKey.tone ||
      previous.hair !== lookKey.hair ||
      previous.color !== lookKey.color ||
      previous.beard !== lookKey.beard ||
      previous.hat !== lookKey.hat ||
      previous.outfit !== lookKey.outfit
    ) {
      const cell = draw(look, clip, frame, facing);
      pen.clearRect(0, 0, 48, 64);
      pen.drawImage(cell, pivot[0] - 24, pivot[1] - 64, 48, 64, 0, 0, 48, 64);
      revision++;
      previous = { ...lookKey, facing, clip, frame };
    }
    return { id, x, z, portrait, revision, person };
  };
}

export class CourtActors {
  private readonly cache = new Map<string, ReturnType<typeof member>>();
  figures(
    people: readonly Presence[],
    selfId: string,
    time: number,
    eye: V,
    view?: View,
    aspect = 16 / 9,
    blocks: City['blocks'] = [],
  ): VisibleFigure[] {
    if (!rig || !Number.isFinite(time) || !people.length) {
      this.cache.clear();
      return [];
    }
    const nearby = visibleCommanders(people, selfId, eye, view, aspect, blocks);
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
        } else render = member();
        this.cache.set(person.id, render);
      }
      return render(person, time, eye);
    });
  }
}
