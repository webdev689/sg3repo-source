// The rifle's counter: the shots left in its cell, two seven-bar digits lit on the glass at the back of its receiver.
// The forge leaves the glass dark and marks where it stands in each frame, so the one count the page keeps is the
// one shown, live, as the picture moves. The digits are laid on the glass as it is seen, its top the edge away from
// the stock, so they lean and narrow with it. Pure: laid as overlay bars in canvas pixels.
import type { Marks, Quad } from '../forge/looks.ts';
import type { Drawn } from './crosshair.ts';

/** The digits on the glass, in shares of it: the margin round them, the gap between them, a bar's thickness (of a
 *  digit's narrower side, as the glass seen narrow narrows its digits) and how far each bar stops short of a joint (of
 *  its own length). Calls. */
export const COUNTER = { margin: 0.18, gap: 0.12, thick: 0.24, short: 0.14 } as const;
/** The most two digits show. */
const MOST = 99;
const NO_CLIP = [0, 0, 0, 0] as const;

/** A digit's seven bars, each from and to in its own square (0 to 1 across, then down): top, top right, bottom right,
 *  bottom, bottom left, top left, middle. */
const BARS = [
  [0, 0, 1, 0],
  [1, 0, 1, 0.5],
  [1, 0.5, 1, 1],
  [0, 1, 1, 1],
  [0, 0.5, 0, 1],
  [0, 0, 0, 0.5],
  [0, 0.5, 1, 0.5],
] as const;
/** Which bars each digit lights, in `BARS`' order. */
const LIT = [
  '1111110',
  '0110000',
  '1101101',
  '1111001',
  '0110011',
  '1011011',
  '1011111',
  '1110000',
  '1111111',
  '1111011',
];

/** The point `across` and `down` (0 to 1) of the way over `quad`, its corners blended. */
export function onQuad(quad: Quad, across: number, down: number): [number, number] {
  const [topX, topY] = [quad[0] + (quad[2] - quad[0]) * across, quad[1] + (quad[3] - quad[1]) * across];
  const [footX, footY] = [quad[6] + (quad[4] - quad[6]) * across, quad[7] + (quad[5] - quad[7]) * across];
  return [topX + (footX - topX) * down, topY + (footY - topY) * down];
}

/** Which bars light for `count` shots left, held to what two digits show, tens then ones, a leading zero kept. */
export function digitBars(count: number): [string, string] {
  const shown = Math.min(MOST, Math.max(0, Math.floor(count)));
  return [LIT[Math.floor(shown / 10)] ?? '', LIT[shown % 10] ?? ''];
}

/** `count` as two seven-bar digits on the glass `quad` (canvas pixels), each lit bar in `colour`. */
export function counterMarks(quad: Quad, count: number, colour: readonly [number, number, number]): Drawn[] {
  const tall =
    (Math.hypot(quad[6] - quad[0], quad[7] - quad[1]) + Math.hypot(quad[4] - quad[2], quad[5] - quad[3])) / 2;
  const across =
    (Math.hypot(quad[2] - quad[0], quad[3] - quad[1]) + Math.hypot(quad[4] - quad[6], quad[5] - quad[7])) / 2;
  const { margin, gap, short, thick } = COUNTER;
  const wide = (1 - 2 * margin - gap) / 2;
  const width = Math.max(1, Math.min(across * wide, tall * (1 - 2 * margin)) * thick);
  const marks: Drawn[] = [];
  digitBars(count).forEach((lit, place) => {
    const left = margin + place * (wide + gap);
    BARS.forEach(([fromX, fromY, toX, toY], bar) => {
      if (lit[bar] !== '1') return;
      const along = (share: number) =>
        onQuad(
          quad,
          left + (fromX + (toX - fromX) * share) * wide,
          margin + (fromY + (toY - fromY) * share) * (1 - 2 * margin),
        );
      marks.push({
        kind: 'bar',
        from: along(short),
        to: along(1 - short),
        width,
        colour: [...colour, 1],
        soft: 0.5,
        clip: NO_CLIP,
      });
    });
  });
  return marks;
}

/** The counter for `frame` of a move marked `marks`, its glass carried from design pixels onto the canvas by
 *  `onCanvas`: nothing where the move marks no glass (an index rendered before the counter was) or hides it then. */
export function counterOn(
  marks: Marks,
  frame: number,
  onCanvas: (point: readonly number[]) => readonly [number, number],
  count: number,
  colour: readonly [number, number, number],
): Drawn[] {
  const glass = marks.counter?.[frame];
  if (!glass) return [];
  const corner = (first: number) => onCanvas(glass.slice(first, first + 2));
  return counterMarks([...corner(0), ...corner(2), ...corner(4), ...corner(6)], count, colour);
}
