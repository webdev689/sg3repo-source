// Project the native, already laid-out Conquest surface as one pane. Glyphs, clipped
// regions and procedural planets all keep their own pixel coordinates during the move.
import { BUFFER_USAGE, TEXTURE_USAGE } from './usage.ts';

export const WARP_RETURN_SECONDS = 0.78;

function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The lens returns from progress 1 to 0. Gather the projection into a
 *  line of light on the glass before drawing that line into its emitter. */
export function chartCollapse(progress: number) {
  return {
    width: 0.045 + 0.955 * smooth(0.37, 0.59, progress),
    height: 0.026 + 0.974 * smooth(0.49, 0.85, progress),
    energy: smooth(0.37, 0.5, progress) * (1 - smooth(0.5, 0.87, progress)),
    opacity: smooth(0.37, 0.47, progress),
  };
}

/** Contract along the projection's two axes in homogeneous coordinates.
 *  Preserve the same vanishing points on an oblique approach. The four
 *  spare Zs carry the lens position, order, energy and alpha to the shader. */
export function gatherChart(corners: Float32Array, progress: number) {
  const { width, height, energy, opacity } = chartCollapse(progress);
  for (const k of [0, 1, 3]) {
    const center = (corners[k]! + corners[k + 4]! + corners[k + 8]! + corners[k + 12]!) * 0.25;
    const right = ((corners[k + 4]! - corners[k]!) * width) / 2;
    const down = ((corners[k + 8]! - corners[k]!) * height) / 2;
    corners[k] = center - right - down;
    corners[k + 4] = center + right - down;
    corners[k + 8] = center - right + down;
    corners[k + 12] = center + right + down;
  }
  corners[6] = -1;
  corners[10] = energy;
  corners[14] = opacity;
}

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
  // The chart already blended each source into transparent black. Keep its
  // premultiplied edges through the sweep so they match the direct pass at t=1.
  let ink = textureSample(chart, sampled, uv);
  // Light travels from the central aperture out to the corners of the
  // glass. Two narrow wavefronts clear the field before it reaches full size.
  let t = corners[0].z;
  if (corners[1].z < 0.) {
    // As the last pixels of ink fall below readable size, replace them
    // with a smooth, tapered filament. Do not resample a flickering grid.
    let charge = corners[2].z;
    let edge = 1. - smoothstep(.37,.50,abs(uv.x-.5));
    let y = abs(uv.y-.5);
    let filament = vec3f(.13,.55,1.) * exp2(-12.*y*y) +
                   vec3f(.53,.83,1.) * (1.-smoothstep(.0,.055,y));
    let luminous = edge * filament * charge;
    let body = ink * smoothstep(.49,.69,t);
    return (body + vec4f(luminous,0.)) * corners[3].z;
  }
  let dist = length((uv-.5) * vec2f(1.696,1.06));
  let pulse = smoothstep(.37,.67,t);
  let delta = pulse * 1.3 - .15 - dist;
  let reveal = smoothstep(-.09,.09,delta);
  let crest = 1. - smoothstep(0.,.019,abs(delta));
  let echo = 1. - smoothstep(0.,.007,abs(delta - .056));
  let wave = 1. - smoothstep(0.,.138,abs(delta));
  let light = vec3f(.19,.68,1.) * (.22*wave + .53*crest + .22*echo);
  // Reinforce the lifting sheet until the wave reaches its far corners.
  let backing = (1. - ink.a) * (1. - smoothstep(.67,.91,t));
  return vec4f(ink.rgb + light + backing * vec3f(.008,.022,.039), ink.a + backing) * reveal;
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
              color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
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
  private surface({ width, height }: Pick<GPUTexture, 'width' | 'height'>, format: GPUTextureFormat) {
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
    size: Pick<GPUTexture, 'width' | 'height'> = target,
  ) {
    const { texture, group } = this.surface(size, target.format);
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
