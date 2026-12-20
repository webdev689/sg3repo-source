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
