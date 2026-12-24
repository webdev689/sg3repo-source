// A front of the war in the game's words, the same on the galaxy map, in a briefing and at a mission's end: who came
// for the region, how far they have got, and how long is left.
import type { Foundry } from '../../../shared/armory.ts';
import type { Told } from '../../../shared/rooms/rally.ts';
import type { Cause } from '../../../shared/war/cause.ts';
import type { Holder } from '../../../shared/war/galaxy.ts';
import type { Front } from '../../../shared/war/war.ts';

/** The colors of the chart's own factions, the Lattice's alert, and the ice of land nobody holds. */
export const holderColor = (holder: Holder): string =>
  holder === null
    ? '#9fc3d6'
    : { Crimson: '#ff7461', Jovian: '#69baff', Saturnian: '#7adb9b', Dorset: '#c3a2ff', Lattice: '#ff5f9a' }[holder];
export const holderName = (holder: Holder): string => holder ?? 'Nobody';

/** What is going on there, in a line. */
export function frontTitle({ attacker, defender }: Pick<Front, 'attacker' | 'defender'>, axis = false): string {
  if (attacker === null) return 'Take it back from the Lattice';
  if (attacker === 'Lattice') return `The ${axis ? 'Axis' : 'Lattice'} is taking it`;
  return `${attacker} ${defender === null ? 'moves in' : `attacks ${holderName(defender)}`}`;
}

/** Whose side a commander of `pledge` is on there: the attack's, the defense's, or neither. */
export function sideOf(
  front: Pick<Front, 'attacker' | 'defender'>,
  pledge: Foundry | null,
): 'attack' | 'defend' | null {
  if (front.attacker === null) return 'attack';
  if (front.attacker === 'Lattice') return 'defend';
  return pledge === null ? null : pledge === front.attacker ? 'attack' : pledge === front.defender ? 'defend' : null;
}

/** How long, as a clock on the wall would be read from across a room: days and hours, then minutes. */
export function timeLeft(hours: number): string {
  const minutes = Math.max(0, Math.ceil(hours * 60));
  if (minutes >= 48 * 60) return `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h`;
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

const hundredths = (part: number) => {
  const whole = Math.round(Math.abs(part) * 100);
  return whole === 0 && part ? 'under 1%' : `${whole}%`;
};

/** What a mission did, for the end of it: how much further the front is the squad's way. */
export function toldWords({ moved, bar, settled }: Told, cause: Cause | null, site: string): string {
  if (settled !== undefined) return `${site} is now held by ${settled ?? 'nobody'}.`;
  if (!moved) return 'The front closed before your mission ended.';
  // The Lattice's attack is met by pushing it back, as a defense is.
  const attacks = cause?.sides ? cause.sides.attacks : moved > 0;
  return `Front moved ${hundredths(moved)} your way. You hold ${hundredths(attacks ? bar : 1 - bar)}.`;
}
