// A planet's music and air, as the game names them to the page and the page to the music's thread.

/** What a planet's ground is, which its music, its weather and its wildlife go by. */
export const GROUNDS = ['spore', 'frost', 'cinder', 'ocean', 'desert', 'crystal', 'storm'] as const;
export type Ground = (typeof GROUNDS)[number];

/** The planet a mission is on, and the seed of this visit's music, so no two visits sound alike. */
export interface PlanetMusic {
  readonly id: string;
  readonly ground: Ground;
  readonly seed: number;
}
/** How a mission stands, which the music follows: nobody about, a held place near, a fight, and the wait for the way
 *  out. */
export type Mood = 'calm' | 'near' | 'fight' | 'last';
