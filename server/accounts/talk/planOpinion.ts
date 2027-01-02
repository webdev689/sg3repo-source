// What a commander makes of the plan when asked: which of two things, who should do it, whether it is any good, where
// somebody should stand, what they bring, whether they are ready, and why they said so.
import { type Reply, reply } from './planAsk.ts';
import { fits, isPerson } from './planMatch.ts';
import { capital, partOf, placeOf, ruleText, sentence as said, the } from './planSay.ts';
import type { Plan, Planned } from './planState.ts';
import { PLAIN, isBold, isCareful, personView, type View, viewOf, whoView } from './planViews.ts';
import { verbOf } from './hearLexicon.ts';
import { bare, MINE, PLAYER, type Sentence, turn } from './planWords.ts';
import type { Moment } from './types.ts';
import { pattern } from './planRe.ts';

const OPINION = 0.9;

export function viewFor(plan: Plan, { cast }: Planned, moment: Moment): View | undefined {
  const { choice } = plan;
  if (!choice) return undefined;
  return choice.options.every((one) => isPerson(one, cast))
    ? personView(choice.options, moment)
    : viewOf(choice.options, choice.asked, moment);
}

/** An option as somebody says it: "Nests", "The drain", "Get out". */
export const optionText = (option: string) => capital(the(option));

/** The reasons for something that were not given yet. */
const fresh = (reasons: readonly string[], { past }: Moment) => {
  const told = past.filter(({ by }) => by === 'me').map(({ text }) => text.replace(/[’‘]/g, "'").toLowerCase());
  const open = reasons.filter((one) => !told.some((text) => text.includes(one.toLowerCase().slice(0, 18))));
  return open.length ? open : reasons;
};

/** What they spoke for and why, the same whenever it is asked. */
function choose(planned: Planned, moment: Moment): Reply | undefined {
  const { plan } = planned;
  const { choice } = plan;
  const view = viewFor(plan, planned, moment);
  if (!choice || !view) return undefined;
  if (plan.pick && planned.before.pick)
    return reply(
      'choose',
      OPINION,
      `${optionText(plan.pick)}. That is what we settled.`,
      `${optionText(plan.pick)}, as you said.`,
    );
  if (choice.mine)
    return reply(
      'choose',
      OPINION,
      `Still ${lower(optionText(choice.mine), planned)}.`,
      `${optionText(choice.mine)}. I have not moved.`,
    );
  const pick = optionText(view.pick);
  if (view.reasons === PLAIN)
    return reply('choose', OPINION, `${pick}.`, `${pick}, I think.`, `${pick}, if it were me.`);
  return reply('choose', OPINION, ...view.reasons.map((why) => `${pick}. ${why}`));
}
const lower = (text: string, { cast }: Planned) =>
  cast.names.has(text.toLowerCase()) ? text : text.charAt(0).toLowerCase() + text.slice(1);

const PICK_ONE = pattern`\b(?:you (?:pick|choose|decide)|(?<!\b(?:can|could|did) )you say|your (?:call|pick|choice)
    |what is it going to be|what (?:was|is) it(?: again)?$|what did we (?:pick|go with|choose|say)|up to you
    |which (?:one|would you|do you|is better|of them|then|again)|what would you (?:do|pick|rather|go for|take
    |choose)|what do you (?:want|prefer|say)|so which|surprise me|what about you|and you$
    |(?:what is )?your (?:vote|favou?rite))\b|^which$|^(?:and )?you$`;
const WANTED = pattern`\b(?:what|which)(?: one| of them)? (?:did|had|was|would) (?:you|your
  |have you)\b.*\b(?:want|wanted|say|said
    |pick|picked|choose|chose|prefer|first|rather|have picked|vote|answer)\b`;
const MIND =
  /\b(?:change|changes|changed) (?:your mind|anything|things|it)\b|\bstill (?:think|want|say|sure|stand|go)\b/;
const SURE = pattern`^(?:(?:hm+|huh|wait|oh),? )?(?:are you|you are|you) (?:really |absolutely |quite )?(?:sure
  |certain|serious
    |ok with (?:that|it)|okay with (?:that|it)|fine with (?:that|it)|happy with (?:that|it)|up for (?:that
    |it))\b|^sure about (?:that|it)\b|^(?:is )?that ok(?:ay)?(?: with you)?$`;

function chosen(words: string, asks: boolean, planned: Planned, moment: Moment): Reply | undefined {
  const { plan, before } = planned;
  const { choice, pick } = plan;
  const now = choice && choice.asked !== before.choice?.asked;
  if (WANTED.test(words)) {
    const mine = choice?.mine;
    if (mine)
      return reply(
        'wanted',
        0.95,
        `I said ${lower(optionText(mine), planned)}.`,
        `${optionText(mine)}. ${pick && pick !== mine ? 'You had the last word, and that is fine.' : 'And I got it.'}`,
      );
    return undefined;
  }
  const order = choice && choice.options.length > 2 && !plan.steps.length && /\border\b|\bfirst\b/.test(words);
  if (order) {
    const first = viewFor(plan, planned, moment)!;
    const others = choice.options.filter((one) => one !== first.pick);
    return reply('which_order', OPINION, `${optionText(first.pick)} first, then ${others.map(the).join(', then ')}.`);
  }
  if (MIND.test(words) && choice) {
    const view = viewFor(plan, planned, moment)!;
    const mine = choice.mine ?? view.pick;
    return view.pick === mine
      ? reply(
          'mind',
          OPINION,
          ...view.reasons.map(
            (why) => `No. ${view.settled ? 'If anything it settles it. ' : ''}${optionText(mine)}. ${why}`,
          ),
        )
      : reply('mind', OPINION, ...view.reasons.map((why) => `It does. ${optionText(view.pick)}, then. ${why}`));
  }
  if (choice && (now || PICK_ONE.test(words) || (asks && choice.options.every((one) => fits(words, one)))))
    return choose(planned, moment);
  return undefined;
}

/** Plans that deserve a second thought, whoever hears them. */
const IDEAS: readonly (readonly [RegExp, readonly string[]])[] = [
  [
    pattern`\b(?:rookie|new|first time|never|recruit|brand new|learn)\b.*\b(?:first|front|ahead|lead)\b|\b(?:first
      |front|ahead|lead)\b.*\b(?:rookie|new|first time|never|recruit|learn)\b`,
    [
      'Bad, if it means first through the door. Second, behind you, teaches as much.',
      'Not first. Beside you is fine, and they see the same things.',
    ],
  ],
  [
    /\b(?:walls?|corner|corridor|dead end)\b.*\b(?:two|both|2)\b|\b(?:two|both|2)\b.*\b(?:walls?|sides)\b/,
    [
      'It cannot get behind us, but we cannot get out of its way. One wall is enough.',
      'I like the walls. I like a way out more, so leave one side open.',
    ],
  ],
  [
    /\b(?:split up|splitting up|each go alone|alone|on my own|solo)\b/,
    [
      'Alone, nobody picks you up. Two and two, or not at all.',
      'It saves time until somebody goes down. I would stay close.',
    ],
  ],
  [
    /\b(?:let it come|let them come|wait for (?:it|them)|lure|ambush)\b/,
    [
      'Good. Let it walk to us, and shoot before it knows we are there.',
      'I like it. We pick the ground, and it does the walking.',
    ],
  ],
  [
    pattern`\b(?:one|someone|somebody) (?:go(?:es)? |walks? |stays? |in )?(?:in front|ahead|front)\b.*\b(?:one|other
      |someone)\b`,
    [
      'Good. The one ahead clears, the other never leaves their side.',
      'That is how I would do it. Clear first, walk second.',
    ],
  ],
];
const IDEA = pattern`\b(?:good (?:idea|plan|call)|bad idea|i say we|too (?:early|soon|risky|hard|much|dangerous)
  |good or bad
    |what do you (?:think|reckon|say)|what you think|thoughts|(?:does|will|would|could) (?:that|this|it) work
    |sounds? (?:good|ok|okay|right|alright|fair)|is (?:it|that|this) (?:good|ok|okay|a plan)|tell me if it is
    |any (?:problems?|holes|objections?)|talk me out of it|am i missing|agreed|deal|does that make sense|that ok
    |you in|dumb idea|plan bad|you think (?:that|it) works|strike you|see any|you like it|(?:approve
    |agree) (?:of|with) (?:the|that)|rate (?:my|the) plan|change anything|a better way|would you change
    |good plan)\b`;

const doubt = (line: string) => IDEAS.find(([fits]) => fits.test(line))?.[1];

function judged(words: string, sentence: Sentence, planned: Planned, moment: Moment): Reply | undefined {
  if (!IDEA.test(words) && !IDEA.test(sentence.text)) return undefined;
  const told = moment.past.filter(
    ({ by, heard }) => by === 'you' && /\b(?:first time|never|rookie|new)\b/.test(heard.clean),
  );
  const line = [...planned.sentences.map(({ text }) => text), ...told.slice(-1).map(({ heard }) => heard.clean)].join(
    ' . ',
  );
  if (/\btoo (?:early|soon|risky)\b/.test(words) && planned.plan.choice)
    return isCareful(moment.ask.self)
      ? reply(
          'too_early',
          OPINION,
          'A little. So not in front, and one easy job.',
          'Yes, by one mission. There is no shame in waiting for it.',
        )
      : reply(
          'too_early',
          OPINION,
          'It is always too early the first time. Somebody steady beside them, and it works.',
          'No. Waiting does not make anybody ready. Keep them close.',
        );
  const before = moment.past.findLast(({ by }) => by === 'you')?.heard.clean ?? '';
  const doubts = doubt(line) ?? (planned.sentences.length < 2 ? doubt(before) : undefined);
  if (doubts) return reply('good_idea', OPINION, ...doubts);
  if (planned.changes.length || /\b(?:agreed on|we agreed|in position)\b/.test(words)) return undefined;
  const mine = partOf(planned.plan, MINE);
  if (!mine && !planned.plan.steps.length && !planned.plan.order.length) return undefined;
  const { self } = moment.ask;
  const part = mine && said(mine);
  return isCareful(self)
    ? reply(
        'good_idea',
        OPINION,
        `It works. ${part ?? 'I only want to know the way back first.'}`,
        'It is good. Tell me the way out once more, and it is very good.',
      )
    : isBold(self)
      ? reply(
          'good_idea',
          OPINION,
          `I like it. ${part ?? 'Let us go before we think of a worse one.'}`,
          'Good plan. The less we talk about it, the better it gets.',
        )
      : reply(
          'good_idea',
          OPINION,
          `It is a good plan. ${part ?? 'Simple enough to remember with things shouting.'}`,
          'Yes. I see nothing wrong with it from here.',
        );
}

const READY = pattern`\b(?:ready|good to go|all set|set to go|shall we(?: (?:go|start|begin|move|roll))?$|you set
  |locked in
    |are we (?:good|set|going)|are we on$|we good|rdy|are you in position|are you prepared|can we start
    |need a (?:sec|second|minute))\b|^(?:let us|lets) go$|^(?:we )?good$`;
const CAN = pattern`^(?:can|could|will|are) (?:you|u) (?:actually |really |even |able to |sure you can )*(?:do
  |hold|handle
    |manage|cope with|pull off|keep up with|be able to do|up for) (?:that|it|this|all that|both|keep up)(?: then
    | fast| alone| without .*)?(?: or .*)?$|^(?:are )?you (?:sure you |certain you )?(?:can|could)(?: actually
    | really)? (?:do|handle|manage)\b`;
const WHERE_ME = pattern`\bwhere\b(?! did i\b).*\b(?:i|me)\b.*\b(?:stand|stood|go|be|stay|wait)\b|\bwhere (?:do
  |did|should|would
    |shall|could) (?:you|i|we) (?:want|need|put|like|stand|go|wait|be|stay|sit)\b|\bwhere (?:you want
    |do you need|am i best|would i be)\b|\bwhere (?:me|then)\b|\bwhere (?:to|should) (?:i )?(?:stand|put)\b`;
const SAID_WHERE = /\b(?:did|was it) you (?:say|said|tell|want)\b|\byou (?:said|told)\b/;
const BRING = pattern`\bwhat (?:are|will|would|do|should) you (?:be )?(?:bring|bringing|take with you|taking
  |carry|carrying|pack
    |packing|have|got|run|running)\b(?! against| for dinner| tonight for)`;
const TONIGHT = pattern`^what (?:are|do|should|shall|will) we (?:doing|do|run|fly|play|running|flying|playing|hitting
    |hit)(?: first)?(?: tonight| today| now| next| then| this evening)?$|^what is (?:on|the move
    |next for us)(?: tonight| today)?$|^where (?:are|should|shall) we (?:going|go|fly|off to)(?: tonight| today
    | first| next)?$|^what first tonight$`;

/** What their trade brings along, the first that the player has not already got. */
const KIT: Readonly<Record<string, readonly string[]>> = {
  Medic: ['Field supplies', 'the Medpatch case', 'an Artillery Strike'],
  Scout: ['a Boost pack', 'a Strafing Run', 'an Artillery Strike'],
  Gunner: ['the Gatling', 'an Artillery Strike', 'the Ordnance Pack'],
  Engineer: ['a Repair Tool', 'an Ammo Box', 'Field supplies'],
};

/** Where to stand, for where the two are. */
const SPOTS: readonly (readonly [RegExp, string, string])[] = [
  [
    /\b(?:ring|pad|transmat|transmitter|pickup|ride|countdown|counting)\b/,
    'Inside the ring, your back to mine. You watch left, I watch right.',
    'The other side of the ring, my back to yours.',
  ],
  [
    /\b(?:gates?|core|breaker|defense)\b/,
    'On the gate they hit first. I stay near the breaker.',
    'Near the breaker, where I reach both gates.',
  ],
  [
    /\b(?:machine|relay)\b/,
    'Close to the machine, facing out. I take the far side.',
    'The far side of the machine, facing out.',
  ],
  [
    /\b(?:corridor|door|stairs|room|hall|inside)\b/,
    'Beside the door and never in it. I take the other side.',
    'The other side of the door from you.',
  ],
];
const SPOT = [
  '',
  'A few steps behind me, where you see what I do not.',
  'In front, close enough that you can touch my soldier.',
] as const;

function spotFor(words: string, sentence: Sentence, planned: Planned, moment: Moment): Reply | undefined {
  const { plan, cast } = planned;
  const last = moment.past.findLast(({ by, mark }) => by === 'me' && mark?.move === 'plan.where');
  const person =
    [...cast.names.values()].find((name) => words.includes(name.toLowerCase())) ??
    (/\b(?:her|him|them)\b/.test(words) ? cast.last : undefined);
  if (person && /\bwhere\b.*\b(?:put|want|go|stand)\b/.test(words)) {
    const has = partOf(plan, person) ?? placeOf(plan, person);
    if (has && /\bdid\b/.test(words)) return reply('job', 0.95, said(has));
    return reply(
      'where',
      OPINION,
      'Near the back, beside whoever is steadiest.',
      'Second to last. Somebody in front to copy, somebody behind to catch them.',
    );
  }
  const talk = [...moment.past.slice(-4).map(({ heard }) => heard.clean), sentence.text, moment.heard.clean].join(' ');
  const spot = SPOTS.find(([fits]) => fits.test(talk));
  if (/^(?:and |what about |where are )?you$/.test(words) && last === moment.past.findLast(({ by }) => by === 'me'))
    return last && reply('where_me', OPINION, spot?.[2] ?? SPOT[2]);
  if (!WHERE_ME.test(words)) return undefined;
  if (last && (SAID_WHERE.test(words) || /\bagain\b/.test(words))) return reply('where', 0.95, `I said: ${last.text}`);
  if (/\bi\b.*\b(?:say|said)\b/.test(words)) return undefined;
  const own = partOf(plan, PLAYER) ?? (plan.order.length > 1 ? placeOf(plan, PLAYER) : undefined);
  if (own) return reply('where', OPINION, `${said(own)} That suits us both.`);
  return reply('where', OPINION, spot?.[1] ?? SPOT[1]);
}

function readiness(plan: Plan, moment: Moment): Reply | undefined {
  const mine = partOf(plan, MINE) ?? placeOf(plan, MINE);
  const rule = plan.rules.at(-1);
  const first = plan.steps[0] ?? plan.pick;
  const part = mine
    ? said(mine)
    : first
      ? `${optionText(first)}${plan.steps.length ? ' first' : ''}.`
      : rule
        ? said(ruleText(rule))
        : undefined;
  const all = [`Ready. ${part ?? 'Say the word.'}`, `All set. ${part ?? 'After you.'}`];
  return reply(
    'ready',
    part ? 0.93 : 0.8,
    ...all,
    ...(isCareful(moment.ask.self) ? [`Ready. ${part ?? 'I checked twice.'} Heads counted.`] : []),
  );
}

const BUT = pattern`\b(?:there (?:is|was|are)|we (?:have not|did not)|what about)\b.*\b(doors?|chests?|crates?
  |cases?|rooms?
    |boxes|loot|nests?|cellar|safe)\b`;
/** "I grabbed it before we checked the trucks", and then "what order next time": the other way round. */
const AGAIN = pattern`\b(?:order|differently|different|better|instead)\b.*\bnext time\b|\bnext time\b.*\b(?:order|first
    |differently)\b`;
const TOO_EARLY = /\bi (\S+) (.+?) before (?:we|i|you) (\S+) (.+?)(?: [.,!].*)?$/;
function learned(words: string, { plan, cast }: Planned, { past }: Moment): Reply | undefined {
  if (!AGAIN.test(words) || plan.steps.length) return undefined;
  const found = past
    .filter(({ by }) => by === 'you')
    .map(({ heard }) => TOO_EARLY.exec(heard.clean))
    .findLast(Boolean);
  if (!found) return undefined;
  const [first, then] = [`${verbOf(found[3]!)} ${turn(found[4]!, 'you', cast)}`, `${verbOf(found[1]!)} ${found[2]}`];
  return reply(
    'learned',
    OPINION,
    `${capital(first)} first, then ${then}.`,
    `The other way round. ${capital(first)}, and only then ${then}.`,
  );
}

/** What to do before anything else, where nobody has said yet. */
const WHAT_FIRST =
  /^what (?:do (?:you|we) (?:want|need)|should we|do we do|needs?)(?: to)?(?: be)?(?: done| doing| do)? first$/;
function starts({ plan, sentences }: Planned, moment: Moment): Reply | undefined {
  if (plan.steps.length || plan.choice) return undefined;
  const talk = [...moment.past.slice(-4).map(({ heard }) => heard.clean), ...sentences.map(({ text }) => text)].join(
    ' ',
  );
  return /\b(?:gates?|core|breaker|defense|hold|harbor|set up)\b/.test(talk)
    ? reply(
        'start_with',
        OPINION,
        'Who holds which gate. Then we count the kits.',
        'Find the breaker and choose the gates. The kits come after that.',
      )
    : reply(
        'start_with',
        OPINION,
        'The way out. Then everything else is easier.',
        'Ammo and heads, counted twice. Then we move.',
      );
}

const WHY = pattern`^(?:why|how come|how so|what for|what makes you say (?:that|so)|why (?:is|was) that|why (?:that
    |this)(?: one)?|why me|why you|why not|why not .{2,24}|why (?:the )?\w+(?: \w+)?(?: first)?)$`;
/** Why they said what they last said of the plan. */
function reasons(asking: string, planned: Planned, moment: Moment): Reply | undefined {
  const last = moment.past.findLast(({ by }) => by === 'me');
  if (!WHY.test(asking) || !last?.mark?.move.startsWith('plan.')) return undefined;
  const { move } = last.mark;
  const view = viewFor(planned.plan, planned, moment);
  const choices = /^plan\.(?:choose|wanted|mind|pick)$/.test(move);
  if (view && choices) return reply('why', 0.95, ...fresh(view.reasons, moment));
  const words: Readonly<Record<string, readonly string[]>> = {
    'plan.where': [
      'You see what comes at me, and I see what comes at you.',
      'Nobody reaches one of us without the other seeing it.',
    ],
    'plan.what_if': [
      'Whoever runs around alone is the next one down.',
      'It is the slow way, and it is the one that gets everybody home.',
    ],
    'plan.who_does': ['One of us has to have both eyes free.', 'That way we are not both looking down.'],
    'plan.good_idea': ['Whoever goes first meets everything first.', 'I have seen the other way go wrong.'],
    'plan.bring': ['It is what I know best, and we had nothing like it yet.', 'You have the rest covered.'],
  };
  return reply(
    'why',
    0.93,
    ...fresh(
      words[move] ?? ['You asked for it, and I see nothing wrong with it.', 'It is your plan. I only said it back.'],
      moment,
    ),
  );
}

/** What the commander thinks of what a sentence asks, or nothing where it asks for no view. */
export function opinion(sentence: Sentence, planned: Planned, moment: Moment): Reply | undefined {
  const { plan, before } = planned;
  const { self, scene } = moment.ask;
  const words = bare(sentence.text);
  const planning = Boolean(
    plan.choice ||
    plan.pick ||
    Object.keys(plan.jobs).length ||
    plan.order.length ||
    plan.steps.length ||
    plan.rules.length ||
    plan.ifs.length ||
    scene.mission,
  );
  const why = reasons(words, planned, moment);
  if (why) return why;
  if (plan.open && plan.open !== before.open && plan.open.job !== before.open?.job && / or |^who\b/.test(words))
    return reply('who_does', OPINION, ...whoView(plan.open.job, moment));
  if (plan.pick && /\b(?:did you (?:just )?(?:agree|give in)|that was (?:easy|quick|fast))\b/.test(words))
    return reply(
      'pick',
      OPINION,
      'I did. Enjoy it, it will not happen every time.',
      'Once. You made a good case, or I am in a good mood.',
    );
  if (plan.choice && /\bworth (?:it|the)\b/.test(words))
    return isBold(self)
      ? reply(
          'worth',
          OPINION,
          'To me it is. Nobody remembers the easy ones.',
          'Yes, as long as we carry it out ourselves.',
        )
      : reply(
          'worth',
          OPINION,
          'Only if everybody who carries it gets home.',
          'Not with people missing. Loot is easier to replace.',
        );
  const plainly = learned(words, planned, moment) ?? (WHAT_FIRST.test(words) ? starts(planned, moment) : undefined);
  if (plainly) return plainly;
  const choice = chosen(words, sentence.asks || sentence.marked, planned, moment);
  if (choice) return choice;
  const spot = spotFor(words, sentence, planned, moment);
  if (spot) return spot;
  const judge = judged(words, sentence, planned, moment);
  if (judge) return judge;
  if (BRING.test(words)) {
    const theirs = (plan.jobs[PLAYER] ?? []).join(' ').toLowerCase();
    const own = (KIT[self.role] ?? KIT['Gunner']!).filter((one) => !fits(one, theirs));
    return reply(
      'bring',
      OPINION,
      `${capital(own[0]!)} and ${own[1]!}.`,
      `${capital(own[0]!)}${theirs ? ', since you have the rest' : ''}. I can fit ${own[1]!} too.`,
    );
  }
  if (!planning && !TONIGHT.test(words)) return undefined;
  if (SURE.test(words) || SURE.test(sentence.text) || CAN.test(words)) {
    const mine = partOf(plan, MINE);
    const last = moment.past.findLast(({ by }) => by === 'me')?.mark?.move ?? '';
    if (!mine && !last.startsWith('plan.')) return undefined;
    return CAN.test(words)
      ? reply(
          'can_you',
          OPINION,
          `Yes. ${mine ? said(mine) : 'I have done worse with less.'}`,
          `I can. ${mine ? 'You look after your part and I look after mine.' : 'Watch me.'}`,
        )
      : reply(
          'sure',
          OPINION,
          `Yes. ${mine ? said(mine) : 'I would say it again.'}`,
          `Sure. ${mine ? said(mine) : 'I thought about it before I said it.'}`,
        );
  }
  const thing = moment.past.at(-1)?.mark?.move.startsWith('plan.') && BUT.exec(sentence.text)?.[1];
  if (thing)
    return isBold(self)
      ? reply(
          'but',
          0.85,
          `One look at the ${thing}, then out. Two minutes.`,
          `I saw the ${thing} too. Quick, and I watch the way out.`,
        )
      : reply(
          'but',
          0.85,
          `The ${thing} will not pay for a soldier. Out first.`,
          `If the ${thing} is on the way out, a look. Otherwise no.`,
        );
  if (READY.test(words) || (sentence.marked && READY.test(sentence.text))) return readiness(plan, moment);
  if (TONIGHT.test(words)) {
    if (plan.pick || plan.steps.length)
      return reply('pick', 0.93, said(plan.steps.length ? `${the(plan.steps[0]!)} first` : the(plan.pick!)));
    const [front] = scene.fronts;
    return (
      front &&
      reply(
        'tonight',
        0.8,
        `${front.region} on ${front.planet}. It is close, and a good mission moves it.`,
        `I would go to ${front.planet}. ${front.region} is nearly settled, one way or the other.`,
      )
    );
  }
  return undefined;
}
