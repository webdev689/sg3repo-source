// The gallery counts only discharges reported by a private practice run. Its targets are in metres
// relative to the firing point. Nothing here enters a deployment, an inventory or a service record.
import type { Store } from '../platform/platform.ts';
import type { MissionFile } from '../rules/mission.ts';

import type { RangePlate as Plate } from '../mission/scene/rangeTargets.ts';
import { Marks, clipped } from '../mission/ordnance/marks.ts';
import { crewLane as neighbour, rangeStop } from '../mission/scene/rangeHall.ts';
export { neighbour };
export const EYE = 1.61;
export const courses = [
  { name: 'Dead center', brief: 'Ten shots. The inner ring scores 100, the outer ring 50.', seconds: 40 },
  { name: 'Crossfire', brief: 'Hits score 50 to 100 as your streak grows. A miss resets it.', seconds: 25 },
  {
    name: 'Split second',
    brief: '12 waves. Hit the diamond for 100. A shield costs 75 and ends the wave.',
    seconds: 24,
  },
] as const;
export const crewTarget: Plate = { x: neighbour.x, y: EYE, depth: neighbour.depth, radius: 0.41, face: 'crew' };

const practice: Plate[] = [
  { x: -3.25, y: 1.43, depth: 7, radius: 0.52, face: 'ring' },
  { x: 0, y: EYE, depth: 12, radius: 0.61, face: 'ring' },
  { x: 3.5, y: 2.04, depth: 20, radius: 0.69, face: 'ring' },
];
const stations = [0, 2, 1, 3, 4, 2, 4, 0, 3, 1];
// Shuffle each trio independently, so every lane gets four diamonds and retries change the order.
function decisions(seed: number) {
  const lanes: number[] = [];
  for (let i = 0; i < 4; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const first = (seed >>> 16) % 3;
    const next = (first + 1 + (seed >>> 31)) % 3;
    lanes.push(first, next, 3 - first - next);
  }
  return lanes;
}

// A quick return to the door can precede the first read or write. Keep one ordered set per save.
const books = new WeakMap<Store, Map<string, ReturnType<typeof openBook>>>();
function openBook(store: Store, key: string) {
  const scores = [0, 0, 0];
  const ceilings = [1000, 14000, 1200];
  let pending = store.read(key).then((value) => {
    if (!Array.isArray(value)) return;
    for (const [i, limit] of ceilings.entries()) {
      const score: unknown = value[i];
      if (typeof score === 'number' && Number.isSafeInteger(score) && score >= 0 && score <= limit)
        scores[i] = Math.max(scores[i]!, score);
    }
  });
  return {
    scores,
    improve(course: number, points: number) {
      if (points <= scores[course]!) return false;
      scores[course] = points;
      pending = pending.then(() => store.keep(key, scores.slice()));
      return true;
    },
  };
}
function records(store: Store, key: string) {
  let saves = books.get(store);
  if (!saves) {
    saves = new Map<string, ReturnType<typeof openBook>>();
    books.set(store, saves);
  }
  let book = saves.get(key);
  if (!book) saves.set(key, (book = openBook(store, key)));
  return book;
}

/** Where the actual muzzle ray crosses a vertical plane, relative to the shooter's lane. */
export function atDepth(depth: number, yaw: number, pitch: number) {
  return { x: depth * Math.tan(yaw), y: EYE + (depth * Math.tan(pitch)) / Math.cos(yaw) };
}

export function strike(plates: readonly Plate[], yaw: number, pitch: number) {
  let hit: { plate: Plate; x: number; y: number; distance: number } | undefined;
  if (Math.cos(yaw) <= 0) return;
  for (const plate of plates) {
    if (hit && hit.plate.depth <= plate.depth) continue;
    const { x, y } = atDepth(plate.depth, yaw, pitch);
    const distance = Math.hypot(x - plate.x, y - plate.y) / plate.radius;
    if (distance <= 1) hit = { plate, x, y, distance };
  }
  return hit;
}

export class RangeDrills {
  readonly holes = new Marks();
  course = 0;
  phase: 'free' | 'count' | 'live' | 'result' = 'free';
  age = 0;
  shots = 0;
  hits = 0;
  points = 0;
  streak = 0;
  centers = 0;
  protectedHits = 0;
  last: { at: number; text: string; hit: ReturnType<typeof strike> } | undefined;
  peak = 0;
  private improved = false;
  private readonly book: ReturnType<typeof records>;
  private marks: number[] = [];
  private seed: number;
  private wave = -1;
  private pop = 0;
  private next = 0;
  private cleared = -1;
  constructor(store: Store, slot: number, file: Pick<MissionFile, 'alias' | 'intro'>, seed: number) {
    this.book = records(store, JSON.stringify(['range-v1', slot, file.alias, file.intro?.seed]));
    this.seed = seed;
  }
  get newBest() {
    return this.improved && this.points === this.record;
  }
  get courseInfo() {
    return courses[this.course]!;
  }
  get record() {
    return this.book.scores[this.course]!;
  }
  get active() {
    return this.phase === 'count' || this.phase === 'live';
  }
  get remaining() {
    return Math.max(0, (this.phase === 'count' ? 3 : this.courseInfo.seconds) - this.age);
  }
  get accuracy() {
    return this.shots ? Math.round((100 * this.hits) / this.shots) : 0;
  }
  private reset() {
    this.holes.reset();
    this.improved = false;
    this.peak =
      this.shots =
      this.points =
      this.streak =
      this.centers =
      this.hits =
      this.protectedHits =
      this.age =
      this.next =
      this.pop =
        0;
    this.cleared = this.wave = -1;
    this.last = undefined;
  }
  free(next = false) {
    this.reset();
    this.phase = 'free';
    if (next) this.course = (this.course + 1) % courses.length;
  }
  start() {
    this.reset();
    if (this.course === 2) this.marks = decisions(++this.seed);
    this.phase = 'count';
  }
  private finish() {
    this.phase = 'result';
    this.improved = this.book.improve(this.course, this.points);
  }
  tick(dt: number) {
    if (this.phase === 'result') return;
    this.age += dt;
    if (this.phase === 'count' && this.remaining < 1e-8) {
      this.age = 0;
      this.phase = 'live';
    }
    if (this.phase !== 'live') return;
    this.wave = Math.floor((this.age + 1e-8) / 2);
    if (this.remaining < 1e-8) this.finish();
  }
  get ready() {
    if (this.phase === 'free') return true;
    if (this.phase !== 'live' || this.age < this.next) return false;
    return this.course !== 2 || (this.wave !== this.cleared && this.age - this.wave * 2 <= 1.8);
  }
  get plates(): readonly Plate[] {
    if (this.phase === 'free') return practice;
    if (!this.ready) return [];
    if (this.course === 0) {
      const station = stations[this.shots]!;
      return [
        {
          x: [0, -2.8, 2.6, -1.9, 3.4][station]!,
          y: [EYE, 1.4, 2.1, 2.3, 1.3][station]!,
          depth: [10, 13, 16, 19, 23][station]!,
          radius: 0.64,
          face: 'ring',
        },
      ];
    }
    if (this.course === 1) {
      const rate = 1.1 + Math.min(1.1, this.hits * 0.065);
      return [
        {
          x: 3.6 * Math.sin((this.age - this.next) * rate + this.pop * 2.1),
          y: 1.65 + 0.46 * Math.sin(this.age * 2),
          depth: 9 + 2 * (this.pop % 3),
          radius: 0.57,
          face: 'ring',
        },
      ];
    }
    const mark = this.marks[this.wave];
    return [-2.65, 0, 2.65].map((x, i) => ({
      x,
      y: 1.65,
      depth: 11,
      radius: 0.64,
      face: i === mark ? 'diamond' : 'shield',
    }));
  }
  shot(yaw: number, pitch: number) {
    if (!this.ready) return;
    const hit = strike(this.plates, yaw, pitch);
    const blocked = hit?.plate.face === 'shield';
    const good = !!hit && !blocked;
    const center = good && hit.distance <= 0.35;
    this.shots++;
    if (good) this.hits++;
    if (center) this.centers++;
    if (blocked) this.protectedHits++;
    this.streak = good ? this.streak + 1 : 0;
    this.peak = Math.max(this.peak, this.streak);
    const value = blocked
      ? -75
      : !good
        ? 0
        : this.course === 1
          ? 50 + 10 * Math.min(this.streak - 1, 5)
          : this.course === 2 || center
            ? 100
            : 50;
    const free = this.phase === 'free';
    // Scored plates drop on contact. Reusable targets and the hall keep their scars.
    const mark = { born: this.age, seed: this.shots * 71, material: 'metal' as const };
    if (!hit) {
      const stop = rangeStop(EYE, yaw, pitch);
      if (stop) this.holes.hole({ ...mark, ...stop, size: 0.095 });
    } else if (free) {
      const size = clipped(0.093, hit.plate.radius * (1 - hit.distance));
      this.holes.hole({ ...mark, at: [hit.x, hit.y, -hit.plate.depth], face: [0, 0, 1], size });
    }
    if (!free) this.points = Math.max(0, this.points + value);
    const label = blocked
      ? 'SHIELD'
      : good
        ? hit.plate.face === 'diamond'
          ? 'CLEAR'
          : center
            ? 'CENTER'
            : 'HIT'
        : 'MISS';
    this.last = { at: this.age, hit, text: free || !value ? label : label + '  ' + (value > 0 ? '+' : '') + value };
    if (!free) {
      if (this.course === 0 && this.shots === 10) this.finish();
      if (this.course === 1 && good) {
        this.pop++;
        this.next = this.age + 0.18;
      }
      if (this.course === 2 && hit) this.cleared = this.wave;
    }
    return this.last;
  }
}
