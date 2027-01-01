// Convert noun phrases and predicates into typed claims within one utterance.
import type { Claim } from './memory12.ts';
import { attributes, color, lemma12, material, noun12, phrase12, substances, verbPhrase } from './learn12Lexicon.ts';

export const roles = new Map(
  Object.entries({
    inventor: 'inventor',
    invent: 'inventor',
    devise: 'inventor',
    originate: 'inventor',
    designer: 'designer',
    design: 'designer',
    discover: 'discoverer',
    discoverer: 'discoverer',
    owner: 'owner',
    own: 'owner',
    operator: 'operator',
    operate: 'operator',
    run: 'operator',
    manage: 'operator',
    tend: 'operator',
    maintain: 'operator',
    keeper: 'operator',
    sell: 'seller',
    seller: 'seller',
    market: 'seller',
    trade: 'seller',
    make: 'maker',
    maker: 'maker',
    create: 'maker',
    creator: 'maker',
    build: 'maker',
    builder: 'maker',
    produce: 'maker',
    author: 'author',
    write: 'author',
    compose: 'author',
    found: 'founder',
    founder: 'founder',
    lead: 'leader',
    leader: 'leader',
    host: 'host',
    captain: 'captain',
  }),
);
const fields = new Map(
  Object.entries({
    type: 'kind',
    kind: 'kind',
    category: 'kind',
    species: 'kind',
    class: 'kind',
    form: 'kind',
    sort: 'kind',
    breed: 'kind',
    color: 'color',
    colour: 'color',
    shade: 'color',
    hue: 'color',
    material: 'material',
    metal: 'material',
    fabric: 'material',
    weight: 'weight',
    price: 'price',
    cost: 'price',
    size: 'size',
    shape: 'shape',
    purpose: 'can',
    function: 'can',
    ability: 'can',
    job: 'profession',
    profession: 'profession',
    location: 'location',
    name: 'name',
    nickname: 'name',
    title: 'name',
    cargo: 'cargo',
    ingredient: 'ingredient',
    spice: 'spice',
    seasoning: 'spice',
    duration: 'duration',
    destination: 'destination',
    origin: 'from',
    value: 'score',
    score: 'score',
  }),
);
const roleName = (word: string) => fields.get(word) ?? roles.get(word);
export const reference =
  /^(?:she|he|it|they|them|him|her|this|that|ours|these|those|theirs|this one|that one|the same one|the same thing|the former|the latter)$/;
const badNoun =
  /^(?:an?|and|then|or|the|each|some|every|all|of|in|at|on|with|from|for|of|to|now|before|after|like|just|is|are|was|were|do|does|has|have|can|must|finally|usually|only|even|again|still|used to|okay|well|once|also|no|yes|actually|thanks|please|alright|sorry|hey|hello|yesterday|today|tomorrow|tonight|again|tell|give|try|take|find|new subject|any|either|both|many|enough|different|lots|all right|real|always|sometimes|normally|whenever|recently)\b|\b(?:and|or|but|can|is|are|was|were|has|have|had|now|actually|just|always|really|either|every|only|from|for|to|however|without|during|instead|then|please|as|called|named)\b/;
export const bare12 = (value: string) => value.trim().replace(/^(?:the|a|an|our|all(?: the)?) /, '');
const time =
  /^(?:dawn|dusk|midday|noon|night|midnight|daybreak|sundown|sunrise|sunset|twilight|sunup|morning|evening|lunchtime|nightfall|afternoon|breakfast|lunch|dinner|[0-9]{1,2}(?: ?[ap]m)?|(?:[a-z]+ )?o'clock|weekends?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)$/;
const qualifier =
  /^(?:(?:old|new|young|ancient|modern|fresh|rare|wild|domestic|friendly|shy|quiet|gentle|worn|plain|simple|special|useful|common|local|portable|heavy|light|slow|fast|nocturnal|handmade|unusual|curious|strange|flying|glowing|bright|cute|rescue|first|second|third|assistant|little|newly|small|large|tiny|tall|baby|big|favorite|special|freshly|lesser|greater|single|large|magic|fancy) )+/;
export const canonical = (text: string) => text.replace(/\s+/g, ' ').trim();

export type Frame = {
  focus: string;
  known: string[];
  claims: Claim[];
  correction: boolean;
  negative: boolean;
};

export function resolve(frame: Frame, raw: string) {
  const text = canonical(raw);
  if (reference.test(text)) return frame.focus;
  const whole = bare12(text);
  if (frame.known.includes(whole)) return whole;
  const name = noun12(text);
  if (!name || name.length > 48 || !phrase12(name, 48) || badNoun.test(name) || name.split(' ').length > 6) return '';
  if (frame.known.includes(name)) return name;
  const shorter = name.replace(qualifier, '');
  if (frame.known.includes(shorter)) return shorter;
  return name;
}
export function add(frame: Frame, subject: string, relation: string, object: string, replace = false) {
  if (
    !subject ||
    !object ||
    !relation ||
    !phrase12(subject, 48) ||
    !phrase12(object, 84) ||
    !phrase12(relation.replace(/ when /, ' during '), 32) ||
    badNoun.test(subject)
  )
    return;
  if (subject === object && relation !== 'is') return;
  if (
    /^(?:a|an|the|other|than|and|or|an? different|different|various|some|true|sure|not|no|another|yes|now|our|different|too|very|really|always|right|wrong|fine|okay|cool|thanks)$/.test(
      object,
    )
  )
    return;
  const negative = frame.negative;
  if (
    frame.claims.some(
      (prior) =>
        prior.subject === subject &&
        prior.relation === relation &&
        prior.object === object &&
        !!prior.negative === negative,
    )
  )
    return;
  if (frame.claims.length >= 14) return;
  const fact: Claim = { subject, relation, object };
  if (negative) fact.negative = true;
  if (frame.correction || replace) fact.correction = true;
  frame.claims.push(fact);
  if (!frame.known.includes(subject)) frame.known.push(subject);
  frame.focus = subject;
}
function classify(frame: Frame, subject: string, raw: string, kind: boolean) {
  let value = substances(
    raw.replace(
      /^(?:made of|made out of|made from|built from|built out of|crafted from|constructed from|formed from|produced from) /,
      '',
    ),
  );
  if (!value || /\b(?:or|but|that|who|which|said|spoke|called)\b/.test(value)) return;
  const materialWord = value !== raw && /^(?:made|built|crafted|constructed|formed|produced) /.test(raw);
  if (materialWord) {
    for (const part of value.split(/ and /)) add(frame, subject, 'material', bare12(part));
    return;
  }
  const data: [string, string][] = [];
  value = value.replace(/^(?:(?:mostly|entirely|mainly|partly|completely|pure|solid|really|very) )+/, '');
  let head = value.replace(qualifier, '');
  for (const [field, pattern] of attributes) {
    const word = pattern.exec(value)?.[0];
    if (!word) continue;
    if (field === 'material' && color.test(word) && !kind && word === value) continue;
    if (field === 'color' && material.test(word) && kind) continue;
    data.push([field, word]);
    head = canonical(head.replace(word, '')).replace(qualifier, '');
  }
  if (kind) {
    if (!head) head = value;
    add(frame, subject, 'kind', noun12(head));
  } else if (!data.length) {
    add(frame, subject, 'is', value);
  }
  for (const [field, word] of data) add(frame, subject, field, word);
}

export function pair(frame: Frame, target: string, name: string) {
  const item = resolve(frame, target);
  const label = bare12(name);
  if (!item || !label || item === label || !phrase12(label, 48) || badNoun.test(label)) return;
  if (!frame.negative) add(frame, label, 'kind', item);
  add(frame, item, 'name', label);
  frame.focus = label;
}

export function transport(frame: Frame, subject: string, description: string) {
  const source =
    /^(?:sail|depart|leave|travel|fly|go|come|run|start|launch|arrive|return|set off|set sail)(?:s|d|ed)? (.+)$/.exec(
      description,
    );
  if (!source) return false;
  let route = source[1]!;
  const clock = /(?:^| )(?:at|by|around|every|in the|each|on|near|after|before) (.+)$/.exec(route);
  if (clock && time.test(clock[1]!)) {
    add(frame, subject, 'time', clock[1]!);
    route = route.slice(0, clock.index);
  }
  const ends = /^(?:from (.+?) )?(?:to|toward|for|into) (.+)$/.exec(route);
  if (ends) {
    if (ends[1]) add(frame, subject, 'from', bare12(ends[1]));
    add(frame, subject, 'destination', bare12(ends[2]!));
  } else if (route.startsWith('from ')) add(frame, subject, 'from', bare12(route.slice(5)));
  else if (route.startsWith('at ')) add(frame, subject, 'location', bare12(route.slice(3)));
  else if (route && description.startsWith('leave ')) add(frame, subject, 'from', noun12(route));
  return !route || !!ends || /^(?:from|at) /.test(route);
}
export function purpose(frame: Frame, subject: string, raw: string) {
  const activity = verbPhrase(
    raw.replace(/^(?:used |designed |built |meant |good |useful |intended |handy )?(?:for |to )/, ''),
  );
  if (!activity || /^(?:a|an|the|that|is|not|just|than|from|too) /.test(activity)) return;
  add(frame, subject, 'can', activity);
  const cargo =
    /^(?:carry|transport|haul|ship|deliver|bring|ferry|take|move) (.+?)(?: (?:between|across|to|through|from|over|at|into|inside|on|in) .+)?$/.exec(
      activity,
    );
  if (cargo) add(frame, subject, 'cargo', noun12(cargo[1]!));
  const feeds = /^(?:eat|feed on|consume|devour) (.+)$/.exec(activity);
  if (feeds) add(frame, subject, 'eat', noun12(feeds[1]!));
}
export function role(frame: Frame, raw: string) {
  const match = /^(.+?) (?:is|was|are|were) (.+)$/.exec(raw);
  if (!match) return false;
  const [, left, right] = match;
  const slot = /^(?:(?:the|its|their|her|his|our|a|an|current|new|former) )*([a-z]+)(?: (?:of|for|in|on) (.+))?$/.exec(
    left!,
  );
  const possesses = /^(.+?)'s (?:current |new |former )?([a-z]+)$/.exec(left!);
  const slotName = slot?.[1] ?? possesses?.[2] ?? '';
  const attr = roleName(slotName);
  if (attr) {
    const target = slot?.[2] ?? possesses?.[1];
    const item = target ? resolve(frame, target) : frame.focus;
    if (!item) return false;
    if (attr === 'name') pair(frame, item, right!);
    else if (attr === 'can') purpose(frame, item, right!);
    else add(frame, item, attr, right!.replace(/^(?:a|an|the) /, ''));
    return true;
  }
  const reversed = /^(?:the |a |an )?([a-z]+) (?:of|for|at) (.+)$/.exec(right!);
  if (reversed && roles.has(reversed[1]!)) {
    add(frame, resolve(frame, reversed[2]!), roles.get(reversed[1]!)!, bare12(left!));
    return true;
  }
  const passive = /^([a-z]+) by (.+)$/.exec(right!);
  if (passive) {
    const name = roles.get(lemma12(passive[1]!));
    if (name) {
      add(frame, resolve(frame, left!), name, bare12(passive[2]!));
      return true;
    }
  }
  return false;
}

export function describe(frame: Frame, subject: string, predicate: string) {
  if (!subject) return;
  let raw = predicate.replace(/^(?:a |an |the )?(?:kind|type|sort|form|species|breed|class) of /, 'a ');
  const type = /^an? /.test(raw);
  raw = raw.replace(/^(?:an?|the) /, '');
  const place =
    /^(?:(?:kept|found|stored|hidden|parked|placed|located|living|based|sitting|waiting|held|stashed|standing) )?(in|at|on|inside|under|beneath|near|beside|behind|above|below|outside|next to|within|from) (.+)$/.exec(
      raw,
    );
  if (place) {
    const where = bare12(place[2]!);
    if (time.test(where)) add(frame, subject, 'time', where);
    else add(frame, subject, place[1] === 'from' ? 'from' : 'location', where);
    return;
  }
  const value = /^(?:worth|valued at|priced at) (.+)$/.exec(raw);
  if (value) {
    add(frame, subject, /\bpoints?\b/.test(raw) ? 'score' : 'price', value[1]!);
    return;
  }
  const aliasRole = /^(.+?) (?:called|named|known as) (.+)$/.exec(raw);
  if (aliasRole) {
    classify(frame, subject, aliasRole[1]!, true);
    pair(frame, subject, aliasRole[2]!);
    return;
  }
  if (
    /^(?:for |(?:able|meant|designed|built|intended|used|supposed) to |(?:used|useful|capable|intended|good|helpful|designed|famous|known|handy) (?:for|of) )/.test(
      raw,
    )
  ) {
    purpose(
      frame,
      subject,
      raw.replace(
        /^(?:able|meant|designed|built|intended|used|supposed|useful|capable|good|helpful|famous|known|handy) (?:for|of|to) /,
        '',
      ),
    );
    return;
  }
  const relative = /^(.+?) (?:that|which|who|where) (.+)$/.exec(raw);
  const use =
    /^(.+?) (?:for|used to|designed to|used for|designed for|made to|meant to|built to|that can|to) (.+)$/.exec(raw);
  const withPart = /^(.+?) (?:with|containing|featuring) (.+)$/.exec(raw);
  const split = relative ?? use ?? withPart;
  if (split && type) {
    classify(frame, subject, split[1]!, true);
    const rest = split[2]!;
    if (withPart === split) add(frame, subject, 'has', noun12(rest));
    else if (/^(?:has|contains|features|holds) /.test(rest))
      add(frame, subject, 'has', noun12(rest.replace(/^\w+ /, '')));
    else if (/^(?:is|are) /.test(rest)) classify(frame, subject, rest.replace(/^\w+ /, ''), false);
    else {
      const cond = /^(.+?) (?:when|whenever|once) (.+)$/.exec(rest);
      purpose(frame, subject, (cond?.[1] ?? rest).replace(/^(?:players?|users?|people|animals?|one) /, ''));
      if (cond)
        add(frame, subject, 'condition', cond[2]!.replace(/^(?:(?:it|they) )?(?:gets?|becomes?|is|are|turns?) /, ''));
    }
    return;
  }
  if (raw.includes(' and ') && !type && !/^(?:made|built|crafted|formed|constructed) /.test(raw)) {
    for (const component of raw.split(' and ').slice(0, 3)) classify(frame, subject, component, false);
    return;
  }
  classify(frame, subject, raw, type);
}
