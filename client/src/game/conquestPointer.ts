import type { InputEvent } from '../platform/input.ts';

type Pointer = Extract<InputEvent, { kind: 'pointer' }>;
export type ChartEvent =
  | Exclude<InputEvent, { kind: 'pointer' }>
  | { kind: 'press'; down: boolean; touch: boolean }
  | { kind: 'pinch'; dir: number; dx: number; dy: number };
const empty: readonly ChartEvent[] = [];
const move = (x: number, y: number) => ({ kind: 'move' as const, x, y, dx: 0, dy: 0 });

/** One cursor, or a two-finger zoom. Once a pinch starts, neither release can press a control. */
export class ChartPointer {
  private active: Pointer | null = null;
  private readonly fingers = new Map<number, Pointer>();
  private span = 0;

  private pinch(event: Pointer, result: ChartEvent[]) {
    const { id, phase } = event;
    const fingers = this.fingers;
    if (phase === 'down') {
      if (this.active) fingers.set(this.active.id, this.active);
      this.active = null;
      fingers.set(id, event);
      // Cancel any map drag or pending button, even when the fingers never move.
      result.push({ kind: 'blur' });
    } else if (!fingers.has(id)) return;
    else if (phase === 'move') fingers.set(id, event);
    else {
      fingers.delete(id);
      result.push({ kind: 'blur' });
    }
    if (fingers.size !== 2) {
      this.span = 0;
      return;
    }
    const [first, second] = fingers.values();
    if (!first || !second) return;
    const across = (second.x - first.x) / 2,
      down = (second.y - first.y) / 2;
    const distance = Math.max(32, 2 * Math.hypot(across, down));
    if (phase !== 'move' || !this.span) {
      this.span = distance;
      return;
    }
    // Quantize by finger separation, with a floor against jitter at small spans.
    const threshold = Math.max(16, this.span * 0.18);
    if (Math.abs(distance - this.span) < threshold) return;
    const dir = distance > this.span ? 1 : -1;
    this.span = distance;
    result.push(move(first.x + across, first.y + down), { kind: 'pinch', dir, dx: across, dy: down });
  }

  read(events: readonly InputEvent[]): readonly ChartEvent[] {
    if (!events.length) return empty;
    const result: ChartEvent[] = [];
    for (const [index, event] of events.entries()) {
      if (event.kind !== 'pointer') {
        if (event.kind === 'blur') {
          this.active = null;
          this.fingers.clear();
          this.span = 0;
        }
        if (event.kind === 'move' && (this.fingers.size || this.active?.type === 'touch')) continue;
        result.push(event);
        continue;
      }
      const { phase, id, x, y } = event;
      const touch = event.type === 'touch';
      const second = touch && phase === 'down' && this.active?.type === 'touch' && id !== this.active.id;
      if (this.fingers.size || second) {
        if (!touch) continue;
        // Both fingers often move together in one animation frame. Sample the
        // final pair, or a two-finger slide can briefly look like a scale change.
        const next = events[index + 1];
        if (
          phase === 'move' &&
          next?.kind === 'pointer' &&
          next.type === 'touch' &&
          next.phase === 'move' &&
          this.fingers.has(id) &&
          this.fingers.has(next.id)
        )
          this.fingers.set(id, event);
        else this.pinch(event, result);
        continue;
      }
      if (phase === 'down') {
        if (event.button !== 0 || this.active) continue;
      } else if (id !== this.active?.id) continue;
      // Chorded mouse buttons share a pointer id. Releasing the secondary
      // button cannot commit a primary press that is still held.
      if (phase === 'up' && event.button !== 0) continue;
      if (phase === 'lost' || phase === 'cancel') {
        this.active = null;
        result.push({ kind: 'blur' });
        continue;
      }
      this.active = event;
      // A tap may have no preceding move. Its own position wins, including on release.
      result.push(move(x, y));
      if (phase === 'move') continue;
      result.push({ kind: 'press', down: phase === 'down', touch });
      if (phase === 'up') {
        this.active = null;
        if (event.type !== 'mouse') result.push(move(-1, -1));
      }
    }
    return result;
  }
}
