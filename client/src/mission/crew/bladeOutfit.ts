import type { Sigil } from '../../../../shared/union/types.ts';
import type { Rig, Uniform, Vec } from './native.ts';
import { ordnancePack } from './ordnancePack.ts';
import { fabrics, type character } from './uniform.ts';

type Anchors = readonly [head: number, shoulder: number, hip: number];

// Dark R5 inks serve both as vest hatching and as the border of a blade
// or bracer. Keep the latter only when they actually touch the item.
function equipmentEdge(pixels: Uint32Array, tags: Uint8Array, i: number) {
  for (let y = -1; y <= 1; y++)
    for (let x = -1; x <= 1; x++) {
      const j = i + x + y * 96;
      if (pixels[j] && (tags[j] === 0 || tags[j] === 1 || tags[j] === 4)) return true;
    }
  return false;
}

/** Honorblade ships finished cels. The bake registers three independent
 * body landmarks against the standing cel, including the airborne frames.
 * Keep its limb silhouettes and grips, fitting the live coat between them. */
export function bladeOutfit(
  rig: Rig,
  kit: Uniform,
  draw: ReturnType<typeof character>,
  heads: Uint32Array[],
  mark?: Sigil,
) {
  const cloth = fabrics(rig, kit.outfit, mark);
  const visibleHead = new Uint8Array(96 * 80);
  const source = new Uint32Array(96 * 80);
  const spine = new Int16Array(6);
  return (
    pixels: Uint32Array,
    tags: Uint8Array,
    dir: number,
    [head, shoulder, belt]: Anchors,
    step: number,
    refills?: number,
  ) => {
    const base = rig.bones.idle[0]![dir]!;
    const shift = (n: number) => Math.round(n / 96);
    const side = (n: number) => n - 96 * shift(n);
    const yaw = (dir * Math.PI) / 4;
    const move = (p: Vec, n: number): Vec => [
      p[0] + Math.cos(yaw) * side(n),
      p[1] + shift(n),
      p[2] + Math.sin(yaw) * side(n),
    ];
    const hip = move(base.hip, belt);
    const hp: [number, number] = [48 + side(head), 18 + shift(head)];
    const pose = { ...base, hip, hp, neck: move(base.neck, shoulder), sh: move(base.sh, shoulder) };
    const jacket = draw(step < 0 ? 'idle' : 'walk', Math.max(0, step), dir, pose, false, { torsoOnly: true });
    const face = heads[dir]!;
    visibleHead.fill(0);
    source.set(pixels);
    for (let i = 0; i < pixels.length; i++) {
      const ink = pixels[i]!;
      const part = tags[i];
      // The hilt, blade and hand are in front. The slung rifle passes behind
      // the recruit's head and in front of their jacket.
      if (ink && (part === 0 || part === 1 || part === 4 || (part === 8 && equipmentEdge(source, tags, i)))) continue;
      if (face[i - head]) {
        pixels[i] = face[i - head]!;
        visibleHead[i] = 1;
      } else if (part === 2) continue;
      else if (jacket[i] && part !== 7) {
        pixels[i] = jacket[i]!;
      } else if (ink) {
        const y = Math.floor(i / 96);
        if (Math.abs((i % 96) - hp[0]) <= 7 && y <= hp[1] + 5) {
          pixels[i] = 0;
          continue;
        }
        // The baked gait and reach carry their own highlights and folds.
        // Sample those values on the same three cloth ramps as the live rig.
        const ramp = y < hip[1] ? cloth.suit : y < hip[1] + 20 ? cloth.trousers : cloth.shoe;
        const light = ((ink & 255) * 2 + ((ink >> 8) & 255) * 4 + ((ink >> 16) & 255)) / 7;
        pixels[i] = ramp[Math.min(ramp.length - 1, Math.floor(light / 16))]!;
      }
    }
    if (refills !== undefined) {
      // Use the blade exposure's own hip and shoulder in the pack painter's 1/64-pixel coordinates.
      for (let i = 0; i < 3; i++) {
        spine[i] = Math.round(64 * hip[i]!);
        spine[i + 3] = Math.round(64 * pose.sh[i]!);
      }
      ordnancePack(pixels, visibleHead, spine, dir, refills);
    }
    return visibleHead;
  };
}
