// The Commander v5 cell, in its original 96 by 80 coordinates. Each facing has its own light,
// exposed Foundry face and cap. The game never pastes the radio portrait onto this skeleton.
import type { Look } from './look.ts';

export const width = 96;
export const height = 80;
export const pivot = [48, 72] as const;
export type Vec = [number, number, number];
export type Clip = 'idle' | 'walk' | 'sprint' | 'talk' | 'salute' | 'wave';
export interface Limb {
  side: number;
  shoulder: Vec;
  E: Vec;
  P: Vec;
  hand: Vec;
  palm: boolean;
  A: Vec;
  K?: Vec;
  B?: Vec;
  foot: [Vec, Vec][] | null;
}
export interface Pose {
  hip: Vec;
  sh: Vec;
  neck: Vec;
  hp: [number, number];
  limbs: [Limb, Limb];
}

type Stamp = [number, number, string[]] | null;
export interface Rig {
  bones: Record<Clip, Pose[][]>;
  timing: Record<Clip, { frames: number; ms: number; travelPx?: number; play: 'hold' | 'loop' | 'once' }>;
  boots: number[][];
  skin: Vec[][];
  ramps: { graphiteCloth: string[]; leather: string[]; rubber: string[] };
  crew: { firstRow: number; styles: number[][][][]; talkFrames: number[]; talkShade: number };
  ink: Record<string, number>;
  caps: string[][][];
  pigment: number[][];
  wraps: [number, string][][];
  cuts: Stamp[][];
  farPart: Stamp[];
  knots: Stamp[];
}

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

export function validateRig(data: Rig): Rig {
  if (
    data.crew.styles.length !== 36 ||
    data.crew.firstRow !== 19 ||
    data.skin.length !== 6 ||
    data.caps.length !== 4 ||
    data.boots.length !== 8 ||
    data.timing.walk.travelPx !== 36 ||
    !(['idle', 'walk', 'sprint', 'talk', 'salute', 'wave'] as const).every((clip) => {
      const rows = data.bones[clip];
      return (
        data.timing[clip].ms > 0 &&
        rows.length === data.timing[clip].frames &&
        rows.every((group) => group.length === 8 && group.every((pose) => pose.limbs.length === 2))
      );
    })
  )
    throw Error('Incomplete Commander rig');
  return data;
}

/** Times are seconds. The six clips retain their frame durations and their hold, loop and one-shot rules. */
export function frameOf(rig: Rig, clip: Clip, time: number): number {
  const clock = rig.timing[clip];
  const frame = Math.max(0, Math.floor((time * 1000 + 1e-6) / clock.ms));
  return clock.play === 'loop' ? frame % clock.frames : Math.min(frame, clock.frames - 1);
}

export function nativeHead(data: Rig, { tone, hair, beard, color, hat }: Uniform, d: number) {
  const { crew, pigment, wraps, cuts, farPart, knots, caps, ink } = data;
  const [a, b, c, e0, , f] = crew.styles[tone * 6]![0]!;
  const skinrow = [e0![7]!, c![6]!, e0![2]!, f![3]!, b![6]!, f![4]!, a![2]!, b![1]!, b![3]!, a![3]!, c![2]!, b![2]!];
  const pixels = new Uint32Array(width * height);
  const view = Math.min(d, 8 - d),
    dye = pigment[color]!,
    flip = d > 4;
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
      const v = y + j;
      if (v < clip) continue;
      const tex = rows[j]!;
      for (let i = 0; i < tex.length; i++) {
        if (tex[i] === '.') continue;
        const u = x + i;
        if (hat && v === 18 && (u < (view === 2 ? 43 : 44) || u > (view === 0 || view === 4 ? 52 : 53))) continue;
        let step = Number(tex[i]);
        if (flip && v < 20 && step >= 2) step = Math.max(1, Math.min(7, step + (u >= 51 ? 1 : u <= 46 ? -1 : 0)));
        pixels[index(u, v)] = dye[step]!;
      }
    }
  };
  if (hair) stamp(hair === 2 && flip ? farPart[view] : cuts[hair]![view]);
  if (hair === 5) stamp(knots[view]);
  // Each direction has its own projected pixels. The crew face is never mirrored.
  const patch = crew.styles[tone * 6 + beard]![d]!;
  for (let r = 0; r < patch.length; r++) {
    const row = patch[r]!,
      base = width * (crew.firstRow + r) + row[0]! - 1;
    for (let j = 1; j < row.length; j++) pixels[base + j] = row[j]!;
  }
  if (hat) {
    const rows = caps[hat]![d]!;
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y]!,
        offset = width * (19 - rows.length + y) + Number(row.slice(0, 2));
      for (let j = 2; j < row.length; j++) pixels[offset + j - 2] = ink[row[j]!]!;
    }
  }
  return pixels;
}

/** Local character view in creation and pause. This value never enters a mission input or a saved look. */
export let facing = 0;
export function turn(direction: -1 | 0 | 1) {
  facing = direction === 0 ? 0 : (facing + direction + 8) % 8;
}
