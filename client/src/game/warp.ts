// The vessel's trip to another planet, as the bridge's windows show it: Conquest WebGPU 2.1's jump, over the deck. The
// rules move the vessel at once and keep where it is, so this only follows the planet it is told.
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { skyWorld } from '../platform/skyCatalog.ts';
import { standing, type Standing, type Theater } from './conquestWar.ts';

/** The jump on Conquest's deck, seconds. */
const SECONDS = 3.65;

// A Standing belongs to a single report. An unanswered refresh can leave that
// report on screen past the hour a front expires. Never simulate a capture.
interface Exposure {
  readonly hour: number;
  readonly regions: readonly number[];
  readonly opened: number | undefined;
}
const readings = new WeakMap<Standing, Exposure>();

function exposure(known: Standing, planet: string, theater: Theater): Exposure {
  const hour = Math.floor(theater.hour);
  const previous = readings.get(known);
  if (previous?.hour === hour) return previous;
  const attacks = known.fights.filter(
    ({ front }) => front.attacker === 'Lattice' && front.opened <= hour && (front.ends === null || hour < front.ends),
  );
  const regions = PLANETS.get(planet)!.regions.map((region, index) => {
    if (known.regions[index] === 'Lattice') return 1;
    const attack = attacks.find(({ front }) => front.region === region);
    // A new incursion starts at halfway. Only advances beyond that leave
    // a trace, and the final change waits for the accounts to award the land.
    return attack ? 0.85 * Math.max(0, 2 * attack.front.bar - 1) : 0;
  });
  // In a crowded galaxy the Axis may arrive beside an older incursion.
  const opened =
    !known.axis || !attacks.length
      ? undefined
      : (attacks.find(({ front }) => front.ends === theater.war.axis?.until)?.front.opened ??
        theater.war.news.find((item) => item.what === 'arrived' && item.place === planet)?.at ??
        attacks[0]!.front.opened);
  const result = { hour, regions, opened };
  readings.set(known, result);
  return result;
}

export class Warp {
  private ship: string | null = null;
  private planet = '';
  private from = '';
  private age = SECONDS;
  private steady = false;

  /** Each frame: the planet the vessel `ship` is at, which is null off its deck. Answers whether it leaves now. One
   *  boarded, or seen again, is where it is; and a `steady` view has no streaks, but takes as long. */
  frame(ship: string | null, planet: string, elapsed: number, steady: boolean): boolean {
    const boarded = ship !== this.ship;
    const leaves = ship !== null && !boarded && planet !== this.planet;
    if (leaves) [this.from, this.age] = [this.outside, 0];
    else if (boarded) this.age = SECONDS;
    else this.age += elapsed;
    [this.ship, this.planet, this.steady] = [ship, planet, steady];
    return leaves;
  }

  /** The destination is visible before arrival and the first report. Keep
   * its longitude continuous even while the window has no war to show. */
  skyTime(hour: number | undefined): number | undefined {
    if (this.ship === null) return;
    if (this.steady) return 0;
    return hour === undefined ? undefined : hour * 3600;
  }

  /** The same report and clock as the chart, read at the berth of the vessel underfoot.
   * Held ground remains visible after the Axis goes and through a return to this orbit. */
  window(theater: Theater | null) {
    if (!theater || this.ship === null || this.active) return;
    const world = skyWorld(this.berth);
    if (!world) return;
    const known = standing(theater, world.id);
    if (!known || known.terrain === 'gas') return;
    const { hour, war } = theater;
    const { regions, opened } = exposure(known, world.id, theater);
    const present = war.axis?.planet === world.id && hour < war.axis.until;
    return {
      planet: this.planet,
      steady: this.steady,
      hour,
      elapsed: present && opened !== undefined ? Math.max(0, (hour - opened) * 3600) : 0,
      present,
      firing: present && opened !== undefined,
      regions,
    };
  }

  /** Whether it is between planets, with no other vessel round it. */
  get active(): boolean {
    return this.age < SECONDS;
  }

  /** The planet the vessel underfoot is at, and none on the way between two. */
  get berth(): string {
    return this.active ? '' : this.planet;
  }

  private get part(): number {
    const t = Math.min(1, this.age / SECONDS);
    return t * t * (3 - 2 * t);
  }

  /** How much of the windows the streaks have, 0 to 1. */
  get streaks(): number {
    return this.active && !this.steady ? Math.min(1, Math.sin(Math.PI * this.part) * 2.9) : 0;
  }

  /** The planet outside: the one it leaves until the streaks cover it. */
  get outside(): string {
    return this.active && !this.steady && this.part <= 0.5 ? this.from : this.planet;
  }
}
