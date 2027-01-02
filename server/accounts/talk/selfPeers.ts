// What a commander tells of the others: who they fly with, who they fell out with and over what, who taught them, what
// they make of somebody named, and how they stand with the player.
import { capital, count, counted, fact, names, namedIn, type Topic } from './selfFacts.ts';
import { bestSoldier, closestTo } from './selfCrew.ts';
import type { Life, Peer } from './selfOf.ts';

const known = ({ peers = [] }: Life, name: string | undefined) => peers.find((peer) => peer.name === name);
const storyOf = (life: Life, name: string) => known(life, name)?.story;
/** How a story with somebody begins where they have just been named: "We finished a run together." */
const after = (name: string, story: string | undefined) => story && `${name}. ${story}`;

const rival: Topic = (life) => {
  const one = life.rivals[0];
  if (!one) {
    const sour = life.peers?.findLast(({ regard }) => regard === 'sour');
    const story = sour?.story && /disagreed|rough run|raced|fell out/.test(sour.story) ? sour.story : undefined;
    return sour
      ? [
          fact(
            'lead',
            `Nobody I'd call a rival. ${sour.name} and I have been short with each other.`,
            `${sour.name}, a little. It'll pass.`,
            after(sour.name, story),
          ),
          fact('why', story, 'Nothing worth telling. Two people, one bad week.'),
        ]
      : [];
  }
  const { name, why } = one;
  return [
    fact(
      'lead',
      why && `${name}. They ${why}.`,
      why && `${name} and I don't fly together now. They ${why}.`,
      !why && `${name}. I couldn't give you one reason.`,
      !why && `${name} and I don't fly together at the moment.`,
    ),
    why
      ? fact('why', `They ${why}.`, 'We never talked it through after.')
      : fact('why', 'No single thing. It added up.'),
    fact('how', 'We keep off the same flights. That does it, mostly.'),
    fact('more', `I'd still go back for ${name}. Don't pass that on.`),
  ];
};

const friend: Topic = (life) => {
  const [one, two] = life.friends;
  if (!one) return [];
  const story = storyOf(life, one);
  return [
    fact(
      'lead',
      after(one, story),
      `${one}. ${two ? `${two} too, but ${one} first.` : 'I know that voice before the name comes up.'}`,
      two && `${one} and ${two}. I'd fly with either of them tomorrow.`,
      `That's ${one}. I don't have to explain a plan twice.`,
    ),
    fact('why', !story?.includes('rough') && story, `${one} says it when I'm wrong. I like that more than I show.`),
    fact('more', `If ${one} is flying, I go. It's about that simple.`),
  ];
};

const mentor: Topic = (life) => {
  const { mentor: one } = life;
  if (!one) return [];
  const story = storyOf(life, one);
  return [
    fact(
      'lead',
      `${one} did. Still does, when I let it happen.`,
      `${one}. Most of what I do right, I watched ${one} do first.`,
      `${one}, more than anybody. I still ask before the hard ones.`,
    ),
    fact('more', story, `${one} has flown a lot more than I have. You can hear it.`),
    fact('why', `${one} has the flights. I have the questions.`),
  ];
};

const trainee: Topic = (life) => {
  const { trainee: one } = life;
  if (!one) return [];
  return [
    fact(
      'lead',
      `${one}, for now. Asks good questions.`,
      `I keep an eye on ${one}. I worry more than I let on.`,
      `${one}. I'm not sure which of us learns more.`,
    ),
    fact('more', storyOf(life, one), `${one} will be better than me. I'm in no hurry to say so.`),
    fact('why', 'Somebody did it for me once. It seemed rude to stop there.'),
  ];
};

const opinions: Readonly<Record<Peer['regard'], readonly string[]>> = {
  friend: ["I'd fly with them tomorrow.", 'One of the good ones.'],
  good: ['Solid. I like having them on the channel.', "Good so far. I'd fly with them again."],
  even: ["I don't know them well enough to say more.", 'All right, from what I have seen.'],
  sour: ["We're a bit short with each other lately.", "I'd want a word first, before we fly again."],
  rival: ["We don't fly together at the moment.", "Ask me when I'm over it."],
};

const opinionOf: Topic = (life, { heard }) => {
  const one = namedIn(heard.clean, life.peers ?? []);
  if (!one) return [];
  const why = life.rivals.find(({ name }) => name === one.name)?.why;
  const story = why ? `They ${why}.` : one.story;
  return [
    fact(
      'lead',
      ...opinions[one.regard].map((view) => `${one.name}? ${view}`),
      story && `${story} ${opinions[one.regard][0]}`,
    ),
    fact('why', story, 'Only how they sound on the channel. That tells you plenty.'),
  ];
};

const gossip: Topic = ({ rumor }) =>
  rumor
    ? [fact('lead', rumor, `${rumor} That's all I got.`), fact('how', 'It came over the channel. Take it as that.')]
    : [];

/** How the two of them stand. The score behind it is never said. */
const ourTerms: Topic = (_life, { ask: { listener } }) => {
  const { flown, trust } = listener;
  if (!flown) return [];
  const runs = counted(flown, 'flight');
  const views =
    trust >= 80
      ? ["I'd hand you my crew and not check twice.", 'You have my people. I mean it.']
      : trust >= 65
        ? ["I'd fly with you again.", 'I like how you do it.']
        : trust >= 40
          ? ["We're getting there.", 'Ask me again after the next one.']
          : ['We have had better days, you and me.', "I'm a bit careful with you still."];
  return [
    fact('lead', ...views.map((view) => `${capital(runs)} together. ${view}`), ...views),
    fact(
      'why',
      trust >= 65
        ? 'You bring people home. I notice that first.'
        : 'I go by the flights. We need a few more good ones.',
    ),
    fact('more', `${capital(runs)}, by my log.`),
  ];
};

const dropEverything: Topic = (life) => {
  const [mate, soldier] = [life.friends[0], closestTo(life) ?? bestSoldier(life)];
  return mate || soldier
    ? [
        fact(
          'lead',
          soldier && `My crew. ${soldier.name} first, if you make me pick.`,
          mate && `${mate}. One call and I'd turn the ship around.`,
          mate && soldier && `${soldier.name}, and ${mate} after that. Short list, but I mean it.`,
        ),
        fact('why', "They'd do it for me. They wouldn't even ask what for."),
      ]
    : [];
};

const union: Topic = (life) => {
  const { union: own, friends } = life;
  if (!own) return [];
  return [
    fact(
      'lead',
      `${own}. Good people, most of the time.`,
      `I'm with ${own}. Somebody always answers.`,
      friends.length > 1 && `${own}. I fly mostly with ${names(friends.slice(0, 2))}, though.`,
    ),
    fact('why', "It's easier when somebody knows your name before you call."),
    fact('more', `Some nights ${own} is loud. Most nights that helps.`),
  ];
};

const usCount: Topic = (_life, { ask: { listener } }) => {
  const { flown } = listener;
  return [
    flown > 0 &&
      fact(
        'lead',
        `${capital(count(flown))}, by my log.`,
        `${capital(counted(flown, 'flight'))} so far.`,
        flown > 2
          ? `${capital(count(flown))} now. I stopped calling you new a while ago.`
          : `Only ${count(flown)}. Early days.`,
      ),
  ];
};

export const PEERS: Readonly<Record<string, Topic>> = {
  'self.rival': rival,
  'self.friend': friend,
  'self.mentor': mentor,
  'self.trainee': trainee,
  'self.opinion_of': opinionOf,
  'self.gossip': gossip,
  'self.us': ourTerms,
  'self.us_count': usCount,
  'self.drop_everything': dropEverything,
  'self.union': union,
};
