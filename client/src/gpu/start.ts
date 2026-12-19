import type { Line } from '../platform/words.ts';

/** Why the GPU cannot draw the game, as the line a player reads. */
export class GpuRefused extends Error {
  override readonly name = 'GpuRefused';
  readonly line: Line;

  constructor(line: Line, detail: string) {
    super(detail);
    this.line = line;
  }
}

/** How long the browser has to answer each ask for the GPU, milliseconds. A GPU or driver that hangs never answers,
 *  which would leave the page blank; past this it is refused as a graphics card the browser cannot use. Long enough
 *  that a slow machine starting its GPU cold is not refused, short enough that no player waits long on a blank page. */
export const GPU_ANSWER_MS = 10_000;

/**
 * Asks the browser for a graphics device. Asked as the game's thread starts, before the game's own code has loaded,
 * so the two come at once; each ask has `GPU_ANSWER_MS` to answer. The GPU's clock (`timestamp-query`) is asked for
 * where the adapter has one: the readout times the GPU's work with it. No higher limits are asked: every device has
 * the defaults, and the canvas is sized to the device's own (`fitted`).
 */
export async function requestDevice(navigator: { readonly gpu?: GPU | undefined }): Promise<GPUDevice> {
  if (!navigator.gpu) throw new GpuRefused('noWebGpu', 'this browser has no navigator.gpu');
  const adapter = await answered(
    navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }),
    'requestAdapter',
  );
  if (!adapter) throw new GpuRefused('noAdapter', 'requestAdapter found no adapter');
  const requiredFeatures: GPUFeatureName[] = adapter.features.has('timestamp-query') ? ['timestamp-query'] : [];
  return answered(adapter.requestDevice({ requiredFeatures }), 'requestDevice');
}

/** What `asked` answers, or the GPU refused once `GPU_ANSWER_MS` pass with no answer. */
async function answered<T>(asked: Promise<T>, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_answer, refuse) => {
    const why = new GpuRefused('noAdapter', `${what} gave no answer in ${GPU_ANSWER_MS} ms`);
    timer = setTimeout(() => refuse(why), GPU_ANSWER_MS);
  });
  try {
    return await Promise.race([asked, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The canvas's WebGPU surface, set to draw with `device` in the screen's own format. */
export function configureCanvas(
  device: GPUDevice,
  canvas: OffscreenCanvas,
  alphaMode: GPUCanvasAlphaMode = 'opaque',
): GPUCanvasContext {
  // TypeScript types a canvas's context as the union of every kind it may be; only WebGPU's is drawn on here.
  const context = canvas.getContext('webgpu');
  if (!(context instanceof GPUCanvasContext)) throw new GpuRefused('noWebGpu', 'the canvas has no WebGPU context');
  context.configure({ device, format: navigator.gpu.getPreferredCanvasFormat(), alphaMode });
  return context;
}

/** The most WebGPU errors reported; a part that fails each frame is reported the first time only. */
const MOST_TOLD = 20;

/** What the device tells the game: lost, with nothing left to draw with, or an error no one caught. */
export interface DeviceWatch {
  lost(why: string): void;
  fault(error: Error): void;
}

/**
 * Watches `device` for its loss and its uncaught errors. Every loss is told, whatever reason the browser gives: the
 * game never destroys its own device, and a browser may give `destroyed` for one it dropped itself. WebGPU may hand
 * out a device already lost in place of refusing one, which is told the same way. A validation error drops the work
 * it was in without a word, so each is told once, and a picture that stops says why.
 */
export function watchDevice(device: Pick<GPUDevice, 'lost' | 'addEventListener'>, watch: DeviceWatch): void {
  void device.lost.then((lost) => watch.lost(`${lost.reason}: ${lost.message || 'no reason given'}`));
  const told = new Set<string>();
  device.addEventListener('uncapturederror', (event) => {
    const { message } = event.error;
    if (told.size >= MOST_TOLD || told.has(message)) return;
    told.add(message);
    watch.fault(new Error(`WebGPU: ${message}`));
  });
}
