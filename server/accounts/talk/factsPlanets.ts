// What the map says of a planet or a region: who holds it and by how much, whether that is control, what it still
// takes, where a named place lies and what is next to it.
import { hasGround, type Planet, PLANETS, type Terrain } from '../../../shared/war/galaxy.ts';
import { type Asked, called, capital, count, has, isNobody, listed, sideAsked, type Topic, verb } from './factsAsk.ts';
import { placeOf } from './sceneOf.ts';

const KINDS: Readonly<Record<Terrain, string>> = {
  frost: 'ice',
  cinder: 'volcanic',
  spore: 'forest',
  ocean: 'ocean',
  desert: 'desert',
  crystal: 'crystal',
  storm: 'storm',
  gas: 'gas giant',
};
/** How players ask for each. */
const WEATHER: readonly (readonly [RegExp, Terrain])[] = [
  [/\b(?:ice|icy|cold|snow\w*|frozen|frost)\b/, 'frost'],
  [/\b(?:volcan\w*|lava|fire|hot)\b/, 'cinder'],
  [/\b(?:forests?|trees|woods|jungle|green)\b/, 'spore'],
  [/\b(?:oceans?|sea|water|islands?)\b/, 'ocean'],
  [/\b(?:deserts?|sand\w*|dry|warm)\b/, 'desert'],
  [/\b(?:crystals?)\b/, 'crystal'],
  [/\b(?:storms?|stormy|lightning)\b/, 'storm'],
  [/\b(?:gas)\b/, 'gas'],
];

const nameOf = (id: string) => placeOf(id).planet;
const regionName = (id: string) => placeOf(id).region!;
const HOLDS = '(?:holds?|holding|held|has|have|got|owns?|owned|controls?|controlling|runs?|running|took|sits? on)';
const WHOSE = new RegExp(
  String.raw`\bwho(?: is| are| does| do| even| actually| currently| the hell)*(?: \w+)? ${HOLDS}\b|\bwhose\b|` +
    String.raw`\b(?:does|do|has|have|is) \w+(?: \w+)? still (?:have|hold|with)\b|` +
    String.raw`\b(?:which|what) (?:side|faction|team) (?:\w+ )?${HOLDS}\b|\b(?:split|breakdown)\b|` +
    String.raw`\bany(?:one|body)(?: \w+)? (?:holding|holds?)\b|^(?:\w+ ){0,2}did \w+ (?:take|lose|get)\b|` +
    String.raw`\bis it (?:just|all|only|mostly) \w+\b|\bstill true\b|` +
    String.raw`\bwho(?: is)? (?:on|in charge|winning|got|running)\b|` +
    String.raw`\b(?:is|are|was) (?:\w+ ){1,4}(?:ours|theirs|mine|lost|gone)\b`,
);
const STATE = new RegExp(
  String.raw`\b(?:how (?:is|did)|how are things|what is (?:going on|happening|the (?:situation|state|` +
    String.raw`status|score|deal))|status|state of|situation)\b`,
);
const CONTROL = /\b(?:(?<!crowd )control|controlled|controlling|dominat\w*|contested|unclaimed|majority)\b/;
/** "how many more do we need", with nothing after it. */
const STILL = /\bhow many more (?:do|does|until|till)(?: \w+){0,2}(?: need)?$/;
const ENOUGH = /\b(?:enough|magic number|cut it|counts?|nothing|we good|do it|be it|does it)\b/;
const OURS = /\b(?:ours|flips?|flipped|whole planet|take it)\b/;

/** The planet a question is about: one it names, the one of a region it names, or the last one spoken of. */
export function planetAsked({ names, before, line, scene }: Asked): Planet | undefined {
  const here = names.planets[0] ?? names.regions[0]?.split('/')[0];
  const then = before.map((turn) => turn.names.planets[0] ?? turn.names.regions[0]?.split('/')[0]).find(Boolean);
  const mission = /\b(?:here|this planet|our mission)\b/.test(line) ? scene.mission?.planet.toLowerCase() : undefined;
  return PLANETS.get(here ?? mission ?? then ?? '');
}
const names = ({ names: { planets, regions } }: Asked) => planets.length + regions.length > 0;

interface Standing {
  readonly name: string;
  readonly total: number;
  /** Everybody who has some of it, whoever has most first. */
  readonly sides: readonly (readonly [side: string, regions: number])[];
  readonly need: number;
}
export const needed = (total: number) => Math.floor(total / 2) + 1;

function standing(asked: Asked): Standing | undefined {
  const planet = planetAsked(asked);
  const held = planet && asked.scene.planets.find(({ name }) => name === nameOf(planet.id))?.held;
  if (!held) return undefined;
  const total = planet.regions.length;
  const sides = Object.entries(held)
    .filter(([, regions]) => regions > 0)
    .sort((a, b) => b[1] - a[1]);
  return { name: nameOf(planet.id), total, sides, need: needed(total) };
}

/** "We have 4 of 6 on Juniper. That is control." */
function held(asked: Asked): readonly string[] | undefined {
  const region = asked.names.regions[0];
  if (region) return regionHeld(asked, region);
  const plot = standing(asked);
  if (!plot) return undefined;
  const { name, total, sides, need } = plot;
  const [first, second] = sides;
  if (!first) return [`Nobody. All ${total} regions of ${name} are empty.`];
  const [top, most] = first;
  if (most === total) return [`${capital(has(top, asked))} all ${total} regions of ${name}.`];
  const lead = `${capital(has(top, asked))} ${most} of ${total} on ${name}`;
  const rest = second && `${capital(has(second[0], asked))} ${second[1]}.`;
  if (most >= need) return [`${lead}. That is control.`, `${lead}, which is control.${rest ? ` ${rest}` : ''}`];
  const level = sides.filter(([, n]) => n === most);
  if (level.length > 1)
    return [
      `Nobody has control of ${name}. ${capital(listed(level.map(([one]) => called(one, asked))))} have ${most} each.`,
    ];
  return [`Nobody has control. ${lead}.`, `${lead}. Control takes ${need}.`];
}

/** How many of a planet's regions one side has, and what that makes it. */
function share(asked: Asked): readonly string[] | undefined {
  const plot = standing(asked);
  const side = sideAsked(asked);
  if (!plot || !side) return held(asked);
  const n = plot.sides.find(([one]) => one === side)?.[1] ?? 0;
  const whom = called(side, asked);
  if (!n) return [`None. ${capital(has(side, asked))} nothing on ${plot.name}.`];
  const having = `${n} of ${plot.total} on ${plot.name}`;
  const tail = n >= plot.need ? `That is control.` : `Control takes ${plot.need}.`;
  return [`${having}. ${tail}`, `${capital(whom)} ${verb(side, asked, 'has', 'have')} ${having}.`];
}

/** Whether a side has control of a planet, and how far off it is. */
function controlled(asked: Asked): readonly string[] | undefined {
  const plot = standing(asked);
  if (!plot) return undefined;
  const side = sideAsked(asked);
  const top = plot.sides[0];
  if (/\bcontested\b/.test(asked.line) && top && top[1] < plot.need)
    return [`Yes. ${capital(has(top[0], asked))} the most, and that is only ${top[1]} of ${plot.total}.`];
  if (!side) return held(asked);
  const n = plot.sides.find(([one]) => one === side)?.[1] ?? 0;
  const having = `${capital(has(side, asked))} ${n} of ${plot.total} on ${plot.name}`;
  if (!n)
    return [
      `No. ${capital(has(side, asked))} nothing on ` +
        `${plot.name}.${top ? ` ${capital(has(top[0], asked))} ${top[1]} of ${plot.total}.` : ''}`,
    ];
  if (n === plot.total) return [`Yes, all of it. ${n} of ${n} on ${plot.name}.`];
  return n >= plot.need ? [`Yes. ${having}.`] : [`No. ${having}, and control takes ${plot.need}.`];
}

function missing(asked: Asked): readonly string[] | undefined {
  const sum = counted(asked);
  const plot = sum ? undefined : standing(asked);
  const side = sideAsked(asked) ?? asked.yours;
  const total = sum?.of ?? plot?.total;
  if (!total) return undefined;
  const have = sum?.have ?? plot!.sides.find(([one]) => one === side)?.[1] ?? 0;
  const [need, where] = [needed(total), plot ? ` on ${plot.name}` : ''];
  if (have >= need) return [`None. ${have} of ${total}${where} is control already.`];
  return [`${need - have} more. ${have} of ${total}${where} now, and control takes ${need}.`];
}

const PART = new RegExp(String.raw`\b(\d+) (?:regions?|places|spots)\b.*?\b${HOLDS}(?: only| just| like)? (\d+)\b`);
const WITH_OURS = /\b(\d+) regions?\b.*?\b(\d+) (?:are )?ours\b/;
const SHARE = /\b(\d+) (?:out )?(?:of|outta|from) (?:the )?(\d+)\b/;
const TURNED = new RegExp(
  String.raw`\b${HOLDS}(?: only| just| like)? (\d+)\b.*?\b(\d+) (?:regions?|places|spots|total)\b`,
);

/** What they say of a planet's regions themselves: "6 regions and we hold 3", "3 of 6". */
function counts(line: string): { readonly of: number; readonly have: number } | undefined {
  const [whole, few] = [PART.exec(line) ?? WITH_OURS.exec(line), SHARE.exec(line) ?? TURNED.exec(line)];
  const sum = whole ? { of: +whole[1]!, have: +whole[2]! } : few && { of: +few[2]!, have: +few[1]! };
  return sum && sum.have <= sum.of && sum.of > 1 && sum.of < 20 ? sum : undefined;
}
/** Only how many regions there are. */
const ALONE = /\b(\d+) regions?\b|\bplanet (?:with|of|has) (\d+)\b/;
const MORE = /\b(?:one|(\d)) more\b/;

/** The same with the regions they would win on top: "so one more and its ours". */
function counted({ line, before, names: named }: Asked) {
  const here = counts(line);
  if (here) return { ...here, added: 0 };
  if (named.planets.length || named.regions.length) return undefined;
  const then = before.filter(({ mine }) => !mine).map((turn) => ({ sum: counts(turn.line), turn }));
  const index = then.findIndex(({ sum }) => sum);
  if (index < 0) return undefined;
  const gained = [line, ...then.slice(0, index).map(({ turn }) => turn.line)]
    .map((text) => MORE.exec(text))
    .find(Boolean);
  const added = gained ? Number(gained[1] ?? 1) : /\b(?:works|win it|take it|get it)\b/.test(line) ? 1 : 0;
  return { of: then[index]!.sum!.of, have: then[index]!.sum!.have + added, added };
}

function rule(asked: Asked): readonly string[] {
  const sum = counted(asked);
  if (/\bdominat/.test(asked.line) && /\bcontrol/.test(asked.line))
    return ['Control is more than half its regions. Dominated is all of them.'];
  const of_ = ALONE.exec(asked.line);
  if (!sum && of_) return [`${needed(+(of_[1] ?? of_[2])!)} of ${of_[1] ?? of_[2]}. It has to be more than half.`];
  if (!sum)
    return [
      'More than half its regions. Half is not enough.',
      'Over half the regions on a planet. Lose one too many and it is gone again.',
    ];
  const { of, have } = sum;
  const need = needed(of);
  if (have >= of) return [`All ${of}. That is past control, the map calls it dominated.`];
  if (have >= need) return [`Yes. ${have} of ${of} is more than half, so that is control.`];
  const half = have * 2 === of ? ' is only half' : '';
  return [`Not yet. ${have} of ${of}${half}, and control takes ${need}.`];
}

function regionHeld(asked: Asked, id: string): readonly string[] | undefined {
  const side = asked.scene.regions?.[id];
  if (!side) return undefined;
  const { planet, region } = placeOf(id);
  if (isNobody(side)) return [`Nobody. ${region} on ${planet} is empty.`];
  const front = asked.fronts.find((one) => one.planet === planet && one.region === region);
  const now = `${capital(has(side, asked))} ${region}, on ${planet}.`;
  return front ? [`${now} It is being fought over.`] : [now];
}

const gas = (asked: Asked) => planetAsked(asked)?.terrain === 'gas';

const inKind = (kind: Terrain) =>
  [...PLANETS.values()].filter(({ terrain }) => terrain === kind).map(({ id }) => nameOf(id));

/** Every planet of the kind of land they name. */
function ofKind({ line }: Asked): readonly string[] | undefined {
  const kind = WEATHER.find(([shape]) => shape.test(line))?.[1];
  if (!kind) return undefined;
  const all = inKind(kind);
  return [`${all.length} of them: ${listed(all)}.`];
}

function kindOf(asked: Asked): readonly string[] | undefined {
  const planet = planetAsked(asked);
  if (!planet || !names(asked)) return ofKind(asked) ?? undefined;
  const [name, kind] = [nameOf(planet.id), KINDS[planet.terrain]];
  if (planet.terrain === 'gas') return [`A gas giant. Nobody lands on ${name}.`];
  const other = WEATHER.find(([asks]) => asks.test(asked.line))?.[1];
  const word = `${name} is ${kind === 'ice' || kind === 'ocean' ? 'an' : 'a'} ${kind} planet.`;
  return other ? [`${other === planet.terrain ? 'Yes.' : 'No.'} ${word}`] : [word];
}

function regionsOf(asked: Asked): readonly string[] | undefined {
  const planet = planetAsked(asked);
  if (!planet) return undefined;
  const all = planet.regions.map(regionName);
  const some = all.slice(0, 3);
  return [
    `${all.length} on ${nameOf(planet.id)}: ${some.join(', ')}${all.length > 3 ? ` and ${all.length - 3} more` : ''}.`,
  ];
}

const near = (asked: Asked): readonly string[] | undefined => {
  const planet = planetAsked(asked);
  return (
    planet && [
      `${listed(planet.borders.map(nameOf))} ${planet.borders.length > 1 ? 'border' : 'borders'} ${nameOf(planet.id)}.`,
    ]
  );
};

export const PLANET_TOPICS: readonly Topic[] = [
  {
    move: 'facts.place_where',
    is: ({ names: { regions, planets }, line }) =>
      regions.length > 0 &&
      (planets.length > 0
        ? /^(?:\w+ ){0,2}is\b.* (?:on|in|part of)\b/
        : /\b(?:where|(?:what|which) (?:planet|world)|a planet|on (?:what|which))\b/
      ).test(line),
    say: ({ names: { regions } }) => {
      if (!regions.length) return undefined;
      const { planet, region } = placeOf(regions[0]!);
      const more = PLANETS.get(regions[0]!.split('/')[0]!)!.regions.length;
      return [`${planet}. ${region} is one of its ${more} regions.`, `On ${planet}.`];
    },
  },
  {
    move: 'facts.control_need',
    is: (asked) =>
      (new RegExp(
        String.raw`\b(?:how (?:many|much|far|close)|what do we)\b.*\b(?:more|away|off|from|short|need|needs|` +
          String.raw`needed|left|take|to|until|before)\b`,
      ).test(asked.line) &&
        (CONTROL.test(asked.line) || OURS.test(asked.line) || STILL.test(asked.line)) &&
        !!(counted(asked) ?? planetAsked(asked))) ||
      (names(asked) &&
        new RegExp(
          String.raw`\bneed\b.*\b(?:more|another)\b|\bhow (?:many|far)\b.*\b(?:more|short|away|have to take|` +
            String.raw`still need)\b|\bwhat (?:would|do|is)\b.*\b(?:take to|still need|missing)\b|\bone (?:short|` +
            String.raw`more)\b`,
        ).test(asked.line) &&
        !/\b(?:hours?|time|long|missions?|wins?|credits?)\b/.test(asked.line)),
    say: missing,
  },
  {
    move: 'facts.control_rule',
    is: (asked) =>
      (!!counts(asked.line) && (CONTROL.test(asked.line) || OURS.test(asked.line) || ENOUGH.test(asked.line))) ||
      (!!counts(asked.line) && !names(asked) && asked.asks && /\b(?:cut it|ok|fine|magic number)\b/.test(asked.line)) ||
      (ALONE.test(asked.line) &&
        !names(asked) &&
        asked.asks &&
        (CONTROL.test(asked.line) || ENOUGH.test(asked.line))) ||
      (!names(asked) &&
        ((asked.asks &&
          CONTROL.test(asked.line) &&
          new RegExp(
            String.raw`\b(?:counts?|means?|work|works|need|needs?|take|takes|get|half|enough|difference|planet|` +
              String.raw`regions?|percent|majority|what is control)\b`,
          ).test(asked.line) &&
          (!sideAsked(asked) || /\bhow do we get\b/.test(asked.line))) ||
          (asked.asks &&
            new RegExp(
              String.raw`\b(?:all|every) (?:the )?regions?\b.*\b(?:need|most|ours|control)\b|\bneed (?:all|` +
                String.raw`every)\b.*\bregions?\b`,
            ).test(asked.line)) ||
          (!!counted(asked) &&
            ((MORE.test(asked.line) && /\b(?:ours|mine|control|it|done|enough)\b/.test(asked.line)) ||
              /\bwhat (?:are|do) we (?:at|have|on|up to)\b/.test(asked.line))))),
    say: rule,
  },
  {
    move: 'facts.planet_regions',
    is: (asked) =>
      names(asked) &&
      !sideAsked(asked) &&
      new RegExp(
        String.raw`\b(?:how many|what|which|list|name|tell me|more than \d|\d or \d)\b.*\b(?:regions?|places|` +
          String.raw`areas|zones|sites)\b`,
      ).test(asked.line) &&
      !new RegExp(String.raw`\b(?:${HOLDS}|left|free|empty)\b`).test(asked.line.replace(/\b(?:has|have|got)\b/g, '')),
    say: regionsOf,
  },
  {
    move: 'facts.planet_land',
    is: (asked) =>
      names(asked) &&
      /\b(?:land|landable|landing|drop|go down|set down|go to|have ground|walk on|set foot|do a mission)\b/.test(
        asked.line,
      ) &&
      (asksIf(asked) || /\bwhy\b/.test(asked.line)),
    say: (asked) => {
      const planet = planetAsked(asked);
      if (!planet) return [`On any planet but the gas giants: ${listed(inKind('gas'))}.`];
      const name = nameOf(planet.id);
      if (gas(asked)) return [`No. ${name} is a gas giant, so nobody lands there.`];
      const open = asked.fronts.filter((front) => front.planet === name && hasGround(planet.regions[0]!)).length;
      return open
        ? [`Yes. ${name} has ${count(open, 'open fight')} to land at.`]
        : [`It has ground, but no open fight right now. So nothing to fly there.`];
    },
  },
  {
    move: 'facts.planet_count',
    is: (asked) =>
      (names(asked) || (/\b(?:there|on it|of it)\b/.test(asked.line) && !!planetAsked(asked))) &&
      /\bhow (?:many|much)\b|\bwhats? (?:is )?our count\b|\b(?:\d or \d|more) regions\b.*\b(?:we|they|them)\b/.test(
        asked.line,
      ) &&
      !/\b(?:credits?|hours?|time|long|people|waves?|fronts?|fights?|battles?)\b/.test(asked.line),
    say: share,
  },
];

/** These are tried after the war's own, whose fights are about a place too. */
export const HOLDER_TOPICS: readonly Topic[] = [
  {
    move: 'facts.planet_control',
    is: (asked) =>
      !asked.names.regions.length &&
      !!planetAsked(asked) &&
      (names(asked) || /\b(?:it|there|that|planet)\b/.test(asked.line)) &&
      !/\bwho\b/.test(asked.line) &&
      (CONTROL.test(asked.line) || /\b(?:is|are) (?:\w+ ){1,3}(?:ours|mine)\b/.test(asked.line)),
    say: controlled,
  },
  {
    move: 'facts.planet_holder',
    is: (asked) =>
      (WHOSE.test(asked.line) &&
        (names(asked) || (/\b(?:it|there|that)\b/.test(asked.line) && !!planetAsked(asked)))) ||
      (names(asked) && !asked.names.regions.length && STATE.test(asked.line)) ||
      (asked.names.regions.length > 0 && CONTROL.test(asked.line)),
    say: held,
  },
  {
    move: 'facts.planet_near',
    is: (asked) =>
      names(asked) &&
      new RegExp(
        String.raw`\b(?:borders?|bordering|next to|near|nearby|nearest|neighbou?rs?|beside|next door|` +
          String.raw`touch(?:es)?|close to|(?:is|planets) around)\b`,
      ).test(asked.line) &&
      !/\bclose to (?:\w+ing|control)\b/.test(asked.line),
    say: near,
  },
  {
    move: 'facts.planet_kind',
    is: (asked) =>
      (names(asked) &&
        !asked.names.regions.length &&
        (/\bwhat (?:kind|type|sort)\b|\bwhat is \w+ like\b/.test(asked.line) ||
          (asksIf(asked) && WEATHER.some(([kind]) => kind.test(asked.line))))) ||
      (/\b(?:which|what|any|how many|list)\b.*\b(?:planets?|worlds?)\b|\bplanets? (?:is|are)\b/.test(asked.line) &&
        WEATHER.some(([kind]) => kind.test(asked.line))),
    say: kindOf,
  },
];

/** A question for a yes or a no. */
function asksIf({ line }: Asked): boolean {
  return /^(?:\w+ ){0,3}(?:is|are|can|could|do|does|will|may)\b/.test(line);
}
