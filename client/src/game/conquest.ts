import type { View } from '../platform/messages.ts';
import type { InputEvent } from '../platform/input.ts';
import type { ConquestPass } from '../gpu/conquestPass.ts';
import type { Campaign, ChartState, Landing, Topology } from './conquestTypes.ts';
import { ChartPaint, type Atlas } from './conquestPaint.ts';
import { ChartMotion, overlay } from './conquestMotion.ts';
import { ChartPointer } from './conquestPointer.ts';
import { Navigation, initial } from './conquestInput.ts';
import { drawHud, layout } from './conquestHud.ts';
import { drawTable } from './conquestTable.ts';
import { drawOrbit } from './conquestOrbit.ts';
import { heading, kit, metal } from './conquestSurface.ts';
import { councilNews } from './conquestBallot.ts';
import { drawFleets } from './conquestFleets.ts';
import { drawCouncil } from './conquestCouncil.ts';
import { drawMenus } from './conquestMenus.ts';
import { named } from './conquestLog.ts';
import { barred, type Theater, tidings } from './conquestWar.ts';
import { newsWords } from './frontWords.ts';

function viewport(size: View) {
  const [top, right, bottom, left] = size.safe ?? [0, 0, 0, 0];
  return { width: size.width / size.ratio - left - right, height: size.height / size.ratio - top - bottom, top, left };
}

// The original WebGPU 2.1 chart draws both the in-world glass and the full-screen
// panel. The mission owns movement, profile and orbit throughout inspection.
export class Conquest {
  private cursor = new ChartPointer();
  private motion = new ChartMotion();
  private readonly navigation: Navigation;
  private readonly paint: ChartPaint;
  private readonly pass: ConquestPass;
  private last: number | null = null;
  private glassTime = -Infinity;
  private glassPlanet = '';
  private steady = false;
  private previous: View | null = null;

  constructor(data: Campaign, topology: Topology, atlas: Atlas, pass: ConquestPass) {
    this.navigation = new Navigation(initial(data, topology));
    this.paint = new ChartPaint(atlas, data);
    this.pass = pass;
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

  /** The planet the chart was closed to warp to. */
  get course() {
    return this.navigation.state.course;
  }

  /** What is known of the war, or null for no report, and the mission whoever leads the player has chosen. One locked
   *  in where the front has closed is given up. Answers what has happened since it was last told, for the deck to
   *  hear. */
  tell(theater: Theater | null, chosen: ChartState['chosen'] = null): readonly string[] {
    const { state } = this.navigation,
      previous = state.theater,
      was = previous?.war;
    [state.theater, state.chosen] = [theater, chosen];
    if (!theater) return [];
    const { landing } = state,
      lost =
        landing && barred(theater, landing.at)
          ? [`You can no longer land at ${landing.site}. Plan another mission.`]
          : [];
    if (lost.length) delete state.landing;
    if (was === theater.war && previous?.pledge === theater.pledge && previous?.council === theater.council)
      return lost;
    lost.push(...councilNews(state, previous));
    if (!was || was === theater.war) return lost;
    return [...tidings(was, theater).map((news) => newsWords(news, named(state, news.place, ' on '))), ...lost];
  }

  private locate(planet: string) {
    const { state } = this.navigation;
    const id = planet.trim().toLowerCase();
    state.at = state.data.worlds.find((body) => body.id === id) ?? null;
    if (!state.at?.regions.some((region) => region.id === state.landing?.at)) delete state.landing;
  }

  open(planet: string, guest = false) {
    this.locate(planet);
    this.navigation.state.guest = guest;
    this.cursor = new ChartPointer();
    this.motion = new ChartMotion();
    this.navigation.resume();
    this.last = null;
    this.previous = null;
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
    const state = reduced ? { ...navigation.state, time: 2.25 } : navigation.state;
    const { width, height } = viewport(size);
    // Rebuilding hit targets between input events must never start an animation.
    const sweep = present && this.motion.frame(state, width, height, reduced);
    const { stage } = layout(width, height, state.modal === 'fleets' || state.modal === 'council');
    paint.begin(size, stage, state.yaw);
    const chart = (view: ChartState) => {
      const report = view.modal === 'fleets' ? drawFleets : view.modal === 'council' ? drawCouncil : null;
      const { stage, brief } = layout(width, height, !!report);
      if (report) {
        report(paint, view, width, height, stage, brief);
        return { limit: 0, page: navigation.briefPage };
      }
      paint.clip(stage);
      if (view.level < 2) drawTable(paint, view, stage);
      else drawOrbit(paint, view, stage);
      paint.clip(null);
      return drawHud(paint, view.modal ? { ...view, scroll: navigation.briefScroll } : view, width, height);
    };
    // The directory, map key and war log are overlays. Their base is drawn
    // only once, including when the keyboard opens or the directory closes.
    const layers = sweep && (overlay(state) || overlay(sweep.old));
    const brief = sweep && !layers ? paint.band(...sweep.current, true, () => chart(state)) : chart(state);
    navigation.briefPage = brief.page;
    const menu = () => drawMenus(paint, state, width, height);
    navigation.scrollMax = overlay(state) ? (sweep ? paint.band(...sweep.current, true, menu) : menu()) : brief.limit;
    navigation.state.scroll = Math.min(navigation.state.scroll, navigation.scrollMax);
    if (sweep) {
      const { old, previous } = sweep;
      if (overlay(old)) paint.band(...previous, false, () => drawMenus(paint, old, width, height));
      else if (!layers) paint.band(...previous, false, () => chart(old));
      // The lit leading edge separates two chart levels during the scan.
      const { edge } = sweep;
      if (edge > 1 && edge < height - 1) {
        paint.gradient(0, edge - 7, width, 7, kit.ice + '00', kit.ice + '3d');
        paint.rect(0, edge, width, 1, kit.ice + 'bc');
        paint.gradient(0, edge + 1, width, 5, kit.hard + '88', kit.hard + '00');
      }
    }
  }

  draw(target: GPUTexture, size: View, reduced: boolean, writes?: GPURenderPassTimestampWrites) {
    this.compose(size, reduced, true);
    this.paint.submit(this.pass, target, writes);
  }

  glass(target: GPUTexture, planet: string, now: number, reduced: boolean) {
    if (
      planet === this.glassPlanet &&
      reduced === this.steady &&
      this.glassTime !== -Infinity &&
      (reduced || (now >= this.glassTime && now - this.glassTime < 160))
    )
      return;
    this.previous = null;
    this.glassTime = now;
    this.glassPlanet = planet;
    this.steady = reduced;
    this.locate(planet);
    const state = { ...this.navigation.state, time: reduced ? 2.25 : now * 0.001 };
    const paint = this.paint;
    const box = { x: 0, y: 0, w: 768, h: 480 };
    paint.begin({ width: 768, height: 480, ratio: 1 }, box, state.time * 1.5);
    drawTable(
      paint,
      {
        ...state,
        zoom: 1,
        level: 0,
        layer: 'terrain',
        lift: 1,
        panX: 0,
        panY: 0,
        overhead: 0.86,
        yaw: state.time * 1.5,
        systemsOpen: false,
        hover: '',
      },
      box,
    );
    metal(paint, 0, 0, 768, 55);
    metal(paint, 0, 425, 768, 55, 'socket');
    heading(paint, 'GALAXY MAP', 22, 28, 33, 412);
    paint.text(state.at?.name.toUpperCase() ?? 'ORBIT UNKNOWN', 740, 28, 26, kit.ice, 'display', 'right', 300);
    paint.text('ANDROMEDA', 384, 453, 24, kit.muted, 'mono', 'center');
    paint.submit(this.pass, target);
  }
}
