// The pictures on the briefing's squad step: the soldiers on the pads, the faces of the crew, and the ordnance's icons.
import type { Mustered } from '../../../shared/crew/muster.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { drawOrdnance } from './operationsDesk.ts';
import { drawStarfarer } from './starfarerArt.ts';

/** Draws the pictures `squad` holds now, of those `stood` on the pads and of the `crew`. */
export function squadPictures(squad: HTMLElement) {
  /** What each picture of a soldier shows: it is drawn again only once it would show another. */
  const drawn = new WeakMap<HTMLCanvasElement, string>();
  function draw(canvas: HTMLCanvasElement, person: Starfarer | null | undefined, how: 'body' | 'portrait') {
    if (!person) return;
    const { seed, faction, bionics, points } = person,
      shown = JSON.stringify([how, seed, faction, bionics, points]);
    if (drawn.get(canvas) === shown) return;
    drawn.set(canvas, shown);
    void drawStarfarer(canvas, person, how).catch(() => (canvas.hidden = true));
  }
  const all = (which: string) => squad.querySelectorAll<HTMLCanvasElement>(which);
  return (stood: readonly ({ readonly record: Starfarer | null } | undefined)[], crew: readonly Mustered[]) => {
    for (const icon of all('canvas[data-icon]')) drawOrdnance(icon);
    for (const canvas of all('[data-body]')) draw(canvas, stood[Number(canvas.dataset['body'])]?.record, 'body');
    for (const canvas of all('[data-face]'))
      draw(canvas, crew.find(({ person }) => person.id === canvas.dataset['face'])?.person, 'portrait');
  };
}
