// The Hollow Orbit's three canvases, stacked as its page stacked them, drawn into the game's one canvas: the stage's
// colour, then the world (`#screen`, its pixels kept square), the Keel's picture (`#bridge`, the same size) and the
// 2D layer (`#overlay`, twice the size, smoothed as a browser scales a canvas). Each is sized by the screen's shape,
// 768×432 and 1536×864 at 16∶9 as the reference sized them, and sized again as the screen changes. The world and the
// Keel draw into their textures; the 2D layer is copied in after each paint. Every frame redraws the stack, so a
// resized canvas is filled.
import { configureCanvas } from '../gpu/start.ts';
import { TEXTURE_USAGE } from '../gpu/usage.ts';
import { REF_SCREEN, type Screen } from '../mission/scene/screen.ts';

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

/** How many of the 2D layer's pixels make one of the world's: its one transform. */
export const OVERLAY_SCALE = 2;

/** The reference's canvases, stacked in the game's one canvas, which it configures. */
export class Layers {
  /** The world's texture and the Keel's, which their renderers draw into: the screen's size, in logical pixels. */
  world: GPUTexture;
  bridge: GPUTexture;
  /** The 2D layer, drawn at 2× through its transform with smoothing off, as the reference set it. */
  readonly ctx: OffscreenCanvasRenderingContext2D;
  private overlay: GPUTexture;
  private readonly canvas: OffscreenCanvasRenderingContext2D['canvas'];
  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;
  private readonly pipeline: GPURenderPipeline;
  private readonly square: GPUSampler;
  private readonly smooth: GPUSampler;
  private groups: readonly [GPUBindGroup, GPUBindGroup, GPUBindGroup];

  /** The stack on `device`, shown on `canvas`, which it configures, sized for the reference's screen until `fit`. */
  constructor(device: GPUDevice, canvas: OffscreenCanvas) {
    this.device = device;
    this.context = configureCanvas(device, canvas);
    const drawn = new OffscreenCanvas(1, 1).getContext('2d');
    if (!drawn) throw new Error('the 2D layer has no context');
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
    this.square = device.createSampler({ magFilter: 'nearest', minFilter: 'nearest' });
    this.smooth = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    [this.world, this.bridge, this.overlay, this.groups] = this.sized(REF_SCREEN);
  }

  /** Sizes the stack for `screen`, where its size changed: the world and the Keel at its size, the 2D layer at twice
   *  it, cleared and its transform set again. Whether it changed, leaving the layers to be painted again. */
  fit(screen: Screen): boolean {
    if (this.world.width === screen.width && this.world.height === screen.height) return false;
    for (const texture of [this.world, this.bridge, this.overlay]) texture.destroy();
    [this.world, this.bridge, this.overlay, this.groups] = this.sized(screen);
    return true;
  }

  /** The textures for `screen`, and the bind groups the stack draws them through; the 2D layer sized to match. */
  private sized({ width, height }: Screen) {
    const texture = (scale: number, usage: number) =>
      this.device.createTexture({
        size: [width * scale, height * scale],
        format: 'rgba8unorm',
        usage: TEXTURE_USAGE.textureBinding | usage,
      });
    const world = texture(1, TEXTURE_USAGE.renderAttachment);
    const bridge = texture(1, TEXTURE_USAGE.renderAttachment);
    const overlay = texture(OVERLAY_SCALE, TEXTURE_USAGE.copyDestination | TEXTURE_USAGE.renderAttachment);
    [this.canvas.width, this.canvas.height] = [overlay.width, overlay.height];
    this.ctx.setTransform(OVERLAY_SCALE, 0, 0, OVERLAY_SCALE, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    const group = (picture: GPUTexture, sampler: GPUSampler) =>
      this.device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: picture.createView() },
          { binding: 1, resource: sampler },
        ],
      });
    const groups = [group(world, this.square), group(bridge, this.square), group(overlay, this.smooth)] as const;
    return [world, bridge, overlay, groups] as const;
  }

  /** The 2D layer as last painted, into its texture. */
  painted(): void {
    this.device.queue.copyExternalImageToTexture(
      { source: this.canvas },
      { texture: this.overlay, premultipliedAlpha: true },
      [this.overlay.width, this.overlay.height],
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
