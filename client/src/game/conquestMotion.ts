// The chart is a native WebGPU pass. Reveal its existing draw spans on the
// shared clock, without reading back pixels or replaying any navigation.
import { UI_ENTER, UI_EXIT, uiEnvelope } from '../platform/uiMotion.ts';
import type { ChartState } from './conquestTypes.ts';

const depth = (state: ChartState) => (state.modal ? (state.searchKeys ? 6 : 5) : state.systemsOpen ? 4 : state.level);
const key = (state: ChartState) => (state.modal ? state.modal + (state.searchKeys ? '-keys' : '') : depth(state));

export function overlay({ modal }: ChartState) {
  return modal === 'worlds' || modal === 'guide' || modal === 'war';
}

export class ChartMotion {
  private last?: ChartState;
  private outgoing: ChartState | undefined;
  private since = 0;
  private from = 0;
  private progress = 0;
  private reversing = false;
  private width = 0;
  private height = 0;

  frame(state: ChartState, width: number, height: number, steady: boolean) {
    const before = this.last;
    const { time } = state;
    if (steady || !before || time < before.time || width !== this.width || height !== this.height) {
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
