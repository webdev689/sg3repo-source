// The others aboard, drawn into the deck's own pass so that its walls and table hide them: each a card that turns to
// the eye, the size and the art of Sol Court's commanders, with a soft shadow under their feet.
import { COURT_LIMIT, type CourtFigure, courtLayers } from '../../gpu/courtFigures.ts';
import { SAMPLES, SURFACE } from '../../gpu/surface.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from '../../gpu/usage.ts';
import { DECK_VIEW } from './shaders.ts';

/** The numbers one of them takes: where they stand, and their picture's layer. */
const FLOATS = 3;

export const KEEL_ABOARD = /* wgsl */ `
${SURFACE}${DECK_VIEW}
@group(0) @binding(1) var figure: texture_2d_array<f32>;
@group(0) @binding(2) var blended: sampler;

struct Placed {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) @interpolate(flat) layer: i32,
}

/** A figure's six corners after its shadow's, so the shadow lies under them. */
@vertex fn stand(@builtin(vertex_index) index: u32, @location(0) at: vec3f) -> Placed {
  let corner = array(vec2f(0.0), vec2f(1.0, 0.0), vec2f(1.0), vec2f(0.0), vec2f(1.0), vec2f(0.0, 1.0))[index % 6u];
  let away = at.xy - view.eye.xz;
  let ahead = away / max(length(away), 0.001);
  let across = vec2f(-ahead.y, ahead.x) * (corner.x * 2.0 - 1.0);
  if (index < 6u) {
    let floor = at.xy + across * 0.46 + ahead * (0.5 - corner.y) * 0.46;
    return Placed(clipOf(vec3f(floor.x, 0.012, floor.y)), corner, -1);
  }
  let foot = at.xy + across * 0.735;
  return Placed(clipOf(vec3f(foot.x, 1.96 * (1.0 - corner.y), foot.y)), corner, i32(at.z));
}

struct Lit {
  @location(0) sceneColour: vec4f,
  @location(1) emission: vec4f,
  @builtin(sample_mask) covered: u32,
}

@fragment fn shown(placed: Placed) -> Lit {
  let ink = layerAt(figure, blended, max(placed.layer, 0), placed.uv, dpdx(placed.uv), dpdy(placed.uv), vec4f(0.0, 0.0, 48.0, 64.0));
  if (placed.layer < 0) {
    let shade = 0.5 * (1.0 - smoothstep(0.5, 1.0, length(placed.uv * 2.0 - 1.0)));
    return Lit(vec4f(0.024, 0.047, 0.078, shade), vec4f(0.0, 0.0, 0.0, shade), ${2 ** SAMPLES - 1}u);
  }
  let covered = cutout(ink.a);
  if (covered == 0u) {
    discard;
  }
  return Lit(vec4f(ink.rgb / ink.a, 1.0), vec4f(0.0, 0.0, 0.0, 1.0), covered);
}
`;

/** Draws `figures` into the deck's pass `run`. */
export type DrawAboard = (run: GPURenderPassEncoder, figures: readonly CourtFigure[]) => void;

/** Readies the others aboard for a pass whose two targets are of `format`, seen by the scene's `view`. */
export async function prepareAboard(device: GPUDevice, format: GPUTextureFormat, view: GPUBuffer): Promise<DrawAboard> {
  const module = device.createShaderModule({ code: KEEL_ABOARD });
  const over: GPUBlendComponent = { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' };
  const target: GPUColorTargetState = { format, blend: { color: over, alpha: { ...over, srcFactor: 'one' } } };
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: {
      module,
      entryPoint: 'stand',
      buffers: [
        {
          arrayStride: FLOATS * 4,
          stepMode: 'instance',
          attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
        },
      ],
    },
    fragment: { module, entryPoint: 'shown', targets: [target, target] },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
    multisample: { count: SAMPLES },
  });
  const picture = device.createTexture({
    size: [48, 64, 1 + COURT_LIMIT],
    format: 'rgba8unorm',
    usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment,
  });
  const places = device.createBuffer({
    size: COURT_LIMIT * FLOATS * 4,
    usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
  });
  const layers = courtLayers(device.queue, picture);
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: view } },
      { binding: 1, resource: picture.createView() },
      { binding: 2, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
    ],
  });
  return (run, figures) => {
    const placed = layers(figures);
    if (!placed.length) return;
    device.queue.writeBuffer(places, 0, new Float32Array(placed.flatMap(({ x, z, layer }) => [x, z, layer])));
    run.setPipeline(pipeline);
    run.setBindGroup(0, group);
    run.setVertexBuffer(0, places);
    run.draw(12, placed.length);
  };
}
