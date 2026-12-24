// Native cells from Husk v3 and Skitterling v2. Keep the campaign's own clip numbers,
// foot anchors and contact times. Transparent parts of each 160 px cel take no storage.
import { latticeLook, latticePigment, type LatticeLook } from './appearance.ts';
import { indexAt, type Anim } from './anim.ts';
import { separate } from './sever.ts';
import type { G, Picture } from '../render/g.ts';
import { repainted } from '../render/repainted.ts';

export type Resident = 'skitter' | 'husk';
type Page = { w: number; h: number; n: number; anims: Record<string, Anim> };
export type Source = { seed: number; growthSeed?: number };
type Shape = { motion: number; offset: number; seed: number; growthSeed: number };
type Actor = {
  shape: Shape;
  look: LatticeLook | undefined;
  colors: Uint32Array;
  index: number;
  ctx: OffscreenCanvasRenderingContext2D;
  part?: { ctx: OffscreenCanvasRenderingContext2D; center: number; side: number };
};

// The wounds cache can see the same canvas both before and after a pose change.
const exposures = new WeakMap<Picture, number>();
export const exposure = (source: Picture) => exposures.get(source);
export function markExposure(source: Picture, index: number) {
  exposures.set(source, index);
}

function requireBank(ok: boolean): asserts ok {
  if (!ok) throw Error('Invalid Lattice pose bank');
}

/** Each actor owns one reusable surface. No per-frame readback or generation of new GPU textures. */
export class LatticeBank {
  private readonly kind: Resident;
  private readonly page: Page;
  private readonly shapes: Shape[] = [];
  private readonly originals: Shape[];
  private readonly bytes: Uint8Array;
  private readonly palette: Uint32Array;
  private readonly offsets: Uint32Array;
  private readonly fixed = new Map<number, Picture>();
  private readonly actors = new Map<number, Actor>();
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private split?: { image: ImageData; pixels: Uint32Array };
  private seed = 0;

  constructor(kind: Resident, page: Page, variants: Source[], raw: ArrayBuffer) {
    this.kind = kind;
    this.page = page;
    const bytes = (this.bytes = new Uint8Array(raw));
    const header = new DataView(raw);
    const word = (at: number) => header.getUint32(at, true);
    const count = kind === 'husk' ? 80 : 24;
    requireBank(
      bytes.length >= 16 &&
        word(0) === 0x3154414c &&
        bytes[4] === page.w &&
        bytes[5] === page.h &&
        bytes[6] === count &&
        page.n === variants.length,
    );
    const colors = word(8),
      frames = word(12);
    const start = 16 + count * 20;
    const data = start + 4 * (colors + frames + 1);
    requireBank(colors > 0 && colors <= 65536 && data <= bytes.length);
    this.palette = new Uint32Array(raw, start, colors);
    this.offsets = new Uint32Array(raw, start + 4 * colors, frames + 1);
    requireBank(this.offsets[0] === data && this.offsets[frames] === bytes.length);
    const ranges = variants.map((_, motion) => {
      const clips = Object.entries(page.anims)
        .filter(([k]) => k.startsWith(motion + '_'))
        .map(([, a]) => a);
      return { base: Math.min(...clips.map((a) => a.base)), length: clips.reduce((n, a) => n + a.count, 0) };
    });
    let next = 0;
    for (let i = 0; i < count; i++) {
      const p = 16 + 20 * i;
      const host = bytes[p]!,
        family = bytes[p + 1]!,
        motion = bytes[p + 2]!;
      const range = ranges[motion];
      requireBank(
        host * 8 + family === i && family < 8 && motion === (kind === 'husk' ? (host + family + 1) % 4 : host),
      );
      requireBank(range !== undefined && word(p + 12) === next && word(p + 16) === range.length);
      this.shapes.push({ motion, offset: next - range.base, seed: word(p + 4), growthSeed: word(p + 8) });
      next += range.length;
    }
    requireBank(next === frames);
    this.originals = variants.map(({ seed, growthSeed }, i) => {
      const original = this.shapes.find(
        (a) => a.motion === i && a.seed === seed && a.growthSeed === (growthSeed ?? seed),
      );
      if (!original) throw Error('Missing original Lattice pose');
      return original;
    });
    for (let i = 0; i < frames; i++) {
      const a = this.offsets[i]!,
        b = this.offsets[i + 1]!;
      requireBank(a < b && bytes[b - 1] === 255);
    }
    this.image = new ImageData(page.w, page.h);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  beginRun(seed: number) {
    this.seed = seed;
    this.actors.clear();
  }

  private actor(id: number, look?: LatticeLook): Actor {
    const shape = look ? this.shapes[look.host * 8 + look.family]! : this.originals[id % this.page.n]!;
    const ctx = repainted(this.page.w, this.page.h).getContext('2d')!;
    // A single body uses a small subset of the 7,503 Husk colours. A large wave should
    // only pay for the colours that actually appear on screen.
    const colors = look ? new Uint32Array(this.palette.length) : this.palette;
    return { shape, ctx, look, colors, index: -1 };
  }

  private paint(actor: Actor, index: number, cutTick?: number) {
    const { pixels, bytes, offsets, page } = this;
    const { look, colors } = actor;
    const step = look?.mirrored ? -1 : 1;
    const end = offsets[index + 1]! - 1;
    pixels.fill(0);
    let p = offsets[index]!;
    while (p < end) {
      const x = bytes[p++]!,
        y = bytes[p++]!,
        n = bytes[p++]!;
      requireBank(x + n <= page.w && y < page.h && n > 0 && p + 2 * n <= end);
      let dst = y * page.w + (step < 0 ? page.w - 1 - x : x);
      for (let i = 0; i < n; i++) {
        const color = bytes[p++]! | (bytes[p++]! << 8);
        if (!colors[color]) {
          if (!look || color >= colors.length) throw Error('Invalid Lattice colour');
          colors[color] = latticePigment(this.palette[color]!, look);
        }
        pixels[dst] = colors[color]!;
        dst += step;
      }
    }
    if (cutTick !== undefined) {
      if (!this.split) {
        const image = new ImageData(page.w, page.h);
        this.split = { image, pixels: new Uint32Array(image.data.buffer) };
      }
      const motion = actor.shape.motion;
      const part = (actor.part ??= {
        ctx: repainted(page.w, page.h).getContext('2d')!,
        center: 0,
        side: step * (this.kind === 'husk' && motion < 2 ? -1 : 1),
      });
      part.center = separate(pixels, this.split.pixels, page.w, this.kind, motion, !!look?.mirrored, cutTick);
      part.ctx.putImageData(this.split.image, 0, 0);
    }
    actor.ctx.putImageData(this.image, 0, 0);
    // A rollback can show the same death cel with a different cause.
    actor.index = cutTick === undefined ? index : -2 - index;
    markExposure(actor.ctx.canvas, actor.index);
  }

  /** Scripted echoes have no spawn and continue to use the exact original campaign art. */
  frame(action: string, seconds: number, id: number, dir: number, live?: Pick<G, 'dirty'>): Picture {
    const key = id >>> 0;
    if (!live) {
      const motion = key % this.page.n;
      const { anims } = this.page;
      const track =
        anims[motion + '_' + action + '_' + (Math.round(dir) & 7)] ??
        anims[motion + '_' + action + '_0'] ??
        anims[motion + '_idle_0']!;
      const cel = indexAt(track, seconds);
      const fixed = this.fixed.get(cel);
      if (fixed) return fixed;
      const original = this.actor(key);
      this.paint(original, original.shape.offset + cel);
      this.fixed.set(cel, original.ctx.canvas);
      return original.ctx.canvas;
    }
    return this.pose(action, seconds, key, dir, live, false).ctx.canvas;
  }

  sever(seconds: number, id: number, live: Pick<G, 'dirty'>) {
    const actor = this.pose('death', seconds, id >>> 0, 0, live, true);
    const { ctx, center, side } = actor.part!;
    return { body: actor.ctx.canvas, part: ctx.canvas, center, side };
  }

  private pose(action: string, seconds: number, key: number, dir: number, live: Pick<G, 'dirty'>, cut: boolean) {
    let actor = this.actors.get(key);
    if (!actor) {
      actor = this.actor(key, latticeLook(this.seed, this.kind, key));
      if (this.actors.size >= 128) this.actors.delete(this.actors.keys().next().value!);
      this.actors.set(key, actor);
    }
    const { motion, offset } = actor.shape;
    const facing = (Math.round(dir) * (actor.look?.mirrored ? -1 : 1)) & 7;
    const { anims } = this.page;
    const clip =
      anims[motion + '_' + action + '_' + facing] ?? anims[motion + '_' + action + '_0'] ?? anims[motion + '_idle_0']!;
    const index = offset + indexAt(clip, seconds);
    if ((cut ? -2 - index : index) !== actor.index) {
      this.paint(actor, index, cut ? index - offset - clip.base : undefined);
      if (cut) live.dirty(actor.part!.ctx.canvas);
      live.dirty(actor.ctx.canvas);
    }
    return actor;
  }
}
