import { article, many, cap, definite, forbidden, intro, pick, place, who, type Play, type Mood } from './playFrame.ts';

// Select a durable problem, not a new random line at every turn. Questions
// about causes, objects and endings all use the same story state.
type Thread = {
  clue: string;
  miniature: string;
  reason: string;
  fork: string;
  turn: [string, string, string];
  cost: [string, string, string];
  close: string;
  moral: string;
};
const paths: Thread[] = [
  {
    miniature: 'A tiny voice asked for help getting home, so they followed it to a house the size of a thimble.',
    clue: 'A tiny voice asked for directions home.',
    reason: 'The voice had been trying to get home since winter.',
    fork: 'The voice knew two routes. The short one went through a sleeping giant’s pocket.',
    turn: ['They took the long way.', 'They slipped through the pocket.', 'They waited for the giant to wake.'],
    cost: [
      'The stars changed places twice along the way.',
      'A sneeze sent everyone flying.',
      'The giant offered a lift on one shoulder.',
    ],
    close: 'At last a second voice called back, “You’re late for supper.”',
    moral: 'Asking for directions can be the bravest part of coming home.',
  },
  {
    miniature: 'By sunrise even the shadow they’d picked up along the way had a friend.',
    clue: 'There were two shadows, and one kept waving.',
    reason: 'The spare shadow was looking for somebody to follow.',
    fork: 'The extra shadow reached for a hand. The other one tried to run.',
    turn: ['They waved back.', 'They went after the runaway.', 'They waited in the dark.'],
    cost: [
      'Both shadows began an elaborate dance.',
      'It led them to a street full of shadows without owners.',
      'In the dark they could finally hear the shadows whisper.',
    ],
    close: 'At sunrise the shadows were holding hands.',
    moral: 'It’s easier to find a friend when you wave back.',
  },
  {
    miniature: 'When a stranger offered to buy their best memory, they decided to keep it.',
    clue: 'An old receipt showed a purchase dated tomorrow.',
    reason: 'Somebody had paid a whole afternoon to buy back yesterday.',
    fork: 'The seller offered to undo one mistake. The price was one good memory.',
    turn: ['They kept the memory.', 'They took the deal.', 'They offered a new memory instead.'],
    cost: [
      'Yesterday stayed exactly as it was.',
      'For a moment nobody could remember the way home.',
      'The seller sat down to hear a story.',
    ],
    close: 'When tomorrow arrived, the receipt was blank.',
    moral: 'You can lose a lot trying to get yesterday back.',
  },
  {
    miniature: 'Somewhere a tune was missing three notes, and they knew just how it ended.',
    clue: 'Then every sound stopped except a faraway tune.',
    reason: 'The tune was trying to finish its last verse.',
    fork: 'The tune broke off three notes from the end. Something nearby was listening.',
    turn: ['They sang the missing notes.', 'They whistled a different ending.', 'They waited through the silence.'],
    cost: [
      'The whole place hummed along.',
      'An echo took the new tune and ran with it.',
      'An old voice finally found the last three notes.',
    ],
    close: 'One by one, the ordinary sounds came back.',
    moral: 'Sometimes the quiet part belongs to somebody else.',
  },
  {
    miniature: 'One turn of a broken clock brought the tide back in.',
    clue: 'Someone had left a message in the dust, “Please return the tide.”',
    reason: 'The tide had gone out and forgotten when to come back.',
    fork: 'A trail of shells led away from the water. The smallest shell was ticking.',
    turn: [
      'They followed the trail.',
      'They held the little shell to the light.',
      'They waited for the ticking to stop.',
    ],
    cost: [
      'It ended at a clock with a missing hand.',
      'A tiny wave broke against the glass.',
      'For one heartbeat even the wind held still.',
    ],
    close: 'The next wave brought back every footprint the sea had ever taken.',
    moral: 'Even an ocean can lose track of time.',
  },
  {
    miniature: 'The line for the last dance went in a circle, so everyone started dancing.',
    clue: 'A queue formed before anyone knew what it was for.',
    reason: 'Someone at the back had mistaken the gathering for a party.',
    fork: 'At the front was a little sign that read “Last chance.” Nobody would go first.',
    turn: ['They offered the first place to a stranger.', 'They went first.', 'They walked around to the back.'],
    cost: [
      'The stranger started a round of applause.',
      'Everyone else followed in a great rush.',
      'The queue turned out to be a perfect circle.',
    ],
    close: 'The sign turned over. The other side read “First dance.”',
    moral: 'Waiting for someone else to start is a good way to go in circles.',
  },
  {
    miniature: 'Their reflection asked for a day off, so they threw a blanket over the mirror.',
    clue: 'A soft knock came from the wrong side of a mirror.',
    reason: 'The reflection wanted a day off.',
    fork: 'The reflection suggested trading places until sunset. Behind it, everything ran backwards.',
    turn: [
      'They agreed to a trial run.',
      'They stepped straight through.',
      'They stayed on their own sides and talked.',
    ],
    cost: [
      'Even a wave took three attempts to get right.',
      'The sun began to rise in the west.',
      'It turned out they both wanted a holiday.',
    ],
    close: 'That evening the reflection waved first.',
    moral: 'Even the person in the mirror might need a rest.',
  },
  {
    miniature: 'By morning they’d built a shelter for a thousand grateful ants.',
    clue: 'A tiny flag appeared. Someone was claiming the place for the ants.',
    reason: 'The ants needed a new home before the rain.',
    fork: 'A scout offered a crumb in exchange for shelter. Thousands more waited in perfect rows.',
    turn: ['They accepted the crumb.', 'They built a shelter together.', 'They asked for time to think.'],
    cost: [
      'The scout insisted on a signed receipt.',
      'By morning the ants had added a ballroom.',
      'The ants held an election while they waited.',
    ],
    close: 'The first rain found every ant indoors.',
    moral: 'A small offer can carry a lot of trust.',
  },
];
const coda: Record<Mood, string[]> = {
  plain: [
    'That’s how the story goes, anyway.',
    'Someone still tells that story every winter.',
    'That’s where I’d leave it.',
    'By morning the tracks had disappeared.',
  ],
  comic: [
    'Naturally, somebody sent a bill.',
    'And that’s why there’s a sign about it now.',
    'There was a parade. Nobody knew which way to march.',
    'The official report called it a quiet afternoon.',
  ],
  warm: [
    'Someone had saved them a seat by the fire.',
    'That night there was room for everyone at the table.',
    'And for the first time in years, it felt like home.',
    'Nobody had to go home alone.',
  ],
  eerie: [
    'Something is still tapping on my window.',
    'I found the exact same mark under my door this morning.',
    'That was the last time anybody saw the sun.',
    'There’s a second set of footprints outside your door.',
  ],
  sad: [
    'The last chair at the table stayed empty.',
    'They still set a place for the friend who never came back.',
    'The goodbye came too soon.',
    'Nobody remembered who was missing until winter.',
  ],
  adventure: [
    'The next ridge was already calling.',
    'Then the chase began all over again.',
    'There was another world just beyond the hill.',
    'They were over the horizon before breakfast.',
  ],
};
const details: Record<Mood, string[]> = {
  plain: ['Just before dawn', 'That afternoon', 'On the longest day of the year', 'A little after midnight'],
  warm: [
    'In the warm light of morning',
    'One bright morning',
    'On the first day of spring',
    'At the very end of winter',
  ],
  comic: [
    'In a spectacular bit of bad planning',
    'Exactly three minutes late',
    'By a hilarious mistake',
    'After a serious dispute over breakfast',
  ],
  sad: ['On a lonely evening', 'On the day of the last goodbye', 'One gray afternoon', 'In a long and lonely winter'],
  eerie: [
    'In the eerie half-light',
    'Just after the last light went out',
    'On a night without stars',
    'In a strange, cold hush',
  ],
  adventure: [
    'A breath ahead of the storm',
    'In a race against time',
    'Just before the ground shook',
    'As the storm broke',
  ],
};
const choose = (frameItem: Play, key: number, options: string[]) => {
  const index = pick(frameItem.owner, frameItem.serial, key, options.length);
  for (let i = 0; i < options.length; i++) {
    const candidate = options[(index + i) % options.length]!;
    if (!forbidden(candidate, frameItem.ban)) return candidate;
  }
  return '';
};
export function fit(frameItem: Play) {
  if (!frameItem.ban.length) return true;
  const available = paths
    .map((arc, i) => ({ arc, i }))
    .filter(({ arc }) => !forbidden(JSON.stringify(arc).replace(/"/g, ' '), frameItem.ban));
  if (!available.length) return false;
  if (!available.some((row) => row.i === frameItem.thread)) {
    frameItem.thread = available[pick(frameItem.owner, frameItem.serial, 600, available.length)]!.i;
  }
  return true;
}
const frame = (frameItem: Play) => paths[frameItem.thread]!;
const full = (frameItem: Play) => intro(frameItem);
const item = (frameItem: Play) => article(frameItem.prop);
const site = (frameItem: Play) => place(frameItem.place);
const tag = (frameItem: Play) => (frameItem.name ? cap(frameItem.name) : cap(definite(frameItem.actor)));
const hook = (frameItem: Play) => frame(frameItem).clue;
function line(frameItem: Play, key: number, options: string[], backup: string) {
  const okay = options.filter((t) => t.length <= 224 && !forbidden(t, frameItem.ban));
  if (okay.length) return choose(frameItem, key, okay);
  return backup;
}
export function beginning(frameItem: Play, compact = false) {
  const subject = full(frameItem),
    setting = site(frameItem),
    thing = item(frameItem);
  const flavor = choose(frameItem, 21, details[frameItem.mood]);
  const arrive = choose(frameItem, 510, [
    'found',
    'came across',
    'stumbled upon',
    'spotted',
    'picked up',
    'took charge of',
    'rescued',
  ]);
  const verb = arrive || 'found';
  const seed = cap(subject) + ' ' + verb + ' ' + thing + ' ' + setting + '.';
  const cut = cap(setting) + ', ' + subject + ' found ' + thing + '.';
  const first = flavor + ', ' + subject + ' ' + verb + ' ' + thing + ' ' + setting + '.';
  const spare = cap(subject) + ' found ' + thing + ' ' + setting;
  if (compact || frameItem.limit === 1) {
    const tail = {
      comic: ' and immediately tried to put it on the payroll.',
      eerie: ' and heard it whisper a name nobody had used in years.',
      warm: ' and shared it with a lonely stranger.',
      sad: ' but there was nobody left to show it to.',
      adventure: ' and escaped just ahead of the storm.',
      plain: ' and decided to take it home.',
    }[frameItem.mood];
    if (first.length + tail.length <= 224) return first.slice(0, -1) + tail;
    return line(
      frameItem,
      10,
      [
        cap(setting) + ', ' + subject + ' found ' + thing + ' and suddenly understood why everyone had run away.',
        spare + tail,
        cut.slice(0, -1) + ' just in time to save the day.',
      ],
      first.length <= 224 ? first : seed,
    );
  }
  if (frameItem.limit === 2 || frameItem.limit === 3) {
    const sentence = frame(frameItem).miniature;
    const close = choose(
      frameItem,
      364,
      coda[frameItem.mood].filter((t) => t.split('.').length === 2),
    );
    const short = first + ' ' + sentence;
    const shorter = seed + ' ' + sentence;
    const options =
      frameItem.limit === 2
        ? [short, shorter]
        : [
            short + ' ' + close,
            shorter + ' ' + close,
            first + ' ' + frame(frameItem).clue + ' ' + frame(frameItem).close,
          ];
    return (
      options.find(
        (phraseText) =>
          phraseText.length <= 224 &&
          !forbidden(phraseText, frameItem.ban) &&
          phraseText.split('.').length === frameItem.limit + 1,
      ) ??
      (frameItem.limit === 2 ? seed + ' They made it home by dawn.' : seed + ' The sun rose. It was time to go home.')
    );
  }
  const phrases = [
    first + ' ' + hook(frameItem),
    flavor + ', ' + subject + ' arrived ' + setting + ' with ' + thing + '. ' + hook(frameItem),
  ];
  if (frameItem.mood === 'plain') phrases.push(cut + ' ' + hook(frameItem), seed + ' ' + hook(frameItem));
  return line(frameItem, 2, phrases, cut + ' ' + hook(frameItem));
}

export function closing(frameItem: Play) {
  const tail = choose(frameItem, 749, coda[frameItem.mood]),
    subject = cap(who(frameItem)),
    thing = definite(frameItem.prop);
  const endings = [
    subject + ' kept ' + thing + '.',
    subject + ' left ' + thing + ' ' + site(frameItem) + '.',
    frameItem.mood === 'warm'
      ? subject + ' gave ' + thing + ' to a new friend.'
      : subject + ' never saw ' + thing + ' again.',
    subject + ' went home with ' + thing + '.',
  ];
  const final = choose(frameItem, 152, endings);
  const story = frame(frameItem).close + ' ' + final + ' ' + tail;
  return story.length <= 224 ? story : frame(frameItem).close + ' ' + tail;
}
// Bind the actual choices in each scene before falling back to generic verbs.
const branches: RegExp[][] = [
  [/long|slow|safe/, /short|pocket|shortcut/, /wait|wake|giant.*lift/],
  [/wave|dance/, /chase|runaway|follow|after/, /wait|listen|dark/],
  [/keep|decline|refuse/, /accept|take|pay|buy/, /new|offer|instead/],
  [/sing|finish/, /whistle|different/, /wait|quiet|listen/],
  [/trail|follow/, /light|hold|shell/, /wait|listen|stop/],
  [/stranger|someone/, /first|front/, /end|back/],
  [/trial|try/, /step|trade|through/, /stay|talk|decline/],
  [/crumb|accept/, /build|shelter|help/, /wait|think|time/],
];
export function branch(frameItem: Play, line: string) {
  const id = branches[frameItem.thread]!.findIndex((relation) => relation.test(' ' + line + ' '));
  if (id < 0) return '';
  frameItem.route = id;
  frameItem.beat = 2;
  return continuity(frameItem);
}
export function continuity(frameItem: Play, offset = frameItem.beat) {
  const plot = frame(frameItem);
  switch (offset) {
    case 0:
      return beginning(frameItem);
    case 1: {
      const reason = plot.reason;
      const stance = frameItem.power ? tag(frameItem) + ' could ' + frameItem.power + '. ' : '';
      return line(
        frameItem,
        455,
        [
          stance + reason + ' ' + plot.fork,
          tag(frameItem) + ' took a closer look at ' + definite(frameItem.prop) + '. ' + reason + ' ' + plot.fork,
        ],
        reason + ' ' + plot.fork,
      );
    }
    case 2: {
      const part = plot.turn[frameItem.route]! + ' ' + plot.cost[frameItem.route]!;
      return line(
        frameItem,
        9,
        [
          part + ' ' + tag(frameItem) + ' held on to ' + definite(frameItem.prop) + '.',
          part +
            ' ' +
            choose(frameItem, 427, [
              'What would you have done?',
              'Too late to turn back now.',
              'No going back after that.',
            ]),
        ],
        part,
      );
    }
    case 3:
      return closing(frameItem);
    default:
      return 'That’s the end. Want a different ending, or a new adventure for ' + who(frameItem) + '?';
  }
}
export function question(frameItem: Play) {
  const plot = frame(frameItem);
  if (frameItem.beat >= 3) return 'Want to change the ending for ' + who(frameItem) + ' or leave it there?';
  if (frameItem.beat === 2)
    return 'Remember ' + who(frameItem) + ' ' + site(frameItem) + '? Should we wrap up the story?';
  if (frameItem.beat === 1) return plot.fork + ' What should ' + who(frameItem) + ' do?';
  return choose(frameItem, 811, [
    'I’m still thinking about ' + who(frameItem) + ' ' + site(frameItem) + '. Want to hear the next part?',
    'What do you think ' + who(frameItem) + ' should do with ' + definite(frameItem.prop) + '?',
    'Should we pick up that story about ' + who(frameItem) + '?',
  ]);
}
export function explanation(frameItem: Play) {
  const thread = frame(frameItem);
  const bridge = frameItem.beat >= 2 ? ' ' + thread.turn[frameItem.route]! : '';
  return thread.reason + bridge + ' ' + thread.moral;
}
export function moral(frameItem: Play) {
  return frame(frameItem).moral;
}
export function alternate(frameItem: Play) {
  return frame(frameItem).turn[(frameItem.route + 1) % 3]! + ' ' + frame(frameItem).cost[(frameItem.route + 1) % 3]!;
}
export function compact(frameItem: Play) {
  const phrase = cap(site(frameItem)) + ', ' + full(frameItem) + ' found ' + item(frameItem) + '. ';
  return line(
    frameItem,
    962,
    [
      phrase +
        (frameItem.beat > 2
          ? frame(frameItem).close
          : frameItem.beat === 2
            ? frame(frameItem).cost[frameItem.route]!
            : frame(frameItem).clue),
    ],
    phrase.trim(),
  );
}
function rhyme(frameItem: Play) {
  const phrase = choose(frameItem, 72, [
    'the stars go by',
    'the moon hangs low',
    'the shadows rise',
    'the tide rolls in',
    'the wild winds blow',
    'the sun gives way',
  ]);
  const next = choose(frameItem, 76, [
    'I hear the old world turning',
    'a hundred roads lie waiting',
    'the hours fall like feathers',
    'a small forgotten song returns',
    'we leave the window open',
  ]);
  const mind = choose(frameItem, 78, ['home', 'dawn', 'the sea', 'tomorrow', 'summer', 'rain']);
  return { phrase, next, mind };
}
export function verse(frameItem: Play) {
  const { phrase, next, mind } = rhyme(frameItem);
  const one = cap(site(frameItem)) + ', ' + phrase + '. ';
  const two =
    cap(full(frameItem)) +
    (many(frameItem.actor) || frameItem.friend ? ' dream of ' : ' dreams of ') +
    item(frameItem) +
    '.';
  if (frameItem.limit === 1)
    return cap(site(frameItem)) + ', ' + full(frameItem) + ' and ' + item(frameItem) + ' wait for ' + mind + '.';
  if (frameItem.limit === 2) return one + two;
  if (frameItem.beat === 0) return one + two + ' ' + cap(next) + '.';
  if (frameItem.beat === 1)
    return cap(definite(frameItem.prop)) + ' in the half-light. ' + cap(next) + '. One more mile to ' + mind + '.';
  if (frameItem.beat === 2)
    return (
      cap(site(frameItem)) +
      ', the last light fades. ' +
      tag(frameItem) +
      (many(frameItem.actor) ? ' head' : ' heads') +
      ' for home. ' +
      cap(phrase) +
      '.'
    );
  return 'I’d end the poem there. Should I try a different mood?';
}
export function gag(frameItem: Play) {
  const who = full(frameItem),
    where = site(frameItem),
    prop = item(frameItem);
  const source = choose(frameItem, 130, ['turned up', 'appeared', 'showed up', 'arrived', 'stopped']);
  const start = cap(who) + ' ' + source + ' ' + where + ' with ' + prop + '. ';
  const joke = choose(frameItem, 131, [
    '“Reservation?” “Several, but I came anyway.”',
    'They wanted a quiet table. The table wanted to hear both sides.',
    '“Is this a private party?” “It was until you got here.”',
    '“You’re late.” “I was early. Nobody was here, so I went home.”',
    '“Any baggage?” “How much time do you have?”',
    '“Name?” “I was hoping you’d know.”',
    '“What’s the occasion?” “I finally remembered why I came in here.”',
  ]);
  return start + joke;
}
export function roleStart(frameItem: Play) {
  return line(
    frameItem,
    961,
    [
      'I’ll be ' +
        article(frameItem.actor) +
        ' ' +
        site(frameItem) +
        '. “You came all this way for ' +
        item(frameItem) +
        '? What are you offering?”',
      'Picture me as ' +
        article(frameItem.actor) +
        ' ' +
        site(frameItem) +
        '. “Quick, before anyone sees ' +
        definite(frameItem.prop) +
        '. What brings you here?”',
    ],
    'I’m ' + article(frameItem.actor) + ' ' + site(frameItem) + '. “What brings you here?”',
  );
}
export function roleReply(frameItem: Play, action: string) {
  const prop = definite(frameItem.prop);
  if (/\b(?:hello|hi|hey|wave|greet|hail|good morning|introduce)\b/.test(action))
    return 'I nod. “Keep your voice down. ' + hook(frameItem) + '”';
  if (/\b(?:no|refuse|turn away|decline|turn back|return|leave|goodbye|bye|walk away)\b/.test(action)) {
    frameItem.beat = 3;
    return 'I step aside. “Safe travels. I’ll keep ' + prop + ' here in case you change your mind.”';
  }
  if (/\b(?:look|examine|inspect|read|touch|scan|search|check|open|show|see|find|notice)\b/.test(action)) {
    frameItem.beat = 1;
    return 'I turn ' + prop + ' toward you. ' + hook(frameItem) + ' ' + frame(frameItem).fork;
  }
  if (/\b(?:give|offer|pay|trade|hand|buy|take|grab|deal|accept|agree|yes|sure|sell|keep)\b/.test(action)) {
    const offer = /^i (?:offer|give|pay|hand|trade) (?:you )?((?:the|an?) [a-z][a-z '-]{0,22})$/.exec(action)?.[1];
    frameItem.beat = 2;
    return (
      (offer ? 'I take ' + offer + ' and slide ' : 'I slide ') +
      prop +
      ' across to you. “A deal’s a deal. There’s something you should know, though.” ' +
      frame(frameItem).reason
    );
  }
  if (/\b(?:why|what happened|how come|explain|what is it|tell me|story)\b/.test(action))
    return '“' + frame(frameItem).reason + '” I glance over my shoulder. “Would you have done anything different?”';
  if (/\b(?:say|ask|whisper|tell|shout|yell|reply|answer)\b/.test(action))
    return 'I lean in. “If I tell you the truth about ' + prop + ', will you stay and help?”';
  if (/\b(?:where|who are you|your name)\b/.test(action))
    return '“You’ll find me ' + site(frameItem) + '. Ask for ' + who(frameItem) + '. I’ll have ' + prop + ' with me.”';
  if (/\b(?:next|continue|then|go on)\b/.test(action)) {
    frameItem.beat = Math.min(4, frameItem.beat + 1);
    return continuity(frameItem);
  }
  return '';
}
