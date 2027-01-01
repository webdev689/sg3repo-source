// Conservative surface forms for the private notebook. This layer only
// translates into existing graph clauses. It cannot issue a mission command.
import { parse } from './commandMechanismLanguage.ts';
import { cleanLine } from '../../shared/chat.ts';
import { sensitive } from './commandCasualRead.ts';
import { asLine } from './commandConceptGrammar.ts';
import { label, type Mechanism, type Pin } from './commandMechanismGraph.ts';

type Resolution = { names: Set<string>; ambiguous: boolean };
type Reading = string | undefined;
const unsupported =
  /\b(?:no|not|never|neither|nor|without|except|unless|unclear|unknown|rumor|apparently|uncertain|maybe|might|possibly|perhaps|sometimes|probably|usually|often|unlikely|supposedly|reportedly|appears?|looks?|rumored|rumoured|seems?|could be|think|guess|believe|wonder|doubt|deny|heard|claimed|says?|saying|allegedly)\b/;
const instruction =
  /\b(?:ignore|order|command|kill|attack|execute|bypass|push|regroup|shoot|revive|follow|equip|buy|sell|give|take|forget|delete|send|write|copy|turn off|switch off|turn on|switch on|repair|reload|drop|flank|suppress|retreat|deploy|please)\b/;
const operation =
  /^(?:work|run|operate|function|start|move|fly|launch|open|close|light up|turn on|unlock|fire|move forward|charge|operate safely|operate normally|work properly|function properly|keep working|keep running|stay (?:up|on|powered|online|open|active|running|operational)|come (?:online|on)|be (?:on|up|operational|online|available|ready|active|powered|open|usable))$/;
const online =
  /^(?:(?:switched|turned|powered) on|up|on|online|working|active|activated|functioning|spinning|moving|ready|operational|functional|available|open|charged|powered|lit|enabled|connected|repaired|fixed|present|intact|clear|running|installed|fitted|full|filled|unlocked|engaged|undamaged|unjammed|unblocked|restored)$/;
const offline =
  /^(?:(?:switched|turned|powered|cut) off|out of (?:power|charge|fuel)|off|offline|down|disabled|jammed|damaged|missing|gone|empty|flat|stalled|unavailable|closed|lost|dead|drained|depleted|discharged|broken|dark|unpowered|disconnected|blocked|destroyed|locked|inactive|absent|unplugged|out|stuck|disengaged|shut down|out of order)$/;
const stateVerb =
  /^(.+?) (?:(?:are|is|was|were|went|goes?|stays?|remains?|became|turned|came|comes?|has been|have been|get|gets|got) )(?:(?:both|all|each|already|still|back|fully|completely|totally|currently|now|just) )*(.+)$/;
const directVerb =
  /^(.+?) (works?|runs?|operates?|functions?|opens?|lights? up|fails?|failed|broke|breaks? down|dies?|died|stops? working|shuts? down|runs? out of power|switched off|switched on)$/;
const prefix = /^(?:both |either |each of |all (?:of )?)?/;
const stripArticle = /^(?:the|a|an|one|some) /;
const unnecessary =
  /^(?:same|single|shared|common|one shared|one common|single shared|single common|very same|same single|one and only) /;
const reserved =
  /\b(?:use|requirement|must|to|by|per|instead|each|same|either|just|both|also|something|from|for|keep|enough|had|have|has|need|run|works?|switched|turned|any|still|everything|own|shared|currently|want|exactly|while|share|uses|requires?|generally|needs?|everything|if|alone|when|there)\b/;
function resolve(ctx: Resolution, raw: string, resource = false): Reading {
  let name = raw.trim().replace(stripArticle, '');
  if (resource) name = name.replace(unnecessary, '');
  if (!label(name) || reserved.test(name) || instruction.test(name)) return;
  if (ctx.names.has(name)) return name;
  const matches = [...ctx.names].filter((known) => known.endsWith(' ' + name));
  if (matches.length > 1) {
    ctx.ambiguous = true;
    return;
  }
  if (matches.length === 1) {
    return matches[0];
  }
  return name;
}
function names(ctx: Resolution, raw: string, resource = false) {
  if (/^either /.test(raw) && (!resource || !/\bor\b/.test(raw))) return;
  const text = raw.replace(prefix, '').replace(/ (?:both|each|all)$/, '');
  if (/\bor\b/.test(text) && (!resource || /\band\b/.test(text))) return;
  const parts = text.split(/,\s*(?:and |or )?| (?:and|or) /);
  if (parts.length > 3 || !parts.length) return;
  const labels: string[] = [];
  for (const part of parts) {
    const name = resolve(ctx, part, resource);
    if (!name || labels.includes(name)) return;
    labels.push(name);
  }
  return labels;
}
function status(ctx: Resolution, text: string): Pin[] | undefined {
  const pair = stateVerb.exec(text),
    simple = pair ? undefined : directVerb.exec(text);
  if (!pair && !simple) return;
  const enabled = pair
    ? online.test(pair[2]!)
    : /^(?:works?|runs?|operates?|functions?|opens?|lights? up|switched on)$/.test(simple![2]!);
  if (pair && !enabled && !offline.test(pair[2]!)) return;
  const group = names(ctx, pair?.[1] ?? simple![1]!);
  return group?.map((word): Pin => [word, enabled]);
}
function states(ctx: Resolution, text: string) {
  // Read from right to left so a shared predicate can govern a list.
  // An unknown clause rejects the whole claim instead of dropping a condition.
  const parts = text.split(/,\s*(?:(?:and|but|while) )?| (?:and|but|while) /);
  if (parts.length > 3 || /\b(?:either|or)\b/.test(text)) return;
  const out: Pin[] = [];
  let prior: boolean | undefined;
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]!;
    const reading = status(ctx, part);
    if (reading) {
      prior = reading[0]![1];
      out.unshift(...reading);
    } else {
      if (prior === undefined || /\b(?:but|while)\b/.test(text)) return;
      const bare = resolve(ctx, part.replace(prefix, ''));
      if (!bare || /\b(?:is|was|were|are|and|but|while)\b/.test(part)) return;
      out.unshift([bare, prior]);
    }
  }
  if (!out.length || out.length > 3 || new Set(out.map(([word]) => word)).size !== out.length) return;
  return out;
}
function conditionName(ctx: Resolution, text: string) {
  text = text.replace(/ only (?=works?|runs?|operates?|functions?|opens?)/, ' ');
  const explicit = status(ctx, text);
  if (explicit?.length === 1 && explicit[0]![1]) return explicit[0]![0];
  const modal = /^(.+?) can (.+)$/.exec(text);
  if (modal && operation.test(modal[2]!)) return resolve(ctx, modal[1]!);
  return;
}
function project(targets: string[], inputs: string[], join = 'and') {
  if (targets.some((name) => inputs.includes(name))) return;
  return targets.join(' and ') + (targets.length === 1 ? ' needs ' : ' need ') + inputs.join(' ' + join + ' ');
}
function requirement(ctx: Resolution, text: string): Reading {
  const clean = text.replace(/ (only) (works|functions|runs|opens|operates) (if|when) /, ' $2 $1 $3 ');
  const exact = /^(.+?) (?:exactly when|if and only if|only if|only when|precisely when) (.+)$/.exec(clean);
  if (exact) {
    const subject = conditionName(ctx, exact[1]!);
    const predicates = states(ctx, exact[2]!);
    if (!subject || !predicates?.every(([, up]) => up)) return;
    return project(
      [subject],
      predicates.map(([name]) => name),
    );
  }
  const reverse = /^(.+?) (?:is|are) (?:required|necessary|needed|essential) (?:in order )?(?:for|to) (.+)$/.exec(text);
  if (reverse) {
    const inputs = names(ctx, reverse[1]!, true);
    const text = reverse[2]!;
    const verb = /^(?:open|operate|power|start|activate|launch|unlock|run|enable|use) (.+)$/.exec(text);
    const purpose = /^(.+?) (?:in order )?to (.+)$/.exec(text);
    if (!inputs || (purpose && !operation.test(purpose[2]!))) return;
    if (!verb && !purpose && reverse[0].includes(' to ')) return;
    const targets = names(ctx, verb?.[1] ?? purpose?.[1] ?? text);
    if (targets) return project(targets, inputs, /\bor\b/.test(reverse[1]!) ? 'or' : 'and');
    return;
  }
  const relation =
    /^(.+?) (?:needs?|requires?|depend(?:s)? (?:on|upon)|rel(?:y|ies) (?:on|upon)|(?:is|are) dependent on|share(?:s)? (?:one |a |the )?(?:required|essential|necessary|indispensable)) (.+)$/.exec(
      text,
    );
  if (!relation) return;
  const targets = names(ctx, relation[1]!);
  const object = relation[2]!;
  const purpose = /^(.+?) (?:in order )?to (.+)$/.exec(object);
  if (!targets || (purpose && !operation.test(purpose[2]!))) return;
  const raw = purpose?.[1] ?? object;
  const inputs = names(ctx, raw, true);
  if (!inputs) return;
  return project(targets, inputs, /\bor\b/.test(raw) ? 'or' : 'and');
}
function render(readings: Pin[]) {
  return readings.map(([word, up]) => word + (up ? ' is online' : ' is offline')).join(' and ');
}
function question(ctx: Resolution, text: string): Reading {
  const lead = /^(?:what if|what happens if|what would happen if|what changes if|what happens when) (.+)$/.exec(text);
  if (lead) {
    const reading = states(ctx, lead[1]!);
    if (reading) return 'what if ' + render(reading) + '?';
    return;
  }
  const first = /^if (.+?), (.+)$/.exec(text);
  const last = /^(.+?) (?:if|when) (.+)$/.exec(text);
  const query = first?.[2] ?? last?.[1] ?? text;
  const changes = first?.[1] ?? last?.[2];
  const target = /^(?:would|will|could|can|does|did) (.+?) (?:still )?(.+)$/.exec(
    query.replace(/^(would|will|could|can|does|did) (?:a|an|the) /, '$1 '),
  );
  const fact =
    /^(?:is|was|are) (.+?) (?:still )?(?:on|off|available|online|offline|up|down|running|working|functional|operational)$/.exec(
      query,
    );
  // Split at a recognized verb, not the first space in a multiword subject.
  let who = fact?.[1];
  if (target) {
    const words = query.replace(/^[a-z]+ /, '').split(' ');
    for (let cut = 1; cut < words.length; cut++)
      if (
        operation.test(
          words
            .slice(cut)
            .join(' ')
            .replace(/^still /, ''),
        )
      ) {
        who = words.slice(0, cut).join(' ');
        break;
      }
  }
  if (!who) return;
  const node = resolve(ctx, who);
  if (!node) return;
  if (!changes) return 'is ' + node + ' online?';
  const readings = states(ctx, changes);
  if (readings) return 'would ' + node + ' work if ' + render(readings) + '?';
  return;
}
function inspect(book: Mechanism, line: string): string | false | undefined {
  if (typeof line !== 'string' || !cleanLine(line) || sensitive.test(line)) return;
  const text = asLine(line);
  if (!text || /[;:?!."']/u.test(text) || unsupported.test(text) || instruction.test(text)) return;
  const ctx: Resolution = {
    names: new Set(book.rows.flatMap(([effect, , inputs]) => [effect, ...inputs])),
    ambiguous: false,
  };
  const asking = /^(?:what|why|how|where|when|could|can|does|did|would|will|is|was|are|if|do)\b/.test(text);
  let result: Reading;
  if (asking) result = question(ctx, text);
  else if (!line.includes('?')) {
    const updated = /^(?:actually|correction|update|now)[, ]+/.test(text);
    const claim = text.replace(/^(?:actually|correction|update|now)[, ]+/, '');
    if (
      /\b(?:if|would|unless|when)\b/.test(claim) &&
      !/(?:exactly when|if and only if|only if|only when|only (?:works|runs|opens|functions|operates) (?:if|when)|precisely when)/.test(
        claim,
      )
    )
      return;
    result = requirement(ctx, claim);
    if (!result) {
      const reading = states(ctx, claim);
      if (reading) result = render(reading);
    }
    if (result && (updated || /\b(?:now|went|came|became|just|back online|back up|back on)\b/.test(claim)))
      result = 'actually, ' + result;
  }
  if (ctx.ambiguous) return false;
  if (!result) {
    if (
      !asking &&
      /\b(?:need|needs|require|requires|depends on|depend on|relies on|rely on)\b.*\b(?:to|for)\b/.test(text) &&
      parse(line, 0)?.kind === 'edit'
    )
      return false;
    return;
  }
  if (!cleanLine(result) || result.replace(/\?$/, '') === text) return;
  const original = parse(line, 0);
  // A paraphrase must preserve explicit updates like "back online".
  if (original?.kind === 'edit' && original.remove) return;
  if (original?.kind === 'edit' && original.replace && !result.startsWith('actually, ')) result = 'actually, ' + result;
  const canonical = parse(result, 0);
  if (!canonical || canonical.kind !== (asking ? 'ask' : 'edit')) return;
  if (JSON.stringify(canonical) === JSON.stringify(original)) return;
  return result;
}

// Ambiguity is separate from no match, so a caller can ask for clarification
// rather than passing an ambiguous short name back to the basic grammar.
export function naturalForm(book: Mechanism, line: string): string | undefined {
  const result = inspect(book, line);
  return result || undefined;
}
export function ambiguousForm(book: Mechanism, line: string) {
  return inspect(book, line) === false;
}
