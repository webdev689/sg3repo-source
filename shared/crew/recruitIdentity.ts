import { familiarCalls, serviceCalls, tradeCalls } from './serviceCalls.ts';

// Identity and independent random streams from Sol Court Recruits v2, studio/crew/roster-text.ts.
// Separate random streams keep a portrait or a line of dialogue from changing a medical result.
export function roll(...parts: (string | number)[]): number {
  const key = JSON.stringify(parts);
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

const given =
  'Mara Ivo Nia Linn Ada Esme Max Hana Finn Sol Idris Anja Theo Eva Emre Yana Silo Merle Nelle Luc Nori Dima Abel Rae Tali Bram Otto Mina Dev Tyne Lev Sora'.split(
    ' ',
  );
const family =
  'Dey Renn Ro Din Marin Seo Nasri Holt Alves Hale Grimm Reyes Li Moss Nunes Bell Okafor Gray Das Ash Doss Rao Hayes Ferri Ward Quill Lund Wynn Voss Lake Bhandari Wren'.split(
    ' ',
  );
const calls =
  'Vale Latch Wick Knot Gauge Flare Spoke Rivet Moss Spur West Flit Match Orbit Tin Patch Brass Cable Echo Key Hinge Tread Wire Clutch Stitch Toll Glass Finch Bolt Piston Rail Deck Mill Gate Clay Spring Rudder Drum Leaf Elm Reed Peak Cricket Cloud Trace Mossy Spark Pike Rain Slip Copper Zip Tap Dolly String Pitch Rose Light Loft Jack Frost Stone Lucky Tag'.split(
    ' ',
  );
const posts = [
  'Raum · Sol Court',
  'Raum · Arrivals',
  'Raum · Freight lifts',
  'Raum · Repair bay',
  'Raum · Clinic',
  'Raum · Supply depot',
];
const trades = [
  ['Lift mechanic', 'I can fix the lift. I’d like to ride it up for once.'],
  ['Freight porter', 'I want to go with the next load.'],
  ['Machinist', 'I make the parts. I’d like to see what breaks them.'],
  ['Field cook', 'Let me come along. I know what those tins taste like.'],
  ['Dispatch clerk', 'I want to meet the people behind those call signs.'],
  ['Farmhand', 'I want to see where the seeds end up.'],
  ['Medic', 'I’d like to get there before the stretchers do.'],
  ['Surveyor', 'Give me a spot and I’ll bring back a better map.'],
  ['Welder', 'I want to patch the hull before the trip home.'],
  ['Courier', 'Someone has to take those letters out. I’ll go.'],
  ['Signal operator', 'Let me take a radio out and find the dead spots.'],
  ['Quartermaster', 'Let me come along. I’ll bring back the empty cases.'],
  ['Hull painter', 'I’ve painted that ship twice. I’d like a seat on it.'],
  ['Tailor', 'I’ve stitched enough uniforms. I want to wear one.'],
  ['Dockhand', 'I’d like to wave from the ship for once.'],
  ['Electrician', 'Take me along. I can keep the lights on.'],
  ['Night dispatcher', 'I know your voices. I’d like to learn your names.'],
  ['Rigger', 'Take me with you. I can get those crates through any hatch.'],
] as const;

export const callKey = (value: string) => value.normalize('NFKC').replace(/’/g, "'").toLowerCase();

export const recruitCalls = [...calls, ...familiarCalls, ...Object.keys(serviceCalls)];

/** Only new personnel draw from the expanded bank. A saved call is never regenerated. */
export function drawCall(seed: string, trade: string, taken: ReadonlySet<string>, name: string) {
  const own = new Set(name.split(' ').map(callKey));
  const clear = (call: string) => !taken.has(callKey(call)) && !own.has(callKey(call));
  const work = tradeCalls[trade];
  if (work && roll(seed, 'work call') < 0.28) {
    const candidate = work[Math.floor(roll(seed, 'crew nickname') * work.length)]!;
    if (clear(candidate)) return candidate;
  }
  const size = recruitCalls.length;
  const first = Math.floor(roll(seed, 'radio call') * size);
  const direction = roll(seed, 'radio order') < 0.5 ? 1 : size - 1;
  // Exhaust every plain call before ever reusing one with a spoken number.
  for (let step = 0; step <= taken.size + own.size; step++) {
    const base = recruitCalls[(first + step * direction) % size]!;
    const round = Math.floor(step / size);
    const candidate = round ? base + '-' + (round + 1) : base;
    if (clear(candidate)) return candidate;
  }
  throw Error('No unused call sign.');
}

// Both portrait renderers use the same 22 faces. Reserve one additional slot
// for a helmet. Only reroll the portrait seed, never the candidate or traits.
export function portraitSeed(seed: number, others: readonly number[], allow?: (probe: number) => boolean) {
  const face = (value: number) => (value % 5 === 0 ? -1 : (value >>> 4) % 22);
  const reserved = new Set(others.map(face));
  for (let step = 0; step < 110; step++) {
    const probe = (seed + 16 * step) >>> 0;
    if (!reserved.has(face(probe)) && (!allow || allow(probe))) return probe;
  }
  return seed;
}

export function biography(
  seed: string,
  taken: ReadonlySet<string>,
  names = new Set<string>(),
  jobs = new Set<string>(),
  reserved?: ReadonlySet<string>,
) {
  const pick = <T>(list: readonly T[], field: string): T => list[Math.floor(roll(seed, field) * list.length)]!;
  // Keep each open application distinct even if a candidate stays pinned.
  const unused = trades.filter(([job]) => !jobs.has(job));
  const [trade, line] = pick(unused.length ? unused : trades, 'trade');
  const first = Math.floor(roll(seed, 'given') * given.length);
  let last = Math.floor(roll(seed, 'family') * family.length);
  // Leave the existing portable streams intact, even when a story reserves
  // a few surnames for its cast. Only resolve an actual collision.
  for (let i = 0; i < family.length && reserved?.has(family[last]!); i++) last = (last + 1) % family.length;
  let name = '';
  for (let step = 0; step <= names.size; step++) {
    const cycle = Math.floor(step / (given.length * family.length));
    name =
      given[(first + step) % given.length]! + ' ' + family[(last + Math.floor(step / given.length)) % family.length]!;
    if (cycle) name += ' ' + (cycle + 1);
    if (!names.has(name)) break;
  }
  // The Hollow Orbit survivor is reconstructed from the original story stream on every load.
  let call = '';
  if (reserved) {
    const start = Math.floor(roll(seed, 'callsign') * calls.length);
    for (let step = 0; step <= taken.size; step++) {
      const n = start + step;
      call = calls[n % calls.length]! + (step < calls.length ? '' : '-' + (1 + Math.floor(step / calls.length)));
      if (!taken.has(callKey(call))) break;
    }
  } else call = drawCall(seed, trade, taken, name);
  return {
    name,
    call,
    trade,
    line,
    post: pick(posts, 'post'),
  };
}
