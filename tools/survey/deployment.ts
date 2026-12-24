// What comes before a mission, aboard the vessel: a planet and a region of it, the briefing, then the squad on its
// four pads, ready for the transmat. The screens lie over the survey, and over a mission as its map.
import { painter } from '../../client/src/platform/portrait/painter.ts';
import { artAt } from '../../client/src/platform/art.ts';
import { fetchPart } from '../../client/src/gpu/conquestAtlas.ts';
import type { Campaign } from '../../client/src/game/conquestTypes.ts';
import { ordnance, ordnanceIcon } from '../../client/src/platform/ordnance.ts';
import type { Shape } from '../../client/src/mission/operations/geography.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { drawStarfarer } from '../../client/src/page/starfarerArt.ts';
import { plainText } from '../../client/src/page/starfarerService.ts';
import { deployStyle } from './deployStyle.ts';
import { briefView, key, planetView, squadView, tabs } from './deployViews.ts';
import { Globe } from './globe.ts';
import { drawHolo, groundAt, projection } from './holo.ts';
import { difficulties } from './skirmish.ts';
import type { SortiePage } from './sortiePage.ts';
import type { Plan } from './sortiePlan.ts';
import { recruits, Squad } from './squad.ts';

type Screen = 'planet' | 'brief' | 'squad';
/** Where a mission is, and in which of a region's two kinds of place. */
export interface Pick {
  world: number;
  seed: number;
  /** The landform of the region's open ground. */
  shape: Shape;
  held: boolean;
}
interface Vessel {
  /** Makes a region's land and plans a mission on it. `planned` is called after. */
  prepare(pick: Pick): void;
  /** Takes the squad down: `change` comes once the page is covered. */
  down(change: () => void): void;
  /** Opens the survey of the land instead. */
  tools(): void;
}
const slotCalls = ['', '', 'supply', 'strike', 'boost'];

export class Deployment {
  /** The screens are up, and take every key. */
  shown = false;
  screen: Screen = 'planet';
  private world = 5;
  private region = 0;
  private held = true;
  private hard = 1;
  /** Why no mission can be played here, where none can. */
  private refused = '';
  /** The region in the picture, as `pick` names it. */
  private seen = '';
  private last = 0;
  /** The land is being made. */
  private making = false;
  private base: { of: Plan['centre']; made: HTMLCanvasElement } | undefined;
  private globe: Globe | undefined;
  private readonly squad = new Squad(recruits());
  private readonly data: Campaign;
  private readonly host = document.getElementById('deploy')!;
  private readonly root: ShadowRoot;
  private readonly panel: HTMLElement;
  private readonly land = document.getElementById('render')!;
  private readonly mission: SortiePage;
  private readonly calm: boolean;
  private readonly vessel: Vessel;
  private readonly art: (text: string) => string;

  private constructor(
    data: Campaign,
    mission: SortiePage,
    calm: boolean,
    vessel: Vessel,
    art: (text: string) => string,
  ) {
    [this.data, this.mission, this.calm, this.vessel, this.art] = [data, mission, calm, vessel, art];
    this.root = this.host.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${art(deployStyle)}</style>
 <section id="pause" class="cmScreen dpScreen" role="region" aria-label="Deployment" tabindex="-1"${calm ? ' data-reduced-motion' : ''}>
 <canvas class="dpChart" aria-hidden="true"></canvas><div data-part="page" style="display:contents"></div></section>`;
    this.panel = this.root.getElementById('pause')!;
    this.panel.addEventListener('click', ({ target }) => {
      const made = (target as Element).closest<HTMLElement>('[data-do]');
      if (made) this.act(made.dataset['do']!);
    });
    this.listen();
    const chart = this.root.querySelector<HTMLCanvasElement>('.dpChart')!;
    const lost = (why: unknown) => {
      // The lists pick as well as the planet does.
      console.warn(why);
      this.globe = undefined;
      chart.hidden = true;
    };
    void Globe.start(chart, data, lost).then((globe) => {
      this.globe = globe;
      this.turn();
    }, lost);
  }
  static async start(mission: SortiePage, calm: boolean, vessel: Vessel, art: (text: string) => string) {
    const data = (await (await fetchPart('mission/keel/chart-scenario')).json()) as Campaign;
    return new Deployment(data, mission, calm, vessel, art);
  }

  get pick(): Pick {
    const { seed, shape } = landing(this.body.regions[this.region]!.id)!;
    return { world: this.world, seed, shape, held: this.held };
  }
  /** The world and the region, as a mission's own cards name them. */
  get where() {
    return `${this.body.name} / ${this.body.regions[this.region]!.name}`;
  }
  /** The call sign of the soldier on the player's own pad. */
  get who() {
    return this.squad.people[this.squad.pads[0]!]!.call;
  }
  /** Seconds the way out takes to arrive. */
  get arrival() {
    return difficulties[this.hard]![1];
  }
  /** The planets with ground, by their places in `provinces`: the chart's systems in turn, and each one's in turn. */
  private get order(): number[][] {
    const { systems, worlds } = this.data;
    return systems.map(({ id }) =>
      worlds
        .filter(({ system }) => system === id)
        .map((world) => provinces.findIndex((province) => province.id === world.id))
        .filter((world) => world >= 0),
    );
  }
  private get body() {
    const { id } = provinces[this.world]!;
    return this.data.worlds.find((world) => world.id === id)!;
  }

  // What the page tells it.

  open(screen: Screen) {
    this.shown = true;
    this.host.hidden = false;
    this.show(screen);
  }
  hide() {
    this.shown = false;
    this.host.hidden = true;
    this.place();
  }
  set inert(on: boolean) {
    this.host.inert = on;
  }
  /** The land in the picture is this one's now. */
  pictured(pick: Pick) {
    const seen = JSON.stringify(pick);
    if (seen === this.seen) return;
    this.seen = seen;
    if (this.shown && this.screen === 'planet') this.draw();
  }
  /** A mission has been planned, or could not be. */
  planned() {
    this.making = false;
    if (this.shown) this.draw();
  }
  refuse(why: string) {
    this.refused = why;
    this.squad.ready(false);
    if (this.shown) this.draw();
  }
  /** Moves the planet and the count on to `now`, in milliseconds. */
  frame(now: number) {
    const dt = Math.max(0, Math.min(0.25, (now - this.last) / 1000));
    this.last = now;
    // The planet holds still under the transmat's scan.
    if (!this.shown || this.host.inert) return;
    const sky = this.root.querySelector('.dpSky')?.getBoundingClientRect(),
      foot = this.root.querySelector('.dpHard')?.getBoundingClientRect();
    const box = sky && { x: sky.x, y: sky.y, w: sky.width, h: Math.max(120, sky.height - foot!.height) };
    this.globe?.frame(now, box, this.calm);
    const { squad } = this,
      left = Math.ceil(squad.clock ?? 0);
    if (squad.step(dt))
      this.vessel.down(() => {
        this.hide();
        this.mission.land();
      });
    else if (left !== Math.ceil(squad.clock ?? 0)) this.say();
  }

  // What the player does.

  private listen() {
    addEventListener('keydown', (event) => {
      const name = event.key.toLowerCase();
      if (event.ctrlKey || event.altKey || event.metaKey || this.host.inert) return;
      if (!this.shown) {
        if (name === 'm' && this.mission.on && !event.repeat) this.map();
        return;
      }
      const act = this.keyed(name);
      if (!act || (event.repeat && !name.startsWith('arrow'))) return;
      event.preventDefault();
      this.act(act);
    });
    let hand: { id: number; x: number; y: number; far: boolean } | undefined;
    const { panel } = this,
      sky = (event: Event) => {
        const target = event.target as Element;
        return target.closest('button') ? null : target.closest<HTMLElement>('.dpSky');
      };
    panel.addEventListener('pointerdown', (event) => {
      const over = sky(event);
      if (!over) return;
      over.setPointerCapture(event.pointerId);
      hand = { id: event.pointerId, x: event.clientX, y: event.clientY, far: false };
    });
    panel.addEventListener('pointermove', (event) => {
      const over = sky(event),
        { clientX: x, clientY: y } = event;
      this.globe?.hover(over && !hand ? x : -1, y);
      if (hand?.id !== event.pointerId || !over) return;
      if (!hand.far && Math.hypot(x - hand.x, y - hand.y) < 5) return;
      const { width: w, height: h } = over.getBoundingClientRect();
      this.globe?.turn(x - hand.x, y - hand.y, { x: 0, y: 0, w, h });
      hand = { id: hand.id, x, y, far: true };
    });
    panel.addEventListener('pointerup', (event) => {
      const site = hand && !hand.far ? (this.globe?.pick(event.clientX, event.clientY) ?? -1) : -1;
      hand = undefined;
      if (site >= 0) this.act(`region:${site}`);
    });
    panel.addEventListener('pointercancel', () => (hand = undefined));
    panel.addEventListener('wheel', (event) => sky(event) && this.globe?.zoom(Math.exp(-event.deltaY * 0.001)), {
      passive: true,
    });
    panel.addEventListener('click', (event) => {
      const holo = event.target as HTMLElement;
      if (holo.id !== 'holo' || !this.mission.plan) return;
      const box = holo.getBoundingClientRect(),
        at = groundAt(
          this.mission.plan,
          (event.clientX - box.left) / box.width,
          (event.clientY - box.top) / box.height,
        );
      if (this.mission.place(at)) this.draw();
    });
  }
  /** What a key does on the screen that is up. */
  private keyed(name: string): string {
    const { screen, root } = this,
      on = root.activeElement;
    if (name === 'escape') return this.mission.on ? 'paused' : 'back';
    if (name === 'm') return this.mission.on ? 'next' : '';
    if (name === 'q' || name === 'e') return `step:${name === 'q' ? -1 : 1}`;
    // A button that is focused answers Enter itself.
    if (name === 'enter') return on instanceof HTMLButtonElement ? '' : 'next';
    const way = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[name];
    if (!way) return '';
    const [x, y] = way as [number, number];
    if (screen === 'planet') return x ? `hard:${x}` : `region:${this.region + y}`;
    return screen === 'brief' && on?.id === 'holo' ? `move:${x}:${y}` : '';
  }
  private act(name: string): void {
    const [what = '', first = '0', second = '0'] = name.split(':'),
      [a, b] = [Number(first), Number(second)],
      { squad, screen, mission } = this;
    const by = b < 0 ? -1 : 1;
    switch (what) {
      case 'system':
        this.choose(this.order[a]![0]!, 0);
        break;
      case 'world':
        this.choose(a, 0);
        break;
      case 'region':
        if (this.body.regions[a]) this.choose(this.world, a);
        break;
      case 'held':
        this.held = !!a;
        break;
      case 'hard':
        this.hard = Math.max(0, Math.min(difficulties.length - 1, this.hard + a));
        break;
      case 'step': {
        if (mission.on || squad.clock !== undefined) return;
        if (screen === 'planet') {
          const all = this.order.flat();
          this.choose(all.at((all.indexOf(this.world) + a) % all.length)!, 0);
        } else return this.show(a < 0 ? 'brief' : 'squad');
        break;
      }
      case 'tab':
        return this.show(a ? 'squad' : 'brief');
      case 'another':
        mission.another();
        break;
      case 'move':
        this.move(a, b);
        break;
      case 'fill':
        squad.fill(a);
        break;
      case 'turn':
        squad.turn(a, by);
        break;
      case 'ready':
        squad.ready(squad.clock === undefined && this.can);
        break;
      case 'tools':
        this.hide();
        return this.vessel.tools();
      case 'paused':
        return this.hide();
      case 'back':
        if (squad.clock !== undefined) squad.ready(false);
        else if (screen === 'planet') return;
        else return this.show(screen === 'squad' ? 'brief' : 'planet');
        break;
      case 'next':
        if (mission.on) {
          this.hide();
          return mission.back();
        }
        if (screen === 'squad') return this.act('ready');
        return this.show(screen === 'planet' ? 'brief' : 'squad');
    }
    this.draw();
  }
  private choose(world: number, region: number) {
    [this.world, this.region] = [world, region];
    this.turn();
  }
  private turn() {
    this.globe?.show(provinces[this.world]!.id, this.region);
  }
  /** Moves where the squad arrives by a key, past any ground that will not do. */
  private move(x: number, y: number) {
    const from = this.mission.plan?.landing;
    if (!from) return;
    for (let far = 24; far <= 240; far += 24) {
      this.mission.place({ x: from.x + x * far, z: from.z + y * far });
      const to = this.mission.plan!.landing;
      if ((to.x - from.x) * x + (to.z - from.z) * y > 8) return;
    }
    this.mission.place(from);
  }
  /** The mission's map, while it waits. */
  map() {
    this.mission.pause();
    this.open('brief');
  }
  private get can() {
    return !this.refused && !this.making && !!this.mission.plan;
  }

  // What it looks like.

  private show(screen: Screen) {
    const from = this.screen;
    this.screen = screen;
    this.squad.ready(false);
    if (screen === 'planet') this.turn();
    if (screen === 'brief' && !this.mission.on && from !== 'squad') {
      this.making = true;
      this.vessel.prepare(this.pick);
    }
    this.draw(true);
    this.panel.focus();
  }
  /** The land's own picture hangs in the planet's card, and in the field the rest of the time. */
  private place() {
    const to = this.shown && this.screen === 'planet' ? this.host : document.getElementById('field')!;
    this.land.slot = 'land';
    if (this.land.parentElement !== to) to.prepend(this.land);
  }
  private get waiting() {
    if (this.making) return 'Preparing the land';
    return this.mission.plan ? '' : 'This land has no room for a mission';
  }
  private draw(fresh = false) {
    const { screen, squad, mission, panel, root, body } = this,
      page = panel.querySelector('[data-part=page]')!,
      focus = (root.activeElement as HTMLElement | null)?.dataset['do'] ?? root.activeElement?.id,
      scrolls = [...panel.querySelectorAll('.dpBody,.dpBody>article')].map(({ scrollTop }) => scrollTop),
      set = squad.clock !== undefined,
      going = mission.on;
    panel.dataset['screen'] = screen;
    const nav =
      screen === 'planet'
        ? tabs(
            this.data.systems.map(({ name }) => name),
            this.order.findIndex((worlds) => worlds.includes(this.world)),
            'system',
            'Star system',
          )
        : tabs(going ? ['Map'] : ['Briefing', 'Squad'], screen === 'squad' ? 1 : 0, 'tab', 'Deployment', set);
    const inner =
      screen === 'planet'
        ? planetView({
            world: body,
            system: this.data.systems.find(({ id }) => id === body.system)?.name ?? body.system,
            planets: this.order
              .find((worlds) => worlds.includes(this.world))!
              .map((world) => ({ world, name: provinces[world]!.name, on: world === this.world })),
            terrain: provinces[this.world]!.terrain,
            names: body.regions.map(({ name }) => name),
            region: this.region,
            held: this.held,
            hard: this.hard,
            waiting: this.refused ? 'No 3D here' : this.seen === JSON.stringify(this.pick) ? '' : 'Surveying the land',
          })
        : screen === 'brief'
          ? briefView({
              ...{
                terrain: provinces[this.world]!.terrain,
                held: this.held,
                hard: this.hard,
                going,
                seed: mission.seed,
              },
              storm: provinces[this.world]!.storm,
              todo: this.making ? [] : mission.todo,
              waiting: this.waiting,
            })
          : squadView(squad, this.can);
    const next = going
      ? 'Back to the mission'
      : { planet: 'Briefing', brief: 'Squad', squad: set ? 'Cancel' : 'Ready up' }[screen];
    const leave =
      screen === 'planet'
        ? '<button type="button" id="cmBack" class="dpTools" data-do="tools">Survey tools</button>'
        : `<button type="button" id="cmBack" data-do="${going ? 'paused' : 'back'}">Back${key('Esc')}</button>`;
    const hints = {
      planet: [
        ['↑ ↓', 'Region'],
        ['← →', 'Difficulty'],
      ],
      brief: [],
      squad: [],
    }[screen]
      .map(([name, what]) => `<div class="cmKeys" aria-hidden="true">${key(name!)}${what!}</div>`)
      .join('');
    const off = screen === 'squad' && !this.can ? ' disabled' : '';
    page.innerHTML = this
      .art(`<header><img src="${artAt('pause/logo')}" alt="Stargrim"><h1 class="pPaused">Deployment</h1>
 <span class="dpWhere">${screen === 'planet' ? '' : plainText(`${this.where} / ${difficulties[this.hard]![0]}`)}</span>${leave}</header>
 <nav>${nav}</nav><div class="dpBody dp${screen[0]!.toUpperCase()}${screen.slice(1)}${fresh ? ' dpFresh' : ''}">${inner}</div>
 <footer><p id="cmSaid" role="status"></p>${hints}<button type="button" id="cmPlay" data-do="next"${off}>${next}${key('Enter')}</button></footer>`);
    if (!fresh)
      panel.querySelectorAll('.dpBody,.dpBody>article').forEach((made, i) => (made.scrollTop = scrolls[i] ?? 0));
    this.place();
    this.say();
    const bar = page.querySelector('nav')!,
      tab = bar.querySelector<HTMLElement>('[aria-selected=true]');
    if (tab) bar.scrollLeft = tab.offsetLeft + (tab.offsetWidth - bar.clientWidth) / 2;
    this.paint();
    if (!focus) return;
    const again =
      root.getElementById(focus) ?? panel.querySelector<HTMLElement>(`[data-do="${CSS.escape(focus)}"]:enabled`);
    (again ?? panel).focus();
  }
  /** The line at the foot: the count, or what to know on this screen. */
  private say() {
    const { squad, screen, mission } = this,
      said = this.root.getElementById('cmSaid')!,
      counting = squad.clock !== undefined;
    said.classList.toggle('dpCount', counting);
    said.toggleAttribute('data-refused', !!this.refused);
    said.textContent = counting
      ? `Transmat in ${Math.ceil(squad.clock!)}`
      : this.refused ||
        {
          planet: 'Turn the planet, or tap a region on it',
          brief: mission.on
            ? 'The mission waits'
            : this.waiting || (this.held ? '' : 'Tap inside the circle to choose where you arrive'),
          squad: 'Only you go down for now, and support cannot be called in yet',
        }[screen];
  }
  /** Fills in the canvases the markup has left. */
  private paint() {
    const { root, mission } = this,
      { plan } = mission,
      holo = root.querySelector<HTMLCanvasElement>('#holo');
    if (holo && plan && !this.making) {
      if (this.base?.of !== plan.centre) this.base = { of: plan.centre, made: projection(plan) };
      drawHolo(holo.getContext('2d')!, plan, this.base.made, mission.trail, mission.last);
    }
    for (const made of root.querySelectorAll<HTMLCanvasElement>('[data-star]'))
      void drawStarfarer(made, this.squad.people[Number(made.dataset['star'])]!, 'body');
    for (const made of root.querySelectorAll<HTMLCanvasElement>('[data-call]')) {
      const g = made.getContext('2d')!,
        slot = Number(made.dataset['call']);
      const rect = (x: number, y: number, w: number, h: number, ink: string) => {
        g.fillStyle = ink;
        g.fillRect(x, y, w, h);
      };
      const { id, tint } = ordnance.find((piece) => piece.id === slotCalls[slot])!;
      ordnanceIcon(painter({ rect, icon: () => undefined }, { glyphs: {} }), id, 0, 1, tint);
    }
  }
}
