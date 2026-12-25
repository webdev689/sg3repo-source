// The planet a mission is on, as its music and its air go by it.
import type { Ground, PlanetMusic } from '../../platform/planetMusic.ts';
import type { Province } from './provinces.ts';
import type { Region } from './regions.ts';

export interface World {
  readonly id: string;
  readonly ground: Ground;
  /** What its weather comes by (`stormWave`). */
  readonly sky: number;
}
export const worldOf = ({ province: { id, terrain }, missionSeed, seed }: Region): World => ({
  ...{ id, ground: terrain, sky: missionSeed ?? seed },
});
/** The music of a visit to `province`: the planet's own, and never as it was the last time. */
export const visitTo = ({ id, terrain }: Province): PlanetMusic => ({
  ...{ id, ground: terrain, seed: Math.floor(Math.random() * 2 ** 31) },
});
