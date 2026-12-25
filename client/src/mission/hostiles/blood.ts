// Blood v2 native cells. The spray and drip sheets include their own floor pixels.
// Crop above the contact line and lay the paired deposits on the actual deck.
import { exposure } from './lattice.ts';
import { artPicture } from '../fetch.ts';
import type { G, Picture } from '../render/g.ts';
import { repainted } from '../render/repainted.ts';
import type { Cut } from '../scene/trauma.ts';

const sheets = {
  spray: [256, 128],
  spatter: [256, 48],
  drip: [32, 80],
  pool: [96, 40],
  scatter: [56, 40],
  footprint: [16, 16],
  mark: [48, 24],
} as const;

type Sheet = keyof typeof sheets;
const sources = new Map<Sheet, ImageBitmap>();
const cels = new Map<string, Picture>();

export async function loadBlood() {
  await Promise.all(
    (Object.keys(sheets) as Sheet[]).map(async (name) => {
      const picture = await artPicture(`mission/blood/${name}`);
      sources.set(name, picture);
    }),
  );
}

// Keep a few active native cels resident. Most of the 2048 × 3200 spray
// atlas is clear margin which never needs an upload to the GPU.
export function bloodCel(name: Sheet, column: number, row: number, limit?: number): Picture {
  const key = name + '_' + column + '_' + row;
  const found = cels.get(key);
  if (found) {
    cels.delete(key);
    cels.set(key, found);
    return found;
  }
  const [w, h] = sheets[name],
    height = limit ?? h;
  const canvas = new OffscreenCanvas(w, height);
  // Drawn into a wounded soldier's picture, which is kept in memory: a cel kept on the GPU would be waited for.
  const brush = canvas.getContext('2d', { willReadFrequently: true })!;
  brush.imageSmoothingEnabled = false;
  brush.drawImage(sources.get(name)!, column * w, row * h, w, height, 0, 0, w, height);
  if (cels.size >= 96) cels.delete(cels.keys().next().value!);
  cels.set(key, canvas);
  return canvas;
}

const wounds = new WeakMap<Cut, { source: Picture; painted: Picture; tick: number; cel: number | undefined }>();
const wet = ['#260f1e', '#470f20', '#781427', '#a41b29', '#ce2a2d', '#f3573a', '#ff9c75'] as const;

// Use the rig's own painted silhouette, keeping untouched shared cels immutable.
// A hit reopens the same side of a wound. Only the first twelve wet ticks change its run.
export function scarred(
  g: G,
  source: Picture,
  sites: Cut[],
  time: number,
  h: number,
  foot: number,
  cel = exposure(source),
) {
  const last = sites.at(-1)!;
  const tick = Math.min(12, Math.floor((time - last.born) * 20));
  const previous = wounds.get(last);
  if (previous && previous.source === source && previous.tick === tick && previous.cel === cel) return previous.painted;
  const painted = previous?.painted ?? repainted(source.width, source.height);
  const b = painted.getContext('2d')!;
  b.clearRect(0, 0, source.width, source.height);
  b.drawImage(source, 0, 0);
  const scale = source.height / h;
  b.globalCompositeOperation = 'source-atop';
  for (const site of sites) {
    const cx = Math.round(source.width * 0.5 + site.width * scale);
    const cy = Math.round((1 - foot) * source.height - site.height * scale);
    const age = Math.floor((time - site.born) * 20);
    const r = site.tier ? 3 : 2;
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const d = Math.abs(i) * 0.91 + Math.abs(j) * 1.08;
        const n = ((i + 8) * 97 + (j + 9) * 13 + i * j * 7) % 17;
        if (d > r + n * 0.078) continue;
        b.fillStyle = wet[d < 1.1 ? 0 : d > r - 0.3 ? 1 : n < 5 ? 4 : n < 8 ? 3 : 2];
        b.fillRect(cx + i, cy + j, 1, 1);
      }
    const length = Math.min(age + 1, site.tier ? 12 : 8);
    for (let i = 1; i <= length; i++) {
      b.fillStyle = wet[i === length ? 4 : 3];
      b.fillRect(cx + Math.round(0.6 * Math.sin(i * 0.62 + site.side)), cy + i, 1, 1);
    }
  }
  b.globalCompositeOperation = 'source-over';
  wounds.set(last, { source, painted, tick, cel });
  g.dirty(painted);
  return painted;
}
