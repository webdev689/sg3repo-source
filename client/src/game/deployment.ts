// A mission the player goes down to, played beside the campaign: a run of the same rules on ground of its own. The
// campaign's run waits where it was, and nothing the soldier does down here is written to the player's file.
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import type { FieldG } from '../mission/render/g.ts';
import { MissionField } from '../mission/operations/missionField.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import { difficulties } from '../platform/difficulty.ts';
import { holdGround } from '../mission/operations/holdGround.ts';
import { landing, type Landing } from '../mission/operations/landings.ts';
import { provinces } from '../mission/operations/provinces.ts';
import { generateRegion } from '../mission/operations/regions.ts';
import { sortieGround, type SortieGround } from '../mission/operations/sortieGround.ts';
import { firstDrop, planSortie } from '../mission/operations/sortiePlan.ts';
import type { Goer, MissionKind } from '../platform/briefing.ts';
import type { Mission, MissionEvent, MissionInput, MissionOptions } from '../rules/mission.ts';
import type { FieldRun } from './menuState.ts';

export interface Step {
  readonly run: FieldRun;
  readonly events: readonly MissionEvent[];
  /** What the soldier landed against, on the tick they land. */
  readonly odds?: number;
}

/** A mission to go on: its land, whether it is a walled place there to hold or open country, and its difficulty,
 *  0 to 4.
 */
export interface Place extends Omit<Landing, 'shape'>, Partial<Pick<Landing, 'shape'>> {
  readonly kind: MissionKind;
  readonly level: number;
}
const normal = 1;
/** The mission a page's address asks for: a place to hold (`?operation=hold`) or open country (`?operation=open`), at
 *  `&level=2` or on Normal. Its land is one of the galaxy map's places (`&at=cairn/stone-choir`), a seed's
 *  (`&seed=3`), or any. */
export function askedMission(search: string): Place | undefined {
  const asked = new URLSearchParams(search),
    kind = asked.get('operation');
  if (kind !== 'hold' && kind !== 'open') return undefined;
  const level = Math.min(difficulties.length - 1, Math.max(0, Number(asked.get('level') ?? normal) | 0));
  const named = landing(asked.get('at') ?? '');
  if (named) return { ...named, kind, level };
  const given = Number(asked.get('seed') ?? NaN),
    seed = Number.isInteger(given) && given >= 0 && given < 2 ** 31 ? given : Math.floor(Math.random() * 2 ** 31);
  return { province: provinces[seed % provinces.length]!, seed, kind, level };
}

/** The ground of a mission nobody chose a landing on. */
function groundOf({ province, seed, shape, kind, level }: Place): MissionGround {
  if (kind === 'hold') return holdGround(province, seed, level);
  const plan = planSortie(generateRegion(province, seed, shape), seed, level);
  return sortieGround(plan, seed, firstDrop(plan));
}

/** A soldier for a player whose file has none yet. */
const recruit = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Crimson' };

export class Deployment {
  readonly pen: FieldG;
  readonly field: MissionField;
  private readonly rules: Mission;
  private readonly ground: MissionGround & Partial<SortieGround>;
  private readonly file: unknown;
  /** Who goes down, the one the player lands as first; nobody for the soldier of the file, alone. */
  private readonly squad: readonly Goer[];
  private readonly members: readonly Starfarer[];
  private readonly seed: number;
  private tries = 0;

  /** The mission at `place`, for the soldier of `file`, on ground already planned or else made here, which holds the
   *  thread for a second. */
  constructor(
    rules: Mission,
    pen: FieldG,
    place: Place,
    file: unknown,
    ground: MissionGround = groundOf(place),
    squad: readonly Goer[] = [],
  ) {
    const starter = file && typeof file === 'object' && 'starter' in file && file.starter;
    [this.rules, this.pen, this.seed, this.file] = [rules, pen, place.seed, starter ? file : recruit];
    [this.ground, this.squad, this.members] = [ground, squad, squad.map(({ record }) => record)];
    this.field = new MissionField(pen, this.ground);
  }

  /** Puts the soldier down at the start, each time against other odds. */
  land(options: MissionOptions) {
    const odds = (this.seed + this.tries++) >>> 0;
    this.rules.make(this.file, options, odds);
    const [own, ...mates] = this.squad.map(({ gun }) => gun);
    this.rules.deploy(this.ground.land, this.ground.orders, own && { me: own, mates });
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
    const state = this.rules.state()!,
      // The player goes on as another of them in Last Stand, so who they are is the rules' to say.
      pilot = this.members[state.squad?.me ?? 0],
      run: FieldRun = {
        ...state,
        ...{ context: 'deployment', members: this.members },
        profile: { ...state.profile, ...(pilot && { pilot }) },
      };
    this.field.follow(run);
    return { run, events: this.rules.events() };
  }
}
