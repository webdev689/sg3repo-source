// Each item has one drawing. The page takes it whole and the watch takes a smaller cut from its centre.
import { mastiffs } from '../../../shared/crew/hangar.ts';
import {
  accent,
  black,
  dark,
  iron,
  steel,
  rim,
  light,
  white,
  blaze,
  flame,
  lens,
  engrave,
  EMBLEM_HEIGHT,
  EMBLEM_WIDTH,
  type Plate,
} from './ordnancePlate.ts';
import { boost, crate, flamer, gatling, lobber, pack } from './ordnanceGear.ts';
import { mastiff, meerkat, panther } from './ordnanceMotors.ts';
import { artillery, barrage, beam, kinetic, railcannon, strafe } from './ordnanceStrikes.ts';

export { EMBLEM_HEIGHT, EMBLEM_WIDTH } from './ordnancePlate.ts';

const designs: Readonly<Record<string, (pen: Plate) => void>> = {
  gatling,
  boost,
  flamethrower: flamer,
  lobber,
  pack,
  panther: (pen) => panther(pen, false),
  pantherSupply: (pen) => panther(pen, true),
  meerkatAuto: (pen) => meerkat(pen, 'auto'),
  meerkatCannon: (pen) => meerkat(pen, 'cannon'),
  meerkatLauncher: (pen) => meerkat(pen, 'launcher'),
  ...Object.fromEntries(mastiffs.map(({ id, arms }) => [id, (pen: Plate) => mastiff(pen, arms)])),
  supply: crate,
  artillery,
  strafe,
  beam,
  barrage: (pen) => barrage(pen, false),
  walking: (pen) => barrage(pen, true),
  railcannon,
  strike: kinetic,
};

interface Span {
  x: number;
  y: number;
  width: number;
  height: number;
  colour: string;
}
const cache = {
  full: new Map<string, readonly Span[]>(),
  small: new Map<string, readonly Span[]>(),
};

function runs(width: number, height: number, ink: (x: number, y: number) => string) {
  const spans: Span[] = [];
  // Merge runs of the same length on successive rows, then paint like materials together.
  const above = new Map<number, Span>();
  for (let y = 0; y < height; y++) {
    let start = 0,
      colour = '';
    for (let x = 0; x <= width; x++) {
      const next = x === width ? '' : ink(x, y);
      if (next === colour) continue;
      if (colour) {
        const length = x - start;
        const last = above.get(start);
        if (last?.colour === colour && last.width === length && last.y + last.height === y) last.height++;
        else {
          const span = { x: start, y, width: length, height: 1, colour };
          above.set(start, span);
          spans.push(span);
        }
      }
      start = x;
      colour = next;
    }
  }
  spans.sort((a, b) => (a.colour === b.colour ? 0 : a.colour < b.colour ? -1 : 1));
  return spans;
}

const priority = new Map([
  [black, 0],
  [dark, 1],
  [iron, 2],
  [steel, 4],
  [rim, 5],
  [light, 6],
  [lens, 6],
  [blaze, 6],
  [flame, 7],
  [white, 7],
  [accent, 8],
]);

// Keep just the requested runs. The mission worker never draws or retains the full-size page artwork.
export function emblemOf(id: string, size: keyof typeof cache) {
  const known = cache[size].get(id);
  if (known) return known;
  if (!Object.hasOwn(designs, id)) return;
  const pen = engrave();
  designs[id]!(pen);
  const spans = cut(pen, size);
  cache[size].set(id, spans);
  return spans;
}

function cut(pen: Plate, size: keyof typeof cache) {
  const read = (x: number, y: number) => pen.dots[y * EMBLEM_WIDTH + x] ?? '';
  if (size === 'full')
    return runs(EMBLEM_WIDTH, EMBLEM_HEIGHT, (x, y) => {
      const pixel = read(x, y);
      if (pixel) return pixel;
      return read(x - 1, y) || read(x + 1, y) || read(x, y + 1) || read(x, y - 1) ? black : '';
    });
  // Read the inner 48 x 42 at one sample per three cells. A fine accent stripe survives even if it
  // runs between centres. Let a third-covered edge through for thin tracers and the tips of barrels.
  return runs(16, 14, (x, y) => {
    const hint = pen.hints.get(y * 16 + x);
    if (hint !== undefined) return hint;
    const left = x * 3 + 3,
      top = y * 3 + 3;
    const centre = read(left + 1, top + 1);
    let best = '',
      score = 0,
      count = 0;
    for (let j = top; j < top + 3; j++)
      for (let i = left; i < left + 3; i++) {
        const ink = read(i, j);
        if (!ink || ink === black) continue;
        count++;
        const value = (priority.get(ink) ?? 4) + (ink === centre ? 2 : 0);
        if (value > score) {
          best = ink;
          score = value;
        }
      }
    return count >= 3 || (centre && centre !== black) ? best : '';
  });
}

/** Draws into a cleared 54 by 48 badge on the page. */
export function drawOrdnanceEmblem(
  ctx: Pick<OffscreenCanvasRenderingContext2D, 'fillStyle' | 'fillRect'>,
  id: string,
  tint: string,
): boolean {
  const emblem = emblemOf(id, 'full');
  if (!emblem) return false;
  let previous = '';
  for (const { x, y, width, height, colour } of emblem) {
    if (previous !== colour) ctx.fillStyle = colour === accent ? tint : colour;
    previous = colour;
    ctx.fillRect(x, y, width, height);
  }
  return true;
}
