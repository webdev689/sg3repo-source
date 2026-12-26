// Every burn on the ground, eight to the metre: how burnt each place is, and when it was. The burns lie on whatever
// the soil does next. The texture holds the ground round the player and wraps, so walking on uncovers old burns.
import { SCAR_FINE, SCAR_SIDE } from '../render/strikeGround.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { abs, ceil, clamp, floor, hypot, max, min, sin } from './kit.ts';

/** A patch of texels, by the ground's own count: from `x0`, `z0` up to but not into `x1`, `z1`. */
type Patch = readonly [x0: number, z0: number, x1: number, z1: number];
/** One burn: what it does to a texel `u`, `v` metres from its middle. */
interface Burn {
  x: number;
  z: number;
  reach: number;
  readonly paint: (u: number, v: number, x: number, z: number, was: number, when: number) => readonly [number, number];
}

const WRAP = SCAR_SIDE - 1;
/** The texture's middle moves this many texels at a time. */
const STRIDE = 128;
const KEPT = 4000;

export class Scars {
  /** How far from the middle the ground still holds true, in metres. */
  static readonly reach = (SCAR_SIDE - STRIDE) / 2 / SCAR_FINE;
  private readonly layer: StrikeLayer;
  private middle: readonly [number, number] = [0, 0];
  private burns: Burn[] = [];
  private readonly dirty = new Uint8Array(SCAR_SIDE);

  constructor(layer: StrikeLayer) {
    this.layer = layer;
  }
  reset(): void {
    if (!this.burns.length) return;
    this.burns = [];
    this.layer.scars.fill(0);
    this.dirty.fill(1);
  }
  /** Whether any burn lies on the ground it holds, where the player may see it. */
  get burnt(): boolean {
    const [x, z] = this.centre;
    // A burn paints up to three texels past its reach.
    return this.burns.some((one) => max(abs(one.x - x), abs(one.z - z)) < Scars.reach + one.reach + 1);
  }
  /** The middle of the ground it holds, in metres. */
  get centre(): readonly [number, number] {
    return [this.middle[0] / SCAR_FINE, this.middle[1] / SCAR_FINE];
  }

  /** Keeps the ground round `x`, `z`: what comes into it is wiped, and given back the burns it had. */
  follow(x: number, z: number): void {
    const snap = (v: number) => Math.round((v * SCAR_FINE) / STRIDE) * STRIDE;
    const [ox, oz] = this.middle;
    const [nx, nz] = [snap(x), snap(z)];
    if (nx === ox && nz === oz) return;
    this.middle = [nx, nz];
    if (!this.burns.length) return;
    const half = SCAR_SIDE / 2;
    const fresh: Patch[] = [];
    if (abs(nx - ox) >= SCAR_SIDE || abs(nz - oz) >= SCAR_SIDE)
      fresh.push([nx - half, nz - half, nx + half, nz + half]);
    else {
      if (nx > ox) fresh.push([ox + half, nz - half, nx + half, nz + half]);
      if (nx < ox) fresh.push([nx - half, nz - half, ox - half, nz + half]);
      if (nz > oz) fresh.push([nx - half, oz + half, nx + half, nz + half]);
      if (nz < oz) fresh.push([nx - half, nz - half, nx + half, oz - half]);
    }
    for (const patch of fresh) {
      this.wipe(patch);
      for (const burn of this.burns) this.lay(burn, patch);
    }
  }
  private wipe([x0, z0, x1, z1]: Patch): void {
    for (let z = z0; z < z1; z++) {
      this.dirty[z & WRAP] = 1;
      for (let x = x0; x < x1; x++) this.layer.scars.fill(0, this.at(x, z), this.at(x, z) + 2);
    }
  }
  private at = (x: number, z: number) => ((x & WRAP) + SCAR_SIDE * (z & WRAP)) * 2;

  private burn(burn: Burn): void {
    this.burns.push(burn);
    if (this.burns.length > KEPT) this.burns.splice(0, 200);
    const [x, z] = this.middle;
    const half = SCAR_SIDE / 2;
    this.lay(burn, [x - half, z - half, x + half, z + half]);
  }
  private lay({ x, z, reach, paint }: Burn, [x0, z0, x1, z1]: Patch): void {
    const { scars } = this.layer;
    const far = ceil(reach * SCAR_FINE) + 1;
    const [cx, cz] = [floor(x * SCAR_FINE), floor(z * SCAR_FINE)];
    for (let j = max(z0, cz - far); j < min(z1, cz + far); j++) {
      this.dirty[j & WRAP] = 1;
      for (let i = max(x0, cx - far); i < min(x1, cx + far); i++) {
        const o = this.at(i, j);
        const [u, v] = [(i + 0.5) / SCAR_FINE - x, (j + 0.5) / SCAR_FINE - z];
        const [much, when] = paint(u, v, i, j, scars[o]!, scars[o + 1]!);
        scars[o] = much;
        scars[o + 1] = when;
      }
    }
  }

  /** Fire blackens soil, ragged at the edge; `live` is how much of it is left glowing. */
  char(x: number, z: number, radius: number, amount: number, live: number, time: number, seed: number): void {
    this.burn({
      x,
      z,
      reach: radius * 1.4,
      paint: (u, v, i, j, was, when) => {
        const turn = Math.atan2(v, u);
        const grit = abs(sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1;
        const d = (hypot(u, v) / radius) * (1 + 0.17 * sin(turn * 3 + seed) + 0.11 * sin(turn * 7 + seed * 2.3));
        const much = clamp(1.25 - d) * amount;
        if (much <= 0 || was >= 0.9) return [was, when];
        if (live > 0 && d < 0.8 && grit < live) return [0.8, time];
        return [min(0.73, max(was > 0.74 ? 0.73 : was, much) + much * 0.05), when];
      },
    });
  }
  /** The beam melts soil. The middle runs, and the ground beside it is burnt. */
  melt(x: number, z: number, radius: number, time: number, seed: number): void {
    this.char(x, z, radius * 2.1, 0.72, 0.16, time, seed);
    this.burn({
      x,
      z,
      reach: radius * 1.3,
      paint: (u, v, _i, _j, was, when) => {
        const turn = Math.atan2(v, u);
        const d = (hypot(u, v) / radius) * (1 + 0.13 * sin(turn * 3 + seed) + 0.08 * sin(turn * 8 + seed * 2.3));
        if (d >= 1) return [was, when];
        const t = time - d * d * 1.1;
        return [1, was > 0.9 ? max(when, t) : t];
      },
    });
  }
  /** One round's hole. Soil is thrown on past it along `dx`, `dz`, in rays. */
  hole(x: number, z: number, dx: number, dz: number, time: number, seed: number): void {
    const core = 0.24 + 0.09 * (abs(seed * 0.618) % 1);
    this.burn({
      x,
      z,
      reach: 11 / SCAR_FINE,
      paint: (u, v, _i, _j, was, when) => {
        const [on, side] = [u * dx + v * dz, v * dx - u * dz];
        const turn = Math.atan2(side, on);
        const rays = 1 + 0.22 * sin(turn * 5 + seed * 2.1) + 0.13 * sin(turn * 9 + seed * 1.3);
        const d = hypot(on * (on > 0 ? 0.7 : 1.25), side) * rays;
        const much = d < core ? 1 : clamp(1 - (d - core) / 0.72) * 0.7;
        if (much <= 0.74 && much <= was) return [was, when];
        // A bullet's hole glows and cools as an ember does; only the beam leaves glass, which starts at 0.9.
        return [max(min(much, 0.86), was), much > 0.74 ? time : when];
      },
    });
  }

  /** Sends the rows that changed to the GPU. */
  upload(): void {
    for (let top = 0; top < SCAR_SIDE; top++) {
      if (!this.dirty[top]) continue;
      let end = top;
      while (end < SCAR_SIDE && this.dirty[end]) this.dirty[end++] = 0;
      this.layer.scarred(top, end - top);
      top = end;
    }
  }
}
