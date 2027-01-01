import type { View } from '../platform/messages.ts';
import type { InputEvent } from '../platform/input.ts';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import type { Campaign, ChartState, Landing, Topology, UnionOrders } from './conquestTypes.ts';
import { ChartPaint, type Atlas } from './conquestPaint.ts';
import { ChartFlight, screenBounds } from './conquestFlight.ts';
import { ChartMotion, overlay } from './conquestMotion.ts';
import { ChartPointer } from './conquestPointer.ts';
import { Navigation, initial } from './conquestInput.ts';
import { drawHud, layout, plot } from './conquestHud.ts';
import { projection, dismiss, type Annotation } from './conquestDisplay.ts';
import { drawTable } from './conquestTable.ts';
import { drawOrbit } from './conquestOrbit.ts';
import { heading, kit } from './conquestSurface.ts';
import { emitter, projectionRim } from './conquestLight.ts';
import { drawFleets } from './conquestFleets.ts';
import { drawCouncil } from './conquestCouncil.ts';
import { drawMenus } from './conquestMenus.ts';
import { barred, type Theater } from './conquestWar.ts';
import { transfers, depthLights } from './conquestActivity.ts';

function viewport(size: View) {
  const [top, right, bottom, left] = size.safe ?? [0, 0, 0, 0];
  return { width: size.width / size.ratio - left - right, height: size.height / size.ratio - top - bottom, top, left };
}

// The same chart lights the glass and projects above it.
// The mission owns movement, profile and orbit throughout inspection.
export class Conquest {
  private departure: Annotation | undefined;
  private annotation: Annotation | undefined;
  private cursor = new ChartPointer();
  private motion = new ChartMotion();
  private flight = new ChartFlight();
  private readonly navigation: Navigation;
  private readonly paint: ChartPaint;
  private readonly pass: ConquestPass;
  private last: number | null = null;
  private glassTime = -Infinity;
  private glassPlanet = '';
  private projecting = false;
  private steady = false;
  private previous: View | null = null;

  constructor(data: Campaign, topology: Topology, atlas: Atlas, pass: ConquestPass) {
    this.navigation = new Navigation(initial(data, topology));
    this.paint = new ChartPaint(atlas, data);
    this.pass = pass;
  }

  get signalState() {
    return this.navigation.state;
  }

  /** The landing site of the mission locked in. */
  get landing() {
    return this.navigation.state.landing;
  }

  /** A mission is locked in there, or none is any more: changed, or gone down to. */
  settle(site?: Landing) {
    const { state } = this.navigation;
    if (site) state.landing = site;
    else delete state.landing;
  }

  /** The site the player has just asked to plan a mission at, once. */
  asked(): Landing | undefined {
    const { state } = this.navigation,
      { plan } = state;
    delete state.plan;
    return plan;
  }

  /** Whose map it is: a Union's frigate with its orders, or none for the vessel's. */
  union(orders?: UnionOrders) {
    const { state } = this.navigation;
    if (orders) state.union = orders;
    else delete state.union;
  }

  /** The planet the chart was closed to warp to. */
  get course() {
    return this.navigation.state.course;
  }

  /** What is known of the war, or null for no report, and the mission whoever leads the player has chosen. One locked
   *  in where the front has closed is given up. Only an invalidated landing interrupts the pilot.
   *  Campaign reports go to mail. */
  tell(theater: Theater | null, chosen: ChartState['chosen'] = null): readonly string[] {
    const { state } = this.navigation,
      previous = state.theater,
      was = previous?.war;
    [state.theater, state.chosen] = [theater, chosen];
    if (was !== theater?.war) {
      state.changes = transfers(previous, theater, state.time, state.changes);
      this.glassTime = -Infinity;
    }
    if (!theater) {
      this.navigation.reportLost();
      return [];
    }
    const { landing } = state,
      lost =
        landing && barred(theater, landing.at)
          ? [`You can no longer land at ${landing.site}. Plan another mission.`]
          : [];
    if (lost.length) delete state.landing;
    return lost;
  }

  private locate(planet: string) {
    const { state } = this.navigation;
    const id = planet.trim().toLowerCase();
    state.at = state.data.worlds.find((body) => body.id === id) ?? null;
    // The mission locked in is the vessel's, wherever a frigate takes the commander.
    if (!state.union && !state.at?.regions.some((region) => region.id === state.landing?.at)) delete state.landing;
  }

  open(planet: string, guest = false) {
    this.locate(planet);
    this.navigation.state.guest = guest;
    this.cursor = new ChartPointer();
    this.motion = new ChartMotion();
    this.flight = new ChartFlight();
    this.navigation.resume();
    this.last = null;
    this.previous = null;
    this.departure = this.annotation = undefined;
    this.glassTime = -Infinity;
  }

  step(now: number, size: View, input: readonly InputEvent[], reduced: boolean): boolean {
    const delta = this.last === null ? 0 : Math.min(0.25, Math.max(0, (now - this.last) * 0.001));
    this.last = now;
    const { navigation, paint } = this;
    const { width, height, top, left } = viewport(size);
    const events = this.cursor.read(input);
    if (events.length) {
      // A first click may arrive before paint, or in the same frame as a resize.
      const last = this.previous;
      if (
        !last ||
        last.width !== size.width ||
        last.height !== size.height ||
        last.ratio !== size.ratio ||
        last.safe !== size.safe
      )
        this.compose(size, reduced);
      navigation.input(
        events.map((event) => (event.kind === 'move' ? { ...event, x: event.x - left, y: event.y - top } : event)),
        (x, y) => paint.pick(x, y),
        width,
        height,
        () => this.compose(size, reduced),
      );
    }
    navigation.step(delta, reduced);
    return navigation.closed;
  }

  private compose(size: View, reduced: boolean, present = false) {
    this.previous = size;
    const { navigation, paint } = this;
    const { width, height } = viewport(size);
    navigation.state.steady = reduced;
    const state = this.motion.view(navigation.state, reduced, width, height, present);
    // Rebuilding hit targets between input events must never start an animation.
    const sweep = present && this.motion.frame(state, width, height, reduced);
    const flight = this.flight.frame(state, width, height, reduced, present);
    paint.begin(size, { x: 0, y: 0, w: width, h: height }, state.yaw, true, state.level, flight?.sky);
    depthLights(paint, state, width, height, flight?.sky);
    const sound = (focus: ReturnType<typeof drawTable>) => {
      if (present && focus && !state.cinematic && !state.course)
        state.signals?.focus(state.world.id, ((focus.x + focus.w * 0.5) * 2) / width - 1);
    };
    const fieldOf = (view: ChartState) => {
      const field = plot(view, width, height);
      return view.level < 2 ? drawTable(paint, view, field) : drawOrbit(paint, view, field);
    };
    if (flight) {
      const live = flight.layers[flight.layers.length - 1]!;
      let focus: ReturnType<typeof drawTable>;
      for (const { view, lens } of flight.layers) {
        if (lens.opacity < 0.002 && (lens.globe?.opacity ?? 0) < 0.002) continue;
        paint.clip(plot(view, width, height));
        const bounds = paint.plane(lens, () => fieldOf(view));
        if (lens === live.lens) focus = screenBounds(bounds, lens);
      }
      paint.clip(null);
      const departure = flight.progress === 0 ? this.annotation : this.departure;
      sound(focus);
      const exposure = live.view.framing ? Math.min(1, flight.progress * 1.25) : live.lens.opacity;
      const visible = projection(paint, state, width, height, focus, exposure, flight.progress, departure);
      if (present) {
        this.departure = departure;
        this.annotation = visible;
      }
      navigation.briefPage = height;
      navigation.scrollMax = 0;
      return;
    }
    const chart = (view: ChartState) => {
      const report = view.modal === 'fleets' ? drawFleets : view.modal === 'council' ? drawCouncil : null;
      const { stage, brief } = layout(width, height, !!report);
      if (report) {
        report(paint, view, width, height, stage, brief);
        return { limit: 0, page: navigation.briefPage };
      }
      paint.clip(plot(view, width, height));
      const focus = fieldOf(view);
      paint.clip(null);
      if (overlay(view) || view.details) {
        dismiss(paint, view, width, stage.y);
        if (!view.modal) return drawHud(paint, view, width, height);
        return { limit: drawMenus(paint, view, width, height), page: Math.max(1, brief.h - 165) };
      }
      if (view === state) sound(focus);
      const annotation = projection(paint, view, width, height, focus);
      if (present && view === state) this.annotation = annotation;
      return { limit: 0, page: height };
    };
    const brief = sweep ? paint.band(...sweep.current, true, () => chart(state)) : chart(state);
    navigation.briefPage = brief.page;
    navigation.scrollMax = brief.limit;
    navigation.state.scroll = Math.min(navigation.state.scroll, navigation.scrollMax);
    if (sweep) {
      const { old, previous } = sweep;
      paint.band(...previous, false, () => chart(old));
      // Only the optional report uses the lit scan edge.
      const { edge } = sweep;
      if (edge > 1 && edge < height - 1) {
        const left = (overlay(state) || overlay(old)) && old.level === state.level ? layout(width, height).brief.x : 0;
        paint.gradient(left, edge - 7, width - left, 7, kit.ice + '00', kit.ice + '3d');
        paint.rect(left, edge, width - left, 1, kit.ice + 'bc');
        paint.gradient(left, edge + 1, width - left, 5, kit.hard + '88', kit.hard + '00');
      }
    }
  }

  draw(target: GPUTexture, size: View, reduced: boolean, writes?: GPURenderPassTimestampWrites, aboveBridge = false) {
    this.compose(size, reduced, true);
    const { width, height } = viewport(size);
    this.paint.clip(null);
    projectionRim(this.paint, width, height);
    this.paint.submit(this.pass, target, writes, aboveBridge);
  }

  glass(target: GPUTexture, planet: string, now: number, reduced: boolean, projecting = false) {
    if (
      projecting === this.projecting &&
      planet === this.glassPlanet &&
      reduced === this.steady &&
      this.glassTime !== -Infinity &&
      (projecting || reduced || (now >= this.glassTime && now - this.glassTime < 160))
    )
      return;
    this.previous = null;
    this.projecting = projecting;
    this.glassTime = now;
    this.glassPlanet = planet;
    this.steady = reduced;
    this.locate(planet);
    const state = { ...this.navigation.state, time: reduced ? 2.25 : now * 0.001 };
    const paint = this.paint;
    const box = { x: 0, y: 0, w: 768, h: 480 };
    paint.begin({ width: 768, height: 480, ratio: 1 }, box, state.time * 1.5, !projecting);
    if (projecting) {
      emitter(paint);
      paint.submit(this.pass, target);
      return;
    }
    drawTable(
      paint,
      {
        ...state,
        world: state.at ?? state.world,
        steady: reduced,
        cinematic: false,
        changes: [],
        zoom: 1,
        level: 0,
        layer: 'terrain',
        lift: 1,
        panX: 0,
        panY: 0,
        overhead: 0.86,
        yaw: state.time * 1.5,
        hover: '',
      },
      box,
      true,
    );
    paint.gradient(0, 0, 768, 60, '#04111eff', '#04111e00');
    paint.gradient(0, 420, 768, 60, '#04111e00', '#04111eff');
    heading(paint, 'GALAXY MAP', 22, 28, 33, 412);
    paint.text(state.at?.name.toUpperCase() ?? 'ORBIT UNKNOWN', 740, 28, 26, kit.ice, 'display', 'right', 300);
    paint.text('ANDROMEDA', 384, 453, 24, kit.muted, 'mono', 'center');
    paint.submit(this.pass, target);
  }
}
