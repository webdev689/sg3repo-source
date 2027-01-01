import { domain, thing, upper, plural, type Voice } from './commandCasualWorld.ts';
import { focus, label } from './commandCasualRead.ts';

const counter =
  /\b(?:what (?:would|do|could) (?:you|we|i) (?:do|say|think) if|what (?:would|might|could) happen if|what if|if|imagine|suppose|pretend (?:that )?)\s+/;
const action =
  /\b(could|would|can|didn't|suddenly|started|start|stopped|stop|were|are|was|had|got|became|become|turned into|turn into|woke up as|wakes? up as|bought|lived|lost|found|grew|invented|ran|disappeared|went|vanished|fell|grew|wanted)\b/;
const boundaries = /[.,!?;]|\s+(?:then|what would|how would|would you|do you|would i|can you|could you) /;
const verbs = [
  [
    /\b(?:talk|speak|voice|sang|sing|voices|words|language|talking|speaking|say|hear|communicate)\b/,
    'utterance',
    'talk',
    'staying quiet',
    'the first thing I’d ask',
    'who gets the last word',
  ],
  [
    /\b(?:fly|flying|wings|float|gravity|floating|levitate)\b/,
    'flight',
    'fly',
    'staying on the ground',
    'the view from up there',
    'landing in the right place',
  ],
  [
    /\b(?:invisible|disappeared|vanish|disappear|see through|gone|vanished|missing|stopped existing)\b/,
    'absence',
    'disappear',
    'leaving a trace',
    'the empty space',
    'noticing what was missing',
  ],
  [
    /\b(?:immortal|forever|die|death|never end|live forever|eternal|never age|grow old)\b/,
    'time',
    'live forever',
    'getting older',
    'the first hundred years',
    'finding new things to do',
  ],
  [
    /\b(?:read minds|mind reading|thoughts|dreams?|memories|remember|dreaming|feeling|sentient|conscious)\b/,
    'mind',
    'read thoughts',
    'keeping a secret',
    'the first thought',
    'knowing whose memory it was',
  ],
  [
    /\b(?:giant|huge|enormous|bigger|grow|big|large|size|massive|grew|giants)\b/,
    'big',
    'grow',
    'fitting through a door',
    'the view from above',
    'finding a big enough bed',
  ],
  [
    /\b(?:tiny|smaller|shrink|small|shrunk|little)\b/,
    'small',
    'shrink',
    'being seen',
    'the climb onto a chair',
    'getting someone’s attention',
  ],
  [
    /\b(?:rain|raining|rained|fall|falls|falling|fell|snowed)\b/,
    'fall',
    'fall',
    'staying dry',
    'the sound on the roof',
    'cleaning up the streets',
  ],
  [
    /\b(?:ruled?|took over|president|in charge|ran|boss|leader|king|queen)\b/,
    'power',
    'make the rules',
    'taking orders',
    'the first law',
    'getting everybody to agree',
  ],
  [
    /\b(?:travel|teleport\w*|rewind|backwards|reverse|restart|reset|stop time|freeze time|time machine)\b/,
    'journey',
    'start over',
    'keeping the old timeline',
    'one more chance',
    'choosing what to leave alone',
  ],
  [/\b(?:sleep|nap|asleep|dream|slept)\b/, 'rest', 'sleep', 'staying awake', 'the silence', 'knowing when to wake up'],
  [
    /\b(?:fight|beat|win|kick|defeat|against|versus|\d+)\b/,
    'number',
    'show up together',
    'finding room',
    'the sheer number of them',
    'counting them all',
  ],
] as const;

const clauses: string[] = [
  ...verbs.map((verb) => verb[5]),
  'what you’d eat',
  'keeping you out of the kitchen',
  'finding a charger',
  'getting your attention',
  'getting back to being myself',
  'finding out what we’ve been saying in front of it',
  'finding out what we’ve been saying in front of them',
  'getting surrounded',
  'working out who started it',
  'stopping once you get moving',
];
export function obstacleAt(index: number) {
  return clauses[index - 1];
}
export const concerns = clauses.length;
export function imagination(line: string, prior: string, voice: Voice) {
  const { pick, role } = voice;
  const source = line
    .replace(/^.*?\b(?:what if|imagine|pretend|suppose|if)\s+(?:that )?/, '')
    .split(boundaries)[0]!
    .trim();
  const identity =
    /\b(?:turned into|became|was|were|woke up as|become|turn into|could be|lived as|wake up as)\s+(?:a |an |the )?([a-z -]{2,36})/.exec(
      source,
    );
  const stem = source.split(action)[0]!;
  const agent = /^(?:how|could|would|do|what|why|when|if|i|you|they|it|she|he|their)\b/.test(stem) ? '' : label(stem);
  const subject =
    (/^(?:it|they|he|she)\b/.test(source) && prior) ||
    (identity && label(identity[1]!)) ||
    agent ||
    focus(source) ||
    prior;
  const item = subject ? thing(subject) : 'that';
  const game = verbs.find(([pattern]) => pattern.test(source)) ?? verbs.find(([pattern]) => pattern.test(line));
  const kind = domain(subject);
  const leader = role === 'quiet' || role === 'dry';
  const reply = (words: string, angle: string) => ({ text: words, subject, angle: clauses.indexOf(angle) + 1 });
  const actor = /^i\b/.test(source) ? 'you' : /^you\b/.test(source) ? 'me' : '';
  if (actor && game?.[1] === 'absence') {
    return reply(
      actor === 'you'
        ? 'First thing I’d do is listen for your footsteps. Would you let me know you were there?'
        : 'I’d keep a bell on me. Imagine trying to make friends when nobody can see you.',
      'getting your attention',
    );
  }
  if (identity && subject && actor && kind.kind !== 'mind' && game?.[1] !== 'absence' && game?.[1] !== 'flight') {
    const friendship = /\b(?:love|date|friends?|like me|hang out|leave me|keep me|miss me|still|marry|adopt)\b/.test(
      line,
    );
    const cost =
      kind.kind === 'animal'
        ? 'what you’d eat'
        : kind.kind === 'food'
          ? 'keeping you out of the kitchen'
          : kind.kind === 'device'
            ? 'finding a charger'
            : 'getting your attention';
    if (actor === 'you') {
      const issue =
        kind.kind === 'food'
          ? 'I’d put a very clear label on the fridge.'
          : kind.kind === 'animal'
            ? 'We’d need a signal so I’d know which one was you.'
            : 'How would I know it was you?';
      return reply((friendship ? 'Still you, even as ' + item + '. ' : upper(item) + '? ') + issue, cost);
    }
    return reply(
      'Me as ' +
        item +
        '? ' +
        pick('change', 'I’d want a way back first.', 'I’d try it for one day.', 'You’d have to cover my shift.') +
        ' Would you recognize me?',
      'getting back to being myself',
    );
  }
  const obstacle = game?.[5] ?? kind.cost;
  const hook = game?.[4] ?? kind.image;
  const who = subject ? upper(item) + '? ' : '';
  const question = role === 'curious' ? 'What would you try first?' : 'What made you think of that?';
  if (game) {
    const topic = game[1];
    const start = subject ? upper(item) : 'That';
    const call = plural(subject) ? 'they' : 'it';
    if (topic === 'utterance') {
      const ask = pick(
        'hear',
        'how long ' + call + ' had understood us',
        'what ' + call + ' had overheard',
        'which word ' + call + ' would choose first',
        'what ' + call + ' would call us',
      );
      return reply(
        start +
          '? I’d want to know ' +
          ask +
          '. ' +
          pick(
            'talk',
            'On second thought, maybe I wouldn’t.',
            'Can you imagine the complaints?',
            'Would you answer back?',
            'You get the second question.',
          ),
        'finding out what we’ve been saying in front of ' + (call === 'it' ? 'it' : 'them'),
      );
    }
    if (topic === 'absence') {
      const part =
        kind.kind === 'space'
          ? 'the sky'
          : kind.kind === 'people'
            ? 'the empty seats'
            : kind.kind === 'animal'
              ? 'how quiet it got'
              : kind.kind === 'drink'
                ? 'the late shift'
                : kind.kind === 'sound'
                  ? 'the silence'
                  : 'what changed around it';
      return reply(
        'Without ' +
          item +
          '? I think I’d notice ' +
          part +
          ' first. ' +
          pick('lost', 'Would you miss it?', 'What would take its place?', 'Would anyone else notice?'),
        obstacle,
      );
    }
    if (topic === 'number' && /\b(?:fight|beat|against|defeat|win|take on)\b/.test(line)) {
      const pack = plural(subject) || /\b(?:many|group|\d+)\b/.test(line);
      return reply(
        who +
          (pack
            ? pick(
                'mob',
                'In a line or all at once?',
                'Do they get time to organize?',
                'I could take one. Then I’m negotiating.',
              )
            : pick(
                'one',
                'I’d offer a truce.',
                'I’d want to know what we were fighting over.',
                'Is running away an option?',
              )),
        pack ? 'getting surrounded' : 'working out who started it',
      );
    }
    if (
      topic === 'flight' &&
      /\b(?:no|lost|without|vanish\w*|stop\w*|disappear\w*) gravity|gravity (?:vanish\w*|stop\w*|disappear\w*)/.test(
        line,
      )
    )
      return reply(
        'First I’d grab the nearest handle. Then I’d find out where my drink went.',
        'stopping once you get moving',
      );
    if (topic === 'fall')
      return reply(
        who +
          pick(
            'fall',
            'I’d stay indoors for the first minute.',
            'I’d want to hear it on a metal roof.',
            'Imagine looking up at that.',
          ) +
          ' Who gets to clean up? ',
        obstacle,
      );
    const curious = pick(
      'attention',
      'I keep thinking about ' + hook + '.',
      'What gets me is ' + hook + '.',
      'I’d be curious about ' + hook + '.',
    );
    return reply(
      who + (leader ? 'I’m stuck on ' + obstacle + '.' : curious + ' Then there’s ' + obstacle + '.'),
      obstacle,
    );
  }
  if (!subject)
    return reply('I lost track of who we’re imagining here. You, me, or somebody else?', 'who gets a choice');
  return reply(
    who +
      pick(
        'counter',
        'I’m already thinking about ' + obstacle + '.',
        'I’d probably try to ' + kind.use + '.',
        'Now I’m picturing ' + kind.image + '.',
      ) +
      ' ' +
      question,
    obstacle,
  );
}
export function suppose(line: string) {
  return (
    /\b(?:could|would|can)\b.*\b(?:beat|win|fight|defeat|take on)\b/.test(line) ||
    counter.test(line) ||
    /^(?:could you|would you|how many |what would|what superpower|do you ever imagine)\b/.test(line)
  );
}

const opposites: ReadonlyArray<readonly [string, string]> = [
  ['wet', 'dry'],
  ['hot', 'cold'],
  ['alone', 'together'],
  ['warm', 'cold'],
  ['light', 'dark'],
  ['alive', 'dead'],
  ['real', 'imaginary'],
  ['right', 'wrong'],
  ['up', 'down'],
  ['awake', 'asleep'],
  ['free', 'trapped'],
  ['quiet', 'loud'],
  ['moving', 'still'],
  ['true', 'false'],
  ['safe', 'in danger'],
  ['happy', 'sad'],
  ['fast', 'slow'],
  ['small', 'big'],
  ['good', 'bad'],
  ['here', 'somewhere else'],
  ['visible', 'invisible'],
  ['inside', 'outside'],
  ['empty', 'full'],
  ['heavy', 'light'],
  ['young', 'old'],
  ['different', 'the same'],
  ['beautiful', 'ugly'],
  ['early', 'late'],
  ['lost', 'found'],
  ['soft', 'hard'],
  ['hungry', 'full'],
  ['aware', 'unaware'],
  ['normal', 'strange'],
];
export function contrast(line: string) {
  const words = line.split(/\W+/);
  for (const [a, b] of opposites) {
    if (words.includes(a)) return [a, b] as const;
    if (words.includes(b)) return [b, a] as const;
  }
  return;
}
export function ponder(line: string, subject: string, voice: Voice) {
  const { pick } = voice;
  const pair = contrast(line);
  const item = thing(subject);
  const other = plural(subject) ? 'they' : 'it';
  if (pair) {
    const [term, alternative] = pair;
    const opening = pick('probe', 'Maybe.', 'I’m torn.', 'I keep coming back to this.');
    return (
      opening +
      ' ' +
      pick(
        'opposite',
        'How would ' +
          (other === 'it' ? 'it' : 'they') +
          ' recognize ' +
          term +
          ' without ever knowing ' +
          alternative +
          '?',
        'If all you knew was ' + term + ', how would you picture ' + alternative + '?',
        'Could you explain “' + term + '” to someone who’d never known “' + alternative + '”?',
      )
    );
  }
  if (
    /\b(?:know|think|feel|wonder|understand|realize|dream|aware|notice|think[s]? about|believe|recognize)\w*\b/.test(
      line,
    ) &&
    domain(subject).kind === 'animal'
  )
    return (
      'I wonder what ' +
      item +
      ' would make of us. ' +
      pick('animal', 'How could we find out?', 'What would count as proof?', 'Any way we could tell?')
    );
  const assoc = domain(subject);
  if (assoc.kind === 'mind' || assoc.kind === 'time') {
    const idea = pick(
      'idea',
      'If you could give it away, would you?',
      'Would you want to know for sure?',
      'Would it feel different if nobody else knew?',
      'Can you think of a time you were certain?',
    );
    return upper(subject) + ' makes me think of ' + assoc.image + '. ' + idea;
  }
  return (
    upper(item) +
    '? ' +
    pick(
      'what',
      'I’m stuck on ' + assoc.cost + '. What do you think?',
      'How would you test that?',
      'I don’t know enough to bet on it. What’s your hunch?',
    )
  );
}
