// The opening's picture, drawn with WebGPU: each frame of the film (1536 × 864) copied whole into a texture, then
// drawn across the player's canvas at the screen's own size with its pixels square and even, where the page's own
// scaling, at a factor that is seldom whole, made some film pixels wider than others and the pans crawl. The page
// sizes the canvas to cover the screen, cut a little at its edges. Its device is the opening's alone, given back when
// it ends, before the game's thread asks for its own.
import { fitted } from '../platform/canvasSize.ts';
import { CRISP } from '../platform/crisp.ts';
import { GPU_ANSWER_MS, inTime } from '../platform/gpuAnswer.ts';
import { watchCanvas } from './canvasView.ts';

/** The size of the film's frames. */
export const FILM = { width: 1536, height: 864 } as const;

/** A film frame drawn across the canvas. */
export const FILM_SHADER = /* wgsl */ `
@group(0) @binding(0) var frame: texture_2d<f32>;
@group(0) @binding(1) var filtered: sampler;
struct Across { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn across(@builtin(vertex_index) i: u32) -> Across {
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
  return Across(vec4f(p.x*2.-1.,1.-p.y*2.,0.,1.),p);
}
${CRISP}
@fragment fn shown(at: Across) -> @location(0) vec4f { return crisp(frame,filtered,at.uv); }
`;

/** The opening's picture on `canvas`, once a device is had; null where WebGPU gives none. */
export async function openPicture(canvas: HTMLCanvasElement): Promise<Picture | null> {
  // A GPU that never answers ends the opening, as the game's own ask then refuses it, rather than leave a blank page.
  const late = (what: string) => new Error(`${what} gave no answer in ${GPU_ANSWER_MS} ms`);
  const adapter = await inTime(navigator.gpu.requestAdapter(), late('requestAdapter'));
  const device = adapter && (await inTime(adapter.requestDevice(), late('requestDevice')));
  // The DOM's types name no WebGPU context for an element's canvas, only for one handed off.
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!device || !context) return null;
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  const unwatch = watchCanvas(canvas, (view) => {
    const { width, height } = fitted(view, device.limits.maxTextureDimension2D);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  });
  return new Picture(device, context, format, unwatch);
}

export class Picture {
  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;
  private readonly frame: GPUTexture;
  private readonly pipeline: GPURenderPipeline;
  private readonly group: GPUBindGroup;
  private readonly unwatch: () => void;

  constructor(device: GPUDevice, context: GPUCanvasContext, format: GPUTextureFormat, unwatch: () => void) {
    this.device = device;
    this.context = context;
    this.unwatch = unwatch;
    // A copy from a video is drawn into its texture, which WebGPU allows only into one a pass may draw to:
    // TEXTURE_BINDING, COPY_DST and RENDER_ATTACHMENT, by the specification's values.
    this.frame = device.createTexture({ size: [FILM.width, FILM.height], format, usage: 0x04 | 0x02 | 0x10 });
    const module = device.createShaderModule({ code: FILM_SHADER });
    this.pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'across' },
      fragment: { module, entryPoint: 'shown', targets: [{ format }] },
    });
    this.group = device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: this.frame.createView() },
        { binding: 1, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
      ],
    });
  }

  private staging?: OffscreenCanvasRenderingContext2D;

  /** Some decoders expose a video frame to Canvas2D but cannot import it into this GPU directly. */
  paint(video: GPUCopyExternalImageSource & CanvasImageSource): void {
    this.copy(video);
    const encoder = this.device.createCommandEncoder();
    const view = this.context.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.group);
    pass.draw(3);
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }

  private copy(video: GPUCopyExternalImageSource & CanvasImageSource): void {
    const target = { texture: this.frame };
    if (!this.staging) {
      try {
        this.device.queue.copyExternalImageToTexture({ source: video }, target, FILM);
        return;
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'OperationError') throw error;
        const staging = new OffscreenCanvas(FILM.width, FILM.height).getContext('2d', { alpha: false });
        if (!staging) throw error;
        this.staging = staging;
      }
    }
    this.staging.drawImage(video, 0, 0, FILM.width, FILM.height);
    this.device.queue.copyExternalImageToTexture({ source: this.staging.canvas }, target, FILM);
  }

  /** Gives the device back. */
  close(): void {
    this.unwatch();
    this.context.unconfigure();
    this.device.destroy();
  }
}
