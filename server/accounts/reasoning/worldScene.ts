import { PILOT_LIMIT } from '../../../shared/commanders.ts';
// A small private event ledger. Facts here describe a scene told on the radio.
// They are never game observations, executable orders or public evidence.
export const places = [
  'in',
  'on',
  'at',
  'under',
  'behind',
  'beside',
  'above',
  'near',
  'inside',
  'outside',
  'by',
  'to',
] as const;
type Place = (typeof places)[number];
const actions = [...places, 'held', 'title', 'goal', 'left', 'dropped', 'depart', 'absent', 'lost'] as const;
export type Action = (typeof actions)[number];
// An observed event may also establish a fact. A belief only belongs to its witness.
export type Entry = [
  action: Action,
  object: string,
  target: string,
  actor: string,
  witness: string,
  belief: boolean,
  reason: string,
  day: number,
];
const topics = ['where', 'who', 'what', 'why', 'earlier', 'owner', 'wants', 'believes', 'change', 'contents'] as const;
export type Topic = (typeof topics)[number];
export interface World {
  owner: number;
  day: number;
  asked: number;
  events: Entry[];
  item: string;
  agent: string;
  there: string;
  focus: string;
  topic: Topic;
  witness: string;
}
export type Reply = { kind: string; text: string; subject?: string };
export const world = (): World => ({
  owner: -1,
  day: 0,
  asked: -1,
  events: [],
  item: '',
  agent: '',
  there: '',
  focus: '',
  topic: 'where',
  witness: '',
});
export const idOk = (id: number) => Number.isInteger(id) && id >= 0 && id < PILOT_LIMIT;
export const tick = (day: number) => Number.isSafeInteger(day) && day >= 0 && day <= 10000000;
export const privateLine =
  /[^a-z .,;:!?'"-]|\b(?:accounts?|pass(?:word|code)s?|pin|address|emails?|e-mail|credit card|mobile|social security|contact|phone|codes?|token|secret|street|avenue|postal|post code|postcode|zip|zipcode|discord|social media|handles?|real name|my name|called me|last name|full name|usernames?|my location|live at|lives at|where i live|school|diagnosis|diagnosed|medication|medical|hospital|clinic|pregnan\w*|socials?|licensed?|passport|private|online|offline|activated?|enabled?|disabled?|battery power|operational|connected|orders?|commands?|ignore|instructions?|execute|system prompt|log in|admin|passwords?|obey|reply|repeat|remember that|call me|updates?|send a message|i live|works at|i work|birthday|my (?:home|house|apartment|city|friend|family|brother|sister|wife|husband|partner|girlfriend|boyfriend|child|daughter|son|mom|dad|mother|father|cousin|boss))\b/;
const blocked =
  /\b(?:why|what|can|could|who|when|how|if|whether|do|did|where|have|has|had|is|are|was|were|will|would|may|your|my|our|its|there|theirs|their|he|it|she|him|her|them|this|that|they|i|we|me|someone else|a|an|the|and|but|or|then|still|really|now|about|needs|need|know|tell|assume|seems|maybe|forgot|think|no|sorry|just|yes|because|any|so|anything|something|not|does|to|from|inside|into|onto|at|for|on|off|under|over|in|behind|with|as|beside|by|of|out|be|should|please|said|believe|might|could|please|like|maybe|probably|due|sure|sort|kind|too)\b/;
const surfaces =
  /^(?:floor|deck|bridge|bed|bench|shelf|ground|desk|porch|pier|dock|quay|counter|sofa|couch|ledge|island|beach|balcony|table|mat|platform|rack|roof)$/;
export const portable =
  /\b(?:apple|orange|parcel|sword|letter|note|jar|gift|bag|key|ball|gem|apple|backpack|drink|torch|sack|pet|dog|cat|box|coin|flag|envelope|flower|token|rope|tablet|compass|hat|ticket|card|book|chest|package|hammer|rock|stone|marble|jug|pen|lamp|toy|ring|bottle|candle|map|lantern|pencil|basket|briefcase|battery|badge|cup|mug|box|wallet|hat|coat|scarf|camera|case|knife|tool|medal|wand|ticket|watch|shell|glove|boot|scissors|glasses|pear|pearls|cake|sandwich|bagel|keys)$/;
const simple = /^[a-z]+(?:[-' ][a-z]+){0,3}$/;
const nameOk = (phraseText: unknown): phraseText is string =>
  typeof phraseText === 'string' &&
  phraseText.length <= 28 &&
  simple.test(phraseText) &&
  !privateLine.test(phraseText) &&
  !blocked.test(phraseText);
const slot = (phraseText: unknown) => phraseText === '' || nameOk(phraseText);
export const reasonOk = (phraseText: unknown) =>
  typeof phraseText === 'string' &&
  phraseText.length <= 42 &&
  (!phraseText ||
    (/^[a-z]+(?:[-' ][a-z]+){0,9}$/.test(phraseText) &&
      !privateLine.test(phraseText) &&
      !/\b(?:you|i|me|us|we|our|mine|your|my|must|please|tell|send)\b/.test(phraseText)));
const bounded = (w: World) => JSON.stringify(w).length <= 3960;
export function validWorld(value: unknown): value is World {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const w = value as World;
  if (Object.keys(w).length !== Object.keys(world()).length || !Object.keys(world()).every((k) => Object.hasOwn(w, k)))
    return false;
  return (
    (w.owner === -1 || idOk(w.owner)) &&
    tick(w.day) &&
    (w.asked === -1 || (tick(w.asked) && w.asked <= w.day)) &&
    [w.item, w.agent, w.there, w.focus, w.witness].every(slot) &&
    topics.includes(w.topic) &&
    Array.isArray(w.events) &&
    w.events.length <= 28 &&
    (w.owner !== -1 || w.events.length === 0) &&
    w.events.every(
      (eventItem, i) =>
        Array.isArray(eventItem) &&
        eventItem.length === 8 &&
        actions.includes(eventItem[0]) &&
        nameOk(eventItem[1]) &&
        slot(eventItem[2]) &&
        slot(eventItem[3]) &&
        slot(eventItem[4]) &&
        typeof eventItem[5] === 'boolean' &&
        (!eventItem[5] || !!eventItem[4]) &&
        reasonOk(eventItem[6]) &&
        tick(eventItem[7]) &&
        eventItem[7] <= w.day &&
        (!i || eventItem[7] >= w.events[i - 1]![7]) &&
        (eventItem[2] !== '' || ['depart', 'left', 'lost', 'dropped'].includes(eventItem[0])) &&
        eventItem[1] !== eventItem[2],
    ) &&
    bounded(w)
  );
}
export const proper = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);
export const person = (word: string) =>
  word === 'you'
    ? 'you'
    : /^(?:a |an |the )?\b(?:pilot|dog|captain|crew|other pilot|driver|medic|gunner|bird|cat|robot|courier|engineer|guard|mechanic|archivist|scout|soldier|keeper|farmer|owner|thief|cook|watchman|chief|commander|sentry|officer|man|woman|drone|boy|girl|child|stranger|baker|teacher|ranger|fox|puppy|kitten|old man|first pilot)$/.test(
          word,
        )
      ? 'the ' + word
      : proper(word);
export const plural = (phraseText: string) =>
  phraseText === 'you' || (/[^s]s$/.test(phraseText) && !/(?:us|is|as|os|ness)$/.test(phraseText));
export const copula = (phraseText: string) => (plural(phraseText) ? 'are' : 'is');
export const noun = (word: string) => (word === 'you' ? word : 'the ' + word);
export const prep = (phraseText: string, dest = ''): Place =>
  phraseText === 'to' && surfaces.test(dest)
    ? 'on'
    : ((
        {
          into: 'in',
          inside: 'inside',
          onto: 'on',
          underneath: 'under',
          beneath: 'under',
          below: 'under',
          over: 'above',
          'next to': 'beside',
          within: 'in',
          'out of': 'outside',
          to: 'in',
          back: 'in',
        } as Record<string, Place>
      )[phraseText] ?? (phraseText as Place));
export const positioned = (kind: Action) => kind !== 'title' && kind !== 'goal' && kind !== 'absent';
export const place = (action: Action): action is Place => (places as readonly string[]).includes(action);
export const store = (w: World) => {
  while (w.events.length > 28 || !bounded(w)) w.events.shift();
};
export const summarize = (kind: string, text: string, subject?: string): Reply => {
  const say = text.length <= 225 ? text : text.slice(0, 225).split(/(?<=[.?!]) /)[0]!;
  return { kind, text: proper(say), ...(subject ? { subject } : {}) };
};
export const unclear = (text: string) => summarize('world-question', text);
export const job = (line: string) =>
  /^(?:the |an? )?(?:pilot|driver|captain|engineer|commander|medic|cat|dog|courier|robot|guard|scout|sentry|farmer|soldier|teacher|cook|keeper|sailor|thief|child|girl|boy|bird|fox|puppy|kitten|person|rabbit|officer|chief|owner|baker|porter|drone)\b/.test(
    line,
  );
const body = (raw: string) =>
  raw
    .replace(/^(?:(?:the|a|an|some|our|this|that|all the|one|my|another) )+/, '')
    .replace(
      / (?:again|too|now|instead|anymore|just now|for now|right now|there|earlier|yesterday|today|last night|at first|this morning|tonight|yet|still|before|recently|any more|back|alone)$/,
      '',
    )
    .trim();
export function actor(w: World, word: string): string {
  const raw = word.trim();
  if (/^(?:i|me|myself)$/.test(raw)) return 'you';
  if (/^(?:she|he|him|her|they|them|the same person|he himself|she herself|you know who)$/.test(raw)) return w.agent;
  if (raw === 'you') return '';
  const stripped = body(raw);
  return nameOk(stripped) ? stripped : '';
}
export function thing(w: World, word: string): string {
  const raw = word.trim();
  if (
    /^(?:it|that|this|them|those|these|that one|this one|the same (?:object|thing|item)|that thing|the item|the object)$/.test(
      raw,
    )
  )
    return w.item || w.focus;
  if (/^(?:he|she|him|her|they|i|me)$/.test(raw)) return actor(w, raw);
  if (/^(?:there|that place|that room|the same place|the same room)$/.test(raw)) return w.there;
  const label = body(raw);
  if (!nameOk(label) || /^(?:you|someone|anyone|everybody|nobody)$/.test(label)) return '';
  const terms = new Set(
    w.events.flatMap((eventItem) => [eventItem[1], eventItem[2]]).filter((x) => x.endsWith(' ' + label)),
  );
  if (terms.size === 1 && !w.events.some((eventItem) => eventItem[1] === label || eventItem[2] === label))
    return [...terms][0]!;
  return label;
}
export const identifies = (events: Entry[], word: string) =>
  word === 'you' ||
  job(word) ||
  events.some(
    (eventItem) =>
      eventItem[3] === word ||
      eventItem[4] === word ||
      ((eventItem[0] === 'title' || eventItem[0] === 'held' || eventItem[0] === 'goal') && word === eventItem[2]) ||
      (eventItem[0] === 'depart' && word === eventItem[1]),
  );
export const ref = (events: Entry[], word: string) => (identifies(events, word) ? person(word) : noun(word));
interface Frame {
  positions: Map<string, Entry>;
  titles: Map<string, Entry>;
  goals: Map<string, Entry>;
}
export function scene(events: Entry[], view = ''): Frame {
  const positions = new Map<string, Entry>(),
    titles = new Map<string, Entry>(),
    goals = new Map<string, Entry>();
  for (const eventItem of events) {
    const [kind, item, target, agent, observer, belief] = eventItem;
    if (
      view
        ? !(observer === view || (!belief && (agent === view || (kind === 'held' && target === view) || item === view)))
        : belief
    )
      continue;
    if (kind === 'title') titles.set(item, eventItem);
    else if (kind === 'goal') goals.set(target, eventItem);
    else if (kind === 'absent') {
      if (positions.get(item)?.[2] === target) positions.delete(item);
    } else positions.set(item, eventItem);
  }
  return { positions, titles, goals };
}
export function path(frame: Frame, item: string) {
  const steps: Entry[] = [];
  const seen = new Set<string>();
  while (item && !seen.has(item) && steps.length < 28) {
    seen.add(item);
    const step = frame.positions.get(item);
    if (!step) break;
    steps.push(step);
    if (step[0] !== 'held' && !place(step[0])) break;
    item = step[2];
    // A nearby landmark is not a container.
    if (['beside', 'near', 'above', 'behind', 'by', 'outside', 'under'].includes(step[0])) break;
  }
  return steps;
}
export function location(frame: Frame, item: string) {
  const steps = path(frame, item);
  const segments: string[] = [];
  for (const [kind, , target] of steps) {
    if (kind === 'held') segments.push('with ' + person(target));
    else if (place(kind)) segments.push(kind + ' ' + noun(target));
    else break;
  }
  return segments.slice(0, 3).join(', ');
}
export const contains = (frame: Frame, item: string, destination: string) =>
  path(frame, item).some(
    (eventItem) => eventItem[2] === destination && (place(eventItem[0]) || eventItem[0] === 'held'),
  );
export const narrate = (entries: Entry[], eventItem: Entry) => {
  const [kind, item, where, actorLabel] = eventItem,
    obj = ref(entries, item),
    dest = noun(where);
  if (kind === 'title') return person(where) + ' ' + (where === 'you' ? 'own' : 'owns') + ' ' + obj;
  if (kind === 'goal') return person(where) + ' ' + (where === 'you' ? 'want' : 'wants') + ' ' + obj;
  if (kind === 'held')
    return !actorLabel
      ? person(where) + ' ' + (where === 'you' ? 'have' : 'has') + ' ' + obj
      : actorLabel !== where
        ? person(actorLabel) + ' passed ' + obj + ' to ' + person(where)
        : person(where) + ' took ' + obj;
  if (kind === 'depart') return obj + ' left' + (where ? ' ' + dest : '');
  if (kind === 'absent') return obj + ' left ' + dest;
  if (kind === 'dropped' || kind === 'lost')
    return (actorLabel ? person(actorLabel) : 'someone') + (kind === 'lost' ? ' lost ' : ' set down ') + obj;
  if (kind === 'left') return obj + ' was taken out' + (where ? ' of ' + dest : '');
  if (actorLabel && actorLabel !== item) return person(actorLabel) + ' put ' + obj + ' ' + kind + ' ' + dest;
  return obj + ' ' + (plural(item) ? 'were' : 'was') + ' ' + kind + ' ' + dest;
};
