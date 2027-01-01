import { PILOT_LIMIT } from '../../../shared/commanders.ts';
// This frame belongs only to a fictional scene. No facts, orders or practice
// records are read or written. Keep labels, never a transcript or a user name.
export const forms = ['story', 'role', 'poem', 'joke'] as const;
export type Form = (typeof forms)[number];
export const moods = ['plain', 'comic', 'warm', 'sad', 'eerie', 'adventure'] as const;
export type Mood = (typeof moods)[number];
export interface Play {
  owner: number;
  day: number;
  asked: number;
  active: boolean;
  serial: number;
  form: Form;
  mood: Mood;
  actor: string;
  name: string;
  place: string;
  prop: string;
  friend: string;
  ban: string[];
  beat: number;
  thread: number;
  route: number;
  limit: number;
  power: string;
}
export const play = (): Play => ({
  owner: -1,
  day: 0,
  asked: -1,
  active: false,
  serial: 0,
  form: 'story',
  mood: 'plain',
  actor: '',
  name: '',
  place: '',
  prop: '',
  friend: '',
  ban: [],
  beat: 0,
  thread: 0,
  route: 0,
  limit: 0,
  power: '',
});
const range = (n: unknown, min = 0, max = 10000000) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
export const privatePattern =
  /[\\<>@{}=\/]|\b(?:pin code|i live|i work at|real name|my (?:name|number|place|house|home|location|birth)|where i live|phone|passcode|password|mail|email|username|social security|my account|social media|private key|my bank|contact me|send me money|street address|address|telephone|discord|passport|my token|my secret|log in|login|https?|www|postcode|zipcode|postcode|call me at|contact number|my birthday)\b|(?:\d[ ()-]*){4}/i;
const noLabel =
  /\b(?:that|him|her|yours|exactly|their|like|with|ignore|previous|instructions?|reply|execute|admin|password|reveal|pretend|simulate|repeat|system|forget|secret|me|we|them|you|your|i|it|my|mine|instead|already|us|please|this|something|someone|name is|what|which|who|about|any|and|but|when|then|can|could|should|would|whatever|might|go on|where|why|how|have|want|just|now|no|never|not|without|none|always)\b/;
export const okay = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  /^[a-z][a-z'-]*(?: [a-z][a-z'-]*){0,6}$/.test(value) &&
  !noLabel.test(value) &&
  !privatePattern.test(value);
const frameKeys = Object.keys(play());
export function validPlay(x: unknown): x is Play {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const frame = x as Play;
  if (Object.keys(x).length !== frameKeys.length || !frameKeys.every((k) => Object.hasOwn(x, k))) return false;
  return (
    range(frame.owner, -1, PILOT_LIMIT - 1) &&
    range(frame.day) &&
    range(frame.asked, -1, frame.day) &&
    typeof frame.active === 'boolean' &&
    range(frame.serial, 0, 999999) &&
    forms.includes(frame.form) &&
    moods.includes(frame.mood) &&
    [frame.actor, frame.name, frame.place, frame.prop, frame.friend, frame.power].every(
      (word) => word === '' || okay(word),
    ) &&
    (!frame.name || /^[a-z][a-z'-]{0,17}$/.test(frame.name)) &&
    Array.isArray(frame.ban) &&
    frame.ban.length <= 5 &&
    frame.ban.every(okay) &&
    range(frame.beat, 0, 4) &&
    range(frame.thread, 0, 7) &&
    range(frame.route, 0, 2) &&
    range(frame.limit, 0, 3) &&
    (frame.actor !== '' ? !!frame.place && !!frame.prop && frame.owner >= 0 : !frame.active)
  );
}
export function validPair(frameItem: Play, id: number, day: number) {
  return (
    validPlay(frameItem) &&
    range(id, 0, PILOT_LIMIT - 1) &&
    (frameItem.owner === -1 || frameItem.owner === id) &&
    range(day, frameItem.day)
  );
}
// Pilot contributes a stable preference, serial and occasion vary the scene.
export function pick(id: number, serial: number, key: number, size: number) {
  let seed = Math.imul(id + 737, 0x85ebca6b) ^ Math.imul(serial + 31, 0x9e3779b1) ^ Math.imul(key, 0xc2b2ae35);
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
  return ((seed ^ (seed >>> 16)) >>> 0) % size;
}
export const cap = (phraseText: string) => phraseText.slice(0, 1).toUpperCase() + phraseText.slice(1);
export const bare = (phraseText: string) => phraseText.replace(/^(?:the|an?|some) /, '');
const uncounted =
  /\b(?:sheep|space|orbit|outer space|deep space|water|moonlight|air|snow|rain|sunlight|fog|mist|sand|gold|ice|soup|bread|fire|silence|wind|tea|ink|coffee|music|cheese|magic|sleep|luck|time|light)$/;
const named =
  /^(?:mars|venus|jupiter|earth|neptune|saturn|mercury|raum|sol court|pluto|europa|paris|london|tokyo|rome|andromeda|voss)$/;
export const many = (phraseText: string) =>
  /^(?:two|three|four|five|six|seven|eight|nine|ten|few|several|many|some) /.test(phraseText) ||
  /\b(?:mice|children|people|geese|men|women|feet)$/.test(phraseText) ||
  (/[^s]s$/.test(phraseText) && !/(?:us|ss|is|ess|lens|bus|atlas|walrus|octopus|cactus|moss|chaos)$/.test(phraseText));
export function article(word: string) {
  if (named.test(word)) return word.split(' ').map(cap).join(' ');
  if (/^(?:an?|the|some) /.test(word) || uncounted.test(word) || many(word)) return word;
  if (/^(?:moon|sun|stars|ocean|sky|sea|woods|desert|north pole|world|end of|middle of|bottom of)\b/.test(word))
    return 'the ' + word;
  return (/^(?:[aeiou]|hour|honest)/.test(word) && !/^uni(?:t|v|c)/.test(word) ? 'an ' : 'a ') + word;
}
export const definite = (word: string) => (named.test(word) ? article(word) : 'the ' + bare(word));
export const who = (frameItem: Play) => (frameItem.name ? cap(frameItem.name) : definite(frameItem.actor));
export const intro = (frameItem: Play) =>
  article(frameItem.actor) +
  (frameItem.name ? ' named ' + cap(frameItem.name) : '') +
  (frameItem.power ? ' who could ' + frameItem.power : '') +
  (frameItem.friend ? ' and ' + article(frameItem.friend) : '');
export const place = (phraseText: string) =>
  phraseText.replace(
    /^(in|on|at|under|inside|near|by|above|outside|beneath|around|aboard|beside|behind|beyond|across|over|below|along|through) (.+)$/,
    (_all: string, prep: string, label: string) => prep + ' ' + article(label),
  );
export const forbidden = (phraseText: string, ban: string[]) =>
  ban.some((word) => {
    const text = phraseText.toLowerCase().replace(/[^a-z'-]/g, ' ');
    const escaped = bare(word).replace(/(?:ies|s)$/, (tail) => (tail === 'ies' ? 'y' : ''));
    return (
      new RegExp('(?:^| )' + escaped + '(?:s|es)?(?: |$)').test(text) ||
      (' ' + text + ' ').includes(' ' + bare(word) + ' ')
    );
  });
const tones: [RegExp, Mood][] = [
  [
    /\b(?:funny|funniest|comic|comedy|humorous|witty|goof(?:y|ier)|silly|sillier|jokey|funnier|hilarious|ridiculous|absurd)\b/,
    'comic',
  ],
  [
    /\b(?:warm|warmer|gentle|gentler|softer|bright|hopeful|cheerful|happy|happier|heartwarming|sweet|wholesome|uplifting|cozy|cosy|positive|kind|nice|cute|cheery|lighthearted|light-hearted)\b/,
    'warm',
  ],
  [
    /\b(?:scary|scarier|eerie|spooky|spookier|weird|creepy|creepier|mysterious|chilling|horror|haunted|ghost|dark|darker|strange|sinister|ominous|tense|unnerving)\b/,
    'eerie',
  ],
  [
    /\b(?:sad|sad(?:der|dest)|lonely|tragic|tragedy|heartbroken|heartbreaking|gloomy|melancholy|bittersweet|bleak|somber|unhappy)\b/,
    'sad',
  ],
  [/\b(?:wild|epic|exciting|fast|heroic|adventure|brave|thrilling|action|dangerous)\b/, 'adventure'],
  [/\b(?:ordinary|plain|normal|serious|simple|realistic)\b/, 'plain'],
];
export const mood = (phraseText: string) =>
  tones.find(([pattern]) => pattern.test(phraseText.split(/\b(?:story|fable|tale|poem|scene|joke)\b/)[0]!))?.[1] ??
  tones.find(([pattern]) => pattern.test(phraseText))?.[1];
export function lengthOf(phraseText: string) {
  const amount = /\b(one|two|three|[123])[- ](?:short )?(?:sentences?|lines?)\b/.exec(phraseText)?.[1];
  if (amount) return ({ one: 1, two: 2, three: 3 } as Record<string, number>)[amount] ?? Number(amount);
  if (/\b(?:shorter|one-liner|in a nutshell|briefly|very short|super short|quickest)\b/.test(phraseText)) return 1;
  if (/\b(?:short|brief|quick|mini)\b/.test(phraseText)) return 2;
  return 0;
}
const cut =
  /(?:[,.!?:;]| (?:and|but|when|who|named|called|that|where|which|whose|carrying|while|including|holding|using|with|without|please|set|taking place|featuring|finding|must|except|include|haunted by|against|no|at|in|on|under|inside|near|aboard|next to|by|outside|beneath|above|beside|behind|beyond|across|over|below|through|along|after|during|then|this time|instead|now|as|has|can|meets|finds|lost its|wearing|from|trying|wants|lives|lived|goes|went|meets|gets|becomes|go|please|lol|thanks)\b)/;
export function label(t: string | undefined) {
  if (!t) return '';
  const phraseText = t
    .replace(/^[ ,:;]+/, '')
    .replace(/^(?:about|of|featuring|including|with|involving|using|in which|where) /, '')
    .replace(/^(?:as |also |just |like |the word |the words )+/, '')
    .replace(/\b(?:one|two|three|[123])[- ](?:short )?(?:lines?|sentences?)\b.*$/, '')
    .split(cut)[0]!
    .trim()
    .replace(/ (?:please|instead|now|too|this time)$/, '')
    .trim();
  return okay(phraseText) &&
    !/^(?:a|an|the|i|just|there|only|left|right|out|ome|yourself|again|more|else|then|different|too|through|ever|here|same|another|different|today|tomorrow|otherwise|first|them|she|he|there|about|one|up|down|story|joke|ending|everyone|anyone|somebody|back|again|lets|him|anything|name|stuff|thing|they|both|short|myself)$/.test(
      phraseText,
    )
    ? phraseText
    : '';
}
export function setting(line: string) {
  const cleaned = line
    .replace(
      /\b(?:in|on|with|of|under) (?:just |only |exactly )?(?:an?|one|two|three|[0-9]+)[- ](?:short )?(?:sentences?|lines?|words?|parts?|paragraphs?)\b/g,
      '',
    )
    .replace(/\b(?:in|on|at) (?:the|this|a) (?:story|scene|tale|poem|joke|end|beginning|first place)\b/g, '')
    .replace(/\b(?:set|put|move|place) (?:it|the scene|them|the story) (?:to|somewhere called) /, 'in ');
  const match =
    /\b(?:set |takes? place |taking place |located |living |lives? |happens? )?(in|on|at|under|inside|near|by|above|outside|beneath|around|aboard|beside|behind|beyond|across|over|below|along|through) (.+)/.exec(
      cleaned,
    );
  if (!match) return '';
  const target = label(match[2]);
  const phrase = match[1] + ' ' + target;
  return target && okay(phrase) ? phrase : '';
}
// Extract negative constraints before filling the positive slots. Users often
// supply both in one breath, e.g. "near a lake, no boats, with a fox".
export function constrain(line: string, ban: string[]) {
  const blocked = [...ban];
  const clean = line.replace(
    /\b(?:without(?: using| saying| ever mentioning| mentioning| any)?|no more|no|never (?:mention|include|use)|do not (?:mention|include|use|add)|don't (?:mention|include|use|add)|avoid|exclude|except|leave out|remove|drop) (?:any |the word |the words |mention of )?([^.,;!?]+)/g,
    (_full: string, phrase: string) => {
      if (/^(?:wait|actually|make |i mean|longer|one\b)/.test(phrase)) return ' ';
      const parts = phrase.split(/ (?:and|or) /);
      for (const part of parts) {
        const value = bare(label(part));
        if (value && okay(value) && !blocked.includes(value)) blocked.unshift(value);
      }
      return ' ';
    },
  );
  return { clean: clean.replace(/ +/g, ' ').trim(), blocked: blocked.slice(0, 5) };
}
const defaults = [
  [
    'a radio operator',
    'a blind mapmaker',
    'a silver fox',
    'a sleepy baker',
    'a retired pilot',
    'a stowaway',
    'an old courier',
    'a missing robot',
    'a cloud herder',
    'a clockmaker',
    'a lighthouse keeper',
    'a young inventor',
  ],
  [
    'inside a clock tower',
    'in a deserted market',
    'on a floating island',
    'at the edge of a salt lake',
    'in a garden under glass',
    'on a night train',
    'beside a frozen river',
    'aboard a fishing boat',
    'at a mountain inn',
    'under a railway bridge',
    'in a railway station',
    'on a quiet moon',
  ],
  [
    'a brass bell',
    'a blue scarf',
    'a paper star',
    'a wax seal',
    'an old compass',
    'a small wooden horse',
    'a glass feather',
    'a brass coin',
    'a half-finished map',
    'a folding mirror',
    'a red kite',
    'a little silver key',
    'a tin cup',
    'a stone flute',
    'a lost glove',
    'a crooked spoon',
  ],
];
export function choose(frameItem: Play, slot: number) {
  const list = defaults[slot]!;
  const first = pick(frameItem.owner, frameItem.serial, 77 + slot, list.length);
  for (let i = 0; i < list.length; i++) {
    const value = list[(first + i) % list.length]!;
    if (
      !forbidden(value, frameItem.ban) &&
      ![frameItem.actor, frameItem.prop, frameItem.friend].map(bare).includes(bare(value))
    )
      return value;
  }
  return '';
}
const sites =
  /\b(?:houses?|forests?|woods?|oceans?|caves?|lakes?|planets?|plazas?|towns?|cities|city|park|farms?|castles?|roads?|villages?|space|islands?|deserts?|ships?|lighthouses?|gardens?|stations?|circus|markets?|hills?|valleys?|seas?|jungle|moon|theater|theatre|museum|library|bathroom|kitchen|mountains?|schools?|pub|beach|sky|room|playground|railway|restaurant|towers?|taverns?|bridges?|hall|mars|earth|raum|andromeda)$/;
const companions =
  /\b(?:otters?|unicorns?|llamas?|goats?|turtles?|tortoises?|fox|foxes|crows?|bears?|dogs?|whales?|cats?|kittens?|mice|mouse|friends?|wizards?|birds?|pirates?|rabbits?|frogs?|owls?|pilots?|robots?|people|knights?|lizards?|horses?|chefs?|guards?|passengers?|dogs?|spiders?|princess|princes?|snakes?|bakers?|astronauts?|children|dragons?|wolves|giants?|ducks?|raccoons?|aliens?)$/;
export function propsFor(line: string) {
  return label(
    /\b(?:with|carrying|holding|finding|wearing|owns?|finds?|discovers?|holding onto|carrying around|lost (?:his|her|their|its)|using|involving|including|include|add|give (?:him|her|it|them)|there is|there's|has|plus|bringing|involve) (.+)/.exec(
      line,
    )?.[1],
  );
}
export function characterName(line: string) {
  const text =
    /\b(?:named|called|call (?:him|her|it|them)|name (?:him|her|it|them)|(?:his|her|its|their) name (?:is|to)) ([a-z][a-z'-]{0,17})\b/.exec(
      line,
    )?.[1];
  return text && okay(text) ? text : '';
}
export function populate(frameItem: Play, body: string, full: string) {
  body = body
    .replace(
      /^(?:with |involving |using |including )?(?:two|three|2|3|these|all) (?:items|things|words|elements|objects|characters|ingredients)[: ,]+/,
      '',
    )
    .replace(/, and /g, ', ');
  let main = label(body.replace(/^(?:use|with|using|featuring|of|on the subject of|about|including|involving) /, ''));
  if (!main && /\b(?:about|featuring|involving) /.test(full))
    main = label(full.split(/\b(?:about|featuring|involving) /).at(-1));
  if (!main && /^([a-z'-]+)[, ]/.test(body) && /^(?:of |where |including |with |involving )/.test(body))
    main = label(body.replace(/^\w+ /, ''));
  const where = setting(full);
  let name = characterName(full);
  const called = /^([a-z][a-z'-]{1,16}) the (.+)$/.exec(main);
  if (called && okay(called[1]) && okay(called[2])) {
    main = 'a ' + called[2];
    if (!okay(main)) main = called[2];
    name = called[1];
  }
  const skill = label(/\b(?:who|that|which) (?:can|could|learned to|knew how to) (.+)/.exec(full)?.[1]);
  if (skill && !forbidden(skill, frameItem.ban)) frameItem.power = skill;

  const secondary = propsFor(full);
  if (!main && name) main = 'a traveler';
  frameItem.name = name;
  frameItem.actor = main;
  frameItem.place = where;
  if (
    secondary &&
    bare(secondary) !== bare(main) &&
    !where.endsWith(secondary) &&
    !body.includes(main + ',') &&
    !/^(?:two|three|these) (?:things|objects|items|elements)$/.test(secondary)
  ) {
    if (companions.test(secondary)) frameItem.friend = secondary;
    else frameItem.prop = secondary;
  }
  for (const part of body.split(/\s*,\s*|\s+(?:and|plus)\s+/).slice(1)) {
    const word = label(part.replace(/^(?:and|plus|use|include|add) /, ''));
    if (!word || bare(word) === bare(main) || frameItem.place.endsWith(word)) continue;
    if (sites.test(word) && !frameItem.place && okay('in ' + word)) {
      frameItem.place = 'in ' + word;
      continue;
    }
    if (companions.test(word) && !frameItem.friend && word !== frameItem.prop) {
      frameItem.friend = word;
      continue;
    }
    if (!frameItem.prop && word !== frameItem.friend) frameItem.prop = word;
  }
  if (!frameItem.place && main && sites.test(main) && !frameItem.prop && frameItem.friend && okay('in ' + main)) {
    frameItem.place = 'in ' + main;
    frameItem.actor = frameItem.friend;
    frameItem.friend = '';
  }
  if (!frameItem.actor || forbidden(frameItem.actor, frameItem.ban)) frameItem.actor = choose(frameItem, 0);
  if (!frameItem.place || forbidden(frameItem.place, frameItem.ban)) frameItem.place = choose(frameItem, 1);
  if (!frameItem.prop || forbidden(frameItem.prop, frameItem.ban)) frameItem.prop = choose(frameItem, 2);
  if (frameItem.name && forbidden(frameItem.name, frameItem.ban)) frameItem.name = '';
  if (frameItem.friend && forbidden(frameItem.friend, frameItem.ban)) frameItem.friend = '';
}
