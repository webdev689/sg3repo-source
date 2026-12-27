// A closed observation window replaces a solid wall panel. The opening ends in a deep exterior box
// behind the glass. Foreground structures move against the horizon as a soldier crosses the room.
import type { ExpeditionPlan, Room, Side } from './expeditionPlan.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';
import { random } from './land.ts';
import { canvas, enamel, ice, type Kit, pair, port, sides } from './shiftKit.ts';
import { evidenceWall } from './shiftEvidence.ts';

// Hard points, dust and bounce light take their colour from the outside. The relay and lock colours stay fixed.
const conditions = {
  cave: [
    ['#fc9347', '#ffb783', '#d19466'],
    ['#95edfa', '#99deff', '#abddf4'],
    ['#aac67d', '#d3e8ac', '#b9bb7b'],
  ],
  wreck: [
    ['#fa904b', '#ffcf96', '#d6a372'],
    ['#cee0ed', '#c0daff', '#d2e2f1'],
    ['#89b39d', '#c4dfc0', '#9ea782'],
  ],
  derelict: [
    ['#73d3ec', '#b5e9ff', '#8bafba'],
    ['#b7b4c2', '#c7d1ff', '#b9b6d1'],
    ['#ff884f', '#ffad84', '#e89a72'],
  ],
} as const;
const rock = conditions.cave.map((c) => c[0]);
export const weather = ({ site, variant }: ExpeditionPlan) => conditions[site][variant]!;

const backgrounds = {
  cave: [
    ['#211722', '#934432', '#f1833f'],
    ['#10334a', '#5ba9c1', '#d7ffff'],
    ['#162224', '#456447', '#aec681'],
  ],
  wreck: [
    ['#603a36', '#ec8c51', '#362327'],
    ['#50627e', '#cbdde7', '#829aa9'],
    ['#334d51', '#9cbeaa', '#435f63'],
  ],
  derelict: [
    ['#090c14', '#131932', '#2f4f79'],
    ['#060911', '#182638', '#283748'],
    ['#170b16', '#6c2333', '#cf5336'],
  ],
} as const;

// Nine persistent textures across the entire seed space. The two original horizons stay in rotation.
export function horizon(plan: ExpeditionPlan) {
  const { variant, site } = plan;
  if (site !== 'cave' && !variant) return port(site);
  return canvas('vista/' + site + variant, 448, 160, (b) => {
    const color = backgrounds[site][variant]!;
    const gradient = b.createLinearGradient(0, 0, 0, 160);
    color.forEach((c, i) => gradient.addColorStop(i / 2, c));
    b.fillStyle = gradient;
    b.fillRect(0, 0, 448, 160);
    const rng = random(420 + variant);
    if (site === 'derelict') {
      for (let i = 0; i < 370; i++) {
        b.fillStyle = i % 9 === 0 ? '#ffdab5' : '#a7bacb';
        b.fillRect(Math.floor(448 * rng()), Math.floor(160 * rng()), 1, 1);
      }
      if (variant === 2) {
        const bloom = b.createRadialGradient(296, 108, 65, 296, 108, 188);
        bloom.addColorStop(0, '#ffbc63');
        bloom.addColorStop(1, '#d03d1a00');
        b.fillStyle = bloom;
        b.fillRect(0, 0, 448, 160);
        for (let y = 0; y < 160; y++) {
          const half = Math.round(Math.sqrt(118 ** 2 - (y - 108) ** 2));
          const arc = 296 - half;
          b.fillStyle = '#f18141';
          b.fillRect(arc - 3, y, 2 * half + 6, 1);
          b.fillStyle = '#ffe3a1';
          b.fillRect(arc, y, 2 * half, 1);
          for (let x = arc + 2; x < 296 + half - 2; x++) {
            const wave = Math.sin(y / 6 + x / 21 + 2 * Math.sin(x / 19)) + Math.cos(x / 15 - y / 9) + rng();
            b.fillStyle = wave < 0 ? '#ffbd63' : wave > 1.5 ? '#ffe49b' : '#ffcf78';
            b.fillRect(x, y, 1, 1);
          }
        }
        // One transit in silhouette, with a sunward rim.
        for (let y = -17; y <= 17; y++) {
          const half = Math.round(Math.sqrt(17 ** 2 - y * y));
          b.fillStyle = '#a05136';
          b.fillRect(230 - half, 98 + y, 2 * half + 1, 1);
          b.fillStyle = '#331c29';
          b.fillRect(230 - half, 98 + y, 2 * half - 1, 1);
        }
      } else {
        for (let i = 0; i < 320; i++) {
          const x = Math.floor(448 * rng());
          const y = Math.floor(143 - x * 0.29 + (rng() - 0.5) * 49);
          const size = 1 + Math.floor(11 * rng() ** 5);
          const tilt = rng() - 0.5;
          for (let j = 0; j < size; j++) {
            const half = Math.ceil(Math.sin((Math.PI * (j + 0.5)) / size) * size * 0.62 + rng());
            const a = x - half + Math.floor(j * tilt);
            b.fillStyle = j ? '#667688' : '#b2bac5';
            b.fillRect(a, y + j, 2 * half, 1);
            b.fillStyle = '#1a202f';
            b.fillRect(a + 1 + Math.floor((half * (size - j)) / size), y + j, half, 1);
          }
        }
      }
    } else if (site === 'wreck') {
      for (let j = 0; j < 3; j++) {
        for (let x = 0; x < 448; x++) {
          const crest = Math.sin(x / 27 + j * 11) * 13 + Math.sin(x / 12) * 4;
          const y = Math.floor(73 + 18 * j + crest + rng() * 5);
          b.fillStyle = variant === 1 ? ['#788a9a', '#485e73', '#1c3547'][j]! : ['#60786b', '#344f46', '#1c3430'][j]!;
          b.fillRect(x, y, 1, 160 - y);
          if (variant === 1) {
            b.fillStyle = '#d5e2e9';
            b.fillRect(x, y, 1, 5 - crest * 0.26);
          }
        }
      }
      if (variant === 2) {
        b.fillStyle = '#648080';
        b.fillRect(0, 125, 448, 35);
        b.fillStyle = '#a1bcaa';
        for (let i = 0; i < 70; i++) b.fillRect(448 * rng(), 126 + rng() * 34, 3 + 18 * rng(), 1);
      }
    } else {
      // Three receding faces. A broken haulage line gives a reference for the depth of the cut.
      for (let j = 0; j < 3; j++) {
        b.fillStyle = ['#1b273c59', '#10182192', '#111c24'][j]!;
        for (let x = 0; x < 448;) {
          const w = variant === 0 ? 8 + Math.floor(13 * rng()) : 2 + Math.floor(7 * rng());
          const ridge = Math.sin(x / 38 + j * 1.3) * 19 + Math.cos(x / 21) * 10;
          const base = Math.floor(79 + j * 28 + ridge + rng() * 10);
          const ceiling = Math.floor(52 - j * 15 + ridge * 0.47 + rng() * 12);
          b.fillRect(x, base, w, 160 - base);
          b.fillRect(x, 0, w, ceiling);
          x += w;
        }
      }
      for (let x = 0; x < 448; x++) {
        const y = 55 + Math.floor(16 * Math.sin((x * Math.PI) / 448) + x / 33);
        b.fillStyle = '#14222c';
        b.fillRect(x, y, 1, 2);
        if (x % 89 === 39 && x < 300) {
          b.fillRect(x, y, 2, 11);
          b.fillRect(x - 9, y + 10, 20, 12);
          b.fillStyle = rock[variant]!;
          b.fillRect(x - 7, y + 12, 4, 2);
          b.fillRect(x - 2, y + 12, 4, 2);
        }
      }
      b.fillStyle = rock[variant]!;
      for (let i = 0; i < 85; i++) b.fillRect(rng() * 448, 46 + rng() * 104, 1, 2);
    }
  });
}

// Omit the story wall, the boarding instructions and any side facing more of this structure.
export function lookout(r: Room, plan: ExpeditionPlan): Side | undefined {
  const main = evidenceWall(r);
  return sides.find((s) => {
    if (r.opens.includes(s) || s === main || (r.role === 'arrival' && (s === 'S' || s === 'N'))) return false;
    const across = s === 'E' || s === 'W';
    const sign = s === 'E' || s === 'S' ? 1 : -1;
    return !plan.rooms.some((other) => {
      const dx = other.x - r.x,
        dz = other.z - r.z;
      return sign * (across ? dx : dz) > 0 && Math.abs(across ? dz : dx) < 30;
    });
  });
}

export function windowBay(k: Kit, plan: ExpeditionPlan, r: Room, half: number) {
  const { block, bar, panel } = k;
  const { site, variant } = plan;
  const cave = site === 'cave',
    edge = weather(plan)[0];
  const low = 1.12,
    top = 5.42,
    width = 2 * half;
  block(0, low / 2, 0, width, low, 0.56, iron);
  block(0, (top + r.h) / 2, 0, width, r.h - top, 0.56, dark);
  // End caps and a sill enclose the recess even at a grazing angle.
  for (const y of [low, top]) {
    block(0, y, -1.81, width, 0.23, 4.47, black);
    block(0, y, 0.34, width + 0.24, 0.17, 0.24, steel);
  }
  panel(horizon(plan), 0, (low + top) / 2, -3.91, width + 0.16, top - low + 0.16);
  for (const s of pair) {
    block(s * half, (low + top) / 2, -1.81, 0.26, top - low, 4.47, black);
    for (const frac of [0.33, 0.975]) {
      const u = half * s * frac;
      bar([u, low, 0.21], [u - s * 0.51, top, 0.21], 0.153, iron, 6);
      bar([u, low, 0.35], [u - s * 0.51, top, 0.35], 0.041, steel);
    }
    block(s * half * 0.79, low + 0.17, 0.26, 0.82, 0.04, 0.09, edge);
  }
  panel(enamel(plan.district.toUpperCase(), edge), 0, 0.56, 0.32, 4.2, 0.67);
  const draw = random(plan.seed ^ (r.id * 97));
  if (cave) {
    for (let i = 0; i < 17; i++) {
      // Cluster close formations against the reveals. Keep the middle pane open to the far side.
      const u = (i % 2 ? 1 : -1) * (half * 0.37 + (half * 0.63 - 0.75) * draw()),
        v = -1.35 - 1.89 * draw();
      if (variant === 0) {
        const h = 0.39 + 2.88 * draw();
        bar([u, low, v], [u, low + h, v], 0.34, '#412b30', 6);
        bar([u, low + h, v], [u, low + h + 0.055, v], 0.3, edge, 6);
      } else if (variant === 1) {
        const y = top - 0.5 - draw() * 2.98;
        bar([u, top, v], [u + 0.28, y, v], 0.17, '#4e9bb2', 5);
        bar([u, top, v + 0.15], [u + 0.28, y, v + 0.08], 0.052, edge);
      } else {
        const bend = u + draw() - 0.5;
        bar([u, top, v], [bend, 3, v + 0.18], 0.15, '#3c392a', 5);
        for (const s of pair) bar([bend, 3, v + 0.18], [u + s * 0.54, low, v + 0.42], 0.064, '#5a5138');
      }
    }
  } else if (site === 'wreck') {
    for (const s of pair) {
      const u = s * half * 0.68;
      bar([u, low, -2.6], [u - s * 0.57, 4.84, -1.63], 0.23, dark, 5);
      for (let j = 0; j < 4; j++) {
        const y = 1.44 + 0.23 * j;
        block(u, y, -1.68, 2.72, 0.16, 0.46, variant === 1 && j === 3 ? '#cbdfef' : iron, 0, s * 0.13);
      }
    }
  } else {
    for (let i = 0; i < 11; i++) {
      const u = (draw() - 0.5) * (width - 1);
      block(u, 1.48 + draw() * 3.62, -1 - draw() * 2, 0.27, 0.11, 0.41, steel, draw(), draw());
    }
  }
}

// Read the environment even in an interior room with no exterior wall. Keep clear of the occupied cross
// and put the lowest hanging piece above the relay, actors and the player's sightline through a door.
export function overhead(k: Kit, plan: ExpeditionPlan, r: Room) {
  const { bar, block } = k;
  const { site, variant } = plan;
  const rng = random((plan.seed + 1) * 197 + r.id);
  const top = r.h - 0.28;
  for (const s of pair) {
    const x = s * (r.w / 2 - 2.52);
    const end = r.d / 2 - 1.63;
    if (site === 'cave') {
      for (let i = 0; i < 9; i++) {
        const u = x - s * rng() * 2;
        const z = end * (i / 4 - 1);
        const low = top - 0.81 - rng() * 1.82;
        if (variant === 0) {
          bar([u, top + 0.28, z], [u, low, z], 0.87, '#433c40', 6);
          bar([u, low, z], [u, low - 0.058, z], 0.49, rock[0]!, 6);
        } else if (variant === 1) {
          bar([u, top, z], [u + 0.42, low, z], 0.315, '#66acc8', 5);
          bar([u, top, z + 0.2], [u + 0.42, low - 0.24, z + 0.2], 0.075, ice);
        } else {
          bar([u, top, z], [u - s * 1.25, low, z + 0.23], 0.18, '#4b412e', 5);
          bar([u - s * 1.25, low, z + 0.23], [u, top - 0.48, z + 1.35], 0.099, '#746249', 5);
          block(u - s * 1.32, low, z + 0.23, 0.15, 0.2, 0.17, rock[2]!);
        }
      }
    } else {
      const tilt = site === 'wreck' ? 1.43 : 0.25;
      const col = weather(plan)[0];
      bar([x, top, -end], [x, top - tilt, end], 0.38, iron, 6);
      for (let i = 0; i < 7; i++) {
        const z = end * (i / 3 - 1);
        const y = top - (tilt * i) / 6;
        bar([x, y, z], [x - 0.7 * s, y - 0.64, z], 0.16, black);
        block(x - 0.7 * s, y - 0.66, z, 0.32, 0.17, 0.66, col);
        if (variant === 1) bar([x, y, z], [x, y - 0.87 - rng(), z + 0.22], 0.087, col);
        if (variant === 2) bar([x, y, z], [x - s * 2.84, top, z], 0.17, dark);
      }
    }
  }
}
