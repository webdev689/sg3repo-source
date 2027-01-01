// Topic, evidence and intent are separate. A follow-up resolves against the speaker's current
// view. A player's assertion can select evidence to discuss, never add evidence to the record.
import { describeDrill, type Drill, type Connection, type Pilot } from '../../shared/commanders.ts';
import { scenario, hypothetical } from './commandGrammar.ts';
import { knownPeers } from './commandCooperation.ts';
import { stance } from './commandDeliberation.ts';
import type { Thread } from './commandDialogue.ts';
import { orders } from './commandOrders.ts';
import { ambition, chooseLine, confidence, outlook } from './commandTalk.ts';
import { pilotNames } from './commandPopulation.ts';

const moods =
  /\b(?:holding up|how (?:are you really|do you feel today|you doing|you feeling|you been|goes it)|(?:are )?you (?:all ?right|doing ok|feeling (?:ok|alright|better)|upset|nervous|tired|stressed|afraid|hurt)|you (?:seem|sound|look) (?:different|off|upset|a bit|pretty|quiet|anxious|nervous|tired|worried|happy|angry|down)|something (?:wrong|bothering you)|what's (?:wrong|up|on your mind)|talk to me)\b/;
const distress =
  /\b(?:i(?:'m| am| feel|m) (?:a little |really |pretty |still |kinda |so )?(?:nervous|worried|scared|shaken|rattled|afraid|exhausted|burnt out|not okay|not ready)|that (?:shook|scared) me|i (?:had a bad|had a rough|need a break|messed up))\b/;
const praise =
  /\b(?:good to see you|glad you(?:'re| are) (?:here|back)|missed you|welcome back|you did (?:well|great)|nice (?:save|work|one)|you (?:were|are) (?:great|amazing)|proud of you|you rock|appreciate you|thanks for (?:saving|helping|having my back))\b/;
const strain =
  /\b(?:trust (?:me|us) again|earn (?:back )?your (?:trust|respect)|forgive me|make (?:it|things) (?:right|up to you)|put this behind us|(?:are you|you still) (?:angry|upset|mad|sore|bothered|disappointed) (?:with|at|about|in) (?:us|me|that|it)|do you (?:blame|hate|resent|doubt) me|let you down|you (?:blame|hate|resent|doubt) me|you don't trust me|are we (?:okay|ok|cool|still friends))\b/;
const cooperation =
  /\b(?:trust me (?:out there|enough)|want (?:me|us) (?:along|around|back)|(?:fly|work|team up|deploy|serve|fight|drop|stick|run) (?:with (?:me|us)|together) (?:again|next time)|would you (?:fly|fight|work|deploy|team up|stick|run|drop) with (?:me|us)|can i (?:trust|rely on) you|(?:have|watch|got) my back|leave me (?:out there|alone))\b/;
const blame =
  /\b(?:left (?:me|you|us) (?:to die|for dead|on purpose)|abandoned (?:me|you|us)|(?:who|whose) (?:was (?:it|to blame)|fault)|it was (?:your|my|their) fault|got (?:me|you|us) killed|why did (?:you|they) leave (?:me|us)|i killed you|you killed me)\b/;
const past =
  /\b(?:our (?:previous|last|latest) (?:op|time|flight|fight|deployment|defense|expedition)|last time (?:we|you|i)|we last (?:went|dropped|landed|met|fought)|that (?:drop|run|fight|mission|op)|(?:we|you|i) (?:made it (?:out|back)|survived|extracted|got out|carried|revived|rescued|were there)|did (?:we|i|you) (?:revive|carry|extract)|(?:you|i) (?:saved|helped|picked|pulled) (?:me|you)|did (?:you|i) (?:save|help|pick|pull|rescue) (?:me|you)|i (?:got|brought) you (?:out|back))\b/;
const shopping =
  /\b(?:what (?:will|would|do|should|are|can) you (?:buy|upgrade|spend|need|save|pick up|trade|shop for|want to buy)|your (?:next (?:purchase|upgrade)|spending|spare credits|shopping list)|what(?:'s| is) (?:on your list|worth buying)|are you (?:saving|spending|buying|selling|shopping)|how (?:are|do) you (?:manage|use|spend)|should (?:we|i) (?:buy|upgrade|save up|save our|spend)|why (?:buy|save|spend|upgrade)|running low on (?:credits|funds|gear|supplies))\b/;
const stock = /\b(?:credits?|refit|buy|spend|sav(?:e|ing)|cost|afford|upgrad(?:e|ing)|kit|supplies|modules?|funds?)\b/;
const counter =
  /\b(?:what if|what happens if|why not|instead|even if|suppose|wouldn't it|what about|rather|couldn't we|but if|unless)\b/;
const confidenceQuery =
  /\b(?:how (?:do|did|would|can) you know|(?:are|you) (?:you )?(?:sure|certain|positive)|did you (?:see|hear|witness)|were you there|(?:first|second)[ -]?hand|who told you|source|proof|evidence|is that true|saw it yourself|how certain)\b/;
const proves =
  /^(?:and |but )?(?:why(?: .*)?|how come|what makes you (?:think|believe|say) (?:that|so)|what(?:'s| is) (?:the|your) reason|explain(?: that)?|like what|how so|go on|tell me more|what happened|more|what do you mean|care to elaborate|say more|such as|because)[.?! ]*$/;
const related = /\b(?:them|him|her|he|she|they|their|you two|that (?:commander|pilot|person)|both of you)\b/;
const personal =
  /\b(?:trust|trusted|distrust|believe|know|like|prefer|friends?|stand|taught|count on|rely on|close to|think about|think of|say about|work with|fly with|feel about|fight with|get along|met|learn from|why|how|what about)\b/;
const shared = 'Ask me on your private Company channel.';
const missing = 'I can’t tell from what I remember.';

export function startsReflection(line: string) {
  return (
    (hypothetical(line) && !!scenario(line)) ||
    [moods, distress, praise, strain, cooperation, blame, past, shopping].some((subject) => subject.test(line))
  );
}

// Keep the cursor tied to a game callsign by a numeric code. On a later turn it must
// still be a visible relationship. New crew, changed opinions or a block can remove it.
function known(person: Pilot) {
  return [...new Set([...(person.mind?.campaign?.neighbors ?? []), ...knownPeers(person)])];
}

export function refer(person: Pilot, topic: string, position = 0) {
  const mind = person.mind;
  if (!['friend', 'rival', 'mentor', 'pupil', 'circle', 'peer'].includes(topic)) return;
  const names: Record<string, string | undefined> = {
    friend: mind?.friend,
    rival: mind?.rival,
    mentor: mind?.campaign?.mentor,
    pupil: mind?.campaign?.protege,
    circle: known(person)[position],
    peer: known(person)[position],
  };
  const key = names[topic];
  if (!key) return;
  const index = [...pilotNames].indexOf(key.toLowerCase());
  if (index >= 0) return index;
  return;
}

function opinion(person: Pilot, name: string, evidence: boolean) {
  const mind = person.mind;
  const life = mind?.campaign;
  if (evidence) {
    const anecdote = [mind?.memory, ...(life?.history ?? [])].find((event) => event?.split(/\W+/).includes(name));
    if (anecdote) return anecdote;
    if (mind?.rival === name) return 'We push each other. I can’t speak for them.';
    if (life?.mentor === name) return 'I know their work because I’ve trained with them.';
    if (life?.protege === name) return 'I’m still teaching them. Ask me again after a few runs.';
    return 'I know them through the wing. I can’t say much beyond that.';
  }
  if (mind?.rival === name) return name + ' and I compete. I’d still cover them.';
  if (mind?.friend === name) return 'I’d take ' + name + ' on my wing again.';
  if (life?.mentor === name) return 'I take ' + name + ' seriously. They taught me.';
  if (life?.protege === name) return 'I’m helping ' + name + ' find their feet.';
  return 'I know ' + name + ' through the wing. Still getting a read on them.';
}

function history(bond: Connection, line: string) {
  const recent = /\b(?:last|latest|previous|that (?:mission|drop|op|run))\b/.test(line);
  const pool = recent ? [bond.latest] : [bond.latest, ...bond.episodes, bond.lesson];
  const mine =
    /\b(?:you (?:save|revive|help|carry|pick|pull|rescue)|you (?:saved|helped|revived|carried|picked|pulled|rescued) me)\b/.test(
      line,
    );
  const theirs =
    /\b(?:i (?:save|revive|help|carry|pick|pull|rescue)|i (?:saved|helped|revived|carried|picked|pulled|rescued|got|brought) you)\b/.test(
      line,
    );
  if (mine || theirs) {
    const filter = mine
      ? /my soldier helped yours|saved each other|got help from my crew|helped each other/i
      : /your crew helped my soldier|saved each other|helped my soldier|helped each other/i;
    return pool.find((text) => text && filter.test(text)) ?? 'I can’t confirm that rescue from our record.';
  }
  return pool.find(Boolean) ?? missing;
}

function purchase(person: Pilot, line: string, more: boolean) {
  const economy = person.mind?.campaign?.economy;
  const view = stance(person, 'budget');
  if (counter.test(line) || (more && stock.test(line))) {
    if (/\b(?:broke|run out|short|low|last|empty|no credits)\b/.test(line))
      return 'I’d keep enough for a replacement before buying anything else.';
    if (/\b(?:extra|spare|more|surplus|left over)\b/.test(line))
      return person.mind?.goal === 'Upgrade kit'
        ? 'I’d put spare credits toward the kit.'
        : 'Once we have a reserve, I’d check the kit.';
    return view.shift;
  }
  if (more || /^why\b/.test(line)) {
    if (economy === 'Buying field supplies') return 'I want enough supplies to see the crew through another drop.';
    if (economy === 'Saving for modules') return 'I’d rather get the ship sorted before spending on another upgrade.';
    if (economy === 'Saving for a refit') return 'A refit comes first. I want the crew ready to fly.';
    return view.reason;
  }
  return economy ? economy + '. ' + view.idea : view.idea + ' ' + view.reason;
}

function imagine(person: Pilot, bond: Connection | undefined, when: Drill['when'], why: boolean) {
  const plan = orders(person, bond);
  const current = plan?.drill;
  if (current?.when === when && !why && bond) {
    const words = describeDrill(current);
    return words[0]!.toUpperCase() + words.slice(1) + '.';
  }
  const cautious = (plan?.caution ?? 50) > 60 || person.trait === 'Careful';
  const support = plan?.style === 'Support' || person.role === 'Medic' || person.trait === 'Loyal';
  const flanking = plan?.style === 'Flank' || person.role === 'Scout';
  switch (when) {
    case 'down':
      if (why) return stance(person, 'rescue').reason;
      if (current?.act === 'rescue' || support) return 'I’d get someone on the casualty and keep the approach covered.';
      return stance(person, 'rescue').idea;
    case 'extract':
      if (why) return 'We can replace supplies. We can’t buy back lost time.';
      return cautious || support
        ? 'Count the crew before moving. How much time have we got?'
        : 'I’d move early and keep a lane open for the others.';
    case 'pinned':
      if (why) return 'The longer we stay exposed, the harder it gets to move.';
      if (cautious) return 'I’d find cover first, then look for a way out.';
      return flanking ? 'I’d check the flank for another way around.' : 'I’d cover the others while they get clear.';
    case 'separated':
      if (why) return 'It’s hard to reach the wounded when we’re that spread out.';
      return support || cautious ? 'I’d call everyone back within reach.' : 'I’d make for a place the others can see.';
  }
}

export function reflection(
  person: Pilot,
  now: number,
  line: string,
  previous: Thread | undefined,
  bond: Connection | undefined,
  depth: number,
): { text: string; thread: Thread } | undefined {
  const mind = person.mind;
  const pick = chooseLine(person, now, depth);
  const prior = previous?.topic;
  const more = proves.test(line);
  const proof = confidenceQuery.test(line);
  const reply = (topic: string, text: string, subject?: number) => ({
    text,
    thread: { topic, depth, ...(subject !== undefined && { subject }) },
  });
  const privacy = () => reply('private', shared);
  const imagined = hypothetical(line) ? scenario(line) : undefined;
  if (imagined)
    return { text: imagine(person, bond, imagined, false), thread: { topic: 'scenario', depth, when: imagined } };
  if (prior === 'scenario' && previous?.when && (more || proof))
    return reply('scenario', imagine(person, bond, previous.when, true));
  if (blame.test(line))
    return bond ? reply('fault', 'I can see outcomes. I don’t know who was at the controls.') : privacy();
  if (prior === 'fault' && (more || proof)) return bond ? reply('fault', bond.latest ?? missing) : privacy();
  if (proof && prior === 'rumor')
    return bond ? reply('rumor', mind?.rumor ? 'That’s word of mouth. I can’t vouch for it.' : missing) : privacy();
  if (proof && prior === 'respect' && bond?.reference && !bond.episodes.length && !bond.latest)
    return reply('respect', 'A wingmate passed that on. We haven’t tested it ourselves.');
  if (
    proof &&
    prior &&
    ['remember', 'lesson', 'debrief', 'soldier', 'lastCrew', 'gap', 'where', 'witness'].includes(prior)
  )
    return bond
      ? reply(
          'witness',
          bond.latest || bond.episodes.length || bond.lesson ? 'I’m going by our shared service record.' : missing,
        )
      : privacy();
  if (past.test(line) && !/\b(?:how long|where|when did|lesson|learn|time since)\b/.test(line))
    return bond ? reply('witness', history(bond, line)) : privacy();
  if (prior === 'witness' && more)
    return bond ? reply('witness', bond.lesson ?? bond.episodes[0] ?? missing) : privacy();
  if (strain.test(line) || (prior === 'repair' && (more || proof))) {
    if (!bond) return privacy();
    if (more || proof) return reply('repair', bond.lesson ?? bond.episodes[0] ?? confidence(bond, pick));
    if (bond.trust < 40 || bond.resentment >= 15)
      return reply(
        'repair',
        pick('Stay close next time. Let’s get everyone home.', 'Give me a few clean runs. I need time.'),
      );
    if (!bond.latest && !bond.episodes.length)
      return reply('repair', 'Let’s try a run before either of us makes that call.');
    return reply('repair', confidence(bond, pick));
  }
  if ((cooperation.test(line) && !/\b(?:how|what) would you\b/.test(line)) || (prior === 'flying' && (proof || more))) {
    if (!bond) return privacy();
    const field = orders(person, bond);
    if (proof || more) return reply('flying', bond.lesson ?? bond.episodes[0] ?? mind?.field?.reason ?? missing);
    if (bond.trust < 40 || bond.resentment >= 20)
      return reply('flying', 'Maybe a short run. Give me time to get comfortable again.');
    if (field?.style === 'Support') return reply('flying', 'I’ll stay within reach. Give me a shout if you go down.');
    if (field?.style === 'Guard') return reply('flying', 'I can watch the way out. Keep me in sight.');
    return reply('flying', confidence(bond, pick));
  }
  if (shopping.test(line) || (prior === 'shopping' && (more || proof || counter.test(line) || stock.test(line))))
    return reply('shopping', purchase(person, line, prior === 'shopping'));
  if (distress.test(line))
    return reply(
      'rest',
      person.trait === 'Quiet'
        ? 'Take a minute. I can wait.'
        : pick(
            'Want to take a breather? We can go over the last run.',
            'Take your time. We can start with something easier.',
          ),
    );
  if (praise.test(line))
    return reply(
      'welcome',
      person.trait === 'Quiet'
        ? 'Appreciate it.'
        : pick('Glad to hear it. How are you holding up?', 'Thanks. How’s your crew?'),
    );
  if (moods.test(line) || (prior === 'feeling' && (more || proof))) {
    if (more || proof) return reply('feeling', mind?.field?.reason ?? ambition(person, true));
    const mood = mind?.mood;
    if (mood === 'Steady' || !mood)
      return reply(
        'feeling',
        person.trait === 'Quiet'
          ? 'All right. You?'
          : pick('Doing fine. How’s your crew?', 'I’m steady. What’s on your mind?'),
      );
    return reply('feeling', outlook(person, pick));
  }
  if (
    prior === 'welcome' &&
    /^(?:i'm |we're |they're |pretty )?(?:good|ok|okay|doing well|great|fine)[.! ]*$/.test(line)
  )
    return reply('feeling', 'Good. Anything you want to go over before we fly?');
  const question = personal.test(line);
  const people = known(person);
  const named =
    question &&
    /\b(?:trust|work with|like|feel about|think about|count on|fly with|friends with|distrust|rely on)\b/.test(line)
      ? people.filter((name) => line.split(/\W+/).includes(name.toLowerCase()))
      : [];
  if (named.length > 1) return reply('clarify', 'Which pilot do you mean?');
  const anchor = previous?.subject;
  const referring =
    anchor !== undefined && ((related.test(line) && (question || proof)) || (prior === 'opinion' && (more || proof)));
  if (!named.length && !referring) return;
  if (!bond) return privacy();
  const key = named[0]?.toLowerCase() ?? [...pilotNames][anchor!];
  const peer = people.find((name) => name.toLowerCase() === key);
  if (!peer) return reply('private', 'I can’t place them. Which pilot did you mean?');
  const code = [...pilotNames].indexOf(peer.toLowerCase());
  if (/\b(?:would|does|do|will|did|can) (?:he|she|they)\b/.test(line))
    return reply('opinion', 'You’ll have to ask ' + peer + '. I can only speak for myself.', code);
  return reply('opinion', opinion(person, peer, more || proof || /\bhow (?:did|do) you\b/.test(line)), code);
}
