// Gear and target observations describe preferences. The pilot cannot promise
// equipment held by someone else or predict what a future enemy will do.
import type { Thread } from './commandDialogue.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { habits } from './commandHabits.ts';
import { serviceLine } from './commandBanter.ts';

const focus =
  /\b(?:target priorit(?:y|ies)|target choice|preferred targets?|prioriti[sz]e (?:first|in combat)|(?:who|what|which (?:enemy|target|enemies|hostiles?)) (?:would|do|will|should) (?:you|we) (?:aim (?:at|for)|shoot|prioriti[sz]e|focus(?: on)?|target|take (?:down|out)|attack|go after)(?: first)?|who gets hit first|first target|favo[u]?rite target)\b/;
const kit =
  /\b(?:(?:kit|loadout|gear|weapon|equipment|utility|gun|target) (?:preferences?|habits?|pairings?|combos?|combinations?)|(?:what|which) (?:kind of |sort of )?(?:kit|weapons?|guns?|loadouts?|gear|equipment|utility|combos?) (?:works?|do you prefer|do you like|would you|do you favor|do you recommend|do you trust|have you tried|did you learn|have you learned)|(?:favo[u]?rite|preferred|usual|learned) (?:gun|weapon|loadout|kit|gear|utility|equipment)|what do you like to (?:carry|bring|equip))\b/;
const discuss =
  /\b(?:why|are you sure|how (?:sure|did you|do you know)|what if|can you prove|how come|where did you|what about (?:the )?(?:gear|kit|weapons?|utility|targets?|enemies)|could you|why not|how many|who (?:did you|taught|trained|showed|learned)|did you (?:teach|learn|share)|any evidence|what makes|did it work|what if|alternatives?|other options?|really|what else)\b/;
const mentor =
  /\b(?:who (?:taught|showed|trained|helped)|where did you learn|who did you learn|source|did you learn|where did that come)\b/;
const students = /\b(?:who (?:did you|learned)|did you (?:teach|share|show))\b/;
const names = ['', 'a carbine', 'an LMG', 'a sniper rifle', 'a shotgun', 'a handgun'];
const gear = ['with the utility slot empty', 'with a Medpatch', 'with a repair tool', 'with a utility device'];
const targets = ['', 'a Skitterling', 'a Husk', 'a Bulwark', 'a hostile soldier', 'a nest', 'a Flicker', 'a Shrike'];

export function habitCue(line: string, prior?: Thread) {
  const aim = focus.test(line);
  const weapon = kit.test(line);
  if (aim && weapon) return 'both';
  if (aim) return 'target';
  if (weapon) return 'gear';
  if (
    prior?.topic !== 'habit' ||
    !discuss.test(line) ||
    /\b(?:drills?|lesson|discovery|who did you fly|your crew|agreement|our last|trust me)\b/.test(line)
  )
    return;
  if (/\b(?:target|targets|enemies)\b/.test(line)) return 'target';
  if (/\b(?:gear|kit|weapons?|utility)\b/.test(line)) return 'gear';
  return prior.question === 'target' ? 'target' : prior.question === 'both' ? 'both' : 'gear';
}

export function habitReview(
  record: RecordOfService,
  hour: number,
  line: string,
  source: (id: number) => string,
  depth: number,
  prior?: Thread,
): { text: string; thread: Thread } {
  const topic = habitCue(line, prior)!;
  const view = habits(record, hour);
  const say = (text: string) => ({
    text: serviceLine(text, 'I can’t make a firm recommendation.'),
    thread: { topic: 'habit', question: topic, depth },
  });
  const gun = view.frame !== undefined && names[view.frame];
  const item = view.utility !== undefined && gear[view.utility];
  const enemy = view.priority !== undefined && targets[view.priority];
  const aim = enemy ? 'I’d look for ' + enemy + ' first.' : 'I haven’t settled on a target yet.';
  const carry = gun && item ? 'I’d try ' + gun + ' ' + item + '.' : 'I haven’t settled on a gear pairing yet.';
  if (mentor.test(line))
    return say(
      view.from !== undefined
        ? source(view.from) + ' gave me advice. I still weigh it against what I see.'
        : 'I don’t have a teacher on record for that.',
    );
  if (students.test(line)) {
    if (view.to === undefined) return say('I haven’t got a handoff recorded.');
    const pupil = source(view.to);
    return say(
      pupil === 'Another pilot'
        ? 'I passed the advice along. I’ll keep their name private.'
        : 'I shared advice with ' + pupil + '. I can’t speak for them.',
    );
  }
  if (topic === 'both') return say(carry + ' ' + aim);
  if (!(topic === 'target' ? enemy : gun && item)) return say(topic === 'target' ? aim : carry);
  if (/\b(?:what if|why not|other options?|alternatives?)\b/.test(line))
    return say(
      topic === 'target'
        ? 'I’d still follow a marked target. Immediate danger comes first.'
        : 'I’d take a suitable replacement from our own stores. I can’t count on a particular weapon.',
    );
  if (prior?.topic === 'habit' && !focus.test(line) && !kit.test(line)) {
    if (view.from !== undefined)
      return say('I’m allowing for advice I heard. I want to see how it holds up with my crew.');
    return say('I’ve seen it go well more than once. I can’t tell whether that choice made the difference.');
  }
  return say(
    topic === 'target' ? aim + ' I’d still follow a marked target.' : carry + ' It depends on what we have aboard.',
  );
}
