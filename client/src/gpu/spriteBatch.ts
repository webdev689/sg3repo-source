import { BUFFER_USAGE } from './usage.ts';

/** A crop in atlas pixels, with the anchor relative to the top left of this particular crop. */
export interface SpriteCrop {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly px: number;
  readonly py: number;
}

/** The anchor on the target in device pixels. One pose can share several separate strips with other poses. */
export interface Sprite {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly parts: readonly SpriteCrop[];
}

export const SPRITES = /* wgsl */ `
@group(0) @binding(0) var sheet: texture_2d<f32>;

struct SamplePoint {
  @builtin(position) position: vec4f,
  @location(0) fraction: vec2f,
  @location(1) @interpolate(flat) crop: vec4u,
}

@vertex fn corner(
  @builtin(vertex_index) index: u32,
  @location(0) bounds: vec4f,
  @location(1) rect: vec4f,
) -> SamplePoint {
  let point = vec2f(f32(index & 1u), f32(index >> 1u));
  let screen = mix(bounds.xy, bounds.zw, point);
  return SamplePoint(vec4f(screen, 0., 1.), point, vec4u(rect));
}

@fragment fn pixel(input: SamplePoint) -> @location(0) vec4f {
  let size = input.crop.zw;
  let offset = min(vec2u(input.fraction * vec2f(size)), size - vec2u(1u));
  return textureLoad(sheet, vec2i(input.crop.xy + offset), 0);
}
`;

const VALUES = 8;
const STRIDE = VALUES * Float32Array.BYTES_PER_ELEMENT;

/** One ordered, straight-alpha layer over a colour target. The caller keeps the sheet and the target. */
export class SpriteBatch {
  private readonly device: GPUDevice;
  private readonly pipeline: GPURenderPipeline;
  private readonly binding: GPUBindGroup;
  private readonly sheet: GPUTexture;
  private instances: GPUBuffer | null = null;
  private data = new Float32Array(0);

  static async create(device: GPUDevice, format: GPUTextureFormat, sheet: GPUTexture): Promise<SpriteBatch> {
    const module = device.createShaderModule({ code: SPRITES });
    const blend: GPUBlendState = {
      color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
    };
    const pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module,
        entryPoint: 'corner',
        buffers: [
          {
            arrayStride: STRIDE,
            stepMode: 'instance',
            attributes: [
              { shaderLocation: 0, offset: 0, format: 'float32x4' },
              { shaderLocation: 1, offset: 16, format: 'float32x4' },
            ],
          },
        ],
      },
      primitive: { topology: 'triangle-strip' },
      fragment: { module, entryPoint: 'pixel', targets: [{ format, blend }] },
    });
    return new SpriteBatch(device, pipeline, sheet);
  }

  private constructor(device: GPUDevice, pipeline: GPURenderPipeline, sheet: GPUTexture) {
    this.device = device;
    this.pipeline = pipeline;
    this.sheet = sheet;
    this.binding = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: sheet.createView() }],
    });
  }

  /** Paint over the submitted scene in back-to-front order. Each call submits before reusing the instance buffer. */
  draw(target: GPUTexture, sprites: readonly Sprite[]): void {
    let count = 0;
    for (const sprite of sprites) count += sprite.parts.length;
    if (!count) return;
    const buffer = this.reserve(count);
    let offset = 0;
    for (const { x, y, scale, parts } of sprites) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(scale) || scale <= 0) {
        throw new RangeError('Expected a finite sprite anchor and a positive scale');
      }
      for (const part of parts) {
        this.place(offset, target, x, y, scale, part);
        offset += VALUES;
      }
    }
    this.device.queue.writeBuffer(buffer, 0, this.data, 0, offset);
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: target.createView(), loadOp: 'load', storeOp: 'store' }],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.binding);
    pass.setVertexBuffer(0, buffer);
    pass.draw(4, count);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }

  destroy(): void {
    this.instances?.destroy();
    this.instances = null;
    this.data = new Float32Array(0);
  }

  private reserve(count: number): GPUBuffer {
    if (this.instances && this.data.length >= count * VALUES) return this.instances;
    const limit = Math.floor(this.device.limits.maxBufferSize / STRIDE);
    if (count > limit) throw new RangeError('Too many sprite strips for one buffer');
    const capacity = Math.min(count * 2, limit);
    this.data = new Float32Array(capacity * VALUES);
    this.instances?.destroy();
    this.instances = this.device.createBuffer({
      size: this.data.byteLength,
      usage: BUFFER_USAGE.vertex | BUFFER_USAGE.copyDestination,
    });
    return this.instances;
  }

  private place(offset: number, target: GPUTexture, x: number, y: number, scale: number, part: SpriteCrop): void {
    const { x: left, y: top, w, h, px, py } = part;
    if (
      !Number.isInteger(left) ||
      !Number.isInteger(top) ||
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      !Number.isFinite(px) ||
      !Number.isFinite(py) ||
      left < 0 ||
      top < 0 ||
      w <= 0 ||
      h <= 0 ||
      left + w > this.sheet.width ||
      top + h > this.sheet.height
    ) {
      throw new RangeError('Invalid sprite crop or anchor');
    }
    // Snap shared edges once in target pixels. Rounding each strip's height independently can open a seam.
    this.data[offset] = (2 * Math.round(x - px * scale)) / target.width - 1;
    this.data[offset + 1] = 1 - (2 * Math.round(y - py * scale)) / target.height;
    this.data[offset + 2] = (2 * Math.round(x + (w - px) * scale)) / target.width - 1;
    this.data[offset + 3] = 1 - (2 * Math.round(y + (h - py) * scale)) / target.height;
    this.data[offset + 4] = left;
    this.data[offset + 5] = top;
    this.data[offset + 6] = w;
    this.data[offset + 7] = h;
  }
}
