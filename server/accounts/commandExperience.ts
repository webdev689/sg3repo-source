// Every fact here belongs to a simulated pilot or their soldier. Live missions arrive
// anonymously, through the same once-only queue as the career, after the room settles.
import { unionReport } from './commandSociety.ts';
import type { FieldDoctrine } from '../../shared/commanders.ts';
import { openingRecruit } from '../../shared/crew/recruitRoster.ts';
import { recruitCalls } from '../../shared/crew/recruitIdentity.ts';
import { PLACES } from '../../shared/war/galaxy.ts';
import { type Assignment, assignment, location } from './commandEncounter.ts';
import type { PilotResult } from './commandMemory.ts';
import { nameOf, type RecordOfService } from './commandPopulation.ts';
import { disposition, rating, seedOf, type Temper } from './commandTemper.ts';

const won = 1;
export function fieldWon(flags: number) {
  return !!(flags & won);
}
const wounded = 2;
const replaced = 4;
export function fieldLoss(flags: number) {
  return !!(flags & replaced);
}
const left = 8;
const aided = 16;
const rescued = 32;
const stood = 64;
const carried = 128;
const complete = 256;
const hard = 512;
export function fieldHard(flags: number) {
  return !!(flags & hard);
}

// Only legacy receipts without a roster use the original recruit. Keep a witnessed callsign
// with the event so a dead soldier is never renamed after a subsequent hire.
const deployed = -1;
type Battle = [
  hour: number,
  site: string,
  job: Assignment,
  serial: number,
  facts: number,
  weight: number,
  call?: string,
];
export interface Experience {
  fear: number;
  care: number;
  confidence: number;
  practice: number;
  hour: number;
  bonds: [serial: number, loyalty: number][];
  past: Battle[];
  calls?: [serial: number, call: string][];
}

const veterans = new Map<number, string>();
function callsign(index: number, serial: number) {
  let regular = veterans.get(index);
  if (!regular) {
    regular = openingRecruit(nameOf(index), { seed: seedOf(index), points: 0 }).call;
    veterans.set(index, regular);
  }
  if (serial === deployed) return regular;
  // Reserve the field regular's name. A replacement gets their own name, never their predecessor's.
  const offset = (seedOf(index) + serial) % (recruitCalls.length - 1);
  const held = recruitCalls.indexOf(regular);
  return recruitCalls[offset + Number(held >= 0 && offset >= held)]!;
}

function experience(person: Temper, hour: number): Experience {
  return (person.field ??= { fear: 0, care: 0, confidence: 50, practice: 0, hour, bonds: [], past: [] });
}

const day = 24;
function rank(battle: Battle, hour: number) {
  return battle[5] - Math.max(0, hour - battle[0]) / (day * 2);
}

function remember(mind: Experience, newest: Battle) {
  // Keep one recent story even after a memorable loss or rescue. Similar routine returns
  // do not crowd out the event that changed this pilot's approach to a difficult site.
  const stories = [newest, ...mind.past].sort((a, b) => b[0] - a[0]);
  const [recent, ...older] = stories.filter(
    (battle, index) =>
      !stories
        .slice(0, index)
        .some(
          (item) => item[1] === battle[1] && item[2] === battle[2] && item[3] === battle[3] && item[4] === battle[4],
        ),
  );
  older.sort((a, b) => rank(b, mind.hour) - rank(a, mind.hour));
  mind.past = [recent!, ...older.slice(0, 3)];
}

function observe(
  index: number,
  record: RecordOfService,
  hour: number,
  serial: number,
  flags: number,
  region: string | undefined,
  order: Assignment | undefined,
  call?: string,
  watch = hour,
  live = false,
) {
  if (!Number.isSafeInteger(hour) || hour < 0 || hour > watch) return;
  const person = disposition(index, record);
  const mind = experience(person, hour);
  const success = !!(flags & won);
  const casualty = !!(flags & (wounded | left | carried | replaced));
  const rescue = !!(flags & (aided | rescued | carried));
  const old = mind.bonds.find(([id]) => id === serial);
  const devotion = old?.[1] ?? 0;
  const injury =
    flags & replaced ? 50 + devotion / 3 : flags & left ? 43 + devotion / 4 : casualty ? 24 : success ? -8 : 7;
  const confidence = success && !casualty ? (flags & hard ? 12 : 6) : flags & left ? -21 : casualty ? -12 : -6;
  const importance =
    flags & replaced
      ? 94
      : flags & left
        ? 87
        : rescue
          ? 80
          : flags & stood
            ? 75
            : casualty
              ? 62
              : flags & hard
                ? 48
                : !success
                  ? 36
                  : 18;
  // A late payment can fill a historical gap. Do not reopen an old wound as if it happened today.
  const strength = Math.max(0, 1 - (Math.max(mind.hour, watch) - hour) / (day * 7));
  mind.hour = Math.max(hour, mind.hour);
  mind.fear = rating(mind.fear + injury * strength);
  // Practice and confidence give diminishing returns. A repeated routine flight should
  // teach less than a first close call, without weakening the memory of that incident.
  const learn = (known: number, lesson: number) => rating(known + ((100 - known) * lesson * strength) / 100);
  mind.confidence =
    confidence > 0 ? learn(mind.confidence, confidence * 2) : rating(mind.confidence + confidence * strength);
  mind.care = learn(mind.care, rescue ? 25 : casualty ? 10 : 0);
  mind.practice = learn(mind.practice, flags & stood ? 14 : success ? 4 : 2);
  if (mind.fear >= 40 || mind.care >= 24) person.review = -1;

  // An injury can deepen an attachment. A replacement always starts from a clean record.
  if (flags & replaced) {
    mind.bonds = mind.bonds.filter(([id]) => id !== serial);
    person.spirit = rating(person.spirit - (6 + devotion / 4) * strength);
  } else if (strength > 0 && (serial === deployed || record.crew.some((entry) => entry[2] === serial))) {
    const care = learn(devotion, rescue ? 25 : casualty ? 18 : success ? 11 : 5);
    if (old) old[1] = care;
    else mind.bonds.push([serial, care]);
  }
  if (order && region && PLACES.has(region)) {
    const entry: Battle = [hour, region, order, serial, flags, importance];
    if (call) entry[6] = call;
    remember(mind, entry);
    const deed =
      flags & replaced
        ? 'loss'
        : flags & left
          ? 'stranded'
          : flags & aided
            ? 'rescue'
            : flags & carried
              ? 'carried'
              : flags & stood
                ? 'stand'
                : casualty
                  ? 'injury'
                  : !success
                    ? 'defeat'
                    : flags & hard
                      ? 'hard'
                      : 'win';
    unionReport(record, [hour, region, deed, importance, live]);
  }
}

export function fieldRun(
  index: number,
  record: RecordOfService,
  hour: number,
  level: number,
  success: boolean,
  serial: number,
  injury: boolean,
  replacement: boolean,
  call?: string,
) {
  const flags =
    (success ? won | complete : 0) | (injury ? wounded : 0) | (replacement ? replaced : 0) | (level >= 3 ? hard : 0);
  observe(index, record, hour, serial, flags, record.front, assignment(record.order), call);
}

export function fieldReport(
  index: number,
  record: RecordOfService,
  hour: number,
  success: boolean,
  result: PilotResult | undefined,
  watch = hour,
  soldier?: { serial: number; call: string; dead: boolean; injury: boolean },
) {
  if (!result) return;
  const flags =
    (success ? won : 0) |
    (result.primary ? complete : 0) |
    (result.status === 'left' ? left : result.status === 'carried' ? carried : 0) |
    (result.aid ? aided : 0) |
    (result.rescued ? rescued : 0) |
    (result.lastStand ? stood : 0) |
    ((result.level ?? 0) >= 3 ? hard : 0);
  observe(
    index,
    record,
    hour,
    soldier?.serial ?? deployed,
    flags | (soldier?.dead ? replaced : 0) | (soldier?.injury ? wounded : 0),
    result.region,
    assignment(result.order),
    soldier?.call,
    watch,
    true,
  );
}

export function familiarity(person: Temper, region: string) {
  const mind = person.field;
  if (!mind) return 0;
  let score = 0;
  for (const [hour, place, , , flags] of mind.past) {
    if (place !== region) continue;
    const relevance = Math.max(0, 1 - (mind.hour - hour) / (day * 10));
    score += (flags & (left | replaced) ? -23 : flags & (wounded | carried) ? -11 : flags & won ? 13 : -7) * relevance;
  }
  return Math.max(-23, Math.min(16, Math.round(score)));
}

export function attachment(person: Temper, serial: number) {
  const loyalty = person.field?.bonds.find(([id]) => id === serial)?.[1] ?? 0;
  return Math.round(loyalty * 0.09);
}

function describe(index: number, battle: Battle): string | undefined {
  const [, region, job, serial, flags] = battle;
  const place = location(region);
  if (!place || !assignment(job) || !Number.isSafeInteger(serial) || serial < deployed) return;
  const name = battle[6] ?? callsign(index, serial);
  const site = ' at ' + place + '.';
  const mission = job.toLowerCase();
  if (flags & replaced) return name + ' was replaced after the ' + mission + site;
  if (flags & left) return name + ' missed extraction after the ' + mission + site;
  if (flags & carried) return name + ' was carried out after the ' + mission + site;
  if (flags & aided) return name + ' helped a squadmate during the ' + mission + site;
  if (flags & rescued) return name + ' needed help during the ' + mission + site;
  if (flags & stood) return name + ' held out alone during the ' + mission + site;
  if (flags & wounded) return name + ' was wounded during the ' + mission + site;
  if (flags & won) return name + ' made it back from the ' + mission + site;
  if (flags & complete) return 'We finished the ' + mission + site;
  return name + ' saw the ' + mission + ' fall short' + site;
}

function styleOf(
  caution: number,
  rescue: number,
  resolve: number,
  focus: number,
  person: Temper,
): FieldDoctrine['style'] {
  // An acute scare or several rescues override routine habits. Otherwise a pilot
  // keeps formation unless one tactical preference is strong enough to act on.
  if ((person.field?.fear ?? 0) >= 34) return 'Guard';
  if ((person.field?.care ?? 0) >= 45) return 'Support';
  const press = resolve - Math.max(0, caution - 48);
  const flank = focus * 0.75 + person.drive * 0.25;
  const priority = Math.max(caution, rescue, press, flank);
  if (priority < 65) return 'Steady';
  if (priority === caution) return 'Guard';
  if (priority === rescue) return 'Support';
  return priority === press ? 'Press' : 'Flank';
}

export function doctrine(index: number, record: RecordOfService, hour: number): FieldDoctrine {
  const person = disposition(index, record);
  const mind = person.field;
  const fear = mind?.fear ?? 0;
  const confidence = mind?.confidence ?? 50;
  const veteran = mind?.bonds.filter(([, bond]) => bond >= 20).sort((a, b) => b[1] - a[1])[0];
  const resolve = rating(person.nerve * 0.36 + confidence * 0.44 + person.spirit * 0.2 - fear * 0.45);
  const caution = rating(
    50 + (50 - person.nerve) * 0.45 + (50 - confidence) * 0.26 + fear * 0.75 + person.fatigue * 0.12,
  );
  const rescue = rating(
    person.loyalty * 0.56 + person.warmth * 0.28 + (mind?.care ?? 0) * 0.62 + (veteran?.[1] ?? 0) * 0.07,
  );
  const focus = rating(
    13 + person.drive * 0.38 + (mind?.practice ?? 0) * 0.22 + resolve * 0.18 - person.fatigue * 0.18,
  );
  const style = styleOf(caution, rescue, resolve, focus, person);
  const reasons = {
    Guard: fear > 20 ? 'After that last scare, I want a clear way out.' : 'I want cover on the way back.',
    Support: (mind?.care ?? 0) >= 24 ? 'I’ve learned to keep the wounded close.' : 'I want everyone within reach.',
    Press: confidence > 65 ? 'Those wins taught me when to push.' : 'I’d take the lead while the path is clear.',
    Flank: focus > 65 ? 'I’m watching our open side.' : 'I want a second angle on the approach.',
    Steady: 'I’ll match the squad’s pace and keep watch.',
  };
  const history: string[] = [];
  for (const battle of (mind?.past ?? [])
    .filter((item) => item[0] <= hour && rank(item, hour) > 0)
    .sort((a, b) => rank(b, hour) - rank(a, hour))) {
    const text = describe(index, battle);
    if (text && !history.includes(text)) history.push(text);
  }
  return {
    style,
    resolve,
    caution,
    rescue,
    focus,
    reason: reasons[style],
    ...(veteran && { veteran: mind?.calls?.find(([id]) => id === veteran[0])?.[1] ?? callsign(index, veteran[0]) }),
    ...(history[0] && { landmark: history[0], history }),
  };
}
