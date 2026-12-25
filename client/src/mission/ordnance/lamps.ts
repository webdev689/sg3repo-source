// The brightest fires near you, as lamps for the ground. Each keeps its place and eases in and out, so none pops.
import type { FireState } from '../../rules/ordnance.ts';
import { type Alight, patch } from './flames.ts';
import { exp, floor, hypot, min, mix, sin, type V } from './kit.ts';

export type Lamp = readonly [number, number, number, number];
/** What burnt or went off near the player as of the last frame drawn, for the hands to be lit by. */
export const aglow: { near: readonly Lamp[] } = { near: [] };
interface Held {
  at: V;
  now: number;
  want: number;
  seed: number;
}
/** How many the ground's shader reads. */
const MOST = 8;

export class Lamps {
  private readonly held = new Map<string, Held>();
  clear(): void {
    this.held.clear();
  }
  gather(
    fire: FireState | undefined,
    bodies: readonly Alight[],
    extra: readonly Lamp[],
    { eye, time, dt, steady }: { eye: V; time: number; dt: number; steady: boolean },
  ): Lamp[] {
    const sum = new Map<string, [number, number, number, number]>();
    const more = (x: number, y: number, z: number, w: number) => {
      const key = floor(x / 3.6) + ',' + floor(z / 3.6);
      const s = sum.get(key) ?? [0, 0, 0, 0];
      sum.set(key, [s[0] + x * w, s[1] + y * w, s[2] + z * w, s[3] + w]);
    };
    for (const one of fire?.patches ?? []) {
      const q = patch(one);
      more(q.x + q.nx * 0.4, q.y + 0.7, q.z + q.nz * 0.4, q.heat * (0.16 + 0.05 * min(q.fuel, 4)));
    }
    for (const f of bodies) more(f.x, f.y + 1.1, f.z, 0.3 * min(1, f.burn));
    for (const g of fire?.globs ?? []) if (!g[10]) more(g[0]!, g[1]!, g[2]!, 0.13);
    for (const one of this.held.values()) one.want = 0;
    for (const [key, [x, y, z, w]] of sum) {
      const to: V = [x / w, y / w, z / w];
      const one = this.held.get(key) ?? { at: to, now: 0, want: 0, seed: (x * 7.3 + z * 3.1) % 9 };
      this.held.set(key, one);
      const go = min(1, dt * 9);
      one.at = [mix(one.at[0], to[0], go), mix(one.at[1], to[1], go), mix(one.at[2], to[2], go)];
      one.want = min(1.7, w);
    }
    const out: Lamp[] = [...extra];
    for (const [key, one] of this.held) {
      one.now = mix(one.now, one.want, 1 - exp(-dt * (one.want > one.now ? 14 : 7)));
      if (one.now < 0.012 && !one.want) {
        this.held.delete(key);
        continue;
      }
      const beat = steady ? 1 : 0.86 + 0.09 * sin(time * 11 + one.seed * 5) + 0.09 * sin(time * 17.3 + one.seed * 11);
      out.push([...one.at, one.now * beat]);
    }
    const near = (l: Lamp) => l[3] / (10 + hypot(l[0] - eye[0], l[2] - eye[2]));
    return out.sort((a, b) => near(b) - near(a)).slice(0, MOST);
  }
}
