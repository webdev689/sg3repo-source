// Choices and open-ended replies after the earlier conversation checks.
import { imagination, ponder, suppose, contrast } from './commandCasualImagine.ts';
import { focus, label, refer } from './commandCasualRead.ts';
import { domain, plural, upper, type Voice } from './commandCasualWorld.ts';
import {
  alias,
  askAbout,
  isTaste,
  report,
  stance,
  type Casual,
  type Mode,
  type Speak,
  type Turn,
} from './commandCasualMemory.ts';

export function opinions(
  state: Casual,
  voice: Voice,
  line: string,
  say: Speak,
  point: string,
  previous: Mode,
  focusWord: string,
): Turn {
  const { pick, steady, appetite } = voice;
  if (
    /^(?:what|which) (?:would|will|could|does|did) (?:it|he|she|they) (?:say|tell|ask|talk|do|sound)\b/.test(line) &&
    point
  ) {
    const speech = /\b(?:say|tell|ask|talk|sound)\b/.test(line);
    const fact = domain(point);
    const opener = plural(point) ? 'I imagine they’d' : 'I imagine it’d';
    const quote =
      fact.kind === 'animal'
        ? pick('petword', '“Where’s the food?”', '“I’ve had a name this whole time.”', '“That was my seat.”')
        : fact.kind === 'space'
          ? pick(
              'skyword',
              '“You look small from here too.”',
              '“What’s it like down there?”',
              '“I’ve been trying to get your attention.”',
            )
          : pick('firstword', '“About time you asked.”', '“Can you hear me now?”', '“Is it always this loud?”');
    return say(
      'imagine',
      speech ? opener + ' look right at us and say ' + quote : opener + ' try to ' + fact.use + '. What’s your guess?',
      point,
      5,
    );
  }
  const options = line
    .replace(
      /^(?:which (?:do |would )?you (?:like|prefer|choose|pick)|do you (?:prefer|like|want)|would you (?:prefer|choose|pick|rather)|pick (?:one|between)|choose (?:one|between)|which (?:one|is better)|are you (?:more of )?)[ ,:]+/,
      '',
    )
    .split(/\s+(?:or|vs\.?|versus)\s+/);
  if (options.length === 2) {
    const opt = (part: string) =>
      label(
        part
          .replace(
            /\b(?:would you rather|which|better|do you prefer|would you pick|and why|more|do you like|person)\b.*$/,
            '',
          )
          .trim(),
      ) || focus(part);
    const a = opt(options[0]!),
      b = opt(options[1]!);
    if (a && b && a !== b) {
      const score = (x: string) =>
        ['animal', 'color', 'food', 'drink', 'hobby', 'music', 'place'].some(
          (kind) => alias(kind, voice).toLowerCase() === x,
        )
          ? 2 ** 33
          : appetite(x);
      const [chosen, other] = score(a) > score(b) || (score(a) === score(b) && a < b) ? [a, b] : [b, a];
      if (
        /\b(?:would you rather|would you prefer)\b/.test(line) &&
        /^(?:fly|go|see|speak|talk|know|have|be|eat|give|lose|travel|live|fight|make|swim|breathe|get|walk|read|run|work|drink|sleep|ride|play|visit|wear|win|own)\b/.test(
          chosen,
        )
      ) {
        return say(
          'choice',
          'I’d rather ' +
            chosen +
            '. ' +
            pick(
              'reason',
              'Would you pick the same?',
              'I could be talked out of it, though.',
              'Tell me why I’m wrong.',
            ),
          chosen,
          3,
          other,
        );
      }
      const shared = domain(chosen).kind === domain(other).kind;
      const explanation = shared
        ? pick('bias', 'First instinct.', 'I’ll defend that one all day.', 'Close call.', 'You can have the other one.')
        : 'I’m thinking about ' + domain(chosen).image + '.';
      return say(
        'choice',
        pick('choice', upper(chosen) + '.', 'I’d pick ' + chosen + '.', 'Give me ' + chosen + '.') +
          ' ' +
          explanation +
          ' ' +
          pick('choice2', 'You?', 'What’s your pick?', 'Would you go for ' + other + '?'),
        chosen,
        3,
        other,
      );
    }
  }
  if (
    /^(?:what do you dream (?:of|about)|what would you (?:dream of|wish for)|what if you could (?:have|go|be) anything|if you could (?:have|go|be) (?:anything|anywhere|anyone)|what do you wish|if you had (?:a|one|three) wish|what(?:'s| is) your (?:dream|wish)|what do you (?:want (?:most|in life)|hope for))\b/.test(
      line,
    )
  ) {
    const thingWanted = steady(
      'wish',
      'a little house by the water',
      'a night sky with no ships in it',
      'a map of every place I could go',
      'a window big enough to see the whole sky',
      'a day where everybody gets home',
      'a room full of old books',
    );
    return say('imagine', 'If I could choose, I’d take ' + thingWanted + '. What about you?', 'dream', 1);
  }
  if (/\b(?:biggest fear|scares you|afraid of|fear most|makes you nervous|worries you)\b/.test(line)) {
    return say(
      'opinion',
      steady(
        'fear',
        'Calling out to a friend and getting silence back.',
        'Being the last one to know that somebody needed me.',
        'Getting so used to danger I stop seeing it.',
        'Seeing the same place twice and forgetting the first time.',
      ) + ' What about you?',
      'fear',
      6,
    );
  }
  if (/\b(?:day off|time off|free time|weekend off|day to yourself)\b/.test(line) && /you/.test(line))
    return say(
      'imagine',
      'I’d spend half of it ' + alias('hobby', voice) + '. The other half? Sleeping in.',
      alias('hobby', voice),
      1,
    );
  if (
    /\b(?:you|like to|want to|become|be)\b.*\b(?:human|a person|a real person)\b/.test(line) &&
    /would|could|want/.test(line)
  )
    return say(
      'imagine',
      steady(
        'human',
        'I’d want to know what rain feels like first.',
        'For a day? I’d spend it tasting everything.',
        'I’d be curious about dreams. Do you remember yours?',
      ),
      'people',
      6,
    );
  if (
    /\b(?:alone|life|others|anyone)\b/.test(line) &&
    /\b(?:universe|galaxy|space|out there|other planets)\b/.test(line)
  ) {
    return say(
      'question',
      steady(
        'life',
        'I’d like to think somebody out there is asking the same thing.',
        'I don’t know. Half of me hopes we hear an answer. The other half likes the quiet.',
        'Who knows? Imagine the first time two strangers a galaxy apart ask each other that.',
      ),
      'universe',
      4,
    );
  }
  if (
    /\b(?:meaning|point|purpose) of (?:life|living|it all|everything)|\b(?:what(?:'s| is) (?:life|love|happiness|friendship)|why are we here)\b/.test(
      line,
    )
  ) {
    const thought = steady(
      'purpose',
      'giving somebody a reason to look forward to tomorrow',
      'the people you’d go back for',
      'making something you won’t get to see finished',
      'the small things that make you want another day',
      'finding somebody you can sit with in silence',
    );
    return say('opinion', 'For me it’s ' + thought + '. What about you?', focusWord || 'life', 6);
  }
  if (/^(?:have you ever|do you remember ever|did you ever)\b/.test(line)) {
    const topic = focusWord || point;
    if (/\b(?:lost|miss|loved|loss|hurt|lonely|died)\b/.test(line))
      return say('listen', 'I can’t claim a human memory of that. Is someone on your mind?', topic, 6);
    const lead = 'I don’t have a memory of that. ';
    return say('talk', lead + (topic ? askAbout(topic, voice) : 'Have you?'), topic, 6);
  }
  if (suppose(line)) {
    const result = imagination(line, point, voice);
    state.angle = result.angle;
    return say('imagine', result.text, result.subject, 5);
  }
  const favorite =
    line.match(/\byour favorite (.+)/)?.[1] ??
    line.match(/^what (.+?) do you (?:like|enjoy) (?:the )?(?:best|most)/)?.[1];
  if (favorite) {
    const mine = alias(favorite, voice);
    if (mine)
      return say(
        'opinion',
        pick('favorite', upper(mine) + ', every time.', 'I’d pick ' + mine + '.', 'Probably ' + mine + '.') +
          ' What’s yours?',
        mine.toLowerCase(),
        1,
      );
    return say('clarify', 'Give me two to choose from. I want to hear your picks first.', focus(favorite), 6);
  }
  if (
    /^(?:tell me about yourself|what (?:are you like|do you like|do you enjoy|makes you happy)|what(?:'s| is) your thing|what do you do for fun|what are your hobbies|do you have (?:a hobby|hobbies))/.test(
      line,
    )
  ) {
    const subject = alias('hobby', voice);
    return say(
      'opinion',
      'I like ' +
        subject +
        '. ' +
        steady(
          'parting',
          'What do you do when nobody needs anything from you?',
          'What do you do for fun?',
          'How about you?',
        ),
      subject,
      1,
    );
  }
  const opinion =
    /^(?:do you (?:like|love|enjoy|dislike|hate|prefer|believe in)|would you eat|are you (?:a fan of|into|afraid of)|what do you (?:think|feel) (?:of|about)|how do you feel about|what(?:'s| is) your take on|how about|what about|thoughts on|your thoughts on|do you ever think about|would you try|ever tried)\s+(.+)/.exec(
      line,
    );
  if (opinion) {
    const query = opinion[1]!;
    const word = refer.test(query) ? point : label(query) || focus(query) || point;
    if (!word) return say('clarify', 'What are we talking about?');
    if (domain(word).kind === 'mind') return say('question', ponder(line, word, voice), word, 6);
    const positive = appetite(word) % 4 !== 0;
    const personalChoice = state.facts.find((x) => isTaste(x[0]) && x[2] === word);
    const extra = personalChoice
      ? positive === (personalChoice[0] !== 'avoid')
        ? 'Sounds like we agree.'
        : 'We might have to disagree there.'
      : askAbout(word, voice);
    if (alias('color', voice) === word || (state.last === 'opinion' && point === word && state.reason === 1))
      return say('opinion', 'Still my pick. ' + extra, word, 1);
    return say(
      'opinion',
      stance(voice, word, positive) + ' ' + extra,
      word,
      domain(word).kind === 'thing' ? 6 : positive ? 1 : 2,
    );
  }
  const subject = focusWord || point;
  if (
    /\b(?:dropped|broke|forgot|spilled|cracked|misplaced|burned|knocked over|tripped|wrecked|ruined|burnt|locked out|fell|stole|stealing|stolen)\b/.test(
      line,
    ) &&
    subject
  ) {
    const mishap = domain(subject).kind;
    const consequence =
      mishap === 'food' || mishap === 'drink'
        ? 'Can you save any of it?'
        : mishap === 'animal'
          ? 'Is this a habit or a new trick?'
          : 'Did you manage to sort it out?';
    return say('talk', pick('oops', 'Oh no.', 'That’s rough.', 'Oh, ' + subject + '?') + ' ' + consequence, subject, 6);
  }
  if (
    /\b(?:think|believe|wonder|explain|imagine|ever thought|know|meaning of|aware|dream)\b/.test(line) ||
    (contrast(line) && /^(?:is|are|would|why|does|how|did|what)\b/.test(line))
  ) {
    if (subject) return say('question', ponder(line, subject, voice), subject, contrast(line) ? 4 : 5);
  }
  if (/^what (?:do you want|would you wish for)|^if you could (?:have|choose)|^make a wish/.test(line)) {
    const dream = steady(
      'dream',
      'a week without an alarm',
      'a room with a real window',
      'a garden on the bridge',
      'the ability to speak every language',
    );
    return say('opinion', 'I’d take ' + dream + '. And you?', 'dream', 1);
  }
  if (
    /^(?:how many|when did|who|where|what year|how far|how big|calculate|solve|how do|why|can you tell me|which)\b/.test(
      line,
    )
  ) {
    return say(
      'clarify',
      subject
        ? 'I’m missing part of that. What do you already know about ' + subject + '?'
        : 'I can’t tell from that alone. Can you give me a clue?',
      subject,
      6,
    );
  }
  if (
    subject &&
    /\b(?:back|used to|yesterday|today|saw|had|just|lost|told|found|ate|met|took|made|went|heard|spent|dreamt|was|walked|did|got|bought|watched|happened)\b/.test(
      line,
    )
  ) {
    const answer = pick(
      'experience',
      'What happened next?',
      'How did that turn out?',
      'Were you expecting that?',
      'What did you do?',
    );
    return say('talk', upper(subject) + '? ' + answer, subject, 6);
  }
  if (subject) {
    if (line === point || (previous === 'clarify' && subject === point))
      return say(
        'talk',
        pick(
          'repeat',
          'You’ve brought up ' + subject + ' twice. What am I missing?',
          'Go on. You have my attention.',
          'What part of ' + subject + ' should I be thinking about?',
        ),
        subject,
        6,
      );
    const known = domain(subject).kind !== 'thing';
    const memory = state.facts.find((x) => x[2] === subject);
    const welcome = memory
      ? report(memory)
      : point && point !== subject && domain(subject).kind === domain(point).kind && known
        ? 'From ' + point + ' to ' + subject + '.'
        : upper(subject) + '?';
    return say(known ? 'talk' : 'clarify', welcome + ' ' + askAbout(subject, voice), subject, 6);
  }
  return say(
    'clarify',
    pick(
      'unclear',
      'I missed that. Say it another way?',
      'Give me a little more to go on.',
      'You lost me there. What do you mean?',
      'Want to start with the strange part?',
    ),
  );
}
