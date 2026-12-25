// A nest of the Lattice in open country, out of the ground for good where a brood's pod only opens: a mound of crystal
// round a membrane that beats, in the pod's own colours. A camp's ground is grown over about it, so that the place is
// known from far off. All of it is drawn from the state alone.
import type { SortieCamp } from '../../rules/operation.ts';
import type { Point } from '../render/g.ts';
import { floorStamp, groundStamp, hashFloat } from './effects.ts';
import { g, near, prefs, run } from './frame.ts';
import { grade } from './level.ts';
import { cos, mix, pi, sin } from './shared.ts';

const wide = 0.95,
  tall = 1.5;
/** Further than this its facets are too small to tell, metres. */
const far = 90;
/** Seconds a nest shows it was hit. */
const flinches = 0.16;

const stain = () =>
  floorStamp('nestGround', 96, 96, (b) => {
    for (let n = 0; n < 2600; n++) {
      const a = hashFloat(n + 7) * 2 * pi,
        r = hashFloat(3 * n + 91) ** 0.7 * (38 + 8 * cos(a * 5) + 3 * cos(a * 11));
      b.fillStyle = ['#110d1a', '#23101d', '#3a1220', '#2b1019', '#4a1424'][n % 5]!;
      const size = r < 24 ? 3 : 2;
      b.fillRect(Math.round(47 + r * cos(a)), Math.round(47 + r * sin(a)), size, size);
    }
  });

/** A hooked crystal out of the ground, `h` high and leaning `lean` the way it faces. */
function spike(x: number, z: number, turn: number, h: number, lean: number, r: number, hot: boolean) {
  const y = grade(x, z) - 0.05,
    [c, s] = [cos(turn), sin(turn)];
  const at = (out: number, side: number, up: number): Point => [x + out * c - side * s, y + up, z + out * s + side * c];
  const tip = at(lean, 0, h),
    front = at(r, 0, 0),
    left = at(-r * 0.6, r, 0),
    right = at(-r * 0.6, -r, 0);
  g.tri(front, left, tip, hot ? '#9d1434' : '#5b1523');
  g.tri(front, tip, right, hot ? '#7e1735' : '#48122a');
  g.tri(left, right, tip, '#371326');
}

function nest(x: number, z: number, left: number, seed: number, hurt: number, t: number) {
  const y = grade(x, z),
    rand = (n: number) => hashFloat(seed * 191 + n);
  // It is grown over the ground, so all of it rises and falls as that does.
  const over = (px: number, pz: number) => grade(px, pz) - y;
  const spread = () => groundStamp(stain(), x, 0.03, z, 5.2, 5.2, rand(0) * 2 * pi, true);
  g.cache(`nest-ground/${x}/${z}`, spread, String(y), 'visible');
  if (left <= 0) {
    // What is left of one: its plates thrown open round a dead middle.
    const plates = () => {
      for (let n = 0; n < 9; n++) {
        const a = (n * 2 * pi) / 9 + rand(n),
          high = 0.16 + 0.24 * rand(n + 20);
        spike(x + cos(a) * 0.7, z + sin(a) * 0.7, a, high, 0.55 + 0.3 * rand(n + 40), 0.17, false);
      }
    };
    return g.cache(`nest-dead/${x}/${z}`, plates, String(y), 'visible');
  }
  // It beats faster the less of it is left.
  const beat = prefs.steady ? 0.5 : 0.5 + 0.5 * sin(t * mix(6.5, 2.2, left) + rand(3) * 6),
    swell = 1 + 0.035 * beat + 0.06 * hurt,
    sides = near(x, z) > far ? 6 : 10;
  const band = (k: number, level: number): Point => {
    const a = (k * 2 * pi) / sides + level * 0.16 + rand(1),
      r = wide * [1, 0.93, 0.6][level]! * swell * (0.92 + 0.16 * rand((k % sides) + 60));
    const [px, pz] = [x + cos(a) * r, z + sin(a) * r];
    return [px, y + over(px, pz) + tall * [-0.04, 0.46, 0.86][level]!, pz];
  };
  const cap: Point = [x, y + tall * (0.98 + 0.03 * beat), z];
  for (let k = 0; k < sides; k++) {
    const [a, b, c, d] = [band(k, 0), band(k, 1), band(k + 1, 1), band(k + 1, 0)],
      [e, f] = [band(k, 2), band(k + 1, 2)];
    g.quad(a, b, c, d, hurt ? '#c23a50' : k % 2 ? '#371326' : '#27121e');
    g.quad(b, e, f, c, hurt ? '#ff8b8f' : k % 3 ? '#8d1634' : '#5b1523');
    g.tri(e, cap, f, hurt ? '#ffc1b8' : k % 3 ? '#cb3049' : '#97223e');
    if (sides > 6 && k % 2) g.rod(b, e, 0.03, beat > 0.6 ? '#ff9890' : '#ed5662', 3);
  }
  for (let n = 0; n < 7; n++) {
    const a = (n * 2 * pi) / 7 + rand(n + 9) * 0.5;
    spike(x + cos(a) * wide, z + sin(a) * wide, a, 0.7 + 0.75 * rand(n + 11), 0.34, 0.2, left > 0.5 || n % 2 > 0);
  }
  g.glow(x, y + tall * 0.9, z, 1.5, '#ff507a', 0.4 + 0.35 * beat);
  g.glow(x, y + 0.2, z, 2.6, '#c91e45', 0.3 + 0.2 * beat);
}

/** A camp's ground and its nests, at the mission's time. A post has only its guards. */
export function drawCamp({ x, z, size, radius, nests, cleared }: SortieCamp, id: number, t: number) {
  if (size === 'post') return;
  const seed = 40 * (id + 1);
  const grown = () => {
    for (let n = 0; n < radius * 1.6; n++) {
      const a = hashFloat(seed + n) * 2 * pi,
        out = 3 + (radius - 1) * hashFloat(seed + n + 100) ** 0.7,
        h = 0.25 + 0.6 * hashFloat(seed + n + 200) ** 2;
      spike(x + cos(a) * out, z + sin(a) * out, a, h, 0.12, 0.09 + 0.09 * h, cleared === null && n % 4 === 0);
    }
  };
  g.cache('camp' + id, grown, [x, grade(x, z), z, radius, cleared === null].join(), 'visible');
  for (const [n, at] of nests.entries()) {
    const own = run.host.find((foe) => foe.kind === 'nest' && Math.hypot(foe.x - at.x, foe.z - at.z) < 0.5);
    nest(at.x, at.z, at.left, seed + n, own ? Math.min(1, own.hurt / flinches) : 0, t);
  }
}
