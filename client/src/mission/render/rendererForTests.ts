// A GPU for the renderer's tests, which records what is asked of it, and the frame and camera they draw with.
import type { Corners } from './corners.ts';
import type { Camera, FieldG } from './g.ts';
import { renderer } from './renderer.ts';
import { FRAME_FLOATS } from './frameUniform.ts';

/** A buffer, texture or pipeline the fake GPU made, and what was done with it. */
export interface Buffer {
  readonly size: number;
  readonly data: Float32Array;
  /** Where the numbers of its corners are, once it is drawn by them. */
  corners?: Corners;
  destroyed: boolean;
}
export interface Texture {
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly mipLevelCount: number;
  destroyed: boolean;
}
interface Pipeline {
  readonly desc: GPURenderPipelineDescriptor;
  readonly mode: number;
}
type Written = Float32Array | Uint16Array | Uint32Array;
/** One thing a pass was asked to do. */
export type Step =
  | { readonly pipeline: number }
  | { readonly group: number; readonly picture: unknown }
  | { readonly vertices: Buffer }
  | { readonly poses: Buffer }
  | { readonly instances: number; readonly start: number; readonly count: number }
  | { readonly draw: number; readonly first: number }
  | { readonly depths: readonly [nearest: number, farthest: number] };

/** The vertices a buffer is drawn as, each corner as often as it is drawn; two bytes' numbers may end in one over. */
export function drawnFrom({ data, corners }: Buffer): Float32Array {
  if (!corners) return data;
  const which = new (corners.format === 'uint16' ? Uint16Array : Uint32Array)(data.buffer as ArrayBuffer, corners.at);
  return Float32Array.from({ length: 8 * which.length }, (_, i) => data[8 * which[i >> 3]! + (i & 7)]!);
}

/** The frame's uniform, among the buffers `gpu` was asked for: the strikes make theirs first. */
export const frameOf = (gpu: ReturnType<typeof recordingDevice>) =>
  gpu.buffers.find(({ size }) => size === FRAME_FLOATS * 4);
/** A GPU that records what is asked of it: pipelines, buffers and their contents, textures, uploads, each frame pass's
 *  steps, the level each smaller-copy pass draws, samplers, and what each submit sent, in order. A bind group keeps
 *  the picture its texture last showed. */
export function recordingDevice() {
  const pipelines: Pipeline[] = [],
    buffers: Buffer[] = [],
    textures: Texture[] = [],
    writes: [Buffer, number][] = [],
    uploads: [unknown, Texture][] = [],
    sent: [Texture, number, number[]][] = [],
    passes: Step[][] = [],
    drawnInto: GPURenderPassColorAttachment[] = [],
    copies: [Texture, number][] = [],
    samplers: GPUSamplerDescriptor[] = [],
    submitted: string[][] = [];
  let encoders = 0;
  const shows = new Map<Texture, unknown>();
  const device = {
    createShaderModule: () => ({}),
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createRenderPipelineAsync: (desc: GPURenderPipelineDescriptor) => {
      const pipeline = { desc, mode: Number(desc.fragment?.constants?.['mode']), getBindGroupLayout: () => ({}) };
      pipelines.push(pipeline);
      return Promise.resolve(pipeline);
    },
    createBuffer: ({ size }: { size: number }) => {
      const buffer = { size, data: new Float32Array(size / 4), destroyed: false, destroy: () => undefined };
      buffer.destroy = () => void (buffer.destroyed = true);
      buffers.push(buffer);
      return buffer;
    },
    createTexture: ({
      size,
      mipLevelCount = 1,
      label = '',
    }: Omit<GPUTextureDescriptor, 'size'> & { size: number[] }) => {
      const texture = {
        label,
        width: size[0]!,
        height: size[1]!,
        depthOrArrayLayers: 1,
        mipLevelCount,
        destroyed: false,
        destroy: () => undefined,
      };
      texture.destroy = () => void (texture.destroyed = true);
      textures.push(texture);
      return Object.assign(texture, {
        createView: (view?: GPUTextureViewDescriptor) => ({ texture, level: view?.baseMipLevel ?? 0 }),
      });
    },
    createSampler: (desc: GPUSamplerDescriptor = {}) => (samplers.push(desc), desc),
    createBindGroup: ({ entries }: { entries: { resource: unknown }[] }) => ({ entries }),
    queue: {
      writeBuffer: (buffer: Buffer, offset: number, data: Written, from = 0, count = data.length - from) => {
        const { buffer: bytes, byteOffset, BYTES_PER_ELEMENT: each } = data;
        new Uint8Array(buffer.data.buffer).set(new Uint8Array(bytes, byteOffset + from * each, count * each), offset);
        writes.push([buffer, count]);
      },
      copyExternalImageToTexture: (from: { source: unknown }, to: { texture: Texture }) => {
        uploads.push([from.source, to.texture]);
        shows.set(to.texture, from.source);
      },
      writeTexture: (
        { texture, mipLevel = 0 }: { texture: Texture; mipLevel?: number },
        _data: unknown,
        _layout: unknown,
        size: number[],
      ) => void sent.push([texture, mipLevel, size]),
      submit: (buffers: { name: string }[]) => void submitted.push(buffers.map(({ name }) => name)),
    },
    createCommandEncoder: () => ({
      name: 'encoder ' + encoders++,
      beginRenderPass: (desc: GPURenderPassDescriptor) => {
        const steps: Step[] = [];
        // The frame's pass has depth; a smaller copy's draws into one level of a picture's texture.
        if (desc.depthStencilAttachment) {
          passes.push(steps);
          drawnInto.push([...desc.colorAttachments][0]!);
        } else {
          const { texture, level } = [...desc.colorAttachments][0]?.view as unknown as {
            texture: Texture;
            level: number;
          };
          copies.push([texture, level]);
        }
        return {
          setPipeline: (pipeline: Pipeline) => steps.push({ pipeline: pipeline.mode }),
          setBindGroup: (group: number, bound: { entries?: { resource: { texture?: Texture } }[] }) => {
            const texture = bound.entries?.[0]?.resource.texture;
            if (group === 1) steps.push({ group, picture: texture ? shows.get(texture) : undefined });
          },
          setVertexBuffer: (slot: number, vertices: Buffer) =>
            steps.push(slot === 1 ? { poses: vertices } : { vertices }),
          setIndexBuffer: (buffer: Buffer, format: GPUIndexFormat, at: number) =>
            void (buffer.corners = { format, at }),
          drawIndexed: (count: number, _instances: number, first: number) => steps.push({ draw: count, first }),
          draw: (count: number, instances = 1, first = 0, start?: number) =>
            steps.push(start === undefined ? { draw: count, first } : { count, instances, start }),
          setViewport: (_x: number, _y: number, _w: number, _h: number, farthest: number, nearest: number) =>
            steps.push({ depths: [nearest, farthest] }),
          end: () => undefined,
        };
      },
      finish() {
        return { name: this.name };
      },
    }),
  };
  const gpu = device as unknown as GPUDevice;
  return {
    ...{ device: gpu, pipelines, buffers, textures, uploads, sent, writes },
    ...{ passes, drawnInto, copies, samplers, submitted },
  };
}

/** The screen the world is drawn into. */
export const screen = {
  width: 768,
  height: 432,
  format: 'bgra8unorm',
  createView: () => 'screen',
} as unknown as GPUTexture;

/** A picture of `width` by `height`. */
export const picture = (name: string, width = 4, height = 4) => ({ name, width, height }) as unknown as OffscreenCanvas;

export const CAM: Camera = { x: 0, y: 1.6, z: -5, yaw: 0, pitch: 0, fov: 1.04 };

export async function made() {
  const gpu = recordingDevice();
  const g: FieldG = await renderer(gpu.device, () => screen);
  // The uniform buffer is the first buffer made.
  const frame = () => frameOf(gpu)?.data ?? new Float32Array(0);
  return { ...gpu, g, frame };
}
