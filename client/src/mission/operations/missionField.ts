// The ground a mission is drawn on, over the whole region it is in, with what the rules say it lost.
import { outage } from './shiftFailures.ts';
import { drawShift } from './shiftArt.ts';
import { directions } from './expeditionPath.ts';
import type { ExpeditionPlan } from './expeditionPlan.ts';
import type { MissionState } from '../../rules/mission.ts';
import type { LandState } from '../../rules/operation.ts';
import type { FieldG } from '../render/g.ts';
import type { Profile } from '../run.ts';
import { sameCut } from '../scene/fragments.ts';
import { prefs, type Field } from '../scene/frame.ts';
import { fieldPace } from '../fieldPace.ts';
import type { TraceFeed } from './surfaceTraces.ts';
import { deckOver } from './decks.ts';
import { paintField, tone } from './ecology.ts';
import { FieldWear, type Cut } from './fieldDamage.ts';
import { groundChart } from './groundChart.ts';
import type { XZ } from './land.ts';
import type { MissionGround } from './missionGround.ts';
import { operationScene } from './scene.ts';
import type { SortieGround } from './sortieGround.ts';
import type { SortiePlan } from './sortiePlan.ts';
import type { HoldGround } from './holdGround.ts';
import type { ConquestGround } from './conquestGround.ts';
import { type Way, Ways } from './ways.ts';

/** Samples of the ground a new way is looked for over in one frame, some 3 ms of it. */
const looked = 6000;

export class MissionField implements Field {
  private readonly g: FieldG;
  private readonly wear: FieldWear;
  private readonly scene?: ReturnType<typeof operationScene>;
  readonly shift: ExpeditionPlan | undefined;
  readonly bunker: SortiePlan['bunker'];
  private state: MissionState['expedition'];
  private seen: LandState['parts'] = [];
  private struck: NonNullable<LandState['buildings']> = [];
  private pits: readonly Cut[] = [];

  /** What a mission's map is drawn from; a walled place has none. */
  private readonly plan: Pick<SortiePlan, 'ground' | 'parts'> | undefined;
  private readonly deck: ReturnType<typeof deckOver>;
  /** The same for whoever's height is not known, who is on the ground beneath a lane overhead. */
  private readonly crossed: ReturnType<typeof deckOver>;
  readonly route?: (from: XZ, to: XZ) => Way;
  readonly facing: number;
  readonly fleetOrder: Field['fleetOrder'];
  home?: Profile;

  constructor(
    g: FieldG,
    ground: MissionGround &
      Partial<SortieGround & ConquestGround & Omit<HoldGround, 'samples'> & { shift: ExpeditionPlan }>,
  ) {
    const { region, parts, conquest, plan = conquest, drop, facing } = ground;
    [this.g, this.plan, this.facing] = [g, plan, facing];
    this.fleetOrder = conquest?.sides.fleet;
    if (plan) {
      const ways = new Ways(plan.ground);
      this.route = (from, to) => ways.between(from, to, looked);
    }
    this.wear = new FieldWear(region, parts);
    const decks = parts.filter(({ kind }) => kind === 'deck');
    this.deck = deckOver(decks);
    this.crossed = deckOver(decks.filter(({ overhead }) => !overhead));
    this.bunker = region.shelter;
    this.shift = ground.shift;
    if (this.shift) {
      const route = directions(this.shift);
      this.route = (from, to) => (this.state ? route(from, to, this.state) : []);
      return;
    }
    this.scene = operationScene(region, paintField(region), this.wear, drop && [drop], ground);
  }

  get chart() {
    return this.plan && groundChart(this.plan.ground, this.plan.ground.within, this.plan.parts);
  }

  get solids() {
    return this.wear.solids;
  }

  stands(index: number) {
    return this.wear.stands(this.wear.solids[index]!);
  }

  height(x: number, z: number, from = Infinity) {
    const bed = this.wear.region.bed(x, z),
      deck = (from === Infinity ? this.crossed : this.deck)(x, z);
    return deck === undefined || deck > from ? bed : Math.max(deck, bed);
  }

  get bed() {
    const [, upland, , rock] = this.wear.region.province.land;
    return tone(rock, upland, 0.55);
  }

  /** Whole again, as the soldier lands on it. */
  reset() {
    this.wear.reset();
    [this.seen, this.struck, this.pits] = [[], [], []];
  }

  /** The ground as `run` has it now. */
  follow(state: Pick<MissionState, 'land' | 'craters' | 't' | 'expedition'> & TraceFeed) {
    this.state = state.expedition;
    this.changes(state);
    if (!this.shift) this.wear.traces.follow(state, state.t);
  }

  // The recorder room has breakable fittings. Keep the same rollback path indoors.
  private changes({ land, craters = [], t }: Pick<MissionState, 'land' | 'craters' | 't'>) {
    if (!land) return;
    const { parts, buildings = [] } = land;
    if (
      parts.length === this.seen.length &&
      buildings.length === this.struck.length &&
      craters.length === this.pits.length &&
      craters.every((pit, i) => sameCut(pit, this.pits[i]!)) &&
      parts.every(
        (part, i) =>
          part.id === this.seen[i]!.id &&
          part.hp === this.seen[i]!.hp &&
          part.opening?.seed === this.seen[i]!.opening?.seed,
      ) &&
      buildings.every(({ stage, id }, i) => stage === this.struck[i]!.stage && id === this.struck[i]!.id)
    )
      return;
    // The room sends all damaged parts. A correction can undo a predicted blast, including a complete
    // disappearance from the list. Rebuild from that snapshot so no missing walls or floating rubble survive.
    const repaired = new Map(parts.map(({ id, hp }) => [id, hp]));
    const rebuilt = new Map(buildings.map(({ id, stage }) => [id, stage]));
    if (
      this.seen.some(({ id, hp }) => (repaired.get(id) ?? 4) > hp) ||
      this.struck.some(({ id, stage }) => (rebuilt.get(id) ?? 0) < stage)
    )
      this.wear.mend();
    [this.seen, this.struck, this.pits] = [parts, buildings, craters];
    this.wear.take({ ...land, craters }, t);
  }

  draw(...[cam, t, steady, also]: Parameters<Field['draw']>) {
    if (this.shift && this.state) {
      const dim = outage(this.shift, this.state, cam.x, cam.z);
      const eye = {
        ...cam,
        gallery: true,
        skyTime: steady ? 0 : this.state.t,
        steadyLeaves: steady,
        atmosphere: {
          front: -1,
          visibility: 52 - 16 * dim,
          haze: 0x1b2530,
          zenith: 0x0e1c26,
          water: 0x000000,
          moons: [],
          terrainKey: ['shift', this.shift.seed, this.shift.province.id, this.shift.at].join('/'),
        },
      };
      this.g.begin(eye, false);
      drawShift(this.g, eye, this.shift, this.state, steady, this.wear);
      also();
      this.g.end();
      return;
    }
    this.wear.traces.blood = prefs?.blood !== false;
    this.scene?.(
      this.g,
      { ...cam, visualTier: cam.visualTier ?? fieldPace.tier },
      t,
      undefined,
      undefined,
      false,
      t,
      steady,
      also,
    );
  }
}
