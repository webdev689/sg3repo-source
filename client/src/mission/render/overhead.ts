// The vessels in orbit over a mission: their pictures hung in the sky before any ground is drawn, so whatever stands on
// it hides them, and the clouds thin them as they do the moons (`overhead_fragment` in `shader.ts`).
import { SAMPLES } from '../../gpu/surface.ts';
import { BUFFER_USAGE } from '../../gpu/usage.ts';
import type { Overhead } from './g.ts';

/** The most a mission's sky holds: an orbit's vessels, the squad's own among them. */
const most = 64;
/** The middle of a picture from the eye, and half its width. */
const place: GPUVertexBufferLayout = {
  arrayStride: 16,
  stepMode: 'instance',
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },
    { shaderLocation: 1, offset: 12, format: 'float32' },
  ],
};

export async function overhead(
  device: GPUDevice,
  module: GPUShaderModule,
  layout: GPUPipelineLayout,
  picture: (view: GPUTexture) => GPUBindGroup,
  targets: { format: GPUTextureFormat; depth: GPUTextureFormat },
) {
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const pipeline = await device.createRenderPipelineAsync({
    layout,
    vertex: { module, entryPoint: 'overhead_vertex', buffers: [place] },
    fragment: {
      module,
      entryPoint: 'overhead_fragment',
      targets: [{ format: targets.format, blend: { color: over, alpha: over } }],
    },
    multisample: { count: SAMPLES },
    depthStencil: { format: targets.depth, depthWriteEnabled: false, depthCompare: 'always' },
  });
  const places = device.createBuffer({
    size: most * place.arrayStride,
    usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
  });
  const groups = new WeakMap<GPUTexture, GPUBindGroup>();
  /** Hangs `ships` in the sky of `pass`, the farthest first. */
  return (pass: GPURenderPassEncoder, ships: readonly Overhead[]) => {
    const drawn = ships.slice(0, most).sort((a, b) => Math.hypot(...b.at) - Math.hypot(...a.at));
    if (!drawn.length) return;
    device.queue.writeBuffer(places, 0, new Float32Array(drawn.flatMap(({ at, half }) => [...at, half])));
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0, places);
    drawn.forEach(({ picture: view }, i) => {
      let group = groups.get(view);
      if (!group) groups.set(view, (group = picture(view)));
      pass.setBindGroup(1, group);
      pass.draw(6, 1, 0, i);
    });
  };
}
