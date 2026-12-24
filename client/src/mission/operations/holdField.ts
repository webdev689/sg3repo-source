// The ground a mission to hold a place is drawn on, over the whole region it is in, with what the rules say it lost.
import type { MissionState } from '../../rules/mission.ts';
import type { LandState } from '../../rules/operation.ts';
import type { FieldG } from '../render/g.ts';
import type { Field } from '../scene/frame.ts';
import { paintField } from './ecology.ts';
import { FieldWear, type Cut } from './fieldDamage.ts';
import type { HoldGround } from './holdGround.ts';
import { operationScene } from './scene.ts';

/** Whether a crater is as it was: a second blast in its place deepens it. */
const sameCut = (a: Cut, b: Cut) =>
  a.x === b.x && a.z === b.z && a.depth === b.depth && a.radius === b.radius && a.tx === b.tx && a.tz === b.tz;

export class HoldField implements Field {
  private readonly g: FieldG;
  private readonly wear: FieldWear;
  private readonly scene: ReturnType<typeof operationScene>;
  private seen: LandState['parts'] = [];
  private pits: Cut[] = [];

  constructor(g: FieldG, { region, parts }: HoldGround) {
    this.g = g;
    this.wear = new FieldWear(region, parts);
    this.scene = operationScene(region, paintField(region), this.wear);
  }

  get solids() {
    return this.wear.parts;
  }

  stands(index: number) {
    return this.wear.hp(this.wear.parts[index]!.id) > 0;
  }

  height(x: number, z: number) {
    return this.wear.region.height(x, z);
  }

  /** Whole again, as the soldier lands on it. */
  reset() {
    this.wear.reset();
    [this.seen, this.pits] = [[], []];
  }

  /** The ground as `run` has it now. */
  follow({ land, craters = [], t }: MissionState) {
    if (!land) return;
    const { parts } = land;
    if (
      parts.length === this.seen.length &&
      craters.length === this.pits.length &&
      craters.every((pit, i) => sameCut(pit, this.pits[i]!)) &&
      parts.every((part, i) => part.id === this.seen[i]!.id && part.hp === this.seen[i]!.hp)
    )
      return;
    [this.seen, this.pits] = [parts, craters];
    this.wear.take({ ...land, craters }, t);
  }

  draw(...[cam, t, steady, also]: Parameters<Field['draw']>) {
    this.scene(this.g, cam, t, undefined, undefined, false, t, steady, also);
  }
}
