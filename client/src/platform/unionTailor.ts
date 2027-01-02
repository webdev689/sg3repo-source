// The Union's coat on the crew's figure in the pages, in the same rows and colours as on the commander's rig. The
// figure keeps its own outline, neck, hands and bare arms. Its faction's cloth gives only the folds of the trousers.
import type { Sigil } from '../../../shared/union/types.ts';
import { colour } from './cloth.ts';
import { unionCoat } from './unionCoat.ts';

const { abs, max, min, sqrt } = Math;
/** The figure's spine, the garment row its first pixels lie on, and the rows where its parts begin. */
const spine = 26,
  collar = 23,
  elbow = 36,
  wrist = 44,
  knee = 55,
  boot = 63;

/** Rounds the cloth over the body, lit from above left. `reach` is 1 at the outline. */
const rounded = (reach: number) => (reach > 0.9 ? 2.25 : reach > 0.79 ? 1.45 : reach > 0.6 ? 0.64 : 0);

/** Dress `image`, the figure from the collar down. `bare` marks the pixels of its skin. */
export function tailor({ width, height, data }: ImageData, mark: Sigil, bare: Uint8Array) {
  const coat = unionCoat(mark);
  const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const skirt = (x: number, y: number) => {
    const across = abs(x),
      half = y < 48 ? 7.5 : 7.42 + 0.15 * (y - 41);
    // The skirts part over the legs, wider towards the hem.
    const open = 0.32 + (y - 42) * 0.17;
    if (y < 42 || y > coat.hem || across > half || across < open) return;
    const tone = 3.9 - rounded(across / (half + 0.7)) - x * 0.1;
    if (across < open + 1 || y === coat.hem - 1) return colour(coat.lining, tone - 1.35);
    const fold = (across === 4 ? -1.04 : x === -3 ? 0.68 : 0) - (y === 42 ? 0.75 : y === coat.hem ? 1.4 : 0);
    return coat.jacket(x, y, true, tone, fold);
  };
  const arm = (x: number, y: number) => {
    const side = x < 0 ? -1 : 1,
      across = max(-1, min(1, (x - side * 10.4) / 3.2));
    const tone = 4.6 - 5 * (1 - sqrt(1 - across * across)) - 1.3 * across;
    if (y < elbow) {
      const row = Math.round((y - 25) * 0.8);
      const crease = row === 5 && across > 0 ? -1.08 : row === 6 && across > 0 ? 0.8 : 0;
      return coat.sleeve(side, row, across, tone + crease + (row < 2 ? 0.8 : 0));
    }
    return coat.forearm(side, Math.round((y - elbow) * 1.5), across, tone);
  };
  // A Crimson's sleeves end above the elbow.
  let skin = 0;
  const from = (elbow - collar) * width;
  for (let index = from; index < (wrist - collar) * width; index++) skin += bare[index]!;
  const sleeved = skin > 20 ? elbow : wrist;
  /** What stays as it is: the neck, the gloves and a bare arm below the cape. */
  const own = (x: number, y: number, index: number) => {
    if (abs(x) < 8) return y < 27 && abs(x) < 5 && bare[index];
    return y < 48 && (y >= sleeved || (sleeved === elbow && y > 30 && bare[index]));
  };
  pixels.forEach((ink, index) => {
    const x = (index % width) - spine,
      y = Math.floor(index / width) + collar;
    const sewn = skirt(x, y);
    if (sewn) pixels[index] = sewn;
    if (sewn || !ink || own(x, y, index)) return;
    // The commander's metal shoulder boards stay on the slope of the smaller figure's shoulders.
    if (y === 25 && abs(x) >= 5 && abs(x) <= 9) {
      pixels[index] = colour(coat.boards, 5.6 - x * 0.1 - (abs(x) === 7 ? 1.5 : 0));
    } else if (abs(x) < 8 && y < 42) {
      const tone = 4.5 - rounded(abs(x) / 9) - x * 0.1 + (y < 30 ? 0.48 : 0) - (abs(x) === 7 && y > 30 ? 1 : 0);
      pixels[index] = coat.jacket(x, y, true, tone, 0);
    } else if (abs(x) > 7 && y < sleeved) pixels[index] = arm(x, y);
    else {
      const light = ((ink & 255) + 2 * ((ink >> 8) & 255) + ((ink >> 16) & 255)) / 72;
      const tone = min(4.6, light);
      const out = (abs(x) - 5.2) / 3.6;
      pixels[index] =
        y < boot
          ? coat.trousers(Math.sign(x), y < knee ? y - 43 : y - knee, out * Math.sign(x), out, 1, y >= knee, tone)
          : colour(coat.boots, tone);
    }
  });
}
