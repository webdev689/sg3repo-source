// What each kind of world grows, painted: a tree, a tall plant, a low one and a tuft, in the planet's own cast.
import type { Point } from '../render/g.ts';
import { add, Painter, type Painted, type Ramp } from './plantPainter.ts';
import { crown, frond, ramp, roots, rosette, trunk, tuft, twigs } from './plantShapes.ts';
import { cast, type Province, type Terrain } from './provinces.ts';

const { PI, cos, sin } = Math;
const ground: Point = [0, 0, 0];

type Paint = (p: Painter, ink: (dark: number, mid: number, light: number) => Ramp) => void;
/** A sheet's width and height in metres, its pixels a metre, and what is painted on it. */
type Sheet = readonly [across: number, up: number, scale: number, paint: Paint];

const sets: Record<Terrain, readonly [tree: Sheet, tall: Sheet, low: Sheet, tuft: Sheet]> = {
  spore: [
    [
      6.4,
      6.9,
      27,
      (p, ink) => {
        const bark = ink(0x17181d, 0x54443a, 0x86705a),
          leaves = ink(0x10201f, 0x31584a, 0x93a672),
          sac = ink(0x6b3a22, 0xc9792f, 0xffd27a);
        roots(p, 6, 1.1, 0.16, bark);
        const fork = trunk(p, [ground, [-0.24, 1.3, 0], [0.12, 2.5, 0], [-0.06, 3.5, 0]], 0.3, 0.17, bark);
        for (const [x, y, z, size] of [
          [-1.75, 4.5, -0.3, 1.05],
          [1.8, 4.9, -0.2, 1.1],
          [0.05, 5.9, 0.2, 1.25],
          [-0.55, 4.7, 0.7, 0.8],
        ] as const) {
          p.stem(fork, [x, y, z], 0.13, 0.05, bark, x * 0.12, 0.14);
          crown(p, [x, y + 0.2, z], [size, 0.46 * size, 0.8], 190, { long: 0.42, wide: 0.17, ramp: leaves });
          for (let i = 0; i < 4; i++) {
            const at: Point = [x + p.between(-0.8, 0.8) * size, y - 0.1, z + 0.35],
              low = add(at, [0, -p.between(0.35, 0.85), 0]);
            p.stem(at, low, 0.012, 0.012, bark);
            p.egg(low, [0.07, 0.1, 0.07], sac, { lift: 0.06 });
          }
        }
      },
    ],
    [
      1.9,
      2,
      66,
      (p, ink) => {
        const leaves = ink(0x0f1f22, 0x35554c, 0x93a474),
          stalk = ink(0x261c1f, 0x6b4c3c, 0xa17f5c),
          cap = ink(0x35231f, 0x9a6a45, 0xe2c48c),
          pore = ink(0x9f4f24, 0xe58f36, 0xffe08c);
        rosette(p, ground, 26, { rise: 1.25, fall: -0.25, long: 0.86, wide: 0.12, ramp: leaves });
        for (const [x, y, size] of [
          [-0.62, 1.12, 0.13],
          [-0.3, 1.45, 0.16],
          [0.06, 1.78, 0.19],
          [0.42, 1.36, 0.15],
          [0.68, 1.02, 0.12],
        ] as const) {
          const top: Point = [x, y, p.between(-0.1, 0.22)];
          p.stem([x * 0.12, 0.1, 0], top, 0.028, 0.017, stalk, -x * 0.14);
          p.egg(top, [size, size * 0.86, size], cap, { floor: -0.35, rough: 0.12 });
          for (let i = 0; i < 6; i++)
            p.egg(
              add(top, [p.between(-0.7, 0.7) * size, p.between(0, 0.66) * size, size * 0.8]),
              [0.018, 0.022, 0.02],
              pore,
              { lift: 0.35 },
            );
        }
      },
    ],
    [
      1.7,
      1.2,
      80,
      (p, ink) => {
        const leaves = ink(0x0f1f21, 0x33564b, 0x9cab76);
        for (let i = 0; i < 13; i++) frond(p, (i * 2 * PI) / 13 + p.between(0, 0.3), p.between(0.85, 1.2), leaves);
        rosette(p, ground, 14, { rise: 0.75, fall: -0.4, long: 0.5, wide: 0.09, ramp: leaves, lift: -0.12 });
      },
    ],
    [1.2, 0.5, 104, (p, ink) => tuft(p, 0.52, 0.36, 74, ink(0x14251f, 0x3f6146, 0xaab36f))],
  ],
  ocean: [
    [
      6.6,
      6.3,
      27,
      (p, ink) => {
        const bark = ink(0x1b1b20, 0x5c5046, 0x9a8a72),
          leaves = ink(0x0d2426, 0x2f6257, 0x9cbd8a);
        for (let i = 0; i < 11; i++) {
          const x = (i - 5) * 0.4 + p.between(-0.1, 0.1),
            z = p.between(-0.7, 0.7);
          p.stem([x * 0.16, 2.1 - Math.abs(x) * 0.36, z * 0.2], [x, 0, z], 0.095, 0.05, bark, -x * 0.26, 0.1);
        }
        const fork = trunk(
          p,
          [
            [0, 1.7, 0],
            [0.16, 2.7, 0],
            [-0.04, 3.4, 0],
          ],
          0.26,
          0.18,
          bark,
        );
        for (const [x, y, z, size] of [
          [-1.7, 4.1, -0.2, 1.2],
          [1.6, 4.2, -0.3, 1.15],
          [0, 5.1, -0.1, 1.35],
          [0.5, 4.1, 0.7, 1],
        ] as const) {
          p.stem(fork, [x * 0.85, y - 0.2, z], 0.13, 0.06, bark, x * 0.1, 0.12);
          crown(p, [x, y, z], [size, 0.72 * size, 0.9], 230, { long: 0.34, wide: 0.2, ramp: leaves }, 0.1);
        }
      },
    ],
    [
      1.5,
      2.2,
      66,
      (p, ink) => {
        const reed = ink(0x14282a, 0x47685a, 0xb3bb86),
          head = ink(0x2a1a18, 0x74492f, 0xb27f4f);
        for (let i = 0; i < 30; i++)
          p.leaf([p.between(-0.3, 0.3), 0, p.between(-0.2, 0.2)], {
            ...{ turn: p.random() * 2 * PI, rise: p.between(1.36, 1.56), fall: p.between(0.5, 1.4), ramp: reed },
            ...{ long: p.between(1, 1.9), wide: 0.042, belly: 0.2, lift: p.between(-0.1, 0.08) },
          });
        for (const x of [-0.36, -0.14, 0.05, 0.25, 0.44]) {
          const top: Point = [x * 1.25, 1.52 + p.between(0, 0.42), 0.2];
          p.stem([x * 0.6, 0, 0.1], add(top, [0, 0.2, 0]), 0.013, 0.008, reed, 0.03);
          p.stem(add(top, [0, -0.16, 0.03]), add(top, [0, 0.08, 0.03]), 0.036, 0.034, head, 0, 0.12);
        }
      },
    ],
    [
      1.7,
      1,
      80,
      (p, ink) => {
        const leaves = ink(0x16303a, 0x52807f, 0xc4d9b8),
          bloom = ink(0x7d7f86, 0xd2cdb4, 0xfff6dc);
        rosette(p, ground, 12, { rise: 0.7, fall: -0.35, long: 0.72, wide: 0.34, ramp: leaves, belly: 0.55 });
        rosette(p, [0, 0.04, 0], 9, {
          rise: 1.2,
          fall: 0.35,
          long: 0.6,
          wide: 0.27,
          ramp: leaves,
          belly: 0.55,
          lift: 0.08,
        });
        for (let i = 0; i < 5; i++) {
          const top: Point = [p.between(-0.32, 0.32), p.between(0.66, 0.92), 0.2];
          p.stem([top[0] * 0.3, 0.1, 0.1], top, 0.014, 0.01, leaves, 0.03);
          for (let k = 0; k < 9; k++)
            p.egg(add(top, [p.between(-0.09, 0.09), p.between(-0.05, 0.07), 0.05]), [0.021, 0.021, 0.02], bloom, {
              lift: 0.2,
            });
        }
      },
    ],
    [
      1.1,
      0.42,
      104,
      (p, ink) => {
        const flesh = ink(0x1d3230, 0x577a58, 0xb7bf7f),
          tip = ink(0x5c2430, 0xa84a45, 0xe99a72);
        for (let i = 0; i < 44; i++) {
          const x = p.between(-0.42, 0.42),
            high = p.between(0.1, 0.33) * (1 - x * x * 2.4),
            z = p.between(-0.12, 0.12),
            lean = x * 0.24;
          p.stem([x, 0, z], [x + lean * 0.7, high * 0.7, z], 0.021, 0.019, flesh);
          p.stem([x + lean * 0.7, high * 0.7, z], [x + lean, high, z], 0.02, 0.012, tip);
        }
      },
    ],
  ],
  frost: [
    [
      4.2,
      7.2,
      27,
      (p, ink) => {
        const bark = ink(0x1c1d25, 0x4e4a4c, 0x857d78),
          needles = ink(0x13242e, 0x34545c, 0x7f9c98),
          snow = ink(0x7f97ab, 0xc3d6e2, 0xffffff);
        trunk(p, [ground, [0.06, 3, 0], [-0.04, 6.4, 0]], 0.17, 0.05, bark);
        for (let row = 0; row < 17; row++) {
          const y = 1.15 + row * 0.315,
            reach = 2.05 * (1 - row / 18.5) * p.between(0.8, 1.1);
          for (let i = 0; i < 12; i++) {
            const turn = ((i + p.random()) * 2 * PI) / 12,
              bough = {
                turn,
                rise: p.between(-0.15, 0.2),
                fall: p.between(-1.15, -0.7),
                wide: 0.34,
                belly: 0.4,
                long: reach * p.between(0.7, 1.08),
              };
            p.leaf([0, y, 0], { ...bough, ramp: needles, lift: p.between(-0.16, 0.04) });
            if (p.random() < 0.5)
              p.leaf([0, y + 0.07, 0.02], {
                ...bough,
                long: bough.long * p.between(0.6, 0.9),
                wide: 0.17,
                ramp: snow,
                lift: 0.06,
              });
          }
        }
        for (let i = 0; i < 6; i++)
          p.leaf([0, 6.3, 0], { turn: i, rise: 1.4, fall: 1.2, long: 0.6, wide: 0.12, ramp: i % 2 ? snow : needles });
      },
    ],
    [
      1.9,
      1.8,
      66,
      (p, ink) => {
        const wood = ink(0x20202a, 0x59505a, 0x9d939b),
          rime = ink(0x8fa9bd, 0xd0e2ec, 0xffffff);
        for (const turn of [0.75, 1.15, 1.5, 1.9, 2.35])
          twigs(p, [0, 0, p.between(-0.1, 0.1)], turn, 0.52, 0.036, wood, 3, (at) => {
            p.egg(at, [0.03, 0.034, 0.03], rime, { lift: 0.15 });
            if (p.random() < 0.6)
              p.shard(add(at, [0, -0.02, 0.05]), add(at, [p.between(-0.04, 0.04), -0.13, 0.05]), 0.026, rime);
          });
      },
    ],
    [
      1.5,
      0.72,
      84,
      (p, ink) => {
        const heath = ink(0x1a2430, 0x4a5a60, 0x93a194),
          bell = ink(0x4a2b46, 0x8f5a80, 0xd6a4bf),
          snow = ink(0x8aa3b8, 0xcadbe6, 0xffffff);
        for (let i = 0; i < 260; i++) {
          const x = p.between(-0.62, 0.62),
            y = Math.sqrt(1 - (x / 0.66) ** 2) * p.between(0.1, 0.5),
            top = y > 0.36 * Math.sqrt(1 - (x / 0.66) ** 2);
          p.leaf([x, y, p.between(-0.2, 0.25)], {
            ...{ turn: p.random() * 2 * PI, rise: 1.2, fall: 0.5, long: 0.1, wide: 0.03, lift: p.between(-0.1, 0.1) },
            ramp: top && p.random() < 0.6 ? snow : p.random() < 0.16 ? bell : heath,
          });
        }
      },
    ],
    [1.1, 0.48, 104, (p, ink) => tuft(p, 0.46, 0.34, 60, ink(0x33495a, 0x8ba3a8, 0xf2fbff), 0, 0.022)],
  ],
  desert: [
    [
      3.6,
      5.8,
      30,
      (p, ink) => {
        const rib = ink(0x1c2a2a, 0x55704f, 0xb6b87a),
          spine = ink(0xb98d57, 0xe6cf98, 0xfff3cf),
          bloom = ink(0x7c2f2a, 0xcf5f3c, 0xffb765);
        const column = (points: readonly Point[], r: number) => {
          trunk(p, points, r, r * 0.92, rib, 0);
          const top = points.at(-1)!;
          p.egg(top, [r * 0.93, r * 1.1, r], rib);
          // Ribs run up it, with spines along each.
          points.slice(1).forEach((to, i) => {
            const from = points[i]!,
              high = Math.hypot(to[0] - from[0], to[1] - from[1]);
            for (let k = 0; k < high * 6; k++)
              for (const s of [-0.75, -0.3, 0.2, 0.65]) {
                const at = add(from, add(to, from, -1), k / (high * 6));
                if (p.random() < 0.62)
                  p.egg(add(at, [s * r, p.between(-0.05, 0.05), r * 1.06]), [0.019, 0.03, 0.02], spine, {
                    lift: p.between(-0.35, 0),
                  });
              }
          });
          for (let k = 0; k < 5; k++)
            p.egg(
              add(top, [(k - 2) * r * 0.38, r * 1.02 - Math.abs(k - 2) * 0.05, r * 0.4]),
              [0.06, 0.09, 0.05],
              bloom,
            );
        };
        column([ground, [0.05, 2.4, 0], [0, 4.9, 0]], 0.34);
        column(
          [
            [0, 1.7, 0],
            [-0.85, 1.95, 0],
            [-1.05, 3.5, 0],
          ],
          0.23,
        );
        column(
          [
            [0, 2.3, 0],
            [0.8, 2.6, 0.1],
            [0.98, 3.9, 0.1],
          ],
          0.21,
        );
        rosette(p, ground, 9, { rise: 0.9, fall: 0.1, long: 0.5, wide: 0.07, ramp: spine, lift: -0.2 });
      },
    ],
    [
      2,
      2.5,
      60,
      (p, ink) => {
        const flesh = ink(0x24343a, 0x6a8475, 0xc9cc9a),
          mast = ink(0x3a2620, 0x8a5f3e, 0xc99a60),
          bloom = ink(0x9a4b22, 0xe09a3b, 0xffe59a);
        rosette(p, ground, 22, { rise: 0.95, fall: 0.35, long: 0.86, wide: 0.17, ramp: flesh, belly: 0.4 });
        rosette(p, [0, 0.05, 0], 9, {
          rise: 1.35,
          fall: 1,
          long: 0.7,
          wide: 0.13,
          ramp: flesh,
          belly: 0.4,
          lift: 0.08,
        });
        p.stem([0, 0.2, 0], [0.06, 2.3, 0], 0.035, 0.014, mast, 0.04, 0.12);
        for (let i = 0; i < 9; i++) {
          const y = 1.35 + i * 0.105,
            side = i % 2 ? 1 : -1,
            tip: Point = [0.04 + side * (0.4 - i * 0.034), y + 0.13, 0.08];
          p.stem([0.04, y, 0.03], tip, 0.012, 0.01, mast);
          crown(p, tip, [0.12, 0.05, 0.08], 16, { long: 0.07, wide: 0.04, ramp: bloom }, -0.8);
        }
      },
    ],
    [
      1.8,
      1.1,
      76,
      (p, ink) => {
        const wood = ink(0x2a1d1b, 0x74553c, 0xbb9464),
          leaf = ink(0x4c4428, 0x8f8147, 0xd6c27c);
        for (const turn of [0.35, 0.8, 1.2, 1.6, 2, 2.4, 2.8])
          twigs(p, [0, 0, p.between(-0.1, 0.1)], turn, 0.36, 0.024, wood, 3, (at) => {
            for (let i = 0; i < 2; i++)
              p.leaf(at, { turn: p.random() * 2 * PI, rise: 0.9, fall: 0.2, long: 0.075, wide: 0.035, ramp: leaf });
          });
      },
    ],
    [1.1, 0.5, 104, (p, ink) => tuft(p, 0.44, 0.36, 58, ink(0x573a24, 0xab8349, 0xf0d694), 0, 0.022)],
  ],
  cinder: [
    [
      5,
      6.1,
      27,
      (p, ink) => {
        const char = ink(0x0c0c10, 0x2c282c, 0x6d625e),
          ember = ink(0x8f2413, 0xf0641f, 0xffd873);
        roots(p, 6, 0.95, 0.15, char);
        const points: Point[] = [ground, [0.16, 1.4, 0], [-0.12, 2.7, 0], [0.1, 3.9, 0]];
        const top = trunk(p, points, 0.28, 0.17, char, 0.3);
        for (const [from, turn, long] of [
          [points[1]!, 2.5, 0.85],
          [points[2]!, 0.55, 1.2],
          [points[2]!, 2.35, 1],
          [top, 1.15, 0.9],
          [top, 1.95, 0.8],
        ] as const)
          twigs(p, from, turn, long, 0.1, char, 2, () => {});
        // Splits in the bark, still alight.
        for (let i = 0; i < 26; i++) {
          const t = p.random() * 2.99,
            a = points[Math.floor(t)]!,
            at = add(a, add(points[Math.floor(t) + 1]!, a, -1), t % 1);
          p.stem(
            add(at, [p.between(-0.13, 0.13), 0, 0.3]),
            add(at, [p.between(-0.1, 0.1), p.between(0.14, 0.36), 0.3]),
            0.017,
            0.008,
            ember,
          );
        }
      },
    ],
    [
      1.7,
      1.8,
      66,
      (p, ink) => {
        const stalk = ink(0x111015, 0x3a3236, 0x7f6c66),
          bell = ink(0x5d1812, 0xd7471b, 0xffd06a);
        rosette(p, ground, 20, { rise: 1.2, fall: -0.2, long: 0.72, wide: 0.1, ramp: stalk });
        for (const x of [-0.6, -0.36, -0.1, 0.2, 0.46, 0.66]) {
          const top: Point = [x, 1.62 - x * x * 1.3 + p.between(-0.16, 0.05), p.between(-0.05, 0.2)];
          p.stem([x * 0.14, 0.05, 0], top, 0.022, 0.012, stalk, -x * 0.12);
          for (let i = 0; i < 4; i++) {
            const at = add(top, [(i % 2 ? 1 : -1) * 0.075, -0.13 * i, 0.03]);
            p.egg(at, [0.036, 0.06, 0.04], bell);
            p.leaf(add(at, [0, 0.06, 0.03]), {
              turn: i % 2 ? 0 : PI,
              rise: 0.3,
              fall: -1.2,
              long: 0.09,
              wide: 0.05,
              ramp: stalk,
            });
          }
        }
      },
    ],
    [
      1.6,
      1.05,
      80,
      (p, ink) => {
        const leaves = ink(0x101014, 0x373236, 0x837370),
          tip = ink(0x7a2314, 0xe4581e, 0xffc866);
        for (let i = 0; i < 11; i++)
          frond(
            p,
            (i * 2 * PI) / 11 + p.between(0, 0.35),
            p.between(0.7, 1.02),
            leaves,
            0.28,
            1.3,
            i % 3 ? undefined : tip,
          );
      },
    ],
    [1.1, 0.46, 104, (p, ink) => tuft(p, 0.44, 0.32, 54, ink(0x1a191d, 0x5a5350, 0xb5a89c), 0, 0.022)],
  ],
  crystal: [
    [
      5.4,
      6.7,
      27,
      (p, ink) => {
        const bark = ink(0x171528, 0x4a4365, 0x8f86ad),
          glass = ink(0x3a3570, 0x8d8bcd, 0xf0f2ff);
        roots(p, 6, 1, 0.15, bark);
        const fork = trunk(p, [ground, [0.18, 1.3, 0], [-0.1, 2.6, 0], [0.04, 3.5, 0]], 0.27, 0.16, bark);
        for (const [x, y] of [
          [-1.7, 4.2],
          [-0.8, 5.4],
          [0.3, 5.9],
          [1.3, 5],
          [1.9, 3.9],
          [-0.1, 4.4],
        ] as const) {
          p.stem(fork, [x, y, 0], 0.11, 0.05, bark, x * 0.1, 0.14);
          for (let i = 0; i < 13; i++) {
            const turn = p.between(-0.5, PI + 0.5),
              long = p.between(0.35, 0.95);
            p.shard(
              [x, y, p.between(-0.3, 0.3)],
              [x + cos(turn) * long, y + sin(turn) * long * 0.9, 0],
              p.between(0.12, 0.24),
              glass,
              p.between(-0.34, -0.04),
            );
          }
        }
      },
    ],
    [
      1.7,
      1.9,
      66,
      (p, ink) => {
        const leaves = ink(0x1b1a34, 0x514d7e, 0xa6a4cf),
          glass = ink(0x4a4a92, 0xa3a9e6, 0xffffff);
        rosette(p, ground, 22, { rise: 1.2, fall: -0.1, long: 0.78, wide: 0.09, ramp: leaves });
        for (const x of [-0.58, -0.26, 0.05, 0.36, 0.62]) {
          const top: Point = [x, 1.5 - x * x + p.between(-0.1, 0.12), 0.15];
          p.stem([x * 0.12, 0.05, 0], top, 0.02, 0.013, leaves, -x * 0.12);
          for (let i = 0; i < 7; i++) {
            const turn = 0.25 + (i * (PI - 0.5)) / 6;
            p.shard(top, add(top, [cos(turn) * 0.2, sin(turn) * 0.27, 0]), 0.06, glass, p.between(-0.3, 0));
          }
        }
      },
    ],
    [
      1.6,
      1.15,
      80,
      (p, ink) => {
        const glass = ink(0x2f2c62, 0x7f7dc4, 0xeef0ff);
        for (let i = 0; i < 24; i++) {
          const turn = p.between(0.3, PI - 0.3),
            long = p.between(0.35, 1.02) * (0.62 + 0.4 * sin(turn));
          p.shard(
            [cos(turn) * 0.16, 0, p.between(-0.3, 0.3)],
            [cos(turn) * long, sin(turn) * long, 0],
            p.between(0.06, 0.14),
            glass,
            p.between(-0.18, 0.06),
          );
        }
      },
    ],
    [1.1, 0.5, 104, (p, ink) => tuft(p, 0.44, 0.36, 56, ink(0x2b2a52, 0x7a78b2, 0xe2e4ff), 0, 0.022)],
  ],
  storm: [
    [
      8.2,
      5.4,
      27,
      (p, ink) => {
        const bark = ink(0x17181f, 0x4d4a50, 0x8d8680),
          leaves = ink(0x101e2c, 0x36566a, 0x98b0a8);
        roots(p, 6, 1, 0.16, bark);
        const top = trunk(p, [ground, [0.18, 1.2, 0], [0.85, 2.5, 0], [1.7, 3.5, 0]], 0.29, 0.14, bark);
        // Everything it has streams downwind.
        for (const [x, y, size] of [
          [1.4, 3.4, 0.9],
          [2.1, 3.95, 1],
          [2.9, 4.05, 0.85],
          [1.9, 3, 0.75],
          [1, 2.75, 0.5],
        ] as const) {
          p.stem(top, [x, y, 0], 0.1, 0.04, bark, 0.05);
          for (let i = 0; i < 150; i++)
            p.leaf([x + p.between(-0.9, 0.5) * size, y + p.between(-0.32, 0.4) * size, p.between(-0.5, 0.5)], {
              ...{ turn: p.between(-0.6, 0.6), rise: p.between(-0.1, 0.4), fall: p.between(-0.5, 0.1), belly: 0.35 },
              ...{ long: p.between(0.35, 0.8), wide: 0.13, ramp: leaves, lift: p.between(-0.16, 0.08) },
            });
        }
      },
    ],
    [
      3,
      1.9,
      62,
      (p, ink) => {
        const reed = ink(0x18242f, 0x4c6470, 0xb9c4b0),
          plume = ink(0x5f6473, 0xaab0b8, 0xf6f4ea);
        for (let i = 0; i < 34; i++)
          p.leaf([p.between(-0.25, 0.25), 0, p.between(-0.2, 0.2)], {
            ...{ turn: p.between(-0.45, 0.45), rise: p.between(1.2, 1.5), fall: p.between(-0.5, 0.35), ramp: reed },
            ...{ long: p.between(0.9, 1.75), wide: 0.045, belly: 0.2, lift: p.between(-0.12, 0.08) },
          });
        for (let i = 0; i < 6; i++) {
          const from: Point = [-0.15 + i * 0.08, 0, 0.1],
            top: Point = [0.37 + i * 0.13, 1.42 + p.between(-0.25, 0.2), 0.2];
          p.stem(from, top, 0.014, 0.008, reed, 0.14);
          for (let k = 0; k < 12; k++)
            p.leaf(add(top, [k * 0.017 - 0.1, k * 0.008 - 0.1, 0.03]), {
              turn: 0,
              rise: 0.5,
              fall: -0.6,
              long: 0.2,
              wide: 0.024,
              ramp: plume,
            });
        }
      },
    ],
    [
      1.5,
      0.75,
      84,
      (p, ink) => {
        const cushion = ink(0x16262f, 0x40606a, 0x9eb3a2),
          bloom = ink(0x6d4664, 0xc08aa8, 0xffe3ea);
        for (let i = 0; i < 230; i++) {
          const x = p.between(-0.6, 0.6);
          p.leaf([x, Math.sqrt(1 - (x / 0.64) ** 2) * p.between(0, 0.3), p.between(-0.2, 0.2)], {
            ...{ turn: p.between(-0.9, 0.9), rise: 1.1, fall: 0.2, long: 0.16, wide: 0.022, ramp: cushion },
            lift: p.between(-0.14, 0.1),
          });
        }
        for (let i = 0; i < 12; i++) {
          const x = p.between(-0.48, 0.4),
            top: Point = [x + 0.14, 0.42 + p.between(0, 0.22), 0.25];
          p.stem([x, 0.2, 0.2], top, 0.008, 0.008, cushion, 0.03);
          p.egg(top, [0.038, 0.03, 0.03], bloom, { rough: 0.3, lift: 0.1 });
        }
      },
    ],
    [1.3, 0.42, 104, (p, ink) => tuft(p, 0.46, 0.34, 66, ink(0x1c2c35, 0x57737a, 0xc3cdb4), 0.75)],
  ],
};

/** A planet's four, painted: numbers alone. */
export function paintPlants(p: Province): Painted[] {
  const ink = (...tones: [number, number, number]) => ramp(...(tones.map((tone) => cast(p, tone)) as typeof tones));
  return sets[p.terrain].map(([across, up, scale, paint], i) => {
    const painter = new Painter(across, up, scale, 7919 * (i + 1));
    paint(painter, ink);
    return painter.done();
  });
}
