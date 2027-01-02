// What a commander tells of their flights: today's, the last one, the worst and the best of those they still know, and
// where and what they like to fly.
import { ago, article, capital, count, counted, fact, jobOf, names, placeOf, takes, type Topic } from './selfFacts.ts';
import type { Life, Sortie } from './selfOf.ts';
import type { Moment } from './types.ts';

const TODAY = 18 * 3_600_000;
const nowOf = ({ ask }: Moment) => ask.scene.now;

/** How a flight ended, in one or two short sentences. What it cost comes before whether it was won. */
function endings({ won, lost, left, hurt }: Sortie): readonly string[] {
  if (lost)
    return won
      ? [`We won, and it cost us ${lost}.`, `It was a win. ${lost} didn't come home from it.`]
      : [`It failed, and we lost ${lost}.`, `It went wrong and ${lost} didn't make it.`];
  if (left)
    return won
      ? [`We got it done. ${left} missed the way out and still found a way home.`]
      : [`It failed, and ${left} had to find their own way home.`, `It went wrong. ${left} missed the way out.`];
  if (hurt)
    return won
      ? [`We won. ${hurt} came back hurt.`, `We got it done, and ${hurt} came home hurt.`]
      : [`It failed, and ${hurt} came back hurt.`, `We didn't finish it. ${hurt} got hurt.`];
  return won
    ? ['We got it done.', 'We won, and everybody walked home.', 'It went well.']
    : ["We didn't finish it.", 'It went badly.', 'We came home without it.'];
}

const company = ({ with: wing }: Sortie) => wing.length > 0 && `${names(wing)} flew with us.`;

/** What may be asked about any one flight. */
const aboutFlight = (life: Life, flight: Sortie, now: number): ReturnType<Topic> => [
  fact('when', `${capital(ago(flight.at, now))}.`),
  fact('where', `${placeOf(flight)}.`, flight.kind && `${placeOf(flight)}. It was ${jobOf(flight)}.`),
  fact(
    'who',
    flight.with.length > 0 && flight.sent && `${names(flight.with)}. I sent ${flight.sent}.`,
    company(flight),
    !flight.with.length && flight.sent && `I sent ${flight.sent}. Nobody else flew with us that I remember.`,
    !flight.with.length && flight.lost && `${flight.lost} went for me. I don't recall another crew.`,
  ),
  fact('how', ...endings(flight)),
  flight.won
    ? fact('why', 'We kept it simple. That usually does it.', 'We kept together. That was most of it.')
    : fact(
        'why',
        "I can't point at one thing. I'd go in slower next time.",
        "No single reason. I'm not putting it on anybody.",
      ),
  flight.helped && flight.sent && fact('more', `${flight.sent} got somebody back on their feet out there.`),
  fact('more', takes(life, flight.won)),
];

const told = (life: Life, flight: Sortie, now: number, seconds = endings(flight)) => {
  const where = `${capital(jobOf(flight))} at ${placeOf(flight)}`;
  const mood = takes(life, flight.won);
  const wing = flight.with[0];
  return [
    ...seconds.map((end) => `${where}, ${ago(flight.at, now)}. ${end}`),
    ...seconds.slice(0, 1).map((end) => mood && `${placeOf(flight)}, ${ago(flight.at, now)}. ${end} ${mood}`),
    wing && `${placeOf(flight)} with ${wing}, ${ago(flight.at, now)}. ${seconds[0]}`,
    flight.sent && !flight.hurt && !flight.left && `I sent ${flight.sent} to ${placeOf(flight)}. ${seconds.at(-1)}`,
  ];
};

const today: Topic = (life, moment) => {
  const now = nowOf(moment);
  const done = life.flights.filter(({ at }) => now - at < TODAY);
  const last = life.flights[0];
  if (!last) return [];
  if (!done.length)
    return [
      fact(
        'lead',
        `Nothing today. The last was ${placeOf(last)}, ${ago(last.at, now)}. ${endings(last)[0]}`,
        `Not today. We were at ${placeOf(last)} ${ago(last.at, now)}.`,
        `Quiet one so far. ${capital(ago(last.at, now))} it was ${placeOf(last)}. ${endings(last).at(-1)}`,
      ),
      ...aboutFlight(life, last, now),
    ];
  const wins = done.filter(({ won }) => won).length;
  const tally = wins === done.length ? 'won them all' : wins ? `won ${count(wins)}` : 'lost every one';
  return [
    done.length > 1
      ? fact(
          'lead',
          `${capital(count(done.length))} flights, and we ${tally}. The last was ${placeOf(last)}.`,
          `${capital(count(done.length))} so far. The last was ${placeOf(last)}. ${endings(last)[0]}`,
          ...told(life, last, now).slice(0, 2),
        )
      : fact('lead', ...told(life, last, now)),
    ...aboutFlight(life, last, now),
  ];
};

const last: Topic = (life, moment) => {
  const flight = life.flights[0];
  return flight
    ? [fact('lead', ...told(life, flight, nowOf(moment))), ...aboutFlight(life, flight, nowOf(moment))]
    : [];
};

const withYou: Topic = (life, moment) => {
  const flight = life.flights[0];
  const who = flight && aboutFlight(life, flight, nowOf(moment));
  const whom = who?.find((row) => row && row.to === 'who');
  return flight && whom
    ? [
        fact(
          'lead',
          ...whom.ways,
          flight.with.length > 0 && `${names(flight.with)}, last time out. That was ${placeOf(flight)}.`,
          flight.sent && `${flight.sent} went for me last time. That was ${placeOf(flight)}.`,
        ),
        ...who!,
      ]
    : [];
};

const first: Topic = (life, moment) => {
  const oldest = life.flights.at(-1);
  if (!oldest) return [];
  const early = (life.flown ?? life.flights.length) > life.flights.length;
  return [
    early
      ? fact(
          'lead',
          `The early ones are only a number to me now. The oldest I can tell is ${placeOf(oldest)}.`,
          `I don't have it anymore. ${capital(placeOf(oldest))} is as far back as my log goes.`,
          `Gone, honestly. I keep the last dozen or so and a total.`,
        )
      : fact('lead', `${capital(jobOf(oldest))} at ${placeOf(oldest)}. ${endings(oldest)[0]}`),
    fact('why', 'I keep the last dozen flights. Before that there is only the count.'),
    ...aboutFlight(life, oldest, nowOf(moment)),
  ];
};

/** How near a flight came to the worst, the worst first. */
const harm = ({ won, lost, left, hurt }: Sortie) => (lost ? 8 : 0) + (left ? 5 : 0) + (hurt ? 2 : 0) + (won ? 0 : 3);
const grade = ({ level }: Sortie) => ['Easy', 'Normal', 'Hard', 'Brutal', 'Grim'].indexOf(level ?? 'Normal');
const top = (flights: readonly Sortie[], score: (flight: Sortie) => number) =>
  flights.reduce<Sortie | undefined>((best, one) => (!best || score(one) > score(best) ? one : best), undefined);

export const worstOf = (life: Life) => {
  const worst = top(life.flights, harm);
  return worst && harm(worst) >= 3 ? worst : undefined;
};

const close: Topic = (life, moment) => {
  const flight = worstOf(life);
  // A run that only failed was never close.
  if (!flight?.lost && !flight?.left && !flight?.hurt) return [];
  const now = nowOf(moment);
  return [
    fact(
      'lead',
      ...endings(flight).map((end) => `${placeOf(flight)}, ${ago(flight.at, now)}. ${end}`),
      flight.lost && `${placeOf(flight)}. We came home without ${flight.lost}.`,
      !flight.lost && `${capital(ago(flight.at, now))}, at ${placeOf(flight)}. I didn't think we'd all get out.`,
    ),
    ...aboutFlight(life, flight, now),
  ];
};

const worst: Topic = (life, moment) => {
  const flight = worstOf(life);
  if (!flight) return [];
  const now = nowOf(moment);
  return [
    fact(
      'lead',
      ...endings(flight).map((end) => `${placeOf(flight)}. ${end}`),
      `The one at ${placeOf(flight)}, ${ago(flight.at, now)}. ${endings(flight)[0]}`,
      !flight.won && `${placeOf(flight)}. I've flown it again in my head since, and it still goes wrong.`,
    ),
    ...aboutFlight(life, flight, now),
  ];
};

export const bestOf = (life: Life) => {
  const clean = life.flights.filter(({ won, lost, left, hurt }) => won && !lost && !left && !hurt);
  return top(clean, (flight) => 2 * grade(flight) + (flight.helped ? 5 : 0) + Number(flight.with.length > 0));
};

const best: Topic = (life, moment) => {
  const flight = bestOf(life);
  if (!flight) return [];
  const now = nowOf(moment);
  const hard = grade(flight) > 1 && `It was on ${flight.level}, too.`;
  return [
    fact(
      'lead',
      `${placeOf(flight)}, ${ago(flight.at, now)}. We won and everybody walked home.`,
      hard && `${placeOf(flight)}. We won it clean. ${hard}`,
      flight.with.length > 0 && `${placeOf(flight)}, with ${flight.with[0]}. It just worked, start to finish.`,
      flight.helped && `${placeOf(flight)}. ${flight.sent} got somebody back up and we still won it.`,
      `The one at ${placeOf(flight)}. We got it done and nobody was hurt.`,
    ),
    fact('why', 'Nobody hurt, and the job done. I measure them that way.', 'Because there was nothing to fix after.'),
    ...aboutFlight(life, flight, now),
  ];
};

/** What they have flown most, of those they still know. */
const usual = (flights: readonly Sortie[], nameOf: (flight: Sortie) => string | undefined) => {
  const counts = new Map<string, number>();
  for (const flight of flights) {
    const name = nameOf(flight);
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0];
};
const tallyOf = (flights: readonly Sortie[]) => {
  const wins = flights.filter(({ won }) => won).length;
  return wins === flights.length
    ? 'all of them wins'
    : wins
      ? `${count(wins)} of them won`
      : 'and none of them won yet';
};

const haunt: Topic = (life, moment) => {
  const planet = life.haunt ?? usual(life.flights, (flight) => flight.planet);
  if (!planet) return [];
  const there = life.flights.filter((flight) => flight.planet === planet);
  const spot = usual(there, ({ region }) => region);
  const runs = there.length > 1 && `${capital(counted(there.length, 'flight'))} lately, ${tallyOf(there)}.`;
  return [
    fact(
      'lead',
      life.haunt && `${planet}. I keep going back.`,
      spot && `${planet}, and ${spot} most of all.`,
      runs && `${planet}. ${runs}`,
      `${planet}, I suppose. I know the way in and the way out by now.`,
    ),
    fact(
      'why',
      runs,
      life.haunt && 'It has gone well for us there more than once.',
      'I know it. That counts for more than the view.',
    ),
    spot && fact('where', `${spot}, mostly.`),
    there[0] && fact('when', `The last time was ${ago(there[0].at, nowOf(moment))}.`),
  ];
};

const beenThere: Topic = (life, moment) => {
  const line = ` ${moment.heard.clean.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const said = (name: string | undefined) => !!name && line.includes(` ${name.toLowerCase()} `);
  const there = life.flights.filter(({ region, planet }) => said(region) || said(planet));
  const latest = there[0];
  if (!latest) return [];
  const now = nowOf(moment);
  return [
    fact(
      'lead',
      `I have. ${placeOf(latest)}, ${ago(latest.at, now)}. ${endings(latest)[0]}`,
      there.length > 1 && `${capital(counted(there.length, 'time'))} that I remember, ${tallyOf(there)}.`,
      `Yes, ${ago(latest.at, now)}. ${endings(latest).at(-1)}`,
    ),
    ...aboutFlight(life, latest, now),
  ];
};

const favorite: Topic = (life) => {
  const kind = life.favorite ?? usual(life.flights, (flight) => flight.kind);
  if (!kind) return [];
  const done = life.flights.filter((flight) => flight.kind === kind);
  const runs = done.length > 1 && `${capital(counted(done.length, 'of those', 'of those'))} lately, ${tallyOf(done)}.`;
  const likes: Readonly<Record<string, string>> = {
    Conquest: "You can see who's winning. I like knowing.",
    Defense: 'Everybody knows where to stand. The rest is nerve.',
    Operation: 'Open ground, and you pick the order yourself.',
    Expedition: "No strikes from orbit in there. It's only the crew and the doors.",
  };
  return [
    fact(
      'lead',
      likes[kind] && `${kind}. ${likes[kind]}`,
      runs && `${kind}. ${runs}`,
      `Give me ${article(kind)} any day.`,
    ),
    fact('why', likes[kind], runs),
  ];
};

const share = (wins: number, flown: number) => {
  const part = wins / flown;
  if (part >= 0.9) return 'nearly all of them';
  if (part >= 0.78) return 'about four in five';
  if (part >= 0.71) return 'about three in four';
  if (part >= 0.6) return 'about two in three';
  return part >= 0.45 ? 'about half' : 'fewer than I would like';
};

const howMany: Topic = ({ flown, wins }) =>
  flown && wins !== undefined
    ? [
        fact(
          'lead',
          `${capital(counted(flown, 'flight'))}. We won ${share(wins, flown)}.`,
          `${capital(count(flown))}, if the log is right. We won ${share(wins, flown)}.`,
          flown > 30 && `${capital(count(flown))}. I can tell you about the last dozen, and the rest is a number.`,
        ),
        fact('how', `We win ${share(wins, flown)}. The others teach me more.`),
      ]
    : [];

const level: Topic = ({ level: reached, flown }) =>
  reached
    ? [
        fact(
          'lead',
          `Level ${count(reached)}. It only says how long I've been at it.`,
          `${capital(count(reached))}. ${reached < 15 ? 'Getting there.' : 'It took a while.'}`,
          flown && `Level ${count(reached)}, after ${counted(flown, 'flight')}.`,
        ),
      ]
    : [];

export const FLIGHTS: Readonly<Record<string, Topic>> = {
  'self.today': today,
  'self.last_mission': last,
  'self.with_you': withYou,
  'self.first_mission': first,
  'self.close_call': close,
  'self.worst_mission': worst,
  'self.best_mission': best,
  'self.favorite_planet': haunt,
  'self.been_there': beenThere,
  'self.favorite_job': favorite,
  'self.how_many': howMany,
  'self.level': level,
};
