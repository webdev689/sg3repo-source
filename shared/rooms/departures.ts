/** A public notice requests company. Locking the actual mission remains a bridge action. */
export const modes = ['Operation', 'Defense', 'Expedition', 'Conquest'] as const;
export interface Departure {
  readonly name: string;
  readonly mode: number;
  readonly difficulty: number;
  readonly seats: number;
  readonly interested: boolean;
}
export interface Board {
  readonly notices: readonly Departure[];
  readonly volunteers: readonly string[];
  readonly canPost: boolean;
  readonly hardest: number;
}
export interface PublicService {
  readonly name: string;
  readonly faction: string;
  readonly missions: number;
  readonly wins: number;
  readonly kills: number;
  readonly rescues: number;
  readonly kit?: {
    readonly weapon: string;
    readonly rarity: string;
    readonly utility: string;
    readonly throwable: string;
  };
}
