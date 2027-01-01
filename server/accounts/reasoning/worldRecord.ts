import {
  type Action,
  type Entry,
  type World,
  type Reply,
  portable,
  reasonOk,
  proper,
  person,
  copula,
  noun,
  prep,
  positioned,
  place,
  store,
  summarize,
  unclear,
  job,
  actor,
  thing,
  identifies,
  ref,
  scene,
  location,
  contains,
  narrate,
} from './worldScene.ts';
export function remember(
  w: World,
  kind: Action,
  item: string,
  target: string,
  actorLabel: string,
  witness: string,
  belief: boolean,
  reason: string,
  replace: boolean,
): Reply | undefined {
  if (
    !item ||
    item === target ||
    (!target && !['depart', 'left', 'lost', 'dropped'].includes(kind)) ||
    (belief && !witness)
  )
    return;
  if ((kind === 'held' || place(kind)) && contains(scene(w.events, belief ? witness : ''), target, item))
    return unclear('That would put something inside itself. Which object moved?');
  if (replace) {
    const index = w.events.findLastIndex(
      (eventItem) =>
        eventItem[5] === belief &&
        (!belief || eventItem[4] === witness) &&
        (kind === 'goal'
          ? eventItem[0] === 'goal' && eventItem[2] === target
          : eventItem[1] === item && (positioned(kind) ? positioned(eventItem[0]) : eventItem[0] === kind)),
    );
    if (index >= 0) w.events.splice(index, 1);
  }
  const event: Entry = [kind, item, target, actorLabel, witness, belief, reason, w.day];
  const before = scene(w.events).positions.get(item);
  w.events.push(event);
  const active = actorLabel === item && (place(kind) || kind === 'depart');
  // In 'she walks outside and hands it to...' the one being carried stays
  // distinct from the person who moved. Unresolved alternatives remain open.
  const carried = active
    ? [...scene(w.events).positions.values()].filter((row) => row[0] === 'held' && row[2] === item)
    : [];
  w.item =
    carried.length === 1
      ? carried[0]![1]
      : active && w.item && w.item !== item && carried.some((row) => row[1] === w.item)
        ? w.item
        : item;
  w.focus = item;
  w.witness = witness;
  if (['held', 'goal', 'title'].includes(kind)) w.agent = target;
  else if (actorLabel && actorLabel !== 'you') w.agent = actorLabel;
  else if (witness) w.agent = witness;
  if (place(kind)) w.there = target;
  w.topic = kind === 'goal' ? 'wants' : kind === 'title' ? 'owner' : kind === 'held' ? 'who' : 'where';
  store(w);
  const prefix = replace
    ? 'Got it. '
    : before && place(kind) && before[2] !== target
      ? 'That changes where I’d look. '
      : '';
  const note = narrate(w.events, event);
  const description =
    place(kind) && (!actorLabel || item === actorLabel)
      ? proper(ref(w.events, item)) + ' ' + copula(item) + ' ' + kind + ' ' + noun(target)
      : proper(note);
  if (belief) return summarize('world-view', person(witness) + ' thinks ' + note + '.', item);
  if (witness) return summarize('world-view', 'So ' + person(witness) + ' saw that ' + note + '.', item);
  if (kind === 'goal') {
    const placeNow = location(scene(w.events), item);
    return summarize(
      'world-goal',
      note + '. ' + (placeNow ? 'I’d look ' + placeNow + '.' : 'Any idea where to start looking?'),
      item,
    );
  }
  if (kind === 'held' && before?.[2] === actorLabel && actorLabel !== target)
    return summarize(
      'world-event',
      prefix +
        person(target) +
        ' ' +
        (target === 'you' ? 'have' : 'has') +
        ' ' +
        noun(item) +
        ' now. ' +
        proper(person(actorLabel)) +
        ' handed it over.',
      item,
    );
  return summarize(replace ? 'world-repair' : 'world-event', prefix + description + '.', item);
}
const loc =
  '(?:inside|into|within|in|onto|on|at|underneath|under|beneath|below|above|over|behind|next to|beside|near|outside|by|to)';
const placing = new RegExp(
  '^(.+?) (?:just |then |also |now |has |had |have )*(?:puts?|put|places?|placed|hides?|hid|hidden|stashes?|stashed|drops?|dropped|leaves?|left|tucks?|tucked|stores?|stored|keeps?|kept|brings?|brought|sets?|set|moves?|moved|takes?|took|carries|carry|carried|packs?|packed|slips?|slipped|locks?|locked|shoves?|shoved|throws?|threw|seals?|sealed) (.+?)(?: from (.+?))? (?:back |down |away |right |deep |over )*(' +
    loc +
    ') (.+)$',
);
const travel = new RegExp(
  '^(.+?) (?:just |also |then |is |was |has |now |had )*(?:arrives?|arrived|went|goes|go|moves?|moved|walks?|walked|runs?|ran|heads?|headed|drives?|drove|flies|flew|returned|returns?|travels?|traveled|travelled|gets?|got|comes?|came|steps?|stepped|rolls?|rolled|sails?|sailed|ends? up|ended up|jumps?|jumped|went back|going|walking|moving|heading|leaps?|leapt|climbs?|climbed|leaves?|left)(?: from (.+?))? (?:back |over |right )*(' +
    loc +
    ') (.+)$',
);
const staticPlace = new RegExp(
  '^(.+?) (?:is|are|was|were|sit|sits|sitting|sat|lies?|lay|remains?|stays?|stayed|stands?|stood|waits?|waited|rests?|belongs|started|starts|begins?|began|ended up|ends up|hangs?|hung|landed|lands|went|appears?|appeared) ((?:now |currently |actually |still |just |back |hidden |sitting |standing |lying |located |placed |stored |kept |parked |resting |stuck |waiting |locked |safely |right |somewhere |already |originally |not |no longer )*)(' +
    loc +
    ') (.+)$',
);
const transfer =
  /^(.+?) (?:just |has |had |then |now )*(?:gives?|gave|given|hands?|handed|passes?|passed|lends?|lent|sends?|sent|brings?|brought|delivers?|delivered|sells?|sold|tosses|tossed) (.+?)(?: back| over)? to (.+)$/;
const transfer2 =
  /^(.+?) (?:just |has |had |then |now )*(?:gives?|gave|hands?|handed|passes?|passed|lends?|lent|sends?|sent|brings?|brought|delivers?|delivered|sells?|sold|tosses|tossed) ((?:the |a )?[a-z'-]+) ((?:a |an |the |my |his |her |our )?.+)$/;
// An hour, a rest or a state of mind is no place to find anyone.
const nowhere =
  /^(?:\d.*|(?:mid)?night|noon|midday|dawn|dusk|sunrise|sunset|morning|evening|afternoon|once|last|first|least|present|bed|sleep|rest|work|peace|stress|pressure|control|attack|fire|shape|time)$/;
export function record(w: World, raw: string): Reply | undefined {
  const editing =
    /^(?:actually|no|nah|sorry|wait|hold up|i meant|correction|scratch that|my mistake|hang on|nope|make that|oops)\b/.test(
      raw,
    );
  let line = raw
    .replace(
      /^(?:(?:actually|no|nah|sorry|wait|hold up|i meant|correction|scratch that|my mistake|hang on|nope|make that|oops)[, :]+)+/,
      '',
    )
    .replace(
      /^(?:(?:now|then|and|next|later|at first|afterwards|after that|today|yesterday|right now|earlier|meanwhile|finally|last night|at the moment|eventually)[, ]+)+/,
      '',
    )
    .replace(/\b(is|are|was|were|does|did|do)n't\b/g, '$1 not')
    .replace(/(?<!\b(?:is|are|was|were|does|did|do)),? not (?:in |on |under |at |with )?[a-z' -]+$/, '')
    .replace(/^(it|he|she|there|[a-z]+)'s /, '$1 is ')
    .replace(/\b(?:they're) /, 'they are ')
    .replace(/^(?:i'm|im) /, 'i am ')
    .replace(/\b(?:now|actually|still|just) (is|are|has|have) /, '$1 ');
  let witness = '',
    belief = false;
  const view =
    /^(.+?) (saw|sees?|watched|watches|knows?|noticed|believes?|thinks?|thought|remembers?|assumes?|was told|heard|was watching when) (?:that )?(.+)$/.exec(
      line,
    );
  if (view) {
    witness = actor(w, view[1]!);
    if (!witness || (witness === 'you' && !/^(?:saw|noticed|see|watched)$/.test(view[2]!))) return;
    belief = /^(?:believ|think|thought|assume|heard|was told|remember)/.test(view[2]!);
    line = view[3]!.replace(
      /^(.+?) (in|at|under|inside|on|behind) (.+)$/,
      (full: string, obj: string, rel: string, target: string) =>
        /\b(?:is|are|was|were|put|puts|hid|moved|moves|placed|places|goes|went|walked)\b/.test(obj)
          ? full
          : obj + ' is ' + rel + ' ' + target,
    );
  }
  const because = /\b(?:because|since|so that|in order to) (.+)$/.exec(line);
  let reason = '';
  if (because) {
    const clause = because[1]!.trim();
    reason = reasonOk(clause) ? clause : '';
    line = line.slice(0, because.index).trim();
  }
  if (
    /\b(?:never|maybe|probably|might|would|could|should|shall|suppose|if|what|who|how|why|unless|think|wish|imagine|pretend|assuming|tomorrow|hypothetically|apparently|before|seems|can|wasn't|isn't|doesn't|don't|cannot|can't)\b/.test(
      line,
    )
  )
    return;
  const add = (kind: Action, item: string, target: string, actorLabel = '') =>
    remember(w, kind, item, target, actorLabel, witness, belief, reason, editing);
  const asThing = (word: string) => thing(w, word);
  const asActor = (word: string) => actor(w, word);
  const moving = (item: string, from: string | undefined, relation: string, target: string, actorLabel: string) => {
    if (!item || !target || !actorLabel || nowhere.test(target)) return;
    const origin = from ? asThing(from) : '';
    if (origin && origin !== item && !scene(w.events).positions.has(item))
      remember(w, 'in', item, origin, '', witness, belief, '', false);
    return add(prep(relation, target), item, target, actorLabel === 'someone' ? '' : actorLabel);
  };
  if (editing && w.item) {
    const fragment = new RegExp('^(' + loc + ') (.+)$').exec(line);
    if (fragment) return add(prep(fragment[1]!), w.item, asThing(fragment[2]!));
  }
  const swapped = transfer.exec(line);
  if (swapped && asActor(swapped[1]!) && asActor(swapped[3]!))
    return add('held', asThing(swapped[2]!), asActor(swapped[3]!), asActor(swapped[1]!));
  const pass = transfer2.exec(line);
  if (pass && asActor(pass[1]!) && asActor(pass[2]!) && !/^(?:up|to|in|on|under|the|a|an)\b/.test(pass[2]!))
    return add('held', asThing(pass[3]!), asActor(pass[2]!), asActor(pass[1]!));
  const took =
    /^(.+?) (?:then |just |now |has |had )*(?:took|takes?|pulls?|pulled|removes?|removed|picked up|picks up|lifts?|lifted|grabbed|grabs?|got|gets?|received|receives?|borrows?|borrowed|steals?|stole|gets? back) (.+?)(?: (?:out of|from|off) (.+))?$/.exec(
      line,
    );
  if (took && asActor(took[1]!) && asThing(took[2]!) && (!/\bgot /.test(line) || portable.test(asThing(took[2]!)))) {
    const obj = asThing(took[2]!);
    const old = took[3] && asThing(took[3]);
    if (old && !scene(w.events).positions.has(obj)) remember(w, 'in', obj, old, '', witness, belief, '', false);
    return add('held', obj, asActor(took[1]!), asActor(took[1]!));
  }
  const rel = placing.exec(line);
  if (rel && !rel[2]!.startsWith('from '))
    return moving(asThing(rel[2]!), rel[3], rel[4]!, asThing(rel[5]!), asActor(rel[1]!));
  const walk = travel.exec(line);
  if (walk) {
    const unit = asThing(walk[1]!);
    if (!unit || unit === 'you') return;
    const named =
      job(unit) ||
      unit === w.agent ||
      (!/^(?:the|an?) /.test(walk[1]!) && !w.events.some((eventItem) => eventItem[1] === unit && !eventItem[3]));
    return moving(unit, walk[2], walk[3]!, asThing(walk[4]!), named ? unit : 'someone');
  }
  const enter =
    /^(.+?) (?:just |now )?(?:enters?|entered|goes inside|went inside|goes into|walked into|moves into|walks into|arrives at|arrived at) (.+)$/.exec(
      line,
    );
  if (enter && asActor(enter[1]!) !== 'you')
    return add('in', asActor(enter[1]!), asThing(enter[2]!), asActor(enter[1]!));
  const exit =
    /^(.+?) (?:just |then |now |has )?(?:left|leaves|walked out|went away|departed|exits|exited|went out|goes out|walks out)(?: (?:of )?(.+?))?$/.exec(
      line,
    );
  if (exit) {
    const unit = asActor(exit[1]!);
    if (!unit || unit === 'you' || (!w.events.length && !job(unit) && !exit[2])) return;
    const known = scene(w.events).positions.get(unit);
    return add('depart', unit, exit[2] ? asThing(exit[2]) : (known?.[2] ?? ''), unit);
  }
  const without = /^(.+?) (?:does|did|do) not (?:have|hold|own|carry|got) (.+)$/.exec(line);
  if (without) {
    const [unit, obj] = [asActor(without[1]!), asThing(without[2]!)];
    return scene(w.events).positions.get(obj)?.[2] === unit ? add('absent', obj, unit) : undefined;
  }
  const drops =
    /^(.+?) (?:just |then |has |now )?(lost|loses|drops?|dropped|put down|sets? down|left behind) (.+)$/.exec(line);
  if (drops && asActor(drops[1]!)) {
    const unit = asActor(drops[1]!),
      obj = asThing(drops[3]!);
    const where = scene(w.events).positions.get(unit);
    if (where && place(where[0]) && !drops[2]!.startsWith('lo')) return add(where[0], obj, where[2], unit);
    return add(drops[2]!.startsWith('lo') ? 'lost' : 'dropped', obj, '', unit);
  }
  const held =
    /^(.+?) (?:is |are |was |were )?(?:now |still |currently )?(?:held by|carried by|in the hands of|with|belongs to|owned by) (.+)$/.exec(
      line,
    );
  if (held && /\b(?:is|was|are|were|belongs)\b/.test(line) && asActor(held[2]!))
    return add(/belongs to|owned by/.test(line) ? 'title' : 'held', asThing(held[1]!), asActor(held[2]!));
  const owned =
    /^(.+?) (?:is |are |was |were )?(?:now |currently |still )?(owns?|holds?|holding|carrying|carries|has|have|had|has got|got|wants?|wants? to find|looks? for|looking for|seeks?|searching for|trying to find|needs?) (.+)$/.exec(
      line,
    );
  if (owned) {
    const rawWho = owned[1]!,
      who = asActor(rawWho);
    const object = asThing(owned[3]!.replace(/^to (?:get|find|locate|fetch) /, ''));
    if (!who || !object) return;
    const known = identifies(w.events, who) || job(who) || who === w.agent;
    const name =
      /^[a-z-]+$/.test(rawWho) &&
      !['it', 'that', 'this', 'we', 'you', 'i', 'my', 'they', 'everyone', 'nobody'].includes(rawWho);
    if (!known && !name) return;
    const verb = owned[2]!;
    if (/^need/.test(verb) && !known && !scene(w.events).positions.has(object)) return;
    if (/^(?:has|have|had)$/.test(verb) && !known && !witness && !portable.test(object)) return;
    if (who === 'you' && !scene(w.events).positions.has(object)) return;
    return add(
      /^own/.test(verb) ? 'title' : /^(?:want|seek|look|search|try|need)/.test(verb) ? 'goal' : 'held',
      object,
      who,
    );
  }
  const contained = /^(.+?) (?:contains?|is holding|holds inside|has inside it) (.+)$/.exec(line);
  if (contained) return add('in', asThing(contained[2]!), asThing(contained[1]!));
  const inverse =
    /^(inside|in|under|behind|on|at|beside) (.+?) (?:there )?(?:is|there is|lies|sits|was|are) (.+)$/.exec(line);
  if (inverse) return add(prep(inverse[1]!), asThing(inverse[3]!), asThing(inverse[2]!));
  const position = staticPlace.exec(
    line.replace(/^there (?:is|are|was|were) (.+?) (inside|in|on|under|behind|at|beside) (.+)$/, '$1 is $2 $3'),
  );
  if (position) {
    const item = asThing(position[1]!),
      dest = asThing(position[4]!);
    if (
      !item ||
      item === 'you' ||
      !dest ||
      position[3] === 'to' ||
      nowhere.test(dest) ||
      /^(?:trouble|danger|love|charge|a hurry|fact|progress|place|pain|a mood|front|the mood|a good mood)$/.test(dest)
    )
      return;
    const named =
      job(item) ||
      identifies(w.events, item) ||
      ((!w.item || item !== w.item) &&
        /^[a-z'-]+$/.test(position[1]!) &&
        !portable.test(item) &&
        !w.events.some((eventItem) => eventItem[1] === item) &&
        !witness);
    return add(/not |no longer /.test(position[2]!) ? 'absent' : prep(position[3]!), item, dest, named ? item : '');
  }
  return;
}
