// A spent case starts at the moving ejection port. After release the weapon may turn away.
// Keep only a short flight per shot and forget old cases if the mission clock starts again.
import { cos, sin } from '../field/kit.ts';
import { move } from '../field/pantherRig.ts';
import { along } from '../ordnance/kit.ts';
import type { G, Point } from '../render/g.ts';
import type { mountMastiff } from './mastiffRig.ts';

interface Case {
  id: number;
  born: number;
  at: Point;
  speed: Point;
  scale: number;
}

export class Brass {
  private cases: Case[] = [];
  private last = -1;

  eject(
    id: number,
    fired: number,
    now: number,
    { cradle, gun }: Pick<ReturnType<typeof mountMastiff>, 'cradle' | 'gun'>,
    large = false,
    size = 1,
  ) {
    if (fired > now || now - fired > 0.095 || this.cases.some((c) => c.id === id && c.born === fired)) return;
    const at = move(gun, [-0.36, 0.02, -0.423], cradle);
    const speed = move(gun, [-3.6 + sin(fired * 55) * 0.6, 1.42 + 0.62 * cos(fired * 47), 0.44]);
    this.cases.push({ id, born: fired, at, speed, scale: size * (large ? 1.51 : 1) });
  }
  draw(g: Pick<G, 'rod'>, now: number, ground: (x: number, z: number) => number) {
    if (now < this.last) this.cases = [];
    this.last = now;
    if (!this.cases.length) return;
    this.cases = this.cases.filter(({ born, at, speed, scale }) => {
      const t = now - born;
      if (t < 0 || t > 1.28) return false;
      const [x, y, z] = along(at, speed, t);
      const h = y - 4.905 * t * t;
      if (h < ground(x, z) + 0.04) return false;
      const spin = t * 24 + born * 38;
      const back: Point = [x, h, z];
      const way: Point = [cos(spin) * 0.75, sin(spin) * 0.75, 0.661];
      g.rod(back, along(back, way, 0.15 * scale), 0.029 * scale, '#dcaa56', 6);
      g.rod(back, along(back, way, 0.024 * scale), 0.037 * scale, '#ffe6a3', 6);
      return true;
    });
  }
}
