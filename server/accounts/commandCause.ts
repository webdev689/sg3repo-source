// The tactical record holds paired interventions from the range only.
// Neither radio statements nor the hourly campaign win roll are experimental evidence.
import { POPULATION } from '../../shared/commanders.ts';
import { matchesPlan, visibleScene } from '../../shared/commandPlan.ts';

export interface Trial {
  score: number;
  alive: boolean;
  goal: boolean;
}
type Series = [scene: number, first: number, second: number, hour: number, history: string];
type Warning = [scene: number, move: number, hour: number];
export interface CauseBook {
  id: number;
  pairs: Series[];
  warnings: Warning[];
}
const owner = (id: number) => Number.isInteger(id) && id >= 0 && id < POPULATION;
const clock = (hour: number) => Number.isSafeInteger(hour) && hour >= 0;
const move = (n: number) => Number.isInteger(n) && n > 0 && n < 48 && (n & 7) >= 1 && (n & 7) <= 5 && n >>> 3 >= 1;
const validScore = (n: number) => Number.isFinite(n) && n >= -100 && n <= 100;
export function causeBook(id: number): CauseBook {
  if (!owner(id)) throw new RangeError('Unknown commander');
  return { id, pairs: [], warnings: [] };
}
const days = 21 * 24;
// Four printable characters per pair keep the entire fleet in one bounded save.
// Bits store the score difference, both survival and goal outcomes, and exact age.
// We rebase ages on each new observation so one recent test cannot refresh stale ones.
const digits = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
const width = 8192;
function write(code: number) {
  return digits[code & 63]! + digits[(code >>> 6) & 63]! + digits[(code >>> 12) & 63]! + digits[code >>> 18]!;
}
function read(data: string, offset: number) {
  let code = 0;
  for (let i = offset + 3; i >= offset; --i) {
    const index = digits.indexOf(data[i]!);
    if (index < 0) return -1;
    code = code * 64 + index;
  }
  return code;
}
function validSeries(row: Series) {
  if (!Array.isArray(row) || row.length !== 5) return false;
  const [scene, a, b, hour, runs] = row;
  if (
    !visibleScene(scene) ||
    !move(a) ||
    !move(b) ||
    a >= b ||
    !clock(hour) ||
    typeof runs !== 'string' ||
    !runs.length ||
    runs.length % 4 ||
    runs.length > 48
  )
    return false;
  let prev = -1;
  for (let offset = 0; offset < runs.length; offset += 4) {
    const code = read(runs, offset);
    const age = code >>> 13;
    if (
      code < 0 ||
      (code & 511) > 400 ||
      age > days ||
      age > hour ||
      age <= prev ||
      (!offset && age) ||
      (code & 1024 && !(code & 512)) ||
      (code & 4096 && !(code & 2048))
    )
      return false;
    prev = age;
  }
  return true;
}
export function validCauseBook(raw: unknown, id: number): raw is CauseBook {
  if (!raw || typeof raw !== 'object' || !owner(id)) return false;
  const book = raw as CauseBook;
  return (
    Object.keys(book).length === 3 &&
    book.id === id &&
    Array.isArray(book.pairs) &&
    book.pairs.length <= 8 &&
    book.pairs.every(
      (row, i, list) =>
        validSeries(row) &&
        (!i || list[i - 1]![3] >= row[3]) &&
        list.findIndex((pair) => pair[0] === row[0] && pair[1] === row[1] && pair[2] === row[2]) === i,
    ) &&
    Array.isArray(book.warnings) &&
    book.warnings.length <= 4 &&
    book.warnings.every(
      (row) => Array.isArray(row) && row.length === 3 && visibleScene(row[0]) && move(row[1]) && clock(row[2]),
    )
  );
}
function find(book: CauseBook, hour: number, scene: number, a: number, b: number) {
  return book.pairs.find(
    (row) =>
      row[0] === scene &&
      row[1] === Math.min(a, b) &&
      row[2] === Math.max(a, b) &&
      row[3] <= hour &&
      hour - row[3] <= days,
  );
}
function validTrial(t: Trial) {
  return (
    t && validScore(t.score) && typeof t.alive === 'boolean' && typeof t.goal === 'boolean' && (t.alive || !t.goal)
  );
}
export function compareTrial(
  book: CauseBook,
  hour: number,
  scene: number,
  a: number,
  b: number,
  run: (plan: number) => Trial,
): boolean {
  const x = a >>> 12,
    y = b >>> 12;
  if (
    !clock(hour) ||
    !owner(book.id) ||
    x === y ||
    !matchesPlan(a, scene) ||
    !matchesPlan(b, scene) ||
    hour < (book.pairs[0]?.[3] ?? 0)
  )
    return false;
  const prior = find(book, hour, scene, x, y);
  if (prior && prior[3] === hour) return false;
  // Both plans see the same immutable incident, weather, skill and shot draws.
  // The callback is internal to the simulator. Never accept paired scores over the wire.
  const first = run(x < y ? a : b);
  const second = run(x < y ? b : a);
  if (!validTrial(first) || !validTrial(second)) return false;
  const flags = Number(first.alive) + 2 * Number(first.goal) + 4 * Number(second.alive) + 8 * Number(second.goal);
  let runs = write(Math.round(second.score - first.score) + 200 + flags * 512);
  if (prior) {
    const elapsed = hour - prior[3];
    for (let i = 0; i < prior[4].length && runs.length < 48; i += 4) {
      const code = read(prior[4], i) + elapsed * width;
      if (code >>> 13 > days) break;
      runs += write(code);
    }
  }
  book.pairs = book.pairs.filter((row) => row !== prior && hour - row[3] <= days).slice(0, 7);
  book.pairs.unshift([scene, Math.min(x, y), Math.max(x, y), hour, runs]);
  return true;
}

// A field observation can pause a promotion. It cannot prove an alternative would have worked.
export function fieldResult(book: CauseBook, hour: number, scene: number, plan: number, score: number, dead: boolean) {
  if (
    !owner(book.id) ||
    !clock(hour) ||
    !matchesPlan(plan, scene) ||
    !validScore(score) ||
    typeof dead !== 'boolean' ||
    !(dead || score <= -65)
  )
    return;
  const code = plan >>> 12;
  if (book.warnings.some((w) => w[0] === scene && w[1] === code && w[2] >= hour)) return;
  const warning: Warning = [scene, code, hour];
  book.warnings = [warning, ...book.warnings.filter((w) => hour - w[2] < 72 && (w[0] !== scene || w[1] !== code))]
    .sort((a, b) => b[2] - a[2])
    .slice(0, 4);
}
export function evidence(book: CauseBook, hour: number, scene: number, a: number, b: number) {
  const x = a >>> 12,
    y = b >>> 12;
  const row = clock(hour) && matchesPlan(a, scene) && matchesPlan(b, scene) && find(book, hour, scene, x, y);
  const sign = x < y ? 1 : -1;
  let n = 0,
    sum = 0,
    squared = 0,
    safer = 0,
    objectives = 0,
    alternativeGoals = 0,
    helped = 0,
    harmed = 0;
  if (row) {
    for (let offset = 0; offset < row[4].length; offset += 4) {
      const code = read(row[4], offset);
      if (hour - row[3] + (code >>> 13) > days) break;
      const difference = sign * ((code & 511) - 200);
      const alive = sign * (((code >>> 11) & 1) - ((code >>> 9) & 1));
      const goal = sign * (((code >>> 12) & 1) - ((code >>> 10) & 1));
      n++;
      sum += difference;
      squared += difference * difference;
      safer += alive;
      objectives += goal;
      alternativeGoals += (code >>> (sign === 1 ? 12 : 10)) & 1;
      if (goal > 0) helped++;
      if (goal < 0) harmed++;
    }
  }
  const delta = n ? sum / n : 0;
  // Descriptive dispersion guard for a small rolling window. This is not a significance test.
  const margin = n > 1 ? 2 * Math.sqrt(Math.max(0, squared - sum * delta) / (n * (n - 1))) : 400;
  // The scores are integral. Compare the squared terms before dividing so a
  // machine epsilon cannot turn a tie on the two-point guard into a promotion.
  const spread = 4 * (n * squared - sum * sum);
  const beyond = (signed: number) => (signed - 2 * n) ** 2 * (n - 1) - spread;
  const lower = beyond(sum);
  const low = n > 1 && sum >= 2 * n && lower === 0 ? 2 : Math.max(-200, delta - margin),
    high = n > 1 && -sum >= 2 * n && beyond(-sum) === 0 ? -2 : Math.min(200, delta + margin);
  const veto = book.warnings.some((w) => w[0] === scene && w[1] === y && hour >= w[2] && hour - w[2] < 72);
  const decision = n >= 3 && sum > 2 * n && lower > 0 && safer >= 0 && !veto ? b : a;
  return { n, delta, low, high, safer, objectives, alternativeGoals, helped, harmed, veto, decision };
}
export function recommend(book: CauseBook, hour: number, scene: number, baseline: number, alternative: number) {
  return evidence(book, hour, scene, baseline, alternative).decision;
}
