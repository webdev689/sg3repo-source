// The one paint sheet every vehicle wears: the Panther v13's own, with a white corner and the Meerkat's stencils added
// where it is empty.
import { artPicture } from '../fetch.ts';
import type { Picture } from '../render/g.ts';
import { rgba } from './kit.ts';
import { stencils } from './meerkatGauge.ts';

/** The workshop's seven rows of five for each stencilled letter, two hexadecimal digits a row. */
const letters: Readonly<Record<string, string>> = {
  '0': '0e13151519110e',
  '7': '1f010204080808',
  A: '0e11111f111111',
  E: '1f10101e10101f',
  K: '11121418141211',
  M: '111b1515111111',
  R: '1e11111e141211',
  T: '1f040404040404',
};

function stencil(ctx: OffscreenCanvasRenderingContext2D, word: string, left: number, top: number, wide: number) {
  ctx.fillStyle = '#d1c6a7';
  for (const [i, letter] of [...word].entries()) {
    const x = left + i * 18;
    for (let row = 0; row < 7; row++) {
      const bits = parseInt(letters[letter]!.slice(row * 2, row * 2 + 2), 16);
      for (let k = 0; k < 5; k++) if ((bits >> (4 - k)) & 1) ctx.fillRect(x + k * 3, top + row * 3, 3, 3);
    }
    // The bridge that holds a closed letter's middle in its plate.
    if ('0RA'.includes(letter)) ctx.clearRect(x + 7, top, 1, 21);
  }
  for (let i = 0; i < wide / 4; i++)
    ctx.clearRect(left + ((i * 317 + 1) % wide), top + ((i * 563 + 4) % 21), 1 + (i % 3), 1);
}

async function load(): Promise<Picture> {
  const image = await artPicture('mission/field/armour');
  const sheet = rgba(image.width, image.height);
  const ctx = sheet.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  image.close();
  finishArmour(ctx);
  return sheet;
}

/** Shared between the game and the offline survey's copy of the Panther workshop sheet. */
export function finishArmour(ctx: OffscreenCanvasRenderingContext2D) {
  // The untouched border texel lets the glazing share the body pass.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1, 1);
  for (const [word, [x, y, wide]] of Object.entries(stencils)) stencil(ctx, word, x, y, wide);
}

let sheet: Promise<Picture> | undefined;
/** The sheet, loaded once: every vehicle shares the one texture. A load that failed is tried again at the next ask. */
export const armour = () =>
  (sheet ??= load().catch((error: unknown) => {
    sheet = undefined;
    throw error;
  }));
