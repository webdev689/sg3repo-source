// Gatefall's four-wing brood translated to Lattice cels. The room owns the
// morph and attack clock. The run seed owns tissue, wear and new growth.
import type { G } from '../render/g.ts';
import { latticeLook } from './appearance.ts';
import { Cels } from './cels.ts';
import { markExposure } from './lattice.ts';
import { h, w, type Joint } from './shrikeInk.ts';
import { paintShrike, type ShrikeClip } from './shrikeRig.ts';

export const shrikeLock = 0.68;
const frames = { idle: 8, fly: 8, charge: 24, fire: 12, hurt: 8, death: 12 };
const bank = new Cels<{ core: Joint; stamp: number }>(w, h, 96);
let seed = 0;
let exposure = 0;
const actions = Object.keys(frames);

export function beginShrike(runSeed: number) {
  seed = runSeed >>> 0;
}

/** Same facing ring as infantry. (80, 56) is the centre of the thorax. */
export function shrikeFrame(
  id: number,
  morph: number,
  clip: ShrikeClip,
  phase: number,
  dir: number,
  g?: Pick<G, 'dirty'>,
) {
  if (!(morph === 0 || morph === 1 || morph === 2) || !Number.isFinite(phase)) throw Error('Invalid Shrike pose');
  const n = frames[clip];
  // The last death drawing sits on the contact row. The room can hold at
  // 0.98 while still airborne and only reports 1 on touchdown.
  const samples = clip === 'death' ? n - 1 : n;
  const tick = Math.min(n - 1, Math.max(0, Math.floor(phase * samples)));
  const row = Math.round(dir) & 7;
  // The room locks between two animation cels. The iris and the sightline
  // must change together, including on the last sample before release.
  const locked = clip === 'charge' && phase >= shrikeLock;
  const index = ((actions.indexOf(clip) * 8 + row) * 24 + tick) * 2 + Number(locked);
  const key = seed + '/' + (id >>> 0) + '/' + morph + '/' + index;
  const { ink, note } = bank.get(g ?? { dirty() {} }, key, (pixels) => {
    const look = latticeLook(seed, 'shrike', id);
    const loop = clip === 'fly' || clip === 'idle';
    const core = paintShrike(pixels, look, morph, clip, tick / (loop ? n : n - 1), row, locked);
    return { core, stamp: ++exposure };
  });
  markExposure(ink, note.stamp);
  return { picture: ink, core: note.core };
}
