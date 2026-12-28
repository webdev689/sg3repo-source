// A single orbital survey feeds every exterior pane. The bridge supplies the actual world,
// lamp map, rings, clouds, sun, moons and neighbours. Only the observation frame changes.
import { orbitalView } from '../../gpu/bridge.ts';
import { BRIDGE_SHADER } from '../../gpu/bridgeShader.ts';
import { ORBIT } from '../../gpu/bridgeAxis.ts';
import { BUFFER_USAGE } from '../../gpu/usage.ts';
import type { Picture } from './g.ts';

const subjects = new WeakMap<Picture, string>();
const skies = new Map<string, Picture>();

export function orbitPicture(id: string) {
  let picture = skies.get(id);
  if (!picture) {
    // No 2D context or readback. This is the handle used by an ordinary textured batch.
    picture = new OffscreenCanvas(1536, 768);
    subjects.set(picture, id);
    skies.set(id, picture);
    if (skies.size > 2) skies.delete(skies.keys().next().value!);
  }
  return picture;
}

export function surveyView(id: string) {
  const data = new Float32Array(104);
  data[16] = data[17] = 1;
  const epoch = 23;
  data[19] = epoch * ORBIT.spin;
  data.set(orbitalView(id), 24);
  data[24] = epoch;
  return data;
}

export async function orbitGlass(device: GPUDevice, atlas: Promise<GPUTexture>) {
  const module = device.createShaderModule({ code: BRIDGE_SHADER });
  const [worlds, sky] = await Promise.all([
    atlas,
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'windowVertex' },
      fragment: { module, entryPoint: 'stationSky', targets: [{ format: 'rgba8unorm' }] },
    }),
  ]);
  const grain = device.createSampler({
    minFilter: 'linear',
    magFilter: 'linear',
    mipmapFilter: 'linear',
    maxAnisotropy: 4,
  });
  const views = new Map<string, GPUBindGroup>();
  return (picture: Picture, texture: GPUTexture, encoder: GPUCommandEncoder) => {
    const id = subjects.get(picture);
    if (!id) return false;
    let group = views.get(id);
    if (!group) {
      const data = surveyView(id);
      const buffer = device.createBuffer({
        size: data.byteLength,
        usage: BUFFER_USAGE.uniform,
        mappedAtCreation: true,
      });
      new Float32Array(buffer.getMappedRange()).set(data);
      buffer.unmap();
      group = device.createBindGroup({
        layout: sky.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer } },
          { binding: 2, resource: worlds.createView() },
          { binding: 5, resource: grain },
        ],
      });
      views.set(id, group);
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: texture.createView({ baseMipLevel: 0, mipLevelCount: 1 }),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: [0, 0, 0, 1],
        },
      ],
    });
    pass.setPipeline(sky);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    return true;
  };
}

// Keep ordinary paint on its existing upload path. A station sky writes its first mip directly.
export function fillPicture(
  queue: GPUQueue,
  picture: Picture,
  texture: GPUTexture,
  encoder: GPUCommandEncoder,
  orbit: Awaited<ReturnType<typeof orbitGlass>> | undefined,
) {
  if (orbit?.(picture, texture, encoder)) return;
  if (subjects.has(picture)) throw new Error('The orbital view requires the Conquest atlas');
  queue.copyExternalImageToTexture({ source: picture }, { texture, premultipliedAlpha: true }, [
    picture.width,
    picture.height,
  ]);
}
