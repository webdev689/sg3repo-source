// Prune and graft the approved green arch at its actual forks. A stand uses one
// texture and one draw just as before. No pixel reads or per-frame canvas work.
import type { Picture } from '../render/g.ts';
import { crownPitch, crownSize } from '../render/foliage.ts';

const stands = new WeakMap<Picture, Picture>();

export function arches(source: Picture) {
  const ready = stands.get(source);
  if (ready) return ready;
  const [w, h] = crownSize;
  // Non-standard or absent art still uses the whole original, never guessed cuts.
  if (w !== source.width || h !== source.height || typeof OffscreenCanvas === 'undefined') return;
  const sheet = new OffscreenCanvas(crownPitch * 2, crownPitch * 2);
  const pen = sheet.getContext('2d')!;
  pen.imageSmoothingEnabled = false;
  for (let i = 0; i < 4; i++) {
    pen.save();
    pen.translate((i % 2) * crownPitch + (crownPitch - w) / 2, Math.floor(i / 2) * crownPitch + (crownPitch - h) / 2);
    pen.beginPath();
    pen.rect(0, 0, w, h);
    pen.clip();
    if (i === 0) pen.drawImage(source, 0, 0);
    if (i === 1) {
      // Close-grown. The bole straightens, the low eastern limb has fallen.
      for (let y = 0; y < h; y++) {
        const x = y < 98 ? Math.round(Math.min(24, (y - 23) * 0.42)) : Math.round(Math.max(0, 24 - (y - 98) * 0.86));
        const right = y < 65 || y > 136 ? w : y < 100 ? 80 : y < 114 ? 90 : 99;
        pen.drawImage(source, 0, y, right, 1, x, y, right, 1);
      }
    }
    if (i === 2) {
      // A second trunk grew from the same root, dividing just above the soil.
      pen.save();
      pen.translate(140, 50);
      pen.scale(-0.65, 0.73);
      pen.drawImage(source, 0, 0);
      pen.restore();
      pen.drawImage(source, 0, 0);
    }
    if (i === 3) {
      // A wind-thrown crown. Rotate at the elbow below the upper fork,
      // keeping the lower bough intact on the sheltered side.
      pen.drawImage(source, 0, 98, w, h - 98, 0, 98, w, h - 98);
      pen.drawImage(source, 81, 67, w - 81, 31, 81, 67, w - 81, 31);
      pen.save();
      pen.translate(70, 98);
      pen.rotate(-0.38);
      pen.scale(0.74, 0.81);
      pen.translate(-70, -98);
      pen.drawImage(source, 0, 0, w, 67, 0, 0, w, 67);
      pen.drawImage(source, 0, 67, 81, 35, 0, 67, 81, 35);
      pen.restore();
    }
    pen.restore();
  }
  stands.set(source, sheet);
  return sheet;
}
