// The opening's picture, drawn with WebGPU: each frame of the film copied whole into the player's canvas, its own
// size (384 × 216), which the page scales up by whole pixels as the player's style does. Its device is the opening's
// alone, given back when it ends, before the game's thread asks for its own.

/** The size of the film's frames, and of the canvas they are copied into. */
export const FILM = { width: 384, height: 216 } as const;

/** The opening's picture on `canvas`, once a device is had; null where WebGPU gives none. */
export async function openPicture(canvas: HTMLCanvasElement): Promise<Picture | null> {
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter?.requestDevice();
  // The DOM's types name no WebGPU context for an element's canvas, only for one handed off.
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!device || !context) return null;
  context.configure({
    device,
    format: navigator.gpu.getPreferredCanvasFormat(),
    alphaMode: 'opaque',
    // Copied into (COPY_DST, 0x02), never drawn on with a pipeline, though a canvas's texture is always one a pass may
    // draw to (RENDER_ATTACHMENT, 0x10): the specification's values, as TypeScript declares no constants for them.
    usage: 0x10 | 0x02,
  });
  return new Picture(device, context);
}

export class Picture {
  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;

  constructor(device: GPUDevice, context: GPUCanvasContext) {
    this.device = device;
    this.context = context;
  }

  /** Shows the frame the film's `video` holds now; the canvas keeps it until the next. */
  paint(video: GPUCopyExternalImageSource): void {
    this.device.queue.copyExternalImageToTexture(
      { source: video },
      { texture: this.context.getCurrentTexture() },
      FILM,
    );
  }

  /** Gives the device back. */
  close(): void {
    this.context.unconfigure();
    this.device.destroy();
  }
}
