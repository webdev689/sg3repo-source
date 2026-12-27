// The way down to a mission and back, under the same scan as the trip to Sol Court, and the mission while the player
// is on it.
import { LANDS } from '../../../shared/rooms/rally.ts';
import { Passage } from '../gpu/passage.ts';
import type { FieldG } from '../mission/render/g.ts';
import type { Goer } from '../platform/briefing.ts';
import type { Platform } from '../platform/platform.ts';
import type { SharedMission } from '../rules/company.ts';
import type { Mission } from '../rules/mission.ts';
import { surveyed } from '../mission/operations/missionAt.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import type { Region } from '../mission/operations/regions.ts';
import { paintAhead } from '../mission/operations/roadWear.ts';
import { alone, Deployment, groundOf, type Place, type Play } from './deployment.ts';

/** What a mission is played with, which the opening's own cannot be, as each run keeps its own ground: its rules, its
 *  pen, and, online, the rules of one a Company shares. */
export type Kit = [rules: Mission, pen: FieldG, shared?: SharedMission];

const always = (_waited: number) => true;

export class MissionRoute {
  /** The mission the player is on. */
  mission: Deployment | undefined;
  /** How far into a crossing the screen is covered, as `Passage` counts it; under 0 for none. */
  age = -1;
  private readonly platform: Pick<Platform, 'sound' | 'menus'>;
  private readonly load: () => Promise<Kit>;
  private kit: Kit | undefined;
  private loading: 'none' | 'loading' | 'failed' = 'none';
  private passage = new Passage();
  private clock = 0;
  private crossing = false;
  private began = 0;
  private ready = always;
  /** The lands whose roads are painted, none of them kept from being let go of. */
  private readonly paved = new WeakSet<Region>();

  constructor(platform: Pick<Platform, 'sound' | 'menus'>, load: () => Promise<Kit>) {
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
  begin(place: Place, file: unknown, ground = groundOf(place, file), squad?: readonly Goer[]) {
    return this.play((rules) => alone(rules, place, file, squad), ground);
  }

  /** Goes on a mission that `made` plays with a mission's rules. */
  play(made: (rules: Mission, shared?: SharedMission) => Play, ground: MissionGround) {
    if (!this.kit) throw new Error('no mission is loaded');
    const [rules, pen, shared] = this.kit;
    return (this.mission = new Deployment(pen, made(rules, shared), ground));
  }

  /** A guest or a returning player may have missed the briefing. Keep the scan up for their soldiers and vehicles
   *  until the room's wait runs out. A late load can never land somebody after they have gone back to the deck. */
  arrive(text: string, land: () => void, art: Promise<unknown> | undefined, missed: () => void) {
    if (!art) return this.cross(text, land);
    let ready: boolean | undefined;
    void art.then(
      () => {
        ready = true;
      },
      () => {
        ready = false;
      },
    );
    this.cross(
      text,
      () => {
        if (ready) return land();
        missed();
        this.platform.menus({ kind: 'announce', text: 'Mission assets did not load. Use the pad to rejoin.' });
      },
      (waited) => ready !== undefined || waited >= LANDS,
    );
  }

  /** Crosses to what `swap` shows, which it is called to bring once the screen is covered and it is `ready`, as it is
   *  asked with the seconds since the crossing began. */
  cross(text: string, swap: () => void, ready = always) {
    if (this.crossing) return;
    [this.crossing, this.began, this.ready] = [true, this.clock, ready];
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
    if (this.age >= 0) this.age = this.passage.sample(this.clock, this.ready(this.clock - this.began));
    else if (!this.mission) this.pave();
  }

  /** Paints the roads of the mission last planned, a surface a frame, which landing on it would else wait for. */
  private pave() {
    const land = surveyed();
    if (land && !this.paved.has(land) && !paintAhead(land)) this.paved.add(land);
  }

  /** Off the mission, whose land and pictures the pen lets go of: some 100 MB. */
  leave() {
    this.mission = undefined;
    this.kit?.[1].release();
  }

  /** Off any mission at once: another commander is played. */
  stop() {
    this.leave();
    this.crossing = false;
    this.age = -1;
  }
}
