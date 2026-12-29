// The lead and response match the talk and listen cues in courtLife, courtDetail and courtSquare.
// Preserve a pair's authored exchange where the cast already has one. The street never reads menu branches.
import type { Person } from '../gpu/raumData.ts';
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

  open(person: Person, crowd: readonly { person: Person }[], clear: boolean): StreetTurn | undefined {
    const { id, lines } = person;
    const pair = pairs.get(id);
    const first = lines[0];
    if (!first || answers.has(id)) return;
    const index = this.visits.get(id) ?? 0;
    const other = pair && crowd.find((item) => item.person.id === pair.partner)?.person;
    if (!pair || !other) {
      if (id !== 'square-medic') return { text: first };
      this.visits.set(id, index + 1);
      return { text: [first, ...supplies][index % (supplies.length + 1)]!, mood: index % 2 ? 'exhausted' : 'relaxed' };
    }
    const original = other.lines[0];
    const pool: readonly Exchange[] =
      pair.authored && original ? [[first, original] as const, ...pair.local] : pair.local;
    const news = pair.news;
    const report =
      clear && news !== undefined && index % 2 === 0
        ? this.reports?.report(news === 'square' ? undefined : news)
        : undefined;
    let linesToSay = report?.lines;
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
