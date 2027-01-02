// The Watch has its own public IDs. An account name, a badge number or a pilot's displayed name is never an ID.
export { validPilot as isPilotId } from '../../../shared/commanders.ts';

// One 16-unit stamp for the walking HUD and menu type. The stepped headset, split optics and single
// amber aerial stay legible on a dark plate as well as against bright terrain.
type Rect = readonly [x: number, y: number, width: number, height: number];
const stamp: readonly [string, readonly Rect[]][] = [
  [
    '#061421',
    [
      [6, 0, 4, 5],
      [3, 3, 10, 12],
      [1, 5, 14, 8],
      [0, 7, 16, 5],
      [5, 14, 6, 2],
    ],
  ],
  ['#ffca79', [[7, 0, 2, 2]]],
  [
    '#5a929c',
    [
      [7, 2, 2, 2],
      [2, 6, 12, 6],
      [4, 11, 8, 3],
      [6, 14, 4, 1],
    ],
  ],
  [
    '#93e2dc',
    [
      [4, 4, 8, 1],
      [3, 5, 10, 6],
      [1, 8, 1, 3],
      [14, 8, 1, 3],
      [4, 11, 8, 2],
    ],
  ],
  [
    '#e1fff6',
    [
      [4, 4, 5, 1],
      [3, 5, 1, 2],
    ],
  ],
  [
    '#0c2939',
    [
      [4, 7, 8, 4],
      [5, 6, 6, 1],
      [6, 12, 4, 1],
    ],
  ],
  [
    '#89fff1',
    [
      [5, 8, 2, 2],
      [9, 8, 2, 2],
    ],
  ],
];

export function drawPilotGlyph(
  ctx: Pick<OffscreenCanvasRenderingContext2D, 'fillStyle' | 'fillRect'>,
  x: number,
  y: number,
  size: number,
) {
  const was = ctx.fillStyle;
  const unit = size / 16;
  for (const [ink, boxes] of stamp) {
    ctx.fillStyle = ink;
    for (const [left, top, w, h] of boxes) {
      const start = Math.round(left * unit),
        upper = Math.round(top * unit);
      ctx.fillRect(
        x + start,
        y + upper,
        Math.max(1, Math.round((left + w) * unit) - start),
        Math.max(1, Math.round((top + h) * unit) - upper),
      );
    }
  }
  ctx.fillStyle = was;
}

const insignia = stamp
  .map(
    ([ink, boxes]) =>
      `<path fill="${ink}" d="${boxes.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h-${w}Z`).join('')}"/>`,
  )
  .join('');
/** The glyph in words, for a label that is read in place of the name beside it. */
export const pilotWords = 'AI commander';
const glyph = `<svg class="sgCore" role="img" aria-label="${pilotWords}" viewBox="0 0 16 16" shape-rendering="crispEdges">${insignia}</svg>`;

/** Call with already escaped text, as with the rest of the surrounding label. */
export function pilotName(escapedName: string): string {
  return `<sg-pilot><sg-call>${escapedName}</sg-call>${glyph}</sg-pilot>`;
}

export const pilotStyle = `
sg-pilot{display:inline-flex;max-width:100%;vertical-align:baseline;align-items:flex-start;gap:.13em;line-height:inherit;min-width:0}
sg-pilot>sg-call{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
sg-pilot>svg.sgCore{display:block;flex:none;width:clamp(11px,.72em,19px);height:clamp(11px,.72em,19px);margin:0;pointer-events:none}
`;
