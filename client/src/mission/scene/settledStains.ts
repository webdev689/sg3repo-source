// The stains on uneven ground that have settled. Each is cut to the ground once and kept by the renderer, which lets go
// of nothing while a mission lasts: so they share a number of places there, and the one drawn longest ago gives its
// place up.
import { field, g, run } from './frame.ts';

interface Settled {
  /** Which of the renderer's places it has. */
  readonly place: number;
  /** All it was last cut from, and which cut of them all that was. */
  from: readonly unknown[];
  cut: number;
  /** The run's time as it was last drawn. */
  drawn: number;
}
/** More than lie in view after a long fight. */
const PLACES = 256;
/** The stains of each ground, by what each is called, the one drawn longest ago first. A ground that nothing else
 *  holds goes, and its stains with it. */
const grounds = new WeakMap<object, Map<unknown, Settled>>();
/** Stands for the ground of a run that is on no mission's own. */
const yard = {};
let cuts = 0;

function taken(settled: Map<unknown, Settled>): Settled {
  const [oldest] = settled;
  // The frame being built still needs what it has drawn.
  if (!oldest || settled.size < PLACES || oldest[1].drawn === run.t)
    return { place: settled.size, from: [], cut: 0, drawn: NaN };
  settled.delete(oldest[0]);
  return { ...oldest[1], from: [], drawn: NaN };
}

/** Draws the stain called `name` on the field's ground, which `draw` cuts again only once something in `from` is
 *  another. */
export function settle(name: unknown, from: readonly unknown[], draw: () => void) {
  const ground = field ?? yard;
  const settled = grounds.get(ground) ?? new Map<unknown, Settled>();
  grounds.set(ground, settled);
  const own = settled.get(name) ?? taken(settled);
  const same = from.length === own.from.length && from.every((part, i) => part === own.from[i]);
  // Two of one name in a frame cannot share a place.
  if (!same && own.drawn === run.t) return draw();
  if (!same) [own.from, own.cut] = [from, ++cuts];
  own.drawn = run.t;
  settled.delete(name);
  settled.set(name, own);
  // The places are the same on every ground. No two cuts have a number in common, so none shows another's stain.
  g.cache('stain' + own.place, draw, String(own.cut), 'visible');
}
