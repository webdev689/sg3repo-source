// The hold prototype's rules: a minute to set up, a machine to keep standing until it has finished, then the way out.
// How long it runs, what comes and how much each thing takes are stand-ins to try a contained mission with.
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import { opening, type Gate, type Stand } from './holdPlan.ts';
import { Skirmish, standIn, type Creature, type Mark, type Use } from './skirmish.ts';
import type { Flow, Plan } from './sortiePlan.ts';

export const rules = {
  /** Seconds to set up, and that the machine runs after them. */
  ready: 60,
  runs: 300,
  /** What the machine and a gate take before they fall. */
  machine: 1000,
  gate: 420,
  /** The first wave and the last: how many come, and the seconds to the next. */
  first: { count: 6, gap: 24 },
  last: { count: 16, gap: 15 },
  /** Seconds a wave is called before it is there. */
  warning: 5,
};
/** Half the machine's width, and half a gate's depth. */
export const core = 1.6;
const thick = 0.3;

export interface Door {
  gate: Gate;
  state: 'open' | 'shut' | 'broken';
  hp: number;
  /** When it was last struck, and when a wave was last called at it. */
  struckAt: number;
  calledAt: number;
}
interface Wave {
  at: number;
  doors: Door[];
  count: number;
  called?: boolean;
}

export class Hold extends Skirmish {
  readonly stand: Stand;
  readonly doors: Door[];
  phase: 'ready' | 'held' | 'done' = 'ready';
  /** Seconds left of the phase. */
  clock = rules.ready;
  machine = rules.machine;
  machineAt = -9;
  protected override readonly senses = { sees: 20, lost: 3 };
  private readonly waves: Wave[] = [];
  private readonly way: Flow;
  private readonly heart: Mark;
  private readonly bars: Map<Door, Mark>;

  constructor(plan: Plan, walk: (from: XZ, to: XZ) => XZ, wait?: number) {
    super(plan, walk, wait);
    const stand = (this.stand = plan.hold!);
    this.doors = stand.gates.map((gate) => ({ gate, state: 'open', hp: rules.gate, struckAt: -9, calledAt: -99 }));
    // shortcut: creatures take the shortest way whatever is shut on it, until one is to look for an open gate.
    this.way = plan.reach;
    this.heart = {
      at: stand.core,
      far: (from) => distance(from, stand.core) - core,
      up: () => this.phase === 'held' || this.phase === 'ready',
      struck: (harm) => {
        this.machine = Math.max(0, this.machine - harm);
        this.machineAt = this.t;
        if (!this.machine) this.outcome = 'lost';
      },
    };
    this.bars = new Map(
      this.doors.map((door) => [
        door,
        {
          at: door.gate,
          far: (from: XZ) => this.gap(door, from),
          up: () => door.state === 'shut',
          struck: (harm: number) => {
            door.struckAt = this.t;
            if ((door.hp -= harm) > 0) return;
            door.state = 'broken';
            this.say(`The ${door.gate.name} is down`);
          },
        },
      ]),
    );
    const outer = this.doors.filter(({ gate }) => !gate.inner);
    let last: Door | undefined;
    for (let at = rules.ready; at < rules.ready + rules.runs - 10;) {
      const part = (at - rules.ready) / rules.runs,
        rest = outer.filter((door) => door !== last),
        one = rest[Math.floor(this.r() * rest.length)]!,
        two = outer.filter((door) => door !== one)[Math.floor(this.r() * 3)]!,
        mix = (from: number, to: number) => from + (to - from) * part;
      last = one;
      this.waves.push({
        at,
        // From halfway on, every other wave comes at two gates.
        doors: part > 0.5 && this.waves.length % 2 ? [one, two] : [one],
        count: Math.round(mix(rules.first.count, rules.last.count)),
      });
      at += mix(rules.first.gap, rules.last.gap);
    }
    this.say('Set up. Shut the gates you want shut.');
  }

  /** Metres from a point to a gate's bars. */
  private gap({ gate }: Door, at: XZ) {
    const [x, z] = [at.x - gate.x, at.z - gate.z],
      along = Math.max(0, Math.abs(x * gate.along.x + z * gate.along.z) - opening),
      deep = Math.max(0, Math.abs(x * gate.out.x + z * gate.out.z) - thick);
    return Math.hypot(along, deep);
  }
  protected override barred(at: XZ, r: number) {
    return (
      distance(at, this.stand.core) < core + r ||
      this.doors.some((door) => door.state === 'shut' && this.gap(door, at) < r)
    );
  }
  override free(at: XZ) {
    return distance(at, this.stand.core) > core + 0.9;
  }
  /** The mission ends at the outer wall. */
  protected override bound(to: XZ): XZ {
    const { gates } = this.stand;
    let { x, z } = to;
    for (const { inner, out, ...gate } of gates) {
      const over = inner ? 0 : (x - gate.x) * out.x + (z - gate.z) * out.z - 1;
      if (over > 0) [x, z] = [x - out.x * over, z - out.z * over];
    }
    return { x, z };
  }

  get use(): Use | undefined {
    if (this.down > 0 || this.outcome) return undefined;
    const door = this.doors.find((one) => one.state !== 'broken' && this.gap(one, this.me) < 3);
    if (!door) return this.stops();
    if (door.state === 'shut') return { text: 'Open the gate', seconds: 0.6, act: () => (door.state = 'open') };
    const { creatures, me } = this,
      free = [me, ...creatures.filter(({ hp }) => hp > 0)].every((one) => this.gap(door, one) > 0.6);
    return free ? { text: 'Shut the gate', seconds: 1.2, act: () => (door.state = 'shut') } : this.stops();
  }

  /** A shut gate in its way, else the soldier it is after, else the machine. */
  protected act(creature: Creature, dt: number) {
    const near = this.doors.find((door) => door.state === 'shut' && this.gap(door, creature) < 1.6),
      far = this.far(creature),
      after = creature.hunts || (this.phase === 'done' && far < 80);
    if (near && !(after && far < 1.4)) {
      creature.prey = this.bars.get(near)!;
      this.close(creature, near.gate, dt);
    } else if (after) this.chase(creature, dt);
    else {
      creature.prey = this.heart;
      this.close(creature, this.way.next(creature.x, creature.z) ?? this.stand.core, dt);
    }
  }
  protected safe(): XZ[] {
    return [this.plan.landing];
  }

  /** A wave's creatures, out of sight beyond its gate. */
  private send({ gate }: Door, count: number) {
    const room = standIn.most - this.creatures.filter(({ hp }) => hp > 0).length,
      off = 50 + this.r() * 12;
    if (room > 0) this.group(Math.min(count, room), { x: gate.x + gate.out.x * off, z: gate.z + gate.out.z * off });
  }
  protected run(dt: number) {
    this.clock = Math.max(0, this.clock - dt);
    const [next] = this.waves;
    if (next && !next.called && next.at - rules.warning <= this.t) {
      next.called = true;
      for (const door of next.doors) door.calledAt = this.t;
      this.say('Enemies at the ' + next.doors.map(({ gate }) => gate.name).join(' and the '));
    }
    if (next && next.at <= this.t) {
      this.waves.shift();
      for (const door of next.doors) this.send(door, Math.ceil(next.count / next.doors.length));
    }
    if (this.clock > 0 || this.outcome) return;
    if (this.phase === 'ready') {
      this.phase = 'held';
      this.clock = rules.runs;
    } else if (this.phase === 'held') {
      this.phase = 'done';
      this.exit.state = 'ready';
      this.say('The machine has finished. Get to the way out.');
      this.press(1);
    }
  }
  /** What still comes once the machine has finished: a small wave at one gate after another, for `count` more. */
  private press(count: number) {
    const outer = this.doors.filter(({ gate }) => !gate.inner);
    for (let i = 0; i < count; i++)
      this.waves.push({ at: this.t + 10 + i * 13, doors: [outer[Math.floor(this.r() * 4)]!], count: 6 });
  }
  protected called() {
    this.press(4);
  }
}
