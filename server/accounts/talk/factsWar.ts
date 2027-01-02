// What is known of the war as it stands: which fights are open and how close each is, who has most of the galaxy, what
// was won and lost lately, and where the Axis is.
import { PLANETS } from '../../../shared/war/galaxy.ts';
import { FACTIONS } from '../../../shared/war/territory.ts';
import { type Asked, called, calledTo, capital, count, has, sideAsked, type Topic, verb } from './factsAsk.ts';
import { needed, planetAsked } from './factsPlanets.ts';
import { ANYONE, NOBODY, placeOf, type Told } from './sceneOf.ts';

type Front = Asked['fronts'][number];
const percent = (bar: number) => `${Math.round(bar * 100)} percent`;
const spot = ({ region, planet }: Front) => `${region} on ${planet}`;
const hours = (n: number) => (n < 1 ? 'under an hour' : count(n, 'hour'));
const named = ({ names }: Asked) => names.planets.length + names.regions.length > 0;
const FIGHT =
  /\b(?:fronts?|fights?|fighting|battles?|attack(?:s|ed|ing)?|defend(?:s|ed|ing)?|defense|bar|invasion|under siege)\b/;
const WAR = /\b(?:war|galaxy|map|fronts?|factions?|regions?|planets?|territory|ground|land)\b/;

/** Who comes at whom: "Crimson attacks Dorset at South Cut on Tern". */
function who(front: Front, asked: Asked): string {
  const { attacker, defender } = front;
  if (attacker === ANYONE) {
    const from = defender === NOBODY ? 'Nobody holds' : `${capital(has(defender, asked))}`;
    return `${from} ${spot(front)}, and anyone can take it back`;
  }
  const comes = `${verb(attacker, asked, 'is', 'are')} attacking`;
  return (
    `${capital(called(attacker, asked))} ${comes} ` +
    `${defender === NOBODY ? '' : `${calledTo(defender, asked)} at `}${spot(front)}`
  );
}

/** How it stands: the bar is the attackers' at 100 and the defenders' at 0. */
function stands({ bar, attacker, left }: Front, asked: Asked): string {
  const way = percent(bar);
  if (attacker === ANYONE) return `It is ${way} freed.`;
  const ahead = bar > 0.5;
  const whom = called(attacker, asked);
  const side = ahead ? `so ${whom} ${verb(attacker, asked, 'is', 'are')} ahead` : 'so it is holding';
  return `The attack is at ${way}, ${side}.${left === undefined ? '' : ` ${capital(hours(left))} left.`}`;
}

const tell = (front: Front, asked: Asked) => `${who(front, asked)}. ${stands(front, asked)}`;

/** The fights at the place they name. */
function here(asked: Asked): readonly Front[] {
  const planet = planetAsked(asked);
  const name = planet && placeOf(planet.id).planet;
  const region = asked.names.regions[0] && placeOf(asked.names.regions[0]).region;
  return asked.fronts.filter((front) => front.planet === name && (!region || front.region === region));
}

function fightHere(asked: Asked): readonly string[] | undefined {
  const planet = planetAsked(asked);
  if (!planet) return undefined;
  const [front, second] = here(asked);
  const place = asked.names.regions[0] ? placeOf(asked.names.regions[0]).region : placeOf(planet.id).planet;
  if (!front) return [`No open fight on ${place} right now.`];
  return [second ? `${stands(front, asked)} That is ${front.region}, the closest there.` : tell(front, asked)];
}

const involves = ({ attacker, defender }: Front, side: string) => attacker === side || defender === side;

function list(asked: Asked, fronts = asked.fronts): readonly string[] {
  if (!fronts.length) return ['None open right now.'];
  const [first, second] = fronts;
  const many = fronts.length === 1 ? 'One' : String(fronts.length);
  return [
    `${many}. ${second ? `The closest to done are ${spot(first!)} and ${spot(second)}.` : `${who(first!, asked)}.`}`,
  ];
}

function closest(asked: Asked): readonly string[] | undefined {
  const [front] = asked.fronts;
  return front && [`${capital(spot(front))}. ${stands(front, asked)}`];
}

function ours(asked: Asked): readonly string[] | undefined {
  const side = sideAsked(asked) ?? asked.yours;
  const all = asked.fronts.filter((front) => involves(front, side));
  const wants = /\b(?:attack(?:ing|ed)?|hit(?:ting)?|coming (?:for|at)|up against|come for) (?:us|our)\b|\bdefend/.test(
    asked.line,
  )
    ? all.filter(({ defender }) => defender === side)
    : new RegExp(
          String.raw`\b(?:we|you|they|crimson|jovian|syndicate|saturnian|collective|dorset|consortium|` +
            String.raw`lattice)\w* (?:\w+ )?attack`,
        ).test(asked.line)
      ? all.filter(({ attacker }) => attacker === side)
      : all;
  const [front, second] = wants;
  if (!front)
    return [
      `Nowhere right now. ${capital(called(side, asked))} ${verb(side, asked, 'is', 'are')} in no fight like that.`,
    ];
  return [second ? `${who(front, asked)}. ${who(second, asked)}.` : tell(front, asked)];
}

function timeLeft(asked: Asked): readonly string[] | undefined {
  const [front] = named(asked) ? here(asked) : asked.fronts.filter(({ left }) => left !== undefined);
  if (!front) return named(asked) ? fightHere(asked) : undefined;
  const { left } = front;
  if (left === undefined)
    return front.attacker === ANYONE ? [`No end to it. ${front.region} stays open until it is taken back.`] : undefined;
  return [`${capital(hours(left))} at ${front.region}. Whoever is ahead then has it.`];
}

const grounds = new Map([...PLANETS.values()].map(({ id, terrain }) => [placeOf(id).planet, terrain !== 'gas']));
const TOTAL = [...PLANETS.values()].reduce(
  (sum, { regions, terrain }) => sum + (terrain === 'gas' ? 0 : regions.length),
  0,
);

interface Share {
  readonly side: string;
  readonly regions: number;
  /** How many planets they have control of. */
  readonly planets: number;
}

/** What each side has of the ground there is, whoever has most first. */
function shares({ scene }: Asked): readonly Share[] {
  const all = new Map<string, { regions: number; planets: number }>();
  for (const { name, held } of scene.planets) {
    if (grounds.get(name) === false) continue;
    const total = PLANETS.get(name.toLowerCase())?.regions.length ?? Object.values(held).reduce((a, b) => a + b, 0);
    for (const [side, regions] of Object.entries(held)) {
      const sum = all.get(side) ?? { regions: 0, planets: 0 };
      all.set(side, { regions: sum.regions + regions, planets: sum.planets + Number(regions >= needed(total)) });
    }
  }
  return [...all].map(([side, sum]) => ({ side, ...sum })).sort((a, b) => b.regions - a.regions);
}

function winning(asked: Asked): readonly string[] | undefined {
  const all = shares(asked).filter(({ side }) => side !== 'Lattice');
  const last = /\b(?:losing|last|behind|weakest|smallest|worst)\b/.test(asked.line);
  const [first, second] = last ? all.toReversed() : all;
  if (!first || !second) return undefined;
  const [lead, next] = [called(first.side, asked), called(second.side, asked)];
  const most = `${capital(lead)}, with ${first.regions} of ${TOTAL} regions.`;
  if (first.regions === second.regions)
    return [`Dead level. ${capital(lead)} and ${next} have ${first.regions} regions each.`];
  return [
    `${most} ${capital(has(second.side, asked))} ${second.regions}.`,
    `${most} ${capital(lead)} ${verb(first.side, asked, 'controls', 'control')} ${count(first.planets, 'planet')}.`,
  ];
}

const PLACES = ['first', 'second', 'third', 'last'];

function ourShare(asked: Asked): readonly string[] | undefined {
  const side = sideAsked(asked) ?? asked.yours;
  const all = shares(asked);
  const mine = all.find((one) => one.side === side);
  if (!mine) return undefined;
  const place = all.filter((one) => FACTIONS.some((each) => each === one.side)).findIndex((one) => one.side === side);
  const rank = PLACES[place];
  const has = `${mine.regions} of ${TOTAL} regions, and control of ${count(mine.planets, 'planet')}.`;
  const winning = /\b(?:winning|losing|ahead|behind)\b/.test(asked.line);
  if (!rank) return [winning ? `Not by the map. ${has}` : has];
  return [winning ? `${capital(rank)} of the four factions. ${has}` : `${has} That is ${rank} of the four factions.`];
}

const ago = (n: number) =>
  n < 1 ? 'This hour' : n < 48 ? `${capital(count(n, 'hour'))} ago` : `${Math.floor(n / 24)} days ago`;

function happened({ what, planet, region = planet, by, from, hours: n }: Told, asked: Asked): string {
  const [who, whom, when] = [called(by, asked), calledTo(from, asked), ago(n)];
  const place = region === planet ? planet : `${region} on ${planet}`;
  if (what === 'arrived') return `${when} the Axis came to ${planet}.`;
  if (what === 'repelled') return `${when} the Axis was driven off ${planet}.`;
  if (what === 'held')
    return `${when} ${who} held ${place} against ${from === ANYONE || from === NOBODY ? 'everyone' : whom}.`;
  if (what === 'saved') return `${when} ${who} saved ${place} from the Lattice.`;
  return `${when} ${who} took ${place}${from === NOBODY ? '' : ` from ${whom}`}.`;
}

/** What changed lately: for one side and one place where they name them, and only the losses or the gains if asked. */
function news(asked: Asked): readonly string[] | undefined {
  const all = asked.scene.news;
  if (!all) return undefined;
  const side = sideAsked(asked);
  const planet = named(asked) ? placeOf(planetAsked(asked)!.id).planet : undefined;
  const [lost, won] = [
    /\b(?:lost|lose|losing|fell|taken from)\b/.test(asked.line),
    /\b(?:won|win|wins|took|take|gained?|captured?|held|saved)\b/.test(asked.line),
  ];
  const fits = ({ by, from, what, planet: where }: Told) =>
    (!planet || where === planet) &&
    (!side ||
      (won && !lost ? by === side : lost && !won ? from === side && what !== 'held' : by === side || from === side));
  const [first, second] = all.filter(fits);
  // Nothing of a place it names: who has it now is the better answer.
  if (!first && planet) return undefined;
  if (!first) return [side ? `Nothing like that lately for ${calledTo(side, asked)}.` : 'Nothing new that I know of.'];
  return [second ? `${happened(first, asked)} ${happened(second, asked)}` : happened(first, asked)];
}

function axis({ scene }: Asked): readonly string[] | undefined {
  if (!scene.regions) return undefined;
  const { axis: now, news: told } = scene;
  if (now)
    return [`Over ${now.planet}, for ${hours(now.left)} more. It has taken ${count(now.took, 'region')} so far.`];
  const last = told?.find(({ what }) => what === 'arrived');
  return [`Nowhere right now.${last ? ` The last planet it came to was ${last.planet}.` : ' It comes on Fridays.'}`];
}

export const WAR_TOPICS: readonly Topic[] = [
  {
    move: 'facts.axis_where',
    is: ({ line }) =>
      /\baxis\b/.test(line) &&
      new RegExp(
        String.raw`\b(?:where|which planet|what planet|now|still|here|gone|hit|over|is there|how long|lea(?:ve|` +
          String.raw`ves|ving)|left|coming|back)\b`,
      ).test(line),
    say: axis,
  },
  {
    move: 'facts.time_left',
    is: (asked) =>
      /\b(?:how long|how much time|time left|hours left|how many hours|when (?:does|do|is|will))\b/.test(asked.line) &&
      /\b(?:left|ends?|over|until|last|got|have|close|finish|done)\b/.test(asked.line) &&
      (FIGHT.test(asked.line) || (named(asked) && here(asked).length > 0)) &&
      !/\b(?:a|an|the) defense\b|\bdefense (?:mission|last)\b/.test(asked.line),
    say: timeLeft,
  },
  {
    move: 'facts.war_news',
    is: (asked) =>
      (!/\b(?:nearly|almost|closest|close|most|would|need|more)\b/.test(asked.line) &&
        new RegExp(
          String.raw`\b(?:lost|lose|losing|won|win|took|take|taken|fell|fall|flipped|changed|happened|saved|` +
            String.raw`captured|gained|held)\b`,
        ).test(asked.line) &&
        new RegExp(
          String.raw`\b(?:lately|recent\w*|today|tonight|last night|yesterday|latest|since|while|overnight|` +
            String.raw`this week|just|news|anything|what|which|did)\b`,
        ).test(asked.line) &&
        /\b(?:war|galaxy|map|fronts?|regions?|planets?|ground|territory|factions?)\b/.test(asked.line)) ||
      (!!sideAsked(asked) &&
        new RegExp(
          String.raw`\b(?:what|which|anything|did|has|have)\b.*\b(?:lose|lost|win|won|take|took|taken|` +
            String.raw`gain\w*)\b.*\b(?:lately|recently|today|last night|yesterday|overnight|this week)\b`,
        ).test(asked.line)) ||
      (named(asked) &&
        new RegExp(
          String.raw`\bwhat happened (?:on|at|to|in)\b|\bwho (?:just )?(?:took|won|lost)\b|` +
            String.raw`\bwhen did\b.*\b(?:lose|take|win)\b|\bdid (?:we|anybody|anyone|somebody) (?:hold|save|lose|` +
            String.raw`win|take)\b`,
        ).test(asked.line)) ||
      new RegExp(
        String.raw`\bwar news\b|\b(?:latest|miss(?:ed)?|happen(?:ed)?|new|changed)\b.*\b(?:war|galaxy map|` +
          String.raw`fronts?)\b|\bnews (?:from|on|of|about) the (?:front|war)\b`,
      ).test(asked.line),
    say: news,
  },
  {
    move: 'facts.front_close',
    is: (asked) =>
      !named(asked) &&
      new RegExp(
        String.raw`\b(?:closest|nearest|close|nearly|almost|about to|tightest|tight|knife edge|by a thread|` +
          String.raw`needs? (?:(?:the most|saving) )?(?:help|first)|urgent|end soonest|at like \d+|` +
          String.raw`nearly through)\b`,
      ).test(asked.line) &&
      /\b(?:fronts?|fights?|battles?|regions?|attack|losing|decided|fall|falling|flip|flipping|settled)\b/.test(
        asked.line,
      ) &&
      /\b(?:which|what|where|any|who|is|give me)\b/.test(asked.line),
    say: closest,
  },
  {
    move: 'facts.front_ours',
    is: (asked) =>
      !named(asked) &&
      !/\bcan (?:we|i)\b/.test(asked.line) &&
      (!!sideAsked(asked) || /\bwho do we\b/.test(asked.line)) &&
      new RegExp(
        String.raw`\b(?:who do we fight|attack\w*|defend\w*|fighting|at war|hitting us|coming (?:for|at)|` +
          String.raw`invading|fronts?|pushing)\b`,
      ).test(asked.line) &&
      /\b(?:who|where|what|which|are|is|do we have|any ?(?:one|body))\b/.test(asked.line),
    say: ours,
  },
  {
    move: 'facts.front_here',
    is: (asked) =>
      named(asked) &&
      (FIGHT.test(asked.line) ||
        new RegExp(
          String.raw`\b(?:how (?:close|bad|is it going)|ahead|close to (?:\w+ing|done)|percent|how are (?:we|` +
            String.raw`they) doing|who is winning|(?:are|is) \w+ (?:winning|losing)|how far along)\b`,
        ).test(asked.line)),
    say: fightHere,
  },
  {
    move: 'facts.front_list',
    is: (asked) =>
      !named(asked) &&
      /\b(?:what|which|where|any(?:thing)?|how many|is there|are there|list|show)\b/.test(asked.line) &&
      (/\b(?:fronts|battles)\b|\bany fights\b/.test(asked.line) ||
        new RegExp(
          String.raw`\b(?:open|active|live) (?:fronts?|fights?|regions?)\b|\b(?:fronts?|fights?|fighting|` +
            String.raw`regions?) (?:is |are )?(?:open|active|going on|live|on right now|right now|happening)\b|` +
            String.raw`\b(?:what|anything) (?:is )?open\b|\bregions?\b.*\b(?:under attack|fought over)\b|` +
            String.raw`\bwhich fights\b|\bstill a fight\b|\bwhere are (?:people|they) fighting\b|` +
            String.raw`\bwhere is (?:the )?(?:fighting|fight|action)\b`,
        ).test(asked.line)),
    say: (asked) => list(asked),
  },
  {
    move: 'facts.war_standing',
    is: ({ line, names: { planets } }) =>
      !planets.length &&
      (new RegExp(
        String.raw`\bwho is (?:\w+ )?(?:winning|ahead|leading|in the lead|on top|losing|last|` +
          String.raw`behind)(?: (?:right now|now|overall|so far|this|this thing|at the moment|out there|` +
          String.raw`lately))*$`,
      ).test(line) ||
        (new RegExp(
          String.raw`\b(?:who|anyone|anybody) (?:is )?(?:\w+ )?(?:winning|ahead|leading|in the lead|on top|` +
            String.raw`losing|last|behind)\b|\bwho would win\b`,
        ).test(line) &&
          WAR.test(line)) ||
        (new RegExp(
          String.raw`\b(?:who|(?:which|what) (?:faction|side))\b.*\b(?:most|biggest|strongest|largest|smallest|` +
            String.raw`weakest|least|worst|winning|losing|ahead|leading)\b.*`,
        ).test(line) &&
          WAR.test(line)) ||
        new RegExp(
          String.raw`\bhow is the (?:war|galaxy|map)\b|\bgive me the standings\b|\bwhich (?:faction|` +
            String.raw`side) is (?:on top|winning|ahead|last)\b|\b(?:state|score|standings?|status) (?:of|in|` +
            String.raw`on) the (?:war|galaxy|map)\b`,
        ).test(line)),
    say: winning,
  },
  {
    move: 'facts.our_standing',
    is: (asked) =>
      (asked.names.sides[0] === 'Lattice' &&
        !named(asked) &&
        /\b(?:how (?:much|many|far|bad|big)|winning|losing|spread\w*|growing)\b/.test(asked.line) &&
        !/\b(?:kill|beat|health|hits?|shots?|kinds?|types?)\b/.test(asked.line)) ||
      (!named(asked) &&
        !/\b(?:there|on it|of it|that planet|this planet|more|until)\b/.test(asked.line) &&
        !!sideAsked(asked) &&
        (new RegExp(
          String.raw`\b(?:are|is) (?:\w+ ){1,2}(?:winning|losing|ahead|behind|doing (?:well|badly|good|bad|ok|` +
            String.raw`alright))\b.*\b(?:war|galaxy|map|overall)\b`,
        ).test(asked.line) ||
          (/\b(?:how (?:many|much|are|is|bad\w*|well|big)|what|do we have many|are we (?:losing|the biggest))\b/.test(
            asked.line,
          ) &&
            /\b(?:regions?|planets?|ground|territory|war|galaxy|map|faction|land)\b/.test(asked.line)))),
    say: ourShare,
  },
];
