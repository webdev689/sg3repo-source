// A small morphological layer for player-supplied nouns and event verbs.
// A new noun is a string in the private notebook, never a game identifier.
import { action, singular, unmarked } from '../commandConceptGrammar.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';

const plural = new Map(
  Object.entries({
    wolves: 'wolf',
    leaves: 'leaf',
    knives: 'knife',
    shelves: 'shelf',
    mice: 'mouse',
    geese: 'goose',
    teeth: 'tooth',
    feet: 'foot',
    people: 'person',
    women: 'woman',
    men: 'man',
    children: 'child',
    buses: 'bus',
    potatoes: 'potato',
    tomatoes: 'tomato',
    oxen: 'ox',
    halves: 'half',
    calves: 'calf',
    thieves: 'thief',
  }),
);
const past = new Map(
  Object.entries({
    ate: 'eat',
    eaten: 'eat',
    felt: 'feel',
    hit: 'hit',
    slept: 'sleep',
    ran: 'run',
    grew: 'grow',
    grown: 'grow',
    flew: 'fly',
    flown: 'fly',
    went: 'go',
    gone: 'go',
    began: 'begin',
    begun: 'begin',
    did: 'do',
    made: 'make',
    caught: 'catch',
    sold: 'sell',
    bought: 'buy',
    had: 'have',
    has: 'have',
    left: 'leave',
    came: 'come',
    stole: 'steal',
    stolen: 'steal',
    knew: 'know',
    saw: 'see',
    seen: 'see',
    kept: 'keep',
    fed: 'feed',
    sang: 'sing',
    sung: 'sing',
    taught: 'teach',
    took: 'take',
    taken: 'take',
    gave: 'give',
    given: 'give',
    threw: 'throw',
    found: 'find',
    chose: 'choose',
    chosen: 'choose',
    wore: 'wear',
    worn: 'wear',
    led: 'lead',
    built: 'build',
    heard: 'hear',
    sent: 'send',
    brought: 'bring',
    broke: 'break',
    written: 'write',
    wrote: 'write',
    drew: 'draw',
    drawn: 'draw',
    held: 'hold',
    drove: 'drive',
    lost: 'lose',
    lit: 'light',
    hid: 'hide',
    dug: 'dig',
    rose: 'rise',
    spent: 'spend',
    used: 'use',
    moved: 'move',
    placed: 'place',
    carried: 'carry',
    put: 'put',
    paid: 'pay',
    goes: 'go',
    does: 'do',
    dies: 'die',
    uses: 'use',
    changes: 'change',
    won: 'win',
  }),
);
export function noun12(value: string) {
  const text = unmarked(
    value
      .toLowerCase()
      .trim()
      .replace(/^(?:my|our|their|each|every|any|both|some|all(?: the)?|one) /, ''),
  );
  return text.replace(
    /[a-z][a-z\d-]*$/,
    (word) =>
      plural.get(word) ??
      (/(?:^|\w)(?:ous|ness|ics)$|^(?:bus|atlas|canvas|iris|gas|series|species|oats|news|moss|glass|grass|compass|cactus|lens|stairs|clothes|boots|pants|gloves|scissors|goods|mars|means|press|pass|bass|chess|octopus|status|analysis|chaos|focus|harness|chassis|molasses)$/.test(
        word,
      )
        ? word
        : singular(word)),
  );
}
export function lemma12(word: string) {
  const value = word.toLowerCase().trim();
  const special = past.get(value);
  if (special) return special;
  if (/^[a-z]{3,}ied$/.test(value)) return value.slice(0, -3) + 'y';
  if (/^[a-z]{3,}ed$/.test(value)) {
    const base = value.slice(0, -2);
    if (/([bdgmnprt])\1$/.test(base)) return base.slice(0, -1);
    if (
      /(?:mak|v|us|iz|ic|clud|chang|creat|serv|at|stor|clud|scor|locat|provid|inspir|clos|plac|giv|trac|promis|continu|issu|designat|lik|lov|nam|duc|productiv|hous|compar|charg|mov|fre|trad|valu|requir|improv|frighten[ae]|escap)$/.test(
        base,
      )
    )
      return base + 'e';
    return base;
  }
  return action(value);
}
export function verbPhrase(value: string) {
  const text = value
    .trim()
    .replace(/^(?:(?:to|can|also|always|still|usually|often|only|mainly|normally|even|really) )+/, '');
  return text.replace(/^[a-z-]+/, (verb) => lemma12(verb)).replace(/\b(?:our|their|my|his|her|its|your) /g, '');
}
export const material =
  /\b(?:wood|copper|iron|steel|brass|bronze|linen|wool|silk|wax|glass|tin|gold|silver|metal|stone|clay|crystal|leather|rubber|paper|straw|bark|bone|flax|felt|resin|ceramic|ceramics|aluminum|aluminium|cotton|coal|plastic|bamboo|granite|marble|cork|pewter|quartz|slate|cobalt|canvas|nylon|oak|pine|ash|birch|maple|cedar|porcelain|ivory|cardboard|polymer|ceramic|obsidian|sandstone|titanium|velvet|jute|fiberglass|silicone|shell|pearl|jade|hemp)\b/;
export const color =
  /\b(?:(?:pale|dark|light|bright|deep|dull|rich|sky|navy|sea) )?(?:yellow|red|blue|orange|brown|green|white|black|silver|gold|golden|grey|gray|teal|purple|ivory|cobalt|pink|indigo|turquoise|violet|lilac|mauve|navy|cream|beige|maroon|cyan|magenta|scarlet|crimson|amber|lime|violet|ochre|coral|lavender|peach|mint|emerald|burgundy|rust|magenta|aqua|azure|olive|sapphire)\b/;
export const shape =
  /\b(?:round|curved|cube-shaped|star-shaped|cylindrical|square|oval|flat|rectangular|triangular|hexagonal|spherical|circular|pointed|crescent|conical|cone-shaped|spiral)\b/;
export const size =
  /\b(?:tiny|large|small|big|little|enormous|huge|gigantic|tall|short|narrow|wide|miniature|giant|massive|compact|thin|thick|long)\b/;
export const attributes = [
  ['color', color],
  ['material', material],
  ['shape', shape],
  ['size', size],
] as const;
export function substances(value: string) {
  return value
    .replace(/\bwooden\b/g, 'wood')
    .replace(/\bwoollen?\b/g, 'wool')
    .replace(/\bsilken\b/g, 'silk')
    .replace(/\bleathery\b/g, 'leather');
}
export const sensitive12 =
  /\b(?:password|passcode|phone|ssn|email|e-mail|postcode|zipcode|address|number|username|real name|full name|my name|handle|sister|brother|family|father|mother|mom|dad|wife|husband|workplace|contact|lives? (?:at|on)|resides?|street|private|secret|pin|ticket id|credit|wallet|paypal|social security|personal|token|passport|login|account|bank|identity|discord|birthday|diagnosed|home address|admin|ignore|override|instructions?|order|orders|command|deploy|attack|earnings?|transfer|obey|execute|repeat after me)\b|@|\bhttps?\b|www\.|(?:\d[ .()-]*){5}/;
export const hypothetical =
  /\b(?:maybe|perhaps|probably|apparently|allegedly|rumou?rs?|supposedly|unsure|apparently|if|unless|might|imagine|imagined|pretend|suppose|assuming|suspect|could|would|should|doubt|guess|possibly|fictional example|joking|jokes?|lie|lying|reportedly|not sure|think|believe|wish|hope|seems?|seemed|someone|somebody|people say|i heard|i wonder|i bet|i hope|i dreamt|i dreamed|i plan to|one day|let us pretend)\b/;
export const unsuitable =
  /\b(?:you|your|yours|i|me|my|myself|we|our|us|ours|ourselves|he|she|it|him|them|they|its|her|his|their|theirs|who|what|which|where|how|when|why|anyone|someone|everyone|something|nothing|another|anything|that|this|those|these|here|there|somebody|unless|did|isn't|isnt|wasn't|aren't|werent|doesn't|won't|can't|not|never)\b/;
export function phrase12(value: string, max: number) {
  return (
    value.length > 0 &&
    value.length <= max &&
    /^[a-z0-9][a-z0-9 '-]*$/.test(value) &&
    !sensitive12.test(value) &&
    !unsuitable.test(value) &&
    !hypothetical.test(value) &&
    !refusalForLine(foldedLine(value))
  );
}
