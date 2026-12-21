import type { InputEvent } from '../platform/input.ts';

/** The chart and bridge have one cursor. Keep the first pointer until its release, even across frames. */
export type ChartEvent = Exclude<InputEvent, { kind: 'pointer' }> | { kind: 'press'; down: boolean; touch: boolean };
const empty: readonly ChartEvent[] = [];

export class ChartPointer {
  private active: number | null = null;
  private touch = false;

  read(events: readonly InputEvent[]): readonly ChartEvent[] {
    if (!events.length) return empty;
    const result: ChartEvent[] = [];
    for (const event of events) {
      if (event.kind !== 'pointer') {
        if (event.kind === 'blur') this.active = null;
        if (event.kind === 'move' && this.active !== null && this.touch) continue;
        result.push(event);
        continue;
      }
      const { phase, id, x, y } = event;
      if (phase === 'down') {
        if (event.button !== 0 || this.active !== null) continue;
        this.active = id;
        this.touch = event.type === 'touch';
      } else if (id !== this.active) continue;
      if (phase === 'lost' || phase === 'cancel') {
        this.active = null;
        result.push({ kind: 'blur' });
        continue;
      }
      // A tap may have no preceding move. Its own position wins, including on release.
      result.push({ kind: 'move', x, y, dx: 0, dy: 0 });
      if (phase === 'move') continue;
      result.push({ kind: 'press', down: phase === 'down', touch: this.touch });
      if (phase === 'up') {
        this.active = null;
        if (event.type !== 'mouse') result.push({ kind: 'move', x: -1, y: -1, dx: 0, dy: 0 });
      }
    }
    return result;
  }
}
