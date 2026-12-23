// Search Four's last photograph. This is the local epilogue of the first visit
// to Sol Court. It cannot modify the pilot file, travel, or send network traffic.
import { C } from '../mission/arms/painter.ts';
import { fieldPen } from '../mission/scene/gear.ts';
import { drawPrompt } from '../mission/scene/prompt.ts';
import type { HomeFrame } from './homeInput.ts';

type Ink = OffscreenCanvasRenderingContext2D;
type Spot = { x: number; z: number };
type Input = Pick<HomeFrame, 'time' | 'use' | 'photoClick'>;

function riverBend() {
  const image = new OffscreenCanvas(96, 54);
  const ctx = image.getContext('2d')!;
  const rect = (colour: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };
  rect('#f3b47c', 0, 0, 96, 54);
  rect('#987e87', 0, 0, 96, 5);
  rect('#c58978', 0, 5, 96, 4);
  rect('#ffd595', 0, 14, 96, 7);
  for (let i = -6; i <= 6; i++) {
    const width = Math.round(Math.sqrt(36 - i * i));
    rect('#fff6cf', 70 - width, 13 + i, 2 * width + 1, 1);
  }
  for (let x = 0; x < 96; x++) {
    const y = Math.round(16 + 3 * Math.sin(x * 0.13) - 2 * Math.cos(x * 0.04) + Math.sin(x * 0.55));
    rect('#906374', x, y, 1, 20);
    const ridge = Math.round(22 + 3 * Math.sin(x * 0.077) + Math.sin(x * 0.39));
    rect('#5b4957', x, ridge, 1, 23);
    rect('#423b42', x, 33 + Math.round(2 * Math.sin(x * 0.14)), 1, 22);
  }
  // A bend of the red river just below the garden wall.
  for (let y = 0; y < 17; y++) {
    const bank = 62 - Math.round(0.27 * y * y);
    rect('#9b4246', bank, 37 + y, y * 3 + 12, 1);
    rect('#f48961', bank + 2 + (y % 5), 37 + y, 6 + (y % 3), 1);
    rect('#da674d', bank + 10 + (y % 2), 37 + y, y * 2, 1);
  }
  rect('#ba8465', 13, 24, 33, 12);
  rect('#7c5550', 35, 24, 11, 12);
  rect('#492f36', 17, 14, 3, 7);
  for (let i = 0; i < 8; i++) rect('#352c39', 17 - i, 17 + i, 25 + i * 2, 1);
  rect('#e8ac71', 16, 17, 26, 1);
  for (const x of [16, 24, 37]) {
    rect('#392b39', x, 27, 5, 6);
    rect('#ffd381', x + 1, 28, 1, 3);
    rect('#f28f58', x + 3, 28, 1, 3);
  }
  for (const x of [44, 86]) rect('#332934', x, 20, 2, 18);
  for (let x = 44; x <= 86; x++) rect('#49333b', x, 22 + Math.round(Math.sin((x - 44) * 0.075) * 3), 1, 1);
  for (let x = 0; x < 19; x++) {
    rect(x % 6 === 1 ? '#4995b5' : x % 6 === 4 ? '#255583' : '#3372a4', 55 + x, 25, 1, 10 + (x % 7 < 3 ? 1 : 0));
    rect('#99ced6', 55 + x, 25, 1, 1);
  }
  for (const x of [56, 72]) rect('#f4cf91', x, 24, 1, 3);
  for (let i = 0; i < 17; i++) rect('#272633', (i * 7) % 98, 52 - ((i * 3) % 5), 1 + (i % 3), 8);
  return image;
}

// Touch reserves the left side for the stick and the top right for Leave.
// Keep the whole print in the region where a short tap actually interacts.
export function photoFrame(w: number, h: number, touch: boolean, safe: readonly number[] = []) {
  const [safeTop = 0, right = 0, , left = 0] = safe;
  const width = w - left - right;
  const scale = Math.min(width / (touch ? 720 : 476), Math.max(1, h / 620));
  const x = Math.round(left + (touch ? width * 0.95 - 351 * scale : width * 0.05));
  const y = Math.round(Math.max(59, safeTop, h * (touch ? 0.157 : 0.104)));
  return { x, y, scale };
}

export class Photograph {
  private sent: number | undefined;
  private heard = false;
  private print?: OffscreenCanvas;
  private offered = false;

  update({ time, use, photoClick }: Input, { x, z }: Spot, station: number, busy: boolean) {
    if (!photoClick) return;
    if (this.sent !== undefined) {
      const age = time - this.sent;
      if (age >= 0.24 && !this.heard) {
        this.heard = true;
        photoClick();
      }
      if (!busy && age < 3.2) return 'sent';
      return;
    }
    const nearby = Math.abs(x) < 5.5 && z >= 9 && z < 19;
    const ready = !busy && station === -1 && nearby;
    // Never consume the tap which left a conversation or transfer pad.
    const send = ready && this.offered && use;
    this.offered = ready;
    if (send) {
      this.sent = time;
      photoClick();
      return 'sent';
    }
    if (ready) return 'offer';
    if (!busy && station === 0 && time > 59.95 && time < 72) return 'hint';
    return;
  }

  draw(ctx: Ink, w: number, h: number, frame: HomeFrame, player: Spot, station: number, busy: boolean) {
    const stage = this.update(frame, player, station, busy);
    if (!stage) return;
    const { touch } = frame;
    const key = touch ? 'Tap' : frame.padMode ? 'A' : 'E';
    const text =
      stage === 'sent'
        ? 'Delivered to the Reyes family'
        : stage === 'hint'
          ? 'Walk forward to review the photo'
          : key + '   Send to the Reyes family';
    ctx.save();
    const { x, y, scale } = photoFrame(w, h, touch, frame.safe);
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const pen = fieldPen(ctx, { glyphs: {} });
    const tone = stage === 'sent' ? C.teal : C.gold;
    pen.bevel(0, 0, 351, 72, 5, C.ink, C.glass, true);
    pen.box(6, 1, 27, 1, tone);
    ctx.fillStyle = '#ffe4bc';
    ctx.fillRect(8, 7, 100, 58);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage((this.print ??= riverBend()), 10, 9);
    ctx.textAlign = 'left';
    ctx.fillStyle = tone;
    ctx.font = '10px DM,monospace';
    ctx.fillText('SEARCH FOUR   /   ILES', 121, 20);
    ctx.fillStyle = C.hot;
    ctx.font = 'bold 14px Space,sans-serif';
    ctx.fillText('The house by the bend', 121, 40);
    drawPrompt(ctx, text, { center: 0, left: 112, right: 343, top: 45, touch, bare: true });
    ctx.restore();
  }
}
