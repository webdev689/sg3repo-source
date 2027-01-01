// Interpret a problem and a request together, before the generic sentence
// splitter loses the reason for the question. Keep this out of the fact store.
import type { Thought } from '../commandOpen.ts';
import { trim } from './schema.ts';
const request =
  /\b(?:what|which|how|any (?:advice|suggestions|ideas|tips)|should i|can you help|could you help|got any|suggest something|help me|advice|what's|where can|where should)\b/;
type Need = { context: RegExp; detail: RegExp; avoid?: RegExp; options: string[] };
const needs: Need[] = [
  {
    context:
      /\b(?:sleep|slept|sleepy|nodding off|awake|yawning|exhausted|wiped out|dead tired|eyes open|running on fumes|dozing off)\b/,
    detail:
      /\b(?:tired|sleepy|nodding off|yawning|awake (?:all|for)|exhausted|wiped out|running on fumes|dozing off|barely|no|zero|without|haven't|hasn't|havent|didn't|didnt|not|can't|cannot|need|lack|hardly|little)\b/,
    avoid:
      /\b(?:can't sleep|cannot sleep|won't sleep|slept well|not tired|fully awake|not sleepy|my (?:cat|dog|baby))\b/,
    options: [
      'I’d call it a night. Get some sleep before you take on anything else.',
      'Take a break. I’d ask someone to cover for me and get some rest.',
      'I’d put the work down and sleep first. It’ll still be there when you wake up.',
    ],
  },
  {
    context: /\b(?:lift|lifting|carry|carrying|move|moving|haul|drag|push|raise|lug)\b/,
    detail:
      /\b(?:heavy|heavier|strong enough|two (?:people|person)|alone|by myself|too much|too big|too large|too bulky|another pair|on my own|too awkward|weighs|can't manage)\b/,
    avoid: /\b(?:move on|move out|move away|move in|moving house|moving on|lift my spirits)\b/,
    options: [
      'I’d get a second pair of hands. Ask someone to take the other end.',
      'Find a partner first. Agree on where you’ll set it down before you lift together.',
    ],
  },
  {
    context:
      /\b(?:broke|broken|hurt|upset|let .+ down|lied|snapped|offended|forgot|missed|sorry|messed up|stood .+ up|lost my temper|apologize|apologise)\b/,
    detail:
      /\b(?:promise|word|feelings|friend|amends|apologi[zs]e|make (?:it|things) up|things right|trust|my fault|say sorry|forgive|at (?:her|him|them))\b/,
    avoid: /\b(?:they hurt me|hurt me|lied to me|friend broke|my friend hurt|broken arm)\b/,
    options: [
      'I’d start with “I’m sorry I let you down.” Say what you did, then listen before you try to fix it.',
      'I’d apologize for the specific thing I did. Then ask what would help and give them time to answer.',
    ],
  },
  {
    context: /\b(?:light|lights|dark|darkness|dim|power is out|power went out|blackout|pitch black|no power|unlit)\b/,
    detail:
      /\b(?:unreadable|read|reading|see|make out|find my way|find the way|handwriting|writing|illuminate|visibility)\b/,
    avoid: /\b(?:dark humor|dark joke|dark matter|light enough|bring to light|in the dark about)\b/,
    options: [
      'I’d grab a flashlight. Angle the beam across the page so the glare stays out of your eyes.',
      'A lamp would help. I’d put it off to one side so my hand doesn’t cast a shadow.',
    ],
  },
  {
    context:
      /\b(?:did me a favou?r|favou?r|returned|gave me|helped|found my|lent me|covered|saved my|went out of .+ way|thank|thankful|gratitude|grateful|appreciation)\b/,
    detail: /\b(?:appreciat\w*|say|thank\w*|grateful|meant|gratitude|show|acknowledge|respond|repay)\b/,
    avoid: /\b(?:no thanks|returned fire|gave me (?:bad|wrong)|thanks for nothing)\b/,
    options: [
      '“Thanks for taking the time. That meant a lot to me.” I’d tell them exactly how it helped.',
      'I’d tell them, “I really appreciate what you did for me.” Then say why it mattered.',
    ],
  },
  {
    context: /\b(?:rain|raining|downpour|pouring|soaked|drenched|dripping|wet|freezing|storm|snowing|blizzard)\b/,
    detail: /\b(?:weather|wet|dry|cold|shivering|warm|shelter|soaked|drenched|outside|dripping)\b/,
    options: [
      'I’d get indoors and change into something dry. Do you have a warm place nearby?',
      'Find shelter first. I’d want a towel and a dry change of clothes.',
    ],
  },
  {
    context:
      /\b(?:rumou?rs?|conflict\w*|contradict\w*|opposite|different|disagree\w*|inconsistent|unverified|unconfirmed|gossip|hearsay|mixed|not sure|unreliable)\b/,
    detail:
      /\b(?:trust\w*|directions|stories|reports?|heard|truth|true|believe|repeat|sources?|spread|accounts|claims?|information|pass .+ on|who.s right|reliable)\b/,
    options: [
      'I’d check the original source before passing anything on. Can someone independent confirm it?',
      'I’d ask what each person saw firsthand, then check it against something neither of them supplied.',
    ],
  },
];
export function everyday18(line: string, id: number, turn: number): Thought | undefined {
  if (!request.test(line) || (!line.includes('?') && !/\b(?:advice|help me|suggestions|any tips)\b/.test(line))) return;
  const query = trim(line);
  if (
    /\b(?:imagine|pretend|hypothetical|what if|suppose|prediction|translate|means|does .+ mean|idiom|story|joke|mission|attack|weapon|enemy|squad|trigger|mechanism|status|quote|example|memory|remember|taught|said earlier|message for|what did|who is|why did|which word|what color|which color)\b/.test(
      query,
    )
  )
    return;
  const pick = needs.filter((n) => n.context.test(query) && n.detail.test(query) && !n.avoid?.test(query));
  if (!pick.length) return;
  if (pick.length > 1)
    return { kind: 'clarify', text: 'There’s a lot going on there. Which part do you want to tackle first?' };
  const answers = pick[0]!.options;
  let text = answers[(id + turn) % answers.length]!;
  if (pick[0] === needs[3] && !/\b(?:read\w*|writing|book|page|print|letter)\b/.test(line))
    text = 'A flashlight would help. I’d get some light before moving around.';
  return { kind: 'advice', text };
}
// A request about a personal event is not permission to invent it. Leave
// general conversation, stories and known names to the other handlers.
export function uncertainty18(line: string, reply: Thought): Thought {
  if (
    !/^(?:talk|unknown|listen|question|ask|answerUnknown|clarify|guess|uncertain|memory|imagine|wonder|chat|casual|curious|topic|social|playful|reflect|prompt|smalltalk)$/.test(
      reply.kind,
    ) ||
    reply.answer ||
    reply.source !== undefined
  )
    return reply;
  const query = trim(line.split(/(?<=[.!?])\s+/).at(-1)!);
  if (
    /^do you (?:still )?(?:know|remember|recall) (?:the |our |my )?.+(?:'s (?:nick)?name| (?:called|named)| title)$/.test(
      query,
    ) &&
    /^(?:unknown|talk|smalltalk|curious)$/.test(reply.kind)
  )
    return { kind: 'uncertain', text: 'I don’t have that name in my notes.' };
  // A fact question with no supporting note should not become a social
  // prompt about the first word. Preserve a real request for disambiguation.
  if (
    /^(?:talk|unknown|ask|curious|topic|social|smalltalk|clarify)$/.test(reply.kind) &&
    !/which (?:one|of|meaning)|do you mean|could you clarify|are you asking|more than one|conflict|disagree|depends/i.test(
      reply.text,
    )
  ) {
    if (
      /^(?:what|which|where)\b/.test(query) &&
      /\b(?:name|nicknames?|title|named|called)\b/.test(query) &&
      !/\b(?:you|your|should|could|might|would|suggest|idea|if)\b/.test(query)
    )
      return { kind: 'uncertain', text: 'I don’t have a name for that. What do you call it?' };
    if (
      /^(?:what|which) (?:colou?r|material|shape|size|price|weight|fabric) (?:is|was|are|were) (?:the|my|our)\b/.test(
        query,
      )
    )
      return { kind: 'uncertain', text: 'I don’t have that detail in my notes.' };
    if (/^where (?:is|was|are|were) (?:my|our)\b/.test(query))
      return { kind: 'uncertain', text: 'I don’t know where it is. Where did you last see it?' };
  }
  if (
    /\b(?:what (?:does|did) .+ mean|what is the meaning of|what's the meaning of|define|translate)\b/.test(query) &&
    !/(?:don't know|don’t know|uncertain|which meaning|two meanings|which place|depends|which one|more than one)/.test(
      reply.text,
    )
  )
    return { kind: 'uncertain', text: 'I don’t know that expression yet. What do you use it for?' };
  if (
    /^(?:(?:hey|so|wait|okay|ok|then)[, ]+)*(?:what (?:did i|was my|time did|exact|was the exact|number am i|price did)|which (?:pocket|day|number|hand)|who (?:signed|paid|called me)|when did i|how many (?:siblings|brothers|sisters))\b/.test(
      query,
    ) &&
    !/(?:think about|tell you|teach|taught|say|call it|mean|feel|name it|do next)/.test(query)
  )
    return {
      kind: 'uncertain',
      text: /^(?:what (?:exact )?time|when|which day)/.test(query)
        ? 'I don’t know when. Did you mention it to someone else?'
        : /^(?:which|who)/.test(query)
          ? 'I don’t know. What’s the last thing you remember?'
          : 'I don’t know. I don’t have a note on that.',
    };
  return reply;
}
