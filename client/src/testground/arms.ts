// What the figure holds, as its arms read (`readArms`): the weapon in hand and ready, the one the panel shows, a draw
// or a holster under way as the move it plays, and where each weapon is carried. Combat steps the arms, in the room
// and in the page's prediction alike; this is how they show.
import { BLADE, type Carry, type Figure, RIFLE } from '../forge/figure.ts';
import type { ArmsReading, Weapon } from '../rules/combat.ts';

/** The arms as the figure shows them. */
export interface ArmsView {
  /** The weapon in hand and ready: drawn, and no draw or holster under way. */
  readonly ready: Weapon;
  /** The weapon shown in the panel: the one in hand, or the one coming to it. */
  readonly shown: Weapon;
  /** The draw or the holster under way, as a move and how far through it, 0 to 1; null when none is. */
  readonly act: { readonly move: string; readonly progress: number } | null;
  /** Where `weapon` is: in hand, coming to it or going from it, or stowed. */
  carryOf(weapon: Exclude<Weapon, 'none'>): Carry;
}

/** How `arms` show. */
export function armsOf(arms: ArmsReading): ArmsView {
  const { moving, hand } = arms;
  return {
    ready: arms.ready,
    shown: arms.wanted,
    act: moving && { move: `${moving.weapon}_${moving.draw ? 'draw' : 'holster'}`, progress: moving.progress },
    carryOf: (weapon) => (moving?.weapon === weapon ? 'moving' : hand === weapon ? 'held' : 'stowed'),
  };
}

/** Both weapons as the forge stacks them, each where `arms` carry it. */
export const carriedBy = (arms: ArmsView): Figure['carried'] => [
  { weapon: BLADE, carry: arms.carryOf('blade') },
  { weapon: RIFLE, carry: arms.carryOf('rifle') },
];
