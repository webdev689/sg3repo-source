// The grammar reads only an event, a response, a rescuer and a contingency.
// Return codes, never slices of player speech. Word order within a clause is flexible.
import type { Drill } from '../../shared/commanders.ts';

type Terms<Key extends string> = Record<Key, RegExp>;

const situations: Terms<Drill['when']> = {
  down: /\b(?:down|downed|wounded|casualt(?:y|ies)|bleeding out|(?:go(?:es)?|went|get(?:s)? knocked|fall(?:s)?|knocked|man|soldier|mate|trooper|someone(?:'s| is)?|anyone(?:'s| is)?|one of us is|i(?:'m| am)|you(?:'re| are)|is|lies) down|(?:someone|anyone|one of us|a teammate) (?:drops|falls))\b/,
  pinned:
    /\b(?:pinned|pin(?:s|ning)? (?:me|us|them) down|under (?:heavy |enemy )?fire|being suppressed|swarmed|outgunned|caught in (?:a |the )?crossfire|taking fire|surrounded|overrun|under pressure|in trouble|getting shot at)\b/,
  separated:
    /\b(?:separate[ds]?|separation|scattered|dispersed|isolated|split(?:ting)?(?: up| apart)?|spread (?:too )?(?:thin|out)|lose (?:each other|contact|the squad)|fall(?:s)? behind|cut off|too far (?:apart|away)|stragglers?)\b/,
  extract:
    /\b(?:extract(?:ion|ing)?|evac(?:uation|uating)?|exfil(?:tration)?|pickup zone|transmat|(?:shuttle|transport) (?:comes|arrives|lands)|on (?:the|our) way out|time to leave)\b/,
};

const responses: Terms<Drill['act']> = {
  rescue:
    /\b(?:rescues?|reviv(?:e[sd]?|ing)|heal(?:s)?|patch(?:es)?|resuscitate|go(?:es)? (?:for|back for) (?:them|him|her|me|the wounded|the casualty)|(?:grab|help|save|lift|recover|carry|pick)(?:s)? (?:them|him|her|me|the wounded|the casualty)|pick(?:s)? up|get(?:s)? (?:them|him|her|me) (?:up|back|out)|render aid|first aid)\b/,
  cover:
    /\b(?:cover(?:s|ing)?(?: fire)?|suppress(?:ion|ing|es|ive fire)?|provide fire|fire (?:back|first)|return fire|lay(?:s)? down (?:some )?fire|keep (?:them|the enemy) (?:back|busy|off|pinned)|watch (?:our|their|my|the) (?:back|rear)|shoot back)\b/,
  hold: /\b(?:hold(?:s)?(?: (?:the )?(?:line|ground|position))?|stay put|stand (?:fast|firm|your ground)|dig in|defend|guard|wait|take cover|hunker down|stay (?:right )?there|sit tight)\b/,
  regroup:
    /\b(?:re-?group|rally|fall back|pull back|retreat|close ranks|form (?:up|on me)|(?:come|group|get|stay|stick|pull|gather|keep) (?:back )?together|(?:stick|stay|keep) close|return to (?:me|the (?:squad|team|group))|come back to me|meet (?:back )?up)\b/,
  flank:
    /\b(?:flank(?:s|ing)?|circle (?:round|around)|(?:go|move|swing|cut|come) (?:a?round|wide|down the side|to the side)|(?:attack|hit them|approach) from (?:the )?(?:side|behind))\b/,
  push: /\b(?:push(?:es|ing)?|press (?:on|forward|ahead)|move (?:up|out|ahead|forward|in)|advance|rush(?: in)?|charge|attack|keep (?:going|moving))\b/,
};

const rescuers: Terms<Drill['by']> = {
  nearest:
    /\b(?:nearest|closest|least distance|shortest (?:run|path)|whoever (?:can get|gets) there (?:first|fastest))\b/,
  medic: /\b(?:medic|doc|healer|corpsman|medical officer)\b/,
  any: /\b(?:anyone|anybody|any one|any (?:of you|available|responder|teammate|pilot|soldier)|either|whoever (?:can|is free)|any|no preference|your choice|you (?:choose|decide)|doesn'?t matter)\b/,
};

function matches<Key extends string>(lexicon: Terms<Key>, clause: string) {
  return (Object.keys(lexicon) as Key[]).filter((key) => lexicon[key].test(clause));
}

const directed =
  /\b(?:teach (?:you|the crew|this)|learn (?:this|the drill|a drill)|new (?:rule|drill|tactic)|remember (?:this|to)|practice (?:this|a drill)|standing (?:order|rule)|from now on|let's (?:train|practice))\b/;
const conditional =
  /\b(?:whenever|when|if|once|as soon as|during|on|at|in case|should (?:we|you|anyone|someone)|every time|any time|anytime)\b/;
const quoted = /["“”‘’«»\x60]|(?:^|[^a-z])'[a-z]|[a-z]'(?:[^a-z]|$)|\b(?:said|says|told|quoted?|repeat|according to)\b/;
const refusal = /\b(?:never|do not|don'?t|can'?t|won'?t|shouldn'?t|wouldn'?t|avoid|forget|not|no)\b/;
const question =
  /[?]|\b(?:what if|why not|what happens|would you|would we|should we|could we|imagine|suppose|let's say|hypothetically)\b/;
const contingency = /\b(?:first|before|then|if pinned|if (?:they|we|you)(?:'re| are)? pinned|under fire)\b/;
const none =
  /\b(?:none|no change|nothing|as usual|same (?:drill|thing|plan)|no delay|right away|immediately|straight (?:in|away)|keep going|go anyway|rescue anyway|no fallback|no contingency|go for it|don't wait)\b/;
const split =
  /\b(?:one of you|one (?:person|pilot|soldier|goes|covers|stays)|the other|others|rest of|everyone else|both (?:rush|go|run|move|try)|only one)\b/;
const fix =
  /\b(?:actually|correction|scratch that|i (?:mean|meant)|instead|change (?:it|that) to|make (?:it|that)|rather than)\b/;
const unsafe =
  /\b(?:unless|maybe|perhaps|except|possibly|sometimes|if not|not sure|might|or else|only if|instead of|rather than|nobody|no one|ignore|abandon|sacrifice|kill|grenade|shoot (?:me|your|our|the crew|the team))\b/;

// A rule is about the crew's own trouble. A pinned enemy or fallen shields ask for no rescue.
const foe =
  /\b(?:enem(?:y|ies)|hostiles?|foes?|raiders?|shields?|turrets?|power)(?:'s|'re| is| are| gets?| goes?) (?:\w+ )?(?:down|downed|wounded|pinned|surrounded|scattered|separated|isolated|outgunned|overrun|cut off|in trouble)\b|\bthey(?:'re| are| get) .*\b(?:flank|push|attack|rush|charge|hit|finish) (?:\w+ )?them\b/;
// "I'm down at the gate" asks for help now.
const now = /^(?:help[,! ]+)?(?:i'm|i am|we're|we are) /;
const rule = /\b(?:whenever|when|if|once|as soon as|in case|every time|any time|anytime)\b/;

// Trigger words can be part of other phrases. Mask them first to protect clause boundaries.
function cleaned(line: string) {
  return line
    .replace(/\b(?:keep (?:them|the enemy) pinned|pin them down|lay down (?:some )?fire)\b/g, 'suppress')
    .replace(
      /\b(?:medic|healer|doc|anyone|anybody|any of (?:you|us))(?:'s| is| are| gets| get| goes| go| falls)? (down|pinned|separated|wounded|downed)\b/g,
      'someone is $1',
    )
    .replace(/\b(?:pin(?:ned|ning)?|pins) (?:down|us down|them down|me down)\b/g, 'pinned')
    .replace(/\b(?:take|find|get to|stay in) cover\b/g, 'hold')
    .replace(/\b(?:i mean|i meant|actually|correction)\b/g, ',')
    .replace(/\b(?:do not|don'?t|never) both (?:rush|go|run|move|try)\b/g, 'only one')
    .replace(/\b(?:do not|don'?t|never) (?:split up|scatter|separate)\b/g, 'stay together')
    .replace(/\bdon'?t (?:rush|push|go in) (?:in )?(?:together|at once)\b/g, 'only one')
    .replace(/\b(?:should|let) (?:someone|anyone) (?:go|fall) down\b/g, 'someone goes down');
}

export function scenario(line: string) {
  if (!/\b(?:what if|say|let's say|suppose|in case|would|should|how about|could|if|imagine)\b/.test(line)) return;
  if (foe.test(line)) return;
  const events = matches(situations, cleaned(line));
  return events.length === 1 ? events[0] : undefined;
}

export function beginsInstruction(line: string) {
  if (directed.test(line) && !/\b(?:our last|last run|last mission|remember this place)\b/.test(line)) return true;
  if (!conditional.test(line) || foe.test(line) || (now.test(line) && !rule.test(line))) return false;
  const text = cleaned(line);
  return matches(situations, text).length > 0 && (matches(responses, text).length > 0 || split.test(text));
}

export function hypothetical(line: string) {
  return question.test(line) || quoted.test(line) || unsafe.test(line);
}

export type Gap = keyof Drill | 'unclear';

export interface Reading {
  draft: Partial<Drill>;
  gap?: Gap;
  heard?: boolean;
}

function single<Key extends string>(values: Set<Key>) {
  return values.size === 1 ? [...values][0] : undefined;
}

// Conditions and actions can occur on either side of the sentence. Resolve negatives per
// clause before combining the actors. A rescuer is distinct from the pilot providing cover.
export function readDrill(line: string, draft: Partial<Drill>): Reading {
  if (quoted.test(line) || unsafe.test(line) || foe.test(line)) return { draft, gap: 'unclear' };
  const text = cleaned(line);
  const events = new Set(matches(situations, text));
  const acts = new Set<Drill['act']>();
  const actors = new Set<Drill['by']>();
  const backups = new Set<Drill['then']>();
  const repair = fix.test(line);
  const rescueScope =
    events.has('down') ||
    (!events.size && draft.when === 'down') ||
    (draft.act === 'rescue' && events.has('pinned') && !repair);
  const rescue = rescueScope && (responses.rescue.test(text) || split.test(text) || draft.act === 'rescue');
  const heat = rescue && events.has('pinned');
  if (heat) events.delete('pinned');
  const subjects = text.split(/[.,!:;]+|\b(?:but|and|while|instead|though|however|then|unless|so that|also)\b/);
  let negative = false;
  for (const subject of subjects) {
    const clause = subject.trim();
    if (!clause) continue;
    if (rescue && none.test(clause)) {
      backups.add('none');
      if (refusal.test(clause) || /keep going/.test(clause)) continue;
    }
    if (refusal.test(clause)) {
      negative = true;
      continue;
    }
    const actions = matches(responses, clause);
    if (clause === 'move' && !rescue) actions.push('push');
    const auxiliary = rescue && actions.includes('cover') && !actions.includes('rescue');
    const simultaneous =
      auxiliary && split.test(clause) && !contingency.test(clause) && !situations.pinned.test(clause);
    if (!auxiliary) {
      const actor = clause.replace(/\banyone(?:'s| is| goes| gets| falls)? down\b/g, '');
      for (const role of matches(rescuers, actor)) actors.add(role);
    }
    for (const action of actions) {
      if (
        rescue &&
        ((action === 'cover' && !simultaneous) || action === 'regroup') &&
        (heat ||
          contingency.test(text) ||
          (draft.act === 'rescue' && !events.size && !repair && !actions.includes('rescue')))
      ) {
        backups.add(action);
      } else acts.add(action);
    }
  }
  if (events.size > 1) return { draft: {}, gap: 'when' };
  if (negative && !actors.size && !acts.size && !backups.size) return { draft, gap: 'unclear' };
  if (actors.size && acts.has('cover') && !acts.has('rescue') && !split.test(text)) return { draft, gap: 'unclear' };
  if (rescueScope && (split.test(text) || acts.has('rescue') || actors.size)) {
    if (acts.has('cover') && !/\bor\b/.test(text)) acts.delete('cover');
    acts.add('rescue');
  }
  const when = single(events) ?? draft.when;
  const selected = single(acts);
  const act = selected ?? draft.act;
  const next: Partial<Drill> = {};
  if (when) next.when = when;
  if (acts.size > 1) return { draft: next, gap: 'act' };
  if (act) next.act = act;
  if (act === 'rescue' || (actors.size && !act)) {
    const changed = draft.act && draft.act !== act;
    const role = single(actors) ?? (changed ? undefined : draft.by);
    const backup = single(backups) ?? (changed ? undefined : draft.then);
    if (actors.size > 1) return { draft: next, gap: 'by' };
    if (role) next.by = role;
    if (backups.size > 1) return { draft: next, gap: 'then' };
    if (backup) next.then = backup;
  } else if (act) {
    if (actors.size || backups.size) return { draft: next, gap: 'unclear' };
    next.by = 'any';
    next.then = 'none';
  }
  return { draft: next, heard: !!(events.size || acts.size || actors.size || backups.size) };
}
