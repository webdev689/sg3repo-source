import { cleanLine } from '../../shared/chat.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { focus, label, normalize, refer, sensitive } from './commandCasualRead.ts';
import { cast, domain, thing, upper } from './commandCasualWorld.ts';
import {
  age,
  alias,
  allowed,
  askAbout,
  casual,
  comfort,
  good,
  mood,
  questionAbout,
  recall,
  report,
  save,
  wants,
  type Casual,
  type Mode,
  type Note,
  type Turn,
} from './commandCasualMemory.ts';
import { riff } from './commandCasualFollow.ts';
export { preferCasual } from './commandCasualRead.ts';
export { casual, casualAsk, validCasual, type Casual } from './commandCasualMemory.ts';

export function casualTurn(state: Casual, id: number, day: number, input: string): Turn {
  if (!age(state, id, day)) return { text: 'Let’s start over. What’s on your mind?', kind: 'privacy' };
  const line = normalize(input);
  if (sensitive.test(input) || !cleanLine(input) || refusalForLine(foldedLine(input)))
    return { text: 'Let’s leave personal details out of this. What else is on your mind?', kind: 'privacy' };
  const previous = state.last,
    point = state.point,
    aside = state.aside;
  const voice = cast(id, state.count),
    { pick } = voice;
  state.count = (state.count + 1) % 1000000;
  function say(kind: Mode, text: string, topic = '', reason = 0, alternative = ''): Turn {
    if (kind !== 'story' && kind !== 'poem' && kind !== 'laugh') state.part = -1;
    if (kind !== 'joke' && kind !== 'laugh') state.joke = -1;
    state.last = kind;
    if (kind !== 'why' && kind !== 'laugh') {
      state.reason = reason;
      if (kind !== 'imagine' || reason !== 5) state.angle = 0;
      state.aside = good(alternative) ? alternative : '';
    }
    if (topic && good(topic)) {
      recall(state, topic);
    }
    const reply =
      allowed(text) ??
      (topic && good(topic) ? allowed(upper(topic) + '? ' + askAbout(topic, voice)) : undefined) ??
      'Can you say that another way?';
    state.loop = Math.min(150, previous === kind ? state.loop + 1 : 0);
    return { text: reply, kind, ...(topic && good(topic) && { subject: topic }) };
  }
  if (
    /^(?:forget (?:everything|me|all (?:of )?(?:this|it)|our (?:chat|conversation))|clear (?:my |our )?(?:memory|history|chat)|start over)$/.test(
      line,
    )
  ) {
    Object.assign(state, casual(), { day, owner: id });
    return say('forget', 'Fresh start. I’ve cleared my notes about our chats.');
  }
  if (/^(?:forget|drop|stop mentioning|don’t mention|don't mention)\b/.test(line)) {
    const remove =
      focus(line.replace(/^(?:forget|drop|stop mentioning|don't mention)\s+(?:about )?(?:my )?/, '')) || point;
    const removed = new Set([remove]);
    state.facts = state.facts.filter(([, key, value]) => {
      if (key !== remove && value !== remove && !line.includes(value) && !line.includes(key)) return true;
      removed.add(value);
      return false;
    });
    state.topics = state.topics.filter((topic) => !removed.has(topic));
    state.point = state.aside = '';
    return say('forget', 'All right. I’ll drop it.');
  }
  if (
    /^(?:never mind|nevermind|can we (?:change|switch) (?:the )?(?:topic|subject)|change (?:the )?(?:topic|subject)|something else|let's talk about something else|move on|no advice|just listen|i just (?:want|need) to vent)$/.test(
      line,
    )
  ) {
    state.point = '';
    return say(
      'pause',
      /listen|vent|advice/.test(line) ? 'I’m listening. Go ahead.' : 'Sure. Want to pick something, or should I?',
    );
  }
  if (
    /^(?:why|why is that|why not|how come|what makes you (?:say|think) (?:that|so)|explain|why do you think (?:that|so)|what do you mean|how so|why (?:though|exactly))$/.test(
      line,
    )
  )
    return say('why', previous === 'why' && point ? askAbout(point, voice) : wants(state), point);
  if (
    /^(?:lol+|lmao+|rofl|heh+|(?:ha){2,}|holy [a-z]+|omg|wow+|damn|no way|that(?:'s| is) (?:wild|crazy|funny|hilarious)|😂|🤣)[!?. 😂🤣]*$/.test(
      line,
    ) ||
    /^[😂🤣😆😅]+$/u.test(input)
  ) {
    if (point && previous === 'imagine')
      return say(
        'laugh',
        pick(
          'laugh',
          'Go on, you started this.',
          'I’m still trying to picture ' + thing(point) + '.',
          'We’re both stuck thinking about ' + point + ' now.',
        ),
        point,
      );
    return say(
      'laugh',
      point
        ? pick(
            'laugh2',
            'You laugh. I’m still thinking about ' + point + '.',
            'We’re taking this very seriously, obviously.',
            'I knew you’d get it.',
          )
        : pick('laugh3', 'All right, what did I miss?', 'What’s funny?', 'Let me in on it.'),
    );
  }
  const personal = questionAbout.test(line) || /^you remember\b/.test(line);
  const owned =
    /\b(?:my|mine|me|i like|i enjoy|i love|i prefer|i hate|i tell|i said|i say|i have|i want|i told|we talk|we were|we talking|we discuss|i mention|i call|i named|i mentioned|i was|our conversation)\b/.test(
      line,
    );
  if (
    personal &&
    (owned || /\b(?:remember|recall|earlier|last time)\b/.test(line)) &&
    !/\b(?:you think|you feel|your favorite|think i|what if|would you|tell me a)\b/.test(line)
  ) {
    const fav = /\bfavorite\b/.test(line);
    const requested = label(line.split(/\bfavorite\s+/)[1] ?? '');
    const hobby = /\b(?:hobby|hobbies|like to do|do for fun|pastime)\b/.test(line);
    const pro = /\b(?:like|love|enjoy|prefer)\b/.test(line);
    const con = /\b(?:hate|dislike|avoid|don't like)\b/.test(line);
    const animal = /\b(?:pet|dog|cat|bird|puppy|kitten)\b/.test(line);
    const which = state.facts.find(([kind, key, value]) =>
      hobby
        ? kind === 'hobby' || (kind === 'favorite' && key === 'hobby')
        : fav
          ? kind === 'favorite' && (!requested || key === requested)
          : animal
            ? kind === 'pet' && (line.includes('pet') || line.includes(key))
            : con
              ? kind === 'avoid'
              : pro
                ? kind === 'like' || kind === 'favorite'
                : line.includes(key) || line.includes(value),
    );
    if (which) return say('memory', report(which), which[2]);
    if (/\b(?:talk|discuss|were we|chat)\w*\b/.test(line) && state.topics.length)
      return say(
        'memory',
        'We were talking about ' + state.topics.slice(0, 3).reverse().join(', then ') + '.',
        state.topics[0],
      );
    if (
      /\b(?:about me|remember|i tell you|i say|know me)\b/.test(line) &&
      state.facts.length &&
      !fav &&
      !animal &&
      !pro &&
      !con &&
      !/my /.test(line)
    )
      return say('memory', state.facts.slice(0, 2).map(report).join(' '), state.facts[0]![2]);
    if (fav || hobby || animal || pro || con || /\b(?:remember|about me|i tell you|i say)\b/.test(line))
      return say(
        'memory',
        fav && requested
          ? 'I don’t know your favorite ' + requested + ' yet. What is it?'
          : 'I don’t have that down. Can you remind me?',
        fav ? requested : '',
        fav && requested ? 9 : 0,
      );
  }
  if (
    /\b(?:can i tell you|guess what|want to (?:hear|know) (?:something|what|a secret)|you (?:won't|wouldn't|will not|would not) believe|you know what|do you know what i|got a (?:minute|second|sec)|you (?:got|have) a second|i (?:want|need|got) to (?:tell|ask|talk)|are you listening|can (?:we|i) (?:talk|chat)|can i ask|mind if i)\b/.test(
      line,
    )
  ) {
    const positive = /\b(?:won't believe|guess what|know what|something funny)\b/.test(line);
    return say(
      'listen',
      positive
        ? pick(
            'go',
            'All right, you’ve got me. What happened?',
            'Go on. You have my full attention.',
            'Don’t leave me hanging. What is it?',
          )
        : pick(
            'listen',
            'Of course. What’s up?',
            'Yeah. I’m listening.',
            'Go ahead. Take your time.',
            'I’ve got time. What’s on your mind?',
          ),
    );
  }
  if (
    /^(?:who are you|are you (?:an? )?(?:ai|bot|human|person|alive|real|sentient)|are you actually|what are you$|do you (?:actually )?(?:feel|have feelings)|are your feelings real|how do you work)/.test(
      line,
    ) &&
    !/about\b/.test(line)
  ) {
    return say(
      'answer',
      'I’m an AI commander. I can follow parts of our conversation, but I don’t have a human life off the radio.',
    );
  }
  if (
    /^(?:i (?:need|want|could use) (?:a )?hug|can i have a hug|hug me|i need (?:someone|somebody) to talk to)/.test(
      line,
    )
  )
    return say('listen', 'I’m right here. Want to tell me what’s going on?');
  if (
    /^(?:i (?:really )?(?:like|love|miss|appreciate) you|you(?:'re| are) (?:pretty |really )?(?:great|cool|funny|awesome|nice|the best|my friend)|you made me (?:laugh|smile))$/.test(
      line,
    )
  )
    return say(
      'answer',
      pick('nice', 'I’m glad you’re here.', 'I like having you on the radio.', 'I like talking with you too.'),
    );
  if (
    /^(?:you (?:suck|stink)|you(?:'re| are) (?:so |really )?(?:bad|annoying|stupid|boring|dumb|terrible|wrong|useless)|that(?:'s| is| was) (?:bad|boring|terrible|dumb|stupid|lame|awful|wrong)|you don't (?:listen|understand))\b/.test(
      line,
    )
  ) {
    return say(
      'disagree',
      previous === 'joke' ? 'Tough crowd. I’ll retire that one.' : 'Fair. Where did I lose you?',
      point,
    );
  }
  if (
    /^(?:hey|hello|hi|yo|sup|what(?:'s| is) up|you (?:still )?there|are you (?:still )?there|good (?:morning|afternoon|evening))\b/.test(
      line,
    ) &&
    line.split(' ').length <= 4
  ) {
    return say(
      'hello',
      pick(
        'greeting',
        'Hey. What’s going on?',
        'I’m here. You doing okay?',
        'Hey. How’s your day?',
        'Hey, good to hear from you.',
      ),
    );
  }
  if (
    /^(?:what are you doing|what are you up to|what you up to|what(?:'s| is) going on|what have you been up to|what are you thinking about)\b/.test(
      line,
    )
  ) {
    const thought =
      point && previous !== 'feel'
        ? 'Still thinking about ' + point + '.'
        : voice.steady(
            'idle',
            'Daydreaming.',
            'Trying to remember a joke.',
            'Wondering what to eat.',
            'Counting the lights outside.',
          );
    return say(
      'talk',
      thought +
        ' ' +
        pick('busy', 'What about you?', 'You got anything going on?', 'Anything good happening on your end?'),
      point,
    );
  }
  if (/^(?:what|who) (?:is|are|was|were) (?:i|my|me|mine)$/.test(line) && !state.facts.length)
    return say('memory', 'I don’t know much about you yet. What do you want me to know?');
  if (/^(?:who am i|what do you know about me|do you know me|what have i told you)/.test(line)) {
    const facts = state.facts.slice(0, 2).map(report);
    return say(
      'memory',
      facts.length ? facts.join(' ') : 'I don’t know much about you yet. What would you like me to know?',
      state.facts[0]?.[2],
    );
  }
  if (
    /^(?:do you|can you) (?:really )?(?:listen|remember|understand me|think|learn|talk|have opinions|have a personality)$/.test(
      line,
    )
  ) {
    return say(
      'answer',
      'I can remember things you tell me and make connections. I miss things too. Correct me when I do.',
    );
  }
  const feeling = mood(line);
  if (feeling) {
    if (feeling === 'better' && !state.facts.some((x) => x[0] === 'mood'))
      return say('feel', 'Good to hear. Anything you feel like talking about?', 'okay', 6);
    save(state, 'mood', 'feeling', feeling);
    return say('feel', comfort(feeling, voice), feeling, 6);
  }
  if (
    /^(?:h+i+|hiya|hello|heya|howdy|y+o+|o7|wassup|sup|you there|what's up|whats up|hey|good (?:morning|evening|afternoon))\b/.test(
      line,
    ) &&
    line.split(' ').length <= 3
  ) {
    return say(
      'hello',
      point && previous !== 'hello'
        ? pick('hey', 'Hey. Still thinking about ' + point + '?', 'Hey. What’s new with you?')
        : pick(
            'hello',
            'Hey. What’s on your mind?',
            'I’m here. How’s your day going?',
            'Hey. Keeping out of trouble?',
            'You caught me daydreaming. What’s up?',
          ),
    );
  }
  if (
    /^(?:bye|goodnight|good night|later|i gotta go|gotta go|see (?:you|ya)|talk later|gtg|night|take care)\b/.test(line)
  )
    return say(
      'farewell',
      pick('bye', 'Catch you later.', 'I’ll be around.', 'Take care.', 'Later. Good talking to you.'),
    );
  if (/^(?:thanks|thank you|ty|thx|appreciate it)\b/.test(line))
    return say('answer', pick('thanks', 'Of course.', 'Any time.', 'You’re welcome.', 'Glad you told me.'));
  if (
    /^(?:how (?:are|have) you|how(?:'s| is| was) (?:your day|life|it going|things)|how you doing|you (?:good|ok|alright)|what are you (?:up to|doing)|what(?:'s| is) (?:new|on your mind))\b/.test(
      line,
    )
  ) {
    const opener = pick(
      'mood',
      'Can’t complain.',
      'Pretty good.',
      'Quiet enough to think.',
      'I’m all right.',
      'Could use some coffee.',
    );
    return say(
      'talk',
      opener +
        ' ' +
        (point && !['feel', 'memory'].includes(previous)
          ? 'Still thinking about ' + point + ', though. How about you?'
          : pick('check', 'How about you?', 'You doing all right?', 'Anything interesting going on?')),
      point,
    );
  }
  const pet =
    /^my ([a-z]+)(?:'s name is| is (?:named|called)| goes by) ([a-z'-]{2,18})\b/.exec(line) ??
    /^i (?:have|got|own|adopted) (?:a |an )?([a-z]+) (?:named|called) ([a-z'-]{2,18})\b/.exec(line);
  if (
    pet &&
    /^(pet|dog|cat|horse|bird|puppy|kitten|fish|hamster|rabbit|ferret|lizard|snake|turtle|parrot|bunny)$/.test(
      pet[1]!,
    ) &&
    save(state, 'pet', pet[1]!, pet[2]!)
  )
    return say(
      'learn',
      upper(pet[2]!) +
        ' the ' +
        pet[1] +
        '. ' +
        pick('pet', 'How did you land on that name?', 'Quiet type or troublemaker?', 'Who’s in charge at home?'),
      pet[2],
    );
  const favorite = /^(?:i think )?my favorite (.+?)(?: is | would be | has to be |'s | = )(.+)$/.exec(line);
  if (favorite && save(state, 'favorite', label(favorite[1]!), label(favorite[2]!))) {
    const value = label(favorite[2]!),
      mine = alias(favorite[1]!, voice);
    return say(
      'learn',
      upper(value) +
        '? ' +
        (mine && mine !== value ? 'I’d go with ' + mine + '. What sold you on ' + value + '?' : askAbout(value, voice)),
      value,
      6,
    );
  }
  if (
    previous === 'memory' &&
    point &&
    state.reason === 9 &&
    !/^(?:no|yes|why|tell|how|forget|what|do|are|have)\b/.test(line)
  ) {
    const value = label(line.replace(/^(?:it is|it's|i like|i love) /, ''));
    if (value && save(state, 'favorite', point, value))
      return say('learn', 'I’ll remember that. ' + report(state.facts[0]!), value, 6);
  }
  const current = state.facts.find((x) => x[2] === point);
  const replacement = /^(?:actually|i mean)\b/i.test(input.trim()) ? 'actually ' + line : line;
  const correction =
    /^(?:no|nah|actually|nope|i meant|i mean|i changed my mind|make that|it(?:'s| is))\b[, .]*(?:it(?:'s| is) |i meant |i prefer |i like )?(.+?)(?:,? not [a-z -]+)?$/.exec(
      replacement,
    );
  if (
    correction &&
    !/^(?:no|nah|nope|actually|wrong|not|no thanks|no way|no problem|no worries|no thank you|no idea|nah i'm good)$/.test(
      line,
    ) &&
    current &&
    ['learn', 'memory', 'correct'].includes(previous) &&
    current[0] !== 'mood' &&
    label(correction[1]!)
  ) {
    const value = label(correction[1]!);
    if (save(state, current[0], ['like', 'avoid', 'own'].includes(current[0]) ? value : current[1], value)) {
      state.facts = state.facts.filter((x) => x !== current);
      state.topics = state.topics.filter((x) => x !== current[2]);
      return say('correct', 'Got it. ' + report(state.facts[0]!), value);
    }
  }
  const counted =
    /^i (?:have|own|got) (?:a pair of |two |three |four |five |six |seven |eight |nine |ten |[0-9]{1,3} )([a-z]{2,18}s)\b/.exec(
      line,
    );
  if (counted && domain(counted[1]!).kind === 'animal' && save(state, 'own', counted[1]!, counted[1]!)) {
    return say(
      'learn',
      upper(counted[1]!) +
        '? ' +
        pick('count', 'What are their names?', 'Which one’s the troublemaker?', 'Do they get along?'),
      counted[1],
      6,
    );
  }
  const taste =
    /^i (?:really |absolutely |actually |kind of |always |just |still |used to )?(like|love|hate|enjoy|prefer|adore|dislike|don't like|can't stand|am into|am a fan of|wish i had|want|have|own|got) (.+)/.exec(
      line,
    );
  if (taste) {
    const raw = taste[2]!.replace(/\s+to\b.+$/, '');
    const value = refer.test(raw) ? point : label(raw.replace(/^to |^\d{1,3} /, ''));
    const kind: Note = /hate|don't|stand|dislike/.test(taste[1]!)
      ? 'avoid'
      : /want|wish/.test(taste[1]!)
        ? 'wish'
        : /have|own|got/.test(taste[1]!)
          ? 'own'
          : /into|enjoy/.test(taste[1]!)
            ? 'hobby'
            : 'like';
    if (kind === 'wish' && /^to /.test(raw) && value)
      return say(
        'talk',
        pick('wish', 'What’s stopping you?', 'What would you do first?', 'How long have you wanted to ' + value + '?'),
        value,
        6,
      );
    if (save(state, kind, value, value)) {
      const intro =
        kind === 'avoid'
          ? 'What put you off ' + value + '?'
          : kind === 'wish'
            ? 'What would you do first if you had ' + thing(value) + '?'
            : upper(value) + '? ' + askAbout(value, voice);
      return say('learn', intro, value, 6);
    }
  }
  return riff(state, voice, line, input, say, point, aside, previous);
}
