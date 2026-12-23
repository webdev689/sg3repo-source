// The mission prototype on the page: where the squad lands, the soldier's controls, and what happened at the end.
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { find, press, say, show } from './dom.ts';
import type { Hands } from './hands.ts';
import { rules } from './hold.ts';
import { heldPlace } from '../../client/src/mission/operations/holdPlan.ts';
import { planMission } from './holdPlan.ts';
import type { MissionAsk, MissionFrame } from './messages.ts';
import { facing, Ground, landAt, spotsOf, type Job, type Plan, type Spot } from './sortiePlan.ts';

const minutes = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const asks = ({ kind, name, to }: Job) =>
  kind === 'machine'
    ? `Run the machine: ${name}`
    : kind === 'nest'
      ? `Clear the nest: ${name}`
      : `Carry the cell: ${name} to ${to!.name}`;

const held = ({ left, gates }: NonNullable<MissionFrame['hold']>): [string, string][] => [
  ['Machine left', `${Math.ceil(left * 100)}%`],
  ['Gates broken', String(gates.filter((state) => state === 'broken').length)],
];
const endings = {
  out: ['Extraction confirmed', 'Every job done.', 'The machine finished, and you got out.'],
  left: ['Extraction failed', 'The circle was empty when it closed.', 'The circle was empty when it closed.'],
  lost: ['Objective failed', '', 'The machine was destroyed before it finished.'],
} as const;

export class SortiePage {
  /** A mission is being played: the field is the soldier's, and the survey's own controls are away. */
  on = false;
  /** The plan the map shows, or none where the region has no room for one. */
  plan: Plan | undefined;
  private planned: { ground: Ground; spots: Spot[] } | undefined;
  private run = 0;
  private yaw = 0;
  private pitch = 0;
  private paused = false;
  private touch = false;
  private fire = false;
  private aim = false;
  private readonly keys = new Set<string>();
  /** Presses since the last frame, so none is lost to a slow one. */
  private readonly taps = new Set<string>();
  /** Where the soldier has been, and how the mission stands. */
  trail: XZ[] = [];
  last: MissionFrame | undefined;
  /** The mission's own number: the same one on the same land is the same mission. */
  seed = 1;
  private wait = 0;
  private readonly hands: Hands;
  private readonly calm: boolean;
  private readonly page: {
    /** Opens the field. */
    field(): void;
    /** A plan has been made, or could not be. */
    planned(): void;
    /** Takes the squad down: `change` comes once the page is covered. */
    down(change: () => void): void;
    where(): string;
    /** The call sign of the soldier the player goes down as. */
    who(): string;
    /** Seconds the way out takes to arrive. */
    arrival(): number;
    map(): void;
    /** The mission is over, and the squad is back aboard: for another one, or not. */
    left(next: boolean): void;
  };

  constructor(hands: Hands, calm: boolean, page: SortiePage['page']) {
    this.hands = hands;
    this.calm = calm;
    this.page = page;
    press('again', () => this.page.down(() => this.land()));
    press('other', () => (this.another(), this.leave(true)));
    press('leave', () => this.leave(false));
    press('onward', () => this.resume());
    press('halt', () => this.pause());
    press('chartIt', () => this.page.map());
    this.look(find('hud'));
    for (const button of document.querySelectorAll<HTMLElement>('#fists [data-key]')) {
      const key = button.dataset['key']!;
      button.addEventListener('pointerdown', () => (this.keys.add(key), this.taps.add(key)));
      for (const end of ['pointerup', 'pointercancel', 'pointerleave'])
        button.addEventListener(end, () => this.keys.delete(key));
    }
    addEventListener('keydown', ({ key, repeat }) => {
      if (!this.on || repeat) return;
      if (key.toLowerCase() === 'm') document.exitPointerLock();
      this.keys.add(key.toLowerCase());
      this.taps.add(key.toLowerCase());
    });
    addEventListener('keyup', ({ key }) => this.keys.delete(key.toLowerCase()));
    addEventListener('blur', () => this.let());
    document.addEventListener('pointerlockchange', () => {
      if (this.on && !document.pointerLockElement && !this.last?.outcome) this.pause();
    });
  }
  private let() {
    this.keys.clear();
    this.fire = this.aim = false;
  }
  /** The mouse steers while the page holds it. A finger, or a page that may not hold it, drags. */
  private look(hud: HTMLElement) {
    let drag: { id: number; x: number; y: number; far: boolean } | undefined;
    const turn = (dx: number, dy: number, by: number) => {
      const slow = this.aim ? 0.6 : 1;
      this.yaw += dx * by * slow;
      this.pitch = Math.max(-1.3, Math.min(1.2, this.pitch - dy * by * slow));
    };
    hud.addEventListener('contextmenu', (event) => event.preventDefault());
    hud.addEventListener('pointerdown', (event) => {
      this.touch = event.pointerType === 'touch';
      document.body.classList.toggle('fingers', this.touch);
      if (document.pointerLockElement) {
        if (event.button === 0) {
          this.fire = true;
          this.taps.add('fire');
        }
        if (event.button === 2) this.aim = true;
        return;
      }
      hud.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, far: false };
    });
    hud.addEventListener('pointermove', (event) => {
      if (document.pointerLockElement) return turn(event.movementX, event.movementY, 0.0022);
      if (drag?.id !== event.pointerId) return;
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      if (!drag.far && Math.hypot(dx, dy) < 4) return;
      turn(dx, dy, 0.0052);
      drag = { id: drag.id, x: event.clientX, y: event.clientY, far: true };
    });
    hud.addEventListener('pointerup', (event) => {
      if (event.button === 0) this.fire = false;
      if (event.button === 2) this.aim = false;
      // A click that did not drag is a shot, where the mouse could not be held.
      if (drag?.id === event.pointerId && !drag.far && !this.touch) this.taps.add('fire');
      drag = undefined;
    });
  }

  // Before it.

  /** Takes a new region. */
  survey(region: Region) {
    const ground = new Ground(region);
    this.planned = { ground, spots: heldPlace(region) ? [] : spotsOf(ground) };
    this.replan();
  }
  /** Another mission on the same land. */
  another() {
    this.seed = (this.seed + 1) % 100000;
    this.replan();
  }
  private replan() {
    if (!this.planned) return;
    const { ground, spots } = this.planned;
    try {
      this.plan = planMission(ground, this.seed, spots);
    } catch {
      this.plan = undefined;
    }
    this.trail = [];
    this.last = undefined;
    this.page.planned();
  }
  /** What there is to do, and whether each is done. */
  get todo(): { words: string; done: boolean }[] {
    const { plan, last } = this;
    if (!plan) return [];
    if (plan.hold)
      return [
        `Set up. The first enemies come after ${minutes(rules.ready)}`,
        `Keep the machine in the middle standing for ${minutes(rules.runs)}`,
        'Then get to the way out, marked X',
      ].map((words) => ({ words, done: false }));
    return plan.jobs.map((job, i) => ({
      words: `${asks(job)}, ${Math.round(distance(job, plan.landing))} m from where you arrive`,
      done: last?.done[i] !== undefined,
    }));
  }
  /** Lands somewhere else, if the point is inside an open mission's circle. */
  place(at: XZ) {
    // A hold starts at its machine.
    if (this.on || !this.plan || this.plan.hold || distance(at, this.plan.centre) > this.plan.radius) return false;
    this.plan = landAt(this.plan, at);
    return true;
  }

  // During it.

  /** The soldier stands on the ground and has been drawn there. */
  get arrived() {
    return this.on && !!this.last;
  }

  land() {
    const { plan } = this;
    if (!plan) return;
    this.on = true;
    this.wait = this.page.arrival();
    this.run++;
    this.last = undefined;
    this.trail = [{ ...plan.landing }];
    this.yaw = facing(plan);
    this.pitch = 0;
    this.taps.clear();
    document.body.classList.add('sortie');
    this.page.field();
    this.resume();
  }
  /** Back from the map. */
  back() {
    if (!this.last?.outcome) this.resume();
  }
  private resume() {
    this.paused = false;
    this.let();
    show('card', false);
    // Refused in a framed page, and unheard of on a phone: a drag steers there.
    this.touch = matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('fingers', this.touch);
    if (!this.touch) void Promise.resolve(find('hud').requestPointerLock()).catch(() => undefined);
  }
  pause() {
    if (!this.on || this.last?.outcome) return;
    this.paused = true;
    this.card('Paused', 'Click Continue to go on.', true);
  }
  private leave(next: boolean) {
    this.on = false;
    document.body.classList.remove('sortie');
    document.exitPointerLock();
    show('card', false);
    this.page.left(next);
  }
  private card(title: string, note: string, going: boolean) {
    const { last, plan } = this;
    say('cardSub', `${going ? 'Deployment' : 'Mission report'} / ${this.page.where()}`);
    say('cardTitle', title);
    find('card').dataset['end'] = going ? '' : (last?.outcome ?? '');
    say('cardNote', note);
    const facts: [string, string][] = last
      ? [
          ['Time', minutes(last.t)],
          ['Ground covered', `${Math.round(last.ran)} m`],
          ['Kills', String(last.kills)],
          ['Times down', String(last.downs)],
          ...plan!.jobs.map((job, i): [string, string] => [
            asks(job),
            last.done[i] === undefined ? 'Not done' : minutes(last.done[i]),
          ]),
          ...(last.hold ? held(last.hold) : []),
        ]
      : [];
    find('facts').replaceChildren(
      ...facts.flatMap(([name, value]) => {
        const [term, fact] = [document.createElement('dt'), document.createElement('dd')];
        [term.textContent, fact.textContent] = [name, value];
        return [term, fact];
      }),
    );
    show('onward', going);
    show('again', !going);
    show('other', !going);
    show('card', true);
    find(going ? 'onward' : 'again').focus();
  }
  /** What the soldier does in this frame. */
  ask(dt: number): MissionAsk | undefined {
    const { plan, keys, taps } = this;
    if (!this.on || !plan) return undefined;
    const scale = Math.min(2, devicePixelRatio || 1),
      over = this.paused || !!this.last?.outcome;
    const held = (key: string) => {
      const tapped = taps.delete(key);
      return tapped || keys.has(key);
    };
    return {
      ...{ run: this.run, seed: plan.seed, landing: plan.landing, arrival: this.wait, dt: over ? 0 : dt },
      ...{ touch: this.touch, steady: this.calm, use: this.touch ? 'Use' : 'E', who: this.page.who() },
      hud: [Math.round(innerWidth * scale), Math.round(innerHeight * scale)],
      input: {
        ...this.hands.steps(),
        ...{ yaw: this.yaw, pitch: this.pitch, aim: this.aim, use: held('e') },
        ...{ run: this.hands.steps().run || (this.touch && this.hands.steps().ahead > 0.92) },
        fire: this.fire || held('fire') || held(' '),
        ...{ reload: held('r'), patch: taps.delete('f') },
      },
    };
  }
  framed(frame: MissionFrame) {
    // The last of a mission already left.
    if (frame.run !== this.run) return;
    this.last = frame;
    const end = this.trail.at(-1);
    if (!end || distance(end, frame) > 6) this.trail.push({ x: frame.x, z: frame.z });
    if (!frame.outcome || !find('card').hidden) return;
    document.exitPointerLock();
    const [title, jobs, hold] = endings[frame.outcome];
    this.card(title, frame.hold ? hold : jobs, false);
  }
}
