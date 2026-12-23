import type { MarketId } from '../../../shared/crew/market.ts';

export const finish = {
  black: ['#281e27', '#692d30', '#ea6742', '#ffac59'],
  convenience: ['#0d2a2b', '#1a534c', '#4a9980', '#a6efbb'],
  armory: ['#112036', '#263f62', '#5386ba', '#fbb968'],
  tailor: ['#291e39', '#553452', '#996384', '#f7c583'],
} as const;

// The desk badge and the public face of each counter share these eleven-pixel
// insignia. Each row runs from the low bit on the left to bit ten on the right.
export const marks: Record<MarketId, readonly number[]> = {
  black: [960, 1120, 1120, 1008, 112, 508, 886, 1911, 886, 508, 112],
  convenience: [248, 136, 1022, 2047, 1935, 1935, 1539, 1935, 1935, 2047, 1022],
  armory: [32, 112, 248, 248, 0, 248, 763, 2047, 1022, 508, 248],
  tailor: [1025, 514, 260, 136, 80, 32, 476, 594, 594, 594, 396],
};
