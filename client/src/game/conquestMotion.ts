// The camera moves between projections. Only optional reports use the interface
// reveal, with the chart's own draw spans and no screen readback.
import { UI_ENTER, UI_EXIT, uiEnvelope } from '../platform/uiMotion.ts';
import { tableAnchor } from './conquestTable.ts';
import { orbitAnchor } from './conquestOrbit.ts';
import { plot } from './conquestHud.ts';
import type { ChartState } from './conquestTypes.ts';

const depth = (state: ChartState) => (state.modal ? (state.searchKeys ? 6 : 5) : state.details ? 4 : state.level);
const key = (state: ChartState) => (state.modal ? state.modal + (state.searchKeys ? '-keys' : '') : depth(state));

export function overlay({ modal }: ChartState) {
  return modal === 'worlds' || modal === 'guide' || modal === 'war' || modal === 'union';
}

// Distinct ticks keep a trackpad, pad trigger, pinch and on-screen control interchangeable.
// A lens can only change scale or viewpoint. It has no route to warp, planning or the bridge.
export function zoomStep(state: ChartState, dir: number): string {
  const { zoom, world, level } = state;
  const next = Math.round((zoom - 1) / 0.23) + dir;
  if (next < -1) return !level ? '' : 'up';
  if (next > 6) {
    if (!level && world.regions.length) return 'sector-' + state.sector.id;
    if (level < 2) return 'open-system';
    return level === 2 && world === state.at ? 'inspect' : '';
  }
  if (dir > 0 || zoom === 1) state.zoomTarget = world.id;
  state.zoom = next < 0 ? 0.78 : 1 + next * 0.23;
  state.panX *= state.zoom / zoom;
  state.panY *= state.zoom / zoom;
  if (state.zoom === 1) {
    delete state.zoomTarget;
    state.panX = state.panY = 0;
  }
  return '';
}

export class ChartMotion {
  private shot: { start: number; from: number; offsetX: number; offsetY: number; duration: number } | undefined;
  private camera: { pose: ChartState; target: number; width: number; height: number } | undefined;
  private last?: ChartState;
  private outgoing: ChartState | undefined;
  private since = 0;
  private from = 0;
  private progress = 0;
  private reversing = false;
  private width = 0;
  private height = 0;

  /** Project and pick the very same intermediate geometry. Rapid detents start at the last shown scale. */
  view(state: ChartState, steady: boolean, width = 0, height = 0, present = true): ChartState {
    const { level, time, zoom } = state;
    const last = this.camera;
    let shot = this.shot;
    let pose = state;
    const fresh =
      steady ||
      !last ||
      last.width !== width ||
      last.height !== height ||
      level !== last.pose.level ||
      time < last.pose.time ||
      (level === 2 && last.pose.system.id !== state.system.id) ||
      (level === 1 && last.pose.sector.id !== state.sector.id);
    if (fresh) {
      shot = undefined;
      if (steady) pose = { ...state, time: 2.25 };
    } else if (zoom !== last.target || state.zoomTarget !== last.pose.zoomTarget) {
      const from = last.pose.zoom;
      const start = { ...state, zoom: from, panX: (state.panX * from) / zoom, panY: (state.panY * from) / zoom };
      let offsetX = last.pose.panX - start.panX,
        offsetY = last.pose.panY - start.panY;
      // A changed pivot repositions the whole map. Start precisely where
      // that body *was*, then release the offset together with the zoom.
      if (width && height && level < 3 && state.zoomTarget !== last.pose.zoomTarget) {
        const box = plot(state, width, height);
        const project = level < 2 ? tableAnchor : orbitAnchor;
        const old = project(last.pose, box, state.world);
        const next = project(start, box, state.world);
        if (old && next) {
          offsetX = old.x + old.w * 0.5 - next.x - next.w * 0.5;
          offsetY = old.y + old.h * 0.5 - next.y - next.h * 0.5;
        }
      }
      shot = { start: time, from, offsetX, offsetY, duration: zoom === last.target ? 0.24 : 0.16 };
    }
    if (shot) {
      const age = (time - shot.start) / shot.duration;
      if (age >= 1) shot = undefined;
      else {
        const weight = 1 - age * age * (3 - 2 * age);
        const shown = zoom + (shot.from - zoom) * weight;
        pose = {
          ...state,
          zoom: shown,
          panX: (state.panX * shown) / zoom + shot.offsetX * weight,
          panY: (state.panY * shown) / zoom + shot.offsetY * weight,
        };
      }
    }
    if (present) {
      this.shot = shot;
      this.camera = { pose: { ...pose }, target: zoom, width, height };
    }
    return pose;
  }

  frame(state: ChartState, width: number, height: number, steady: boolean) {
    const before = this.last;
    const { time } = state;
    if (
      steady ||
      !before ||
      state.level !== before.level ||
      time < before.time ||
      width !== this.width ||
      height !== this.height
    ) {
      this.outgoing = undefined;
    } else if (key(state) !== key(before)) {
      this.reversing = !!this.outgoing && key(state) === key(this.outgoing);
      this.from = this.reversing ? 1 - this.progress : 0;
      this.outgoing = before;
      this.since = time;
    }
    this.last = { ...state };
    this.width = width;
    this.height = height;
    const old = this.outgoing;
    if (!old) return;
    const closing = depth(old) > depth(state);
    const age = time - this.since;
    if (age >= (closing ? UI_EXIT : UI_ENTER)) {
      this.outgoing = undefined;
      return;
    }
    // A reversal resumes from the exposed height. Only a fresh opening
    // starts partially visible to acknowledge the input on the same frame.
    const duration = closing ? UI_EXIT : UI_ENTER;
    const amount =
      closing || this.reversing
        ? 1 - uiEnvelope(Infinity, UI_EXIT * (1 - age / duration), false)
        : uiEnvelope(age, Infinity, false);
    this.progress = this.from + (1 - this.from) * amount;
    const edge = height * (closing ? 1 - this.progress : this.progress);
    return {
      old,
      edge,
      current: closing ? ([edge, height] as const) : ([0, edge] as const),
      previous: closing ? ([0, edge] as const) : ([edge, height] as const),
    };
  }
}
