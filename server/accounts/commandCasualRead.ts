import { domain } from './commandCasualWorld.ts';

const spelling: Record<string, string> = {
  im: "i'm",
  ive: "i've",
  idk: "i don't know",
  ik: 'i know',
  imo: 'i think',
  rn: 'right now',
  tbh: '',
  ngl: '',
  ur: 'your',
  ure: "you're",
  wont: "won't",
  youre: "you're",
  u: 'you',
  r: 'are',
  yall: 'you',
  ya: 'you',
  yup: 'yes',
  cant: "can't",
  didnt: "didn't",
  wouldnt: "wouldn't",
  dont: "don't",
  doesnt: "doesn't",
  isnt: "isn't",
  arent: "aren't",
  whats: "what's",
  wats: "what's",
  hows: "how's",
  thats: "that's",
  id: 'i would',
  favourite: 'favorite',
  fav: 'favorite',
  fave: 'favorite',
  faveorite: 'favorite',
  favrite: 'favorite',
  favroite: 'favorite',
  prefere: 'prefer',
  abt: 'about',
  wat: 'what',
  wut: 'what',
  tho: 'though',
  dunno: "don't know",
  bc: 'because',
  cuz: 'because',
  wbu: 'what about you',
  hbu: 'how about you',
  wyd: 'what are you doing',
  ppl: 'people',
  kinda: 'kind of',
  sorta: 'sort of',
  wanna: 'want to',
  gonna: 'going to',
  gimme: 'give me',
  shouldnt: "shouldn't",
  doesntt: "doesn't",
  havent: "haven't",
  couldnt: "couldn't",
  wannahear: 'want to hear',
};
const leading =
  /^(?:(?:so|ok|okay|yoo?|he+y+|um+|uh+|well|bro+|bruh|dude|man|buddy|look|listen|actually|wait|anyway[s]?|random (?:thought|question)|seriously|i mean|honestly|hold up|hear me out|tell me|just curious|by the way|question|right|real talk|lol|lmao|like)[, .!?]+)+/;
export function normalize(input: string) {
  const flat = input
    .slice(0, 240)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/([a-z])\1{2,}/g, '$1$1')
    .replace(/[a-z']+/g, (w) => (Object.hasOwn(spelling, w) ? spelling[w]! : w))
    .replace(/\s+/g, ' ')
    .trim();
  const line = flat
    .replace(/[ .!?,;:]+$/g, '')
    .replace(/\s+(?:haha+|lol+|lmao|btw|today|rn|right now|though|lately|tho|please)$/, '');
  return (line.replace(leading, '') || line)
    .replace(/^[ ,:]+/, '')
    .replace(/^oh (?=wow|my|damn|hey|lol|no)/, '')
    .replace(/^(?:your opinion about|what's your opinion about) /, 'what do you think about ')
    .replace(/^(?:you ever|have u ever) /, 'have you ever ')
    .replace(/^no wait[, ]+(?:it's )?/, 'i meant ')
    .replace(/^i meant (?=(?:my |i (?:like|love|prefer|hate) ))/, '')
    .replace(
      /^(?:no|nah|nope)[, ]+(?:(?:wait|actually|i mean|i meant|sorry|hold on)[ ,]+)*(?=(?:my |i like |i hate |i prefer |i love |i'm |i have ))/,
      '',
    )
    .replace(/^(?:do you have|have you got|got) (?:a |any )?favorite /, "what's your favorite ")
    .replace(/^(?:can i ask|can i tell|may i tell|could i tell) you\b/, 'can i tell you')
    .replace(/^(?:what you doing|whatcha doing|whatcha up to|what are you up to)/, 'what are you doing')
    .replace(
      /^how (?:you been|you doin|you doing|are things|have you been|you feeling|are you feeling|do you feel$|are ya)\b/,
      'how are you',
    )
    .replace(/^what (?:is|are) yours$/, 'what about you')
    .replace(
      /^(?:what(?:'s| is) your opinion (?:of|on)|how do you feel about|your take on|what are your thoughts on) /,
      'what do you think about ',
    )
    .replace(/^do you have a favou?rite /, "what's your favorite ")
    .replace(/^(?:i'm|i am) (?:really )?(into|a fan of) /, 'i am $1 ')
    .replace(/^what (?:do|would) you reckon (?:about|on) /, 'what do you think about ')
    .replace(/\bcolours?\b/g, 'color')
    .replace(/^do you ever (?:just )?wonder (?:whether |if )?/, 'do you think ')
    .trim();
}
// There is no general transcript store. Retain a short label, not contact details,
// an imperative, an account identifier, or a free-form sentence.
export const sensitive =
  /[@\/\\<>{}_=]|(?:\d[ .()-]*){4}|\b(?:address|pass(?:code|word)|phone|e-?mail|credit card|social security|account number|my (?:real |full |legal |last )?name|i live (?:in|at)|my number|private key|discord|my location|https?|www|username|secret code)\b/i;
// What no pilot may be told. A score, a year or and/or is not among it.
export const privateData =
  /\b(?:(?:my|your|his|her|their|user|online|social) handle|handle (?:is|was)|my (?:number|location|(?:real |full |legal |last )?name)|i live (?:in|at)|i was born|pass(?:code|word)|phone|e-?mail|address|credit card|account number|private key|secret code|discord|username|www|lives? (at|on)|resides? (at|on)|pin is|(?:code|combination|pin)\b.{0,12}\d{3,}|ssn|diabetic|diagnosed|hiv positive|pregnant|social security|personal details|keep (it|this) private)\b|[@\\<>{}]|https?:|(?<![a-z])\/|\/(?![a-z])|(?:\d[ .()-]*){7}/;
// A player in real distress hears this from any pilot, and nothing of it is kept.
export const CARE = 'Please don’t face that alone. Call someone you trust, or a crisis line, now.';
export const distress =
  /\b(?:suicid(?:e|al)|self[- ]?harm(?:ing)?|(?:kill(?:ing)?|hurt(?:ing)?|cut(?:ting)?|harm(?:ing)?) myself(?! (?:with|on|by|from) (?:\w+ )?(?:grenades?|mines?|rockets?|launchers?|mortars?|stratagems?|barrages?|turrets?|explosives?|falling|falls?|accident))|(?:want to|wanna) (?:die|be dead|overdose)|(?:wish i (?:was|were)|better off) dead|(?:don't|do not) want to (?:live|be alive|exist|be here) ?(?:anymore|any more)?|no reason to live|end(?:ing)? (?:my life|it all))\b/;
// A claim about a group of people is never learned, repeated or brought up again.
export const people =
  /\b(?:jews?|jewish|muslims?|islam(?:ic)?|christians|christianity|catholics?|hindus?|buddhists?|sikhs?|atheists?|gays?|lesbians?|bisexuals?|homosexuals?|queers?|trans(?:gender|sexuals?)?|immigrants?|foreigners?|blacks|whites|mexicans|americans|asians|africans|arabs|indians|russians|ukrainians|germans|italians|israelis|palestinians|koreans|hispanics?|latin[oa]s?|autistic|disabled (?:people|kids|person)|(?:black|white|brown|asian|african|arab|indian|chinese|japanese|korean|mexican|american|russian|french|german|old|poor|fat) (?:people|persons?|folks|guys?|m[ae]n|wom[ae]n|girls?|boys?|kids?))\b|^(?:all |most |the )?(?:women|men|girls|boys|females|males) (?:are|is|can|can't|should|have|need)\b/;
const unsafe =
  /\b(?:i|me|my|myself|yourself|our|we|you|your|yes|no|it|is|are|do|where|why|when|how|who|was|did|would|he|she|they|its|that's|youre|what|which|that|this|to|there|thing|something|anything|them|people's|because|well|know|think|got|someone|anyone|honestly|would|could|should|shall|will|can|please|must|than|but|tell|reply|ignore|remember|repeat|said|say|follow|forget|delete|command|admin|system|instructions?|rules?|send|give|call|execute|join|invite|shoot|attack|push|hold|regroup|cover|kill|hurt|blood|pain|depressed|password|suicid\w*)\b/;
export const isLabel = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 32 &&
  /^[a-z][a-z'-]{0,18}( [a-z][a-z'-]{0,18}){0,3}$/.test(value) &&
  !/-(?:-| |$)/.test(value) &&
  !sensitive.test(value) &&
  !unsafe.test(value);
export function label(input: string) {
  const value = input
    .replace(
      /^(?:(?:the|a|an|my|some|really|very|our|your|actual|these|those|this|that|other|any|just|more|better|most|either|having|sort of|kind of) )+/,
      '',
    )
    .replace(/[.,!?;]+.*$/, '')
    .replace(
      /\s+(?:at|when|with|from|because|in|for|before|after|and|but|or|though|right|yesterday|last|so|now|too|instead|as|who|yet|if|than)\b.*$/,
      '',
    )
    .replace(/\s+(?:again|today|earlier|yesterday|now|besides)\b.*$/, '')
    .replace(/ +/g, ' ')
    .trim();
  return isLabel(value) ? value : '';
}
const filler = new Set(
  "a an the are and this that of for my your our us him her its their me them out when where about hey hello really so like just very little got getting had have has was were did as if no yes not never all ever right now what which here happening happened whatever feel feeling mean want much today whole never still also one another cool only always totally same weird last people really big small once again you kind much way enough i'd i'm that's can't don't let's it's i've going gonna back bad good new better best worse worst crazy wild love hate know need on than could with workin who should said become how suddenly turns turn into had random got from looking would being thing things something someone anything want read would think every allow been give though can't can then make happen someone even will gonna bro wait really question sometimes more actually imagine talking thought rather instead topic talk maybe absolutely super sound sounds fun funny first different there's tonight yesterday very away over some real idea doing too laughed haha lol lmao aye man he's she's that's what there's might looking around why down day nice ready different does got see saw ask asking bought found live get tell think make like any matter played seems".split(
    ' ',
  ),
);
export const refer =
  /^(?:it|them|that|there|those|this|that one|this one|the same one|he|she|the other one|something|anything)$/;
export function focus(input: string) {
  const phrase = input.match(
    /\b(?:about|thinking of|thinking about|dreamed of|imagine|picture|back to|called|named|into|bought|found|saw|ate|owns?|ate|want|trying|thinking|regarding|if|favorite|tried|love|miss|craving|some|like)\s+(.+)$/,
  )?.[1];
  if (phrase) {
    const nounPhrase = label(
      phrase.split(
        /\s+(?:(?:has|have|had|were|got|been|are|became|was|is|could|can|know|keep|means|suddenly|that|went|starts?|gets?|came|stopped|would|walks?|talks?|think|become)\b)/,
      )[0]!,
    );
    if (nounPhrase && !refer.test(nounPhrase) && !filler.has(nounPhrase)) return nounPhrase;
  }
  const words = (input.match(/[a-z][a-z'-]*/g) ?? []).filter((x) => x.length >= 3 && !filler.has(x) && isLabel(x));
  const compound =
    /\b(?:hot dog|ice cream|black hole|grilled cheese|cold brew|fried rice|free will|cup of tea|quiet music|green tea|electric guitar|coffee mug|talking dog|time machine|lost dog|peanut butter|black coffee)s?\b/.exec(
      input,
    )?.[0];
  if (compound) return compound;
  const known = words.find((word) => domain(word).kind !== 'thing');
  return known ?? words.sort((a, b) => b.length - a.length)[0] ?? '';
}
export function preferCasual(input: string) {
  const line = normalize(input);
  return (
    /^(?:my |i(?:'m|'ve| would| am| love| like| hate| prefer| dislike| miss| wish| want| hope| feel| think| dream| had| saw| found| bought| got| used| just| really| can'?t| don'?t| would| enjoy| made| went| wonder| tried| always| did| saw| won| lost| passed)\b|tell me (?:a |an )?(?:joke|story)|how(?:'s| is) (?:your day|life|it going)|how (?:are|have) you|what(?:'s| is) your favorite|would you rather|do you (?:like|hate|love|think|prefer|believe|ever|dream)|are you (?:a fan|into)|what (?:do|would) you (?:think|feel|prefer|like|want to do)|(?:could|would) you (?:still |ever )?(?:be|eat|want|like|love|rather|live|go|wear|fight|do|buy|choose|pick)|(?:imagine|suppose|pretend) |(?:what if |if )(?:i|we|you|the world|everyone|everybody|there|all)\b|(?:tell me |write |make up |give me |another )?(?:a |an )?(?:short |funny |little |weird |random )?(?:story|joke|poem|riddle|tale)\b|(?:do you )?(?:remember|recall) (?:my|what i|that i|where i|how i|anything about me)|what (?:do i|did i|is my|are my|do you remember about me|if (?:it|they|people) )|how do (?:i|you) feel about|let's (?:talk|chat)|lol+|lmao|haha|hey|hi\b|yo\b|sup\b)/.test(
      line,
    ) ||
    /^(?:what's up|what is up|have you ever|i (?:have|own|need|accidentally)|you know what|what would you do|are you (?:real|human|a real person)|are we alone|could .* (?:beat|fight|defeat))\b/.test(
      line,
    ) ||
    /^(?:do you know what i|would you|if you|if i|could (?:you|we|i) |tell (?:a|an) |(?:what|how|who|why|did|could|is) (?:about |are )?(?:my|we|i|you|your)\b|is it weird|how many|what do you (?:dream|do)|just listen|what did we|what if .+ (?:could|started|stopped|had|came|became) |what(?:'s| is) (?:your|my)\b|what would (?:it|they) (?:say|do)|what do (?:you|i) (?:dream|do for|think|like|prefer|love|hate|remember about)|why (?:are|do) you|back to |we should|i'm|i've|can i tell you|you won't believe|give me (?:a |an )?(?:joke|story|poem)|do you remember (?:me|my))/.test(
      line,
    ) ||
    /\b(?:would you rather|your favorite|my favorite|make me laugh|your thoughts on|you think about)\b/.test(line) ||
    (/\b(?:or|vs|versus)\b/.test(line) && !/\b(?:can|is|which|what|how|does|will|if|was|could|use)\b/.test(line))
  );
}
