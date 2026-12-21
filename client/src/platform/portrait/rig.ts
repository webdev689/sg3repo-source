// Commander v5 rig manifest. World bodies and comms portraits share this asset.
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

export type Stamp = [number, number, string[]] | null;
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
