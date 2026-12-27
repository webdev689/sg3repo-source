// A closed observation window replaces a solid wall panel. The opening ends in a deep exterior box
// behind the glass. Foreground structures move against the horizon as a soldier crosses the room.
import type { ExpeditionPlan, Room, Side } from './expeditionPlan.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';
import { random } from './land.ts';
import { amber, canvas, enamel, ice, type Kit, pair, port, sides } from './shiftKit.ts';
import { evidenceWall } from './shiftEvidence.ts';

const rock = ['#fc9347', '#95edfa', '#aac67d'];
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
        for (let y = 0; y < 160; y++) {
          const half = Math.round(Math.sqrt(104 ** 2 - (y - 93) ** 2));
          b.fillStyle = '#e15d38';
          b.fillRect(285 - half - 4, y, 2 * half + 8, 1);
          b.fillStyle = y % 8 === 0 ? '#f59b55' : '#ffc578';
          b.fillRect(285 - half, y, half * 2, 1);
        }
      } else {
        for (let i = 0; i < 250; i++) {
          const x = Math.floor(448 * rng());
          const y = Math.floor(126 - x * 0.21 + (rng() - 0.5) * 49);
          const s = 1 + Math.floor(7 * rng() ** 3);
          b.fillStyle = '#90a0ab';
          b.fillRect(x, y, s, s);
          b.fillStyle = '#293043';
          b.fillRect(x + 1, y + 1, s, s);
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
      for (let i = 0; i < 98; i++) {
        const x = Math.floor(rng() * 448);
        const y = Math.floor(rng() * 87);
        b.fillStyle = i % 3 ? '#15232b' : '#273337';
        b.fillRect(x, i % 2 ? 0 : 160 - y, 4 + 17 * rng(), y);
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
    edge = cave ? rock[variant]! : site === 'derelict' ? ice : amber;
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
  panel(enamel(plan.district.toUpperCase(), edge), 0, top + 0.57, 0.31, 4.2, 0.67);
  const draw = random(plan.seed ^ (r.id * 97));
  if (cave) {
    for (let i = 0; i < 17; i++) {
      const u = (draw() - 0.5) * (width - 1.4),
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
        block(u, y, -1.68, 2.72, 0.16, 0.46, variant === 1 && j === 3 ? '#cbdfef' : iron, 0, 0, s * 0.13);
      }
    }
  } else {
    for (let i = 0; i < 11; i++) {
      const u = (draw() - 0.5) * (width - 1);
      block(u, 1.48 + draw() * 3.62, -1 - draw() * 2, 0.27, 0.11, 0.41, steel, draw(), draw(), draw());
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
      const col = (site === 'wreck' ? ['#fa904b', '#cee0ed', '#798b62'] : ['#73d3ec', '#b7b4c2', '#ff884f'])[variant]!;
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
