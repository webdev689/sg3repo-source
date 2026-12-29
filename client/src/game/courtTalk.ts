// The lead and response match the talk and listen cues in courtLife, courtDetail and courtSquare.
// Preserve a pair's authored exchange where the cast already has one. The street never reads menu branches.
import type { CourtPulse } from '../platform/courtPulse.ts';
import { pair as trackPair, residentHz, type City, type Person, type ResidentFrame } from '../gpu/raumData.ts';
import type { CourtReports, Exchange } from './courtReports.ts';
import type { VoiceMood } from '../platform/messages.ts';

interface Pair {
  partner: string;
  local: readonly Exchange[];
  authored?: boolean;
  news?: 'square' | number;
}

const rounds: readonly (readonly Exchange[])[] = [
  [
    ['Press still sticking?', 'Only on the downstroke.'],
    ['Feel that through the deck?', 'Yeah. Shut the line down.', 'nervous', 'aggressive'],
    ['That’s the last hot billet.', 'Good. Go cool off.', 'exhausted', 'relieved'],
    ['Who’s got the night pour?', 'We both do.', 'relaxed', 'exhausted'],
  ],
  [
    ['Hear that? The seal’s singing.', 'Cut the pump. I’ll take it.', 'nervous', 'aggressive'],
    ['Pressure’s steady now.', 'Mark the gauge. Right there.', 'relieved'],
    ['Another split hose.', 'Save the fittings.', 'exhausted'],
    ['Still smelling coolant?', 'On my hands. Won’t wash off.'],
  ],
  [
    ['See the little green tips?', 'I thought we’d lost that tray.', 'relaxed', 'relieved'],
    ['Can we spare a cutting?', 'One. Keep the roots wet.'],
    ['Frost on the glass again.', 'Get those lamps back on.', 'nervous', 'aggressive'],
    ['My kid planted that one.', 'She’ll want the first fruit.'],
  ],
  [
    ['When did you last sleep?', 'Before I took the watch.', 'whispering', 'exhausted'],
    ['You hear boots up there?', 'Just the tram. Easy.', 'nervous', 'relieved'],
    ['Two hours till relief.', 'Been two hours all night.', 'relaxed', 'exhausted'],
    ['Range clear?', 'Hold it. One still down there.', 'relaxed', 'nervous'],
  ],
];

const pairs = new Map<string, Pair>([
  [
    'local-13',
    {
      partner: 'local-16',
      local: [
        ['You want the heel?', 'Wrap it up for the night watch.'],
        ['Bread’s still warm.', 'Good. I haven’t eaten since dawn.', 'relaxed', 'exhausted'],
        ['How’s the new oven?', 'Burns everything on the left.'],
        ['Found a little flour.', 'Enough for one more loaf?', 'relieved', 'nervous'],
      ],
    },
  ],
  [
    'local-18',
    {
      partner: 'local-19',
      local: [
        ['That tug’s running hot.', 'I can see the flare from here.', 'nervous'],
        ['Did she make the turn?', 'Just. Look at that wake.', 'nervous', 'relieved'],
        ['See that light flicker?', 'I’ve been counting the gaps.', 'whispering', 'nervous'],
        ['You ever miss flying?', 'Only when I look up.'],
      ],
    },
  ],
  [
    'square-fitter',
    {
      partner: 'square-parts',
      authored: true,
      local: [
        ['Hold this end level.', 'Tell me when.', 'exhausted'],
        ['Where’s the old plate?', 'Under your boot.'],
        ['Why’d it stop turning?', 'Found a coin in the drive.'],
      ],
    },
  ],
  [
    'square-relay',
    {
      partner: 'square-spotter',
      authored: true,
      news: 'square',
      local: [
        ['Got a light on the left?', 'Two. One’s trailing.', 'nervous'],
        ['She’s late.', 'Give it another minute.', 'whispering'],
        ['Anything yet?', 'There. Right on time.', 'nervous', 'relieved'],
      ],
    },
  ],
  [
    'square-observer',
    {
      partner: 'square-signal',
      authored: true,
      news: 'square',
      local: [
        ['You cold?', 'Can’t feel my fingers.', 'relaxed', 'exhausted'],
        ['Lost her in the haze.', 'I’ve still got her.', 'nervous', 'relieved'],
        ['Is that the dawn run?', 'Too early. Another hour.'],
      ],
    },
  ],
]);
for (const [index, local] of rounds.entries()) {
  const post = 'detail-' + index;
  pairs.set(post + '-runner', { partner: post + '-officer', local, authored: true, news: index });
}
// These visits run on their own clocks. Use the partners' actual lines and cues.
for (const [lead, partner] of [
  ['galley', 'break'],
  ['casualty', 'orderly'],
  ['evacuee', 'berths'],
] as const)
  pairs.set('watch-' + lead, { partner: 'watch-' + partner, authored: true, local: [] });
const answers = new Set([...pairs.values()].map((pair) => pair.partner));
const supplies = ['Clean gauze, if you’ve got it.', 'How many dressings left?', 'Put these on the ward account.'];

export interface Utterance {
  text: string;
  mood?: VoiceMood;
}
export interface StreetTurn extends Utterance {
  reply?: Utterance & { person: Person; confirm?: () => boolean };
}

/** Remember whole exchanges across visits. Opening the directory cannot rewind a shift's conversation. */
export class CourtTalk {
  private readonly reports: CourtReports | undefined;
  private readonly visits = new Map<string, number>();
  private readonly recent: string[] = [];

  constructor(reports?: CourtReports) {
    this.reports = reports;
  }

  isReply(id: string): boolean {
    return answers.has(id);
  }

  open(
    person: Person,
    crowd: readonly Pick<ResidentFrame, 'person' | 'remark' | 'response'>[],
    clear: boolean,
  ): StreetTurn | undefined {
    const { id, lines } = person;
    const pair = pairs.get(id);
    const actor = crowd.find((item) => item.person === person);
    const first = lines[0] ?? actor?.remark;
    if (!first || answers.has(id)) return;
    const index = this.visits.get(id) ?? 0;
    const other = pair && crowd.find((item) => item.person.id === pair.partner)?.person;
    if (!pair || !other) {
      if (actor?.remark) return { text: actor.remark };
      if (id !== 'square-medic') return { text: first };
      this.visits.set(id, index + 1);
      return { text: [first, ...supplies][index % (supplies.length + 1)]!, mood: index % 2 ? 'exhausted' : 'relaxed' };
    }
    const original = other.lines[0];
    if (!original && !pair.local.length) return { text: first };
    const pool: readonly Exchange[] =
      pair.authored && original ? [[first, original] as const, ...pair.local] : pair.local;
    const news = pair.news;
    const report =
      clear && news !== undefined && index % 2 === 0
        ? this.reports?.report(news === 'square' ? undefined : news)
        : undefined;
    // Capture both local lines at the opening. A fresh debrief still gets first refusal.
    let linesToSay = report?.lines;
    if (!linesToSay && actor?.remark && actor.response && !this.recent.includes(actor.remark))
      linesToSay = [actor.remark, actor.response];
    if (!linesToSay) {
      // Skip either half of anything heard recently. When the square is quiet, rotate the full set.
      for (let i = 0; i < pool.length; i++) {
        const candidate = pool[(index + i) % pool.length]!;
        if (!this.recent.includes(candidate[0]) && !this.recent.includes(candidate[1])) {
          linesToSay = candidate;
          break;
        }
      }
    }
    this.visits.set(id, index + 1);
    const [text, reply, mood = 'relaxed', response = 'relaxed'] = linesToSay ?? pool[index % pool.length]!;
    this.recent.push(text, reply);
    if (this.recent.length > 6) this.recent.splice(0, 2);
    return {
      text,
      mood,
      reply: { person: other, text: reply, mood: response, ...(report && { confirm: report.confirm }) },
    };
  }
}

const responses = [
  ['They need the press all night.', 'I’ll bring the next crew in.'],
  ['The pumps are at capacity.', 'Run the bypass. I’ll watch it.'],
  ['We’re short of beds.', 'Clear the seed room. It’s warm.'],
  ['The south line wants another watch.', 'Give them my relief.'],
] as const;

const greetings = [
  'They still talk about your crew here.',
  'Good to see your colors again.',
  'The sentries know your colors.',
  'I know that service ribbon, Commander.',
];

// The second speaker listens through one line and a glance before
// answering. Keep that exchange coherent across a new campaign report.
const exchanges = new Map<string, string>();
for (const [lead, { partner }] of pairs) {
  exchanges.set(lead, lead);
  exchanges.set(partner, lead);
}
export function conversations(city: City) {
  const { talk, glanceLeft, glanceRight } = city.cutData.periods;
  const ticks = (duration = 0) => Math.ceil(duration * residentHz);
  const duration = (2 * ticks(talk) + Math.max(ticks(glanceLeft), ticks(glanceRight))) / residentHz;
  const turns = new Map<string, { start: number; pulse: CourtPulse }>();
  return (frame: ResidentFrame, t: number, pulse: CourtPulse) => {
    if (frame.pose.action !== 'talk') return pulse;
    const id = frame.person.id;
    const opening = exchanges.get(id);
    if (!opening) return pulse;
    const turn = turns.get(opening);
    if (turn && t - turn.start < duration) return turn.pulse;
    if (opening === id) turns.set(opening, { start: t - frame.pose.age, pulse });
    return pulse;
  };
}

/** Keep both ends of each conversation on the authored beat. These lines
 * are local script only. No callsign, player input or network text is read. */
export function reaction(frame: ResidentFrame, pulse: CourtPulse, flyby: boolean, independent: boolean) {
  const { person, pose } = frame;
  const id = person.id;
  if (id.startsWith('detail-')) {
    const ward = Number(id[7]);
    if (pose.action === 'salute' && pulse.decorated) return greetings[ward];
    if (pose.action === 'idle' && id.endsWith('patrol') && pulse.alert) pose.action = 'read';
  }
  if (id.startsWith('local-') || id.startsWith('square-')) {
    // Idle frames at a bend are shorter than a gesture. Keep the planted
    // feet and use only the authored glance or wrist check at the stop.
    if (independent && (pose.action === 'glanceRight' || pose.action === 'read')) {
      if (pulse.rain > 0.65) pose.action = 'glanceLeft';
      else if (flyby && Math.abs(pose.z) < 24) pose.action = id === 'local-9' ? 'point' : 'glanceRight';
      else if (pulse.victory && Math.abs(pose.z) < 24) pose.action = 'wave';
      else if (pulse.alert) pose.action = 'read';
    }
  }
  if (pose.action !== 'talk') return;
  const opening = localLine(id, pulse);
  const partner = pairs.get(id)?.partner;
  if (opening && partner) {
    const reply = localLine(partner, pulse);
    if (reply) frame.response = reply;
  }
  return opening;
}

function localLine(id: string, pulse: CourtPulse) {
  if (id.startsWith('detail-')) {
    const ward = Number(id[7]);
    if (pulse.alert || (pulse.wards[ward] ?? 0) < -0.2) return responses[ward]?.[id.endsWith('runner') ? 0 : 1];
  }
  switch (id) {
    case 'local-13':
      if (pulse.refugees) return 'How many more are coming in?';
      if (pulse.victory) return 'We can spare a loaf tonight.';
      if (pulse.night > 0.7) return 'Keep the oven going?';
      break;
    case 'local-16':
      if (pulse.refugees) return 'Two shuttles. Slice it thinner.';
      if (pulse.victory) return 'Take it down to the gate.';
      if (pulse.night > 0.7) return 'Yes. The late watch is hungry.';
      break;
    case 'local-18':
      if (pulse.axis) return 'The Axis again. How close?';
      if (pulse.damage > 0) return 'Look at the state of that hull.';
      if (pulse.fog > 0.45) return 'Can you see the lights?';
      break;
    case 'local-19':
      if (pulse.axis) return 'Close enough. Get inside.';
      if (pulse.damage > 0) return 'At least they got her back.';
      if (pulse.fog > 0.45) return 'Just the high ones. Stay by the rail.';
      break;
    case 'square-medic':
      if (pulse.wounded) return 'Another stretcher to the west pad.';
      break;
    case 'square-fitter':
      if (pulse.rain > 0.42) return 'Did you seal the junction?';
      break;
    case 'square-parts':
      if (pulse.rain > 0.42) return 'Yes. The water’s coming from below.';
      break;
    case 'square-relay':
      if (pulse.alert) return 'Where do you want the next watch?';
      break;
    case 'square-spotter':
      if (pulse.alert) return 'North entrance. Keep the pad clear.';
      break;
  }
  return;
}

export function flights(city: City) {
  const paths = city.parts.filter(
    (part) =>
      part.id.startsWith('Flight / ') && part.track.some(([x, y, z]) => y > 12 && y < 56 && x * x + z * z < 28 * 28),
  );
  return (time: number) =>
    paths.some((part) => {
      const [[x, y, z]] = trackPair(part.track, time * 10);
      return y > 12 && y < 56 && Math.hypot(x, z) < 28;
    });
}
