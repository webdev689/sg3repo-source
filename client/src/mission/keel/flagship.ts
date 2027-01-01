// A fleet command ship uses the same off-screen pass and mip chain as the fitted Keel.
// The film carries colour on its faces, so a single white material passes that light through.
import { frigateColor } from '../../gpu/unionPaint.ts';
import { flagshipHull } from '../../gpu/capitalHulls.ts';
import { VERTEX_BYTES } from './frame.ts';
import type { Ship } from './renderer.ts';

const ready = new Map<number, Ship>();

/** From the fleet's 32-unit bow-to-stern span to the Keel's 16 metres, facing local -X.
 *  Do not write a fleet paint over the owner's current nameplate or exterior atlas. */
export function flagshipBuffer(faction: number, paint = -1): ArrayBuffer {
  const { faces } = flagshipHull(faction);
  const buffer = new ArrayBuffer(faces.length * 3 * VERTEX_BYTES);
  const places = new Float32Array(buffer);
  const sheet = new Uint16Array(buffer);
  const light = new Uint8Array(buffer);
  let offset = 0;
  for (const face of faces) {
    const rgb = Number.parseInt(frigateColor(face, paint).slice(1), 16);
    for (const [x, y, z] of [face.a, face.b, face.c]) {
      places[offset / 4] = -x / 2;
      places[offset / 4 + 1] = y / 2;
      places[offset / 4 + 2] = -z / 2;
      sheet[offset / 2 + 6] = 32768;
      sheet[offset / 2 + 7] = 32768;
      light[offset + 16] = rgb >> 16;
      light[offset + 17] = rgb >> 8;
      light[offset + 18] = rgb;
      light[offset + 19] = face.lit ? 255 : 0;
      offset += VERTEX_BYTES;
    }
  }
  return buffer;
}

export function flagship(faction: number, paint = -1): Ship {
  const key = faction + 4 * (paint + 1);
  const cached = ready.get(key);
  if (cached) return cached;
  const buffer = flagshipBuffer(faction, paint);
  const texture = new ImageData(16, 16);
  texture.data.fill(255);
  const ship: Ship = {
    ext: true,
    buffer,
    texture,
    paint: [1, 1, 1],
    atlas: { tiles: { white: { x: 2, y: 2, w: 12, h: 12 } } },
    groups: [
      {
        name: 'Foundry flagship',
        slot: 'fixed',
        tier: 0,
        zone: 'command',
        first: 0,
        count: buffer.byteLength / VERTEX_BYTES,
      },
    ],
  };
  ready.set(key, ship);
  return ship;
}
