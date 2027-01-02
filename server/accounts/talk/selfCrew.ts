// What a commander tells of their own soldiers and of the ones they lost: who is best and why, who is closest, who is
// new, who is healing, who died, where, and how long ago.
import {
  ago,
  article,
  capital,
  count,
  counted,
  fact,
  lasted,
  names,
  namedIn,
  placeOf,
  settled,
  type Topic,
} from './selfFacts.ts';
import type { Fallen, Life, Soldier } from './selfOf.ts';

const most = <T>(all: readonly T[], score: (one: T) => number): T | undefined =>
  all.reduce<T | undefined>((best, one) => (best === undefined || score(one) > score(best) ? one : best), undefined);
const worth = ({ missions, rescues = 0, kills = 0, close = 0 }: Soldier) =>
  missions + 3 * rescues + kills / 8 + close / 25;

export const bestSoldier = ({ crew }: Life) => most(crew, worth);
export const closestTo = ({ crew }: Life) => most(crew, ({ close = 0, missions }) => 100 * close + missions);

/** What a soldier did before the war, where the record says so. */
const trade = ({ role }: Soldier) => role && `${capital(article(role))} before this`;
const times = ({ missions }: Soldier) => missions > 0 && counted(missions, 'mission');
const pulled = ({ rescues = 0 }: Soldier) =>
  rescues > 0 && (rescues === 1 ? 'one rescue' : `${count(rescues)} rescues`);

/** What can be told of one soldier once they have been named. */
const aboutSoldier = (one: Soldier): ReturnType<Topic> => [
  fact(
    'why',
    pulled(one) && `${one.name} goes back for people. Most of us only look back.`,
    times(one) && `${capital(times(one) || '')}, and still here. That's most of the job.`,
    (one.kills ?? 0) >= 10 && `Steady. ${capital(count(one.kills!))} kills in ${times(one)}.`,
    !times(one) && `Nothing on paper yet. It's how ${one.name} listens.`,
  ),
  one.rescued ? fact('more', `${one.name} got somebody out at ${one.rescued}. That one I remember.`) : undefined,
  one.words ? fact('more', `Signed on saying, "${one.words}"`) : undefined,
  one.bionic
    ? fact('more', `${one.name} has a bionic ${one.bionic} now. I've nearly stopped asking about it.`)
    : undefined,
  trade(one) && fact('more', `${trade(one)}. You can still tell.`),
  fact('how', one.healing ? `${one.name} is off duty, healing.` : `${one.name} is fit. ${rankOf(one)}`),
];
const rankOf = ({ rank, missions }: Soldier) =>
  rank ? `${capital(rank)}, ${counted(missions, 'mission')}.` : `${capital(counted(missions, 'mission'))}.`;

/** Asked for the most of one thing, they say who has the most of it, which need not be the one they rate best. */
const COUNTED: readonly (readonly [RegExp, (one: Soldier) => number, string])[] = [
  [/\bkills?\b/, ({ kills = 0 }) => kills, 'kill'],
  [/\b(?:rescues?|saved?)\b/, ({ rescues = 0 }) => rescues, 'rescue'],
  [/\b(?:most|more) (?:missions|flights|experienced)\b/, ({ missions }) => missions, 'mission'],
];

const best: Topic = (life, { heard }) => {
  const row = COUNTED.find(([asked]) => asked.test(heard.clean.toLowerCase()));
  const top = row && most(life.crew, row[1]);
  if (row && top && row[1](top) > 0) {
    const sum = counted(row[1](top), row[2]);
    return [
      fact(
        'lead',
        `${top.name}. ${capital(sum)}.`,
        `${top.name}, with ${sum}.`,
        `That's ${top.name}. ${capital(sum)} now.`,
      ),
      ...aboutSoldier(top),
    ];
  }
  const one = bestSoldier(life);
  if (!one) return [];
  const [who, runs, saves] = [one.name, times(one), pulled(one)];
  return [
    runs
      ? fact(
          'lead',
          saves && `${who}. ${capital(runs)} and ${saves}.`,
          saves && `${who}, easily. ${capital(saves)}, and I didn't ask for any of them.`,
          trade(one) && `${who}. ${trade(one)}, and ${runs} since.`,
          `${who}. ${capital(runs)}, and I worry less when ${who} goes.`,
          `That would be ${who}. ${saves ? `${capital(saves)} so far.` : `${capital(runs)} now, and it shows.`}`,
          one.bionic && `${who}. ${capital(runs)}, and a bionic ${one.bionic} to show for it.`,
          `${who}. Don't tell the others. Who's yours?`,
        )
      : fact(
          'lead',
          `${who}, I think. None of them have flown enough to argue yet.`,
          `Ask me in a month. Today I'd say ${who}.`,
          trade(one) && `${who}, on a hunch. ${trade(one)}.`,
        ),
    ...aboutSoldier(one),
    fact('yours', 'Good. Keep that one close.', 'Sounds like one worth holding on to.'),
  ];
};

const closest: Topic = (life) => {
  const one = closestTo(life);
  if (!one) return [];
  const runs = times(one);
  return [
    fact(
      'lead',
      `${one.name}. I notice when they're not on the channel.`,
      runs && `${one.name}. ${capital(runs)} together does that.`,
      trade(one) && `${one.name}. ${trade(one)}, and the one I end up asking.`,
      `${one.name}, if I'm honest about it.`,
    ),
    ...aboutSoldier(one),
  ];
};

const whole: Topic = (life) => {
  const { crew } = life;
  if (!crew.length) return [];
  const [old, fresh] = [most(crew, ({ missions }) => missions)!, most(crew, ({ missions }) => -missions)!];
  const all = names(crew.map(({ name }) => name));
  const trades = crew.filter(trade);
  const odd = trades[settled(life.id, 'odd', Math.max(1, trades.length))];
  return [
    crew.length === 1
      ? fact('lead', `Only ${all} at the moment.`)
      : fact(
          'lead',
          `${capital(count(crew.length))} of them. ${all}.`,
          old.missions > fresh.missions && `${all}. ${old.name} has flown the most, ${fresh.name} the least.`,
          odd && `${all}. ${odd.name} was ${article(odd.role)} before this.`,
        ),
    fact('who', `${all}.`),
    ...aboutSoldier(old),
  ];
};

const newest: Topic = ({ crew }) => {
  const one = most(crew, ({ missions }) => -missions);
  if (!one) return [];
  const runs = one.missions ? `${capital(counted(one.missions, 'mission'))} in.` : 'Not one mission yet.';
  return [
    fact(
      'lead',
      `${one.name}. ${runs}`,
      trade(one) && `${one.name}. ${trade(one)}. ${runs}`,
      one.words && `${one.name}. Said "${one.words}"`,
      `${one.name}. ${runs} We all started there.`,
    ),
    fact('why', 'Somebody has to be. Everybody on my roll was, once.'),
    ...aboutSoldier(one),
  ];
};

const hurt: Topic = ({ crew }) => {
  const healing = crew.filter((one) => one.healing).map(({ name }) => name);
  if (!healing.length) return [];
  const [who, are] = [names(healing), healing.length > 1 ? 'are' : 'is'];
  return [
    fact(
      'lead',
      `${who}. Off duty for an hour or so.`,
      `${who} ${are} healing up. Nothing that won't mend.`,
      `${who}, since the last run. Back on duty soon.`,
    ),
    fact('when', 'Within the hour, mostly. Sooner if the others fly.'),
  ];
};

const saveOne: Topic = (life, { past }) => {
  const one = bestSoldier(life);
  if (!one) return [];
  const said = past.some(({ by, text }) => by === 'me' && text.includes(one.name));
  return [
    fact(
      'lead',
      said && `${one.name}. I already told you who I'd pick, and I meant it.`,
      `${one.name}. And then I'd never forgive the question.`,
      `${one.name}, and I'd be sorry about the rest for good.`,
      pulled(one) && `${one.name}, who would tell me to take somebody else.`,
    ),
    ...aboutSoldier(one),
  ];
};

/** The one they think of first: the one they had longest, or the last of them where none stood out. */
export const mourned = ({ lost }: Life) => {
  const [latest] = lost;
  const old = most(lost, ({ missions = 0 }) => missions);
  return old && (old.missions ?? 0) >= (latest!.missions ?? 0) + 3 ? old : latest;
};

const aboutFallen = (life: Life, one: Fallen, now: number): ReturnType<Topic> => {
  const flight = life.flights.find(({ lost, at }) => lost === one.name && (one.at === undefined || at === one.at));
  return [
    fact(
      'how',
      flight?.won && `We won that one. ${one.name} didn't come home from it.`,
      one.where && `It was ${one.where}. The report doesn't say how, and I've read it more than once.`,
      "I don't know. The report stops before the part I want.",
    ),
    fact('why', "I don't have a reason. I stopped expecting one."),
    one.where && fact('where', `${one.where}.`, flight && `${placeOf(flight)}.`),
    one.at !== undefined && fact('when', `${capital(ago(one.at, now))}.`),
    flight &&
      fact(
        'who',
        flight.with.length > 0
          ? `${names(flight.with)} flew that one with us.`
          : 'Nobody from another ship, as far as I have it.',
      ),
    (one.rescues ?? 0) > 0 &&
      fact('more', `${one.name} got ${counted(one.rescues!, 'person', 'people')} out before that.`),
    (one.missions ?? 0) > 1 &&
      fact('more', `${capital(counted(one.missions!, 'mission'))}. ${one.rank ? `Made ${one.rank}.` : ''}`.trim()),
    fact('more', "That's what I have. I'd rather say the name than the rest."),
  ];
};

/** What is so when only the last few flights are known, and none of them cost anybody. */
const nobodyLately = ({ unread }: Life) =>
  unread
    ? [fact('lead', 'Nobody lately. Further back I would have to read the roll.', 'Not in the last while, no.')]
    : [];

const lostAnyone: Topic = (life, { ask }) => {
  const now = ask.scene.now;
  const one = mourned(life);
  if (!one) return nobodyLately(life);
  const { lost } = life;
  const runs = one.missions ? counted(one.missions, 'mission') : undefined;
  return [
    fact(
      'lead',
      runs && one.where && `${one.name}. ${capital(runs)}, and then ${one.where}.`,
      one.where && one.at !== undefined && `${one.name}, at ${one.where}. ${capital(ago(one.at, now))}.`,
      lost.length > 1 && `${capital(count(lost.length))}. ${one.name} is the one I think about.`,
      one.where && lost.length === 1 && `One. ${one.name}, at ${one.where}.`,
      !one.where && `${one.name}. I still have the name on the roll.`,
      one.where &&
        (life.nerve < 45 || life.mood === 'Shaken') &&
        `${one.name}. I check the way out twice since ${one.where}.`,
    ),
    ...aboutFallen(life, one, now),
  ];
};

const lostFirst: Topic = (life, { ask }) => {
  const one = life.lost.at(-1);
  if (!one) return nobodyLately(life);
  const only = life.lost.length === 1;
  const site = one.where ? `, at ${one.where}` : '';
  return [
    fact(
      'lead',
      only && `${one.name}${site}. The first, and so far the only one.`,
      !only &&
        `${one.name}${site}. Then ${names(
          life.lost
            .slice(0, -1)
            .reverse()
            .slice(0, 2)
            .map(({ name }) => name),
        )}.`,
      one.at !== undefined && `${one.name}${site}. ${capital(ago(one.at, ask.scene.now))}.`,
      `${one.name} is the first I still have a name for.`,
    ),
    ...aboutFallen(life, one, ask.scene.now),
  ];
};

const lostHow: Topic = (life, { ask, heard }) => {
  const one = namedIn(heard.clean, life.lost) ?? mourned(life);
  if (!one) return [];
  const rows = aboutFallen(life, one, ask.scene.now);
  const how = rows.find((row) => row && row.to === 'how');
  return [how && { to: 'lead', ways: how.ways }, ...rows];
};

const lostCount: Topic = (life) => {
  const { lost } = life;
  if (!lost.length) return nobodyLately(life);
  const said = names(lost.slice(0, 3).map(({ name }) => name));
  return [
    lost.length === 1
      ? fact('lead', `One. ${said}.`, `Only ${said}. One is enough.`)
      : fact(
          'lead',
          `${capital(count(lost.length))} that I can name. ${said}${lost.length > 3 ? ' were the last three' : ''}.`,
          `${capital(count(lost.length))}. I could give you the names quicker than the number.`,
        ),
    fact('who', `${said}.`),
  ];
};

const missThem: Topic = (life) => {
  const one = mourned(life);
  return one
    ? [
        fact(
          'lead',
          `${one.name}, yes. I can't say it's what you feel. Something in me goes quiet.`,
          `Yes. I don't say ${one.name} much, and then I do and it's all there.`,
          `More than I expected to. I still read ${one.name}'s name when I go past the memorial.`,
          one.where && `Every time ${one.where.split(' on ').at(-1)} comes up on the map.`,
        ),
        fact('why', 'They signed on with me. That part was mine to get right.'),
        fact('how', "It eases. I want clean returns for a while. After that it's a name I keep."),
      ]
    : [];
};

const cope: Topic = (life) => {
  const one = mourned(life);
  return one
    ? [
        fact(
          'lead',
          `I fly slower for days after. ${one.name} changed how I do it for good.`,
          `Slowly. After ${one.name} I took the easy ones for a while.`,
          `Easier, yes. Easy, no. I go past the memorial and read ${one.name}'s name.`,
        ),
        fact('more', `I tell the rest of them myself. I did it for ${one.name}, and nobody spoke for a bit.`),
        fact('why', 'They signed on with me. That part was mine to get right.'),
        fact('how', 'One day at a time, and I keep the crew busy. Busy helps.'),
      ]
    : [];
};

const leftBehind: Topic = (life, { ask }) => {
  const flight = life.flights.find(({ left }) => left);
  if (!flight?.left) return [];
  const [who, site] = [flight.left, placeOf(flight)];
  return [
    fact(
      'lead',
      `${who}, at ${site}. Made it home in the end. I still think about it.`,
      `Once that I can tell you about. ${who} missed the way out at ${site}, and got home anyway.`,
      `${site}, ${ago(flight.at, ask.scene.now)}. We left without ${who}. They found their own way back.`,
    ),
    fact('how', 'Like leaving a light on and a door open. You keep checking the channel.'),
    fact('why', 'The ring closes when it closes. Knowing that never helped.'),
  ];
};

const named: Topic = (life, { ask, heard }) => {
  const one = namedIn(heard.clean, life.crew);
  const gone = one ? undefined : namedIn(heard.clean, life.lost);
  if (gone) {
    const when = gone.at === undefined ? '' : ` ${capital(ago(gone.at, ask.scene.now))}.`;
    return [
      fact(
        'lead',
        `We lost ${gone.name}${gone.where ? ` at ${gone.where}` : ''}.${when}`,
        gone.missions !== undefined &&
          `${gone.name} is gone. ${capital(counted(gone.missions, 'mission'))}, then ${gone.where}.`,
      ),
      ...aboutFallen(life, gone, ask.scene.now),
    ];
  }
  if (!one) return [];
  const runs = `${capital(counted(one.missions, 'mission'))}${one.rescues ? ` and ${pulled(one)}` : ''}.`;
  return [
    fact(
      'lead',
      one.healing && `${one.name} is healing. Back on duty soon.`,
      !one.healing && one.missions > 0 && `${one.name}? Doing fine. ${runs}`,
      !one.healing &&
        trade(one) &&
        `${one.name}. ${trade(one)}. ${one.missions ? runs : 'Still waiting on a first mission.'}`,
      !one.healing && one.bionic && `${one.name} is fit. The bionic ${one.bionic} has stopped being news.`,
    ),
    ...aboutSoldier(one),
  ];
};

const howLong: Topic = (life, { ask }) => {
  const { flown, founder, since } = life;
  const runs = flown ? counted(flown, 'flight') : undefined;
  if (!founder && since === undefined) return [];
  const time = since === undefined ? undefined : lasted(ask.scene.now - since);
  return [
    fact(
      'lead',
      founder && `Since the first watch. ${runs ? `${capital(runs)} now.` : ''}`.trim(),
      founder && runs && `Long enough for ${runs}. I was one of the first.`,
      time && `${capital(time)}. ${runs ? `${capital(runs)}.` : 'No flights yet.'}`,
      time && `${capital(time)}, by the log. It feels like more.`,
    ),
    fact('why', 'Somebody has to hold the line. I turned out to be all right at it.'),
  ];
};

export const CREW: Readonly<Record<string, Topic>> = {
  'self.best_soldier': best,
  'self.closest': closest,
  'self.crew_who': whole,
  'self.crew_newest': newest,
  'self.crew_hurt': hurt,
  'self.save_one': saveOne,
  'self.soldier_named': named,
  'self.lost_anyone': lostAnyone,
  'self.lost_first': lostFirst,
  'self.lost_how': lostHow,
  'self.lost_count': lostCount,
  'self.lost_miss': missThem,
  'self.lost_cope': cope,
  'self.left_behind': leftBehind,
  'self.how_long': howLong,
};
