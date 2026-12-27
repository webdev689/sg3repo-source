// The game and the Keel render into the scene canvas. The browser composites the independent HUD above it.
// Only the hull crossing and the transfer scan need a transparent foreground above the HUD. It occupies a
// single transparent pixel while idle, with no repeated draws. No frame uploads a copy of the HUD.
import type { Stamps } from '../gpu/gpuTimer.ts';
import { configureCanvas } from '../gpu/start.ts';
import { CRISP } from '../platform/crisp.ts';
import { TRANSMIT } from '../gpu/passage.ts';
import { BUFFER_USAGE, TEXTURE_USAGE } from '../gpu/usage.ts';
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

${CRISP}
@fragment fn shown(in: Out) -> @location(0) vec4f {
  return crisp(picture, sampled, in.uv);
}

${TRANSMIT}
@group(0) @binding(2) var<uniform> phase: vec4f;

// The signal is affine in the underlying view. Evaluate black and white once
// to get premultiplied colour and opacity over the completed stack, HUD included.
@fragment fn transfer(in: Out) -> @location(0) vec4f {
  let dark=transmit(vec3f(0.),in.uv,phase.x,phase.y,phase.z);
  let bright=transmit(vec3f(1.),in.uv,phase.x,phase.y,phase.z);
  return vec4f(dark,clamp(1.-(bright.x-dark.x),0.,1.));
}
`;

/** The stage's colour under the canvases, `#050a11`. */
const STAGE: GPUColor = [5 / 255, 10 / 255, 17 / 255, 1];

/** Which canvases show this frame, as the scene's paint says (`Shown`). */
export interface Showing {
  readonly screenHidden: boolean;
  readonly bridgeHidden: boolean;
  readonly crossing?: boolean;
}

/** How many of the 2D layer's pixels make one of the world's: its one transform. */
export const OVERLAY_SCALE = 2;

/** The canvases for the scene, HUD and foreground effects. */
export class Layers {
  /** The world's texture and the Keel's, which their renderers draw into: the screen's size, in logical pixels. */
  world: GPUTexture;
  bridge: GPUTexture;
  /** The 2D layer, drawn at 2× through its transform with smoothing off, as the reference set it. */
  readonly ctx: OffscreenCanvasRenderingContext2D;
  private readonly overlay: OffscreenCanvas;
  private readonly foreground: OffscreenCanvas;
  private front: GPUCanvasContext | null = null;
  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;
  private readonly pipeline: GPURenderPipeline;
  private readonly transfer: GPURenderPipeline;
  private readonly phase: GPUBuffer;
  private readonly passGroup: GPUBindGroup;
  private readonly even: GPUSampler;
  private groups: readonly [GPUBindGroup, GPUBindGroup];
  /** The foreground's picture at the layers' size, drawn across the foreground at the screen's size. */
  private held?: { texture: GPUTexture; group: GPUBindGroup };
  private readonly screen: OffscreenCanvas;

  /** The stack on `device`, shown on `canvas`, which it configures, with the 2D layer on `overlay`, sized for the
   *  reference's screen until `fit`. */
  constructor(device: GPUDevice, canvas: OffscreenCanvas, overlay: OffscreenCanvas, foreground: OffscreenCanvas) {
    this.foreground = foreground;
    foreground.width = foreground.height = 1;
    this.screen = canvas;
    this.device = device;
    this.context = configureCanvas(device, canvas);
    const drawn = overlay.getContext('2d');
    if (!drawn) throw new Error('the 2D layer has no context');
    [this.ctx, this.overlay] = [drawn, overlay];
    const module = device.createShaderModule({ code: LAYER_SHADER });
    const pipeline = (entryPoint: string) =>
      device.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'across' },
        fragment: {
          module,
          entryPoint,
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
    this.pipeline = pipeline('shown');
    this.transfer = pipeline('transfer');
    this.phase = device.createBuffer({ size: 16, usage: BUFFER_USAGE.uniform | BUFFER_USAGE.copyDestination });
    this.passGroup = device.createBindGroup({
      layout: this.transfer.getBindGroupLayout(0),
      entries: [{ binding: 2, resource: { buffer: this.phase } }],
    });
    this.even = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    [this.world, this.bridge, this.groups] = this.sized(REF_SCREEN);
  }

  /** Sizes the stack for `screen`, where its size changed: the world and the Keel at its size, the 2D layer at twice
   *  it, cleared and its transform set again. Whether it changed, leaving the layers to be painted again. */
  fit(screen: Screen): boolean {
    if (this.world.width === screen.width && this.world.height === screen.height) return false;
    for (const texture of [this.world, this.bridge]) texture.destroy();
    [this.world, this.bridge, this.groups] = this.sized(screen);
    return true;
  }

  /** Sizes the 2D layer for a screen `width` by `height`, which clears it and whatever its context had saved. */
  private clear(width: number, height: number) {
    [this.overlay.width, this.overlay.height] = [width * OVERLAY_SCALE, height * OVERLAY_SCALE];
    this.ctx.setTransform(OVERLAY_SCALE, 0, 0, OVERLAY_SCALE, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** The 2D layer as new at its size: a drawing that failed part-way leaves its own transforms on it. */
  recover() {
    this.clear(this.world.width, this.world.height);
  }

  /** The textures for `screen`, and the bind groups the stack draws them through; the 2D layer sized to match. */
  private sized({ width, height }: Screen) {
    const texture = () =>
      this.device.createTexture({
        size: [width, height],
        format: 'rgba8unorm',
        usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.renderAttachment,
      });
    const [world, bridge] = [texture(), texture()];
    this.clear(width, height);
    const group = (picture: GPUTexture, sampler: GPUSampler) =>
      this.device.createBindGroup({
        layout: this.pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: picture.createView() },
          { binding: 1, resource: sampler },
        ],
      });
    const groups = [group(world, this.even), group(bridge, this.even)] as const;
    return [world, bridge, groups] as const;
  }

  /** The foreground's held picture, made again at the layers' size where it changed. */
  private heldAtSize() {
    const { width, height } = this.world;
    if (this.held?.texture.width === width && this.held.texture.height === height) return this.held;
    this.held?.texture.destroy();
    const texture = this.device.createTexture({
      size: [width, height],
      format: navigator.gpu.getPreferredCanvasFormat(),
      usage: TEXTURE_USAGE.textureBinding | TEXTURE_USAGE.renderAttachment,
    });
    const group = this.device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: texture.createView() },
        { binding: 1, resource: this.even },
      ],
    });
    return (this.held = { texture, group });
  }

  /** The navigation table takes the same native canvas as the game. Retire any transfer
   * cover left above it before the chart takes its first frame. */
  chart(stamps: Stamps): GPUTexture {
    if (this.front && (this.foreground.width !== 1 || this.foreground.height !== 1))
      this.draw({ screenHidden: true, bridgeHidden: true }, stamps);
    return this.context.getCurrentTexture();
  }

  /** The crossing passes in front of the film. The scan also covers any on-screen prompts or subtitles. */
  draw(showing: Showing, stamps: Stamps, transferAge = -1, steady = false): void {
    const encoder = this.device.createCommandEncoder();
    const begin = (context: GPUCanvasContext, clearValue: GPUColor) => {
      const writes = stamps();
      return encoder.beginRenderPass({
        colorAttachments: [
          { view: context.getCurrentTexture().createView(), loadOp: 'clear', clearValue, storeOp: 'store' },
        ],
        ...(writes && { timestampWrites: writes }),
      });
    };
    const [world, bridge] = this.groups;
    const scene = begin(this.context, STAGE);
    scene.setPipeline(this.pipeline);
    if (!showing.screenHidden) {
      scene.setBindGroup(0, world);
      scene.draw(3);
    }
    if (!showing.bridgeHidden && !showing.crossing) {
      scene.setBindGroup(0, bridge);
      scene.draw(3);
    }
    scene.end();

    const crossing = showing.crossing && !showing.bridgeHidden;
    if (crossing || transferAge >= 0) {
      // Drawn at the layers' size, as the reference drew it, then across the screen with even pixels like the rest.
      const held = this.heldAtSize();
      const writes = stamps();
      const ahead = encoder.beginRenderPass({
        colorAttachments: [
          { view: held.texture.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' },
        ],
        ...(writes && { timestampWrites: writes }),
      });
      if (crossing) {
        ahead.setPipeline(this.pipeline);
        ahead.setBindGroup(0, bridge);
        ahead.draw(3);
      }
      if (transferAge >= 0) {
        this.device.queue.writeBuffer(
          this.phase,
          0,
          new Float32Array([transferAge, Number(steady), this.world.width / this.world.height, 0]),
        );
        ahead.setPipeline(this.transfer);
        ahead.setBindGroup(0, this.passGroup);
        ahead.draw(3);
      }
      ahead.end();
      if (this.foreground.width !== this.screen.width) this.foreground.width = this.screen.width;
      if (this.foreground.height !== this.screen.height) this.foreground.height = this.screen.height;
      this.front ??= configureCanvas(this.device, this.foreground, 'premultiplied');
      const front = begin(this.front, [0, 0, 0, 0]);
      front.setPipeline(this.pipeline);
      front.setBindGroup(0, held.group);
      front.draw(3);
      front.end();
    } else if (this.front && (this.foreground.width !== 1 || this.foreground.height !== 1)) {
      // The page can keep compositing the last frame from an unconfigured offscreen canvas.
      // Present an explicitly transparent pixel once, even when the last scan was at full cover.
      this.foreground.width = this.foreground.height = 1;
      begin(this.front, [0, 0, 0, 0]).end();
    }
    this.device.queue.submit([encoder.finish()]);
  }
}
