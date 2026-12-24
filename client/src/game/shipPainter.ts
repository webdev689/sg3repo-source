// Draws the vessel into the window the large screen has on it, as the player tries it there.
import { Inspection } from '../mission/keel/inspection.ts';
import { Keel, type Registry } from '../mission/keel/keel.ts';
import type { ShipShown, ShipWindow } from '../platform/operations.ts';

export class ShipPainter {
  private canvas: OffscreenCanvas | null = null;
  private context: GPUCanvasContext | null = null;
  private inspection = new Inspection();
  private drawn = '';
  private holding = false;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    [this.device, this.format] = [device, format];
  }

  /** Whether the deck behind the screen keeps its last picture: from the second frame it is open, as the first still
   *  has to clear the station's prompt. */
  holds(open: boolean): boolean {
    const held = open && this.holding;
    this.holding = open;
    return held;
  }

  /** Draws `shown` into `window` at `now`, milliseconds. A `steady` picture is drawn again only as it changes. */
  draw(
    window: ShipWindow | null | undefined,
    shown: ShipShown | null,
    pledge: NonNullable<Registry['pledge']> | null,
    now: number,
    steady: boolean,
  ): void {
    if (this.canvas !== (window?.canvas ?? null)) this.take(window?.canvas ?? null);
    // A window the page hides, for a tab without the ship, has no size.
    if (!window?.width || !window.height || !shown || !this.context) return;
    const { canvas, width, height } = window;
    const { part, vessel, livery, modules } = shown;
    const picture = JSON.stringify([shown, pledge, width, height]);
    if (steady && picture === this.drawn) return;
    this.drawn = picture;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const camera = this.inspection.camera(part, now / 1000, width / height, steady);
    Keel.inspect(camera, this.context.getCurrentTexture(), { intro: { vessel, livery, modules }, pledge });
  }

  private take(canvas: OffscreenCanvas | null): void {
    this.context?.unconfigure();
    [this.canvas, this.context, this.drawn] = [canvas, null, ''];
    this.inspection = new Inspection();
    if (!canvas) return;
    this.context = canvas.getContext('webgpu') as GPUCanvasContext | null;
    this.context?.configure({ device: this.device, format: this.format, alphaMode: 'premultiplied' });
  }
}
