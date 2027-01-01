// The hourly watch owns these goals. An accepted room result or a background deployment can
// advance one day of a goal. Chat, practice, clock jumps and loading a pilot card cannot.
import type { RecordOfService } from './commandPopulation.ts';
import { inclination } from './commandAcademy.ts';
import { fieldLoss } from './commandExperience.ts';
import { roll, seedOf } from './commandTemper.ts';
import { learnDeployment, reviewLife } from './commandLife.ts';
import type { Assignment } from './commandEncounter.ts';
import { society } from './commandSociety.ts';

// Add an entry here to introduce a goal. Persist its identifier, never its position.
// A retired identifier is replaced at the next review without resetting the pilot's habits.
interface Completion {
  record: RecordOfService;
  won: boolean;
  safe: boolean;
  junior: boolean;
  together: boolean;
}
interface Aim {
  days: number;
  words: string;
  fits: (record: RecordOfService, hour: number) => number;
  interest?: { score: (record: RecordOfService) => number; words: string };
  why: string;
  counts: (event: Completion) => boolean;
  style: {
    defense?: number;
    recruit?: boolean;
    reserve?: number;
    partner?: number;
    bold?: number;
    pace?: number;
    chart?: boolean;
  };
}
export const objectives = {
  home: {
    days: 14,
    words: 'I want a run of clean returns for my crew.',
    fits: (row, hour) => (recentLoss(row, hour) ? 110 : 0),
    interest: { score: (row) => 100 - row.temper!.nerve, words: 'I like to know we’ve got a way out before we drop.' },
    why: 'We lost somebody. It changed what I ask of the crew.',
    counts: (event) => event.safe,
    style: { defense: 9, bold: -3 },
  },
  crew: {
    days: 21,
    words: 'I want to get my recruits through their first tours.',
    fits: (row) => (row.crew.some(([, points]) => points < 10) ? row.temper!.loyalty : 0),
    why: 'We’ve got people with very little field time.',
    counts: (event) => event.junior && event.safe,
    style: { recruit: true, bold: -5 },
  },
  reserve: {
    days: 28,
    words: 'I’m building a reserve for the next shortage.',
    // A blank ledger means no evidence yet. Let actual shortages affect the next review.
    fits: (row): number => (row.campaign?.stock === 0 && (row.pursuit?.[10] ?? 0) > 0 ? 45 : 0),
    interest: { score: (row) => (row.bank < 350 ? 60 : 25), words: 'I’d like enough set aside for a refit.' },
    why: 'Our stores ran low.',
    counts: (event) => event.record.bank >= 350 && (event.record.campaign?.stock ?? 0) > 0,
    style: { reserve: 85 },
  },
  partners: {
    days: 21,
    words: 'I’m trying to put together a regular flight.',
    fits: (row) =>
      row.temper!.peers.some((peer) => peer.trust >= 65 && peer.resentment < 20) ? row.temper!.warmth : 0,
    interest: { score: (row) => row.temper!.warmth, words: 'I’d like to fly with the same people for a while.' },
    why: 'I’ve seen what a reliable wingmate can do.',
    counts: (event) => event.together,
    style: { partner: 20, defense: 9 },
  },
  frontier: {
    days: 35,
    words: 'I want to keep winning on the front.',
    fits: (row) => row.temper!.drive,
    why: 'I’m ready for a tougher posting.',
    counts: (event) => event.won,
    style: { bold: 6, pace: 4, chart: true },
  },
} satisfies Record<string, Aim>;
type Path = keyof typeof objectives;
const paths = Object.keys(objectives) as Path[];
function objective(id: Path): Aim | undefined {
  return Object.hasOwn(objectives, id) ? objectives[id] : undefined;
}
export function motivation(row: RecordOfService): Aim['style'] {
  return row.pursuit ? (objective(row.pursuit[0])?.style ?? {}) : {};
}

// Successful postings compete for a single familiar world and time of day. A string planet
// key remains stable when the chart is reordered. Keep only rolling estimates of spending.
export type Ambition = [
  path: Path,
  since: number,
  days: number,
  lastDay: number,
  reason: number,
  completed: number,
  world: string,
  loyalty: number,
  hour: number,
  repeats: number,
  scarcity: number,
  outlay: number,
  nook: number,
  lastFlight: number,
];

function choose(index: number, record: RecordOfService, hour: number): [Path, number] {
  const old = record.pursuit?.[0];
  const union = society(record, hour);
  const seed = roll(seedOf(index) + hour * 71);
  const clan: Record<string, Path> = {
    care: 'home',
    boldness: 'frontier',
    teaching: 'crew',
    supply: 'reserve',
    peace: 'partners',
  };
  let choice: Path = 'frontier';
  let why = 0;
  let best = -1;
  for (const [i, path] of paths.entries()) {
    if (path === old && paths.length > 1) continue;
    // Temperament can suggest a goal before the first deployment. Only a witnessed
    // event may supply a first-person story about why the commander chose it.
    const aim: Aim = objectives[path];
    const weight = aim.fits(record, hour);
    const interest = aim.interest?.score(record) ?? 0;
    const inherited = union && clan[union.focus] === path && union.reputation >= 55;
    const score = (weight ? weight + (aim.interest ? 15 : 0) : interest) + (inherited ? 25 : 0) + (roll(seed + i) % 40);
    if (score > best) {
      choice = path;
      why = inherited ? 2 : weight ? 1 : interest ? 3 : 0;
      best = score;
    }
  }
  return [choice, why];
}

export function recentLoss(record: RecordOfService, hour: number) {
  return record.temper?.field?.past.find(
    ([stamp, , , , flags]) => hour >= stamp && hour - stamp < 24 && fieldLoss(flags),
  );
}

export function reviewAmbition(index: number, record: RecordOfService, hour: number) {
  reviewLife(index, record, hour);
  const prev = record.pursuit;
  const previous = prev && objective(prev[0]);
  if (
    prev &&
    previous &&
    hour >= prev[1] &&
    hour - prev[1] < 24 * 84 &&
    (prev[2] < previous.days || prev[3] >= Math.floor(hour / 24))
  )
    return;
  const [path, reason] = choose(index, record, hour);
  const completed = (prev?.[5] ?? 0) + Number(!!prev && !!previous && prev[2] >= previous.days);
  const seed = seedOf(index);
  const start: Ambition = [path, hour, 0, -1, reason, completed, '', 0, seed % 24, 0, 0, 0, (seed >>> 5) % 5, -1];
  // A new ambition doesn't erase a lifetime of habits.
  if (prev) start.splice(6, 8, ...prev.slice(6));
  record.pursuit = start;
}

function mark(book: Ambition, hour: number) {
  const day = Math.floor(hour / 24);
  if (hour < book[1] || book[3] >= day || book[2] >= (objective(book[0])?.days ?? 0)) return;
  book[2]++;
  book[3] = day;
}

// Called after the actual market visit. A shortage can persist across many trading days.
export function tradeHistory(record: RecordOfService, before: number, after: number, stock: number) {
  const book = record.pursuit;
  if (!book) return;
  book[10] = Math.round((3 * book[10] + (stock < 1 ? 100 : 0)) / 4);
  book[11] = Math.round((3 * book[11] + Math.min(1000, Math.max(0, before - after))) / 4);
}

export function spending(record: RecordOfService) {
  const book = record.pursuit;
  if (!book) return 0;
  const scarce = (record.campaign?.stock ?? 0) < 1;
  const buffer = motivation(record).reserve ?? 0;
  return buffer + Math.round(book[11] / 12) - Math.round(book[10] / 3) - inclination('market', scarce) * 6;
}

export function rememberDeployment(
  record: RecordOfService,
  hour: number,
  region: string | undefined,
  won: boolean,
  safe: boolean,
  junior: boolean,
  together: boolean,
  order?: Assignment,
) {
  const book = record.pursuit;
  if (!book || hour < book[1] || hour < book[13]) return;
  learnDeployment(record, hour, won, safe, together, order);
  book[13] = hour;
  if (won && safe) {
    const world = region?.split('/')[0];
    if (world) {
      if (book[7] === 0) book[6] = world;
      book[7] = Math.min(12, book[7] + (book[6] === world ? 2 : -1));
    }
    if (book[9] === 0) book[8] = hour % 24;
    const delta = Math.abs(book[8] - (hour % 24));
    book[9] = Math.min(12, book[9] + (Math.min(delta, 24 - delta) <= 2 ? 2 : -1));
  }
  if (!safe && book[6] && region?.startsWith(book[6] + '/')) book[7] = Math.max(0, book[7] - 3);
  if (!safe && record.temper?.field?.past.some(([stamp, , , , flags]) => stamp === hour && fieldLoss(flags)))
    book[12] = 4;
  else if (safe && together) book[12] = book[8] % 4;
  if (objective(book[0])?.counts({ record, won, safe, junior, together })) mark(book, hour);
}
export function routinePace(record: RecordOfService, hour: number) {
  const book = record.pursuit;
  if (!book) return 0;
  const tired = (record.temper?.fatigue ?? 0) > 55;
  const delta = Math.abs(book[8] - (hour % 24));
  const preference = book[9] && Math.min(delta, 24 - delta) <= 2 ? Math.min(book[9] * 2, 14) : 0;
  return (tired ? 0 : preference) - inclination('schedule', tired) + (tired ? 0 : (motivation(record).pace ?? 0));
}

export function routeInterest(record: RecordOfService, region: string, defending: boolean, urgency: number) {
  const book = record.pursuit;
  if (!book) return 0;
  const regular = book[7] && region.startsWith(book[6] + '/') ? book[7] * 1.5 : 0;
  const defense = defending ? (motivation(record).defense ?? 0) : 0;
  const bold = inclination('strategy', record.losses > 0) + (motivation(record).bold ?? 0);
  return regular + defense + urgency * bold * 2;
}

export function ambition(record: RecordOfService, hour: number) {
  const book = record.pursuit;
  if (!book || book[1] > hour) return;
  const [kind, , days, , why, completed, world, strength, shift, repeats] = book;
  const task = objective(kind);
  if (!task) return;
  const target = task.days;
  const goal = days === target ? 'I met my goal today. I’ll pick another tomorrow.' : task.words;
  const finished = completed + Number(days === target);
  const history = finished === 1 ? 'I’ve finished one goal.' : 'I’ve finished ' + finished + ' goals.';
  const progress =
    days === target
      ? history
      : 'I’ve got ' + days + ' of the ' + target + ' days I’m after.' + (finished ? ' ' + history : '');
  const place = world && strength > 0 ? 'I keep going back to ' + world[0]!.toUpperCase() + world.slice(1) + '. ' : '';
  const routine =
    place +
    (repeats > 0
      ? 'I like to fly around ' + String(shift).padStart(2, '0') + '00 UTC.'
      : 'I fly when I can get the crew ready.');
  return {
    goal,
    reason:
      why === 1
        ? task.why
        : why === 2
          ? 'It’s what my Union has been working on.'
          : why === 3 && task.interest
            ? task.interest.words
            : 'I wanted a change of pace.',
    progress,
    routine,
  };
}
