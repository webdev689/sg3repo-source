// What a gun, a blade or a vest does, from the armory's own tables, and how two of them compare. Every foundry's five
// guns have the same numbers by their place, so a "sniper" with no name is the player's own foundry's.
import { type Archetype, archetypesFor, type Foundry, weaponStats } from '../../../shared/armory.ts';
import { bonus, hardware, isPart } from '../../../shared/crew/cargo.ts';
import { meleeIds, meleeOf } from '../../../shared/crew/melee.ts';
import { protection, protectionName, protectionSlot, protectionStats } from '../../../shared/crew/protection.ts';
import { lootTier } from '../../../shared/loot.ts';
import { type Asked, capital, foundryOf, type Topic, withA } from './factsAsk.ts';
import { type Gun, gunOf } from './factsNames.ts';

const FAMILY = ['carbine', 'heavy carbine', 'sniper', 'shotgun', 'handgun'];
const FIRE: Readonly<Record<Archetype, string>> = { low: 'slow', medium: 'medium', high: 'fast', burst: 'burst' };
type Stats = ReturnType<typeof weaponStats>;
type Stat = keyof Stats;

const fires = ({ model }: Gun) => archetypesFor(model * 2);
/** What its numbers are given for where nobody says how it fires: the first the armory lists. */
const standard = (gun: Gun) => fires(gun)[0]!;
const statsOf = ({ model }: Gun, fire: Archetype) => weaponStats(model * 2, fire);
const vents = ({ foundry }: Gun) => foundry === 'Crimson';

/** A gun by its maker's name for it, or the player's own foundry's of that kind. */
function gunsAsked({ names, before, ...asked }: Asked): readonly Gun[] {
  const own = foundryOf({ names, before, ...asked }) ?? 'Crimson';
  const foundry =
    names.sides.find((side): side is Foundry => /^(?:Crimson|Jovian|Saturnian|Dorset)$/.test(side)) ?? own;
  const here = [...names.guns, ...(names.guns.length ? [] : names.models.map((model) => gunOf(foundry, model)))];
  if (here.length) return here;
  for (const turn of before) {
    if (turn.names.guns.length) return turn.names.guns;
    if (turn.names.models.length) return turn.names.models.map((model) => gunOf(own, model));
  }
  return [];
}
const gunHere = ({ names }: Asked) => names.guns.length + names.models.length > 0;
/** A gun named now, or one spoken of that "it" still means. */
const gunMeant = (asked: Asked) =>
  gunHere(asked) ||
  ((/\b(?:it|its|that|this|them|ones?)\b/.test(asked.line) || asked.line.split(' ').length <= 4) &&
    gunsAsked(asked).length > 0);

/** "14 a round on medium fire, 10 on fast, 20 on burst", or only the kind of fire they ask for. */
function byFire(gun: Gun, asked: Asked, stat: Stat, unit: (n: number) => string): string {
  const some = firesAsked(gun, asked);
  return (some.length ? some : fires(gun))
    .map(
      (fire, index) =>
        `${index ? statsOf(gun, fire)[stat] : unit(statsOf(gun, fire)[stat])} on ${FIRE[fire]}${index ? '' : ' fire'}`,
    )
    .join(', ');
}

const one =
  (stat: Stat, unit: (n: number) => string, more?: (gun: Gun, asked: Asked) => string | undefined) =>
  (asked: Asked) => {
    const [gun] = gunsAsked(asked);
    if (!gun) return undefined;
    const say = `${byFire(gun, asked, stat, unit)}.`;
    const rest = more?.(gun, asked);
    return [`${say}${rest ? ` ${rest}` : ''}`, `${gun.name}: ${say}`];
  };

function magazine(asked: Asked): readonly string[] | undefined {
  const [gun] = gunsAsked(asked);
  if (!gun) return undefined;
  const fire = firesAsked(gun, asked)[0] ?? standard(gun);
  const { mag, capacity } = statsOf(gun, fire);
  if (vents(gun)) return [`No magazine. ${gun.name} runs on heat, so you vent it. ${capacity} rounds in all.`];
  return [`${mag} in the magazine, ${capacity} in all. That is ${gun.name} on ${FIRE[fire]} fire.`];
}

function about(asked: Asked): readonly string[] | undefined {
  const [gun] = gunsAsked(asked);
  if (!gun) return undefined;
  const { damage, range } = statsOf(gun, standard(gun));
  const { models, sides } = asked.names;
  const guess =
    /^(?:\w+ ){0,2}is\b/.test(asked.line) && asked.names.guns.length > 0 ? (models[0] ?? sides[0]) : undefined;
  const yes = guess === undefined ? '' : guess === gun.model || guess === gun.foundry ? 'Yes. ' : 'No. ';
  return [
    `${yes}${gun.foundry}'s ${FAMILY[gun.model]}. ` +
      `${damage} a round on ${FIRE[standard(gun)]} fire, good to ${range} m.`,
  ];
}

const perSecond = ({ damage, rpm }: Stats) => Math.round((damage * rpm) / 60);

/** Which of two guns does more of what they ask about, and by how much. */
function compare(asked: Asked): readonly string[] | undefined {
  const [first, second] = gunsAsked(asked);
  if (!first || !second) return undefined;
  if (first.model === second.model) {
    const { damage, rpm } = statsOf(first, standard(first));
    const differ =
      vents(first) || vents(second) ? ` ${vents(first) ? first.name : second.name} vents, the other reloads.` : '';
    return [`Same numbers, ${damage} a round at ${rpm} a minute.${differ || ' They only differ in how they fire.'}`];
  }
  const [a, b] = [first, second].map((gun) => ({
    name: gun.name,
    ...statsOf(gun, firesAsked(gun, asked)[0] ?? standard(gun)),
  })) as [Stats & { name: string }, Stats & { name: string }];
  const better = <T extends Stats & { name: string }>(stat: Stat): readonly [T, T] =>
    (a[stat] >= b[stat] ? [a, b] : [b, a]) as unknown as readonly [T, T];
  if (/\b(?:range|reach|far|further|farther|longer|distance)\b/.test(asked.line)) {
    const [far, near] = better('range');
    return [`${far.name}. ${far.range} m to ${near.range} for ${near.name}.`];
  }
  if (/\b(?:faster|fire rate|quicker)\b/.test(asked.line)) {
    const [fast, slow] = better('rpm');
    return [`${fast.name}. ${fast.rpm} rounds a minute to ${slow.rpm}.`];
  }
  if (/\b(?:magazine|ammo|rounds)\b/.test(asked.line)) {
    const [more, less] = better('capacity');
    return [`${more.name}. ${more.capacity} rounds in all to ${less.capacity}.`];
  }
  const [hard, soft] = better('damage');
  return [
    `${hard.name} hits for ${hard.damage}, ${soft.name} for ${soft.damage}. ` +
      `${soft.rpm > hard.rpm ? `${soft.name} fires faster, ${soft.rpm} a minute to ${hard.rpm}.` : ''}`.trim(),
    `${hard.damage} a round to ${soft.damage} for ${soft.name}. ` +
      `By the second it is ${perSecond(hard)} to ${perSecond(soft)}.`,
  ];
}

const FARTHEST = /\b(?:range|far|furthest|farthest|longest|distance|reach(?:es)?)\b/;
/** Every gun on every kind of fire it has, for the most or least of something. */
const ALL = FAMILY.flatMap((_name, model) =>
  archetypesFor(model * 2).map((fire) => ({ model, fire, ...weaponStats(model * 2, fire) })),
);
const most = (stat: Stat, among = ALL) => among.reduce((best, each) => (each[stat] > best[stat] ? each : best));
const ownGun = (asked: Asked, model: number) => gunOf(foundryOf(asked) ?? 'Crimson', model).name;
const oursIs = (asked: Asked, model: number) =>
  `${foundryOf(asked) === asked.mine ? 'Ours' : 'Yours'} is ${ownGun(asked, model)}`;

function topGun(asked: Asked): readonly string[] {
  const { line } = asked;
  if (FARTHEST.test(line)) {
    const top = most('range');
    return [`The ${FAMILY[top.model]}, good to ${top.range} m on ${FIRE[top.fire]} fire. ${oursIs(asked, top.model)}.`];
  }
  if (/\b(?:fastest|fires? fast|fire rate|quickest)\b/.test(line)) {
    const top = most('rpm');
    return [`${top.rpm} a minute, the ${FAMILY[top.model]} on ${FIRE[top.fire]} fire. ${oursIs(asked, top.model)}.`];
  }
  if (/\b(?:biggest|largest|most) (?:magazine|ammo|rounds)\b/.test(line)) {
    const top = most('mag');
    return [`${top.mag} rounds, the ${FAMILY[top.model]} on ${FIRE[top.fire]} fire. ${oursIs(asked, top.model)}.`];
  }
  const top = most('damage');
  return [`${top.damage} a round, the ${FAMILY[top.model]} on ${FIRE[top.fire]} fire. ${oursIs(asked, top.model)}.`];
}

const forArmor = () => most('damage');
const forCrowds = () => most('mag');

const ARMOR_TOPICS: readonly Topic[] = [
  {
    move: 'facts.gun_armor',
    is: ({ line }) =>
      /\b(?:what|which|whats|best|good|right|bring|take|use|need|suits?|any|or|for|goes)\b|\bwhich gun\b/.test(line) &&
      /\b(?:best thing|what do (?:you|i|we) bring|guns?|weapon|weapons|sniper|shotgun|carbine|fire|rifle)\b/.test(
        line,
      ) &&
      new RegExp(
        String.raw`\b(?:(?:armor|armored)(?! vest)|bulwarks?|big (?:ones?|guys?|things?|enemies)|armor duty|` +
          String.raw`heav(?:y|ies)|tank\w*|boss\w*)\b`,
      ).test(line) &&
      !/\b(?:heavy carbine|(?:for|on|vs|against) (?:crowds?|swarms?)|cost|price|vests?|helms?|credits)\b/.test(line),
    say: (asked) => {
      const top = forArmor();
      const shot = most(
        'damage',
        ALL.filter(({ model }) => model === 3),
      );
      return [
        `${ownGun(asked, top.model)}, ${top.damage} a round on ${FIRE[top.fire]} fire. ` +
          `${ownGun(asked, shot.model)} up close, ${shot.damage}.`,
      ];
    },
    why: () => {
      const top = forArmor();
      return `On a Bulwark only the shoulders and the core count. You get few clean shots, so make each ${top.damage}.`;
    },
  },
  {
    move: 'facts.gun_crowd',
    is: ({ line, asks }) =>
      asks &&
      /\b(?:what|which|best|good|right|bring|take|use|need|suits?|for|or)\b/.test(line) &&
      !/\bfor armor\b/.test(line) &&
      /\b(?:best thing|what do (?:you|i|we) bring|guns?|weapon|weapons|carbine|shotgun|fire|rifle)\b/.test(line) &&
      new RegExp(
        String.raw`\b(?:crowds?|swarms?|groups?|hordes?|waves?|lots of|loads of|skitterlings?|skitters?|` +
          String.raw`little ones?|small (?:fast )?ones?|packs|(?:many|weak) enemies)\b`,
      ).test(line),
    say: (asked) => {
      const top = forCrowds();
      return [
        `${ownGun(asked, top.model)}. ${top.rpm} rounds a minute and ${top.capacity} in all.`,
        `The ${FAMILY[top.model]} on ${FIRE[top.fire]} fire, ${top.rpm} a minute. ${oursIs(asked, top.model)}.`,
      ];
    },
    why: () =>
      `Small ones die to a few rounds. ` +
      `${forArmor().damage} on one Skitterling is a waste, and the next is already there.`,
  },
];

const LESS: readonly RegExp[] = [/\bdamage\b/, /\bhits?\b/];
/** The kinds of fire they name that the gun has: none of them means all. */
const firesAsked = (gun: Gun, { names }: Asked) => fires(gun).filter((fire) => names.fires.includes(fire));
const SAYS_DAMAGE = (line: string) => LESS.some((shape) => shape.test(line)) || /\bhow (?:hard|strong)\b/.test(line);

const BLADES: readonly (readonly [RegExp, (typeof meleeIds)[number]])[] = [
  [/\bhonou?rblades?\b/, 'honorblade'],
  [/\b(?:shanks?|shiv)\b/, 'shiv'],
  [/\bcleavers?\b/, 'cleaver'],
  [/\bestocs?\b/, 'estoc'],
];

function blade({ line, names }: Asked): readonly string[] {
  const id = BLADES.find(([shape]) => shape.test(line))?.[1];
  if (!id) {
    const all = meleeIds.map((each) => meleeOf(each));
    const hard = all.reduce((best, each) => (each.heavy.damage > best.heavy.damage ? each : best));
    const own = meleeOf('honorblade');
    return [`${hard.heavy.damage} on a heavy swing, the ${hard.name}. The ${own.name} does ${own.heavy.damage}.`];
  }
  const { name, quick, heavy } = meleeOf(id, names.tier ?? 0);
  return [
    `${quick.damage} quick, ${heavy.damage} heavy, and it reaches ${quick.reach} ` +
      `m.${names.tier ? ` That is ${withA(lootTier(names.tier))} ${name}.` : ''}`,
  ];
}

const signed = (n: number, what: string) => (n ? `${Math.abs(n)} ${n > 0 ? 'more' : 'less'} ${what}` : '');

function worn({ line, names }: Asked): readonly string[] {
  const slot = /\bhelms?\b/.test(line) ? 'headgear' : 'armor';
  const pieces = protection.filter((id) => protectionSlot(id) === slot);
  const kind = pieces.find((id) => line.includes(id.replace(/Vest|Helm/, '')));
  const tier = names.tier ?? 0;
  const tell = (id: (typeof protection)[number]) => {
    const { hp, stamina } = protectionStats(id, tier);
    return [signed(hp, 'health'), signed(stamina, 'stamina')].filter(Boolean).join(', ');
  };
  const grade = lootTier(tier);
  if (kind) return [`${capital(tell(kind))} on ${withA(grade)} one.`];
  const [, field, siege] = pieces;
  return [
    `${capital(tell(field!))} for ${withA(grade)} ${protectionName(field!)}. ` +
      `${protectionName(siege!)}: ${tell(siege!)}.`,
  ];
}

function part({ line, names }: Asked): readonly string[] | undefined {
  const id = PARTS.find(([shape]) => shape.test(line))?.[1];
  if (!id || !isPart(id)) return undefined;
  const tier = names.tier ?? 0;
  const does = {
    recoil: 'less recoil',
    spread: 'less spread',
    range: 'more range',
    mag: 'more in the magazine',
    reload: 'faster reload',
  }[hardware[id][2]];
  return [`${bonus(id, tier)} percent ${does} on a ${lootTier(tier)} one. Better grades give up to ${bonus(id, 4)}.`];
}
export const PARTS: readonly (readonly [RegExp, string])[] = [
  [/\blasers?\b/, 'laser'],
  [/\bred dots?\b|\bdot sight\b/, 'dot'],
  [/\bscopes?\b|\blong range sight\b/, 'scope'],
  [/\boptics?\b/, 'optic'],
  [/\bextended (?:magazine|clip)s?\b|\bbigger magazine\b/, 'extended'],
  [/\blight magazine\b/, 'light'],
  [/\bgrips?\b(?! trait)/, 'grip'],
];

export const GUN_TOPICS: readonly Topic[] = [
  ...ARMOR_TOPICS,
  {
    move: 'facts.gun_compare',
    is: (asked) =>
      gunsAsked(asked).length > 1 &&
      (asked.names.guns.length + asked.names.models.length > 1 ||
        /\b(?:which|better|harder|faster|differen(?:ce|t)|them|two)\b/.test(asked.line)) &&
      new RegExp(
        String.raw`\b(?:or|vs|versus|than|better|compare[ds]?|difference|different|between|harder|stronger|` +
          String.raw`faster|against|and|which|over|to|versus)\b`,
      ).test(asked.line),
    say: compare,
    why: () => 'Only going by the numbers. Aim matters more than either of them.',
  },
  {
    move: 'facts.part_worth',
    is: ({ line }) =>
      PARTS.some(([shape]) => shape.test(line)) &&
      /\b(?:what|how much|does|do|worth|good|help|point)\b/.test(line) &&
      !/\b(?:cost|costs|price|credits|buy)\b/.test(line),
    say: part,
  },
  {
    move: 'facts.gun_rate',
    is: (asked) =>
      gunMeant(asked) &&
      asked.asks &&
      new RegExp(
        String.raw`\b(?:fire rate|how (?:fast|quick|slow|rapid)|rate of fire|speed of fire|(?:rounds|shots|` +
          String.raw`bullets) (?:a|per) minute|shoots? fast|fast firing)\b`,
      ).test(asked.line) &&
      !/\breload\w*|\bvent\w*/.test(asked.line),
    say: one('rpm', (n) => `${n} a minute`),
  },
  {
    move: 'facts.gun_mag',
    is: (asked) =>
      gunMeant(asked) &&
      asked.asks &&
      /\b(?:magazine|ammo|(?:how many|total) (?:rounds|shots|bullets|shells)|rounds (?:in|does)|holds?)\b/.test(
        asked.line,
      ),
    say: magazine,
  },
  {
    move: 'facts.gun_range',
    is: (asked) =>
      gunMeant(asked) &&
      asked.asks &&
      /\b(?:range|how (?:far|close)|far away|reach(?:es)?|distance|meters|metres)\b/.test(asked.line),
    say: one(
      'range',
      (n) => `${n} m`,
      () => 'Past that it fades.',
    ),
  },
  {
    move: 'facts.gun_reload',
    is: (asked) =>
      gunMeant(asked) &&
      asked.asks &&
      /\b(?:reloads?|reloading|vents?|venting)\b/.test(asked.line) &&
      !/\bor reload\b/.test(asked.line),
    say: (asked) => {
      const [gun] = gunsAsked(asked);
      if (!gun) return undefined;
      const { reload } = statsOf(gun, firesAsked(gun, asked)[0] ?? standard(gun));
      if (vents(gun)) return [`${reload} seconds to vent. It has no magazine to change.`];
      return [`${reload} seconds for ${gun.name}. Count it out before you step out.`];
    },
  },
  {
    move: 'facts.gun_damage',
    is: (asked) =>
      gunMeant(asked) &&
      ((asked.asks && SAYS_DAMAGE(asked.line) && !/\bpoints?\b/.test(asked.line)) ||
        (asked.names.fires.length > 1 && /\b(?:difference|better|versus|vs|or)\b/.test(asked.line))),
    say: one('damage', (n) => `${n} a round`),
  },
  {
    move: 'facts.gun_most',
    is: ({ line, asks, names }) =>
      asks &&
      !names.guns.length &&
      /\b(?:guns?|weapons?|(?:which|what|the) one|model|what (?:reaches|hits|fires))\b/.test(line) &&
      (new RegExp(
        String.raw`\b(?:most powerful|top damage|quickest|biggest gun|hits? (?:the )?hard(?:est)?|(?:most|` +
          String.raw`highest|best|max) (?:damage|ammo|rounds|fire rate)|strongest|fastest|hardest|(?:biggest|` +
          String.raw`largest) magazine)\b`,
      ).test(line) ||
        (FARTHEST.test(line) && /\b(?:what|which|best|longest|furthest|farthest)\b/.test(line))),
    say: topGun,
    why: () => 'Only going by the numbers. A gun you hit with beats a better one you do not.',
  },
  {
    move: 'facts.blade_damage',
    is: ({ line }) =>
      (BLADES.some(([shape]) => shape.test(line)) || /\b(?:blades?|melee|swords?|knife)\b/.test(line)) &&
      (SAYS_DAMAGE(line) || /\b(?:reach|stronger|best|heavy|better|hardest)\b/.test(line)) &&
      !/\b(?:cost|costs|price|credits)\b/.test(line),
    say: blade,
  },
  {
    move: 'facts.armor_worth',
    is: ({ line }) =>
      /\b(?:vests?|helms?|armor)\b/.test(line) &&
      new RegExp(
        String.raw`\b(?:how much (?:health|hp|stamina|does|do|extra|more)|what (?:does|do|is)|worth|(?:give|` +
          String.raw`gives|add|adds|take)|difference|do anything)\b`,
      ).test(line) &&
      !/\b(?:cost|costs|price|credits|buy|gun|weapon|against|want for)\b/.test(line),
    say: worn,
  },
  {
    move: 'facts.gun_about',
    is: (asked) =>
      asked.names.guns.length === 1 &&
      (new RegExp(
        String.raw`^(?:\w+ ){0,2}is (?:the |a )?\w+ (?:an? )?(?:crimson|jovian|saturnian|dorset|carbine|sniper|` +
          String.raw`shotgun|handgun|pistol)$`,
      ).test(asked.line) ||
        new RegExp(
          String.raw`\b(?:what (?:even )?(?:is|does|kind|sort|type)|tell me about|any good|is (?:the |` +
            String.raw`a )?\w+ (?:good|any good|worth)|who (?:makes|builds)|whose|which (?:faction|foundry)|dumb|` +
            String.raw`worth|how good|made by|stats|numbers)\b`,
        ).test(asked.line)),
    say: about,
  },
];
