// What things cost and what missions pay, from the shops' and the missions' own tables, and how many missions a price
// is.
import { drones, throwables, utilities } from '../../../shared/crew/supplies.ts';
import { challenges } from '../../../shared/commanders.ts';
import { priceOf, weaponPrice } from '../../../shared/crew/market.ts';
import { meleeIds, meleeOf } from '../../../shared/crew/melee.ts';
import { economy } from '../../../shared/crew/recruitRoster.ts';
import { findOdds } from '../../../shared/crew/weaponFind.ts';
import { creditsFor, findsAt, pile } from '../../../shared/missionPay.ts';
import { lootTier } from '../../../shared/loot.ts';
import { capacity, charterCost, frigateCost } from '../../../shared/union/catalog.ts';
import { INFLUENCE } from '../../../shared/war/war.ts';
import { type Asked, capital, count, listed, thousands, type Topic, withA } from './factsAsk.ts';
import { PARTS } from './factsGuns.ts';

const TIERS = [0, 1, 2, 3, 4] as const;
type Coin = 'Credits' | 'Shards' | 'Alloy';

/** Something with a price: what it is called, and what each grade of it costs, or its one price. */
interface Good {
  readonly name: string;
  readonly coin?: Coin;
  readonly cost: number | readonly (readonly [tier: number, cost: number])[];
}
const graded = (cost: (tier: number) => number, from = 0, to = 4) =>
  TIERS.slice(from, to + 1).map((tier) => [tier, cost(tier)] as const);

const armor = graded((tier) => priceOf({ kind: 'protection', id: 'fieldVest', name: '', tier }));
const blades = graded((tier) => priceOf({ kind: 'melee', id: 'estoc', name: '', tier }));
const guns = graded(weaponPrice, 1);
const fittings = graded((tier) => priceOf({ kind: 'part', id: 'grip', name: '', tier }), 1);
const issue = (id: 'medkit' | 'ammoCrate') =>
  ([1, 2] as const).map((tier) => [tier, priceOf({ kind: 'utility', id, tier, name: '' })] as const);
const drone = ([0, 1, 2] as const).map(
  (tier) => [tier, priceOf({ kind: 'utility', id: drones[0], tier, name: '' })] as const,
);
const thrown = ([0, 1, 2] as const).map(
  (tier) => [tier, priceOf({ kind: 'grenade', id: 'inferno', tier, name: '' })] as const,
);

const shards = (kind: 'outfit' | 'glyph' | 'skin') =>
  priceOf(kind === 'skin' ? { kind, id: 'dusk', name: '' } : { kind, id: 0, name: '' });

/** Both cost the same, so the line says which of them it is. */
const WORN = 'vest or helm';

const GOODS: readonly (readonly [move: string, is: RegExp, good: Good])[] = [
  [
    'price_item',
    /\b(?:medpatch|patch) case\b|\b(?:extra|4th|fourth) medpatch\b/,
    {
      name: 'Medpatch case',
      cost: priceOf({ kind: 'reserve', id: 'case', name: '' }),
    },
  ],
  ['price_item', /\bslings?\b/, { name: 'Frag sling', cost: priceOf({ kind: 'reserve', id: 'sling', name: '' }) }],
  [
    'price_item',
    /\bpouch(?:es)?\b|\b(?:more|extra) (?:frags?|grenades?)\b/,
    {
      name: 'Frag pouch',
      cost: priceOf({ kind: 'throwable', id: 'Frag', name: '' }),
    },
  ],
  ['price_item', /\bmedpatch(?:es)?\b|\bpatches\b/, { name: 'Medpatch', cost: issue('medkit') }],
  ['price_item', /\bammo (?:box|crate)(?:es|s)?\b/, { name: utilities.ammoCrate, cost: issue('ammoCrate') }],
  ['price_item', /\bmed drones?\b/, { name: utilities.medDrone, cost: drone }],
  ['price_item', /\bdrones?\b/, { name: utilities.supportDrone, cost: drone }],
  ['price_item', /\binfernos?\b/, { name: throwables.inferno, cost: thrown }],
  ['price_item', /\bvort(?:ex|exes|ices)\b/, { name: throwables.vortex, cost: thrown }],
  [
    'price_union',
    /\b(?:union|frigate) (?:ship|frigate)\b|\bfrigates?\b|\bunion vessel\b/,
    {
      name: 'Union frigate',
      cost: frigateCost,
    },
  ],
  ['price_union', /\bunions?\b|\bcharters?\b/, { name: 'Union charter', cost: charterCost }],
  [
    'price_looks',
    /\boutfits?\b|\buniforms?\b|\bclothes\b|\bcoats?\b/,
    {
      name: 'outfit',
      coin: 'Shards',
      cost: shards('outfit'),
    },
  ],
  [
    'price_looks',
    /\bglyphs?\b|\bbanners?\b/,
    {
      name: 'glyph',
      coin: 'Shards',
      cost: shards('glyph'),
    },
  ],
  [
    'price_looks',
    /\bfinish(?:es)?\b(?! the| a| it)|\bpaints?\b|\b(?:gun|weapon) skins?\b|\bskins?\b|\bcamos?\b/,
    {
      name: 'finish',
      coin: 'Shards',
      cost: shards('skin'),
    },
  ],
  [
    'price_recruit',
    new RegExp(
      String.raw`\brecruits?\b|\bhir(?:e|ing)\b|\b(?:new|another|more) (?:soldiers?|guys?|people|crew)\b|` +
        String.raw`\bsoldiers?\b|\b(?:second|third|2nd|3rd) guy\b|\bfill the squad\b`,
    ),
    {
      name: 'recruit',
      cost: economy.hire,
    },
  ],
  ['price_armor', /\b(?:vests?|armor|helms?|chest plates?)\b/, { name: WORN, cost: armor }],
  [
    'price_armor',
    new RegExp(
      String.raw`\bblades?\b|\bswords?\b|\b(?:${meleeIds.map((id) => meleeOf(id).name.toLowerCase()).join('|')})s?\b`,
    ),
    {
      name: 'blade',
      cost: blades,
    },
  ],
  [
    'price_item',
    new RegExp(`${PARTS.map(([shape]) => shape.source).join('|')}|\\b(?:attachments?|sights?)\\b`),
    {
      name: 'attachment',
      cost: fittings,
    },
  ],
  [
    'price_gun',
    /\bguns?\b|\bweapons?\b|\brifles?\b|\bcarbines?\b|\bsnipers?\b|\bshotguns?\b|\bhandguns?\b|\bpistols?\b/,
    {
      name: 'gun',
      cost: guns,
    },
  ],
];

const goodIn = ({ line, names }: Asked) =>
  GOODS.find(([, shape]) => shape.test(line)) ??
  (names.guns.length ? GOODS.find(([move]) => move === 'price_gun') : undefined);
/** A longer line than this says itself what it is about. */
const CARRIED = 9;
/** What is spoken of: in the line, or the last thing with a price before it. */
function goodAsked(asked: Asked) {
  const here = goodIn(asked);
  // "the cheaper one" and "is that free" are about something of theirs, and no price list answers them.
  const carries = /\b(?:it|that|this|them|ones?|a|an)\b/.test(asked.line) && asked.line.split(' ').length <= CARRIED;
  if (
    here ||
    !carries ||
    /\b(?:cheaper|dearer|free|left|is (?:that|it|this) (?:bad|good|ok|normal|a lot|much))\b/.test(asked.line)
  )
    return here;
  return asked.before.map((turn) => goodIn({ ...asked, line: turn.line, names: turn.names })).find(Boolean);
}

const PRICE = new RegExp(
  String.raw`\b(?:costs?|prices?|priced|pric(?:e)?y|expensive|cheap(?:er|est)?|free|set me back|afford|` +
    String.raw`credits?|shards?|charges?|going for|how much money|what do (?:i|you) pay|save for)\b`,
);
/** Words that ask a price only where nothing is being measured. */
const MAYBE = new RegExp(
  String.raw`\b(?:how much (?:is|are|for|do i need|does|do|to)|what do they want|what are they asking|` +
    String.raw`how much$|\w+ run me|what will|is \d+ (?:right|normal|fair))\b`,
);
const MEASURES = new RegExp(
  String.raw`\b(?:damage|health|hp|stamina|weigh|time|range|do|adds?|gives?|helps?|rounds?|shots?|hits?|` +
    String.raw`kick|change|recoil|reload)\b`,
);
/** A price asked for, and not a count of something else. */
const pricesIt = ({ line }: Asked) =>
  (PRICE.test(line) || (MAYBE.test(line) && !MEASURES.test(line.replace(/\bdo i need\b/, '')))) &&
  !/\b(?:paid|pays|earn|wins?|missions?|regions?|xp|levels?)\b/.test(line);

/** What Shards buy, where no one thing is named. */
const looks = (): readonly string[] => [
  `${shards('outfit')} Shards for an outfit, ${shards('glyph')} for a glyph and ${shards('skin')} for a finish. ` +
    'Only looks, all of it.',
];

/** "Yes" or "Not yet" before a price, where they say what they have. */
function enough({ line }: Asked, cost: number): string {
  const have = /\b(?:with|have|got|for) (\d{2,5})\b/.exec(line)?.[1];
  return have && /\b(?:can i|afford|enough)\b/.test(line) ? (+have >= cost ? 'Yes. ' : 'Not yet. ') : '';
}

function price(asked: Asked): readonly string[] | undefined {
  const good = goodAsked(asked)?.[2];
  if (!good) return undefined;
  const { cost, coin = 'Credits' } = good;
  const name = good.name === WORN ? (/\bhelms?\b/.test(asked.line) ? 'helm' : 'vest') : good.name;
  const many = Number(/\b(\d{1,2}) (?:\w+ )?(?:people|recruits?|soldiers?|guys|of them)\b/.exec(asked.line)?.[1] ?? 1);
  if (typeof cost === 'number' && many > 1)
    return [`${thousands(many * cost)} ${coin} for ${many}. That is ${cost} each.`];
  if (typeof cost === 'number')
    return [
      `${enough(asked, cost)}${thousands(cost)} ${coin} for ${withA(name)}.`,
      `${capital(withA(name))} is ${thousands(cost)} ${coin}.`,
    ];
  const own = cost.find(([tier]) => tier === asked.names.tier);
  if (own) return [`${enough(asked, own[1])}${thousands(own[1])} ${coin} for ${withA(`${lootTier(own[0])} ${name}`)}.`];
  const free =
    cost[0]![0] === 1 && (name === 'Medpatch' || name === utilities.ammoCrate) ? ' The Common one is free.' : '';
  if (cost.length < 4) return [`${listed(cost.map(([tier, each]) => `${each} for ${lootTier(tier)}`))}.${free}`];
  const [low, mid, top] = [cost[0]!, cost.find(([tier]) => tier === 2)!, cost.at(-1)!];
  return [
    `${enough(asked, low[1])}From ${low[1]} ${coin} for ${withA(lootTier(low[0]))} ${name}. ` +
      `${lootTier(mid[0])} is ${mid[1]}, ${lootTier(top[0])} ${thousands(top[1])}.`,
  ];
}

const pays = (level: number) => creditsFor(level, { primary: true, won: true });
/** The difficulty they name, or the one of the mission they are on. */
const levelAsked = ({ names, line, scene }: Asked): number | undefined => {
  const mission =
    scene.mission && /\b(?:this|our|tonight)\b/.test(line)
      ? challenges.findIndex((one) => one === scene.mission!.level)
      : -1;
  return names.levels[0] ?? (mission >= 0 ? mission : undefined);
};

function pay(asked: Asked): readonly string[] {
  const level = levelAsked(asked);
  if (/\b(?:split|shared?|everyone|everybody|each of us|same|less pay|bigger squad)\b/.test(asked.line))
    return [
      `Nobody splits it. Every commander gets the full amount, ${pays(level ?? 1)} on ${challenges[level ?? 1]}.`,
    ];
  if (
    new RegExp(
      String.raw`\b(?:nobody|no one|none|do not (?:get|make)|did not|die|died|dead|fail\w*|lose|left behind|` +
        String.raw`wipe\w*|leave early|quit)\b`,
    ).test(asked.line)
  ) {
    const mission = level ?? 1;
    const part = creditsFor(mission, { primary: true, won: false });
    return [`${part} on ${challenges[mission]} if the job is done but nobody gets out. Nothing if it is not done.`];
  }
  const [one, other] = asked.names.levels;
  if (one !== undefined && other !== undefined)
    return [
      `${pays(one)} on ${challenges[one]}, ${pays(other)} on ${challenges[other]}. Every commander gets that much.`,
    ];
  if (level !== undefined)
    return [
      `${pays(level)} Credits each on ${challenges[level]}, if somebody gets out.`,
      `${pays(level)} Credits on ${challenges[level]}. Get out, or it is a quarter.`,
    ];
  return [
    `${pays(0)} Credits on Easy, ${pays(1)} on Normal, ${pays(2)} on Hard. Brutal pays ${pays(3)}, Grim ${pays(4)}.`,
  ];
}

const AIM = /\b(?:for|to get|to earn|to afford|to buy|until|to reach|need|want|is|costs?) (?:\w+ ){0,3}?(\d{2,5})\b/;
/** What they say a mission brings them: "i make like 90 a run". */
const RATE =
  /\b(?:make|get|earn|getting|making)(?: \w+)? (\d{2,4})(?: credits)? (?:a|per|each|every) (?:run|mission|win|game)\b/;
/** How many missions a thing costs: a price they say or one the shops have, less what they have already. */
function runs(asked: Asked): readonly string[] | undefined {
  const { line, names } = asked;
  const good = goodAsked(asked)?.[2];
  const [listedCost, tier] = !good
    ? [undefined, undefined]
    : typeof good.cost === 'number'
      ? [good.cost, undefined]
      : ([...(good.cost.find(([each]) => each === names.tier) ?? good.cost[0]!)].reverse() as [number, number]);
  if (good?.coin === 'Shards') return undefined;
  const have = Number(/\b(?:i have|i got|got|have) (\d{1,5})\b/.exec(line)?.[1] ?? 0);
  const said = Number(AIM.exec(line.replace(/\b(?:i have|i got|got|have) \d+/, ''))?.[1] ?? 0);
  const rate = Number(RATE.exec(line)?.[1] ?? 0);
  const aim = said || (listedCost ?? 0);
  if (!aim) return undefined;
  const level = levelAsked(asked) ?? 1;
  const left = Math.max(0, aim - have);
  if (!left) return [`None. You have the ${thousands(aim)} already.`];
  if (rate) return [`${count(Math.ceil(left / rate), 'more run')}, at ${rate} each.`];
  const wins = Math.ceil(left / pays(level));
  const what =
    good && !said
      ? ` ${capital(withA(tier === undefined ? good.name : `${lootTier(tier)} ${good.name}`))} is ${thousands(aim)}.`
      : '';
  return [`${count(wins, 'win')} on ${challenges[level]}, at ${pays(level)} Credits each.${what}`];
}

const alloyAt = (level: number) => findsAt(level).alloy * pile.alloy;

function alloy(asked: Asked): readonly string[] {
  if (/\bshards?\b/.test(asked.line))
    return [`${pile.shards} Shards at a time, where there are any. Most missions have none.`];
  const level = levelAsked(asked);
  if (level !== undefined) return [`${alloyAt(level)} on ${challenges[level]}, if you find all of it.`];
  return [`${alloyAt(0)} on Easy, ${alloyAt(1)} on Normal, ${alloyAt(2)} on Hard. Grim hides ${alloyAt(4)}.`];
}

/** What changes from one difficulty to another, as far as pay and finds go. */
function harder({ names }: Asked): readonly string[] {
  const [a, b] = [...new Set(names.levels)].sort((x, y) => x - y);
  const high = b ?? (a === undefined || a === 0 ? 4 : a);
  const low = b === undefined ? (a === undefined || a === 0 ? 0 : a - 1) : a!;
  const rare = (level: number) => 100 - findOdds[level]![1];
  return [
    `${challenges[high]} pays ${pays(high)} to ${challenges[low]}'s ${pays(low)}. ` +
      `Alloy goes from ${alloyAt(low)} to ${alloyAt(high)}.`,
    `${pays(high)} Credits to ${pays(low)}. ` +
      `A gun you find is Rare or better ${rare(high)} times in 100, not ${rare(low)}.`,
  ];
}

function odds(asked: Asked): readonly string[] {
  const level = levelAsked(asked);
  const tier = asked.names.tier ?? 2;
  const chance = (difficulty: number) => 100 - (tier ? findOdds[difficulty]![tier - 1]! : 0);
  const what = tier === 4 ? 'an Isotope' : `${lootTier(tier)} or better`;
  if (level !== undefined) return [`${chance(level)} in 100 for ${what} on ${challenges[level]}.`];
  return [`${chance(0)} in 100 for ${what} on Easy, ${chance(1)} on Normal. ${chance(4)} on Grim.`];
}

function push({ names }: Asked): readonly string[] {
  const [low, high] = [...(names.levels.length > 1 ? names.levels : [1, names.levels[0] ?? 4])].sort((x, y) => x - y);
  const times = Math.round((INFLUENCE[high!]! / INFLUENCE[low!]!) * 10) / 10;
  return [`${times} times as much on ${challenges[high!]} as on ${challenges[low!]}. And only if you win.`];
}

const onlyLooks = (asked: Asked) =>
  !goodAsked(asked) && !asked.names.regions.length && /\b(?:shards|cosmetics?|looks?)\b/.test(asked.line) && asked.asks;
const GOOD_PRICE = (move: string): Topic => ({
  move: `facts.${move}`,
  is: (asked) => pricesIt(asked) && (goodAsked(asked)?.[0] === move || (move === 'price_looks' && onlyLooks(asked))),
  say: (asked) => (move === 'price_looks' && !goodAsked(asked) ? looks() : price(asked)),
});

export const PRICE_TOPICS: readonly Topic[] = [
  {
    move: 'facts.pay_runs',
    is: (asked) =>
      (RATE.test(asked.line) && /\bhow many\b/.test(asked.line)) ||
      (/\bhow many (?:more )?(?:\w+ )?(?:missions?|runs?|wins?|games?|flights?|times|ops|operations?|defenses?)\b/.test(
        asked.line,
      ) &&
        (!!goodAsked(asked) || /\b\d{2,5}\b/.test(asked.line)) &&
        !/\b(?:level|rank|promot\w*|trooper|corporal|sergeant|veteran|points?|front|bar)\b/.test(asked.line)),
    say: runs,
  },
  {
    move: 'facts.rare_odds',
    is: ({ line, names }) =>
      /\b(?:chance|chances|odds|how (?:often|likely|rare)|percent|drop rates?|likely|probability)\b(?! loot)/.test(
        line,
      ) &&
      (names.tier !== undefined ||
        /\bdrop (?:rates?|chance|odds)|(?:gun|loot) (?:odds|chances?|drops)\b/.test(line) ||
        /\b(?:good|better) (?:guns?|loot|weapons?|drops?)\b/.test(line)) &&
      /\b(?:guns?|weapons?|loot|drops?|finds?|find|get|cases?|on|chances?|how rare|falls?)\b/.test(line) &&
      !/\b(?:harder|shards?|credits|costs?|price|medpatch\w*|vests?|helms?)\b/.test(line),
    say: odds,
  },
  {
    move: 'facts.alloy_found',
    is: ({ line, names }) =>
      !names.regions.length &&
      /\b(?:alloy|shards?)\b/.test(line) &&
      /\b(?:how (?:much|many|often|do i (?:get|find))|where|drops?|drop rate|per (?:run|mission)|most|on|in)\b/.test(
        line,
      ) &&
      !/\b(?:costs?|price|buy|need|outfits?|finish|glyphs?|cosmetics?|upgrade|module|for (?:a|an)|i have)\b/.test(line),
    say: alloy,
  },
  {
    move: 'facts.front_push',
    is: ({ line }) =>
      /\b(?:how (?:much|many|far)|does|do|is|what|more)\b/.test(line) &&
      new RegExp(
        String.raw`\b(?:push(?:es)?|moves?|influence|counts?|helps?|(?:one|a|easy|hard|grim|brutal|` +
          String.raw`normal) (?:win|mission)|worth it)\b`,
      ).test(line) &&
      /\b(?:fronts?|bar|war|influence)\b/.test(line) &&
      !new RegExp(
        String.raw`\bwar (?:is |was )?worth it\b|\b(?:which|what|where|whats)\b.*\b(?:front|` +
          String.raw`fight)s?\b.*\b(?:most|first)\b|\bwould one mission\b`,
      ).test(line),
    say: push,
  },
  {
    move: 'facts.pay',
    is: (asked) =>
      (/\b(?:pays?|paid|paying|payout|reward|earn|make (?:on|per|for|from|a))\b/.test(asked.line) ||
        (/\bcredits\b/.test(asked.line) && /\b(?:get|give|gives|worth|wins?|runs?|missions?)\b/.test(asked.line))) &&
      (asked.asks || /\bget paid\b/.test(asked.line)) &&
      // "I have 140 credits, is that bad" asks after theirs, and not after the pay.
      !(
        /\b(?:have|got|made|at) (?:only |like |just )?\d+ credits\b/.test(asked.line) &&
        !/\b(?:what|how)\b/.test(asked.line)
      ) &&
      !/\bfronts?\b|\bhow many missions\b/.test(asked.line) &&
      !(goodAsked(asked) && !/\b(?:pays?|paid|paying|earn)\b/.test(asked.line)) &&
      (asked.names.levels.length > 0 ||
        new RegExp(
          String.raw`\bget paid if\b|\bif\b.*\bget paid\b|\b(?:split|share) the (?:pay|credits)\b|` +
            String.raw`\bwhat pays best\b|\bwhat do they pay us\b`,
        ).test(asked.line) ||
        new RegExp(
          String.raw`\b(?:missions?|operations?|defenses?|expeditions?|conquest|runs?|credits|win|this one|` +
            String.raw`nobody|no one|make it out|makes it out|gets? out)\b`,
        ).test(asked.line)) &&
      !/\bsounds?\b|\b(?:boss|job|salary|rent|bills?|shift|hourly)\b/.test(asked.line),
    say: pay,
  },
  ...['price_item', 'price_union', 'price_looks', 'price_recruit', 'price_armor', 'price_gun'].map(GOOD_PRICE),
  {
    move: 'facts.union_size',
    is: ({ line, asks }) =>
      asks &&
      /\bunions?\b/.test(line) &&
      /\b(?:how (?:big|many|large|full)|max|limit|size|cap|can (?:a|the|we|our)|does a|hold|fit)\b/.test(line) &&
      !/\b(?:credits|costs?|regions?|make a|free)\b/.test(line),
    say: () => [
      `${capacity} at most, players and AI commanders together.`,
      `Up to ${capacity}. A small one works fine too.`,
    ],
  },
  {
    move: 'facts.harder',
    is: ({ line, names }) =>
      (names.levels.length > 0 || /\bdifficulty|difficulties|harder (?:one|missions?|levels?)\b/.test(line)) &&
      !/\bhard (?:bits?|parts?|times?|days?|weeks?)\b/.test(line) &&
      new RegExp(
        String.raw`\b(?:change[sd]?|difference|different|harder|worse|compare|better (?:guns?|rewards?)|` +
          String.raw`going (?:to|from)|waste of time|what does \w+ do|better loot|worth it|more (?:credits|loot|` +
          String.raw`money)|what do (?:i|you|we) get|extra)\b`,
      ).test(line),
    say: harder,
  },
];
