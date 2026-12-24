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

/** The pieces of ordnance a page's address asks to try in the mission (`&bring=beam,barrage,walking,railcannon`):
 *  four, of any the vessel could unlock. */
export function askedOrdnance(search: string): readonly string[] | undefined {
  const asked = new URLSearchParams(search).get('bring')?.split(',');
  return asked?.length === 4 ? asked : undefined;
}
/** A commander serving on a vessel, for a file whose own does not yet. */
const serving = {
  ...recruit,
  save: 'orbit',
  cleared: true,
  armory: { foundry: 'Crimson', variant: 0, sight: 0 },
  intro: { seed: 1, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0 },
};
/** `file` with a vessel that has those pieces and brings them. */
function supplied(
  file: { starter?: unknown; intro?: Partial<typeof serving.intro> & { ordnance?: object } },
  brought: readonly string[],
) {
  const soldier = file.intro?.commander ? file : serving;
  const ordnance = { ...file.intro?.ordnance, ...Object.fromEntries(brought.map((id) => [id, 1])) };
  return { ...soldier, intro: { ...soldier.intro, ordnance, brought } };
}

export class Deployment {
  readonly pen: FieldG;
  readonly field: HoldField;
  private readonly rules: Mission;
  private readonly ground: HoldGround;
  private readonly file: unknown;
  private readonly seed: number;
  private tries = 0;

  /** The mission at a place to hold, for the soldier of `file`. Building its ground holds the thread for a second. */
  constructor(rules: Mission, pen: FieldG, { province, seed }: Held, file: unknown, bring?: readonly string[]) {
    const starter = file && typeof file === 'object' && 'starter' in file && file.starter;
    const soldier = starter ? file : recruit;
    [this.rules, this.pen, this.seed] = [rules, pen, seed];
    this.file = bring ? supplied(soldier, bring) : soldier;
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
