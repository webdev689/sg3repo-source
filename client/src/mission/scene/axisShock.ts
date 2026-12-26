import { PACE } from './axisClock.ts';

/** The shock lags the first light by a quarter second. Distance in metres since the strike. */
export const waveDistance = (seconds: number) => Math.max(0.1, (seconds - 0.25) * PACE);
