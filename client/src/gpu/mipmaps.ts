// A texture's smaller copies, each half the size of the one above it, every pixel the average of the four above it.
// Sampled from far away, a surface then shows the average of the pixels under each screen pixel; with the picture
// alone it shows whichever one pixel lands there, a different one at each step the eye takes, and shimmers.

/** Draws one level from the level above it: a triangle over the target, each pixel a filtered read of the four. */
export const MIPMAP_SHADER = `
@group(0) @binding(0) var above: texture_2d<f32>;
@group(0) @binding(1) var blended: sampler;
struct Corner { @builtin(position) position: vec4f, @location(0) uv: vec2f }
@vertex fn corner(@builtin(vertex_index) id: u32) -> Corner {
  let uv=vec2f(f32((id<<1u)&2u),f32(id&2u));
  return Corner(vec4f(uv.x*2.-1.,1.-uv.y*2.,0.,1.),uv);
}
@fragment fn average(at: Corner) -> @location(0) vec4f { return textureSample(above,blended,at.uv); }
`;

/** How many levels a `width` by `height` texture has, down to one pixel. */
export const levels = (width: number, height: number): number => 32 - Math.clz32(Math.max(width, height));

/** Fills every level of a `format` texture below its first, each of its layers alone, in passes `encoder` records;
 *  the texture must be made with `levels` of them, for rendering into as well as sampling. */
export async function mipmapper(
  device: GPUDevice,
  format: GPUTextureFormat,
): Promise<(encoder: GPUCommandEncoder, texture: GPUTexture) => void> {
  const module = device.createShaderModule({ code: MIPMAP_SHADER });
  const pipeline = await device.createRenderPipelineAsync({
    label: 'mipmaps',
    layout: 'auto',
    vertex: { module, entryPoint: 'corner' },
    fragment: { module, entryPoint: 'average', targets: [{ format }] },
  });
  const smooth = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  return (encoder, texture) => {
    for (let layer = 0; layer < texture.depthOrArrayLayers; layer++)
      for (let level = 1; level < texture.mipLevelCount; level++) {
        const one = (baseMipLevel: number) =>
          texture.createView({
            dimension: '2d',
            baseMipLevel,
            mipLevelCount: 1,
            baseArrayLayer: layer,
            arrayLayerCount: 1,
          });
        const group = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: one(level - 1) },
            { binding: 1, resource: smooth },
          ],
        });
        const pass = encoder.beginRenderPass({
          colorAttachments: [{ view: one(level), loadOp: 'clear', storeOp: 'store' }],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.draw(3);
        pass.end();
      }
  };
}

/** A picture at one level: its premultiplied pixels, each its four bytes in one number, and its size. */
interface Level {
  readonly data: Uint32Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

/** Every other byte of a pixel: two of its colours, with room above each for a sum of them. */
const PAIR = 0x00ff00ff;

/** Between two pixels, `share` of 256 of the way to the second. */
function between(a: number, b: number, share: number): number {
  if (a === b) return a;
  const rest = 256 - share;
  const low = (a & PAIR) * rest + (b & PAIR) * share + 0x00800080,
    high = ((a >>> 8) & PAIR) * rest + ((b >>> 8) & PAIR) * share + 0x00800080;
  return ((low >>> 8) & PAIR) | (high & ~PAIR);
}

function halved({ data, width, height }: Level): Level {
  const [w, h] = [Math.max(1, width >> 1), Math.max(1, height >> 1)];
  const small = new Uint32Array(w * h);
  let to = 0;
  if (width % 2 === 0 && height % 2 === 0) {
    for (let y = 0; y < h; y++)
      for (let x = 0, from = 2 * y * width; x < w; x++, from += 2, to++) {
        const left = data[from]!,
          right = data[from + 1]!,
          under = data[from + width]!,
          across = data[from + width + 1]!;
        if (!(left | right | under | across)) continue;
        const low = (left & PAIR) + (right & PAIR) + (under & PAIR) + (across & PAIR) + 0x00020002,
          high =
            ((left >>> 8) & PAIR) +
            ((right >>> 8) & PAIR) +
            ((under >>> 8) & PAIR) +
            ((across >>> 8) & PAIR) +
            0x00020002;
        small[to] = ((low >>> 2) & PAIR) | (((high >>> 2) & PAIR) << 8);
      }
    return { data: small, width: w, height: h };
  }
  // A side that halves unevenly is read between its pixels, where the middle of each smaller one falls.
  for (let y = 0; y < h; y++) {
    const down = ((y + 0.5) * height) / h - 0.5,
      top = Math.floor(down) * width,
      under = Math.min(Math.floor(down) + 1, height - 1) * width,
      below = Math.round((down % 1) * 256);
    for (let x = 0; x < w; x++, to++) {
      const over = ((x + 0.5) * width) / w - 0.5,
        left = Math.floor(over),
        right = Math.min(left + 1, width - 1),
        beside = Math.round((over % 1) * 256);
      const upper = between(data[top + left]!, data[top + right]!, beside),
        lower = between(data[under + left]!, data[under + right]!, beside);
      small[to] = between(upper, lower, below);
    }
  }
  return { data: small, width: w, height: h };
}

/** Every level of a picture of straight-alpha `pixels`, which it premultiplies in place, as an upload from a canvas
 *  and `mipmapper` give them. For a picture that changes again and again: it takes no pass of the GPU. */
export function shrunk(pixels: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): Level[] {
  const data = new Uint32Array(pixels.buffer);
  for (let i = 0; i < data.length; i++) {
    const alpha = data[i]! >>> 24;
    if (alpha === 255 || !data[i]) continue;
    for (let k = 4 * i; k < 4 * i + 3; k++) pixels[k] = Math.round((pixels[k]! * alpha) / 255);
  }
  const all: Level[] = [{ data, width, height }];
  while (all.length < levels(width, height)) all.push(halved(all.at(-1)!));
  return all;
}
