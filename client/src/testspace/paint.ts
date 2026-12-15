// The ship's paint as the shader takes it, and its sprites laid on the view. A channel is painted one of the named
// colours: a texel found at a step of the ramp it was drawn on takes the colour's ramp as many steps from the colour's
// own as it stood from the channel's, so the forge's shading carries over to any colour.
import type { Palette } from '../forge/palette.ts';
import { rampOf } from '../forge/palette.ts';
import type { Channel, SheetCell } from '../forge/ships.ts';
import type { Paint } from '../platform/testspace.ts';
import { FARTHEST } from './flat.ts';
import type { Small } from './spaceDraw.ts';
import { CHANNELS, PAINT_FLOATS } from './spaceShader.ts';

/** The colours a channel can be painted, by the names the panel shows: each a ramp of the palette and the step of
 *  it that reads as that colour. */
export const COLOURS: Readonly<Record<string, { readonly ramp: string; readonly step: number }>> = {
  White: { ramp: 'ceramic', step: 14 },
  Cream: { ramp: 'sand', step: 13 },
  Grey: { ramp: 'void', step: 9 },
  Black: { ramp: 'void', step: 3 },
  Red: { ramp: 'ember', step: 8 },
  Orange: { ramp: 'signal', step: 8 },
  Gold: { ramp: 'hazard', step: 11 },
  Green: { ramp: 'olive', step: 8 },
  Blue: { ramp: 'indigo', step: 7 },
  Cyan: { ramp: 'photon', step: 11 },
  Tan: { ramp: 'sand', step: 10 },
  Brown: { ramp: 'umber', step: 7 },
};

/** The paint as drawn: each channel the colour it was drawn, where one is; one that is none stays as drawn. */
export const asDrawn = (channels: readonly Channel[]): Paint => ({
  colours: Object.fromEntries(
    channels.flatMap((channel) => {
      const named = Object.entries(COLOURS).find(
        ([, { ramp, step }]) => ramp === channel.ramp && step === channel.step,
      );
      return named ? [[channel.name, named[0]]] : [];
    }),
  ),
});

/** The uniform for `paint` on a ship whose `channels` are as the forge drew them, in a view `small`, its sheets'
 *  depth counted as `depth`. A channel with no colour, or one not named in `COLOURS`, stays as drawn. */
export function packPaint(
  palette: Palette,
  channels: readonly Channel[],
  paint: Paint,
  small: Small,
  depth: { readonly base: number; readonly scale: number },
): Float32Array {
  const values = new Float32Array(PAINT_FLOATS);
  values.set([small.width, small.height, 0, 0, depth.base, depth.scale, FARTHEST, 0], 0);
  channels.slice(0, CHANNELS).forEach((channel, index) => {
    const named = paint.colours[channel.name] ?? '';
    const colour = Object.hasOwn(COLOURS, named) ? (COLOURS[named] ?? channel) : channel;
    const [drawn, painted] = [rampOf(palette, channel.ramp), rampOf(palette, colour.ramp)];
    for (let step = 0; step < 16; step++) {
      const shifted = Math.max(0, Math.min(15, step - channel.step + colour.step));
      values.set([...(drawn[step] ?? [0, 0, 0]), 1], 8 + (index * 16 + step) * 4);
      values.set([...(painted[shifted] ?? [0, 0, 0]), 1], 8 + 64 * 4 + (index * 16 + step) * 4);
    }
  });
  return values;
}

/** Adds a sprite of `cell` to `sprites`: the frame's middle lands on the whole pixel nearest (`x`, `y`) of the view,
 *  `depth` metres along the look, drawn `scale` view pixels a texel; `painted` takes the ship's paint. Its corner stays
 *  off the middle in texels, so the layers of one frame, laid on one middle, keep to one grid at any scale. */
export function addSprite(
  sprites: number[],
  cell: SheetCell,
  x: number,
  y: number,
  depth: number,
  scale: number,
  painted: boolean,
): void {
  const [page, sourceX, sourceY, width, height, offsetX, offsetY] = cell;
  sprites.push(Math.round(x), Math.round(y), depth, painted ? 1 : 0, sourceX, sourceY, scale, page, width, height);
  sprites.push(offsetX, offsetY);
}

/** The scale a thing drawn `pxPerM` pixels a metre shows at, where the view spans `spans` pixels a metre: a whole
 *  number of view pixels a texel, or a whole share of one, so its texels stay square and even. */
export function crispScale(spans: number, pxPerM: number): number {
  const scale = spans / pxPerM;
  return scale >= 1 ? Math.round(scale) : 1 / Math.max(1, Math.round(1 / scale));
}
