// A soldier's head as the field draws it, in Commander v5's original 96 by 80 cell: on the figure the game walks about,
// and on a recruit's full figure in the menus. Each facing has its own light, exposed Foundry face and cap.
import type { Look } from '../../../../shared/crew/look.ts';
import type { Rig, Stamp } from './rig.ts';

export const width = 96;
export const height = 80;

export interface Uniform {
  tone: number;
  hair: number;
  color: number;
  beard: number;
  hat: number;
  outfit: number;
}

/** The original seven-field record stores headwear at the old headset key. Face selects a portrait only. */
export function wardrobe(look: Look): Uniform {
  return {
    tone: look.skin,
    hair: look.hair,
    color: look.color,
    beard: look.beard,
    hat: look.headset,
    outfit: look.outfit,
  };
}

export function nativeHead(data: Rig, { tone, hair, beard, color, hat }: Uniform, facing: number) {
  const { crew, pigment, wraps, cuts, farPart, knots, caps, ink } = data;
  const [a, b, ear, eye, , jaw] = crew.styles[tone * 6]![0]!;
  const skinrow = [
    eye![7]!,
    ear![6]!,
    eye![2]!,
    jaw![3]!,
    b![6]!,
    jaw![4]!,
    a![2]!,
    b![1]!,
    b![3]!,
    a![3]!,
    ear![2]!,
    b![2]!,
  ];
  const pixels = new Uint32Array(width * height);
  const view = Math.min(facing, 8 - facing),
    dye = pigment[color]!,
    flip = facing > 4;
  const index = (x: number, y: number) => width * y + (flip ? width - x : x);
  const clip = hat ? 18 : 0;
  const outline = wraps[view]!;
  for (let j = 0; j < outline.length; j++) {
    const y = 14 + j;
    if (y < clip) continue;
    const [left, tex] = outline[j]!;
    for (let x = 0; x < tex.length; x++) {
      const step = parseInt(tex[x]!, 16);
      const bias = flip && y <= 18 ? (left + x >= 50 ? 1 : left + x <= 46 ? -1 : 0) : 0;
      pixels[index(x + left, y)] = skinrow[step + bias]!;
    }
  }
  const stamp = (strip: Stamp | undefined) => {
    if (!strip) return;
    const [y, x, rows] = strip;
    for (let j = 0; j < rows.length; j++) {
      const line = y + j;
      if (line < clip) continue;
      const tex = rows[j]!;
      for (let i = 0; i < tex.length; i++) {
        if (tex[i] === '.') continue;
        const column = x + i;
        if (hat && line === 18 && (column < (view === 2 ? 43 : 44) || column > (view === 0 || view === 4 ? 52 : 53)))
          continue;
        let shade = Number(tex[i]);
        if (flip && line < 20 && shade >= 2)
          shade = Math.max(1, Math.min(7, shade + (column >= 51 ? 1 : column <= 46 ? -1 : 0)));
        pixels[index(column, line)] = dye[shade]!;
      }
    }
  };
  if (hair) stamp(hair === 2 && flip ? farPart[view] : cuts[hair]![view]);
  if (hair === 5) stamp(knots[view]);
  // Each direction has its own projected pixels. The crew face is never mirrored.
  const patch = crew.styles[tone * 6 + beard]![facing]!;
  for (let down = 0; down < patch.length; down++) {
    const row = patch[down]!,
      base = width * (crew.firstRow + down) + row[0]! - 1;
    for (let j = 1; j < row.length; j++) pixels[base + j] = row[j]!;
  }
  if (hat) {
    const rows = caps[hat]![facing]!;
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y]!,
        offset = width * (19 - rows.length + y) + Number(row.slice(0, 2));
      for (let j = 2; j < row.length; j++) pixels[offset + j - 2] = ink[row[j]!]!;
    }
  }
  return pixels;
}
