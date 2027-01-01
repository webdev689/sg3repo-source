// Follow the current conversation before opening a new topic.
import { obstacleAt } from './commandCasualImagine.ts';
import { focus, label } from './commandCasualRead.ts';
import { domain, plural, scene, thing, upper, type Voice } from './commandCasualWorld.ts';
import {
  alias,
  askAbout,
  report,
  save,
  stance,
  wants,
  type Casual,
  type Mode,
  type Speak,
  type Turn,
} from './commandCasualMemory.ts';
import { opinions } from './commandCasualOpinions.ts';

export function riff(
  state: Casual,
  voice: Voice,
  line: string,
  input: string,
  say: Speak,
  point: string,
  aside: string,
  previous: Mode,
): Turn {
  const { pick, steady, appetite } = voice;
  const more =
    /^(?:(?:and |ok |but )?(?:more|another|another one|next|again|what else|go on|tell me more|keep going|continue|then what|what happened next|what happens next|what happened|and then|yes|yep|yeah|sure|open (?:it|the door)|then|what next|finish it))$/;
  const agree =
    /^(?:i agree|fair (?:enough|point)|true|yeah|sure|ok|yes|makes sense|you got it|correct|right|yep|exactly|definitely|good point|probably|absolutely|maybe|same|same here|good call|yess)$/;
  const denial =
    /^(?:nah|no|nope|no way|wrong|you're wrong|i disagree|i don't think so|no thanks|definitely not|not really|false)$/;
  const exchange =
    /^(?:and you|you|what about (?:you|yours)|how about (?:you|yours)|your turn|you too|do you|would you|what do you think|do you agree|what about it|your opinion|your thoughts)$/;
  const focusWord = focus(line);
  if (
    /\b(?:back to|earlier|before that|return to|talking about|old topic|the other (?:one|topic)|before (?:that|this))\b/.test(
      line,
    )
  ) {
    const old = state.topics.find((x) => line.includes(x)) ?? (previous === 'choice' ? aside : '');
    const subject = old || state.topics[1] || point;
    if (subject) {
      const fact = state.facts.find((x) => x[2] === subject);
      return say('revisit', (fact ? report(fact) : upper(subject) + '.') + ' ' + askAbout(subject, voice), subject, 6);
    }
    return say('clarify', 'I lost the thread. Which part do you want to go back to?');
  }
  if (state.part >= 0 && point && more.test(line) && !line.includes('another')) {
    state.part = Math.min(4, state.part + 1);
    if (state.part === 4)
      return say(
        'story',
        'Behind the door? ' + upper(thing(point)) + ', of course. That’s where the story started.',
        point,
      );
    return say('story', scene(voice, point, state.part), point);
  }
  const invented = () =>
    steady(
      'random' + state.count,
      'a stray cat',
      'the moon',
      'a spoon',
      'a sleepy robot',
      'a cup of tea',
      'the rain',
      'a lighthouse',
      'a song',
      'a bird',
      'the ocean',
      'a silver key',
    ).replace(/^(a|an|the) /, '');
  if (
    /^(?:what are you (?:even )?(?:saying|talking about)|i don't (?:get|understand|follow) (?:that|it|you)|can you rephrase (?:that|it)|explain that|what do you mean by that)\b/.test(
      line,
    )
  )
    return say('why', wants(state), point);
  if (/^(?:tell me a |give me a |a |another )?riddle\b/.test(line)) {
    const riddles = [
      ['shadow', 'I copy your steps but I can’t walk. Turn out the light and I’m gone.'],
      ['echo', 'I only speak after you do. The farther you stand from the wall, the longer I wait.'],
      ['clock', 'I tell you what you’re losing while you try to guess my name.'],
      ['map', 'I can hold an ocean without getting wet. Fold me up and take me with you.'],
    ];
    const [answer, clue] = riddles[(appetite('riddle') + state.count) % riddles.length]!;
    return say('question', clue + ' What am I?', answer, 10);
  }
  if (previous === 'question' && state.reason === 10 && point) {
    if (line.includes(point)) return say('answer', 'You got it. ' + upper(thing(point)) + '.', point);
    if (/^(?:i don't know|tell|give up|i give up|what|the answer|no clue|no idea|answer|hint)/.test(line))
      return say('answer', 'I was thinking of ' + thing(point) + '.', point);
    if (line.split(' ').length < 4) return say('question', 'That wasn’t my answer. One more guess?', point, 10);
  }
  const art = /\b(story|tale|joke|poem|poetry|riddle|make me laugh|something funny|make up something)\b/.exec(line);
  if (
    (art && !/\b(?:did you|i (?:read|heard|told|know)|not a|hate|like|my|what about)\b/.test(line)) ||
    (state.joke !== -1 && more.test(line))
  ) {
    const hint = line.match(/\b(?:involving|about|using|with|featuring|of)\s+(.+)/)?.[1] ?? '';
    const subject = label(hint) || focus(hint) || point || invented(),
      item = thing(subject);
    if (art && /story|tale|make up/.test(art[1]!)) {
      state.part = 0;
      return say('story', scene(voice, subject, 0), subject);
    }
    if (art && /poem|poetry/.test(art[1]!)) {
      const start = pick(
        'poem',
        'Under a borrowed sky',
        'Between the last stars',
        'Past the sleeping docks',
        'On the wrong side of dawn',
      );
      return say(
        'poem',
        start +
          ', ' +
          item +
          ' ' +
          (plural(subject) ? 'wait' : 'waits') +
          ' for ' +
          domain(subject).image +
          '. ' +
          pick('verse', 'So do I.', 'Even the dark keeps watch.', 'We let the morning find us there.'),
        subject,
      );
    }
    const slot = state.joke < 0 ? appetite(subject) % 5 : (state.joke + 1) % 5;
    state.joke = slot;
    const act = plural(subject) ? 'were' : 'was';
    const whom = steady('job' + subject, 'pilot', 'engineer', 'night watch', 'cook', 'scout');
    const place = pick('room', 'bridge', 'kitchen', 'radio room', 'hangar', 'airlock');
    const setup = upper(item) + ' applied for a job as our ' + whom + '. ';
    const jokes = [
      setup + 'Only candidate willing to work for ' + thing(invented()) + '.',
      'How did ' + item + ' get onto the ' + place + '? Same way I did. Nobody checked the paperwork.',
      'I told the crew ' + item + ' ' + act + ' in charge. Best meeting we’ve ever had.',
      'Imagine ' + item + ' in the ' + place + '. Now imagine me trying to explain that to the ' + whom + '.',
      'A ' +
        whom +
        ' asked me for ' +
        item +
        '. I gave them ' +
        thing(invented()) +
        '. Turns out the radio works fine. I just don’t listen.',
    ];
    return say('joke', jokes[slot]!, subject, 7);
  }
  if (
    !/^(?:if|what if)\b/.test(line) &&
    /\b(?:random|anything|surprise me|you (?:choose|pick|start)|ask me|start a conversation|what do you want to talk about|your turn to ask|something interesting|i'm bored|let's chat|just (?:chat|talk))\b/.test(
      line,
    )
  ) {
    const left = invented();
    const right = steady(
      'other' + state.count,
      'a second shadow',
      'a new name',
      'a voice',
      'the power to lie',
      'a terrible memory',
      'one wish',
      'a secret',
    );
    return say(
      'question',
      pick(
        'ask',
        'What if ' + thing(left) + ' had ' + right + '?',
        'You get to give ' + thing(left) + ' ' + right + '. Do you?',
        'Here’s a thought. Imagine ' + thing(left) + ' with ' + right + '. What changes first?',
      ),
      left,
      7,
    );
  }
  if (exchange.test(line) && point) {
    if (previous === 'talk')
      return say(
        'talk',
        pick(
          'moodmore',
          'Just glad to have somebody to talk to.',
          'Could use a break, honestly.',
          'Doing all right. Thanks for asking.',
        ),
      );
    if (previous === 'choice' && aside)
      return say('choice', 'Still ' + point + '. Why, are you trying to talk me into ' + aside + '?', point, 3, aside);
    if (previous === 'imagine' && state.angle)
      return say('imagine', 'I’m still stuck on ' + obstacleAt(state.angle) + '. What would you do?', point, 5);

    if (previous === 'feel')
      return say(
        'talk',
        pick('day', 'I’m all right. Happy to stay and listen.', 'Doing okay. Want me to keep you company?'),
      );
    const favorite = state.facts.find(([kind, , value]) => kind === 'favorite' && value === point);
    const mine = favorite && alias(favorite[1], voice);
    if (mine) return say('opinion', 'Mine would be ' + mine + '.', mine.toLowerCase(), 1);
    const positive = appetite(point) % 4 !== 0;
    return say('opinion', stance(voice, point, positive), point, positive ? 1 : 2);
  }
  // A direct answer must select one alternative. Extracting a noun phrase
  // here would discard the second half of another question.
  const preferred = line
    .replace(/^(?:i'd choose|i'd pick|i would choose|i would pick|i'd|i would|definitely|i pick|i choose) /, '')
    .replace(/^(?:the|a|an) /, '');
  if (previous === 'choice' && aside && point && !input.includes('?') && [point, aside].includes(preferred)) {
    save(state, 'like', preferred, preferred);
    return say(
      'learn',
      preferred === point
        ? 'That settles it. We’re both going with ' + point + '.'
        : 'You take ' + aside + ' and I’ll take ' + point + '. What sold you on ' + aside + '?',
      preferred,
      6,
    );
  }
  if (denial.test(line)) {
    if (previous === 'feel' || previous === 'pause' || previous === 'listen')
      return say('pause', 'All right. We can sit here a minute.');
    if (aside && point) return say('disagree', 'You’d go with ' + aside + '? What am I missing?', aside, 6, point);
    return say(
      'disagree',
      point
        ? pick(
            'deny',
            'Fair. What did I get wrong about ' + point + '?',
            'How do you see it?',
            'What would you change?',
          )
        : 'I’m listening. What did I miss?',
      point,
      6,
    );
  }
  if (
    /^(?:me too|me neither|same here|i do too|i like (?:that|it) too|same)$/.test(line) &&
    point &&
    previous === 'opinion'
  ) {
    const negative = state.reason === 2 || line === 'me neither';
    if (save(state, negative ? 'avoid' : 'like', point, point))
      return say(
        'learn',
        negative ? 'Good. We can skip ' + point + ' then.' : 'You too? ' + askAbout(point, voice),
        point,
        6,
      );
  }
  if (agree.test(line))
    return say(
      'answer',
      previous === 'feel' || previous === 'listen'
        ? 'Go on. I’m listening.'
        : point
          ? pick(
              'agree',
              'All right. ' + askAbout(point, voice),
              'Knew there was a reason we got along.',
              'Good. Now I’m curious what led you there.',
            )
          : pick('agree2', 'Go on.', 'I’m listening.', 'You’ve got my attention.'),
      point,
      6,
    );
  if (more.test(line) && point)
    return say(
      'talk',
      pick(
        'more',
        'Now I’m picturing ' + domain(point).image + '.',
        'There’s still ' + domain(point).cost + ' to figure out.',
        askAbout(point, voice),
      ),
      point,
    );
  if (previous === 'feel' || previous === 'listen' || previous === 'pause') {
    if (
      !input.includes('?') &&
      !/^(?:i'm thinking|i've been thinking|i wonder|imagine|suppose|are|can|tell|another)\b/.test(line) &&
      !/^(?:what|where|why|how|do|would|could|change|other|if|when|who|which|anyway)\b/.test(line)
    ) {
      return say(
        'listen',
        focusWord
          ? 'That part about ' + focusWord + ' stood out. How did that feel?'
          : 'Take your time. I’m still here.',
        focusWord || point,
        6,
      );
    }
  }
  return opinions(state, voice, line, say, point, previous, focusWord);
}
