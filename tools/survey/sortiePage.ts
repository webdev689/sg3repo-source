// The mission prototype on the page: where the squad lands, the soldier's controls, and what happened at the end.
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { shown, side } from './chart.ts';
import type { Hands } from './hands.ts';
import { rules } from './hold.ts';
import { heldPlace, planMission } from './holdPlan.ts';
import type { MissionAsk, MissionFrame } from './messages.ts';
import { facing, Ground, landAt, spotsOf, type Job, type Plan, type Spot } from './sortiePlan.ts';

const find = (id: string) => document.getElementById(id)!;
const say = (id: string, words: string) => (find(id).textContent = words);
const show = (id: string, on: boolean) => find(id).toggleAttribute('hidden', !on);
const press = (id: string, act: () => void) => find(id).addEventListener('click', act);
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
  private trail: XZ[] = [];
  private last: MissionFrame | undefined;
  private readonly hands: Hands;
  private readonly calm: boolean;
  private readonly page: {
    field(open: boolean): void;
    charts(): void;
    /** Takes the squad down: `change` comes once the page is covered. */
    down(change: () => void): void;
    where(): string;
  };

  constructor(hands: Hands, calm: boolean, page: SortiePage['page']) {
    this.hands = hands;
    this.calm = calm;
    this.page = page;
    find('sortieSeed').addEventListener('change', () => this.replan());
    press('replan', () => this.another());
    for (const id of ['land', 'again']) press(id, () => this.plan && this.page.down(() => this.land()));
    press('other', () => (this.another(), this.leave()));
    press('leave', () => this.leave());
    press('onward', () => this.resume());
    press('halt', () => this.pause());
    press('chartIt', () => this.page.field(false));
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
  private field = (id: string) => find(id) as HTMLInputElement | HTMLSelectElement;
  private another() {
    this.field('sortieSeed').value = String((Number(this.field('sortieSeed').value) + 1) % 100000);
    this.replan();
  }
  private replan() {
    if (!this.planned) return;
    const { ground, spots } = this.planned,
      seed = Math.max(0, Math.min(99999, Math.floor(Number(this.field('sortieSeed').value)) || 0));
    this.field('sortieSeed').value = String(seed);
    try {
      this.plan = planMission(ground, seed, spots);
    } catch {
      this.plan = undefined;
    }
    this.trail = [];
    this.last = undefined;
    this.told();
    this.page.charts();
  }
  private told() {
    const { plan } = this;
    const orders = plan?.hold
      ? [
          `Set up. The first enemies come after ${minutes(rules.ready)}`,
          `Keep the machine in the middle standing for ${minutes(rules.runs)}`,
          'Then get to the way out, marked X',
        ]
      : (plan?.jobs ?? []).map(
          (job) => `${asks(job)}, ${Math.round(distance(job, plan!.landing))} m from where you arrive`,
        );
    find('jobs').replaceChildren(
      ...orders.map((order) => Object.assign(document.createElement('li'), { textContent: order })),
    );
    const note = plan?.hold ? 'You arrive beside the machine.' : 'Tap inside the circle to choose where you arrive.';
    say('sortieNote', plan ? note : 'This land has no room for a mission.');
    (find('land') as HTMLButtonElement).disabled = !plan || !document.body.classList.contains('ready');
  }
  /** The drawing thread is up, so a mission can be played. */
  ready() {
    document.body.classList.add('ready');
    this.told();
  }
  /** Lands somewhere else, if a press on the map was inside the circle. */
  place(at: XZ) {
    // A hold starts at its machine, and its map shows nothing else to press.
    if (this.plan?.hold) return true;
    if (this.on || !this.plan || distance(at, this.plan.centre) > this.plan.radius) return false;
    this.plan = landAt(this.plan, at);
    this.told();
    return true;
  }

  // During it.

  /** The soldier stands on the ground and has been drawn there. */
  get arrived() {
    return this.on && !!this.last;
  }

  private land() {
    const { plan } = this;
    if (!plan) return;
    this.on = true;
    this.run++;
    this.last = undefined;
    this.trail = [{ ...plan.landing }];
    this.yaw = facing(plan);
    this.pitch = 0;
    this.taps.clear();
    document.body.classList.add('sortie');
    this.page.field(true);
    this.resume();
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
  private leave() {
    this.on = false;
    document.body.classList.remove('sortie');
    document.exitPointerLock();
    show('card', false);
    this.page.field(false);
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
      ...{ run: this.run, seed: plan.seed, landing: plan.landing, dt: over ? 0 : dt },
      ...{ touch: this.touch, steady: this.calm, use: this.touch ? 'Use' : 'E' },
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

  /** The mission on the region's map: its circle, jobs, way out, landing, and where the soldier has been. */
  chart(g: CanvasRenderingContext2D) {
    const { plan, trail, last } = this;
    if (!plan) return;
    const { region } = plan.ground,
      on = (at: XZ) => shown(region, at),
      [cx, cy] = on(plan.centre),
      r = (plan.radius * side) / (2 * region.radius);
    g.save();
    // A hold's walls are its edge.
    if (!plan.hold) {
      g.fillStyle = '#0a1216cc';
      g.beginPath();
      g.rect(0, 0, side, side);
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill('evenodd');
      Object.assign(g, { strokeStyle: '#ffbf65', lineWidth: 3 });
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
    }
    if (trail.length > 1) {
      Object.assign(g, { strokeStyle: '#94dfd3', lineWidth: 3, lineJoin: 'round' });
      g.beginPath();
      for (const at of trail) g.lineTo(...on(at));
      g.stroke();
    }
    const mark = (at: XZ, sign: string, ink: string) => {
      const [x, y] = on(at);
      g.beginPath();
      g.arc(x, y, 14, 0, Math.PI * 2);
      Object.assign(g, { fillStyle: '#0d1518', strokeStyle: ink, lineWidth: 2.5 });
      g.fill();
      g.stroke();
      Object.assign(g, { fillStyle: ink, font: '16px DM', textAlign: 'center', textBaseline: 'middle' });
      g.fillText(sign, x, y + 1);
    };
    for (const extra of plan.extras) mark(extra, '+', '#c4d1d7');
    mark(plan.exit, 'X', '#94dfd3');
    plan.jobs.forEach((job, i) => mark(job, String(i + 1), last?.done[i] === undefined ? '#ffbf65' : '#94dfd3'));
    if (plan.hold) {
      const inks = { open: '#ffbf65', shut: '#94dfd3', broken: '#ff8261' };
      plan.hold.gates.forEach((gate, i) => mark(gate, 'G', inks[last?.hold?.gates[i] ?? 'open']));
      mark(plan.hold.core, 'M', '#f7efdd');
    } else mark(plan.landing, 'L', '#f7efdd');
    if (this.on && last) {
      const [x, y] = on(last);
      g.fillStyle = '#ff8261';
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}
