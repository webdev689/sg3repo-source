// The planet a mission is on, as its music and its air go by it.
import type { Bunker } from './bunker.ts';
import type { Ground, PlanetMusic } from '../../platform/planetMusic.ts';
import type { Province } from './provinces.ts';
import type { Region } from './regions.ts';
import { lift } from './shiftStrata.ts';

export const inShelter = (b: Pick<Bunker, 'x' | 'z' | 'floor'>, x: number, y: number, z: number) =>
  Math.abs(x - b.x) < 8 && Math.abs(z - b.z) < 12 && y < b.floor + lift - 0.6 && y > b.floor - 0.25;

export interface World {
  readonly id: string;
  readonly ground: Ground;
  /** What its weather comes by (`stormWave`). */
  readonly sky: number;
  readonly pump?: Pick<Bunker, 'x' | 'z' | 'floor' | 'powered'>;
}
export const worldOf = ({ province: { id, terrain }, missionSeed, seed, shelter }: Region): World => ({
  ...{ id, ground: terrain, sky: missionSeed ?? seed },
  ...(shelter && { pump: { x: shelter.x, z: shelter.z, floor: shelter.floor, powered: shelter.powered } }),
});
/** The music of a visit to `province`: the planet's own, and never as it was the last time. */
export const visitTo = ({ id, terrain }: Province): PlanetMusic => ({
  ...{ id, ground: terrain, seed: Math.floor(Math.random() * 2 ** 31) },
});
