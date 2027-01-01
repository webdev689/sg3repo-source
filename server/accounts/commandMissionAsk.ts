// Resolve a squad question before a single word like "hey", "drop" or "gear" picks a topic.
// Only short replies to a briefing may inherit its meaning. An ordinary noun is never an order.
import { challenges } from '../../shared/commanders.ts';
import type { MissionKind } from '../../shared/rooms/rally.ts';
import { pilotNames } from './commandPopulation.ts';
import { asksRoster } from './commandCooperation.ts';
import { normalize, privateData, people } from './commandCasualRead.ts';
import { intent } from './commandVoice.ts';

type Topic =
  | 'brief'
  | 'site'
  | 'objective'
  | 'kit'
  | 'difficulty'
  | 'why'
  | 'status'
  | 'role'
  | 'team'
  | 'extract'
  | 'enemy'
  | 'board'
  | 'alternative'
  | 'accept'
  | 'next';
export interface MissionAsk {
  topic: Topic;
  kind?: MissionKind;
  level?: number;
}

// Parse the action separately from the address and subject. This keeps the same
// vocabulary usable with a greeting, an indirect question and informal voice chat.
const namedRun =
  /^(?:what|which) (?:kind of |type of )?(?:mission|op|operation|sortie|assignment|run|drop|mode|job|map)\b/;
const selection =
  /^(?:are |should |do |can |could |will |would |shall |did |have )?(?:we|you|we're|the squad|the leader|our leader) /;
const action =
  /^(?:take|taking|pick|picking|run|running|doing|do|playing|play|tackling|tackle|tak(?:e|ing) on|going on|headed for|going for|dropping into|on|got|chose|choose|choosing|picked|selected|locked|locked in|queued for|queued up|sign up for|signed up for|recommend|suggest|thinking|have in mind|got in mind|got planned|got lined up|have planned|looking at)$/;
function squadQuestion(line: string) {
  const start = namedRun.exec(line);
  if (!start) return false;
  const rest = line.slice(start[0].length).trim();
  if (!rest || /^(?:is (?:up |ours |our )?next|is (?:it|locked in|selected|on deck|on the board)|next)$/.test(rest))
    return true;
  if (!selection.test(rest)) return false;
  const verb = rest
    .replace(selection, '')
    .replace(
      /^(?:going to |want (?:us )?to |planning to |about to |thinking of |decide to |supposed to |recommend we |think we should |feel like |want me to |should )/,
      '',
    )
    .replace(/^be /, '');
  return action.test(verb);
}
const openings: readonly [Topic, RegExp][] = [
  [
    'board',
    /^(?:(?:which|what) (?:other )?(?:missions|ops|modes|options)(?: are (?:there|available|open|on the board)| (?:have|do|can) we (?:got|have|run|take|choose from))?|what(?:'s| is) on (?:the|our) (?:board|map|chart)|(?:show|list)(?: me)? (?:our |the |available )?(?:options|missions)|any (?:other )?(?:missions|ops|options)(?: available| open)?)$/,
  ],
  [
    'brief',
    /^(?:what(?:'s| is| are|'re)?|which is) (?:our|the|my|this|a good) (?:plan for (?:our |the )?)?(?:current |next |first |next squad |next big |selected |active |upcoming )?(?:mission|drop|op|operation|assignment|sortie|run|game plan|mission plan|briefing|task|mode|deployment|mission briefing)(?: for (?:us|the squad|today|tonight))?$/,
  ],
  [
    'brief',
    /^what(?:'re| are| should| do| can| will| shall| could)? we (?:going to |want to |about to )?(?:running|playing|tackling|doing next|do next|(?:doing|thinking|planning) for (?:our |the )?(?:mission|next mission|next run|next drop)|queuing for|taking on|dropping into|deploying for|queued (?:up )?for|signed up for|run|play)$/,
  ],
  [
    'brief',
    /^what (?:do|would) you (?:want to|recommend we|think we should|like to|feel like) (?:run|play|running|playing|do next)$/,
  ],
  [
    'brief',
    /^(?:got|we got|have we got|do we have|do you have|is there) (?:a|an|any|our) (?:mission|op|run)s?(?: in mind| lined up| picked out| picked| yet)?$/,
  ],
  [
    'brief',
    /^(?:what(?:'s| is) (?:the |our )?(?:game )?plan(?: for (?:this|the|our) (?:drop|mission|run))?|what(?:'s| is) (?:on deck|(?:up )?next for (?:us|the squad))|(?:give (?:me|us)|show me) (?:the |our )?(?:mission|briefing|orders)|brief (?:me|us)(?: on (?:the |our )?mission)?|(?:our |the )?next (?:mission|op|drop|run))$/,
  ],
  ['site', /^where (?:do|would) you (?:want to|think we should|suggest we|recommend we) (?:drop|deploy|land|go)$/],
  [
    'site',
    /^(?:where(?:'re| are| should| do| will| shall)? we (?:going to |about to |want to )?(?:dropping|drop|landing|land|deploying|deploy|heading|headed|going|flying|jumping|fighting)(?: in| into| to| next| for (?:the |our )?(?:mission|drop|run))?|(?:which|what) (?:planet|world|site|map|front|region)(?: (?:are |should |do )?we (?:headed to|going to|dropping (?:on|into)|fighting on|landing on|on|doing|running|hitting))?|where(?:'s| is) (?:our|the) (?:drop|drop zone|mission|landing site|objective))$/,
  ],
  [
    'objective',
    /^(?:what(?:'s| is| are|'re) (?:the |our |my |this |this mission's )?(?:main |primary |mission )?(?:objective|objectives|orders|goal of (?:the|this) mission)|what (?:do|should|will|are) we (?:need to |supposed to |have to )?(?:do|doing|defending|protecting|attacking|fighting for)(?: there| when we land| on (?:the|this) mission| once we land| on the ground| on this one)|how (?:do|can) we (?:win|beat this mission|complete (?:this|the) mission))$/,
  ],
  [
    'difficulty',
    /^(?:(?:what|which) difficulty(?: (?:is (?:it|this|the mission|that)|are we (?:doing|playing|on|running|taking)|should we (?:run|play|pick|choose)))?|how hard is (?:this|the|our) (?:mission|drop|run))$/,
  ],
  [
    'kit',
    /^(?:what (?:gear |kit |loadout |weapon |gun |utility |equipment )?(?:should|do|can|would) (?:(?:i|we) (?:need to )?|you (?:want (?:me|us) to |recommend i ))(?:bring|take|equip|pack|carry|run with|use)(?: with (?:me|us)| for (?:it|this|that|the mission|this (?:mission|run|drop)|our next drop))?|(?:any |what )?(?:gear|loadout|kit|weapon) (?:suggestions|recommendations|advice)|what (?:loadout|weapon|gear|kit) (?:do|would) you recommend)$/,
  ],
  ['team', /^who(?:'s| is|s) (?:coming|joining|going|dropping|running|flying|deploying) with (?:me|us)$/],
  [
    'status',
    /^(?:is (?:the |our )?(?:mission|drop|op|run) (?:set|picked|selected|locked(?: in)?|confirmed|ready)|(?:have|did) we (?:lock(?:ed)?|pick(?:ed)?|select(?:ed)?|chosen|choose) (?:a |the |our )?mission(?: in)?)$/,
  ],
  [
    'enemy',
    /^(?:who|what) (?:are we (?:up against|fighting|facing)|(?:enemy|enemies) (?:are we facing|will we face))$/,
  ],
  ['extract', /^(?:how|when|where) (?:do|can|should|will) we (?:extract|evac|evacuate|call the transmat)$/],
];
const followUps: readonly [Topic, RegExp][] = [
  [
    'why',
    /^(?:why(?: (?:there|that|now|so|this|that one|this one|(?:this|that) (?:mission|drop|site|difficulty|planet|one)|defen[cs]e|conquest|an? (?:operation|expedition)|do you (?:say|think|want|like|recommend) that))?|how come|what makes you say that|any reason)$/,
  ],
  [
    'site',
    /^(?:where(?: to| exactly)?|which one|where(?:'s| is) that|what about the landing|drop zone|location|planet)$/,
  ],
  [
    'objective',
    /^(?:objective[s]?|(?:what about )?(?:the |our )?(?:goal|objective|orders)|what (?:do we (?:do|need to do)|are we (?:doing|defending|protecting)|now|first|next)|what's the goal|how (?:do|can|should) we (?:do it|beat this|play (?:it|this))|tell me more|go on|then what)$/,
  ],
  [
    'difficulty',
    /^(?:how hard(?: is (?:it|that|this))?|difficulty|what level|on what difficulty|what about (?:the )?difficulty)$/,
  ],
  [
    'kit',
    /^(?:what (?:about (?:my |the )?(?:gear|loadout|kit|weapons?)|to bring|do i need|should i run)|(?:any |which |what )?(?:gear|kit|weapons?|loadout|tips|advice)|any tips for (?:that|this))$/,
  ],
  ['team', /^(?:who(?:'s| is|s) (?:coming|in|with us|on (?:the|our) (?:team|squad))|who else|is it just us)$/],
  [
    'role',
    /^(?:what about you|what(?:'s| is) your (?:role|job)|what (?:will|can|are) you (?:do|doing)|what do you do)$/,
  ],
  [
    'status',
    /^(?:is (?:it|that|this) (?:locked(?: in)?|confirmed|a suggestion|set)|(?:did you|can you) (?:pick it|lock it in)|locked in)$/,
  ],
  ['extract', /^(?:extraction|evac|what about (?:extracting|extraction|evac)|how (?:do|will) we get out)$/],
  [
    'alternative',
    /^(?:something else|any(?:thing)? (?:else|other (?:ideas|options|missions))|what else|another (?:one|option|mission)|pick (?:another|something else)|different mission)$/,
  ],
  [
    'accept',
    /^(?:sounds good|let'?s (?:go|do it|run it|do that|take that one)|i'm in|works for me|do it|lock it in|go with that|yes|sure|deal)$/,
  ],
  [
    'next',
    /^(?:what(?:'s| is) next|how do (?:we|i) start|when (?:do|can) we (?:go|leave|launch|drop)|ready(?: to go)?)$/,
  ],
  ['brief', /^(?:remind me|say (?:it|that) again|what was (?:it|that|the plan)|which mission was it|recap)$/],
];
const kinds = new Map<string, MissionKind>([
  ['operation', 'open'],
  ['op', 'open'],
  ['defense', 'hold'],
  ['defence', 'hold'],
  ['expedition', 'expedition'],
  ['conquest', 'conquest'],
]);
const proposal =
  /^(?:(?:can|could|should|shall) we |let'?s |(?:what|how) about |are we (?:playing|running|doing|taking) |i(?:'d| would) (?:prefer|rather) |i (?:meant|mean|want|prefer) |switch to |try |go with |make it |on )?(?:run |play |take |do |go for |try |switch to )?(?:a |an |the )?(operation|op|defen[cs]e|expedition|conquest|easy|normal|hard|brutal|grim)(?: on (easy|normal|hard|brutal|grim))?(?: instead| then)?$/;
export function squadWords(input: string, name?: string) {
  // Read the original callsign before slang expansion (U_, R_) or letter compression (GlassSun).
  let words = input.slice(0, 240).toLowerCase().trim().replace(/\s+/g, ' ');
  const addressed = (who: string) => (name ? who === name.toLowerCase() : pilotNames.has(who));
  const opening =
    /^(?:(?:he+y+(?: there)?|yoo?|hello|hi|o7|(?:good )?(?:morning|afternoon|evening)|commander)[, !.?:]+)?(\w+)[, !.?:]+/.exec(
      words,
    );
  const closing = /, *(\w+)[!.?]*$/.exec(words);
  if (opening && addressed(opening[1]!)) words = words.slice(opening[0].length);
  else if (closing && addressed(closing[1]!)) words = words.slice(0, closing.index);
  return normalize(words)
    .replace(
      /^(?:hello|hi|o7|(?:good )?(?:morning|afternoon|evening)|hey there|guys|squad|team|everyone|commander|alright|and|but|remind me|can you tell me|do you know)[, !.?:]+/,
      '',
    )
    .replace(/^(?:so|hey|and|ok|okay|guys|team|squad|everyone|commander|alright)[, !.]+/, '')
    .replace(/^(?:no|nah|nope)[, ]+(?=i (?:meant|mean|want|prefer) )/, '')
    .replace(/\b(dropp|runn|tak|go|do|play|head|deploy|land)in'?(?= |$)/g, '$1ing');
}
export function missionAsk(input: string, continuing = false, name?: string): MissionAsk | undefined {
  if (privateData.test(input.toLowerCase()) || people.test(input.toLowerCase())) return;
  const line = squadWords(input, name);
  if (!line) return;
  const short = line.replace(
    /(?:[, ]+(?:again|for us|tonight|today|this time|right now|then|next up|next|guys|team|please|here|now))+$/,
    '',
  );
  return read(line, continuing) ?? (short !== line ? read(short, continuing) : undefined);
}

/** What a line asks of the mission of a squad that has one planned, where a few words are enough: "Where to next?" */
export function squadAsk(line: string): MissionAsk | undefined {
  const asked = missionAsk(line);
  if (asked || intent(line) !== 'place') return asked;
  return missionAsk(line, true) ?? (/\b(?:we|us)\b/.test(line) ? { topic: 'site' } : undefined);
}

function read(line: string, continuing: boolean): MissionAsk | undefined {
  if (continuing && asksRoster(line)) return { topic: 'team' };
  if (squadQuestion(line)) return { topic: 'brief' };
  if (/^what(?:'re| are)? we (?:going to do|doing)$/.test(line)) return { topic: continuing ? 'objective' : 'brief' };
  if (/^what(?:'s| is) (?:the|our) (?:move|play)(?: for (?:the|this|our) (?:drop|mission|run))?$/.test(line))
    return { topic: continuing ? 'objective' : 'brief' };
  const change = proposal.exec(line);
  if (change) {
    const kind = kinds.get(change[1]!);
    if (!continuing && (!kind || line === change[1])) return;
    const level = challenges.findIndex((label) => label.toLowerCase() === (change[2] ?? change[1]));
    return { topic: 'brief', ...(kind && { kind }), ...(level >= 0 && { level }) };
  }
  const topic =
    openings.find(([, pattern]) => pattern.test(line))?.[0] ??
    (continuing ? followUps.find(([, pattern]) => pattern.test(line))?.[0] : undefined);
  return topic ? { topic } : undefined;
}
