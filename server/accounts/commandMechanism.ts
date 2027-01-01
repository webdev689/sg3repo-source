// All notes here are private claims. Replies describe implications of those
// claims, never evidence about a mission, permissions, rewards or squad orders.
import { naturalForm, ambiguousForm } from './commandMechanismForms.ts';
import { inquiry, inquiryLine } from './commandMechanismInference.ts';
import { cleanLine } from '../../shared/chat.ts';
import { refusalForLine, foldedLine } from './chatWords.ts';
import { capital } from './commandConceptGrammar.ts';
import { ago } from './reasoning/schema.ts';
import {
  assess,
  connected,
  gap,
  proof,
  isDay,
  isPilot,
  remedy,
  report,
  rowKey,
  rule,
  validMechanism,
  type Mechanism,
  type Pin,
  type Row,
  type Answer,
} from './commandMechanismGraph.ts';
import { parse, type Turn } from './commandMechanismLanguage.ts';
export {
  assess,
  mechanism,
  proof,
  validMechanism,
  type Mechanism,
  type Pin,
  type Row,
  type Answer,
} from './commandMechanismGraph.ts';

type Ask = Extract<Turn, { kind: 'ask' }>;
type Edit = Extract<Turn, { kind: 'edit' }>;
const missing = 'I need the link between those first.';
const clarify = 'Give me one cause and one effect at a time.';
export const named = (word: string) =>
  word.length === 1
    ? word.toUpperCase()
    : /^(?:flooding|smoke|fuel|sunlight|rain|oxygen|air|evacuation|darkness|fire|heat|ice|wind|damage|fog|power|steam|noise|water|snow|dust|coolant|sand|light|electricity)$/.test(
          word,
        )
      ? word
      : 'the ' + word;
export const changed = (name: string, up: boolean) => named(name) + (up ? ' on' : ' off');
const list = (words: string[], join = 'and') =>
  words.length < 3 ? words.join(' ' + join + ' ') : words.slice(0, -1).join(', ') + ' ' + join + ' ' + words.at(-1)!;
const linked = (book: Mechanism, node: string) => book.rows.filter(([effect, kind]) => effect === node && rule(kind));
const names = (book: Mechanism) => new Set(book.rows.flatMap(([effect, , inputs]) => [effect, ...inputs]));
const events = (book: Mechanism, node: string) =>
  book.rows.some(([effect, kind]) => effect === node && (kind === 'cause' || kind === 'block'));
const checks = (book: Mechanism, node: string) =>
  book.rows.some(([effect, kind]) => effect === node && kind === 'need');

function sentence([effect, kind, inputs]: Row) {
  const cause = list(inputs.map(named));
  const thing = named(effect);
  switch (kind) {
    case 'up':
      return thing + ' is on';
    case 'down':
      return thing + ' is off';
    case 'need':
      return thing + ' needs ' + list(inputs.map(named), 'or');
    case 'cause':
      return cause + (inputs.length > 1 ? ' together trigger ' : ' triggers ') + thing;
    case 'block':
      return cause + (inputs.length > 1 ? ' together block ' : ' blocks ') + thing;
    case 'link':
      return thing + ' and ' + cause + ' were linked';
  }
}
function write(book: Mechanism, turn: Edit) {
  const { rows, replace, remove } = turn;
  const [node, kind] = rows[0]!;
  const keys = new Set(rows.map(rowKey));
  const same = (row: Row) => keys.has(rowKey(row));
  if (remove && !rows.every((row) => book.rows.some((existing) => rowKey(existing) === rowKey(row))))
    return 'I have no matching rule to strike.';
  const retained = book.rows.filter((row) => {
    if (same(row)) return false;
    if (!replace || remove) return true;
    return !rows.some(([effect, relation, inputs]) => {
      if (row[0] !== effect) return false;
      if (report(relation)) return report(row[1]);
      if (relation === 'need') return row[1] === 'need';
      return (
        (relation === 'cause' || relation === 'block') &&
        (row[1] === 'cause' || row[1] === 'block') &&
        row[2].length === inputs.length &&
        row[2].every((term) => inputs.includes(term))
      );
    });
  });
  // Evicting only one conjunct could silently enable a broken route.
  // Reject an overfull batch together and offer deliberate removal instead.
  if (!remove && retained.length + rows.length > 24)
    return 'My notes are full. Say “forget rules about” and name something.';
  book.rows = remove ? retained : [...rows, ...retained];
  book.focus = node;
  if (remove) return 'I struck that rule about ' + node + '.';
  if (kind === 'link') return 'I’ll keep the link. That alone doesn’t tell me what caused what.';
  if (assess(book).get(node) === 'conflict') return 'Your reports clash on ' + node + '. Which one should I correct?';
  const summary = sentence(rows[0]!);
  if (rows.length > 1)
    return rows.length === 2
      ? capital(summary) + '. ' + capital(sentence(rows[1]!)) + '.'
      : 'I noted ' + rows.length + ' links from your report.';
  if (replace) return 'I’ve updated my notes. ' + capital(summary) + '.';
  if (report(kind)) return 'I have your report that ' + summary + '.';
  return ['By your account, ', 'You said ', 'I heard you say '][book.pilot % 3]! + summary + '.';
}
const verdict = (book: Mechanism, node: string, value: Answer) => {
  if (value === 'unknown') return 'I can’t tell yet about ' + node;
  if (value === 'conflict') return 'The reports disagree on ' + node;
  if (events(book, node))
    return value === 'yes' ? capital(named(node)) + ' would follow' : capital(named(node)) + ' would be blocked';
  if (checks(book, node))
    return value === 'yes' ? capital(named(node)) + ' could run' : capital(named(node)) + ' would be offline';
  return capital(named(node)) + (value === 'yes' ? ' is on' : ' is off');
};
function evidence(book: Mechanism, node: string, pins: Pin[]) {
  const states = assess(book, pins);
  const result = states.get(node) ?? 'unknown';
  if (!states.has(node)) return 'I have no reports about ' + named(node) + '.';
  const diagnosis = gap(book, node, pins);
  if (result === 'unknown' || result === 'conflict') {
    if (diagnosis && states.get(diagnosis) === 'conflict')
      return 'Your reports disagree on ' + diagnosis + '. Which should I use?';
    if (diagnosis && !linked(book, diagnosis).length) return 'I can’t tell yet. Is ' + named(diagnosis) + ' active?';
    if (
      diagnosis &&
      connected(book, [diagnosis], true).some((parent) =>
        linked(book, parent).some((row) => row[2].includes(diagnosis)),
      )
    )
      return 'That chain loops back to ' + diagnosis + '. I need an independent reading.';
    return 'I lack enough evidence for ' + node + '. An absent trigger leaves other causes open.';
  }
  const trace = proof(book, node, pins);
  const row = trace.evidence.find(([effect, kind]) => effect === node && report(kind));
  if (row) return 'You reported ' + sentence(row) + ' ' + ago(book.day, row[3]) + '.';
  const rules = trace.evidence.filter(
    ([effect, kind]) => rule(kind) && (kind !== 'block' || states.get(effect) === 'no'),
  );
  const first = rules.find(([, kind]) => (result === 'yes' ? kind !== 'block' : kind !== 'cause'));
  if (!first) return 'That was an assumption in the question.';
  const detail = capital(sentence(first)) + '.';
  const related =
    rules.find(
      ([effect, , inputs]) =>
        first[2].includes(effect) &&
        (!trace.assumptions.length || inputs.some((name) => trace.assumptions.some(([pin]) => name === pin))),
    ) ?? rules.find(([effect]) => first[2].includes(effect));
  if (related) {
    if (related[1] === 'need') {
      const covered = related[2].find((input) => states.get(input) === 'yes');
      if (covered && result === 'yes')
        return detail + ' ' + capital(named(covered)) + ' would supply ' + named(related[0]) + '.';
      if (result === 'no' && related[2].every((input) => states.get(input) === 'no'))
        return detail + ' ' + capital(named(related[0])) + ' would lack ' + list(related[2].map(named), 'and') + '.';
    }
    return detail + ' ' + capital(sentence(related)) + '.';
  }
  const assumed = trace.assumptions[0];
  if (assumed) return detail + ' We assumed ' + list(trace.assumptions.map((pin) => changed(...pin))) + '.';
  const record = trace.evidence.find(([name, kind]) => report(kind) && first[2].includes(name));
  if (record) return detail + ' You reported ' + sentence(record) + '.';
  return 'Your rule says ' + sentence(first) + '.';
}
function response(book: Mechanism, node: string, pins: Pin[]) {
  const state = assess(book, pins).get(node) ?? 'unknown';
  if (state === 'unknown' || state === 'conflict') {
    const note = evidence(book, node, pins);
    return note.startsWith('I can’t tell yet') ? note.replace('yet', 'yet about ' + named(node)) : note;
  }
  const source = pins.length
    ? pins.length > 1
      ? 'Under those assumptions'
      : 'Under that assumption'
    : 'By your reports';
  return source + ', ' + verdict(book, node, state).replace(/^./, (start) => start.toLowerCase()) + '.';
}
function scenario(book: Mechanism, pins: Pin[]) {
  const roots = pins.map(([name]) => name);
  const targets = connected(book, roots).slice(roots.length);
  if (!targets.length) return 'I have no rule for what changes downstream of ' + roots[0] + '.';
  const base = assess(book),
    states = assess(book, pins);
  const first = targets.toReversed().find((name) => states.get(name) !== base.get(name)) ?? targets.at(-1)!;
  book.focus = first;
  const next = states.get(first)!;
  const effect = response(book, first, pins);
  if (next === 'unknown' || next === 'conflict') return effect;
  const alternative = targets.find(
    (name) => name !== first && next === states.get(name) && linked(book, name).length > 0,
  );
  if (alternative) return effect + ' ' + verdict(book, alternative, next) + '.';
  return effect;
}
function change(book: Mechanism, node: string, want: boolean) {
  const state = assess(book).get(node);
  if (!state) return missing;
  if (state === (want ? 'yes' : 'no')) return 'Your reports already suggest that. ' + verdict(book, node, state) + '.';
  const fix = remedy(book, node, want);
  if (!fix) return 'I can’t establish a fix for ' + node + ' from those reports.';
  return (
    'Try a scenario with ' +
    list(fix.map((pin) => changed(...pin))) +
    '. ' +
    verdict(book, node, want ? 'yes' : 'no') +
    '.'
  );
}
function share(book: Mechanism, node: string, other: string) {
  const left = connected(book, [node], true).slice(1);
  const right = connected(book, [other], true).slice(1);
  const common = left.filter((name) => right.includes(name));
  if (!common.length) return 'I have no shared dependency recorded for those two.';
  const cut = common.find((name) => {
    const failed = assess(book, [[name, false]]);
    const restored = assess(book, [[name, true]]);
    return [node, other].every((target) => failed.get(target) === 'no' && restored.get(target) === 'yes');
  });
  if (cut) return 'Both rely on ' + named(cut) + '. Without it, both would be blocked.';
  return 'Both have a link to ' + named(common[0]!) + '. I can’t conclude both would fail.';
}
function compare(book: Mechanism, node: string, other: string, block: boolean) {
  const loose = book.rows.some(
    ([effect, kind, inputs]) =>
      kind === 'link' && ((effect === node && inputs.includes(other)) || (effect === other && inputs.includes(node))),
  );
  if (!connected(book, [other]).slice(1).includes(node))
    return loose ? 'They were linked. That doesn’t prove either caused the other.' : missing;
  const high = assess(book, [[other, true]]).get(node),
    low = assess(book, [[other, false]]).get(node);
  const enabled = block ? 'no' : 'yes',
    off = block ? 'yes' : 'no';
  if (high === enabled && low === off)
    return 'By your rules, yes. Changing ' + other + ' alone would change ' + node + '.';
  if (high === off && low === enabled) return 'By your rules, it works the other way around.';
  const direct = linked(book, node).find(
    ([, kind, inputs]) => kind === (block ? 'block' : 'cause') && inputs.includes(other),
  );
  if (direct) return 'You said ' + sentence(direct) + '. I can’t isolate its effect here.';
  return 'There’s a path between them. I can’t show that ' + other + ' alone decides it.';
}
// Name a root only when changing it alone reverses the conclusion. Even then
// describe what the speaker's rules predict, never a confirmed field cause.
function rootCause(book: Mechanism, node: string, pins: Pin[]) {
  const trace = proof(book, node, pins);
  if (trace.answer === 'conflict' || trace.answer === 'unknown') return evidence(book, node, pins);
  const expected = trace.answer === 'yes' ? 'no' : 'yes';
  const inputs: Pin[] = trace.assumptions.slice();
  for (const [name, kind] of trace.evidence)
    if (report(kind) && name !== node && !linked(book, name).length) inputs.push([name, kind === 'up']);
  const reached = inputs.filter(([name, up]) => {
    if (name === node) return false;
    const changes: Pin[] = pins.filter(([other]) => other !== name);
    changes.push([name, !up]);
    return assess(book, changes).get(node) === expected;
  });
  if (reached.length) {
    const [name, up] = reached[0]!;
    const source = trace.assumptions.some(([pin]) => pin === name) ? 'We assumed ' : 'You reported ';
    const detail = 'Changing that alone would reverse the result for ' + named(node) + '.';
    return (
      source +
      changed(name, up) +
      '. ' +
      (reached.length > 1 ? 'That’s one of ' + reached.length + ' inputs that could change the outcome.' : detail)
    );
  }
  if (inputs.length) return 'I can trace a link to ' + named(inputs[0]![0]) + '. I can’t isolate a single cause.';
  return 'I have no independent evidence of a cause for ' + named(node) + '.';
}
function askAbout(book: Mechanism, request: Ask, pins: Pin[]) {
  const { ask, node, other } = request;
  switch (ask) {
    case 'failure':
      if (assess(book, pins).get(node) === 'yes')
        return 'Your current reports don’t establish a failure of ' + named(node) + '.';
      return rootCause(book, node, pins);
    case 'root':
      return rootCause(book, node, pins);
    case 'why':
      return evidence(book, node, pins);
    case 'status':
      return response(book, node, pins);
    case 'scenario':
      return scenario(book, pins);
    case 'restore':
      return change(book, node, true);
    case 'prevent':
      return change(book, node, false);
    case 'shared':
      return share(book, node, other!);
    case 'cause':
    case 'block':
      return compare(book, node, other!, ask === 'block');
    case 'source': {
      const row =
        proof(book, node, pins).evidence.find(([effect]) => effect === node) ??
        book.rows.find(([target, , inputs]) => node === target || inputs.includes(node));
      if (!row) return 'I have no report for ' + node + '.';
      return 'You told me ' + ago(book.day, row[3]) + '. ' + capital(sentence(row)) + '.';
    }
    case 'inputs':
    case 'possible':
    case 'effects':
    case 'output': {
      const matches = book.rows.filter(([effect, kind, inputs]) =>
        ask === 'inputs'
          ? kind === 'need' && effect === node
          : ask === 'possible'
            ? kind === 'cause' && effect === node
            : inputs.includes(node) && kind === (ask === 'output' ? 'cause' : 'need'),
      );
      if (!matches.length) return 'I have no such rule on file for ' + node + '.';
      const first = capital(sentence(matches[0]!)) + '.';
      if (matches.length === 1) return 'By your account, ' + sentence(matches[0]!) + '.';
      return (
        first +
        ' ' +
        (matches.length === 2
          ? capital(sentence(matches[1]!)) + '.'
          : 'I have ' + (matches.length - 1) + ' more links.')
      );
    }
  }
}
export function mechanismPrompt(state: Mechanism, id: number, day: number) {
  if (!isPilot(id) || !isDay(day) || state.pilot !== id || day < state.day || !state.focus || !validMechanism(state))
    return;
  const pins = day - state.day <= 2 ? state.pins : undefined;
  const values = assess(state, pins);
  const result = values.get(state.focus);
  if (!result || result === 'yes' || result === 'no') return;
  const needed = gap(state, state.focus, pins);
  if (!needed) return;
  if (values.get(needed) === 'conflict') return 'I have two readings for ' + needed + '. Which should I trust?';
  if (!linked(state, needed).length) return 'To check ' + named(state.focus) + ', is ' + named(needed) + ' active?';
  return;
}
const everyday =
  /\b(?:open|closed|dies|died|dead|gone|empty|full|lost|clear|present|absent|available|ready|moving|out|up|down|came|comes?|went|goes|gets?|got|became|stays?|stayed|remain(?:s|ed)?|happens?|happened|starts?|started|returns?|returned|stops?|stopped)\b/;
export function mechanismLine(line: string) {
  if (inquiryLine(line)) return true;
  const turn = parse(naturalForm({ pilot: -1, day: 0, rows: [] }, line) ?? line, 0);
  if (!turn || turn.kind === 'clarify') return false;
  if (turn.kind === 'ask' && turn.ask === 'source') return false;
  return true;
}

export function discuss(state: Mechanism, id: number, day: number, line: string): string | undefined {
  if (
    !isPilot(id) ||
    !isDay(day) ||
    !validMechanism(state) ||
    (state.pilot !== -1 && state.pilot !== id) ||
    day < state.day ||
    typeof line !== 'string' ||
    !cleanLine(line) ||
    refusalForLine(foldedLine(line))
  )
    return;
  const recent = day - state.day <= 2;
  const analysis = inquiry(state, line, recent);
  if (analysis) {
    if (!cleanLine(analysis) || refusalForLine(foldedLine(analysis))) return clarify;
    return analysis;
  }
  const phrasing = naturalForm(state, line);
  if (!phrasing && state.rows.length && ambiguousForm(state, line))
    return 'Several things could match. Give me the full name and one condition.';
  const turn = parse(phrasing ?? line, day, recent ? state.focus : undefined);
  if (!turn) return;
  if (turn.kind === 'clarify') return clarify;
  // A door is open and a pet has died without being a machine. Only a part of some rule is on or off for that.
  if (
    turn.kind === 'edit' &&
    everyday.test(line.toLowerCase()) &&
    !/\bboth\b/.test(line) &&
    turn.rows.every(
      ([node, kind]) =>
        report(kind) && !state.rows.some((known) => !report(known[1]) && [known[0], ...known[2]].includes(node)),
    )
  )
    return;
  const row: Mechanism = { pilot: id, day, rows: state.rows };
  let answer: string;
  if (turn.kind === 'edit') answer = write(row, turn);
  else if (turn.kind === 'forget') {
    // Forgetting one prerequisite cannot silently make the remaining ones sufficient.
    const incomplete = new Set(
      row.rows.filter(([, kind, inputs]) => kind === 'need' && inputs.includes(turn.node)).map(([name]) => name),
    );
    row.rows = row.rows.filter(
      ([effect, kind, inputs]) =>
        effect !== turn.node && !inputs.includes(turn.node) && !(kind === 'need' && incomplete.has(effect)),
    );
    answer = 'I cleared my links to ' + turn.node + '.';
  } else {
    if (turn.ask === 'source' && !names(state).has(turn.node)) return;
    const follow =
      /^(?:why|why not|how come|how so|why is that|explain|why would that happen|can you explain)[?.! ]*$/i.test(
        line.trim(),
      );
    const reuse =
      (turn.ask === 'why' && follow) ||
      turn.ask === 'source' ||
      (turn.ask === 'root' && !/ (?:of|for|with) /.test(line));
    let pins = turn.pins ?? (recent && reuse && state.focus === turn.node ? state.pins : undefined);
    if (pins && recent && turn.pins && state.pins && /(?: too| as well)[.!? ]*$/i.test(line)) {
      const combined = [
        ...state.pins.filter(([name]) => !turn.pins!.some(([newName]) => newName === name)),
        ...turn.pins,
      ];
      if (combined.length > 3) return 'I can only check three changes at once.';
      pins = combined;
    }
    row.focus = turn.node;
    if (pins) row.pins = pins;
    answer = askAbout(row, turn, pins ?? []);
  }
  if (!validMechanism(row) || !cleanLine(answer) || refusalForLine(foldedLine(answer))) return clarify;
  delete state.pins;
  delete state.focus;
  Object.assign(state, row);
  return answer;
}
