// The numbers of a commander's career and their crew: levels and ranks, how long a wound takes, the odds for somebody
// left behind, how many go on a mission and what each carries.
import { challenges } from '../../../shared/commanders.ts';
import { careerOf, difficultyLevels } from '../../../shared/crew/commanderCareer.ts';
import { HEALS, risks, SOONER } from '../../../shared/crew/medical.ts';
import { gunLevels, gunXp, type MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { rankNames, serviceThresholds } from '../../../shared/crew/serviceRank.ts';
import { issueOf, suppliesOf, utilityCount } from '../../../shared/crew/supplies.ts';
import { tuningOf } from '../../../shared/crew/weaponKit.ts';
import { upgradePlan } from '../../../shared/crew/workshop.ts';
import { lootTier } from '../../../shared/loot.ts';
import { creditsFor } from '../../../shared/missionPay.ts';
import { PADS } from '../../../shared/rooms/rally.ts';
import { type Asked, capital, thousands, type Topic } from './factsAsk.ts';

const MINUTE = 60_000;
/** Somebody of theirs, and not they themselves. */
const PEOPLE =
  /\b(?:soldiers?|recruits?|crew|starfarers?|guys?|ones|people|him|her|them|he|she|they|(?:2|3|4) of (?:mine|ours))\b/;
const LEFT = new RegExp(
  String.raw`\b(?:left behind|being left|when left|leave (?:him|her|them|someone|somebody|a soldier)|` +
    String.raw`do not extract|carr(?:y|ied|ies|ying)(?: \w+)? (?:out|him|her|them|someone|somebody)|` +
    String.raw`carry(?:ing)? (?:him|her|them)|pick (?:him|her|them) up|down when we extract|` +
    String.raw`at extraction)\b`,
);
const ODDS = new RegExp(
  String.raw`\b(?:chances?|odds|how (?:likely|often|many)|percent|rate|risk|do they|will (?:they|my)|` +
    String.raw`does (?:he|she|a|it|carrying)|do (?:soldiers|downed)|is (?:he|she|it)|can (?:a|they)|` +
    String.raw`for good|permanent\w*)\b`,
);
const risk = (status: 'carried' | 'left') => risks({ status, damage: 0, maxHp: 100, downs: 0 });

/** The experience a commander has ever to earn to reach a level, which is what missions paid them. */
function earnedAt(level: number): number {
  let earned = 0;
  for (let now = careerOf(earned); now.level < level; now = careerOf(earned)) earned += now.required! - now.current!;
  return earned;
}

function opens({ names, line }: Asked): readonly string[] {
  const level = names.levels[0];
  if (level === undefined)
    return [
      `Hard at level ${difficultyLevels[2]}, Brutal at ${difficultyLevels[3]}, Grim at ${difficultyLevels[4]}. ` +
        `Only the leader's level counts.`,
    ];
  const from = difficultyLevels[level]!;
  const own = /\b(?:i am|at|am i|with|my) (?:at )?(?:level )?(\d{1,2})\b/.exec(line)?.[1];
  if (own)
    return [
      `${+own >= from ? 'Yes' : 'Not yet'}. ${challenges[level]} opens at level ${from}, or with a leader who has it.`,
    ];
  if (from === 1) return [`Level 1. ${challenges[level]} is open from the start.`];
  return [
    `Level ${from}. In a Company only the leader's level counts.`,
    `${challenges[level]} opens at level ${from}.`,
  ];
}

function experience({ line }: Asked): readonly string[] | undefined {
  const level = Number(/\blevel (\d{1,3})\b/.exec(line)?.[1] ?? 0);
  if (level > 1 && level <= 100) {
    const all = earnedAt(level);
    return [
      `${thousands(all)} in all. ` +
        `That is ${Math.ceil(all / creditsFor(1, { primary: true, won: true }))} wins on Normal from nothing.`,
    ];
  }
  const [second, third] = [earnedAt(2), earnedAt(3) - earnedAt(2)];
  return [`${second} for level 2, and each after asks ${third - second} more. Every Credit a mission pays counts.`];
}

function rank({ names, line }: Asked): readonly string[] {
  const next = names.rank !== undefined && /\b(?:after|next|above)\b/.test(line) ? names.rank + 1 : 0;
  if (next && rankNames[next]) return [`${rankNames[next]}, at ${serviceThresholds[next]} service points.`];
  if (names.rank)
    return [
      `${serviceThresholds[names.rank]} service points for ${rankNames[names.rank]}. ` +
        `Each mission done and survived adds to it.`,
    ];
  const all = [1, 2, 3, 4].map((rung) => `${rankNames[rung]} ${serviceThresholds[rung]}`);
  return [`In service points: ${all.join(', ')}.`];
}

function dies({ line }: Asked): readonly string[] {
  const [left, carried] = [risk('left').death, risk('carried').death];
  if (/\b(?:for good|permanent\w*|forever)\b/.test(line))
    return [`Yes. ${left} in 100 die if left behind, and the dead stay dead.`];
  if (/\b(?:carr(?:y|ied|ying)|drag\w*|pick (?:him|her|them) up)\b(?<!nobody carries)/.test(line))
    return [`${carried} in 100 die if you carry them out. ${left} if you leave them.`];
  return [`${left} in 100 die. Carry them out and it is ${carried}.`];
}

/** How many may go, and a yes or a no where they say how many they are. */
function squad({ line }: Asked): readonly string[] {
  if (/\b(?:alone|solo)\b/.test(line)) return [`Yes. Anything from 1 to ${PADS} of you can go.`];
  const said = new RegExp(
    String.raw`\b(?:me and )?(\d{1,2}) (?:people|players?|friends|others|of us|mates|soldiers|of you|` +
      String.raw`in (?:a|the|our|1) squad)\b`,
  ).exec(line);
  const many = said && Number(said[1]) + Number(said[0].startsWith('me and'));
  if (many && /\b(?:can|room|is|does|are|we|me)\b/.test(line))
    return [`${many > PADS ? 'No' : 'Yes'}. ${PADS} at most, commanders and soldiers together.`];
  return [
    `${PADS} at most, commanders and soldiers together.`,
    `${PADS}. Friends, recruits or a mix, it makes no difference.`,
  ];
}

function perks({ names }: Asked): readonly string[] {
  const { tier } = names;
  if (tier === undefined)
    return [`None on Common, and one more each grade, up to 4. They wake at gun levels 5, 10, 15 and 20.`];
  if (!tier) return ['None. Perks start at Uncommon.'];
  return [
    `${tier} on ${tier === 1 || tier === 4 ? 'an' : 'a'} ${lootTier(tier)} gun. ` +
      `The ${tier === 1 ? 'perk wakes' : 'first wakes'} at gun level 5.`,
  ];
}

/** What a gun's record says of its damage at a level, and past the last one. */
const raisedBy = (level: number, plus = 0) =>
  tuningOf({
    source: 'owned',
    id: '',
    tier: 0,
    rarity: '',
    level,
    cap: gunLevels,
    xp: 0,
    perLevel: gunXp,
    perks: [],
    upgrades: {},
    plus,
  }).damage!;
/** What the workshop asks for the next level of a gun, or for the next push past the last. */
const next = (level: number, plus = 0) =>
  upgradePlan({ level, plus, xp: gunXp, source: 'owned', id: '', tier: 0, rarity: '' } as MarketWeapon)!;

function gunLevel({ line }: Asked): readonly string[] {
  if (/\b(?:push\w*|plus|past (?:level )?20|\d+ plus)\b/.test(line)) {
    const each = raisedBy(gunLevels, 1) - raisedBy(gunLevels);
    return [
      `${each} percent more damage a push, up to 10 of them. ` +
        `The first works ${next(gunLevels).chance} times in 100, the last ${next(gunLevels, 9).chance}.`,
    ];
  }
  if (/\b(?:xp|experience|how (?:long|many|do i|do you|does)|cost|materials?|takes?|need)\b/.test(line))
    return [`${thousands(gunXp)} experience a level, then ${next(1).cost} Materials or more in the workshop.`];
  return [
    `${raisedBy(2)} percent more damage a level, up to level ${gunLevels}. Perks wake on the way.`,
    `${gunLevels} levels, ${raisedBy(2)} percent more damage each. Every fifth can wake a perk.`,
  ];
}

const boxes = (tier: 0 | 1 | 2) => utilityCount('ammoCrate', tier);

function carried({ line }: Asked): readonly string[] {
  const [bare, full] = [issueOf(suppliesOf()), issueOf({ ...suppliesOf(), pouch: true, sling: true, case: true })];
  if (/\b(?:drones?|infernos?|vort\w+)\b/.test(line))
    return ['1 each. They take a slot, so somebody has to choose it.'];
  if (/\bammo (?:box|crate)/.test(line)) return [`${boxes(0)} each, ${boxes(1)} or ${boxes(2)} of the better grades.`];
  if (/\b(?:frags?|grenades?)\b/.test(line))
    return [`${bare.frags} each. The pouch and the sling make it ${full.frags}.`];
  return [
    `${bare.patches} each, ${full.patches} with the case.`,
    `${capital(String(bare.patches))} a soldier. The case adds one.`,
  ];
}

export const RULE_TOPICS: readonly Topic[] = [
  {
    move: 'facts.gun_level',
    is: ({ line, names }) =>
      !/\bperks?\b/.test(line) &&
      (names.guns.length + names.models.length > 0 || /\b(?:guns?|weapons?)\b/.test(line)) &&
      (new RegExp(
        String.raw`\b(?:level up|levell?ing|gun levels?|weapon levels?|levels? (?:my|a|the|does|do)|` +
          String.raw`upgrade[sd]?|upgrading|push(?:ing)?)\b`,
      ).test(line) ||
        (/\blevels?\b/.test(line) && /\b(?:how|what|max|does)\b/.test(line))) &&
      !/\b(?:front|bar|war|hard|brutal|grim)\b/.test(line),
    say: gunLevel,
  },
  {
    move: 'facts.perk_count',
    is: ({ line }) =>
      /\bperks?\b/.test(line) &&
      new RegExp(
        String.raw`\b(?:how (?:many|long|do)|when|levels?|number|unlock\w*|wake\w*|guns?|weapons?|rarity|` +
          String.raw`isotope|legendary|per)\b`,
      ).test(line) &&
      /\b(?:how|when|what|do|does|is|which|per|levels?|why)\b/.test(line) &&
      !/\b(?:job|work perks)\b/.test(line),
    say: perks,
  },
  {
    move: 'facts.level_open',
    is: ({ line, names }) =>
      (names.levels.length > 0 || /\bdifficult(?:y|ies)\b|\bharder (?:missions?|ones?)\b/.test(line)) &&
      new RegExp(
        String.raw`\b(?:unlocks?|unlocked|locked|opens?|open up|what level|which level|level do|when can|` +
          String.raw`allowed|available|not (?:i )?pick|can (?:i|you|my friend) (?:pick|play|do|go|take)|` +
          String.raw`need (?:a|the) level|level (?:for|requirement)|levels until|get (?:to|access)|greyed out|` +
          String.raw`level \d+ can)\b`,
      ).test(line),
    say: opens,
  },
  {
    move: 'facts.level_need',
    is: ({ line }) =>
      /\blevel(?:s|ing)?\b/.test(line) &&
      /\b(?:xp|experience|how (?:many|much|long|far|do|does)|need|takes?)\b/.test(line) &&
      !new RegExp(
        String.raw`\b(?:gun|weapon|hard|brutal|grim|exams?|study\w*|school|class|course|test|sea|stress|entry|` +
          String.raw`years|jobs?|beginner)\b`,
      ).test(line),
    say: experience,
  },
  {
    move: 'facts.rank_points',
    is: ({ line, names }) =>
      (/\b(?:service points?|ranks?|promot\w*|rank up)\b/.test(line) ||
        (names.rank !== undefined &&
          /\b(?:until|to|become|be|make|makes|get to|reach|points?|need|top)\b/.test(line))) &&
      new RegExp(
        String.raw`\b(?:how (?:many|much|long|do|does|far)|what (?:comes|are|do|does|gives|is|` +
          String.raw`rank (?:is )?(?:after|comes|next))|whats|when|next|need(?:ed)?|takes?|points)\b|^is\b`,
      ).test(line) &&
      !/\b(?:no promotion|how do i rank against|hire|cost|credits|missions? until i)\b/.test(line),
    say: rank,
  },
  {
    move: 'facts.heal_time',
    is: ({ line }) =>
      (/\b(?:injur\w*|wounded|infirmary|off duty|back on duty|medical)\b/.test(line) ||
        (/\b(?:heal\w*|recover\w*|hurt)\b/.test(line) && PEOPLE.test(line))) &&
      new RegExp(
        String.raw`\b(?:how (?:long|quick\w*|fast|much time|many (?:hours|minutes|missions)|do i)|when|time|` +
          String.raw`faster|speed up|minutes?)\b`,
      ).test(line) &&
      !/\b(?:medpatch\w*|drones?)\b/.test(line),
    say: () => [
      `${HEALS / MINUTE} minutes. Every mission the others fly takes ${SOONER / MINUTE} off.`,
      `An hour at most. ${SOONER / MINUTE} minutes less for each mission somebody else flies.`,
    ],
  },
  {
    move: 'facts.death_odds',
    is: ({ line }) =>
      (LEFT.test(line) && (ODDS.test(line) || /\bwhat happens\b|\bdangerous\b/.test(line))) ||
      (PEOPLE.test(line) && ODDS.test(line) && /\b(?:die|dies|dying|dead|death|surviv\w*)\b/.test(line)),
    say: dies,
  },
  {
    move: 'facts.squad_size',
    is: ({ line, names }) =>
      (/\b(?:squad|company)\b/.test(line) &&
        /\b(?:size|how (?:many|big)|max|maximum|limit|full|room for)\b/.test(line)) ||
      (/\b(?:how many|max|maximum|limit|can|does that work|room for)\b/.test(line) &&
        new RegExp(
          String.raw`\b(?:people|players?|friends?|soldiers?|commanders?|of us|crew|recruits?|can (?:we|i) be|` +
            String.raw`bring \d|go alone|drop)\b`,
        ).test(line) &&
        new RegExp(
          String.raw`\b(?:missions?|squad|company|bring|take|drop|together|(?:come|go) (?:down|alone)|` +
            String.raw`expeditions?|defenses?|operations?|me and \d)\b`,
        ).test(line)) ||
      /\bme and \d (?:friends|others|people|mates)\b/.test(line)
        ? !names.planets.length &&
          !new RegExp(
            String.raw`\b(?:how many missions|drop it|supply drop|isotope|legendary|credits|regions?|died?|lost|` +
              String.raw`unions?|medpatch\w*|grenades?|frags?|points?|ranks?|levels?|heals?|injured|cost|hire|` +
              String.raw`fronts?|alloy|shards)\b`,
          ).test(line)
        : false,
    say: squad,
  },
  {
    move: 'facts.carry_count',
    is: ({ line }) =>
      /\b(?:how many|max|more than|do i carry|per soldier|each|more)\b/.test(line) &&
      new RegExp(
        String.raw`\b(?:medpatch\w*|patches|heals?|healing items?|frags?|grenades?|infernos?|vort(?:ex|exes)|` +
          String.raw`ammo box(?:es)?|drones?|heal myself)\b`,
      ).test(line) &&
      /\b(?:i|we|you|my|our|each|everyone|everybody|soldiers?|max|per)\b/.test(line) &&
      !/\b(?:credits|kills?|need to|runs?|wins?|costs?|afford|buy|recipes?)\b|\bhow many (?:\w+ )?missions\b/.test(
        line,
      ),
    say: carried,
  },
];
