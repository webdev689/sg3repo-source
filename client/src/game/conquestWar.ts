// What the galaxy map knows of the war: for each planet, who holds it and what is fought over there, and for each
// front, where its attack comes from and whether the player may fly at it. Nothing here is drawn, and nothing is
// guessed: with no war told there is none of it.
import type { Foundry } from '../../../shared/armory.ts';
import { frontAt } from '../../../shared/war/cause.ts';
import { type Holder, PLANETS, planetOf, type Terrain } from '../../../shared/war/galaxy.ts';
import {
  type Control,
  control,
  FACTIONS,
  type Front,
  holderOf,
  isContest,
  type News,
} from '../../../shared/war/war.ts';
import type { CouncilActions, Reported, WarLink } from '../net/warLink.ts';
import { onlySides, sideOf } from './frontWords.ts';

/** The war as the map is told it, at an hour of its own clock, by a commander of `pledge`. */
export interface Theater {
  readonly war: Reported;
  readonly hour: number;
  readonly pledge: Foundry | null;
  readonly council?: CouncilActions;
}

/** The war as it is told a commander of `pledge` at the map, who `votes` on it with an account of their own. Null while
 *  it is told of none. */
export function theaterOf(war: WarLink | null, pledge: Foundry | null, votes: boolean): Theater | null {
  if (!war?.war) return null;
  return { war: war.war, hour: war.hour, pledge, ...(votes && { council: war }) };
}

/** What a front is, which its mark on the map tells by its shape. */
export type Clash = 'contest' | 'incursion' | 'reclaim' | 'axis';
export interface Fight {
  readonly front: Front;
  readonly planet: string;
  readonly clash: Clash;
  /** The planet its attack comes from, where that is another. */
  readonly source: string | undefined;
}
export interface Standing {
  readonly state: Control;
  readonly holder: Holder;
  readonly terrain: Terrain;
  /** Who holds each region, as the planet lists them, and how many each has: whoever controls it first, then the
   *  most, and what nobody holds last. */
  readonly regions: readonly Holder[];
  readonly shares: readonly (readonly [holder: Holder, count: number])[];
  readonly fights: readonly Fight[];
  /** The Axis stands over it. */
  readonly axis: boolean;
}
interface Survey {
  readonly fights: readonly Fight[];
  readonly planets: ReadonlyMap<string, Standing>;
}

/** An attack comes from the attacker's own land there, or else from the planet beside it where they have the most. */
function sourceOf(war: Reported, { region, attacker }: Front): string | undefined {
  const { id, borders } = planetOf(region)!;
  const many = (planet: string) =>
    PLANETS.get(planet)!.regions.filter((each) => holderOf(war, each) === attacker).length;
  if (attacker === null || many(id)) return undefined;
  const [first] = [...borders].sort((a, b) => many(b) - many(a));
  return first && many(first) ? first : undefined;
}

const surveys = new WeakMap<Reported, Survey>();
/** Worked out once for each war told, which is once a minute, and read many times a frame. */
function surveyed(war: Reported): Survey {
  const known = surveys.get(war);
  if (known) return known;
  const fights = war.fronts.map((front): Fight => {
    const planet = planetOf(front.region)!.id,
      axis = front.attacker === 'Lattice' && war.axis?.planet === planet;
    const clash = axis ? 'axis' : isContest(front) ? 'contest' : front.attacker === 'Lattice' ? 'incursion' : 'reclaim';
    return { front, planet, clash, source: axis ? undefined : sourceOf(war, front) };
  });
  const planets = new Map(
    [...PLANETS.values()].map(({ id, regions, terrain }): [string, Standing] => {
      const { state, holder } = control(war, id),
        holders = regions.map((region) => holderOf(war, region)),
        count = (one: Holder) => holders.filter((each) => each === one).length;
      const rank = (one: Holder) => (one === holder ? 100 : one === null ? 0 : count(one));
      const shares = [...new Set(holders)].sort((a, b) => rank(b) - rank(a)).map((one) => [one, count(one)] as const);
      const here = fights.filter(({ planet }) => planet === id);
      return [id, { state, holder, terrain, regions: holders, shares, fights: here, axis: war.axis?.planet === id }];
    }),
  );
  const made = { fights, planets };
  surveys.set(war, made);
  return made;
}

/** How a planet stands, or undefined for one that is safe from the war, or where none is told. */
export const standing = (theater: Theater | null | undefined, planet: string): Standing | undefined =>
  theater ? surveyed(theater.war).planets.get(planet) : undefined;

/** The front at a region. */
export const fightAt = (theater: Theater | null | undefined, region: string | undefined): Fight | undefined =>
  theater ? surveyed(theater.war).fights.find(({ front }) => front.region === region) : undefined;

/** The player's faction has a part in it: attacks there, or is attacked. */
export const ours = ({ front }: Fight, pledge: Foundry | null): boolean =>
  pledge !== null && (front.attacker === pledge || front.defender === pledge);

/** Every front: the player's own first, then whichever closes soonest. */
export function fightsOf({ war, pledge }: Theater): readonly Fight[] {
  const ends = ({ front }: Fight) => front.ends ?? Infinity;
  return [...surveyed(war).fights].sort(
    (a, b) => Number(ours(b, pledge)) - Number(ours(a, pledge)) || (ends(a) === ends(b) ? 0 : ends(a) - ends(b)),
  );
}

/** Why nobody of the player's faction flies a mission at a region now, or undefined where they may. */
export function barred({ war, pledge }: Theater, region: string): string | undefined {
  const front = frontAt(war, region);
  if (!front) return 'No fighting here';
  if (sideOf(front, pledge)) return undefined;
  return pledge ? onlySides(front) : 'Join a faction first';
}

/** What has happened since `was` that a commander should hear of on the deck: the Axis coming or going, and land their
 *  faction took or lost. The newest first, and no more than two. */
export function tidings(was: Reported, { war, pledge }: Theater): readonly News[] {
  const heard = new Set(was.news.map(({ at: hour, place, what }) => `${hour} ${place} ${what}`));
  return war.news
    .filter(({ at: hour, place, what }) => !heard.has(`${hour} ${place} ${what}`))
    .filter(({ what, by: winner, from }) =>
      what === 'took' || what === 'saved' ? pledge !== null && (winner === pledge || from === pledge) : what !== 'held',
    )
    .slice(0, 2);
}

/** Whose a region is, as the globe's shader knows them: 0 nobody, the factions from 1, then the Lattice; and of an
 *  attack, 6 for one all four factions may make. */
const slotOf = (holder: Holder) => (holder === 'Lattice' ? 5 : holder ? FACTIONS.indexOf(holder) + 1 : 0);
const packed = (slots: readonly number[]) => slots.reduce((bits, slot, index) => bits + slot * 8 ** index, 0);
/** Three bits for each region of whoever holds it, and as many of whoever attacks. */
export function groundBits(theater: Theater | null | undefined, world: string) {
  const known = standing(theater, world);
  if (!known) return { held: 0, attacked: 0 };
  const { regions } = PLANETS.get(world)!;
  const attacked = regions.map((region) => {
    const fight = known.fights.find(({ front }) => front.region === region);
    return fight ? slotOf(fight.front.attacker) || 6 : 0;
  });
  return { held: packed(known.regions.map(slotOf)), attacked: packed(attacked) };
}
