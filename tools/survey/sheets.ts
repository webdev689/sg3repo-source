// The creatures of the mission prototype, for the survey's build: the game's own cels of a husk and a skitterling,
// read by the game's own reader and packed into one PNG each, as the whole banks hold every body the campaign varies.
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { LatticeBank, type Resident, type Source } from '../../client/src/mission/hostiles/lattice.ts';
import type { Anim } from '../../client/src/mission/hostiles/anim.ts';
import type { Sheet } from './messages.ts';

type Table = {
  pages: Record<string, { w: number; h: number; n: number; anims: Record<string, Anim> }>;
  variants: Record<string, Source[]>;
};
const cols = 24,
  variants = 2,
  actions = ['idle', 'walk', 'attack', 'death'];

/** The two browser types the reader draws into, as plain memory. */
class Pixels {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }
}
class Surface extends Pixels {
  getContext() {
    return { canvas: this, putImageData: ({ data }: Pixels) => this.data.set(data) };
  }
}

/** A PNG of eight bits a sample, from its rows as they are filtered. */
export function pngOf(width: number, height: number, color: 2 | 6, rows: Buffer): Buffer {
  const chunk = (kind: string, body: Buffer) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(kind, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, color, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function png(width: number, height: number, rgba: Uint8Array): Buffer {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rows.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return pngOf(width, height, 6, rows);
}

export function sheet(kind: Resident, bank: Buffer, table: Table): Sheet {
  Object.assign(globalThis, { ImageData: Pixels, OffscreenCanvas: Surface });
  const page = table.pages[kind]!,
    raw = new Uint8Array(inflateSync(bank)),
    reader = new LatticeBank(kind, page, table.variants[kind]!, raw.buffer),
    cels: Uint8ClampedArray[] = [],
    clips: Sheet['clips'] = [];
  for (let id = 0; id < variants; id++) {
    const own: Record<string, Anim> = {};
    for (const action of actions)
      for (let dir = 0; dir < 8; dir++) {
        const anim = page.anims[`${id}_${action}_${dir}`];
        if (!anim) continue;
        own[`${action}_${dir}`] = { ...anim, base: cels.length };
        for (let i = 0; i < anim.count; i++) {
          const cel = reader.frame(action, ((i + 0.5) / anim.count) * anim.duration, id, dir) as unknown as Surface;
          cels.push(cel.data.slice());
        }
      }
    clips.push(own);
  }
  const { w, h } = page,
    rows = Math.ceil(cels.length / cols),
    all = new Uint8Array(w * cols * h * rows * 4);
  cels.forEach((cel, i) => {
    const [left, top] = [(i % cols) * w, Math.floor(i / cols) * h];
    for (let y = 0; y < h; y++) all.set(cel.subarray(y * w * 4, (y + 1) * w * 4), ((top + y) * w * cols + left) * 4);
  });
  return { png: png(w * cols, h * rows, all).toString('base64'), w, h, cols, clips };
}
