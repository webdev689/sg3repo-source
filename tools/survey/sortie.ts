// The 800 m prototype's rules: three jobs in any order, then the way out. The jobs are stand-ins to try the size with.
import type { XZ } from '../../client/src/mission/operations/land.ts';
import { closing, Skirmish, standIn, type Creature, type Use } from './skirmish.ts';
import type { Job, Plan, Spot } from './sortiePlan.ts';

/** How long the machine runs, and how near it the soldier must stay. */
const machine = { runs: 30, holds: 18 };

export interface Task {
  job: Job;
  state: 'open' | 'running' | 'done';
  /** Seconds the machine has left to run. */
  clock: number;
  /** Where the cell lies, or that it is in the soldier's hands. */
  at: XZ | 'hands';
  doneAt?: number;
}
export class Sortie extends Skirmish {
  tasks: Task[];
  private waves: number[] = [];
  private next = 40;

  constructor(plan: Plan, walk: (from: XZ, to: XZ) => XZ, wait?: number) {
    super(plan, walk, wait);
    this.tasks = plan.jobs.map((job) => ({ job, state: 'open', clock: machine.runs, at: { x: job.x, z: job.z } }));
    for (const job of plan.jobs) this.post(job, job.kind === 'nest' ? 10 : 5);
    for (const spot of plan.extras) this.post(spot, 4);
    for (let i = 0; i < 3; i++) this.patrol(110);
    this.say('Three jobs, in any order. Then the way out.');
  }
  private post(spot: Spot, count: number) {
    this.group(count, spot, spot);
  }
  private patrol(near: number) {
    const at = this.hidden(near, near + 160);
    if (at) this.group(4, at);
  }
  /** A pack that comes for the soldier over the ground. */
  private attack(count: number) {
    const room = standIn.most - this.creatures.filter(({ hp }) => hp > 0).length,
      at = this.hidden(45, 80);
    if (at && room > 0) this.group(Math.min(count, room), at, undefined, true);
  }

  get carrying() {
    return this.tasks.find(({ at, state }) => at === 'hands' && state !== 'done');
  }
  override get laden() {
    return !!this.carrying;
  }
  protected override fell() {
    const held = this.carrying;
    if (held) held.at = { x: this.me.x, z: this.me.z };
  }
  protected act(creature: Creature, dt: number) {
    if (creature.hunts) this.chase(creature, dt);
    else this.wander(creature, dt);
  }
  protected safe(): XZ[] {
    const done = this.tasks.filter(({ state }) => state === 'done').map(({ job }) => job);
    return [this.plan.landing, ...done, ...this.found];
  }
  protected called() {
    for (let at = 1; at < this.arrival + closing - 5; at += 7) this.waves.push(this.t + at);
  }

  get use(): Use | undefined {
    if (this.down > 0 || this.outcome) return undefined;
    const held = this.carrying,
      to = held?.job.to;
    if (held && to) {
      if (this.far(to) < 4) return { text: 'Load the cell', seconds: 1.5, act: () => this.finish(held) };
      return { text: 'Put the cell down', seconds: 0.3, act: () => (held.at = { x: this.me.x, z: this.me.z }) };
    }
    for (const task of this.tasks) {
      if (task.state !== 'open' || task.at === 'hands' || this.far(task.at) > 4) continue;
      if (task.job.kind === 'machine') return { text: 'Start the machine', seconds: 2, act: () => this.begin(task) };
      if (task.job.kind === 'carry') return { text: 'Pick up the cell', seconds: 0.6, act: () => this.lift(task) };
    }
    return this.stops();
  }
  private begin(task: Task) {
    task.state = 'running';
    this.say(`The machine runs for ${machine.runs} s. Stay beside it.`);
    this.waves.push(this.t + 1, this.t + 11, this.t + 21);
  }
  private lift(task: Task) {
    task.at = 'hands';
    this.say(`Carry the cell to: ${task.job.to!.name}. No running, no gun.`);
    this.waves.push(this.t + 9);
  }
  private finish(task: Task) {
    Object.assign(task, { state: 'done', doneAt: this.t });
    const left = this.tasks.filter(({ state }) => state !== 'done').length;
    if (!left) this.exit.state = 'ready';
    this.say(left ? `Job done. ${left} to go.` : `Every job done. Get to the way out: ${this.plan.exit.name}.`);
  }
  protected run(dt: number) {
    for (const task of this.tasks) {
      if (task.state === 'done') continue;
      if (task.job.kind === 'nest') {
        if (!this.creatures.some(({ pack, hp }) => pack === task.job && hp > 0)) this.finish(task);
      } else if (task.state === 'running' && this.down <= 0 && this.far(task.job) < machine.holds)
        if ((task.clock -= dt) <= 0) this.finish(task);
    }
    while (this.waves.length && this.waves[0]! <= this.t) {
      this.waves.shift();
      this.attack(5);
    }
    if (this.t > this.next) {
      this.next = this.t + 40;
      if (this.creatures.filter(({ hp }) => hp > 0).length < standIn.most - 6) this.patrol(90);
    }
  }
}
