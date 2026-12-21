// Project the native, already laid-out Conquest surface as one pane. Glyphs, clipped
// regions and procedural planets all keep their own pixel coordinates during the move.
import { BUFFER_USAGE, TEXTURE_USAGE } from './usage.ts';

export const CHART_FOCUS = /* wgsl */ `
struct Pane {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@group(0) @binding(0) var<uniform> corners: array<vec4f, 4>;
@group(0) @binding(1) var chart: texture_2d<f32>;
@group(0) @binding(2) var sampled: sampler;

@vertex fn corner(@builtin(vertex_index) index: u32) -> Pane {
  let point = corners[index];
  let uv = vec2f(f32(index & 1u), f32(index >> 1u));
  return Pane(vec4f(point.xy, 0., point.w), uv);
}

@fragment fn focus(input: Pane) -> @location(0) vec4f {
  let uv = input.uv;
  let ink = textureSample(chart, sampled, uv).rgb;
  // A single soft sweep swaps the idle projection for the console on the glass.
  // Its leading edge and the fine illuminated rim die out before direct presentation.
  let t = corners[0].z;
  let delta = smoothstep(.37, .67, t) * 1.16 - .08 - uv.y;
  let reveal = smoothstep(-.063, .063, delta);
  let sweep = 1. - smoothstep(0., .078, abs(delta));
  let glint = 1. - smoothstep(0., .006, abs(delta - .012));
  let edge = min(uv, 1. - uv);
  let rim = 1. - smoothstep(0., .004, min(edge.x, edge.y));
  let light = vec3f(.14,.74,1.) * (.49*sweep + .81*glint + rim*.76*(1. - smoothstep(.71, .98, t)));
  return vec4f(ink + light, reveal);
}
`;

export class ChartFocus {
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly corners: GPUBuffer;
  private readonly sampler: GPUSampler;
  private held?: { texture: GPUTexture; group: GPUBindGroup };

  static async create(device: GPUDevice, format: GPUTextureFormat) {
    const module = device.createShaderModule({ code: CHART_FOCUS });
    const pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'corner' },
      primitive: { topology: 'triangle-strip' },
      fragment: {
        module,
        entryPoint: 'focus',
        targets: [
          {
            format,
            blend: {
              color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
            },
          },
        ],
      },
    });
    return new ChartFocus(device, pipeline);
  }

  private constructor(device: GPUDevice, pipeline: GPURenderPipeline) {
    this.device = device;
    this.pipeline = pipeline;
    this.corners = device.createBuffer({ size: 64, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
    this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  }

  release() {
    this.held?.texture.destroy();
    delete this.held;
  }

  // Allocate once for a flight. No canvas copies or persistent full-size layer.
  private surface({ width, height, format }: GPUTexture) {
    if (this.held?.texture.width === width && this.held.texture.height === height) return this.held;
    this.release();
    const texture = this.device.createTexture({
      size: [width, height],
      format,
      usage: TEXTURE_USAGE.renderAttachment | TEXTURE_USAGE.textureBinding,
    });
    const group = this.device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.corners } },
        { binding: 1, resource: texture.createView() },
        { binding: 2, resource: this.sampler },
      ],
    });
    return (this.held = { texture, group });
  }

  draw(
    target: GPUTexture,
    points: Float32Array<ArrayBuffer>,
    paint: (surface: GPUTexture) => void,
    timestamps?: GPURenderPassTimestampWrites,
  ) {
    const { texture, group } = this.surface(target);
    paint(texture);
    this.device.queue.writeBuffer(this.corners, 0, points);
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), loadOp: 'load', storeOp: 'store' }],
      ...(timestamps && { timestampWrites: timestamps }),
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, group);
    pass.draw(4);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }
}
