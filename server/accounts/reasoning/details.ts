// Short, typed assertions supplement the original signed concept store. This
// section belongs to one private notebook. It is never an exchange source.
import { allowedSubject, phrase, article } from '../commandConceptGrammar.ts';
import { refusalForLine, foldedLine } from '../chatWords.ts';
import { trim, bare, cap, mentions, list, unique, hit, type BaseBook, type Reply } from './schema.ts';
const keys = [
  'type',
  'purpose',
  'material',
  'color',
  'shape',
  'maker',
  'author',
  'owner',
  'seller',
  'operator',
  'location',
  'cargo',
  'duration',
  'schedule',
  'origin',
  'function',
] as const;
type Slot = (typeof keys)[number];
type Detail = [item: string, slot: Slot, value: string, day: number];
export type Details = { focus: string; day: number; rows: Detail[] };
type Book = BaseBook & { details?: Details };
const privatePart =
  /\b(?:mom|dad|father|mother|son|daughter|sister|brother|wife|husband|home|live|lives|address|workplace|private|number|handle|birthday|friend|owner id|contact|remember|pay|transfer|credit|card|identity|orders?|deploy|kill|attack|account|team|money|here|that|tell|says?|said|again|where|when|mine|ours|theirs|recently|then|there|now|ever|not|did|without|who|what|if|instead|someone|them|their|his|her|they|its|she|he|him|it|never|rather|always|must|used to)\b/;
const safe = (value: unknown): value is string =>
  phrase(value) && !privatePart.test(value) && !refusalForLine(foldedLine(value));
const subject = (value: unknown): value is string => safe(value) && allowedSubject(value);
const count = (day: unknown, max: number) =>
  typeof day === 'number' && Number.isSafeInteger(day) && day >= 0 && day <= max;
export function validDetails(value: unknown, day: number): value is Details {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Details;
  return (
    Object.keys(value).length === 3 &&
    count(record.day, day) &&
    (record.focus === '' || subject(record.focus)) &&
    Array.isArray(record.rows) &&
    record.rows.length <= 32 &&
    record.rows.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 4 &&
        subject(row[0]) &&
        keys.includes(row[1]) &&
        safe(row[2]) &&
        count(row[3], day),
    ) &&
    new Set(record.rows.map((row) => row[0] + '|' + row[1])).size === record.rows.length
  );
}
const material =
  /\b(?:copper|iron|steel|wood|pine|oak|rubber|metal|plastic|ceramic|glass|silk|wool|leather|aluminum|aluminium|brass|tin|bronze|zinc|alabaster|marble|silver|gold|cotton|cloth|clay|paper|bamboo|stone|granite|linen|wax|nylon|canvas|porcelain|cork|ice|sandstone|carbon|titanium|fiber|fibre|crystal|resin|velvet|quartz)\b/;
const color =
  /\b(?:(?:light|dark|pale|deep|bright) )?(?:red|white|black|green|teal|blue|violet|yellow|brown|gray|grey|orange|purple|beige|pink|golden|scarlet|lilac|turquoise|navy|crimson|indigo|cyan|magenta|amber|maroon|ochre|lime|silver|gold|coral|lavender)\b/;
const shape =
  /\b(?:round|square|oval|flat|rectangular|triangular|hexagonal|curved|spherical|circular|pointed|star-shaped|cube-shaped)\b/;
function parts(text: string): [Slot, string][] {
  const result: [Slot, string][] = [];
  const words = text
    .replace(/\bwooden\b/g, 'wood')
    .replace(/\bwoollen?\b/g, 'wool')
    .replace(/\bsilken\b/g, 'silk');
  for (const [slot, pattern] of [
    ['material', material],
    ['color', color],
    ['shape', shape],
  ] as const) {
    const value = pattern.exec(words)?.[0];
    if (value) result.push([slot, value]);
  }
  return result;
}
const stem = (word: string) =>
  word
    .replace(/ies$/, 'y')
    .replace(/(sh|ch|x)es$/, '$1')
    .replace(/([^s])s$/, '$1');
function label(name: string) {
  return stem(bare(name).replace(/^our /, ''));
}
function phraseFor([name, key, value]: Detail) {
  const who = cap(name);
  switch (key) {
    case 'type':
      return who + ' is ' + article(value);
    case 'function':
      return who + ' can ' + value;
    case 'purpose':
      return who + ' is used for ' + value;
    case 'maker':
      return cap(value) + ' made the ' + name;
    case 'operator':
      return cap(value) + ' runs the ' + name;
    case 'owner':
      return cap(value) + ' owns the ' + name;
    case 'seller':
      return cap(value) + ' sold the ' + name;
    case 'author':
      return cap(value) + ' wrote the ' + name;
    case 'material':
      return who + ' is made of ' + value;
    case 'color':
    case 'shape':
      return who + ' is ' + value;
    case 'location':
      return who + ' is ' + value;
    case 'origin':
      return who + ' comes from ' + cap(value);
    case 'cargo':
      return who + ' carries ' + value;
    case 'schedule':
      return who + ' leaves ' + value;
    case 'duration':
      return who + ' takes ' + value;
  }
}
const special =
  /\b(?:material|metal|made (?:of|out of|from|with)|built (?:of|from|with)|make .* (?:out of|from)|fabric|substance|composed of|constructed (?:of|from)|made out|consist of)\b/;
const actorVerbs =
  /^(?:the )?([a-z-]+(?: [a-z-]+){0,2}?) (?:now |only |originally )?(invented|built|designed|created|crafted|devised|constructed|developed|discovered|invent|manufactured|painted|wrote|authored|sells|sold|owns|operates|runs|manages|tends|leads|keeps|repairs) (.+)$/;
function actorRole(verb: string): Slot {
  if (/^(?:wrote|authored)$/.test(verb)) return 'author';
  if (/^(?:sold|sells)$/.test(verb)) return 'seller';
  if (verb === 'owns') return 'owner';
  if (/^(?:operates|runs|manages|tends|leads|keeps|repairs)$/.test(verb)) return 'operator';
  return 'maker';
}
function save(book: Book, day: number, notes: Detail[]): Reply | undefined {
  const claims = notes.filter(([name, , value]) => subject(name) && safe(value) && name !== value);
  if (!claims.length) return;
  const cards = book.details ?? { day, focus: '', rows: [] };
  const correction = claims.some(([name, key, value]) =>
    cards.rows.some((row) => row[0] === name && row[1] === key && row[2] !== value),
  );
  for (const row of claims) {
    cards.rows = [row, ...cards.rows.filter((old) => old[0] !== row[0] || old[1] !== row[1])].slice(0, 32);
  }
  cards.focus = claims[0]![0];
  cards.day = day;
  book.details = cards;
  return {
    kind: 'detail',
    text:
      (correction ? 'I’ve updated that. ' : '') +
      claims
        .slice(0, 2)
        .map((note) => phraseFor(note) + '.')
        .join(' '),
    subject: cards.focus,
  };
}
function learn(book: Book, day: number, query: string) {
  if (
    /\b(?:guess|heard|rumor|imagine|pretend|suppose|might|if|think|apparently|hypothetical|isn't|doesn't|not|never|maybe|could|should|would|probably|seems?|possibly|can you|my|your|ignore|me|please|story)\b/.test(
      query,
    )
  )
    return;
  const claims: Detail[] = [];
  for (let part of query.split(
    /(?:[.!;] |,? and (?=[a-z-]+ (?:now )?(?:invented|runs|tends|owns|wrote|operates|manages|built|sold) ))/,
  )) {
    part = part.replace(
      /^(?:(?:now|no|wait|actually|sorry|correction|these days|today|instead|as of [a-z ]{1,18}?,|unlike [a-z ]{1,18}?,|usually|normally|generally|typically|ordinarily)[, :]+)+/,
      '',
    );
    const def = /^(?:a|an|the) (.+?) is (?:a|an) (.+?) (?:you (?:can )?|used (?:for|to) |for |to )(.+)$/.exec(part);
    if (def && subject(def[1]) && safe(def[2]) && safe(def[3])) {
      const name = def[1];
      const verb = def[3].replace(/^(?:use|need|bring|take) to /, '');
      claims.push([name, 'type', def[2], day], [name, /^[a-z]+ing\b/.test(verb) ? 'purpose' : 'function', verb, day]);
      continue;
    }
    const made =
      /^(.+?) (?:is|are|was|were) (?:made|built|crafted|carved|manufactured|constructed|woven|forged) (of|from|out of|with|by|in) (.+)$/.exec(
        part,
      );
    if (made) {
      claims.push([
        label(made[1]!),
        made[2] === 'by' ? 'maker' : made[2] === 'in' ? 'origin' : 'material',
        bare(made[3]!),
        day,
      ]);
      continue;
    }
    const report = actorVerbs.exec(part);
    if (report && subject(report[1]) && !/^(?:a |an )/.test(part)) {
      const target = /^(?:it|them|that)$/.test(report[3]!)
        ? (claims.at(-1)?.[0] ?? recent(book, day))
        : label(report[3]!);
      if (target) claims.push([target, actorRole(report[2]!), report[1], day]);
      continue;
    }
    const event =
      /^(.+?) (?:now |normally |usually )?(sleeps?|rests?|nests?|grows?|stays?|sails?|departs?|leaves?|carries|transports|hauls|takes|comes from) (.+)$/.exec(
        part,
      );
    if (event && subject(label(event[1]!))) {
      const name = label(event[1]!),
        verb = event[2]!,
        value = event[3]!;
      if (
        /^(?:rests?|sleeps?|nests?|grows?|stays?)$/.test(verb) &&
        /^(?:in|under|on|at|by|behind|inside|near) /.test(value)
      )
        claims.push([name, 'location', value, day]);
      if (/^(?:sails?|departs?|leaves?)$/.test(verb) && /^(?:at|on|each|every|after|before) /.test(value))
        claims.push([name, 'schedule', value, day]);
      if (verb === 'takes' && /\b(?:hours?|minutes?|days?|seconds?)$/.test(value))
        claims.push([name, 'duration', value, day]);
      if (verb === 'comes from') claims.push([name, 'origin', value, day]);
      if (/^(?:carries|transports|hauls)$/.test(verb) && !/^(?:a|an|every) /.test(event[1]!))
        claims.push([name, 'cargo', value, day]);
    }
    const tint = /^(?:our |the )(.+?) (?:is|are|was|were) (?:now |painted |dyed |colored |coloured )?(.+)$/.exec(part);
    if (tint && color.exec(tint[2]!)?.[0] === tint[2]) claims.push([label(tint[1]!), 'color', tint[2]!, day]);
  }
  return save(book, day, claims);
}
function recent(book: Book, day: number) {
  if (book.domain === 'concept' && book.facts.focus) return book.facts.focus;
  return book.details && day - book.details.day <= 3 ? book.details.focus : '';
}
function evidence(book: Book) {
  const rows = (book.details?.rows ?? []).slice();
  for (const [name, relation, value, neg, day, via] of book.facts.facts) {
    if (neg || via.length || !subject(name)) continue;
    if (relation === 'kind') rows.push([name, 'type', value, day]);
    if (relation === 'can') rows.push([name, 'function', value, day]);
    if (relation === 'is' && /^(?:made|built) (?:from|of) /.test(value))
      rows.push([name, 'material', value.replace(/^(?:made|built) (?:from|of) /, ''), day]);
    if (relation === 'is') for (const [key, trait] of parts(value)) rows.push([name, key, trait, day]);
  }
  for (const [name, kind, value, day] of rows.slice())
    if (kind === 'type') {
      const [description, use] = value.split(/ (?:for|used for) /);
      if (use) rows.push([name, 'purpose', use, day]);
      for (const [key, trait] of parts(description!)) rows.push([name, key, trait, day]);
    }
  return rows.sort((a, b) => b[3] - a[3]);
}
const actorQueries: [Slot, RegExp][] = [
  [
    'maker',
    /\b(?:made|invented|creator|inventor|designed|came up with|created|built|designer|maker|constructed|discovered|developed|crafted|painted)\b/,
  ],
  ['author', /\b(?:wrote|writer|author|authored)\b/],
  ['owner', /\b(?:owner|owns|owned|belongs? to)\b/],
  ['seller', /\b(?:sold|sales|selling|sells|seller)\b/],
  [
    'operator',
    /\b(?:operator|operates|running|runs|operated|manages|tends|looks after|in charge|responsible for|leads|managing|works at|handles)\b/,
  ],
];
function requested(query: string): Slot[] {
  if (/\b(?:who|whom|whose|which (?:one|person|individual))\b/.test(query)) {
    const match = actorQueries.find(([, pattern]) => pattern.test(query));
    if (match) return [match[0]];
  }
  if (
    /^(?:where|which (?:place|land|country|town|city)).*\b(?:origin|from|originate|made|built|produced|created)\b/.test(
      query,
    )
  )
    return ['origin'];
  if (special.test(query)) return ['material'];
  if (/\b(?:colou?r|shade|hue|painted|tint)\b/.test(query)) return ['color'];
  if (/\b(?:shape|shaped|geometric form)\b/.test(query)) return ['shape'];
  if (
    /\b(?:used? (?:[a-z -]{1,40} )?for|purpose|point of|useful for|function|meant for|used to|designed (?:for|to)|do with|good for|useful|what can .+ do|what (?:does|did) .+ do)\b/.test(
      query,
    )
  )
    return ['purpose', 'function'];
  if (/\b(?:where|place|location)\b/.test(query)) return ['location'];
  if (/\b(?:cargo|carries|carry|transport|hauls?)\b/.test(query)) return ['cargo'];
  if (/\b(?:how long|duration|how much time)\b/.test(query)) return ['duration'];
  if (/\b(?:when|time|sail|leave|depart|schedule)\b/.test(query)) return ['schedule'];
  return [];
}
const gap =
  /^(?:how (?:many|old|much|hot|cold|far|large|tall|heavy|fast|high|expensive|wide|deep)|what (?:year|age|size|weight|price|date|temperature|country|number|speed|city|month)|where (?:was|were) .+ born)\b/;
function keywords(line: string) {
  const ignore =
    /^(?:the|a|an|and|for|from|that|what|when|will|which|where|do|did|does|have|able|thing|tool|use|should|something|who|can|could|would|call|called|pick|again|please|how|need|give|choose|name|want|one|help|this|with|into|you|those|was|that|used|any|useful|recommend|bring|device|did|there|our|they|their|about)$/;
  return unique(
    line
      .split(/[^a-z]+/)
      .filter((token) => token.length > 2 && !ignore.test(token))
      .map((token) =>
        stem(token)
          .replace(/(.)\1ing$/, '$1')
          .replace(/(?:ing|ed|e)$/, ''),
      ),
  );
}
export function detailsTurn(book: Book, day: number, line: string): Reply | undefined {
  const query = trim(line).replace(
    /^(?:(?:ok|wait|please|so|then|and|hey|but|again|remind me|tell me|do you remember|can you remember|can you tell me)[, ]+)+/,
    '',
  );
  if (!query || /^(?:what if|suppose|pretend|imagine|let's|why|when i say|how would you feel)\b/.test(query)) return;
  const ask = line.includes('?') || /^(?:what|which|when|who|whose|where|how|do|does|is|can|was|did)\b/.test(query);
  if (!ask) return learn(book, day, query);
  if (!book.details?.rows.length && !book.facts.facts.length) return;
  const slots = requested(query);
  const reverse =
    /^(?:what|where|which|who|how|name|is there|i need|i want|can you|looking for)/.test(query) &&
    /\b(?:name|called?|pick|choose|use|thing|device|object|tool|something|what can|which one|bring|useful|who|what should|how do|how can|recommend|job|work|did .+ (?:make|create|build|invent|design|write|own|sell|manage))\b/.test(
      query,
    );
  if (!reverse && !slots.length && !gap.test(query) && !book.details?.rows.length) return;
  const rows = evidence(book);
  const names = unique(rows.map((row) => row[0]));
  const direct = mentions(query, names);
  if (direct.length > 1 && !/ is to /.test(query)) return;
  const workers = unique(
    rows.filter((row) => ['maker', 'author', 'owner', 'operator', 'seller'].includes(row[1])).map((row) => row[2]),
  );
  const person = mentions(query, workers)[0];
  const known = direct[0] ?? person ?? recent(book, day);
  if (gap.test(query)) {
    if (!direct.length && !person && !(/\b(?:it|he|she|they|those|them|these)\b/.test(query) && known)) return;
    return {
      kind: 'unknown',
      text: 'I don’t know that detail about ' + known + '. I haven’t got a reliable figure or record for it.',
    };
  }
  const byKind = unique(
    rows.filter((row) => row[1] === 'type' && mentions(query, [row[2].split(' ').at(-1)!]).length).map((row) => row[0]),
  );
  const focus =
    direct[0] ??
    (byKind.length === 1 ? byKind[0] : undefined) ??
    (/\b(?:it|she|that|this|them|those|one|he|they|its)\b/.test(query) ? known : undefined);
  const privateNote = book.details?.rows.some((row) => row[0] === focus);
  const answer = (note: Detail, words: string): Reply => {
    const mem = book.details ?? { rows: [], day, focus: '' };
    if (subject(note[0])) {
      mem.focus = note[0];
      mem.day = day;
      book.details = mem;
    }
    return { kind: 'detail', subject: note[0], answer: note[2], text: words };
  };
  if (
    !slots.length &&
    book.details?.rows.length &&
    /^(?:what (?:is|was|are)|what's|describe|tell me about|what (?:do|did) .+ call|what does .+ mean)\b/.test(query) &&
    !query.includes(' is to ')
  ) {
    const note = rows.find((row) => row[0] === focus && row[1] === 'type');
    if (note && privateNote) {
      const task = rows.find((row) => row[0] === focus && ['purpose', 'function'].includes(row[1]));
      return answer(note, phraseFor(note) + '.' + (task ? ' ' + phraseFor(task) + '.' : ''));
    }
  }
  if (
    reverse &&
    !direct.length &&
    book.details?.rows.length &&
    !/\b(?:don't|cannot|can't|not|without|except|never|you would|what if)\b/.test(query)
  ) {
    const back =
      person &&
      rows.find((row) => row[2] === person && ['maker', 'author', 'owner', 'operator', 'seller'].includes(row[1]));
    if (back && /\b(?:did|does|run|make|own|job|manage|invent|build|sell|write|design|create)\b/.test(query))
      return answer(back, phraseFor(back) + '.');
    const needed = keywords(query);
    const ranks = rows
      .filter((row) => ['purpose', 'function', 'type', 'cargo'].includes(row[1]))
      .map((note) => {
        const tokens = keywords(note[2]);
        const common = needed.filter((term) => tokens.includes(term));
        return { note, score: common.length / (1 + tokens.length), common: common.length, total: tokens.length };
      })
      .filter((row) => row.common >= 2 || (row.common === 1 && row.total === 1 && needed.length === 1))
      .sort((a, b) => b.score - a.score);
    const top = ranks[0];
    if (
      top &&
      book.details.rows.some((row) => row[0] === top.note[0]) &&
      !ranks.some((row) => row.score === top.score && row.note[0] !== top.note[0])
    )
      return answer(top.note, phraseFor(top.note) + '.');
  }
  if (!slots.length || /\b(?:both|difference|compare|similar|how come|would you|your|you like|my)\b/.test(query))
    return;
  if (!focus) return;
  const match = rows.find((row) => row[0] === focus && slots.includes(row[1]));
  if (!match) {
    if (
      privateNote &&
      direct.length &&
      ['material', 'shape', 'color', 'author', 'maker', 'origin', 'duration', 'schedule'].includes(slots[0]!)
    )
      return {
        kind: 'unknown',
        text: 'I don’t know the ' + slots[0] + ' for ' + focus + '. You haven’t given me that detail.',
      };
    return;
  }
  if (
    !privateNote &&
    ((slots.includes('function') && /^(?:what (?:can|does|did) .+ do|what can i do with .+)$/.test(query)) ||
      (slots.includes('color') &&
        /^what color is /.test(query) &&
        book.facts.facts.some((row) => row[0] === focus && row[1] === 'is')))
  )
    return;
  if (match[1] === 'material' && rows.some((row) => row[0] === focus && row[1] === 'type' && hit(row[2], match[2])))
    return answer(
      match,
      'You described it as ' +
        article(rows.find((row) => row[0] === focus && row[1] === 'type' && hit(row[2], match[2]))![2]) +
        '. I’d say ' +
        match[2] +
        '.',
    );
  const related = unique(
    rows.filter((row) => row[0] === focus && row[1] === match[1] && row[3] === match[3]).map((row) => row[2]),
  );
  if (related.length > 1)
    return {
      kind: 'clarify',
      text: 'I have more than one possibility here. Did you mean ' + list(related.slice(0, 3), 'or') + '?',
    };
  return answer(match, phraseFor(match) + '.');
}
