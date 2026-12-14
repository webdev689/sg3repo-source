// The ship's paint as the shader takes it, and its sprites laid on the view. A channel is found on the ramp it was
// drawn on and given the same step of the ramp chosen for it, so the forge's shading carries over to any colours.
import type { Palette } from '../forge/palette.ts';
import { rampOf } from '../forge/palette.ts';
import type { Channel, SheetCell } from '../forge/ships.ts';
import type { Paint } from '../platform/testspace.ts';
import { FARTHEST } from './flat.ts';
import type { Small } from './spaceDraw.ts';
import { CHANNELS, PAINT_FLOATS } from './spaceShader.ts';

/** The paint as drawn: each channel on its own ramp, no pattern. */
export const asDrawn = (channels: readonly Channel[]): Paint => ({
  ramps: Object.fromEntries(channels.map((channel) => [channel.name, channel.ramp])),
  pattern: null,
});

/** The uniform for `paint` on a ship whose `channels` and `patterns` are as the forge drew them, in a view `small`,
 *  its sheets' depth counted as `depth`. A ramp the palette lacks is taken as drawn. */
export function packPaint(
  palette: Palette,
  channels: readonly Channel[],
  patterns: readonly string[],
  paint: Paint,
  small: Small,
  depth: { readonly base: number; readonly scale: number },
): Float32Array {
  const values = new Float32Array(PAINT_FLOATS);
  const pattern = paint.pattern === null ? -1 : patterns.indexOf(paint.pattern);
  values.set([small.width, small.height, pattern, 0, depth.base, depth.scale, FARTHEST, 0], 0);
  channels.slice(0, CHANNELS).forEach((channel, index) => {
    values[8 + index] = channel.step;
    const chosen = paint.ramps[channel.name] ?? channel.ramp;
    const [drawn, painted] = [rampOf(palette, channel.ramp), palette.get(chosen) ?? rampOf(palette, channel.ramp)];
    for (let step = 0; step < 16; step++) {
      values.set([...(drawn[step] ?? [0, 0, 0]), 1], 12 + (index * 16 + step) * 4);
      values.set([...(painted[step] ?? [0, 0, 0]), 1], 12 + 64 * 4 + (index * 16 + step) * 4);
    }
  });
  return values;
}

/** Adds a sprite of `cell` to `sprites`: the frame's middle lands on (`x`, `y`) of the view, `depth` metres along the
 *  look, drawn `scale` view pixels a texel; `painted` takes the ship's paint. */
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
  const corner = [Math.round(x + offsetX * scale), Math.round(y + offsetY * scale)];
  sprites.push(corner[0] ?? 0, corner[1] ?? 0, depth, painted ? 1 : 0, sourceX, sourceY, scale, page, width, height);
}

/** The scale a thing drawn `pxPerM` pixels a metre shows at, where the view spans `spans` pixels a metre: a whole
 *  number of view pixels a texel, or a whole share of one, so its texels stay square and even. */
export function crispScale(spans: number, pxPerM: number): number {
  const scale = spans / pxPerM;
  return scale >= 1 ? Math.round(scale) : 1 / Math.max(1, Math.round(1 / scale));
}
