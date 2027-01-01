// Keep rendering independent of the network client. Never use a display label as
// authority for an order. Ambiguous visitors keep their normal insignia.
import type { UnionView, Sigil } from '../../../shared/union/types.ts';
import { sigilColors, sigilGrid } from './unionSigil.ts';
import { unionName } from './unionTags.ts';

const coats = new Map<string, Sigil>();
const hulls = new Map<string, Sigil>();
const passengers = new Map<string, Sigil>();
let own: Sigil | undefined;
let ship: Sigil | undefined;
const wearer = (name: string, tag = '') => unionName(name.replace(/^(?:\[AI\]|AI)\s+/u, ''), tag);
export function updateUniforms(view?: UnionView) {
  coats.clear();
  hulls.clear();
  passengers.clear();
  own = ship = undefined;
  if (!view) return;
  const marks = new Map(view.directory.map((row) => [row.tag, row.sigil]));
  const seen = new Set<string>();
  for (const person of view.people) {
    const mark = marks.get(person.tag);
    const outfit = person.equipped?.includes('outfit') ? mark : undefined;
    const hull = person.equipped?.includes('insignia') ? mark : undefined;
    if (person.id === view.me.id) {
      own = outfit;
      ship = hull;
    }
    if (outfit && person.aboard) passengers.set(person.id, outfit);
    const known = wearer(person.name, person.tag);
    if (seen.has(known)) {
      coats.delete(known);
      hulls.delete(known);
    } else {
      if (outfit) coats.set(known, outfit);
      if (hull) hulls.set(known, hull);
      seen.add(known);
    }
  }
}
/** The coat of the commander `name` in the Union `tag`: a callsign alone may be a stranger's. Unnamed, the player's. */
export function coatFor(name?: string, tag?: string) {
  return name === undefined ? own : coats.get(wearer(name, tag));
}
/** On a Union's deck everyone is known by their handle, so two of one callsign keep their own coats. */
export function passengerCoat(id: string) {
  return passengers.get(id);
}
export function hullFor(name?: string, tag?: string) {
  return name === undefined ? ship : hulls.get(wearer(name, tag));
}
type Ink = Pick<OffscreenCanvasRenderingContext2D, 'fillStyle' | 'fillRect' | 'save' | 'restore'>;
export function patch(ctx: Ink, mark: Sigil, x: number, y: number, size: number) {
  const colors = sigilColors(mark);
  const grid = sigilGrid(mark);
  ctx.save();
  for (let j = 0; j < size; j++) {
    const row = grid[Math.floor(((j + 0.5) * 19) / size)]!;
    let first = 0;
    while (first < size) {
      const color = row[Math.floor(((first + 0.5) * 19) / size)]!;
      let end = first + 1;
      while (end < size && row[Math.floor(((end + 0.5) * 19) / size)] === color) end++;
      if (color !== '0') {
        ctx.fillStyle = colors[Number(color)]!;
        ctx.fillRect(x + first, y + j, end - first, 1);
      }
      first = end;
    }
  }
  ctx.restore();
}
