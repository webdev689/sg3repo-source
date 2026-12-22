import { drawFoundryReel } from '../mission/arms/foundryReel.ts';
import { Keel } from '../mission/keel/keel.ts';
import type { FoundryFilm } from '../platform/foundry.ts';
import type { Sound } from '../platform/platform.ts';

/** Run the selected short film on the existing frame clock. The ship gets a
 * single full-resolution render into its own canvas, with no GPU readback. */
export class FoundryPlayer {
  private film: FoundryFilm | null = null;
  private start = 0;
  private previous = -1;
  private ready = false;
  private elapsed = 0;
  private session: number | undefined;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly sound: Sound;

  constructor(device: GPUDevice, format: GPUTextureFormat, sound: Sound) {
    this.device = device;
    this.format = format;
    this.sound = sound;
  }

  draw(film: FoundryFilm | null | undefined, now: number, steady: boolean, shake = 1) {
    if (this.film !== (film ?? null)) {
      if (this.film?.mode === 'ship') (this.film.canvas.getContext('webgpu') as GPUCanvasContext | null)?.unconfigure();
      this.film = film ?? null;
      // A repaint replaces the canvas. Retain the last visible frame on
      // pause, resume or mute, even if a detach arrived between canvases.
      if (film && this.session !== film.session) {
        this.session = film.session;
        this.elapsed = film.paused ? 0.44 : 0;
      }
      this.start = now - this.elapsed * 1000;
      this.previous = -1;
      this.ready = false;
    }
    if (!film || (this.ready && (film.mode === 'ship' || film.paused))) return;
    const { canvas, faction, vessel, livery } = film;
    if (film.mode === 'ship') {
      const gpu = canvas.getContext('webgpu') as GPUCanvasContext | null;
      if (!gpu) return;
      gpu.configure({ device: this.device, format: this.format, alphaMode: 'premultiplied' });
      Keel.ship(2, gpu.getCurrentTexture(), { intro: { vessel, livery }, pledge: faction });
      this.ready = true;
      return;
    }
    const frame = Math.floor((now - this.start) * 0.03);
    if (frame === this.previous) return;
    this.previous = frame;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const elapsed = this.ready ? (now - this.start) / 1000 : this.elapsed;
    const report =
      film.sound && !film.paused && this.ready
        ? {
            after: this.elapsed,
            emit: (voice: string, ignition: number) => {
              // The regular beforeDraw flush already ran. Send the report with
              // this rendered frame, timestamped on the shared time origin.
              this.sound.score({
                kind: 'foundryShot',
                id: film.id,
                voice,
                at: performance.timeOrigin + this.start + ignition * 1000,
              });
              this.sound.flush();
            },
          }
        : undefined;
    const rendered = drawFoundryReel(ctx, faction, elapsed, film.variant, steady, report, shake);
    if (!rendered) return;
    this.elapsed = elapsed;
    if (!this.ready) {
      this.ready = true;
      this.start = now - elapsed * 1000;
      this.previous = Math.floor(elapsed * 30);
    }
  }
}
