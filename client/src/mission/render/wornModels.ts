// The driven vehicles of a frame, drawn with their wear, then their clear glass over all that is behind it. The
// pipelines are made the first time one is there, so a mission without a vehicle never waits for them; until they are
// ready a vehicle is drawn clean, with every other model.
import { SHADER_STAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { levels, mipmapper } from '../../gpu/mipmaps.ts';
import { SAMPLES } from '../../gpu/surface.ts';
import type { Model, Picture } from './g.ts';
import type { modelPlanes } from './geometry.ts';
import { modelFleet, WORN_FLOATS, WORN_POSE } from './modelFleet.ts';
import { WORN_SHADER } from './shader.ts';
import { MASK, wornMask } from './wornMask.ts';
import { WORN } from './wornShader.ts';

/** What is behind glass, as far as the glass lets it through. */
const THROUGH: GPUBlendComponent = { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' };
const OVER: GPUBlendState = { color: THROUGH, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };

interface World {
  readonly format: GPUTextureFormat;
  readonly depth: GPUTextureFormat;
  readonly vertex: GPUVertexBufferLayout;
  /** The world's own groups, but for its pictures. */
  readonly frame: GPUBindGroupLayout;
  readonly shadows: GPUBindGroupLayout;
  readonly strikes: GPUBindGroupLayout;
}

async function make(device: GPUDevice, { format, depth, vertex, frame, shadows, strikes }: World) {
  const { fragment } = SHADER_STAGE;
  const pictures = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: fragment, texture: {} },
      { binding: 1, visibility: fragment, sampler: {} },
      { binding: 2, visibility: fragment, texture: {} },
    ],
  });
  const module = device.createShaderModule({ code: WORN_SHADER });
  const constants = { mode: 6 };
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frame, pictures, shadows, strikes] });
  const drawn = (label: string, blend?: GPUBlendState) =>
    device.createRenderPipelineAsync({
      ...{ label, layout },
      vertex: { module, entryPoint: 'worn_vertex', buffers: [vertex, WORN_POSE], constants },
      fragment: { module, entryPoint: 'world_fragment', constants, targets: [{ format, ...(blend && { blend }) }] },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
      multisample: { count: SAMPLES },
      depthStencil: { format: depth, depthWriteEnabled: !blend, depthCompare: 'greater-equal' },
    });
  const [pipeline, glass, mipmaps] = await Promise.all([
    drawn('worn vehicles'),
    drawn('vehicle glass', OVER),
    mipmapper(device, 'rgba8unorm'),
  ]);
  const mask = device.createTexture({
    size: [MASK, MASK],
    mipLevelCount: levels(MASK, MASK),
    format: 'rgba8unorm',
    usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
  });
  device.queue.writeTexture({ texture: mask }, wornMask(), { bytesPerRow: MASK * 4 }, [MASK, MASK]);
  const encoder = device.createCommandEncoder();
  mipmaps(encoder, mask);
  device.queue.submit([encoder.finish()]);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const groups = new WeakMap<GPUTexture, GPUBindGroup>();
  const bind = (atlas: GPUTexture): GPUBindGroup => {
    let made = groups.get(atlas);
    if (!made) {
      const resources = [atlas.createView(), sampler, mask.createView()];
      made = device.createBindGroup({
        layout: pictures,
        entries: resources.map((resource, binding) => ({ binding, resource })),
      });
      groups.set(atlas, made);
    }
    return made;
  };
  return { pipeline, glass, bind };
}

export function wornModels(device: GPUDevice, world: World) {
  // Each has a buffer of its own for its poses: two draws of one fleet in a frame would share the last one's.
  const kinds = [0, 1].map(() => ({ fleet: modelFleet(device, WORN_FLOATS), poses: new Map<Model, number[]>() }));
  let made: Awaited<ReturnType<typeof make>> | undefined;
  let asked = false;
  return {
    /** Takes one model's pose, with its wear, for this frame. False while it has to be drawn without. */
    take(mesh: Model, pose: readonly number[]): boolean {
      if (!asked) {
        asked = true;
        make(device, world).then(
          (done) => (made = done),
          (error: unknown) => console.warn('The wear of vehicles is not drawn', error),
        );
      }
      if (!made) return false;
      const { poses } = kinds[pose.at(-1) === WORN.glass ? 1 : 0]!;
      const rows = poses.get(mesh);
      if (rows) rows.push(...pose);
      else poses.set(mesh, [...pose]);
      return true;
    },
    /** Draws them and forgets their poses. `texture` is an atlas's own. False when there were none. */
    draw(
      pass: GPURenderPassEncoder,
      planes: () => ReturnType<typeof modelPlanes>,
      frame: number,
      texture: (atlas: Picture) => GPUTexture,
    ): boolean {
      if (!made || !kinds.some(({ poses }) => poses.size)) return false;
      const { pipeline, glass, bind } = made;
      for (const [i, { fleet, poses }] of kinds.entries()) {
        const drawnAs = i ? glass : pipeline;
        fleet.draw(pass, drawnAs, [poses], planes, frame, (atlas) => pass.setBindGroup(1, bind(texture(atlas))));
        poses.clear();
      }
      return true;
    },
    prune: (oldest: number) => kinds.forEach(({ fleet }) => fleet.prune(oldest)),
  };
}
