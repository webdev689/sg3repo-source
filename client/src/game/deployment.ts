// A mission the player goes down to, played beside the campaign: a run of the same rules on ground of its own. The
// campaign's run waits where it was, and nothing the soldier does down here is written to the player's file.
import type { FieldG } from '../mission/render/g.ts';
import { HoldField } from '../mission/operations/holdField.ts';
import { holdGround, type HoldGround } from '../mission/operations/holdGround.ts';
import { landing, type Landing } from '../mission/operations/landings.ts';
import { provinces } from '../mission/operations/provinces.ts';
import type { MissionInput } from '../rules/input.ts';
import type { Mission, MissionEvent, MissionOptions } from '../rules/mission.ts';
import type { FieldRun } from './menuState.ts';

export interface Step {
  readonly run: FieldRun;
  readonly events: readonly MissionEvent[];
  /** What the soldier landed against, on the tick they land. */
  readonly odds?: number;
}

/** A place to hold: a planet, and the seed of the land there. */
type Held = Pick<Landing, 'province' | 'seed'>;
/** The place a page's address asks a mission to hold (`?operation=hold`), while nothing in the game leads to one:
 *  one of the galaxy map's (`&at=cairn/stone-choir`), a seed's (`&seed=3`), or any. */
export function askedHold(search: string): Held | undefined {
  const asked = new URLSearchParams(search);
  if (asked.get('operation') !== 'hold') return undefined;
  const named = landing(asked.get('at') ?? '');
  if (named) return named;
  const given = Number(asked.get('seed') ?? NaN),
    seed = Number.isInteger(given) && given >= 0 && given < 2 ** 31 ? given : Math.floor(Math.random() * 2 ** 31);
  return { province: provinces[seed % provinces.length]!, seed };
}

/** A soldier for a player whose file has none yet. */
const recruit = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Crimson' };

export class Deployment {
  readonly pen: FieldG;
  readonly field: HoldField;
  private readonly rules: Mission;
  private readonly ground: HoldGround;
  private readonly file: unknown;
  private readonly seed: number;
  private tries = 0;

  /** The mission at a place to hold, for the soldier of `file`. Building its ground holds the thread for a second. */
  constructor(rules: Mission, pen: FieldG, { province, seed }: Held, file: unknown) {
    const starter = file && typeof file === 'object' && 'starter' in file && file.starter;
    [this.rules, this.pen, this.seed, this.file] = [rules, pen, seed, starter ? file : recruit];
    this.ground = holdGround(province, seed);
    this.field = new HoldField(pen, this.ground);
  }

  /** Puts the soldier down at the start, each time against other odds. */
  land(options: MissionOptions) {
    const odds = (this.seed + this.tries++) >>> 0;
    this.rules.make(this.file, options, odds);
    this.rules.deploy(this.ground.land, this.ground.orders);
    this.field.reset();
    return { ...this.now(), odds };
  }

  /** A tick with `input`; nothing once the player has left. */
  tick(input: MissionInput): Step | undefined {
    const asks = (what: string) => input.acts?.some((act) => typeof act === 'object' && what in act);
    if (asks('title')) return undefined;
    if (asks('retry')) return this.land(this.rules.state()!.options);
    this.rules.tick(input);
    return this.now();
  }

  private now() {
    const run: FieldRun = { ...this.rules.state()!, context: 'deployment' };
    this.field.follow(run);
    return { run, events: this.rules.events() };
  }
}
