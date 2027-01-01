import { lemma12, noun12 } from './learn12Lexicon.ts';

const irregular = new Map(
  Object.entries({
    ring: 'rang',
    rise: 'rose',
    fall: 'fell',
    grow: 'grew',
    come: 'came',
    choose: 'chose',
    freeze: 'froze',
    begin: 'began',
    dig: 'dug',
    spin: 'spun',
    shine: 'shone',
    feed: 'fed',
    light: 'lit',
    steal: 'stole',
    bend: 'bent',
    shake: 'shook',
    lend: 'lent',
    go: 'went',
    have: 'had',
    do: 'did',
    bring: 'brought',
    keep: 'kept',
    catch: 'caught',
    make: 'made',
    buy: 'bought',
    sell: 'sold',
    see: 'saw',
    write: 'wrote',
    take: 'took',
    find: 'found',
    give: 'gave',
    leave: 'left',
    read: 'read',
    send: 'sent',
    say: 'said',
    teach: 'taught',
    eat: 'ate',
    run: 'ran',
    build: 'built',
    know: 'knew',
    hide: 'hid',
    hold: 'held',
    get: 'got',
    fly: 'flew',
    put: 'put',
    cut: 'cut',
    tell: 'told',
    win: 'won',
    lead: 'led',
    meet: 'met',
    break: 'broke',
    hear: 'heard',
    draw: 'drew',
    feel: 'felt',
    throw: 'threw',
    wear: 'wore',
    lose: 'lost',
    ride: 'rode',
    sit: 'sat',
    swim: 'swam',
    drive: 'drove',
    stand: 'stood',
    speak: 'spoke',
    sing: 'sang',
    fight: 'fought',
    sleep: 'slept',
    think: 'thought',
    seek: 'sought',
    drink: 'drank',
    pay: 'paid',
  }),
);
const pastRoots = new Map([...irregular].map(([a, b]) => [b, a]));
export const many = (name: string) =>
  /^(?:i|we|you|they)$| and /.test(name) || noun12(name) !== name.replace(/^(?:the|an?) /, '');
const suffix = /[^aeiou]y$/;
export const third = (base: string) =>
  base === 'have'
    ? 'has'
    : suffix.test(base)
      ? base.slice(0, -1) + 'ies'
      : base + (/(?:s|sh|ch|x|z|o)$/.test(base) ? 'es' : 's');
const stem = (word: string) => (/^[^aeiou]*[aeiou][bdgmnprt]$/.test(word) ? word + word.at(-1)! : word);
export const pastOf = (base: string) =>
  irregular.get(base) ??
  (suffix.test(base) ? base.slice(0, -1) + 'ied' : base.endsWith('e') ? base + 'd' : stem(base) + 'ed');
export const ing = (base: string) =>
  (base.endsWith('ie') ? base.slice(0, -2) + 'y' : /[^e]e$/.test(base) ? base.slice(0, -1) : stem(base)) + 'ing';
export const root = (word: string) =>
  pastRoots.get(word) ??
  (irregular.has(word) ? word : undefined) ??
  (/^(?:is|was|are|were|be)$/.test(word)
    ? 'be'
    : /(?:sses|ches|shes|xes|zes|oes)$/.test(word)
      ? word.slice(0, -2)
      : lemma12(word));
export const formOf = (base: string, word: string) => {
  if (base === word || third(base) === word) return 'present';
  if (pastOf(base) === word || base + 'ed' === word) return 'past';
  if (ing(base) === word || base + 'ing' === word) return 'progressive';
  if (base === 'be' && /^(?:is|am|are|was|were)$/.test(word)) return /^w/.test(word) ? 'past' : 'present';
  return;
};
