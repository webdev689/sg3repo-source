// What every mission prototype shares: one soldier on foot, their gun, the creatures that come for them, the way out.
// Speeds, stamina, the gun and the creatures' strikes are the game's own (`crates/mission/src`). The way out follows
// the design's transmitter. The creatures' numbers and their pace in the open are stand-ins to try a mission with.
import { distance, random, type XZ } from '../../client/src/mission/operations/land.ts';
import { facing, Flow, type Eye, type Ground, type Plan, type Spot } from './sortiePlan.ts';

/** What a creature strikes: the soldier, or something of the mission's. */
export interface Mark {
  at: XZ;
  /** Metres from a point to its nearest side. */
  far(from: XZ): number;
  up(): boolean;
  struck(harm: number, from: XZ): void;
}
export interface Input {
  ahead: number;
  right: number;
  yaw: number;
  pitch: number;
  run: boolean;
  aim: boolean;
  fire: boolean;
  use: boolean;
  reload: boolean;
  patch: boolean;
}
export type Kind = 'husk' | 'skitter';
export interface Creature extends XZ {
  id: number;
  kind: Kind;
  hp: number;
  /** Where it stands guard, or wanders about. */
  home: XZ;
  /** Its job's or its extra's own pack. */
  pack?: Spot;
  hunts: boolean;
  /** Seconds since it last saw the soldier or heard a shot. */
  lost: number;
  pose: 'idle' | 'walk' | 'attack' | 'death';
  age: number;
  cool: number;
  dealt: boolean;
  /** What it goes for, or is held up by. */
  prey: Mark;
  /** Where it heads, radians, clockwise from north. */
  yaw: number;
  direct: boolean;
  goal?: XZ | undefined;
  t: number;
}
export interface Shot {
  from: Eye;
  to: Eye;
  struck: boolean;
}

/** `Gun::Crimson.arms()`. */
const gun = { mag: 24, interval: 0.32, reload: 1.52, commit: 1.12 };
const kinds = {
  skitter: { hp: 2, pace: 2.14, surge: 1.76, near: 1.06, reach: 1.7, harm: 7, cool: 0.76, wide: 0.49, tall: 0.86 },
  husk: { hp: 5, pace: 1.39, surge: 0, near: 1.45, reach: 2.18, harm: 13, cool: 1.1, wide: 0.41, tall: 1.88 },
};
/** Stand-ins. A creature at its pace in the opening's corridors never catches a soldier walking in the open. */
export const standIn = { stride: 2, ring: 8, most: 34, hears: 55, patches: 3 };
/** The design's difficulties, and the seconds the way out takes to arrive on each. */
export const difficulties = [
  ['Easy', 30],
  ['Normal', 45],
  ['Hard', 60],
  ['Brutal', 90],
  ['Grim', 120],
] as const;
/** The countdown on Normal, and the one that follows it on every difficulty. */
export const arrival = 45,
  closing = 15;
export const eyeHigh = 1.61;

/** What E does where the soldier stands, and how long it is held. */
export interface Use {
  text: string;
  seconds: number;
  act: () => void;
}

export abstract class Skirmish {
  readonly plan: Plan;
  t = 0;
  me: XZ & { yaw: number; pitch: number; hp: number; stam: number; tired: boolean; vx: number; vz: number };
  rounds = gun.mag;
  patches = standIn.patches;
  /** Seconds left of a reload, and since the last shot. */
  reload = 0;
  since = 1;
  hold = 0;
  private released = true;
  down = 0;
  downs = 0;
  kills = 0;
  ran = 0;
  creatures: Creature[] = [];
  found = new Set<Spot>();
  exit: { state: 'locked' | 'ready' | 'called' | 'closing'; clock: number } = { state: 'locked', clock: 0 };
  outcome: 'out' | 'left' | 'lost' | undefined;
  notice = { text: '', at: -9 };
  shot: Shot | undefined;
  hurt: { yaw: number; at: number } | undefined;
  hitAt = -9;
  /** Where the soldier has been, a point a second. */
  readonly trail: XZ[] = [];
  /** How far a creature sees, and how long it goes on after what it lost. */
  protected readonly senses: { sees: number; lost: number } = { sees: 42, lost: 12 };
  protected readonly ground: Ground;
  protected readonly r: () => number;
  /** Seconds the way out takes to arrive. */
  protected readonly arrival: number;
  protected readonly soldier: Mark;
  private readonly walk: (from: XZ, to: XZ) => XZ;
  private flow: Flow | undefined;
  private flowAt = -9;
  private ids = 0;

  /** `walk` moves a body and stops it at what stands in the way. */
  constructor(plan: Plan, walk: (from: XZ, to: XZ) => XZ, wait = arrival) {
    this.plan = plan;
    this.arrival = wait;
    this.ground = plan.ground;
    this.walk = walk;
    this.r = random(plan.seed ^ 0x77e1);
    this.me = { ...plan.landing, yaw: facing(plan), pitch: 0, hp: 100, stam: 100, tired: false, vx: 0, vz: 0 };
    this.soldier = {
      at: this.me,
      far: this.far,
      up: () => this.down <= 0,
      struck: (harm, from) => this.struck(harm, from),
    };
  }

  step(dt: number, input: Input) {
    if (this.outcome) return;
    this.t += dt;
    if (this.t >= this.trail.length) this.trail.push({ x: this.me.x, z: this.me.z });
    this.shot = undefined;
    this.leave(dt);
    if (this.outcome) return;
    if (this.down > 0) {
      if ((this.down -= dt) <= 0) this.back();
    } else {
      this.move(dt, input);
      this.fight(dt, input);
      this.work(dt, input);
    }
    this.hunt(dt);
    this.run(dt);
    this.creatures = this.creatures.filter(({ pose, age }) => pose !== 'death' || age < 12);
  }
  /** The mission's own clocks, jobs and waves. */
  protected abstract run(dt: number): void;
  /** What E does where the soldier stands. */
  abstract get use(): Use | undefined;
  /** Whether the soldier's hands are full, so they neither run nor shoot. */
  get laden() {
    return false;
  }
  /** The soldier has gone down. */
  protected fell(): void {}
  /** The transmitter has been called. */
  protected abstract called(): void;

  protected say(text: string) {
    this.notice = { text, at: this.t };
  }
  protected far = (at: XZ) => distance(at, this.me);
  protected get eye(): Eye {
    return { x: this.me.x, z: this.me.z, y: this.ground.floor(this.me.x, this.me.z) + eyeHigh };
  }
  protected spawn(kind: Kind, at: XZ, pack?: Spot, hunts = false) {
    const { hp } = kinds[kind];
    this.creatures.push({
      ...{ x: at.x, z: at.z, id: this.ids++, kind, hp, home: { x: at.x, z: at.z }, hunts, lost: 0 },
      ...{
        pose: 'idle',
        age: this.r() * 2,
        cool: 0,
        dealt: false,
        yaw: this.r() * 6.28,
        direct: false,
        t: this.r() * 9,
        prey: this.soldier,
      },
      ...(pack && { pack }),
    });
  }
  /** A group that stands together about a point, one husk to two skitterlings. */
  protected group(count: number, at: XZ, pack?: Spot, hunts = false) {
    for (let i = 0, tries = 0; i < count && tries < 200; tries++) {
      const [a, d] = [this.r() * 6.28, 1 + this.r() * 8],
        spot = { x: at.x + d * Math.sin(a), z: at.z + d * Math.cos(a) };
      if (this.plan.reach.far(spot.x, spot.z) < 0) continue;
      this.spawn(i++ % 3 ? 'skitter' : 'husk', spot, pack, hunts);
    }
  }
  /** Open ground from `near` to `to` metres off that the soldier cannot see, so nothing appears before their eyes. */
  protected hidden(near: number, to: number): XZ | undefined {
    const { centre, radius, reach } = this.plan;
    let spare: XZ | undefined;
    for (let i = 0; i < 40; i++) {
      const [a, d] = [this.r() * 6.28, near + this.r() * (to - near)],
        at = { x: this.me.x + d * Math.sin(a), z: this.me.z + d * Math.cos(a) };
      if (distance(at, centre) > radius - 5 || reach.far(at.x, at.z) < 0) continue;
      if (!this.ground.clear(this.eye, { ...at, y: this.ground.floor(at.x, at.z) + 1.4 })) return at;
      if (d > 70 && (!spare || d > this.far(spare))) spare = at;
    }
    return spare;
  }
  private move(dt: number, input: Input) {
    const { me } = this,
      mag = Math.hypot(input.right, input.ahead);
    me.yaw = input.yaw;
    me.pitch = input.pitch;
    const running =
      input.run && !this.laden && !me.tired && me.stam > 1 && input.ahead > 0.35 && !input.aim && !input.fire;
    me.stam = Math.max(0, Math.min(100, me.stam + dt * (running && mag > 0 ? -13 : 12)));
    if (me.stam < 1) me.tired = true;
    if (me.stam > 21) me.tired = false;
    const [sin, cos] = [Math.sin(me.yaw), Math.cos(me.yaw)],
      over = Math.max(1, mag),
      [x, z] = [(input.right * cos + input.ahead * sin) / over, (input.right * sin - input.ahead * cos) / over],
      pace = running ? 6.25 : input.aim ? 2.32 : 3.95,
      ease = 1 - Math.exp(-dt * 15);
    me.vx += (x * pace - me.vx) * ease;
    me.vz += (z * pace - me.vz) * ease;
    let to = { x: me.x + me.vx * dt, z: me.z + me.vz * dt };
    const held = this.bound(to);
    if (distance(held, to) > 0.001) {
      to = held;
      if (this.t - this.notice.at > 3) this.say('The edge of the mission.');
    }
    const at = this.past(me, this.walk(me, to));
    if (this.ground.steep(to.x, to.z) && distance(at, me) < distance(to, me) * 0.3 && this.t - this.notice.at > 3)
      this.say('Too steep to climb.');
    this.ran += distance(at, me);
    me.x = at.x;
    me.z = at.z;
  }

  /** The nearest point to one that is still inside the mission. */
  protected bound(to: XZ): XZ {
    const { centre, radius } = this.plan,
      out = distance(to, centre);
    if (out <= radius - 2) return to;
    const back = (radius - 2) / out;
    return { x: centre.x + (to.x - centre.x) * back, z: centre.z + (to.z - centre.z) * back };
  }
  /** Whether something of the mission's own bars a body of radius `r` here. */
  protected barred(_at: XZ, _r: number) {
    return false;
  }
  /** Whether a way may be laid here, past what the mission itself has put down. */
  free(_at: XZ) {
    return true;
  }
  /** A step as far as what the mission itself has put in the way lets it go. */
  private past(from: XZ, to: XZ): XZ {
    const { x, z } = from;
    return [to, { x: to.x, z }, { x, z: to.z }].find((at) => !this.barred(at, 0.38)) ?? from;
  }

  private fight(dt: number, input: Input) {
    const { me } = this;
    this.since += dt;
    if (this.reload > 0) {
      const was = this.reload;
      this.reload -= dt;
      if (was > gun.reload - gun.commit && this.reload <= gun.reload - gun.commit) this.rounds = gun.mag;
      return;
    }
    if (input.patch && this.patches && me.hp < 99) {
      // A Common Medpatch.
      this.patches--;
      me.hp = Math.min(100, me.hp + 25);
      this.say('+25 health');
    }
    if (this.laden) return;
    if ((input.reload && this.rounds < gun.mag) || (input.fire && !this.rounds)) this.reload = gun.reload;
    else if (input.fire && this.since >= gun.interval) this.shoot();
  }
  private shoot() {
    const { me, eye } = this;
    this.since = 0;
    this.rounds--;
    const [sin, cos, rise] = [Math.sin(me.yaw), Math.cos(me.yaw), Math.tan(me.pitch)];
    let best: { depth: number; creature: Creature } | undefined;
    for (const creature of this.creatures) {
      if (creature.hp <= 0) continue;
      const { wide, tall } = kinds[creature.kind],
        [dx, dz] = [creature.x - me.x, creature.z - me.z],
        depth = dx * sin - dz * cos,
        extra = 0.085 + Math.min(16, Math.hypot(dx, dz)) * 0.025,
        high = eye.y + rise * depth - this.ground.floor(creature.x, creature.z);
      if (depth <= 0 || depth > 140 || Math.abs(dx * cos + dz * sin) > wide + extra) continue;
      if (high < -0.08 - extra || high > tall + extra + (creature.kind === 'skitter' ? 0.5 : 0)) continue;
      if (best && best.depth < depth) continue;
      if (this.ground.clear(eye, this.chest(creature))) best = { depth, creature };
    }
    const depth = best?.depth ?? 60;
    this.shot = {
      from: eye,
      to: { x: eye.x + sin * depth, y: eye.y + rise * depth, z: eye.z - cos * depth },
      struck: !!best,
    };
    for (const other of this.creatures) if (this.far(other) < standIn.hears) this.rouse(other);
    if (!best) return;
    this.hitAt = this.t;
    this.rouse(best.creature);
    if (--best.creature.hp > 0) return;
    Object.assign(best.creature, { pose: 'death', age: 0 });
    this.kills++;
  }
  private chest(creature: Creature): Eye {
    const high = kinds[creature.kind].tall * 0.75;
    return { x: creature.x, z: creature.z, y: this.ground.floor(creature.x, creature.z) + high };
  }
  protected rouse(creature: Creature) {
    creature.lost = 0;
    creature.hunts = true;
  }

  /** What a stop and the way out offer where the soldier stands. */
  protected stops(): Use | undefined {
    const extra = this.plan.extras.find((spot) => !this.found.has(spot) && this.far(spot) < 4);
    if (extra) return { text: 'Open the supplies', seconds: 1, act: () => this.supply(extra) };
    if (this.exit.state === 'ready' && this.far(this.plan.exit) < 4)
      return { text: 'Activate the transmitter', seconds: 1, act: () => this.call() };
    return undefined;
  }
  private work(dt: number, { use }: Input) {
    const offered = this.use;
    if (!use) this.released = true;
    if (!use || !offered || !this.released) {
      this.hold = 0;
      return;
    }
    this.hold += dt;
    if (this.hold < offered.seconds) return;
    this.hold = 0;
    this.released = false;
    offered.act();
  }
  private supply(spot: Spot) {
    this.found.add(spot);
    this.patches = standIn.patches + 1;
    this.say('Medpatches refilled');
  }
  private call() {
    this.exit = { state: 'called', clock: this.arrival };
    this.say('Transmitter active. Hold until it arrives.');
    this.called();
  }
  /** The countdowns, which run whether or not anyone is in the circle. */
  private leave(dt: number) {
    const { exit } = this;
    if (exit.state !== 'called' && exit.state !== 'closing') return;
    if ((exit.clock -= dt) > 0) return;
    if (exit.state === 'called') {
      this.exit = { state: 'closing', clock: closing };
      this.say('Get in the circle.');
    } else this.outcome = this.down <= 0 && this.far(this.plan.exit) < standIn.ring ? 'out' : 'left';
  }
  /** Where a soldier who went down may come back to. */
  protected abstract safe(): XZ[];
  protected back() {
    const at = this.safe().reduce((a, b) => (this.far(b) < this.far(a) ? b : a));
    Object.assign(this.me, { x: at.x, z: at.z, hp: 100, stam: 100, tired: false, vx: 0, vz: 0 });
    this.rounds = gun.mag;
    this.reload = 0;
    for (const creature of this.creatures) creature.hunts = false;
    this.say('Back in the fight.');
  }

  private struck(harm: number, from: XZ) {
    const { me } = this;
    this.hurt = { yaw: Math.atan2(from.x - me.x, me.z - from.z), at: this.t };
    me.hp -= harm;
    if (me.hp > 0 || this.down > 0) return;
    me.hp = 0;
    this.down = 4;
    this.downs++;
    this.fell();
    this.say('Down');
  }
  private hunt(dt: number) {
    if (this.t - this.flowAt > 0.4 && this.creatures.some(({ hunts, hp }) => hunts && hp > 0)) {
      this.flow = new Flow(this.ground, this.me, 90, (x, z) => this.free({ x, z }));
      this.flowAt = this.t;
    }
    for (const creature of this.creatures) {
      creature.t += dt;
      creature.age += dt;
      if (creature.hp <= 0) continue;
      creature.cool -= dt;
      // Its eyes and its way are looked at four times a second, each creature on its own tick.
      if (Math.floor(creature.t * 4) !== Math.floor((creature.t - dt) * 4)) this.look(creature, this.far(creature));
      if (creature.pose === 'attack') this.swing(creature);
      else this.act(creature, dt);
    }
  }
  /** What a creature that is not in the middle of a strike does next. */
  protected abstract act(creature: Creature, dt: number): void;
  private look(creature: Creature, far: number) {
    const sees =
      this.down <= 0 && far < this.senses.sees && (far < 6 || this.ground.clear(this.chest(creature), this.eye));
    if (sees) {
      creature.lost = 0;
      if (!creature.hunts) for (const mate of this.creatures) if (distance(mate, creature) < 12) this.rouse(mate);
    } else if ((creature.lost += 0.25) > this.senses.lost) {
      creature.hunts = false;
      creature.goal = undefined;
    }
    creature.direct = far < 40 && this.ground.straight(creature, this.me);
  }
  private swing(creature: Creature) {
    const { reach, cool, harm } = kinds[creature.kind],
      { prey } = creature;
    if (!creature.dealt && creature.age >= 0.45) {
      creature.dealt = true;
      if (prey.far(creature) < reach && prey.up()) prey.struck(harm, creature);
    }
    if (creature.age > 0.87) Object.assign(creature, { pose: 'walk', age: 0, cool });
  }
  /** Goes for the soldier over the open ground. */
  protected chase(creature: Creature, dt: number) {
    creature.prey = this.soldier;
    this.close(creature, creature.direct ? this.me : (this.flow?.next(creature.x, creature.z) ?? this.me), dt);
  }
  /** Goes on by the next point of its way until its prey is in reach. */
  protected close(creature: Creature, to: XZ, dt: number) {
    const { near, pace, surge } = kinds[creature.kind],
      far = creature.prey.far(creature);
    if (far < near && creature.cool <= 0 && creature.prey.up()) {
      Object.assign(creature, { pose: 'attack', age: 0, dealt: false });
      return;
    }
    if (far < near * 0.74) return this.pose(creature, 'idle');
    const rush = Math.max(0, Math.sin(creature.t * 4.12 + creature.id)) ** 4 * surge;
    this.tread(creature, to, (pace + rush) * standIn.stride, dt);
  }
  protected wander(creature: Creature, dt: number) {
    if (creature.goal && distance(creature.goal, creature) < 1.5) creature.goal = undefined;
    if (!creature.goal) {
      this.pose(creature, 'idle');
      if (this.r() > dt / 4) return;
      // Guards keep to their place. A patrol moves on.
      const [a, d] = [this.r() * 6.28, this.r() * (creature.pack ? 9 : 34)],
        from = creature.pack ? creature.home : creature,
        goal = { x: from.x + d * Math.sin(a), z: from.z + d * Math.cos(a) };
      if (this.plan.reach.far(goal.x, goal.z) >= 0 && this.ground.straight(creature, goal)) creature.goal = goal;
      return;
    }
    if (!this.tread(creature, creature.goal, kinds[creature.kind].pace * 0.7, dt)) creature.goal = undefined;
  }
  private pose(creature: Creature, pose: Creature['pose']) {
    if (creature.pose !== pose) Object.assign(creature, { pose, age: 0 });
  }
  /** One step toward a point, apart from the others and round what stands in the way. Whether it moved. */
  private tread(creature: Creature, to: XZ, pace: number, dt: number) {
    const span = Math.max(0.001, distance(to, creature));
    let [x, z] = [
      creature.x + ((to.x - creature.x) / span) * Math.min(span, pace * dt),
      creature.z + ((to.z - creature.z) / span) * Math.min(span, pace * dt),
    ];
    for (const mate of this.creatures) {
      if (mate === creature || mate.hp <= 0) continue;
      const gap = Math.hypot(x - mate.x, z - mate.z);
      if (gap <= 0.001 || gap >= 0.91) continue;
      const push = Math.min(dt * 2, (0.91 - gap) / 2) / gap;
      x += (x - mate.x) * push;
      z += (z - mate.z) * push;
    }
    const open = (u: number, v: number) => !this.ground.blocked(u, v, 0.3) && !this.barred({ x: u, z: v }, 0.3),
      was = { x: creature.x, z: creature.z };
    if (open(x, z)) Object.assign(creature, { x, z });
    else if (open(x, creature.z)) creature.x = x;
    else if (open(creature.x, z)) creature.z = z;
    const moved = distance(creature, was) > pace * dt * 0.2;
    if (moved) creature.yaw = Math.atan2(creature.x - was.x, was.z - creature.z);
    this.pose(creature, moved ? 'walk' : 'idle');
    return moved;
  }
}
