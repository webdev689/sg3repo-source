// The Hollow Orbit's three canvases, stacked as its page stacked them, drawn into the game's one canvas: the stage's
// colour, then the world (`#screen`, 768×432, its pixels kept square), the Keel's picture (`#bridge`, the same) and
// the 2D layer (`#overlay`, 1536×864, smoothed as a browser scales a canvas). The world and the Keel draw into their
// textures; the 2D layer is copied in after each paint. Every frame redraws the stack, so a resized canvas is filled.
import { configureCanvas } from '../gpu/start.ts';
import { TEXTURE_USAGE } from '../gpu/usage.ts';

/** A texture drawn across the whole canvas, from its premultiplied colour over what is below. */
export const LAYER_SHADER = /* wgsl */ `
struct Out {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var sampled: sampler;

@vertex fn across(@builtin(vertex_index) i: u32) -> Out {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var out: Out;
  out.at = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  out.uv = vec2f(p.x, 1.0 - p.y);
  return out;
}

@fragment fn shown(in: Out) -> @location(0) vec4f {
  return textureSample(picture, sampled, in.uv);
}
`;

/** The stage's colour under the canvases, `#050a11`. */
const STAGE: GPUColor = [5 / 255, 10 / 255, 17 / 255, 1];

/** Which canvases show this frame, as the scene's paint says (`Shown`). */
export interface Showing {
  readonly screenHidden: boolean;
  readonly bridgeHidden: boolean;
}

/** The world's size, and the Keel's, in pixels: the one place the picture is sized. */
export const WORLD = { width: 768, height: 432 } as const;
/** How many of the 2D layer's pixels make one of the world's: its one transform. */
export const OVERLAY_SCALE = 2;
const OVERLAY = [WORLD.width * OVERLAY_SCALE, WORLD.height * OVERLAY_SCALE] as const;

/** The reference's canvases, stacked in the game's one canvas, which it configures. */
export class Layers {
  /** The world's texture and the Keel's, which their renderers draw into. */
  readonly world: GPUTexture;
  readonly bridge: GPUTexture;
  /** The 2D layer, drawn at 2× through its transform with smoothing off, as the reference set it. */
  readonly ctx: OffscreenCanvasRenderingContext2D;
  private readonly overlay: GPUTexture;
  private readonly canvas: OffscreenCanvasRenderingContext2D['canvas'];
  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;
  private readonly pipeline: GPURenderPipeline;
  private readonly groups: readonly [GPUBindGroup, GPUBindGroup, GPUBindGroup];

  /** The stack on `device`, shown on `canvas`, which it configures. */
  constructor(device: GPUDevice, canvas: OffscreenCanvas) {
    this.device = device;
    this.context = configureCanvas(device, canvas);
    const texture = (width: number, height: number, usage: number) =>
      device.createTexture({
        size: [width, height],
        format: 'rgba8unorm',
        usage: TEXTURE_USAGE.textureBinding | usage,
      });
    this.world = texture(WORLD.width, WORLD.height, TEXTURE_USAGE.renderAttachment);
    this.bridge = texture(WORLD.width, WORLD.height, TEXTURE_USAGE.renderAttachment);
    this.overlay = texture(...OVERLAY, TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment);
    const drawn = new OffscreenCanvas(...OVERLAY).getContext('2d');
    if (!drawn) throw new Error('the 2D layer has no context');
    drawn.setTransform(OVERLAY_SCALE, 0, 0, OVERLAY_SCALE, 0, 0);
    drawn.imageSmoothingEnabled = false;
    [this.ctx, this.canvas] = [drawn, drawn.canvas];
    const module = device.createShaderModule({ code: LAYER_SHADER });
    this.pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'across' },
      fragment: {
        module,
        entryPoint: 'shown',
        targets: [
          {
            format: navigator.gpu.getPreferredCanvasFormat(),
            blend: {
              color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
            },
          },
        ],
      },
    });
    const square = device.createSampler({ magFilter: 'nearest', minFilter: 'nearest' });
    const smooth = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    const group = (picture: GPUTexture, sampler: GPUSampler) =>
      device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: picture.createView() },
          { binding: 1, resource: sampler },
        ],
      });
    this.groups = [group(this.world, square), group(this.bridge, square), group(this.overlay, smooth)];
  }

  /** The 2D layer as last painted, into its texture. */
  painted(): void {
    this.device.queue.copyExternalImageToTexture(
      { source: this.canvas },
      { texture: this.overlay, premultipliedAlpha: true },
      OVERLAY,
    );
  }

  /** Draws the stack on the canvas, with the canvases `showing` shows, its pass timed by `writes` where given. */
  draw(showing: Showing, writes?: GPURenderPassTimestampWrites): void {
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view: this.context.getCurrentTexture().createView(), loadOp: 'clear', clearValue: STAGE, storeOp: 'store' },
      ],
      ...(writes && { timestampWrites: writes }),
    });
    pass.setPipeline(this.pipeline);
    const [world, bridge, overlay] = this.groups;
    for (const [group, hidden] of [
      [world, showing.screenHidden],
      [bridge, showing.bridgeHidden],
      [overlay, false],
    ] as const) {
      if (hidden) continue;
      pass.setBindGroup(0, group);
      pass.draw(3);
    }
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }
}
