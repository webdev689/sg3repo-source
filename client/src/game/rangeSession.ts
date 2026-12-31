// Two disposable instances of the already compiled mission. Only confirmed weapon sounds and
// discharges leave them. Never hand their practice save events to a room or a commander.
import { boreLook, firedLook } from '../mission/bore.ts';
import { gunSounds, type ArmoryChoice, type Foundry } from '../../../shared/armory.ts';
import { factions, fieldLook } from '../../../shared/crew/portrait.ts';
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import { sightLabels } from '../platform/armory.ts';
import type { WatchMember } from '../platform/deckRoster.ts';
import type { Platform, Sound } from '../platform/platform.ts';
import type { Mission, MissionFile, MissionState } from '../rules/mission.ts';
import { rifleTravel } from '../mission/hostiles/soldierIssue.ts';
import { Marks } from '../mission/ordnance/marks.ts';
import { noteShot } from '../mission/arms/kick.ts';
import type { Particle, Run } from '../mission/run.ts';
import { FixedStep } from './fixedStep.ts';
import { RangeDrills, atDepth, crewTarget, neighbour } from './rangeDrills.ts';

export interface RangeTrigger {
  yaw: number;
  pitch: number;
  aim: boolean;
  fire: boolean;
  tap: boolean;
  reload: boolean;
}
type Audio = Pick<Sound, 'score'>;
const interval = 1 / TICK_HZ;
// Where the next lane's gun is heard from: to the left, and near enough to be heard whole. The page takes a gun
// with no place for the player's own, whose shots and reload it would cut and mute.
const lane = { ear: { x: 0, z: 0, yaw: 0 }, at: [-2.63, -1.45] } as const;

class PracticeGun {
  private readonly rules: Mission;
  private readonly sound: Audio;
  private readonly nextLane: boolean;
  private last = -1;
  state: MissionState;
  effects: Particle[] = [];
  constructor(rules: Mission, sound: Audio, choice: ArmoryChoice, nextLane = false) {
    this.rules = rules;
    this.sound = sound;
    this.nextLane = nextLane;
    this.state = this.issue(choice);
  }
  private issue({ foundry, variant, sight }: ArmoryChoice) {
    const armory = { foundry, variant, sight };
    this.sound.score({ kind: 'guns', names: Object.values(gunSounds(armory)) });
    this.rules.make(null, { assist: false, story: false, steady: false }, 1);
    this.rules.tick({ acts: ['throwDrill', 'pause', { armory }, 'pause'], look: [0, 0] });
    this.rules.events();
    this.effects = [];
    this.last = -1;
    return this.rules.state()!;
  }
  fit(choice: ArmoryChoice) {
    this.state = this.issue(choice);
  }
  step(yaw: number, pitch: number, fire: boolean, aim: boolean, reload: boolean) {
    const arm = this.state.armory!;
    // Crimson's rounds are its heat gauge, which venting restores: only its charges run out.
    const spent = arm.reserve === 0 && (arm.foundry === 'Crimson' || arm.rounds === 0);
    if (spent && this.state.action === 'idle') this.fit(arm);
    this.rules.tick({ look: [yaw, pitch], fire, aim, ...(reload && { acts: ['reload'] }) });
    const state = (this.state = this.rules.state()!);
    for (const event of this.rules.events()) {
      if (event.kind !== 'fx' || !event.voice) continue;
      if (this.nextLane) this.sound.score({ kind: 'ear', ear: lane.ear });
      const from = this.nextLane ? { at: lane.at, gain: 0.23 } : { gain: 0.94 };
      this.sound.score({ kind: 'fx', voice: event.voice, pan: 0, ...from });
    }
    const { trace } = state;
    if (!trace || trace.born === this.last) return false;
    this.last = trace.born;
    noteShot(this.effects, this.effects, state, false);
    return true;
  }
}

export class LanePartner {
  member: WatchMember;
  readonly look: ReturnType<typeof fieldLook>;
  private readonly gun: PracticeGun;
  private until = 0;
  private left = 0;
  private volley = 0;
  private elapsed = 0;
  private contact: Run['trace'] = null;
  rounds = 0;
  readonly holes = new Marks();
  get time() {
    return this.elapsed;
  }
  constructor(member: WatchMember, make: () => Mission, sound: Audio, foundry: Foundry) {
    this.member = member;
    this.look = fieldLook(member.seed, member.faction);
    this.gun = new PracticeGun(make(), sound, { foundry, variant: 0, sight: 0 }, true);
    this.until = 0.36 + (member.seed % 7) * 0.1;
  }
  tick() {
    const now = (this.elapsed += interval);
    if (!this.left && now >= this.until) {
      this.left = 2 + ((this.member.seed + this.volley++) % 4);
      this.holes.reset();
    }
    const sighted = this.left > 0 || now >= this.until - 0.36;
    if (this.gun.step(0, 0, this.left > 0, sighted, false)) {
      this.rounds++;
      // The recruit holds center. Project each discharge before its own kick as in the player's lane.
      const { yaw, pitch } = firedLook(this.gun.state);
      const depth = crewTarget.depth + neighbour.z;
      const spot = atDepth(depth, yaw, pitch);
      const x = neighbour.x + spot.x,
        y = spot.y,
        z = -crewTarget.depth;
      this.contact = { ...this.gun.state.trace!, x, y, z };
      this.holes.hole({
        at: [x, y, z],
        born: now + rifleTravel(depth),
        face: [0, 0, 1],
        material: 'metal',
        size: 0.096,
        seed: this.rounds * 53,
      });
      if (--this.left === 0) this.until = now + 0.85 + ((this.volley * 13) % 5) * 0.27;
    }
  }
  snapshot(): Run {
    const { trace, p: pose, utility, ...state } = this.gun.state;
    void utility;
    return {
      ...state,
      p: { ...pose, ...neighbour },
      trace: trace && this.contact,
      dead: 0,
      note: null,
      fx: this.gun.effects,
    };
  }
}

export class RangeSession {
  readonly drills: RangeDrills;
  readonly gun: PracticeGun;
  partner: LanePartner | undefined;
  tone = 2;
  shooter = 'Training rig';
  interlock = '';
  readonly foundry: Foundry;
  private readonly ticks = new FixedStep();
  private readonly sound: Audio;
  private readonly spawn: () => Mission;
  private member: string | undefined;
  private waiting = false;
  constructor(
    make: () => Mission,
    platform: Pick<Platform, 'sound' | 'store'>,
    slot: number,
    profile: MissionFile,
    fit: readonly WatchMember[],
    partner: WatchMember | undefined,
    seed: number,
  ) {
    this.sound = platform.sound;
    this.spawn = make;
    this.foundry = profile.pledge || profile.starter || 'Dorset';
    this.drills = new RangeDrills(platform.store, slot, profile, seed);
    this.gun = new PracticeGun(make(), this.sound, { foundry: this.foundry, variant: 0, sight: 0 });
    this.muster(fit, partner);
  }
  muster(fit: readonly WatchMember[], partner: WatchMember | undefined) {
    const available = fit.filter((person) => person.id !== partner?.id);
    const trainee = available.find((person) => person.id === this.member) ?? available[0];
    this.member = trainee?.id;
    this.tone = trainee ? fieldLook(trainee.seed, trainee.faction).skin : 2;
    this.shooter = trainee?.call ?? 'Training rig';
    this.attend(partner);
  }
  attend(member: WatchMember | undefined) {
    const current = this.partner?.member;
    if (
      member &&
      this.partner &&
      current?.id === member.id &&
      current.seed === member.seed &&
      current.faction === member.faction
    ) {
      this.partner.member = member;
      return;
    }
    const foundry = factions.find((available) => available === member?.faction);
    this.partner =
      member && foundry && member.id !== this.member
        ? new LanePartner(member, this.spawn, this.sound, foundry)
        : undefined;
  }
  get arm() {
    return this.gun.state.armory!;
  }
  get sights() {
    return sightLabels(this.arm.weapon, this.arm.variant);
  }
  get action() {
    return this.gun.state.action;
  }
  change(which: 'weapon' | 'sight' | 'course' | 'start' | 'practice') {
    if ((this.drills.active && which !== 'start') || (which === 'sight' && this.sights.length < 2)) return;
    if (which === 'practice' && this.drills.phase !== 'result') return;
    const { variant, sight } = this.arm;
    if (which === 'start' && !this.drills.active) this.drills.start();
    else this.drills.free(which === 'course');
    this.gun.fit({
      foundry: this.foundry,
      variant: which === 'weapon' ? (variant + 2) % 10 : variant,
      sight: which === 'weapon' ? 0 : which === 'sight' ? (sight + 1) % this.sights.length : sight,
    });
    this.interlock = '';
    this.waiting = false;
  }
  frame(dt: number, input: RangeTrigger) {
    this.ticks.play(Math.min(0.14, dt), () => {
      this.partner?.tick();
      const drills = this.drills;
      drills.tick(interval);
      const free = drills.phase === 'live' || drills.phase === 'free';
      // The last legal ring edge is just inside the first ray through the neighbouring target.
      const boundary = Math.atan2(crewTarget.x + crewTarget.radius, crewTarget.depth);
      // A return toward center can cross the edge between ticks. Check both ends of that path.
      const across = Math.min(input.yaw, boreLook(input, this.gun.state.kick).yaw) <= boundary;
      const ready = free && !across && drills.ready;
      // A trigger held over the countdown, lane boundary or decision can't fire on its own.
      // Crossfire's mechanical reset is the exception. Tracking with automatic fire is valid.
      const tracking = free && !across && drills.course === 1;
      this.waiting = input.fire && (this.waiting || (!ready && !tracking));
      this.interlock = across ? 'Lane 01  ·  Fire disabled' : this.waiting && ready ? 'Release trigger' : '';
      const fire = ready && !this.waiting && (input.fire || input.tap);
      const shot = this.gun.step(input.yaw, input.pitch, fire, free && !across && input.aim, free && input.reload);
      input.tap = input.reload = false;
      if (shot && ready) {
        const { yaw, pitch } = firedLook(this.gun.state);
        const contact = drills.shot(yaw, pitch);
        if (contact?.hit) this.sound.score({ kind: 'fx', voice: 'bwHit', pan: Math.sin(yaw), gain: 0.43 });
      }
      return false;
    });
  }
}
