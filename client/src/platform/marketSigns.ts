import { districts } from '../../../shared/crew/districts.ts';
import type { MarketId } from './market.ts';

export const atelierClerk = 'Mira Venn';

export const finish = {
  atelier: ['#182532', '#254552', '#bc8d52', '#9cf4df'],
  Crimson: ['#271b1d', '#65272a', districts[0].trim, districts[0].light],
  Jovian: ['#131d2a', '#1b3b5f', districts[1].trim, districts[1].light],
  Saturnian: ['#182820', '#224936', districts[2].trim, districts[2].light],
  Dorset: ['#241e33', '#493760', districts[3].trim, districts[3].light],
  black: ['#281e27', '#692d30', '#ea6742', '#ffac59'],
  convenience: ['#0d2a2b', '#1a534c', '#4a9980', '#a6efbb'],
  tailor: ['#291e39', '#553452', '#996384', '#f7c583'],
} as const;

// The desk badge and the public face of each counter share these eleven-pixel
// insignia. Each row runs from the low bit on the left to bit ten on the right.
export const marks: Record<MarketId, readonly number[]> = {
  atelier: [32, 112, 216, 396, 774, 1539, 822, 444, 216, 112, 32],
  Crimson: [32, 112, 168, 340, 682, 1365, 738, 340, 168, 112, 32],
  Jovian: [248, 396, 774, 771, 1555, 2047, 784, 790, 396, 248, 0],
  Saturnian: [32, 112, 248, 508, 1022, 32, 1022, 508, 248, 112, 32],
  Dorset: [2047, 1025, 1539, 1787, 1525, 1365, 682, 340, 168, 112, 32],
  black: [248, 136, 1022, 1787, 1539, 2047, 1787, 1193, 1365, 1025, 2047],
  convenience: [248, 136, 1022, 2047, 1935, 1935, 1539, 1935, 1935, 2047, 1022],
  tailor: [32, 112, 1022, 292, 682, 1193, 2015, 494, 32, 248, 508],
};
