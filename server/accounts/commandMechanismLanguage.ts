import { asLine, correction } from './commandConceptGrammar.ts';
import { label, type Pin, type Row, type Relation } from './commandMechanismGraph.ts';

// Questions enter through their own grammar. An unrecognized hypothetical must
// never be learned as a claim, even when it contains a perfectly good clause.
export type Question =
  | 'why'
  | 'root'
  | 'failure'
  | 'status'
  | 'prevent'
  | 'restore'
  | 'source'
  | 'inputs'
  | 'effects'
  | 'possible'
  | 'output'
  | 'scenario'
  | 'shared'
  | 'cause'
  | 'block';
export type Turn =
  | { kind: 'ask'; ask: Question; node: string; other?: string; pins?: Pin[] }
  | { kind: 'edit'; rows: Row[]; replace: boolean; remove: boolean }
  | { kind: 'forget'; node: string }
  | { kind: 'clarify' };
const unclear: Turn = { kind: 'clarify' };
const terms =
  /\b(?:needs?|requires?|depends? on|rel(?:y|ies) on|triggers?|causes?|leads? to|prevents?|blocks?|stops?|correlates? with|is linked to|is caused by|is prevented by|happens? after|happened after)\b/;
const positive =
  /^(.+?) (?:(?:is|was|are|were|comes?|came|went|goes?|went back|comes? back|came back|became|stay|stays|gets?|got|remains?|remained|has come|has gone) (?:now |still |back )?(?:on|up|online|ready|available|active|enabled|running|present|open|working|connected|fixed|repaired|restored|powered|happening)|works?|returns?|starts?|started|happens?|happened|occurred|occurs?|fires?|activates?|runs?|comes? on|exists?)$/;
const negative =
  /^(.+?) (?:(?:is|are|was|were|stays?|goes?|went|comes?|became|remains?|got|gets?|has gone) (?:now |still )?(?:off|offline|down|out|dead|absent|blocked|broken|disabled|unavailable|lost|disconnected|inactive|closed|destroyed|damaged|gone|empty|not online|not present|not working|not active)|fails?|failed|breaks?|broke|stops?|stopped|stopped working|dies?|died|shuts? down|breaks? down|runs? out|goes? out|has failed|does not (?:work|happen|occur)|can not (?:run|work)|cuts? out)$/;

function noun(input: string, focus?: string) {
  const word = input.trim().replace(/^(?:a|an|the|some) /, '');
  if (/^(?:it|that|this|that one|one)$/.test(word)) return focus;
  return label(word) ? word : undefined;
}
function pieces(input: string, focus?: string) {
  const parts = input.replace(/^(?:both|either) /, '').split(/,\s*(?:and |or )?| (?:and|or) /);
  if (parts.length > 3) return;
  const names: string[] = [];
  for (const text of parts) {
    const node = noun(text, focus);
    if (!node || names.includes(node)) return;
    names.push(node);
  }
  return names;
}
function status(text: string, focus?: string): Pin | undefined {
  const bad = negative.exec(text);
  const match = bad ?? positive.exec(text);
  if (match) {
    const node = noun(match[1]!, focus);
    if (node) return [node, !bad];
  }
  return;
}
function alteration(value: string, focus?: string): Pin | undefined {
  const change =
    /^(?:(?:we|i|you) )?(lose|lost|remove|cut|disable|shut down|switch off|turn off|break|block|stop|activate|repair|restore|enable|turn on|switch on|use|have|add) (.+)$/.exec(
      value,
    );
  if (!change) return status(value, focus);
  const name = noun(change[2]!, focus);
  if (name) return [name, /^(?:activate|repair|restore|enable|turn on|switch on|use|have|add)$/.test(change[1]!)];
  return;
}
function conditions(text: string, focus?: string) {
  const agreed =
    /^(?:both )?(.+? and .+?) (?:both )?(fail|failed|go down|go offline|come online|are up|are down|are online|are offline|happen|occur)$/.exec(
      text,
    );
  if (agreed) {
    const names = pieces(agreed[1]!, focus);
    if (names)
      return names.map((name): Pin => [name, /^(?:come online|are up|are online|happen|occur)$/.test(agreed[2]!)]);
  }
  const pins: Pin[] = [];
  const parts = text.replace(/^(?:both|then) /, '').split(/,\s*(?:and )?| (?:and|but) /);
  if (parts.length > 3) return;
  for (const part of parts) {
    const pin = alteration(part, focus);
    if (!pin || pins.some(([term]) => term === pin[0])) return;
    pins.push(pin);
  }
  return pins;
}

function target(text: string, focus?: string, follow = false) {
  if (!follow && /^(?:what|how) about /.test(text)) return;
  const query =
    /^(?:why |how come )?(?:(?:would|could|did|can|will|does|do|should) (.+?) (?:still )?(?:work|be online|run|stay online|stay up|be available|happen|happen again|start|fail|go offline|stop|operate|go down|lose power|keep working|keep running|go out)|(?:is|was|are) (.+?) (?:still )?(?:up|down|working|running|online|offline|dead|active|available|blocked|ready|stuck|off|on)|what (?:happens|would happen|happened) to (.+)|how about (.+)|what about (.+))$/.exec(
      text,
    );
  if (query) return noun(query[1] ?? query[2] ?? query[3] ?? query[4] ?? query[5]!, focus);
  return;
}

const lead =
  /^(?:what if|what happens if|what happens when|what would happen if|what will happen if|what changes if|what breaks if|what fails if|what goes down if|imagine|suppose|assuming) /;
function scenario(text: string, focus?: string): Turn | undefined {
  let raw = text,
    query = '';
  if (lead.test(text)) raw = text.replace(lead, '');
  else if (/^if /.test(text)) {
    const match = /^if (.+?)(?:, | then | (?=what |would |can |could |will ))(?:then )?(.+)$/.exec(text);
    if (!match) return;
    raw = match[1]!;
    query = match[2]!;
  } else {
    const match = /^(.+?) (if|when|without|with) (.+)$/.exec(text);
    if (!match) return;
    query = match[1]!;
    const word = match[2]!;
    raw = match[3]! + (word === 'without' ? ' is offline' : word === 'with' ? ' is online' : '');
  }
  const pins = conditions(raw, focus);
  if (!pins) return;
  if (!query || /^(?:what (?:happens|changes|fails|breaks|goes down)|then what)$/.test(query)) {
    return { kind: 'ask', ask: 'scenario', node: pins[0]![0], pins };
  }
  const node = target(query, focus, true);
  if (node) return { kind: 'ask', ask: 'status', node, pins };
  return;
}
function question(text: string, focus?: string): Turn | undefined {
  const why =
    /^(?:what (?:is|was) (?:the )?root cause (?:of|for)|where did (?:the )?trouble start (?:on|with)|what caused) (.+?) (?:to fail|to stop|to go down|to go offline|failure|outage)$/.exec(
      text,
    ) ??
    /^(?:what (?:is|was) (?:the )?root cause (?:of|for)|what (?:knocked out|disabled|took down)|why did) (.+?)(?: fail| stop working| go offline| go down)?$/.exec(
      text,
    );
  if (why) {
    const node = noun(why[1]!, focus);
    if (node && (!text.startsWith('why did ') || / (?:fail|stop working|go offline|go down)$/.test(text)))
      return {
        kind: 'ask',
        ask: /(?: (?:fail|failure|outage|stop working|go offline|go down|to stop)$|^what (?:knocked out|disabled|took down))/.test(
          text,
        )
          ? 'failure'
          : 'root',
        node,
      };
  }
  if (
    focus &&
    /^(?:(?:what is |what was )?(?:the )?root cause|what caused (?:that|it)|where did (?:that|it) start|what failed first)$/.test(
      text,
    )
  )
    return { kind: 'ask', ask: 'root', node: focus };
  const whatIf = scenario(text, focus);
  if (whatIf) return whatIf;
  const query = target(text, focus);
  if (query) return { kind: 'ask', ask: /^(why|how come) /.test(text) ? 'why' : 'status', node: query };
  if (focus && /^(?:why|why is that|how come|how so|why not|explain|why would that happen|can you explain)$/.test(text))
    return { kind: 'ask', ask: 'why', node: focus };
  if (
    focus &&
    /^(?:who told you(?: that)?|how do you know|where did you hear that|what's your source|what is your source)$/.test(
      text,
    )
  )
    return { kind: 'ask', ask: 'source', node: focus };
  const typed: [RegExp, Question][] = [
    [
      /^(?:what (?:does|do|would|will) (.+?) (?:need|require|depend on|rely on)|what (?:powers|feeds|supports) (.+))$/,
      'inputs',
    ],
    [
      /^(?:what (?:else )?(?:relies on|depends on|needs|requires) (.+)|what (?:else )?(?:does|would|can) (.+?) (?:power|support|supply))$/,
      'effects',
    ],
    [
      /^(?:what (?:can |would |could )?(?:causes?|triggers?|caused|triggered|leads? to)|why (?:is there|was there|did we get)) (.+)$/,
      'possible',
    ],
    [/^what (?:does|can|would|will) (.+?) (?:cause|trigger|lead to)$/, 'output'],
    [
      /^how (?:do|can|could|would) (?:i|we|you) (?:prevent|avoid|stop) (.+?) (?:from |from going )?(?:failure|failing|going offline|shutting down|breaking|stopping|down)$/,
      'restore',
    ],
    [
      /^how (?:do|can|could|would) (?:i|we|you) (?:keep|get|bring) (.+?) (?:back )?(?:on|online|running|working|active|up)$/,
      'restore',
    ],
    [/^how (?:do|can|could|would) (?:i|we|you) (?:fix|restore|repair) (.+)$/, 'restore'],
    [
      /^(?:how (?:do|can|could|would) (?:i|we|you) (?:prevent|avoid|stop)|what (?:would |can |could )?(?:stop|prevent|block)s?) (.+)$/,
      'prevent',
    ],
    [/^(?:what did i (?:say|tell you) about|what is your source for|who told you about) (.+)$/, 'source'],
  ];
  for (const [pattern, ask] of typed) {
    const hit = pattern.exec(text);
    if (!hit) continue;
    const node = noun(hit[1] ?? hit[2]!, focus);
    if (node) return { kind: 'ask', ask, node };
  }
  const common =
    /^what (?:does|do) (.+?) and (.+?) (?:share|have in common|both need|both rely on|both depend on)$/.exec(text);
  const causal = /^(?:did|does|can|will|would|could|do) (.+?) (cause|trigger|lead to|prevent|block|stop) (.+)$/.exec(
    text,
  );
  if (common || causal) {
    const node = noun(common?.[1] ?? causal![3]!, focus);
    const other = noun(common?.[2] ?? causal![1]!, focus);
    if (node && other)
      return {
        kind: 'ask',
        node,
        other,
        ask: common ? 'shared' : /^(stop|block|prevent)$/.test(causal![2]!) ? 'block' : 'cause',
      };
  }
  return;
}

function learn(input: string, day: number, focus?: string): Turn | undefined {
  const replace =
    correction.test(input) ||
    /\b(?:now|went (?:offline|online|down)|back (?:online|up|on)|came online|has failed|just (?:failed|stopped|started))\b/.test(
      input,
    );
  const text = input
    .replace(correction, '')
    .replace(/^(?:now |i (?:observed|saw|noticed|confirmed) (?:that )?|remember (?:that )?)/, '');
  const forget =
    /^(?:forget|remove) (?:the |all )?(?:causal (?:notes|links)|reports|rules|dependencies) (?:about|for|on) (.+)$/.exec(
      text,
    );
  if (forget) {
    const node = noun(forget[1]!, focus);
    return node ? { kind: 'forget', node } : unclear;
  }
  const together = /^(.+?) and (.+?) (?:happen|happened|occur|occurred) together$/.exec(text);
  if (together) {
    const first = noun(together[1]!, focus),
      second = noun(together[2]!, focus);
    if (first && second && first !== second)
      return { kind: 'edit', rows: [[second, 'link', [first], day]], replace: false, remove: false };
    return unclear;
  }
  if (/ and /.test(text) && !terms.test(text)) {
    const together = conditions(text, focus);
    if (
      together &&
      together.length > 1 &&
      together.every(([name]) => !/^(?:we|you|i) /.test(name)) &&
      !/\b(?:lose|lost|remove|cut|disable|shut|switch|turn|break|block|stop|activate|repair|restore|enable|use|have|add)\b/.test(
        text,
      )
    )
      return {
        kind: 'edit',
        rows: together.map(([name, up]) => [name, up ? 'up' : 'down', [], day]),
        replace,
        remove: false,
      };
  }
  const observed = status(text.replace(/ (?:now|just) /, ' '), focus);
  if (observed)
    return { kind: 'edit', rows: [[observed[0], observed[1] ? 'up' : 'down', [], day]], replace, remove: false };
  const test = text.replace(/ (?:no longer|does not|do not) /, ' ');
  const remove = test !== text;
  const match = terms.exec(test);
  if (!match) return;
  const word = match[0];
  const left = test
    .slice(0, match.index)
    .trim()
    .replace(/ both$/, '');
  const right = test.slice(match.index + word.length).trim();
  if (!left || !right || terms.test(right) || (/\band\b/.test(right) && /\bor\b/.test(right))) return unclear;
  const reverse = /^(?:need|require|depend|rel|is caused|is prevented|happen)/.test(word);
  const kind: Relation = /^(?:need|require|depend|rel)/.test(word)
    ? 'need'
    : /^(?:prevent|block|stop|is prevented)/.test(word)
      ? 'block'
      : /^(?:correlate|is linked|happen)/.test(word)
        ? 'link'
        : 'cause';
  const subject = reverse ? left : right,
    objects = reverse ? right : left;
  if (/\bor\b/.test(subject) || (/\band\b/.test(objects) && /\bor\b/.test(objects))) return unclear;
  const nodes = pieces(subject, focus),
    inputs = pieces(objects, focus);
  if (!nodes || !inputs || inputs.some((name) => nodes.includes(name))) return unclear;
  const split = kind === 'need' ? !/\bor\b/.test(objects) : /\bor\b/.test(objects);
  const groups = split ? inputs.map((name) => [name]) : [inputs];
  if (kind === 'link' && (inputs.length !== 1 || nodes.length !== 1)) return unclear;
  const rows: Row[] = [];
  for (const node of nodes) for (const group of groups) rows.push([node, kind, group, day]);
  return { kind: 'edit', rows, replace, remove };
}

export function parse(line: string, day: number, focus?: string): Turn | undefined {
  if (typeof line !== 'string' || line.length > 240 || !line.trim()) return;
  const text = asLine(line);
  const ask = question(text.replace(/ (?:too|as well)$/, ''), focus);
  if (ask) return ask;
  if (!line.includes('?') && /^(?:if|when) /.test(text)) {
    const conditional = /^(?:if|when) (.+?)(?:, (?:then )?| then )(.+)$/.exec(text);
    if (!conditional) return;
    const start = status(conditional[1]!, focus),
      end = status(conditional[2]!, focus);
    // Translate only the conditionals whose direction and polarity we can
    // preserve. “If X fails, Y starts” needs a negative trigger we don't store.
    if (!start || !end || start[0] === end[0] || (!start[1] && end[1])) return;
    const kind = start[1] ? (end[1] ? 'cause' : 'block') : 'need';
    return { kind: 'edit', rows: [[end[0], kind, [start[0]], day]], replace: false, remove: false };
  }
  if (
    line.includes('?') ||
    /^(?:did|is|has|how|who|why|what|are|do|can|does|should|if|was|might|would|could|when|imagine|suppose|assuming|without|will)\b/.test(
      text,
    )
  )
    return;
  if (
    /\b(?:if|unless|might|maybe|probably|perhaps|would|could|usually|sometimes|seems?|apparently|claim|guess|rumor|think|heard|believe|suppose)\b/.test(
      text,
    )
  )
    return;
  if (/^no [a-z]/.test(text)) return;
  return learn(text, day, focus);
}
