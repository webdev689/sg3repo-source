// A drill is a proposal until its author confirms the pilot's exact readback.
// Only the private Company can teach. A public example never opens an offer.
import { describeDrill, type Drill, type Pilot, validDrill } from '../../shared/commanders.ts';
import type { Thread } from './commandDialogue.ts';
import { beginsInstruction, type Gap, hypothetical, readDrill } from './commandGrammar.ts';

function readback(drill: Drill, person: Pilot) {
  const words = describeDrill(drill);
  const ask = {
    Quiet: 'Save it?',
    Careful: 'Is that right?',
    Loyal: 'Remember that?',
    Restless: 'Try this?',
    Bold: 'Make it stick?',
  }[person.trait];
  return words[0]!.toUpperCase() + words.slice(1) + '. ' + ask;
}

function who(person: Pilot) {
  if (person.role === 'Medic') return 'I can take the casualty. Me or whoever’s closest?';
  if (person.trait === 'Quiet') return 'Who goes in?';
  if (person.trait === 'Loyal') return 'I’ll cover. Who goes back for them?';
  if (person.trait === 'Bold') return 'First one there or the medic?';
  return 'Who gets them up? Nearest, medic, or anyone free?';
}

function pinned(person: Pilot) {
  if (person.trait === 'Quiet') return 'And if we’re pinned?';
  if (person.trait === 'Careful') return 'What if we’re pinned? Suppress, regroup or go straight in?';
  if (person.role === 'Gunner') return 'If we’re pinned, want covering fire first or should we regroup?';
  return 'Say we’re pinned down. What then?';
}

function ask(person: Pilot, key: Gap, draft: Partial<Drill>) {
  switch (key) {
    case 'when':
      return 'When? Someone down, under fire, split up or at extraction?';
    case 'act':
      if (draft.when === 'down') return 'Someone’s down. Should we rescue, cover, regroup or hold?';
      return 'Pick one move. Hold, push, flank, regroup or give cover?';
    case 'by':
      return who(person);
    case 'then':
      return pinned(person);
    case 'unclear':
      return 'I’m not sure which move you want. Say it another way?';
  }
}

// Explanations follow the proposed division of work, even before all roles are set.
function explain(person: Pilot, draft: Partial<Drill>, risk: boolean) {
  if (draft.act === 'rescue') {
    if (risk)
      return draft.then === 'none'
        ? 'We might lose the rescuer on the way in.'
        : 'Every second we wait cuts into the time they have left.';
    if (draft.then === 'cover') return 'Give them something else to watch while we close the gap.';
    if (draft.then === 'regroup') return 'Hard to protect the rescuer if we’re spread across the field.';
    if (draft.by === 'nearest') return 'Shortest run. Less time in the open.';
    if (draft.by === 'medic') return 'We know who’s going in. The rest can keep the lane clear.';
    return person.role === 'Medic'
      ? 'I need someone watching my back while I’m patching them up.'
      : 'Two people on one casualty leave a blind side.';
  }
  if (!draft.act) return 'If I know when to act, I can get there sooner.';
  const trade = {
    hold: ['Give the others a fixed point to come back to.', 'Stay too long and we could miss our window.'],
    push: ['Move before they close the gap.', 'We might leave the slower crew behind.'],
    flank: ['Make them watch two directions.', 'I might be out of reach if someone goes down.'],
    cover: ['Buy a little time for the others to move.', 'I might need to reload while the others are moving.'],
    regroup: ['Get everyone within reach again.', 'We give up some ground to bring everyone back.'],
  };
  return trade[draft.act][risk ? 1 : 0]!;
}

const consent =
  /^(?:yes|yes please|yes (?:save|remember|learn) (?:it|that|this)|confirm|confirmed|save (?:it|that|this|the drill)|that'?s right|exactly|correct|affirmative|remember (?:it|that)|learn it|yep|yeah)[.! ]*$/;
const decline =
  /^(?:no|nope|nah|cancel(?: it| that| the drill)?|don'?t (?:do|save|learn|remember) (?:it|that)|forget (?:it|that|the drill)|never ?mind|scratch that|stop|no thanks|leave it|drop it|disregard)[.! ]*$/;
const resume =
  /^(?:back to (?:the |that |our )?(?:drill|lesson|plan|tactic|rule|it|that)|where were we|read (?:that|it) back|repeat(?: it| that)?|(?:what|how) did (?:i|we) say|recap|carry on|continue|resume(?: the drill)?|try again)[?.! ]*$/;
const why =
  /^(?:why\b|how come\b|what (?:for|makes you say)|your reason|explain\b|what do you mean|what if (?:we|they|you) (?:are |get )?pinned|and if (?:we|they|you) (?:are |get )?pinned)/;
const risks = /\b(?:risk|risks|downside|go wrong|goes wrong|doesn'?t work|fail|danger|catch|worst case)\b/;
const uncertain = /^(?:yes|yep|yeah|confirm|no|sure|ok|okay|right|maybe|possibly|agreed|i guess|it depends)\b/;
const replace = /^(?:actually|correction|no[ ,]|i meant|make it|change it|instead\b)/;

function missing(draft: Partial<Drill>): Gap | undefined {
  if (!draft.when) return 'when';
  if (!draft.act) return 'act';
  if (draft.act === 'rescue' && !draft.by) return 'by';
  if (draft.act === 'rescue' && !draft.then) return 'then';
  return validDrill(draft) ? undefined : 'act';
}

export function instruction(
  person: Pilot,
  line: string,
  previous: Thread | undefined,
  personal: boolean,
  depth: number,
): { text: string; thread: Thread } | undefined {
  const active = previous?.topic === 'instruction' && previous.draft;
  const returning = !active && previous?.draft && resume.test(line);
  const starting = beginsInstruction(line);
  if (!active && !returning && !starting) return;
  if (
    !active &&
    !returning &&
    /\b(?:what if|what (?:would|should)|would (?:we|you)|imagine|suppose|how (?:would|should))\b/.test(line)
  )
    return;
  if (!personal) return { text: 'We can work on drills in private Company chat.', thread: { topic: 'private', depth } };
  const draft = active || (returning ? previous?.draft : undefined) || {};
  const reply = (text: string, question: string, state = draft) => ({
    text,
    thread: { topic: 'instruction', depth, question, draft: state },
  });
  if (active && decline.test(line))
    return { text: 'Dropping that draft. Nothing changed.', thread: { topic: 'pause', depth } };
  if (active && consent.test(line)) {
    if (previous.question === 'confirm' && validDrill(draft))
      return {
        text:
          person.trait === 'Quiet' ? 'Understood. I’ll remember that.' : 'Got it. I’ll try it when the situation fits.',
        thread: { topic: 'learned', depth, learn: draft },
      };
    // A yes after a different question must never adopt the last idea.
    const need = missing(draft);
    if (need) return reply(ask(person, need, draft), need);
    if (validDrill(draft)) return reply(readback(draft, person), 'confirm');
  }
  if (active && (why.test(line) || risks.test(line))) return reply(explain(person, draft, risks.test(line)), 'review');
  const actor =
    person.role === 'Medic' && previous?.question === 'by' && /^(?:you|yourself|you do it)[!. ]*$/.test(line);
  const reading = readDrill(actor ? 'medic' : line, draft);
  const next = reading.draft;
  if (
    active &&
    !reading.heard &&
    !reading.gap &&
    !starting &&
    !resume.test(line) &&
    !replace.test(line) &&
    !uncertain.test(line)
  )
    return;
  if (hypothetical(line) && !replace.test(line) && !resume.test(line)) {
    if (validDrill(next) && !reading.gap) {
      const words = describeDrill(next);
      return reply(words[0]!.toUpperCase() + words.slice(1) + '? Nothing saved.', 'review');
    }
    if (!active && starting && !next.when && !next.act) return reply('Sure. When should I use the drill?', 'when');
    if (active && !starting && !reading.gap && !uncertain.test(line)) return;
    return reply('I’ll wait for a clear instruction. Nothing saved.', 'review');
  }
  const gap = reading.gap ?? missing(next);
  if (gap || !validDrill(next)) {
    const need = gap ?? 'act';
    return reply(ask(person, need, next), need, next);
  }
  return reply(readback(next, person), 'confirm', next);
}
