import { cl, mix, sm } from '../field/kit.ts';
import { windAt } from './front.ts';
import { landscape, random } from './land.ts';
import type { Province, Terrain } from './provinces.ts';
import { settle } from './cityPlace.ts';
import type { planCity } from './cityPlan.ts';

export const formations = [
  'Timberline',
  'Switchbacks',
  'Archipelago',
  'Rift canyon',
  'Impact basin',
  'Sea cliffs',
  'Lava branches',
  'Fallen city',
] as const;
export type Shape = (typeof formations)[number];
export const defaults: Record<Terrain, Shape> = {
  spore: 'Timberline',
  frost: 'Switchbacks',
  cinder: 'Lava branches',
  ocean: 'Archipelago',
  desert: 'Impact basin',
  crystal: 'Fallen city',
  storm: 'Sea cliffs',
};
export const setting: Record<Shape, string> = {
  'Timberline':
    'Follow the logging roads from the tree line to the old farms. Branch tracks enter the forest where the pavement runs out.',
  'Switchbacks':
    'A covered pass cuts through the ridge. A longer switchback climbs the western face, with the valley dropping away below.',
  'Archipelago':
    'A chain of occupied islands linked by freight causeways. Follow the line of piers to the offshore loading station.',
  'Rift canyon': 'A ravine winds through layered rock. The high crossings link two shelves above the canyon floor.',
  'Impact basin':
    'The road curves around a fractured rim. Homesteads cling to the slope below the crest and the floor opens into a wide bowl.',
  'Sea cliffs':
    'A broken shelf separates the coastal road from the water. Look seaward for a loading platform beyond the headlands.',
  'Lava branches': 'Hot fissures divide the field into basalt shelves. Several flows converge under the southern road.',
  'Fallen city':
    'A walled city, empty and still standing. Red growth spreads from the scar it tore through the blocks.',
};
// A scaffold fixes which features the road network must connect. A local frame rotates
// the whole watershed. Individual junctions, bends, lot positions and grades follow the seed.
type Block = { loop: number[][]; extras: number[][]; links: number[][]; pad: number[] };
const plans: Record<Shape, Block> = {
  'Timberline': {
    loop: [
      [-700, -262],
      [-320, -619],
      [256, -505],
      [620, -261],
      [571, 353],
      [122, 635],
      [-409, 565],
      [-634, 202],
    ],
    extras: [
      [-192, -28],
      [212, 108],
    ],
    links: [
      [0, 8],
      [8, 9],
      [9, 4],
      [9, 2],
      [8, 6],
    ],
    pad: [0, 1, 2, 4, 5, 6],
  },
  'Switchbacks': {
    loop: [
      [-692, 412],
      [-634, -465],
      [-262, -632],
      [411, -514],
      [602, 40],
      [398, 556],
      [-109, 617],
    ],
    extras: [[34, 7]],
    links: [
      [2, 7],
      [7, 4],
      [7, 6],
    ],
    pad: [0, 1, 2, 3, 4, 5],
  },
  'Archipelago': {
    loop: [
      [-646, -306],
      [-192, -621],
      [433, -511],
      [666, 19],
      [374, 551],
      [-215, 637],
      [-632, 282],
    ],
    extras: [[0, 5]],
    links: [
      [0, 7],
      [7, 3],
      [7, 5],
    ],
    pad: [0, 1, 2, 3, 4, 5],
  },
  'Rift canyon': {
    loop: [
      [-585, -505],
      [-327, -296],
      [-388, 171],
      [-507, 577],
      [389, 569],
      [584, 271],
      [344, -103],
      [534, -545],
    ],
    extras: [],
    links: [[2, 6]],
    pad: [0, 2, 3, 4, 5, 7],
  },
  'Impact basin': {
    loop: [
      [-595, 111],
      [-529, -339],
      [-115, -655],
      [306, -540],
      [591, -203],
      [575, 238],
      [268, 571],
      [-255, 576],
    ],
    extras: [[-62, 34]],
    links: [
      [1, 8],
      [8, 5],
    ],
    pad: [0, 1, 2, 4, 6, 7],
  },
  'Sea cliffs': {
    loop: [
      [-626, -332],
      [-304, -609],
      [192, -605],
      [378, -182],
      [193, 266],
      [306, 570],
      [-311, 631],
      [-571, 124],
    ],
    extras: [[-175, 88]],
    links: [
      [1, 8],
      [8, 4],
      [7, 8],
    ],
    pad: [0, 1, 2, 4, 5, 6],
  },
  'Lava branches': {
    loop: [
      [-646, -24],
      [-416, -546],
      [106, -635],
      [629, -346],
      [588, 224],
      [105, 638],
      [-487, 426],
    ],
    extras: [
      [-125, -100],
      [90, 177],
    ],
    links: [
      [1, 7],
      [7, 8],
      [8, 4],
      [8, 5],
      [7, 6],
    ],
    pad: [0, 1, 2, 3, 5, 6],
  },
  'Fallen city': {
    loop: [
      [-635, -528],
      [-122, -537],
      [519, -548],
      [560, -51],
      [575, 540],
      [1, 563],
      [-619, 565],
      [-632, 17],
    ],
    // The trunk roads end at the city's four gates, which take the numbers after the loop's.
    extras: [],
    links: [],
    pad: [0, 1, 2, 4, 5, 6],
  },
};
export function geography(province: Province, seed: number, shape: Shape, radius: number, town?: typeof planCity) {
  const r = random(seed ^ 0x2aaf712),
    base = landscape(province, seed),
    n = base.n;
  const angle = Math.floor(r() * 4) * Math.PI * 0.5 + (r() - 0.5) * 0.245,
    cos = Math.cos(angle),
    sin = Math.sin(angle),
    scale = radius / 1024;
  const rotate = (u: number, v: number) => ({ x: (u * cos - v * sin) * scale, z: (u * sin + v * cos) * scale });
  const plan = plans[shape],
    city = shape === 'Fallen city',
    island = shape === 'Archipelago',
    loose = city ? 18 : shape === 'Switchbacks' ? 36 : 100;
  const anchors = [...plan.loop, ...plan.extras].map(([u, v]) => ({
    x: u! + (r() - 0.5) * loose,
    z: v! + (r() - 0.5) * loose,
  }));
  const positions = anchors.map((p) => rotate(p.x, p.z));
  const centre = rotate((r() - 0.5) * 32, (r() - 0.5) * 24);
  const place = city
    ? settle({ ...centre, y: 21 + 7 * r() }, angle, seed + 90437, radius > 1024 ? 1.22 : 1, town)
    : undefined;
  const links = plan.loop.map((_, i) => [i, (i + 1) % plan.loop.length] as [number, number]);
  plan.links.forEach((pair, i) => {
    if (i === plan.links.length - 1 && i >= 2 && r() < 0.45 && !city) return;
    links.push([pair[0]!, pair[1]!]);
  });
  if (place) {
    const gate = positions.length;
    positions.push(...place.corners);
    const [east, west] = place.mirror > 0 ? [3, 7] : [7, 3];
    links.push([5, gate], [east, gate + 1], [1, gate + 2], [west, gate + 3]);
  }
  const shift = r() * 6.28,
    sea = (z: number) => 489 + 80 * Math.sin(z * 0.009 + shift) + 65 * Math.cos(z * 0.006);
  const fracture = (z: number) => 78 * Math.sin(z / 225 + shift) + 61 * Math.sin(z / 90 + shift * 0.6);
  const ridges = (x: number, z: number) => Math.pow(1 - Math.abs(2 * n(x * 1.45, z * 0.64, 172, 841) - 1), 2);
  const factor = { frost: 1.3, cinder: 1.09, crystal: 1.15, spore: 0.86, ocean: 0.7, desert: 1.15, storm: 1.12 }[
    province.terrain
  ];
  const wind = windAt(seed);
  const cones = Array.from({ length: 5 }, () => ({ x: r() * 1480 - 740, z: r() * 1480 - 740, rad: 65 + r() * 125 }));
  function raw(X: number, Z: number) {
    const x = (X * cos + Z * sin) / scale,
      z = (Z * cos - X * sin) / scale;
    const a = n(x, z, 258, 12),
      b = n(x, z, 96, 55),
      c = n(x, z, 41, 104),
      g = n(x, z, 15, 7);
    const f = (b - 0.5) * 27 + (c - 0.5) * 11 + (g - 0.5) * 3.9 + (n(X, Z, 7, 300) - 0.5) * 1.5;
    const v = x + 66 * (b - 0.5),
      w = z + 76 * (a - 0.5),
      crest = ridges(v, w);
    let y = 0;
    switch (shape) {
      case 'Timberline': {
        const folds = sm((a + 0.31 * b - 0.59) * 4.1),
          hollow = Math.abs(x - 138 * Math.sin(z * 0.008 + shift) - 63 * (b - 0.5));
        y = 9 + 18 * a + folds * (31 + 60 * crest) + crest * (6 + 49 * a) + f * 0.65;
        y = mix(3 + 7 * a + c * 4, y, sm(hollow / 157));
        break;
      }
      case 'Switchbacks': {
        const slope = Math.abs(x + 137 * Math.sin(z * 0.005 + shift) + 60 * (a - 0.5));
        y = 15 + 25 * a + f + sm(slope / 508) * (66 + 66 * a + crest * 119) + 62 * crest * sm((b - 0.14) * 1.9);
        y += 83 * sm(1 - Math.abs(z + 402 + 65 * Math.sin(x * 0.011)) / 163);
        break;
      }
      case 'Archipelago': {
        let d = -700;
        for (let k = 0; k < anchors.length; k++) {
          const t = anchors[k]!;
          d = Math.max(
            d,
            (k === 7 ? 205 : 221 + 32 * Math.sin(shift + k * 2.14)) -
              Math.hypot((x - t.x) * (0.93 + 0.16 * b), (z - t.z) * (0.89 + 0.2 * c)),
          );
        }
        d += 46 * (b - 0.5) + 35 * (c - 0.5) + 10 * (g - 0.5);
        y =
          -13 +
          sm((d + 39) / 74) * (21 + 9 * b) +
          sm((d - 14) / 145) * (15 + 67 * a * crest + 27 * b + f) +
          22 * sm((n(v, w, 94, 232) - 0.74) / 0.17);
        break;
      }
      case 'Rift canyon': {
        const d = Math.abs(x - fracture(z)) + f;
        const wall = sm((d - 29) / 44) * 37 + sm((d - 78) / 30) * 46 + sm((d - 135) / 25) * 28;
        const branch = Math.abs(z + 380 * Math.sin(x * 0.005 + shift) + f);
        y = mix(
          -12 + sm((d - 11) / 24) * 18,
          9 + wall + 52 * crest + 31 * a + f - 47 * (1 - sm(branch / 76)),
          sm((d - 26) / 83),
        );
        break;
      }
      case 'Impact basin': {
        const d = Math.hypot(v, w * 0.96) + f;
        y =
          10 +
          24 * a +
          f * 0.51 +
          24 * crest +
          Math.pow(Math.max(0, 1 - Math.abs(d - 499) / 213), 1.5) * (84 + 111 * b + 53 * crest);
        for (const p of cones) {
          const t = Math.hypot(p.x - x, p.z - z) + c * 11 - p.rad;
          y += 23 * sm(1 - Math.abs(t) / 45) - cl(-t / 64) * 16;
        }
        break;
      }
      case 'Sea cliffs': {
        const d = sea(w) - x + f * 1.4;
        y =
          -15 +
          sm((d + 27) / 53) * 18 +
          sm((d - 6) / 48) * (42 + 63 * b + f) +
          sm((d - 70) / 242) * (30 + 64 * crest + f);
        if (d < 0) y += 54 * sm((n(v, w, 76, 114) - 0.71) / 0.22);
        break;
      }
      case 'Lava branches': {
        // The banks wander off the fissures, and each flow swells and narrows on its way.
        const u = x + 62 * (n(x, z, 118, 71) - 0.5) + 30 * (n(x, z, 47, 23) - 0.5),
          q = z + 62 * (n(x, z, 126, 319) - 0.5) + 30 * (n(x, z, 52, 188) - 0.5);
        const d =
          Math.min(
            Math.abs(u - fracture(q)),
            Math.abs(q + 0.44 * u - 31 - 92 * Math.sin(u * 0.008 + shift)) * 0.86,
            Math.hypot(u + 376 + q * 0.27 + 84 * Math.sin(q * 0.006), Math.max(0, q - 60)),
          ) +
          24 * (n(x, z, 88, 447) - 0.5) +
          f * 0.3;
        const h = 28 + 50 * a + 51 * crest + f + 34 * sm((b - 0.53) * 4);
        y = mix(-7 + 12 * sm((d - 12) / 21), h, sm((d - 25) / 104));
        break;
      }
      case 'Fallen city': {
        const bank = sm((a + 0.17 * c - 0.41) * 6),
          terrace = sm((a + 0.1 * b - 0.63) * 8);
        y =
          15 +
          37 * bank +
          48 * terrace +
          f * 0.43 +
          crest * 32 +
          Math.max(0, Math.sin(0.02 * v + 0.007 * w + 3 * c)) * 31;
        break;
      }
    }
    if (!island && shape !== 'Sea cliffs')
      y += sm((Math.max(Math.abs(x), Math.abs(z)) - 753) / 369) * (57 + 115 * crest + 172 * a + 60 * b);
    if (shape === 'Timberline' || shape === 'Impact basin' || shape === 'Switchbacks' || city) y = Math.max(1.7, y);
    if (province.terrain === 'crystal' && y > 12)
      y += sm((Math.sin(0.035 * v + 0.017 * w + 2 * b) - 0.31) / 0.67) * 49 * a;
    if (province.terrain === 'desert' && y > 17) y += 19 * sm((a - 0.51) / 0.065);
    // The wind has cut the rock into long backs that lie along it.
    if (province.terrain === 'storm' && y > 12)
      y += 34 * a * (1 - Math.abs(Math.sin(0.021 * (wind.x * Z - wind.z * X) + 2.1 * b))) ** 2;
    y = y > 0 ? y * factor : y;
    // The city was built in the broadest hollow. The hills start where its last sheds stop.
    return place ? mix(place.y, y, sm((place.gap(X, Z) - 50) / 230)) : y;
  }
  return {
    land: { ...base, raw, formation: shape, region: formations.indexOf(shape) },
    raw,
    positions,
    links,
    plan,
    scale,
    rotate,
    place,
  };
}
