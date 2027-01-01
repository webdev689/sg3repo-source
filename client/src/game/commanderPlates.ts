import { courtObstructed } from '../gpu/courtSight.ts';
// Sol Court's live commanders. Residents, recruits and their levels never enter this list.
import type { City } from '../gpu/raumData.ts';
import type { Camera } from '../mission/render/g.ts';
import { basis, EYE_FOV } from '../mission/render/geometry.ts';
import { diff, dot, fade, type View } from '../gpu/raumPath.ts';
import {
  type CommanderLabel,
  CommanderLabels,
  commanderName,
  type PlateHud,
  type ProjectedCommander,
} from '../mission/commanderLabels.ts';

export { commanderName };

/** What `camera` sees, as names are hung in it. */
export function viewOf(camera: Camera): View {
  const { R, U, F } = basis(camera);
  return {
    ...{ eye: [camera.x, camera.y, camera.z], right: [...R], up: [...U], front: [...F] },
    ...{ fov: camera.fov ?? EYE_FOV, hull: null, shuttle: null },
  };
}

export interface CommanderPresence extends CommanderLabel {
  /** Equipped banner, if supplied with the account's presence. */
  readonly glyph?: number;
  readonly x: number;
  readonly z: number;
  /** How high their name hangs, metres, where that is not over their head. */
  readonly y?: number;
  readonly faction?: 'crimson' | 'jovian' | 'saturnian' | 'dorset';
}

const HEAD = 1.85;

/** A sight segment and a rotated wall overlap if their projections overlap on both wall axes
 *  and the segment's normal. Use the wall itself, without the commander's collision radius. */
export function blocked(view: View, person: CommanderPresence, blocks: City['blocks']) {
  const [eyeX, , eyeZ] = view.eye;
  const obstruction = courtObstructed(blocks, eyeX, eyeZ, person.x, person.z);
  if (obstruction !== undefined) return obstruction;
  const halfX = (person.x - eyeX) / 2;
  const halfZ = (person.z - eyeZ) / 2;
  for (const wall of blocks) {
    const x = eyeX + halfX - wall.x;
    const z = eyeZ + halfZ - wall.z;
    const along = halfX * wall.c - halfZ * wall.s;
    const across = halfX * wall.s + halfZ * wall.c;
    if (Math.abs(x * wall.c - z * wall.s) > wall.w / 2 + Math.abs(along)) continue;
    if (Math.abs(x * wall.s + z * wall.c) > wall.d / 2 + Math.abs(across)) continue;
    if (Math.abs(x * halfZ - z * halfX) * 2 <= wall.w * Math.abs(across) + wall.d * Math.abs(along)) return true;
  }
  return false;
}

export class CommanderPlates {
  private readonly labels = new CommanderLabels();

  draw(
    ctx: OffscreenCanvasRenderingContext2D,
    width: number,
    height: number,
    view: View,
    blocks: City['blocks'],
    people: readonly CommanderPresence[],
    selfId: string,
    time: number,
    hud: PlateHud = {},
  ): void {
    // Match raumDraw's vertical lens on wide screens and its horizontal limit on tablets.
    const focal = Math.min(height, (width * 9) / 16) / (2 * Math.tan(view.fov / 2));
    const projected: ProjectedCommander[] = [];
    for (const person of people) {
      if (!person || !person.id || person.id === selfId || commanderName(person.id) !== person.id) continue;
      if (!Number.isFinite(person.x) || !Number.isFinite(person.z)) continue;
      const delta = diff([person.x, person.y ?? HEAD, person.z], view.eye);
      const depth = dot(delta, view.front);
      const distance = Math.hypot(delta[0], delta[2]);
      if (!(depth > 0 && distance > 0.55 && distance < 60)) continue;
      const x = width / 2 + (focal * dot(delta, view.right)) / depth;
      const y = height / 2 - (focal * dot(delta, view.up)) / depth;
      if (x < 0 || x > width || y < 0 || y > height || blocked(view, person, blocks)) continue;
      projected.push({ person, x, y, distance, opacity: fade(0.55, 1.4, distance) * (1 - fade(38, 60, distance)) });
    }
    this.labels.draw(ctx, width, height, projected, time, hud);
  }
}
