import { type BaseBook, unique, list, mentions, cap, trim, token } from './schema.ts';
import { type Graph, type Reading, graph, labels, cutSets, family, clause, align, named } from './structureGraph.ts';
export type Analogy = { mode: 'map' | 'example' | 'risk' | 'fix'; roots: string[]; day: number; turn: number };
export const analogy = (): Analogy => ({ mode: 'map', roots: [], day: 0, turn: 0 });
export function validAnalogy(value: unknown): value is Analogy {
  const x = value as Analogy;
  return (
    !!x &&
    Object.keys(x).length === 4 &&
    ['map', 'example', 'risk', 'fix'].includes(x.mode) &&
    Number.isSafeInteger(x.day) &&
    x.day >= 0 &&
    Number.isSafeInteger(x.turn) &&
    x.turn >= 0 &&
    Array.isArray(x.roots) &&
    x.roots.length <= 4 &&
    x.roots.every(token)
  );
}
const single = (reading: Reading) => reading.cuts.filter((set) => set.length === 1).map((set) => set[0]!);
const rootNodes = (graphMap: Graph) => {
  const down = new Set([...graphMap.values()].flatMap((links) => links.flatMap((row) => row.children)));
  return [...graphMap.keys()].filter((n) => !down.has(n));
};
function compare(graphMap: Graph, first: string, second: string) {
  const a = graphMap.get(first)!,
    b = graphMap.get(second)!;
  const x = family(a),
    y = family(b);
  const left = named(a[0]!.children[0]!),
    right = named(b[0]!.children[0]!);
  if (x === 'need' && y === x)
    return (
      'Take away ' +
      left +
      ' and you lose ' +
      named(first) +
      '. Same goes for ' +
      right +
      ' and ' +
      named(second) +
      '. Each has a single point of failure.'
    );
  if (x === 'cause' && y === x)
    return (
      left +
      ' triggers ' +
      named(first) +
      ', just as ' +
      right +
      ' triggers ' +
      named(second) +
      '. Each is a possible explanation, even if there are others.'
    );
  if (x === 'block' && y === x)
    return (
      left +
      ' blocks ' +
      named(first) +
      ' the way ' +
      right +
      ' blocks ' +
      named(second) +
      '. Removing a blocker makes room for something to happen. It doesn’t make it happen.'
    );
  if (x === 'alternatives' && y === x)
    return (
      'Both have alternatives. ' +
      cap(clause(graphMap, first)) +
      '. ' +
      cap(clause(graphMap, second)) +
      '. Do those alternatives depend on anything in common?'
    );
  if (x === 'joint' && y === x)
    return (
      'Each needs every listed part. ' +
      cap(clause(graphMap, first)) +
      '. ' +
      cap(clause(graphMap, second)) +
      '. Losing one is enough.'
    );
  return cap(clause(graphMap, first)) + '. ' + cap(clause(graphMap, second)) + '.';
}
function mapping(graphMap: Graph, left: string, right: string, probe?: string) {
  const { solutions, exhausted } = align(graphMap, left, right);
  if (exhausted) return 'Too many possible pairings to pin down. Which two parts should I start with?';
  if (!solutions.length) {
    const x = family(graphMap.get(left)!),
      y = family(graphMap.get(right)!);
    if (x !== y)
      return 'The comparison breaks here. ' + cap(clause(graphMap, left)) + '. ' + cap(clause(graphMap, right)) + '.';
    return (
      'The first step looks similar, but the chains underneath differ. ' +
      cap(clause(graphMap, left)) +
      '. ' +
      cap(clause(graphMap, right)) +
      '.'
    );
  }
  const pairs = solutions[0]!;
  if (probe) {
    const options = unique(
      solutions.flatMap((sol) =>
        sol.has(probe) ? [sol.get(probe)!] : [...sol].filter(([, valueName]) => valueName === probe).map(([k]) => k),
      ),
    );
    if (options.length === 1)
      return (
        cap(named(options[0]!)) +
        ' plays the same role as ' +
        named(probe) +
        '. ' +
        cap(clause(graphMap, left)) +
        '. ' +
        cap(clause(graphMap, right)) +
        '.'
      );
    if (options.length > 1)
      return 'It could be ' + list(options, 'or') + '. The roles are interchangeable with what you told me.';
    return 'I can’t place ' + probe + ' in either chain. What does it connect to?';
  }
  if (solutions.length > 1)
    return (
      'The same pattern works both ways. ' +
      cap(clause(graphMap, left)) +
      '. ' +
      cap(clause(graphMap, right)) +
      '. There’s more than one way to pair the parts.'
    );
  const map = [...pairs].slice(1, 4).map(([a, b]) => named(a) + ' maps to ' + named(b));
  return (
    'The links line up. ' + cap(list(map)) + '. That tells me how the parts relate. I’d still check which ones work.'
  );
}
function trace(graphMap: Graph, root: string, part: string) {
  const todo = [[root]],
    seen = new Set<string>();
  while (todo.length) {
    const path = todo.shift()!,
      key = path.at(-1)!;
    if (part === key) return path;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const child of graphMap.get(key) ?? [])
      if (child.relation === 'need') for (const term of child.children) todo.push([...path, term]);
  }
  return [];
}
function explainCut(graphMap: Graph, root: string, part: string) {
  const path = trace(graphMap, root, part);
  const row = (graphMap.get(root) ?? []).find(
    (link) => link.children.length > 1 && link.children.every((k) => k === part || trace(graphMap, k, part).length),
  );
  if (row)
    return (
      'You can switch between ' +
      list(row.children.map(named)) +
      ', but every route runs through ' +
      named(part) +
      '. Lose that and ' +
      named(root) +
      ' is stuck.'
    );
  if (path.length > 2)
    return (
      cap(named(root)) +
      ' relies on ' +
      named(path[1]!) +
      ', which in turn relies on ' +
      named(part) +
      '. That’s how losing ' +
      named(part) +
      ' reaches ' +
      named(root) +
      '.'
    );
  return cap(named(root)) + ' needs ' + named(part) + '. I know of no other route around it.';
}
function separate(graphMap: Graph, root: string, part: string) {
  // Add a symbolic independent alternative only on a copy. Derive the cuts
  // again so an alternative on one link cannot hide another weak link.
  const isolated: Graph = new Map();
  for (const [key, links] of graphMap)
    isolated.set(
      key,
      links.map((row) =>
        row.relation === 'need' && row.children.includes(part)
          ? { ...row, children: [...row.children, '#independent'] }
          : row,
      ),
    );
  const after = cutSets(isolated, root);
  if (!after.complete) return 'I’d test a separate route around ' + named(part) + ' before counting on it.';
  const remaining = single(after);
  if (remaining.length)
    return (
      'A separate backup for ' +
      named(part) +
      ' helps, but losing ' +
      named(remaining[0]!) +
      ' alone can still stop ' +
      named(root) +
      '. We need to cover that too.'
    );
  return (
    'I’d add an independent backup for ' +
    named(part) +
    '. On paper that gets rid of the last single point of failure for ' +
    named(root) +
    '. Test it with ' +
    named(part) +
    ' offline.'
  );
}
function example(graphMap: Graph, first: string, pilot: number, turn: number) {
  const edges = graphMap.get(first)!,
    form = family(edges);
  const source = edges[0]!.children[0]!;
  if (form === 'cause')
    return (
      'Think of a bell waking a sleeper. ' +
      cap(named(source)) +
      ' is the bell here. Finding the sleeper awake wouldn’t prove you rang it.'
    );
  if (form === 'block')
    return (
      'Think of a locked gate. ' +
      cap(named(source)) +
      ' is the lock. Unlocking a gate doesn’t force anyone to walk through it.'
    );
  if (form === 'joint')
    return (
      'Think of a duet. Both singers have to show up. That’s how ' +
      list(edges.map((row) => named(row.children[0]!))) +
      ' fit together for ' +
      named(first) +
      '.'
    );
  const read = cutSets(graphMap, first);
  if (!read.complete) return 'That one is tangled. Give me two links you want to keep in the comparison.';
  if (form === 'alternatives') {
    const shared = single(read)[0];
    return shared
      ? 'Two roads meet at the same bridge. If it goes, neither road gets you home. ' +
          cap(named(shared)) +
          ' is that bridge for ' +
          named(first) +
          '.'
      : 'Imagine two ferries on different rivers. Lose one and there’s another way home. I’d check whether they share a crew.';
  }
  if (form !== 'need')
    return (
      cap(clause(graphMap, first)) + '. I can compare individual links. I can’t fit all of those into one example.'
    );
  const [job, tool] = [
    ['a dive', 'an air tank'],
    ['a performance', 'a stage'],
    ['a crossing', 'a bridge'],
    ['a broadcast', 'an antenna'],
    ['a night landing', 'a runway light'],
  ][(pilot + turn) % 5]!;
  return (
    'Picture ' +
    job +
    ' that depends on ' +
    tool +
    '. ' +
    cap(named(source)) +
    ' plays that part for ' +
    named(first) +
    '. Lose the one thing you need and the whole thing stops.'
  );
}
export function structural(book: BaseBook, state: Analogy, day: number, input: string) {
  const query = trim(input).replace(
    /^(?:(?:hey|so|okay|and|wait|hmm|well|now|then|but|ok|honestly|look|alright)[, ]+)+/,
    '',
  );
  if (!book.mechanisms?.rows.length) return;
  const prior = day >= state.day && day - state.day <= 2 && book.turns - state.turn <= 3 && state.roots.length;
  const graphMap = graph(book);
  if (!graphMap.size) return;
  const namedParts = mentions(query, labels(graphMap)),
    roots = namedParts.filter((n) => graphMap.has(n));
  const resemble =
    /\b(?:similar|alike|like each other|analog\w*|compare|remind you of|common|same (?:idea|problem|pattern|risk|way|role|weakness|flaw|setup|thing|structure)|different|difference|parallels?|how are .* related|similarities|what connects|generalize|generalise|pattern|takeaway|lesson|what do (?:they|these|those|both|all) share|what do you notice|what stands out|anything in common|what can we learn|what ties .*together|whats the link)\b/.test(
      query,
    );
  const risk =
    /\b(?:weak(?:est)? (?:point|link|spot)s?|weakness(?:es)?|vulnerab\w+|points? of failure|fragile|redundan\w*|bottleneck|critical (?:parts?|components?|links?)|dependency cut|least .*fail|at once|take .* down|could bring .* down|shared (?:risk|dependency)|what (?:would|could|can) (?:break|disable|knock out)|what if .*fails? too|achilles heel|single failure|do .*have a backup|backups? (?:really |actually )?independent|minimum .*fail|one thing .*fail|what can go wrong)\b/.test(
      query,
    );
  const role =
    /\b(?:equivalent|counterpart|maps? to|matches|which part|pair (?:them|the)|correspond\w*|same role|plays? the (?:role|part)|translate|stands in for|map (?:it|them|the)|match (?:the|them)|fills? (?:the|its) role|what would .* be in (?:the|a)|what is .* like in)\b/.test(
      query,
    ) ||
    (!!prior && namedParts.length > 0 && /^(?:(?:what|how) about |where does |which one is )/.test(query));
  const fix =
    /\b(?:fix (?:it|both|them|that|this)|design (?:a |the )?backup|how .*protect|how .*safer|make .*safer|what would you (?:change|do)|prevent (?:this|that)|how .*improve|how .*fix|what .*backup|solution|avoid (?:that|this)|how .*solve|how .*apply|apply (?:it|that|this)|how .*prevent .*failure|what .*instead|how .*more reliable)\b/.test(
      query,
    );
  const demo =
    /\b(?:give me (?:an?|another|a different) (?:analogy|example)|what(?:'s| is) (?:an?|another) (?:analogy|example)|explain .*(?:simply|like i)|a real world example|another one|use a metaphor)\b/.test(
      query,
    );
  const why =
    !!prior &&
    /^(?:why|why is that|how so|explain|how come|which ones?|what do you mean|tell me more|prove it|how do you know|what's the catch|where does (?:it|that|the analogy) (?:break|fail)|why would that (?:work|help)|what makes you say that|walk me through it|show me how)$/.test(
      query,
    );
  if (!(risk || resemble || role || why || fix || demo)) return;
  if (!roots.length && !prior && book.domain !== 'mechanism' && !namedParts.length) return;
  if (
    !prior &&
    !namedParts.length &&
    /^(?:what (?:would|could|will) (?:you|we|i) do (?:if|about|with)|imagine |suppose |i )/.test(query)
  )
    return;
  if (
    !roots.length &&
    !prior &&
    !risk &&
    !role &&
    !demo &&
    !/\b(?:they|these|those|both|them|pattern|systems|vulnerab\w+|single point|notice|stands out|all of (?:them|this))\b/.test(
      query,
    )
  )
    return;
  if ((resemble || role) && !roots.length && book.domain === 'concept' && !prior) return;
  const top = rootNodes(graphMap);
  let focus = roots.length ? roots : prior ? state.roots.filter((name) => graphMap.has(name)) : top;
  if (
    role &&
    prior &&
    state.roots.length > 1 &&
    roots.every((x) => state.roots.includes(x) || state.roots.some((y) => trace(graphMap, y, x).length))
  )
    focus = state.roots.filter((name) => graphMap.has(name));
  if (role && focus.length < 2 && top.length === 2) focus = top;
  if ((role || resemble) && focus.length >= 2 && namedParts.length) {
    const related = focus.filter((node) => namedParts.some((term) => trace(graphMap, node, term).length));
    if (related.length === 2) focus = related;
  }
  if (!focus.length && book.mechanisms.focus && graphMap.has(book.mechanisms.focus)) focus = [book.mechanisms.focus];
  if (!focus.length) return;
  if ((!roots.length && !prior && focus.length > 3 && /\b(?:they|both|these|those)\b/.test(query)) || focus.length > 4)
    return { kind: 'clarify', text: 'I have several systems in my notes. Which ones are you comparing?' };
  focus = focus.slice(0, 4);
  const [first, second] = focus as [string, string | undefined];
  const say = (reply: string, mode: Analogy['mode'] = 'map') => {
    state.roots = focus;
    state.mode = mode;
    state.day = day;
    state.turn = book.turns;
    const text =
      reply.length <= 230
        ? reply
        : (reply.match(/^.{1,218}[.!?](?= |$)/)?.[0] ??
          'There are several links here. Ask me to compare two parts at a time.');
    return { text: cap(text), kind: 'analogy', subject: first };
  };
  if (demo) return say(example(graphMap, first, book.pilot, book.turns), 'example');
  if (second && (role || (why && state.mode === 'map')) && !risk)
    return say(mapping(graphMap, first, second, role ? namedParts.find((n) => !focus.includes(n)) : undefined));
  const readings = focus.map((name) => cutSets(graphMap, name));
  const clean = readings.every((x) => x.complete);
  const critical = clean
    ? single(readings[0]!).filter((part) => readings.every((row) => single(row).includes(part)))
    : [];
  if ((risk || fix) && !clean)
    return say(
      'I can’t prove a single point of failure here. The chain loops, or runs beyond what I can trace. It may mix causes with requirements.',
    );
  if (why && state.mode === 'fix')
    return say(
      'If the backup depends on the failed part, it fails too. I’d cut that connection in a trial and see if ' +
        named(first) +
        ' still works.',
      'risk',
    );
  if (why && state.mode === 'risk' && critical.length) {
    const part = critical[0]!;
    const paths = graphMap
      .get(first)!
      .flatMap((row) => row.children)
      .map((child) => trace(graphMap, child, part))
      .filter((route) => route.length > 1);
    if (paths.length >= 2)
      return say(
        'Trace the paths backwards. ' +
          paths
            .slice(0, 3)
            .map((path) => cap(named(path[0]!)) + ' depends on ' + list(path.slice(1).map(named), 'then') + '.')
            .join(' ') +
          ' That last part is shared.',
        'risk',
      );
    return say(explainCut(graphMap, first, part), 'risk');
  }
  if (why && state.mode === 'risk' && second)
    return say(
      readings
        .slice(0, 3)
        .map((row) => cap(clause(graphMap, row.root)) + '.')
        .join(' ') + ' Check what happens if each required input is lost.',
      'risk',
    );
  if (fix) {
    if (critical.length && !second) return say(separate(graphMap, first, critical[0]!), 'fix');
    if (critical.length)
      return say(
        'I’d add a second route around ' +
          named(critical[0]!) +
          '. Then I’d test it with ' +
          named(critical[0]!) +
          ' off. A spare that needs the same part won’t help.',
        'fix',
      );
    if (readings.every((x) => single(x).length))
      return say(
        'Give each system a second path. I’d start with ' +
          list(unique(readings.map((x) => named(single(x)[0]!)))) +
          '. Test each path with the original offline.',
        'fix',
      );
    return say(
      'I’d test the alternatives separately and check for a dependency they share. I can’t pick a single weak link from these reports.',
      'fix',
    );
  }
  if (critical.length && second)
    return say(
      'They all rely on ' +
        list(critical.map(named)) +
        '. Losing ' +
        named(critical[0]!) +
        ' would cut off ' +
        list(focus.map(named)) +
        ', even through the alternatives you described.',
      'risk',
    );
  if (risk && clean) {
    if (second && readings.every((x) => single(x).length))
      return say(
        'Same weakness, different parts. ' +
          readings.map((x) => cap(named(x.root)) + ' can fail without ' + named(single(x)[0]!)).join('. ') +
          '.',
        'risk',
      );
    if (second)
      return say(
        'I don’t see one shared point of failure. ' +
          readings
            .slice(0, 2)
            .map(
              (x) => cap(named(x.root)) + (single(x).length ? ' needs ' + named(single(x)[0]!) : ' has alternatives'),
            )
            .join('. ') +
          '.',
        'risk',
      );
    if (critical.length === 1)
      return say(
        cap(named(critical[0]!)) + ' is a single point of failure. ' + explainCut(graphMap, first, critical[0]!),
        'risk',
      );
    if (critical.length)
      return say(
        'For ' +
          named(first) +
          ', losing any one of these is enough. ' +
          cap(list(critical.map(named), 'or')) +
          '. I’m assuming those requirements hold.',
        'risk',
      );
    const cut = readings[0]!.cuts[0];
    if (cut)
      return say(
        'No single loss cuts off ' +
          named(first) +
          ' in the recorded routes. One minimal failure would be losing ' +
          list(cut.map(named)) +
          ' together.',
        'risk',
      );
  }
  if (!second) {
    if (why) return say(cap(clause(graphMap, first)) + '. Each requirement needs at least one working route.');
    const other = top.find((x) => x !== first && align(graphMap, first, x).solutions.length);
    if (!other) return say('I know that ' + clause(graphMap, first) + '. Give me one more system to compare it with.');
    focus = [first, other];
    return say(compare(graphMap, first, other));
  }
  if (focus.length > 2 && readings.every((x) => x.complete && single(x).length))
    return say(
      'They all have a single point of failure. ' +
        readings.map((x) => cap(named(x.root)) + ' depends on ' + named(single(x)[0]!)).join('. ') +
        '. A separate backup would help.',
      'risk',
    );
  if (
    family(graphMap.get(first)!) !== family(graphMap.get(second)!) ||
    /\b(?:difference|differ|different|breaks?)\b/.test(query)
  )
    return say(mapping(graphMap, first, second));
  return say(compare(graphMap, first, second));
}
