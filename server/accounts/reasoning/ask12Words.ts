// Compare content words only when a question needs a description or a
// reverse lookup. Names themselves stay exact and never undergo synonym replacement.
import { action, singular } from '../commandConceptGrammar.ts';
import { trim } from './schema.ts';
const groups = [
  'make build craft construct manufacture produce',
  'made built crafted manufactured produced',
  'invent design create devised invented designed created',
  'bring carry haul transport deliver ferry carries carried',
  'eat ate consume feed food meal diet edible',
  'leave depart sail board departure leaves',
  'arrive reach arrival destination',
  'give gave provide supply offer',
  'find locate keep store place put kept left stored',
  'stop prevent block inhibit halt',
  'protect guard defend safeguard',
  'open unlock unseal',
  'signal indicate show reveal mean tell',
  'request ask order',
  'speak say said tell told mention mentioned',
  'wear worn wore',
  'run operate manage',
  'use purpose function job',
  'book reserve hire',
  'move moved transfer relocate',
  'buy purchase',
  'loan lend',
  'sell sold sale seller',
  'clean wash scrub rinse',
  'repair fix mend',
  'silent quiet silence mute',
  'little tiny small miniature',
  'big large huge',
  'start begin activate',
  'color hue shade',
  'boat ship vessel',
  'attract draw lure',
  'twice two double',
  'once single',
  'bread loaf',
  'animal creature beast',
  'town city',
  'guest visitor',
  'road path route way',
  'time hour schedule',
  'dawn sunrise',
  'dusk sunset',
  'rain downpour rainfall',
  'cold cool cooled',
  'warm hot heated heat',
  'metallic metal',
  'bird avian',
  'pack bag backpack',
  'bright luminous glowing',
  'quick fast rapid',
  'name call called named term label',
];
const similar = new Map<string, string>();
for (const group of groups) {
  const choices = group.split(' ');
  const head = choices[0]!;
  for (const word of choices) if (!similar.has(word)) similar.set(word, head);
}
const skip = new Set([
  'a',
  'about',
  'actually',
  'again',
  'all',
  'also',
  'an',
  'and',
  'any',
  'anything',
  'are',
  'at',
  'be',
  'been',
  'before',
  'by',
  'can',
  'could',
  'current',
  'did',
  'do',
  'does',
  'each',
  'earlier',
  'everything',
  'first',
  'for',
  'from',
  'had',
  'has',
  'have',
  'he',
  'help',
  'her',
  'here',
  'his',
  'how',
  'i',
  'in',
  'into',
  'is',
  'it',
  'its',
  'just',
  'kind',
  'last',
  'like',
  'looking',
  'many',
  'may',
  'me',
  'might',
  'most',
  'much',
  'must',
  'my',
  'name',
  'need',
  'new',
  'now',
  'of',
  'old',
  'on',
  'one',
  'only',
  'or',
  'originally',
  'other',
  'our',
  'out',
  'please',
  'really',
  'recall',
  'remember',
  'remind',
  'right',
  'she',
  'should',
  'some',
  'someone',
  'something',
  'sort',
  'still',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'thing',
  'things',
  'this',
  'those',
  'to',
  'today',
  'trying',
  'type',
  'us',
  'want',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'who',
  'whom',
  'whose',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
]);
function word(term: string) {
  const lower = term.toLowerCase().replace(/^colou?r(s?)$/, 'color$1');
  if (skip.has(lower)) return '';
  const basic = lower.length < 4 ? lower : lower.endsWith('ing') ? action(lower) : singular(lower);
  return similar.get(lower) ?? similar.get(basic) ?? basic;
}
export const keys = (phrase: string) =>
  new Set(
    phrase
      .replace(/'s\b/g, '')
      .split(/[^a-z0-9-]+/)
      .map(word)
      .filter(Boolean),
  );
export function overlap(probe: Set<string>, phrase: string) {
  let score = 0;
  for (const key of keys(phrase)) if (probe.has(key)) score++;
  return score;
}
export function spoken(line: string) {
  return trim(line)
    .replace(/\b(what|who|when|how|where|why|that|which)'s\b/g, '$1 is')
    .replace(/\b(what|who|when|how|where|why)'d\b/g, '$1 did')
    .replace(/\b(?:gotta|have to|wanna)\b/g, 'need to')
    .replace(/\b(?:gonna|going to)\b/g, 'will')
    .replace(/^(?:(?:okay|ok|hey|wait|so|yeah|now|um|alright|sure|well|and|oh|please|say|but|also|then)[, ]+)+/, '')
    .replace(
      /\b(?:can|could|would|did|do) (?:you|ya) (?:please )?(?:remember|recall|remind me|tell me) (?:again )?/,
      '',
    )
    .replace(/\b(?:remind me|tell me) (?:again )?/, '')
    .replace(/[,?!;.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function requested(text: string): string[] {
  const needs: string[] = [];
  function add(...values: string[]) {
    for (const value of values) if (!needs.includes(value)) needs.push(value);
  }
  if (/\b(?:how many|how much|how old|how far|how tall|what year|what day|what date)\b/.test(text)) {
    if (/\b(?:points?|scores?|value|worth)\b/.test(text)) return ['score'];
    if (/\b(?:weigh|weight|mass|heavy)\b/.test(text)) return ['weight'];
    if (/\b(?:cost|price|pay|paid|coins?|money)\b/.test(text)) return ['price', 'cost'];
    if (/\b(?:how long|hours?|minutes?|days? long)\b/.test(text)) return ['duration'];
    if (/\bhow old\b/.test(text)) return ['age'];
    return ['quantity'];
  }
  if (
    /\b(?:colou?rs?|shade|hue|paint(?:ed)?|dye)\b/.test(text) &&
    !/\b(?:change|changes|its color tell|causes?)\b/.test(text)
  )
    add('color');
  if (
    /\b(?:made|make|built|build|craft(?:ed)?|forge[d]?|carved|woven|formed|fashioned|constructed|molded)\b.*\b(?:of|from|out of|with)\b|\b(?:material|metal|fabric|composition|substance)\b/.test(
      text,
    )
  )
    add('material');
  if (/\b(?:shape|shaped)\b/.test(text)) add('shape');
  if (/\b(?:size|how big|how small)\b/.test(text)) add('size');
  if (/\b(?:weight|heavy|weigh)\b/.test(text)) add('weight');
  if (/\b(?:score|points?|scored|worth|value of)\b/.test(text)) add('score');
  if (/\b(?:cost|price|pay|paid|how expensive)\b/.test(text)) add('price', 'cost');
  if (/\b(?:for a living|profession|occupation|job|trade)\b/.test(text)) add('profession');
  if (/\b(?:owner|own|owns|whose|belong(?:s)? to)\b/.test(text)) add('owner');
  if (
    /\b(?:invent(?:or|ed)?|designed|devised|came up with|created|creator|thought up|dreamed up|designed|developed)\b/.test(
      text,
    )
  )
    add('inventor', 'maker', 'author');
  if (
    /\b(?:who|maker|builder|manufacturer)\b.*\b(?:built|made|make|created|constructed|craft(?:ed)?|produced)\b|\b(?:maker|builder|manufacturer)\b/.test(
      text,
    )
  )
    add('maker', 'inventor');
  if (/\b(?:writer|author|wrote|writ(?:e|ten)|composed)\b/.test(text)) add('author');
  if (/\b(?:seller|sold|sell|sells|sales|dealer|vendor)\b/.test(text)) add('seller');
  if (
    /\b(?:host|runs?|manager|manage(?:s|d)?|operator|operate[sd]?|in charge|captain)\b/.test(text) &&
    /\b(?:who|name|which person)\b/.test(text)
  )
    add('host', 'operator', 'owner');
  if (
    /\b(?:when|schedule|time|hour|what part of the day)\b/.test(text) &&
    !/\b(?:what happens|what would happen|what if|why|what makes)\b/.test(text)
  )
    add('time', 'schedule');
  if (/\b(?:how long|duration|take to get)\b/.test(text)) add('duration');
  if (
    /\b(?:where|location|spot|which place|what place|what town|which town|which city|which room|what room|in which|what port|hiding place|which port|departure point|what destination)\b/.test(
      text,
    )
  ) {
    if (/\b(?:from|board|catch|depart|departure|start|leaves?|sail|meet|embark)\b/.test(text)) add('from', 'origin');
    if (/\b(?:destination|to|bound|heading|arrives?|going)\b/.test(text)) add('destination');
    add('location', 'where', 'in', 'at', 'sleep', 'hide', 'go');
  }
  if (/\b(?:food|feeds?|eats?|like to eat|diet|feeding|hungry|live on|consume[sd]?)\b/.test(text)) add('eat', 'food');
  if (/\b(?:spice|season(?:ing|ed)?|flavo[u]?r(?:ing)?)\b/.test(text)) add('spice');
  if (/\b(?:ingredient|grain|ingredients|go(?:es)? into|mix(?:ed)? in|recipe)\b/.test(text)) add('ingredient', 'has');
  if (/\b(?:cargo|hauls?|carr(?:ies|y|ied)|freight|load|transport(?:s|ed)?)\b/.test(text)) add('cargo', 'carry');
  if (/\b(?:needs?|requires?|prerequisite|depends? on|relies? on|necessary|required)\b/.test(text))
    add('need', 'require');
  if (
    /\b(?:do with|good for|used? for|use .* for|useful|help .* with|what can .* do|what does .* do|use it|function|purpose|designed for|what is .* for|how does .* work|capable of|ability|use to|for doing)\b/.test(
      text,
    )
  )
    add('can', 'purpose', 'function');
  if (/\b(?:has|have|contain[sed]*|part of|comes? with|feature[sed]*|possess)\b/.test(text)) add('has', 'contain');
  if (/\b(?:order|ask for|request|without saying|signal for)\b/.test(text)) add('means');
  if (/\b(?:means?|stand for|signal|expression|definition|signif(?:y|ies))\b/.test(text)) add('means');
  if (/\b(?:species|kind|class|category|type|sort|breed|example of|member of)\b/.test(text)) add('kind', 'type');
  if (/\b(?:name|called|call|named|title|known as|go by|what did .* name)\b/.test(text)) add('name');
  if (
    /\b(?:what makes|what made|brings? on|trigger[sed]*|causes?|caused|results? in|leads? to|how come|why|reason|explain|because|what sends)\b/.test(
      text,
    )
  )
    add('reason', 'condition', 'cause');
  return needs;
}
