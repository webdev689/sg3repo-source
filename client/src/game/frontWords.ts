// The war in the game's words, the same on the galaxy map, in a briefing and at a mission's end: who came for a region,
// how far they have got, how long is left, and what has happened since.
import { changedSite } from '../platform/afterWords.ts';
import type { Foundry } from '../../../shared/armory.ts';
import type { Told } from '../../../shared/rooms/rally.ts';
import type { Cause } from '../../../shared/war/cause.ts';
import type { Holder } from '../../../shared/war/galaxy.ts';
import { MARKS } from '../../../shared/war/fleet.ts';
import { POST_LOADS } from '../../../shared/war/supply.ts';
import type { Control, Front, News } from '../../../shared/war/war.ts';
import { frontPercent, type FrontNews } from '../platform/outcome.ts';

/** The colors of the chart's own factions, the Lattice's alert, and the ice of land nobody holds. */
export const holderColor = (holder: Holder): string =>
  holder === null
    ? '#9fc3d6'
    : { Crimson: '#ff7461', Jovian: '#69baff', Saturnian: '#7adb9b', Dorset: '#c3a2ff', Lattice: '#ff5f9a' }[holder];
export const holderName = (holder: Holder): string => holder ?? 'Nobody';
/** The same within a sentence. */
const named = (holder: Holder): string => (holder === 'Lattice' ? 'the Lattice' : (holder ?? 'nobody'));

/** Whose a planet is: "Crimson controlled", or "Contested". */
export const stateWords = ({ state, holder }: { readonly state: Control; readonly holder: Holder }): string =>
  holder ? `${holder} ${state.toLowerCase()}` : state;

/** What is going on there, in a line. */
export function frontTitle({ attacker, defender }: Pick<Front, 'attacker' | 'defender'>, axis = false): string {
  if (attacker === null) return defender === null ? 'Nobody holds it yet' : 'Take it back from the Lattice';
  if (attacker === 'Lattice') return `The ${axis ? 'Axis' : 'Lattice'} is taking it`;
  return `${attacker} ${defender === null ? 'moves in' : `attacks ${holderName(defender)}`}`;
}

/** The only ones who can fight there, where two factions do. */
export const onlySides = ({ attacker, defender }: Pick<Front, 'attacker' | 'defender'>): string =>
  [attacker, defender].filter(Boolean).join(' and ') + ' only';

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

/** How long ago, of something the war notes by the hour. */
export function longAgo(hours: number): string {
  if (hours < 1) return 'Just now';
  return hours < 48 ? `${Math.floor(hours)}h ago` : `${Math.floor(hours / 24)}d ago`;
}

/** What happened, at a region or, of the Axis, a planet. */
export function newsWords({ what, by: winner, from }: News, place: string): string {
  if (what === 'arrived') return `The Axis came to ${place}.`;
  if (what === 'repelled') return `The Axis was driven off ${place}.`;
  const who = winner === 'Lattice' ? 'The Lattice' : holderName(winner);
  if (what === 'saved') return `${who} saved ${place} from the Lattice, and holds it now.`;
  if (what === 'held') return `${who} held ${place} against ${named(from)}.`;
  return `${who} took ${place}${from === null ? '' : ` from ${named(from)}`}.`;
}

/** What a mission did, for the end of it: how much further the front is the squad's way. */
export function toldNews(
  { moved, bar, settled, delivery, fleet, change }: Told,
  cause: Cause | null,
  site: string,
): { readonly text: string; readonly front: FrontNews } {
  const plain = (text: string) => ({ text, front: { site, share: null } });
  const stores = delivery ? ` ${delivery.staged ? 'Staged' : 'Forward post'} ${delivery.loads}/${POST_LOADS}.` : '';
  const order = fleet?.job === 'guard' ? 'Relay guard' : 'Relay raid';
  const fleetReport = !fleet
    ? ''
    : {
        scored: ` ${order} +1 · ${fleet.marks}/${MARKS}.`,
        full: ' Fleet marks already full.',
        missed: fleet.countedRun ? ' Lost relay. Extraction counts toward relay rate.' : ' No fleet mark earned.',
        expired: ' The orbital contest ended.',
      }[fleet.status];
  const effects = change && changedSite(change);
  const report = fleetReport + (effects ? ' ' + effects : '');
  if (settled !== undefined)
    return plain(`${site} is now held by ${settled ?? 'nobody'}.${delivery ? ' Load delivered.' : ''}${report}`);
  if (moved === null) return plain('The war could not be reached, so your mission did not count.');
  if (!moved && change) return plain('Defense lost. No influence awarded.' + report);
  if (!moved) return plain('The front closed before your mission ended.' + report);
  // The Lattice's attack is met by pushing it back, as a defense is.
  const attacks = cause?.sides ? cause.sides.attacks : moved > 0,
    now = attacks ? bar : 1 - bar,
    gain = Math.abs(moved);
  return {
    text: `Front moved ${frontPercent(gain)} your way. You hold ${frontPercent(now)}.${stores}${report}`,
    front: { site, share: [Math.max(0, now - gain), now] },
  };
}
