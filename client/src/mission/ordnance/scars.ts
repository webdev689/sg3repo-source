// Every burn on the ground, eight to the metre: how burnt each place is, and when it was. The burns lie on whatever
// the soil does next. The texture holds the ground round the player and wraps, so walking on uncovers old burns.
import { SCAR_FINE, SCAR_SIDE, SCAR_STRIDE as STRIDE, STRIKE_AT } from '../render/strikeGround.ts';
import type { StrikeLayer } from '../render/strikeLayer.ts';
import { abs, ceil, clamp, floor, hypot, max, min, sin } from './kit.ts';

/** One burn: what it does to a texel `u`, `v` metres from its middle. */
interface Burn {
  x: number;
  z: number;
  reach: number;
  readonly paint: (u: number, v: number, x: number, z: number, was: number, when: number) => readonly [number, number];
}

const WRAP = SCAR_SIDE - 1;
const KEPT = 4000;

const ACROSS = SCAR_SIDE / STRIDE;
const HALF = ACROSS / 2;
const METRES = STRIDE / SCAR_FINE;
const key = (x: number, z: number) => x + ',' + z;
const slot = (x: number, z: number) => (x & (ACROSS - 1)) + (z & (ACROSS - 1)) * ACROSS;

/** Half-open texel rectangle, always within a single stride of the physical texture. */
class Rect {
  left = SCAR_SIDE;
  top = SCAR_SIDE;
  right = 0;
  bottom = 0;
  include(x0: number, z0: number, x1: number, z1: number): void {
    this.left = min(this.left, x0);
    this.top = min(this.top, z0);
    this.right = max(this.right, x1);
    this.bottom = max(this.bottom, z1);
  }
  clear(): void {
    this.left = this.top = SCAR_SIDE;
    this.right = this.bottom = 0;
  }
}

/** World-space envelope of the resident texels the shader may sample. */
class Footprint {
  private x0 = Infinity;
  private z0 = Infinity;
  private x1 = -Infinity;
  private z1 = -Infinity;
  clear(): void {
    this.x0 = this.z0 = Infinity;
    this.x1 = this.z1 = -Infinity;
  }
  get present(): boolean {
    return this.x0 <= this.x1;
  }
  include(r: Rect, dx: number, dz: number, centre: readonly [number, number]): void {
    if (!r.right) return;
    const x0 = dx + r.left / SCAR_FINE,
      x1 = dx + r.right / SCAR_FINE;
    const z0 = dz + r.top / SCAR_FINE,
      z1 = dz + r.bottom / SCAR_FINE;
    // scarAt includes +reach, while the stored texel interval excludes its far edge.
    if (x0 > Scars.reach || x1 <= -Scars.reach || z0 > Scars.reach || z1 <= -Scars.reach) return;
    this.x0 = min(this.x0, centre[0] + x0);
    this.z0 = min(this.z0, centre[1] + z0);
    this.x1 = max(this.x1, centre[0] + x1);
    this.z1 = max(this.z1, centre[1] + z1);
  }
  write(u: Float32Array, at: number): void {
    // A torn sample moves by up to .15 m in either direction. Leave room for f32 rounding.
    const pad = 0.16;
    u[at] = this.present ? this.x0 - pad : 1;
    u[at + 1] = this.present ? this.z0 - pad : 1;
    u[at + 2] = this.present ? this.x1 + pad : 0;
    u[at + 3] = this.present ? this.z1 + pad : 0;
  }
}

export class Scars {
  static readonly reach = (SCAR_SIDE - STRIDE) / 2 / SCAR_FINE;
  private readonly layer: StrikeLayer;
  private middle: readonly [number, number] = [0, 0];
  // One chronological history. Cells hold references, never another copy of the texture.
  private readonly burns: Burn[] = [];
  private oldest = 0;
  private readonly cells = new Map<string, Set<Burn>>();
  private readonly ink = Array.from({ length: ACROSS * ACROSS }, () => new Rect());
  private readonly dirty = new Map<number, Rect>();
  private readonly glass = Array.from({ length: ACROSS * ACROSS }, () => new Rect());
  private readonly soilArea = new Footprint();
  private readonly glassArea = new Footprint();

  constructor(layer: StrikeLayer) {
    this.layer = layer;
  }
  reset(): void {
    this.burns.length = this.oldest = 0;
    this.cells.clear();
    this.soilArea.clear();
    this.glassArea.clear();
    for (let i = 0; i < this.ink.length; i++) this.wipe(i);
  }
  get burnt(): boolean {
    return this.soilArea.present;
  }
  /** The colour and age texture must be sampled only where it can affect a pixel. */
  bounds(uniform: Float32Array): void {
    this.soilArea.write(uniform, STRIKE_AT.soil);
    this.glassArea.write(uniform, STRIKE_AT.glass);
  }
  get centre(): readonly [number, number] {
    return this.middle;
  }

  /** Visit each newly exposed cell exactly once, even on a diagonal move or teleport. */
  follow(x: number, z: number): void {
    const nx = Math.round(x / METRES),
      nz = Math.round(z / METRES);
    const ox = this.middle[0] / METRES,
      oz = this.middle[1] / METRES;
    if (nx === ox && nz === oz) return;
    this.middle = [nx * METRES, nz * METRES];
    if (!this.burns.length) return;
    this.soilArea.clear();
    this.glassArea.clear();
    for (let j = nz - HALF; j < nz + HALF; j++)
      for (let i = nx - HALF; i < nx + HALF; i++) {
        const index = slot(i, j);
        if (i < ox - HALF || i >= ox + HALF || j < oz - HALF || j >= oz + HALF) {
          this.wipe(index);
          const cell = this.cells.get(key(i, j));
          if (cell) for (const burn of cell) this.lay(burn, i, j);
        }
        this.check(index, i, j);
      }
  }
  /** Include the outer texel at +reach. An ember can straddle the edge even if its centre is outside. */
  private check(index: number, x: number, z: number): void {
    const r = this.ink[index]!;
    if (!r.right) return;
    const dx = x * METRES - this.middle[0] - ((x * STRIDE) & WRAP) / SCAR_FINE;
    const dz = z * METRES - this.middle[1] - ((z * STRIDE) & WRAP) / SCAR_FINE;
    this.soilArea.include(r, dx, dz, this.middle);
    this.glassArea.include(this.glass[index]!, dx, dz, this.middle);
  }
  private changed(index: number): Rect {
    let r = this.dirty.get(index);
    if (!r) this.dirty.set(index, (r = new Rect()));
    return r;
  }
  private wipe(index: number): void {
    const r = this.ink[index]!;
    if (!r.right) return;
    for (let j = r.top; j < r.bottom; j++) {
      const row = j * SCAR_SIDE;
      this.layer.scars.fill(0, (row + r.left) * 2, (row + r.right) * 2);
    }
    this.changed(index).include(r.left, r.top, r.right, r.bottom);
    r.clear();
    this.glass[index]!.clear();
  }

  private burn(burn: Burn): void {
    if (this.burns.length === KEPT) {
      this.index(this.burns[this.oldest]!, false);
      this.burns[this.oldest] = burn;
      this.oldest = (this.oldest + 1) % KEPT;
    } else this.burns.push(burn);
    this.index(burn, true);
  }
  private index(burn: Burn, add: boolean): void {
    const far = ceil(burn.reach * SCAR_FINE) + 1;
    const cx = floor(burn.x * SCAR_FINE),
      cz = floor(burn.z * SCAR_FINE);
    const ox = this.middle[0] / METRES,
      oz = this.middle[1] / METRES;
    for (let z = floor((cz - far) / STRIDE); z * STRIDE < cz + far; z++) {
      for (let x = floor((cx - far) / STRIDE); x * STRIDE < cx + far; x++) {
        const id = key(x, z);
        let cell = this.cells.get(id);
        if (!add) {
          cell!.delete(burn);
          if (!cell!.size) this.cells.delete(id);
          continue;
        }
        if (!cell) this.cells.set(id, (cell = new Set()));
        cell.add(burn);
        if (x >= ox - HALF && x < ox + HALF && z >= oz - HALF && z < oz + HALF) {
          this.lay(burn, x, z);
          this.check(slot(x, z), x, z);
        }
      }
    }
  }

  private lay({ x, z, reach, paint }: Burn, column: number, row: number): void {
    const { scars } = this.layer;
    const far = ceil(reach * SCAR_FINE) + 1;
    const cx = floor(x * SCAR_FINE),
      cz = floor(z * SCAR_FINE);
    const x0 = max(column * STRIDE, cx - far),
      x1 = min((column + 1) * STRIDE, cx + far);
    const z0 = max(row * STRIDE, cz - far),
      z1 = min((row + 1) * STRIDE, cz + far);
    let melted = false;
    let left = x1,
      right = x0,
      top = z1,
      bottom = z0;
    for (let j = z0; j < z1; j++) {
      for (let i = x0; i < x1; i++) {
        const o = ((i & WRAP) + (j & WRAP) * SCAR_SIDE) * 2;
        const u = (i + 0.5) / SCAR_FINE - x,
          v = (j + 0.5) / SCAR_FINE - z;
        const [much, when] = paint(u, v, i, j, scars[o]!, scars[o + 1]!);
        if (Math.fround(much) === scars[o] && Math.fround(when) === scars[o + 1]) continue;
        if (much > 0.9) melted = true;
        scars[o] = much;
        scars[o + 1] = when;
        left = min(left, i);
        right = max(right, i + 1);
        top = min(top, j);
        bottom = max(bottom, j + 1);
      }
    }
    if (right <= left) return;
    const index = slot(column, row);
    const dx = (left & WRAP) - left,
      dz = (top & WRAP) - top;
    if (melted) this.glass[index]!.include(left + dx, top + dz, right + dx, bottom + dz);
    this.ink[index]!.include(left + dx, top + dz, right + dx, bottom + dz);
    this.changed(index).include(left + dx, top + dz, right + dx, bottom + dz);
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

  /** Empty frames do no scanning. Each rectangle stays inside one physical cell. */
  upload(): void {
    for (const { left, top, right, bottom } of this.dirty.values()) {
      this.layer.scarred(top, bottom - top, left, right - left);
    }
    this.dirty.clear();
  }
}
