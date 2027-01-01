// This runs before compound-turn splitting. Every part of a hypothetical is
// interpreted in isolation from ordinary learning, including failed clauses.
import type { Notebook, Thought } from '../commandOpen.ts';
import { assess, isPilot, isDay } from '../commandMechanismGraph.ts';
import { parse } from '../commandMechanismLanguage.ts';
import { naturalForm } from '../commandMechanismForms.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { cap, trim, list } from './schema.ts';
import { article } from '../commandConceptGrammar.ts';
import { named } from '../commandMechanism.ts';
import {
  model,
  change,
  stepFocus,
  describe,
  describePin,
  proposal,
  validImagination,
  safe,
  type Imagination,
  type Step,
  type Model,
} from './imagine14Model.ts';
import { answer, compare, explain, graphQuestion, nextFocus, unsure } from './imagine14Answers.ts';
export { validImagination, type Imagination } from './imagine14Model.ts';

const beginning =
  /^(?:(?:can|could|would) (?:we|you) |let's |let us )?(imagine|simulate|suppose|assume|assuming|picture this|let's say|run a simulation (?:where|in which)|what if|what happens if|what would happen if|what changes if|what breaks if|hypothetically(?: what if)?|if)[, :]+(?:that )?/;
const forward =
  /^(?:and then|then|next|after that|afterwards|now|and also|also|in (?:this|that|the) (?:scenario|version|case|simulation|branch|world)|keep going and)[ ,:]+/;
const compareLine =
  /^(?:compare (?:them|both|those|the two|the (?:two )?(?:branches|versions|outcomes|scenarios)|(?:it |this |that )?(?:with|to) (?:reality|the original))|how (?:do|would) (?:they|those|these|the two) (?:compare|differ)|what(?:'s| is) (?:the difference|different)|what changed|what changes)$/;
const quit =
  /^(?:back to reality|(?:go |let's go )?back to (?:the )?(?:real world|real story|reality|actual facts)|(?:stop|quit) (?:imagining|pretending|simulating)|(?:forget|drop|discard|clear|cancel|end|exit|stop) (?:all |the |this |that |our )?(?:scenario|simulation|what[ -]if|hypothetical|assumptions|imagined (?:world|version)|branches|alternatives|thought experiment)s?)$/;
const base =
  /^(?:in (?:reality|real life|the original|the real world)|back (?:in|to) reality|outside (?:the |this |that )?(?:scenario|simulation|hypothetical)|without (?:the |our |these |those )?assumptions)[, :]+/;
const why =
  /^(?:why|explain|why not|how come|how so|explain (?:that|it|your reasoning)|why (?:is|was) that|how (?:do you know|did you (?:get|figure) that)|walk me through (?:that|it)|what led to that|what caused that|why would that happen)$/;
const following =
  /^(?:where would|what would|what could|what if|who would|how would|how could|why would|would |could |what about |how about |then what|what happens next|what happens now|what else would|what next|what now|what would happen|what happens if)/;
const suggest =
  /^(?:what (?:should|could|can|would) (?:we|i|you) (?:change|try|do)(?: instead| to fix it| next)?|(?:suggest|find|give me) (?:a |another )?(?:fix|solution|change|alternative)|how (?:could|can|would) (?:we|i|you) (?:fix|change|prevent) (?:it|that|this))$/;
const trial =
  /^(?:ok |okay |let's )?(?:try|test|simulate|run) (?:it|that|the fix|your (?:idea|suggestion|fix)|that change)(?: out)?$/;
const recap =
  /^(?:what (?:did|are|have) we (?:assume|assuming|assumed|imagined|change|changed)|what(?:'s| is) (?:the scenario|imagined|made up|hypothetical)|list (?:our |the )?assumptions|remind me of (?:the |our )?scenario)$/;
const rewind =
  /^(?:undo (?:that|it|the last (?:step|move|change))|rewind|go back (?:one|a) step|what about before (?:that|the last (?:step|change)))$/;
const swap = /^(?:switch to|go back to|show me|try) (?:the )?(?:other|previous|first) (?:one|branch|scenario|version)$/;
const alternative =
  /^(?:alternatively|instead|or what if|another (?:version|branch)|try this instead|in (?:another|the other) (?:version|branch|scenario))[, :]+/;
const question =
  /^(?:what|when|how|where|who|why|would|could|will|is|are|does|did|do|can|which|should|explain|compare)\b/;
const summary =
  /^(?:what (?:happens|happens next|happens now|changes|would happen|would change|breaks|fails|now|next)|then what|and then)$/;
function reply(text: string): Thought {
  return { kind: 'simulation', text: safe(text) ? text : 'I can’t cover that in one reply. Ask about one outcome.' };
}
const stalled = () => reply('I can’t trace that scenario. Give me one clear change and the outcome to check.');
function describeBranch(steps: Step[]) {
  const parts = steps.map(describe);
  const text = parts.join(', then ');
  return text.length <= 185 ? text : 'the last two changes were ' + parts.slice(-2).join(', then ');
}
function sequence(text: string) {
  // Split the question only once. An embedded “would” in “where would”
  // belongs to the question, and “can” can itself introduce an assumption.
  const tail =
    /(?:[,.;!?] +(?:then )?| (?:and then|then) )((?:where|would|who|what|how|could|will|why|can|is|does|did|which|compare|explain)\b.+)$/.exec(
      text,
    ) ?? / ((?:where|would|who|what|how|will|why|which)\b.+)$/.exec(text);
  const changes = tail ? text.slice(0, tail.index) : text;
  const parts = changes.split(
    /(?:[,;.]? (?:and then|then|after that|next|finally) |[.;!?] +|, +(?=then |and |(?:the )?\w+ (?:is|was|fails|comes|goes|works|stops)))/,
  );
  if (tail) parts.push(tail[1]!);
  return parts.map((part) => part.replace(/^and /, '').trim()).filter(Boolean);
}
function resolve(view: Model, state: Imagination, query: string, latest?: Step) {
  const { focus, steps } = state;
  if (why.test(query))
    return (
      'In this scenario, ' +
      explain(view, steps, focus).replace(/^./, (letter) => (letter === 'I' ? letter : letter.toLowerCase()))
    );
  if (recap.test(query)) return 'We assumed ' + describeBranch(steps) + '.';
  const request = graphQuestion(view, query, focus);
  if (request?.ask === 'restore' || request?.ask === 'prevent' || suggest.test(query)) {
    if (!request && focus[0] !== 'status') return 'Which outcome should I test?';
    const target = request?.node ?? focus[1];
    const want = request?.ask !== 'prevent' && !query.includes('prevent');
    state.focus = ['status', target, ''];
    if (assess(view.graph, view.pins).get(target) === (want ? 'yes' : 'no'))
      return 'That already follows in this version. ' + answer(view, state.focus).text;
    const plan = proposal(view, target, want);
    if (!plan) return 'I can’t find a change to the known inputs that would establish that for ' + named(target) + '.';
    state.proposal = plan;
    return (
      'I tested ' +
      list(plan.map(describePin)) +
      '. That would leave ' +
      named(target) +
      (want ? ' on' : ' off') +
      '. Want to try that version?'
    );
  }
  const result = answer(view, focus, summary.test(query) ? '' : query);
  state.focus = result.focus;
  if (result.text === unsure && latest && !query)
    return 'We assumed ' + describe(latest) + '. What outcome should I check?';
  return 'Here’s how I see it playing out. ' + result.text;
}

export function imagine14(book: Notebook, id: number, day: number, line: string): Thought | undefined {
  if (
    !isPilot(id) ||
    !isDay(day) ||
    day < book.day ||
    (book.pilot !== -1 && book.pilot !== id) ||
    typeof line !== 'string' ||
    !cleanLine(line)
  )
    return;
  const current = book.imagination;
  if (current && !validImagination(current, day)) return;
  let previous = current && day - current.day <= 2 ? current : undefined;
  const raw = trim(line).replace(/^(?:(?:okay|ok|hey|wait|well|so|but|alright|please)[, ]+)+/, '');
  const graph = book.mechanisms;
  // A quoted language lesson or a request to interpret one changes domains,
  // even when it starts with a conditional or "how would".
  if (
    /^(?:if (?:i (?:say|ask you to|tell you to)|we say)|how (?:can|would|do) (?:we|you|i) (?:say|translate|interpret|decode|read))\b/.test(
      raw,
    )
  )
    return;
  const drop = () => {
    delete book.imagination;
    if (graph) delete graph.pins;
  };
  // Adopt a recent one-shot scenario only on an explicit continuation.
  // Its initial reply and ordinary follow-ups still use the R10 engine.
  if (
    !previous &&
    graph &&
    day - graph.day <= 2 &&
    book.domain === 'mechanism' &&
    graph.pins &&
    graph.focus &&
    ((forward.test(raw) && !/^now /.test(raw)) ||
      alternative.test(raw) ||
      / instead$/.test(raw) ||
      compareLine.test(raw) ||
      base.test(raw) ||
      suggest.test(raw) ||
      quit.test(raw) ||
      rewind.test(raw) ||
      recap.test(raw))
  ) {
    previous = { day, steps: [['set', graph.pins]], focus: ['status', graph.focus, ''] };
  }
  if (previous && quit.test(raw)) {
    drop();
    return reply('I dropped the scenario. Your original reports are unchanged.');
  }
  const reality =
    previous && (base.test(raw) || (/\b(?:actually|really|in reality|for real)\b/.test(raw) && question.test(raw)));
  const join = previous && forward.test(raw) && !summary.test(raw);
  const other = previous && (alternative.test(raw) || / instead$/.test(raw)) && !suggest.test(raw);
  const clean = raw
    .replace(alternative, '')
    .replace(forward, '')
    .replace(/ instead$/, '');
  const heading = beginning.exec(clean);
  const reversed = heading ? undefined : /^((?:where|what|who|would|could|how|why|which) .+?) if (.+)$/.exec(clean);
  const control =
    previous &&
    (why.test(raw) ||
      compareLine.test(raw) ||
      recap.test(raw) ||
      rewind.test(raw) ||
      swap.test(raw) ||
      trial.test(raw) ||
      suggest.test(raw) ||
      following.test(raw) ||
      /^how (?:do|can) (?:we|i) (?:fix|restore|prevent|stop|keep|get|make) /.test(raw));
  if (!heading && !reversed && !join && !other && !reality && !control) return;
  // Leave roleplay, idioms, tool-use questions and R10/R11 single-clause
  // conditionals with their existing handlers.
  if (
    !previous &&
    (/^(?:if i say|imagine (?:having|owning|finding|you are|you're|a world|a story)|what if (?:we|you) (?:combine|mix))\b/.test(
      clean,
    ) ||
      (/^if /.test(clean) && !/\b(?:never|hadn't|had not|then|didn't|did not)\b|[.;] /.test(clean)))
  )
    return;
  if (
    !previous &&
    (graph || /^if /.test(clean)) &&
    !/^(?:imagine|simulate|suppose|assume|assuming)\b/.test(clean) &&
    !/[.;?!]/.test(clean)
  ) {
    const legacy = parse((graph && naturalForm(graph, line)) ?? line, day, graph?.focus);
    if ((legacy?.kind === 'ask' && legacy.pins) || (legacy?.kind === 'edit' && /^if /.test(clean))) return;
  }
  if (!safe(raw)) return reply('I won’t put that in a scenario. Try a nonpersonal example.');
  const build = (steps: Step[]) => model(book, id, day, steps);
  if (previous && reality) {
    const query = raw.replace(base, '').replace(/ (?:in reality|for real)$/, '');
    const result = answer(
      build([]),
      previous.focus,
      /^(?:what (?:really|actually) happened|what is (?:real|true))$/.test(query) ? '' : query,
    );
    return reply('Here’s what you actually told me. ' + result.text);
  }
  const branches = previous?.steps ?? [];
  const check = (state: Imagination, text: string) => {
    if (!validImagination(state, day) || JSON.stringify({ ...book, imagination: state }).length > 15960)
      return reply('That version is too large. Try fewer changes. Your reports are untouched.');
    if (!safe(text)) return reply('Please narrow that to one outcome.');
    // Once adopted, the old one-shot pins can no longer revive another
    // scenario or supersede the current branch after it has been dropped.
    if (graph) delete graph.pins;
    book.imagination = state;
    return reply(text);
  };
  if (previous && compareLine.test(raw)) {
    const original = /\b(?:reality|original)\b/.test(raw);
    const prior = original ? undefined : previous.prior;
    return reply(compare(build(branches), build(prior ?? []), previous.focus, !!prior));
  }
  if (previous && (swap.test(raw) || rewind.test(raw))) {
    const steps = swap.test(raw) ? previous.prior : branches.slice(0, -1);
    if (!steps) return reply('There’s only one version so far.');
    if (!steps.length) {
      drop();
      return reply('I undid the only change. ' + answer(build([]), previous.focus).text);
    }
    const state = { day, steps, prior: branches, focus: previous.focus };
    return check(state, resolve(build(steps), state, ''));
  }
  if (previous && trial.test(raw)) {
    if (!previous.proposal) return reply('I need a proposed change first. Which outcome are we trying to reach?');
    const steps: Step[] = [...branches, ['set', previous.proposal]];
    const state = { day, steps, prior: branches, focus: previous.focus };
    return check(state, resolve(build(steps), state, ''));
  }
  const direct = previous && !heading && !reversed && !other && (!join || question.test(clean));
  if (previous && direct) {
    const state: Imagination = {
      day,
      steps: branches,
      focus: previous.focus,
      ...(previous.prior && { prior: previous.prior }),
    };
    const prompt = join ? clean : raw;
    if (previous.proposal && (why.test(prompt) || recap.test(prompt) || summary.test(prompt)))
      state.proposal = previous.proposal;
    const text = resolve(build(branches), state, prompt);
    return check(state, text);
  }
  const body = reversed?.[2] ?? clean.slice(heading?.[0].length ?? 0);
  const parts = sequence(body);
  const query = reversed?.[1] ?? (question.test(parts.at(-1) ?? '') ? parts.pop()! : '');
  const extend = join || / (?:too|as well)$/.test(body);
  const steps = other ? branches.slice(0, -1) : extend ? branches.slice() : [];
  let focus = previous && (extend || other) ? previous.focus : undefined;
  let view = build(steps);
  let latest: Step | undefined;
  if (!parts.length || parts.length + steps.length > 8) return stalled();
  for (const part of parts) {
    latest = change(view, part, focus);
    if (!latest) {
      if (
        !previous &&
        parts.length === 1 &&
        !query &&
        !/^(?:simulate|assume|run a simulation|hypothetically)\b/.test(clean)
      )
        return;
      return stalled();
    }
    steps.push(latest);
    view = build(steps);
    const next = stepFocus(view, latest);
    focus = focus ? nextFocus(view, focus, next, latest) : next;
  }
  if (!focus) return stalled();
  const state: Imagination = { day, steps, focus, ...(previous && { prior: branches }) };
  const text = resolve(view, state, query, latest);
  // The model keeps a bare name. Say "a bird" or "the bird" again if the player did, and "Mara" as she is.
  const name = state.focus[1];
  const said = new RegExp('\\b(?:(the|an?|any|every|all) ' + name + '|' + name + 'e?s)\\b').exec(raw);
  return check(
    state,
    said
      ? text.replace('. ' + cap(name) + ' ', '. ' + (said[1] === 'the' ? 'The ' + name : cap(article(name))) + ' ')
      : text,
  );
}
