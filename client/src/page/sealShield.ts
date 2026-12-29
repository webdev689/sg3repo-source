// A title's seal: a pixel art shield with an emblem of its own (`sealArt.ts`), gold on the title's cloth once it is
// earned and gunmetal before, drawn into canvases as the menus' other pixel art is (`evenPixels.ts`).
import { type Title, titleOf } from '../../../shared/crew/titles.ts';
import { showEven } from './evenPixels.ts';
import { INSIDE, PLATE, SEALS } from './sealArt.ts';

type Colors = Readonly<Record<string, string>>;
/** The banner glyphs' own gold and steel (`pause/glyphs`), each a shade deeper at its dark end. */
const GOLD: Colors = {
  ...{ k: '#060a14', 1: '#5a4630', 2: '#a47d4c', 3: '#f5c580', 4: '#fbe7be', 5: '#fff7de' },
  ...{ a: '#3f5264', b: '#7f93a7', c: '#c8d4dc', d: '#edf5fa' },
};
/** One not earned: the same drawing, unlit. */
const GUNMETAL: Colors = {
  ...{ k: '#060a14', 1: '#2b323b', 2: '#4b545f', 3: '#737e8a', 4: '#98a3ae', 5: '#b4bec8' },
  ...{ a: '#2c3640', b: '#4f5b67', c: '#7b8793', d: '#a3aeb9' },
  ...{ w: '#12181f', x: '#1c242d', y: '#262f39', z: '#333e49', g: '#86919c', h: '#b4bec8' },
};

const parts = (color: string) => [1, 3, 5].map((from) => parseInt(color.slice(from, from + 2), 16));
/** `share` of the first color, and the rest of the second. */
const mix = (color: string, other: string, share: number) => {
  const under = parts(other);
  return parts(color).map((part, index) => Math.round(part * share + under[index]! * (1 - share)));
};
function colorsOf({ field, ink }: Title, earned: boolean) {
  const colors: Record<string, readonly number[]> = {};
  for (const [key, color] of Object.entries(earned ? GOLD : GUNMETAL)) colors[key] = parts(color);
  if (!earned) return colors;
  return {
    ...colors,
    ...{ w: mix(field, '#04070d', 0.42), x: mix(field, '#04070d', 0.78), y: mix(field, ink, 0.94) },
    ...{ z: mix(field, ink, 0.76), g: parts(ink), h: mix(ink, '#ffffff', 0.5) },
  };
}

/** A title's seal, a pixel after a pixel, four bytes each. */
export function sealPixels(title: Title, earned: boolean): ImageData['data'] {
  const [width, height] = SEAL;
  const colors = colorsOf(title, earned);
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [y, row] of PLATE.entries())
    for (const [x, drawn] of [...row].entries()) {
      const pixel = drawn === '.' ? SEALS[title.id]?.[y - INSIDE.top]?.[x - INSIDE.left] : drawn;
      const color = colors[pixel ?? ' '];
      if (color) data.set([...color, 255], (y * width + x) * 4);
    }
  return data;
}
export const SEAL = [40, 48] as const;

/** Where a title's seal goes, for `showSeals` to draw. */
export const sealShield = ({ id }: Title, earned: boolean) =>
  `<canvas data-shield="${id}"${earned ? ' data-earned' : ''} aria-hidden="true"></canvas>`;

const drawn = new Map<string, OffscreenCanvas>();
function pictureOf(title: Title, earned: boolean): OffscreenCanvas {
  const key = `${title.id} ${earned}`;
  const kept = drawn.get(key);
  if (kept) return kept;
  const picture = new OffscreenCanvas(...SEAL);
  picture.getContext('2d')!.putImageData(new ImageData(sealPixels(title, earned), ...SEAL), 0, 0);
  drawn.set(key, picture);
  return picture;
}

/** Draws every seal in `panel`. */
export function showSeals(panel: ParentNode): void {
  for (const canvas of panel.querySelectorAll<HTMLCanvasElement>('canvas[data-shield]')) {
    const title = titleOf(Number(canvas.dataset['shield']));
    if (title) showEven(canvas, pictureOf(title, canvas.dataset['earned'] !== undefined));
  }
}
