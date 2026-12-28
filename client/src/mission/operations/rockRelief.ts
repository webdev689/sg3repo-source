// R3 planetary bedding and skyline. The surface survey uses the shared rock without building a road network.
import { sm } from '../field/kit.ts';
import { histories } from './geology.ts';
import type { Province } from './provinces.ts';

export function fabric(province: Province, seed: number) {
  const { rock, strike, span, uplift } = histories[province.id]!;
  const angle = ((strike + (seed % 19) - 9) * Math.PI) / 180;
  const period = span / { granite: 7, gneiss: 12, basalt: 10, quartzite: 8, sandstone: 17, shale: 20, chalk: 9 }[rock];
  const c = Math.cos(angle),
    s = Math.sin(angle),
    phase = seed % 1701;
  const dip = rock === 'quartzite' ? 0.42 : rock === 'gneiss' ? 0.3 : 0.085;
  const planes = (x: number, y: number, z: number, fold: number) =>
    (y + (z * c - x * s) * dip + 8 * Math.sin((x * c + z * s) * 0.009 + phase) + 14 * fold + phase) / period;
  const bedding = [-s * dip, c * dip, 1 / period, phase] as const;
  return { c, s, phase, rock, planes, uplift, period, bedding };
}

// Extending the same rock into the distant range gives a fixed, navigable bearing.
// The inner 96 metres are outside the watershed collar. No roads are sited on the skyline.
export function skyline(province: Province, radius: number) {
  const { strike, span, uplift } = histories[province.id]!;
  const bearing = ((strike + 65 + (span % 31)) * Math.PI) / 180;
  const c = Math.cos(bearing),
    s = Math.sin(bearing);
  const at = radius / Math.max(Math.abs(c), Math.abs(s)) + 432;
  return (x: number, z: number, rough: number, joint: number) => {
    const u = x * c + z * s - at,
      v = z * c - x * s;
    const d = Math.hypot(u + 64 * rough, v * 0.87);
    if (d > 890) return 0;
    const width = 160 + 0.49 * span,
      ridge = sm(1 - Math.abs(u + 75 * Math.sin(v * 0.008) + rough * 90) / width);
    const rim = Math.abs(d - width * 0.62);
    const common = sm(1 - d / 870) * uplift;
    switch (province.terrain) {
      case 'cinder':
        return common * (125 * sm(1 - d / 710) + 196 * sm(1 - rim / 192) - 142 * sm(1 - d / 145) + 49 * joint);
      case 'ocean':
        return common * (190 * sm((ridge + joint * 0.59 - 0.79) * 4) + 51 * ridge);
      case 'crystal':
        return common * (178 * ridge + 185 * joint ** 4);
      case 'frost':
        return common * (235 * ridge + 115 * joint ** 2 - 48 * sm(1 - rim / 52));
      case 'spore':
        return common * (132 * ridge + 56 * joint - 48 * sm(1 - Math.abs(v + 103 * rough) / 115));
      case 'desert':
        return common * (173 * sm((ridge + rough * 0.42 - 0.34) * 3.6) + 38 * joint);
      case 'storm':
        return common * (110 * ridge + 158 * sm(1 - rim / 130) + 36 * joint - 94 * sm(1 - d / 211));
    }
  };
}
