// The game's planets for the survey's build, with only the worlds it goes to left on the sheet. Each stays where the
// chart's shader looks for it (`client/src/gpu/conquestWorlds.ts`), so the rest are blanked and not moved.
import { inflateSync } from 'node:zlib';
import { pngOf } from './sheets.ts';

const wide = 3072,
  high = 2176,
  per = 3,
  stride = wide * per,
  tile = { w: 512, h: 256 },
  across = 6,
  /** The first row of the lamps, and the first past them. */
  lamps = 1536,
  shared = 2048;

/** PNG's fourth filter: whichever of the three pixels before this one is nearest to their plane. */
function paeth(left: number, up: number, corner: number) {
  const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
  return a <= b && a <= c ? left : b <= c ? up : corner;
}
function read(file: Buffer): Buffer {
  const [w, h, form] = [file.readUInt32BE(16), file.readUInt32BE(20), file.toString('hex', 24, 29)];
  if (w !== wide || h !== high || form !== '0802000000') throw new Error('The planets are not on the sheet they were');
  const parts: Buffer[] = [];
  for (let at = 8; at < file.length; at += file.readUInt32BE(at) + 12)
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT')
      parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
  const raw = inflateSync(Buffer.concat(parts)),
    out = Buffer.alloc(stride * high);
  for (let y = 0; y < high; y++) {
    const kind = raw[y * (stride + 1)]!;
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i,
        left = i >= per ? out[at - per]! : 0,
        up = y ? out[at - stride]! : 0,
        corner = y && i >= per ? out[at - stride - per]! : 0,
        guess = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][kind];
      if (guess === undefined) throw new Error(`The planets have a row filtered by ${kind}`);
      out[at] = raw[y * (stride + 1) + 1 + i]! + guess;
    }
  }
  return out;
}

/** The sheet with only the worlds in `kept` on it, by their place in the campaign. */
export function planets(file: Buffer, kept: readonly number[]): Buffer {
  const all = read(file);
  for (let y = 0; y < shared; y++)
    for (let i = 0; i < stride; i++) {
      const x = Math.floor(i / per),
        lit = y >= lamps,
        cell = Math.floor((lit ? y - lamps : y) / tile.h) * across + Math.floor(x / tile.w);
      // A world's lamps are one color of a tile that three worlds share.
      if (!kept.includes(lit ? cell * per + (i % per) : cell)) all[y * stride + i] = 0;
    }
  const rows = Buffer.alloc((stride + 1) * high);
  for (let y = 0; y < high; y++) {
    rows[y * (stride + 1)] = 4;
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i,
        left = i >= per ? all[at - per]! : 0,
        up = y ? all[at - stride]! : 0,
        corner = y && i >= per ? all[at - stride - per]! : 0;
      rows[y * (stride + 1) + 1 + i] = all[at]! - paeth(left, up, corner);
    }
  }
  return pngOf(wide, high, 2, rows);
}
