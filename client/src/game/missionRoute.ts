// The way down to a mission and back, under the same scan as the trip to Sol Court, and the mission while the player
// is on it.
import { Passage } from '../gpu/passage.ts';
import type { FieldG } from '../mission/render/g.ts';
import type { Goer } from '../platform/briefing.ts';
import type { Platform } from '../platform/platform.ts';
import type { Mission } from '../rules/mission.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import { Deployment, type Place } from './deployment.ts';

export class MissionRoute {
  /** The mission the player is on. */
  mission: Deployment | undefined;
  /** How far into a crossing the screen is covered, as `Passage` counts it; under 0 for none. */
  age = -1;
  private readonly platform: Pick<Platform, 'sound' | 'menus'>;
  private readonly load: () => Promise<[Mission, FieldG]>;
  /** The rules and the pen of a mission, which the opening's own cannot be: each run keeps its own ground. */
  private kit: [Mission, FieldG] | undefined;
  private loading: 'none' | 'loading' | 'failed' = 'none';
  private passage = new Passage();
  private clock = 0;
  private crossing = false;

  constructor(platform: Pick<Platform, 'sound' | 'menus'>, load: () => Promise<[Mission, FieldG]>) {
    [this.platform, this.load] = [platform, load];
  }

  /** `crossing` while the old view is still under the scan, when nothing the player does reaches it. */
  get state() {
    return this.crossing ? 'crossing' : this.kit ? 'ready' : this.loading;
  }

  /** Loads what a mission is played with, which a player who never goes on one does without. */
  prepare(): Promise<void> {
    if (this.kit || this.loading === 'loading') return Promise.resolve();
    this.loading = 'loading';
    return this.load().then(
      (kit) => void (this.kit = kit),
      () => {
        this.loading = 'failed';
        this.platform.menus({ kind: 'announce', text: 'The mission did not load. Interact again to retry.' });
      },
    );
  }

  /** Puts the soldier of `file` down at `place`, on ground already planned or made here. */
  begin(place: Place, file: unknown, ground?: MissionGround, squad?: readonly Goer[]) {
    if (!this.kit) throw new Error('no mission is loaded');
    return (this.mission = new Deployment(...this.kit, place, file, ground, squad));
  }

  /** Crosses to what `swap` shows, which it is called to bring once the screen is covered. */
  cross(text: string, swap: () => void) {
    if (this.crossing) return;
    this.crossing = true;
    this.age = 0;
    this.platform.sound.score({ kind: 'home', action: 'transmit' });
    this.platform.menus({ kind: 'announce', text });
    this.passage = new Passage();
    this.passage.begin(this.clock, () => {
      this.crossing = false;
      swap();
    });
  }

  step(elapsed: number) {
    this.clock += elapsed;
    if (this.age >= 0) this.age = this.passage.sample(this.clock);
  }

  /** Off any mission at once: another commander is played. */
  stop() {
    this.mission = undefined;
    this.crossing = false;
    this.age = -1;
  }
}
