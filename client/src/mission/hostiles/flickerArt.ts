// Flicker v3. Positions use the source rig's 160 × 112 cell and (80, 88) foot pivot.
// One run seed and spawn choose the same silhouette through the cutscene, combat and fall.
import { artBytes } from '../fetch.ts';
import type { G } from '../render/g.ts';
import { latticeLook, latticePigment, type LatticeLook } from './appearance.ts';
import { markExposure } from './lattice.ts';

const actions = ['idle', 'listen', 'walk', 'hurt', 'charge', 'fire', 'recover', 'stun', 'shift', 'death', 'burst'];
type Joint = [number, number];
type Frame = { picture: OffscreenCanvas; bore: Joint; head: Joint; hands: [Joint, Joint] };
type Actor = {
  look: LatticeLook;
  ctx: OffscreenCanvasRenderingContext2D;
  colors: Uint32Array;
  index: number;
  frame?: Frame;
};

function verify(ok: boolean): asserts ok {
  if (!ok) throw Error('Invalid Flicker pose bank');
}

export class FlickerArt {
  private readonly clips = new Map<string, { base: number; count: number }>();
  private readonly actors = new Map<number, Actor>();
  private readonly view: DataView;
  private readonly bytes: Uint8Array;
  private readonly palette: Uint32Array;
  private readonly offsets: Uint32Array;
  private readonly stride: number;
  private readonly image = new ImageData(160, 112);
  private readonly pixels = new Uint32Array(this.image.data.buffer);
  private seed = 0;

  constructor(raw: ArrayBuffer) {
    const view = (this.view = new DataView(raw));
    this.bytes = new Uint8Array(raw);
    const word = (at: number) => view.getUint32(at, true);
    const header = 16 + 4 * actions.length;
    verify(raw.byteLength >= header && word(0) === 0x334b4c46 && word(12) === actions.length);
    const colors = word(4),
      frames = word(8);
    const data = header + 4 * (colors + frames + 1);
    verify(colors > 0 && colors <= 65536 && data <= raw.byteLength);
    let base = 0;
    for (const [i, action] of actions.entries()) {
      const count = word(16 + 4 * i);
      verify(count > 0);
      this.clips.set(action, { base, count });
      base += 8 * count;
    }
    verify(frames === base * 3);
    this.stride = base;
    this.palette = new Uint32Array(raw, header, colors);
    this.offsets = new Uint32Array(raw, header + 4 * colors, frames + 1);
    verify(this.offsets[0] === data && this.offsets[frames] === raw.byteLength);
    for (let i = 0; i < frames; i++) verify(this.offsets[i]! + 37 <= this.offsets[i + 1]!);
  }

  beginRun(seed: number) {
    this.seed = seed;
    this.actors.clear();
  }

  private actor(id: number): Actor {
    const seen = this.actors.get(id);
    if (seen) return seen;
    const actor = {
      look: latticeLook(this.seed, 'flicker', id),
      ctx: new OffscreenCanvas(160, 112).getContext('2d')!,
      colors: new Uint32Array(this.palette.length),
      index: -1,
    };
    if (this.actors.size >= 128) this.actors.delete(this.actors.keys().next().value!);
    this.actors.set(id, actor);
    return actor;
  }

  private paint(actor: Actor, index: number): Frame {
    const { bytes, view, pixels } = this;
    const { look, colors, ctx } = actor;
    const start = this.offsets[index]!,
      end = this.offsets[index + 1]!;
    const joint = (at: number): Joint => {
      const x = view.getFloat32(start + at, true),
        y = view.getFloat32(start + at + 4, true);
      verify(Number.isFinite(x) && Number.isFinite(y));
      return [look.mirrored ? 159 - x : x, y];
    };
    const frame: Frame = { picture: ctx.canvas, bore: joint(0), head: joint(8), hands: [joint(16), joint(24)] };
    pixels.fill(0);
    const step = look.mirrored ? -1 : 1;
    let pos = start + 32;
    while (pos < end) {
      const x = bytes[pos++]!,
        y = bytes[pos++]!,
        count = bytes[pos++]!;
      verify(x + count <= 160 && y < 112 && count > 0 && pos + 2 * count <= end);
      let dst = y * 160 + (look.mirrored ? 159 - x : x);
      for (let i = 0; i < count; i++) {
        const k = bytes[pos++]! | (bytes[pos++]! << 8);
        if (!colors[k]) {
          verify(k < colors.length);
          const rgba = this.palette[k]!;
          // The bake marks pigmentable tissue and clothing with alpha 254.
          // The final sprite is opaque, including deck stains, glints and sparks.
          colors[k] = rgba >>> 24 === 254 ? latticePigment(rgba | 0xff000000, look) : rgba;
        }
        pixels[dst] = colors[k]!;
        dst += step;
      }
    }
    ctx.putImageData(this.image, 0, 0);
    markExposure(ctx.canvas, index);
    actor.index = index;
    actor.frame = frame;
    return frame;
  }

  frame(id: number, clip: string, phase: number, dir: number, g?: Pick<G, 'dirty'>): Frame {
    const track = this.clips.get(clip);
    if (!track || !Number.isFinite(phase)) throw Error('Invalid Flicker clip');
    const actor = this.actor(id >>> 0);
    const facing = (Math.round(dir) * (actor.look.mirrored ? -1 : 1)) & 7;
    const tick = Math.max(0, Math.min(track.count - 1, Math.floor(phase * track.count)));
    const index = actor.look.family * this.stride + track.base + facing * track.count + tick;
    if (index === actor.index) return actor.frame!;
    const frame = this.paint(actor, index);
    g?.dirty(frame.picture);
    return frame;
  }
}

let bank: FlickerArt;
export async function loadFlickerArt() {
  const stream = new Blob([await artBytes('mission/hostiles/flicker')]).stream();
  bank = new FlickerArt(await new Response(stream.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}

export function beginFlicker(seed: number) {
  bank.beginRun(seed);
}

export function flickerFrame(id: number, clip: string, phase: number, dir: number, g?: Pick<G, 'dirty'>) {
  return bank.frame(id, clip, phase, dir, g);
}
