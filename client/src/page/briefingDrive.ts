// The landing moved over the briefing's map by keys or a stick, for as long as they are held, and set where they are
// let go.
import type { BriefMap } from '../platform/briefing.ts';

/** How much of the map it crosses in a second, how far a stick is pushed before it moves, and the metres a key's first
 *  press takes it. */
const CROSS = 0.38,
  REST = 0.28,
  STEP = 4;
export const ways: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
export const letters: Readonly<Record<string, string>> = {
  KeyW: 'ArrowUp',
  KeyS: 'ArrowDown',
  KeyA: 'ArrowLeft',
  KeyD: 'ArrowRight',
};
interface Point {
  readonly x: number;
  readonly z: number;
}
interface Over {
  /** The map the landing may be moved on now, if any, and where it was asked for last. */
  readonly map: () => Pick<BriefMap, 'middle' | 'reach'> | undefined;
  readonly from: () => Point;
  readonly aim: (spot: Point) => void;
  readonly land: (spot: Point) => void;
}

export function landingDrive(over: Over) {
  const down = new Set<string>();
  let stick: readonly [number, number] = [0, 0],
    fast = false,
    point: Point | undefined,
    moving = 0,
    last = 0;
  function pushed(): [number, number] {
    let [x, z] = stick;
    for (const key of down) [x, z] = [x + ways[key]![0], z + ways[key]![1]];
    const far = Math.hypot(x, z);
    return far > 1 ? [x / far, z / far] : [x, z];
  }
  function shift({ middle, reach }: Pick<BriefMap, 'middle' | 'reach'>, far: number) {
    const [x, z] = pushed(),
      spot = { x: point!.x + x * far - middle.x, z: point!.z + z * far - middle.z },
      past = Math.max(1, Math.hypot(spot.x, spot.z) / (reach - 9));
    point = { x: middle.x + spot.x / past, z: middle.z + spot.z / past };
    over.aim(point);
  }
  function drive(now: number) {
    moving = 0;
    const map = over.map(),
      [x, z] = pushed();
    if (!map) point = undefined;
    else if (x || z) {
      shift(map, Math.min(0.05, (now - last) / 1000) * map.reach * CROSS * (fast ? 2.2 : 1));
      last = now;
      moving = requestAnimationFrame(drive);
    } else if (point) {
      over.land(point);
      point = undefined;
    }
  }
  function start(first = 0) {
    const map = over.map();
    if (moving || !map) return;
    point = { ...over.from() };
    last = performance.now();
    if (first) shift(map, first);
    moving = requestAnimationFrame(drive);
  }
  return {
    press(way: string) {
      down.add(way);
      start(STEP);
    },
    release: (way: string) => void down.delete(way),
    /** Whether a key moves it. */
    keyed: () => down.size > 0,
    /** Whether it moves faster. */
    hurry: (faster: boolean) => void (fast = faster),
    push(x: number, y: number) {
      stick = Math.hypot(x, y) > REST ? [x, y] : [0, 0];
      if (stick[0] || stick[1]) start();
    },
    // Abandon the preview on focus loss or disconnect. Only a deliberate release commits it.
    stop() {
      cancelAnimationFrame(moving);
      down.clear();
      stick = [0, 0];
      fast = false;
      moving = 0;
      point = undefined;
    },
  };
}
