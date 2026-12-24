// The vessel's trip to another planet, as the bridge's windows show it: Conquest WebGPU 2.1's jump, over the deck. The
// rules move the vessel at once and keep where it is, so this only follows the planet it is told.

/** The jump on Conquest's deck, seconds. */
const SECONDS = 3.65;

export class Warp {
  private ship: string | null = null;
  private planet = '';
  private from = '';
  private age = SECONDS;
  private steady = false;

  /** Each frame: the planet the vessel `ship` is at, which is null off its deck. Answers whether it leaves now. One
   *  boarded, or seen again, is where it is; and a `steady` view has no streaks, but takes as long. */
  frame(ship: string | null, planet: string, elapsed: number, steady: boolean): boolean {
    const leaves = ship !== null && ship === this.ship && planet !== this.planet;
    if (leaves) [this.from, this.age] = [this.outside, 0];
    else if (ship !== this.ship) this.age = SECONDS;
    else this.age += elapsed;
    [this.ship, this.planet, this.steady] = [ship, planet, steady];
    return leaves;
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
