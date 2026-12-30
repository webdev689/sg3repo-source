// A profile measured outwards from the socket in gun-kit texels. The inventory, the hand and
// the soldier use this same cut of steel. The indices are the approved blade sheet's metal inks.
import type { MeleeId } from '../../../shared/crew/melee.ts';
import type { Foundry } from './armory.ts';

export const accents = { Crimson: '#ff554a', Jovian: '#54b4ff', Saturnian: '#5ee7a3', Dorset: '#bd94ff' } as const;
export const lengths = { honorblade: 90, shiv: 49, cleaver: 75, estoc: 107 } as const;
const steel: Record<number, string> = {
  17: '#06080e',
  18: '#1b232c',
  19: '#37424d',
  20: '#64717c',
  21: '#2b353e',
  24: '#232c35',
  25: '#161c23',
  26: '#54606c',
  27: '#10141a',
  29: '#7e8c96',
  30: '#98a6b0',
  31: '#a1abaf',
  34: '#54606a',
  36: '#434e59',
  37: '#b8c1c2',
  38: '#89959b',
  40: '#77838b',
  42: '#65717a',
  56: '#cfd7d7',
  57: '#e6edeb',
};

/** The same edge also sets the single-pixel highlight on a distant soldier. */
export function cuttingEdge(id: Exclude<MeleeId, 'honorblade'>, x: number) {
  const end = lengths[id] - x;
  if (id === 'cleaver') return Math.min(5 + x * 0.12, 10, end * 0.55 + 1);
  if (id === 'shiv') return Math.min(5.5, end * 0.43);
  return 0;
}

/** Positive depth faces the spine. Each steel has a hot edge, a ground bevel and a shaded flat. */
export function bladeInk(id: MeleeId, x: number, y: number) {
  const end = lengths[id] - x;
  if (x < 0 || end <= 0) return 0;
  if (id === 'cleaver') {
    // Clipped spine, sunken cooling channels and a flared striking end.
    const lip = cuttingEdge(id, x);
    const back = Math.min(4 + x * 0.45, 9, end * 1.25);
    const depth = y + lip;
    if (depth < 0 || y > back) return 0;
    if (depth < 1.15) return 23;
    if (depth < 1.9) return 28;
    if (depth < 3.6) return 37;
    if (depth < 4.6) return 29;
    if (y > back - 1) return 17;
    if (y > back - 2.3) return 31;
    if (y > back - 3.2) return 20;
    const slot = Math.floor(x - y / 2);
    if (slot >= 40 && slot < 64 && y >= -1 && y <= 5) {
      if (slot % 6 < 3) return y < 3 ? 17 : 28;
      if (slot % 6 === 3) return 40;
    }
    if (x < 13 && Math.abs(y) < 2) return x < 10 ? 17 : 38;
    if (x < 35 && x > 14 && y >= 1 && y < 3) return y < 2 ? 17 : 40;
    return y > 0 ? 36 : 21;
  }
  if (id === 'shiv') {
    // Short clip point with a notched spine, deep fuller and a raised rear collar.
    const depth = y + cuttingEdge(id, x);
    const back = Math.min(6, 2 + end * 0.18, end * 0.63);
    if (depth < 0 || y > back) return 0;
    if (y > 3 && x > 7 && x < 23 && Math.floor(x - y / 2) % 5 < 2) return 0;
    if (depth < 1.1) return 23;
    if (depth < 2.3) return 57;
    if (depth < 3.4) return 38;
    if (y > back - 1) return 17;
    if (y > back - 2) return 37;
    if (x > 5 && x + y * 1.8 < 28 && y >= 0 && y < 2.5) return y >= 2 ? 29 : x < 12 ? 28 : 17;
    return x < 7 ? 18 : x > 31 ? 29 : 34;
  }
  if (id === 'estoc') {
    // Drawn-out diamond section, split centre rib and a stepped shoulder at the ricasso.
    const depth = Math.min(5, 2.6 + Math.max(0, 18 - x) / 4, 0.45 + end / 8);
    const side = Math.abs(y);
    if (side > depth) return 0;
    if (x <= 17 && x > 3 && side < 2) return x < 14 ? 17 : 30;
    if (side < 0.65) return x < 6 || x > 20 ? 23 : 19;
    if (side >= depth - 0.82) return y > 0 ? 57 : 17;
    return y > 0 ? 29 : 19;
  }
  const depth = Math.min(5 - x * 0.019, end * 0.39);
  if (Math.abs(y) > depth) return 0;
  if (y < 1 - depth) return 23;
  if (y > depth - 1) return 17;
  if (y > depth - 2.2) return 31;
  return y > 0 ? 34 : 18;
}

// In the field the original two hands own this hilt, including its perspective and all foreshortening.
function handle(x: number, y: number) {
  const side = Math.abs(y);
  if (x >= -4 && x <= 0) {
    if (side > 11 - Math.abs(x + 2)) return 0;
    if (x === -4 || x === 0 || side > 10) return 17;
    if (side > 7) return x === -2 ? 28 : 34;
    return x === -1 ? 31 : x === -3 ? 19 : 40;
  }
  if (x > 0 && x < 7 && side <= 6 - x / 2) return side > 4 - x / 2 ? 31 : x === 3 && side < 2 ? 28 : 19;
  if (x >= -30 && x < -4) {
    if (x < -25) {
      if (side > 5 - Math.abs(x + 28)) return 0;
      return x === -28 ? 28 : y > 1 ? 29 : 19;
    }
    if (side > 3) return 0;
    if (side === 3) return 17;
    return (x + Math.floor(y / 2)) % 4 === 0 ? 27 : y >= 2 ? 29 : y < 0 ? 24 : 36;
  }
  return 0;
}

function profileInk(id: MeleeId, x: number, y: number) {
  return handle(x, y) || bladeInk(id, x, y);
}

function colourOf(shade: number, foundry: Foundry) {
  return shade === 23 || shade === 28 ? accents[foundry] : steel[shade]!;
}

/** Paint the field pickup with the inspection picture's steel, guard and grip. */
export function bladePicture(id: MeleeId, foundry: Foundry = 'Crimson') {
  const canvas = new OffscreenCanvas(30 + lengths[id], 24);
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < canvas.width; x++) {
    for (let y = 0; y < canvas.height; y++) {
      const ink = profileInk(id, x - 30, 12 - y);
      if (!ink) continue;
      ctx.fillStyle = colourOf(ink, foundry);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

const pictures = new Map<string, string>();
/** Keep the inspection picture sharp at small slot sizes. Only local coordinates and palette inks enter SVG. */
export function meleeArt(id: MeleeId, foundry: Foundry = 'Crimson', tier = 0): string {
  const rank = [undefined, '#7fe6a9', '#80c2ff', '#ffd080', '#d9a3ff'][tier];
  const key = id + foundry + tier;
  const cached = pictures.get(key);
  if (cached) return cached;
  const paths = new Map<number, string>();
  const origin = 72 - Math.floor((lengths[id] - 30) / 2);
  for (let row = 0; row < 40; row++) {
    let start = 0,
      last = 0;
    for (let x = 0; x <= 144; x++) {
      const y = 20 - row;
      const shade = profileInk(id, x - origin, y);
      if (shade === last) continue;
      if (last) paths.set(last, (paths.get(last) ?? '') + `M${start} ${row}h${x - start}v1H${start}z`);
      start = x;
      last = shade;
    }
  }
  const paint = [...paths].map(([shade, path]) => {
    const colour = colourOf(shade, foundry);
    return `<path fill="${colour}" d="${path}"/>`;
  });
  // Inlays sit on the grip. Leave the faction light and the weapon silhouette intact.
  if (rank)
    for (let i = 0; i < tier; i++)
      paint.push('<path fill="' + rank + '" d="M' + (origin - 23 + i * 4) + ' 18h2v5h-2z"/>');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 40" aria-hidden="true" shape-rendering="crispEdges">${paint.join('')}</svg>`;
  pictures.set(key, svg);
  return svg;
}
