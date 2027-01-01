import {
  type Entry,
  type Topic,
  type World,
  type Reply,
  proper,
  person,
  plural,
  copula,
  noun,
  prep,
  positioned,
  place,
  summarize,
  unclear,
  actor,
  thing,
  identifies,
  ref,
  scene,
  path,
  location,
  narrate,
} from './worldScene.ts';
function shortList(terms: string[]): string {
  if (terms.length === 1) return terms[0]!;
  if (terms.length === 2) return terms.join(' and ');
  return terms.slice(0, 2).join(', ') + ', and ' + terms[2] + (terms.length > 3 ? ' among others' : '');
}
export function question(w: World, input: string, id: number): Reply | undefined {
  if (!w.events.length) return;
  const frame = scene(w.events),
    events = w.events;
  const known = (phraseText: string) =>
    !!phraseText &&
    events.some(
      (eventItem) =>
        eventItem[1] === phraseText ||
        eventItem[2] === phraseText ||
        eventItem[3] === phraseText ||
        eventItem[4] === phraseText,
    );
  const get = (term: string) => thing(w, term);
  const about = (topic: Topic, subject: string, text: string, uncertain = false): Reply => {
    w.topic = topic;
    w.focus = subject;
    if (!['wants', 'contents'].includes(topic) && !identifies(events, subject)) w.item = subject;
    if (!['believes'].includes(topic)) w.witness = '';
    return summarize(uncertain ? 'world-unknown' : 'world-answer', text, subject);
  };
  const explain = (entry: Entry) =>
    entry[6]
      ? 'Because ' + entry[6] + '.'
      : entry[4]
        ? person(entry[4]) + ' saw that ' + narrate(events, entry) + '.'
        : 'You told me ' + narrate(events, entry) + '.';
  function where(item: string, past = false, subject = '', time = ''): Reply | undefined {
    if (!known(item)) return;
    const symbol = ref(events, item);
    const actual = location(frame, item);
    if (past) {
      let earlier = '';
      let reached = !subject;
      for (let n = events.length - 1; n >= 0; n--) {
        const entry = events[n]!;
        if (subject && !reached) {
          if (entry[1] === item && entry[2] === subject) reached = true;
          else continue;
        }
        const old = location(scene(events.slice(0, n)), item);
        if (old && (old !== actual || subject)) {
          earlier = old;
          if (time !== 'first') break;
        }
      }
      if (earlier)
        return about(
          'earlier',
          item,
          symbol +
            ' ' +
            (plural(item) ? 'were' : 'was') +
            ' ' +
            earlier +
            (time === 'first' ? ' at first' : subject ? ' before that' : ' before the last move') +
            '.',
        );
      return about('earlier', item, 'I don’t have an earlier location for ' + symbol + '.', true);
    }
    const latest = frame.positions.get(item);
    if (actual) {
      const lead = ['', 'I’ve got ' + symbol + ' ', 'You’ll find ' + symbol + ' ', 'Look for ' + symbol + ' '][
        (id + w.events.length) % 4
      ]!;
      return about('where', item, (lead || symbol + ' ' + copula(item) + ' ') + actual + '.');
    }
    const last = latest && narrate(events, latest);
    const title = frame.titles.get(item);
    if (last) return about('where', item, last + '. I don’t know where ' + symbol + ' ended up.', true);
    if (title) return about('where', item, narrate(events, title) + '. I don’t know where ' + symbol + ' is.', true);
    return about('where', item, 'I’m missing a location for ' + symbol + '. Where did you last see it?', true);
  }
  function custody(item: string, title: boolean): Reply | undefined {
    if (!known(item)) return;
    const owner = frame.titles.get(item);
    const holder = path(frame, item).find((eventItem) => eventItem[0] === 'held');
    const subject = title ? 'owner' : 'who';
    if (title && owner) {
      const current =
        holder && holder[2] !== owner[2]
          ? ' ' + proper(person(holder[2])) + ' ' + (holder[2] === 'you' ? 'have' : 'has') + ' it right now.'
          : '';
      return about(subject, item, narrate(events, owner) + '.' + current);
    }
    if (holder)
      return about(
        subject,
        item,
        person(holder[2]) +
          ' ' +
          (holder[2] === 'you' ? 'have' : 'has') +
          ' ' +
          noun(item) +
          (holder[1] !== item ? ' in ' + noun(holder[1]) : '') +
          (title ? ' right now. I’m not sure who owns it.' : '.'),
      );
    const placeNow = location(frame, item);
    if (owner) return about(subject, item, narrate(events, owner) + '. I don’t know who has it now.', true);
    return about(
      subject,
      item,
      (placeNow ? proper(noun(item)) + ' ' + copula(item) + ' ' + placeNow + '. ' : '') +
        'I don’t know who ' +
        (title ? 'owns' : 'has') +
        ' ' +
        noun(item) +
        '.',
      true,
    );
  }
  function goal(seeker: string, plan: boolean): Reply | undefined {
    const need = frame.goals.get(seeker);
    if (!need) return;
    const personName = person(seeker),
      item = need[1],
      holder = path(frame, item).find((eventItem) => eventItem[0] === 'held');
    if (!plan)
      return about('wants', seeker, personName + ' ' + (seeker === 'you' ? 'want' : 'wants') + ' ' + noun(item) + '.');
    if (holder?.[2] === seeker)
      return about(
        'wants',
        seeker,
        personName + ' already ' + (seeker === 'you' ? 'have' : 'has') + ' ' + noun(item) + '.',
      );
    if (holder)
      return about('wants', seeker, personName + ' could ask ' + person(holder[2]) + ' for ' + noun(item) + '.');
    const spot = location(frame, item);
    if (spot) return about('wants', seeker, personName + ' should look ' + spot + ' for ' + noun(item) + '.');
    return about('wants', seeker, narrate(events, need) + '. Do you know where to start looking?', true);
  }
  function contents(target: string, relation = ''): Reply | undefined {
    if (!known(target)) return;
    const results = [...frame.positions.keys()].filter(
      (item) =>
        item !== target &&
        path(frame, item).some(
          (eventItem) =>
            eventItem[2] === target &&
            (identifies(events, target)
              ? eventItem[0] === 'held'
              : relation && relation !== 'in' && relation !== 'inside'
                ? eventItem[0] === relation
                : ['in', 'inside', 'at'].includes(eventItem[0])),
        ),
    );
    if (results.length) {
      const objects = shortList(results.map((item) => ref(events, item)));
      return about(
        'contents',
        target,
        identifies(events, target)
          ? person(target) + ' ' + (target === 'you' ? 'have' : 'has') + ' ' + objects + '.'
          : objects +
              ' ' +
              (results.length > 1 ? 'are' : copula(results[0]!)) +
              ' ' +
              (relation || 'in') +
              ' ' +
              noun(target) +
              '.',
      );
    }
    return;
  }
  function view(who: string, item: string): Reply | undefined {
    if (!known(item) || !who) return;
    const belief = scene(events, who),
      old = location(belief, item),
      now = location(frame, item);
    w.witness = who;
    if (!old)
      return about(
        'believes',
        item,
        'I don’t know what ' + person(who) + ' saw. Did anyone tell ' + person(who) + ' about ' + noun(item) + '?',
        true,
      );
    const actual = now && now !== old ? ' ' + proper(noun(item)) + ' ' + copula(item) + ' ' + now + ' now.' : '';
    return about(
      'believes',
      item,
      'From what ' +
        person(who) +
        ' knew, ' +
        noun(item) +
        ' ' +
        (plural(item) ? 'were' : 'was') +
        ' ' +
        old +
        '.' +
        actual,
    );
  }
  const line = input
    .replace(
      /^(?:(?:so|ok|okay|well|then|and|hey|wait|now|right|anyway|alright|but|really|actually|hang on|umm?|hmm?|quick question|by the way|btw)[, ]+)+/,
      '',
    )
    .replace(
      /^(?:do you (?:know|remember)|can you (?:remember|tell me)|tell me|any idea|remind me|i wonder|could you tell me|do we know|you remember) (?:of )?/,
      '',
    )
    .replace(/^(where|what|who)(?:'s|s) /, '$1 is ')
    .replace(/^(where|what|who)'d /, '$1 did ')
    .replace(/^where is (?:that |it )?(?:one|this) /, 'where is ')
    .replace(
      /\b(?:right now|currently|at the moment|at this point|now|exactly|again|today|please|still|actually|these days|here|really|in fact|then|lol|tho|though|later on|actually|rn)\b/g,
      '',
    )
    .replace(/\s+/g, ' ')
    .replace(/,$/, '')
    .trim();
  if (!line) return;
  const outlook =
    /^(?:where (?:does|did|would|will|do|might|should|could) (.+?) (?:think|believe|remember|assume|expect|say|know|look for|search for|go looking for|try to find|find)(?: that)? (.+?)(?: is| was| went| would be| to be)?|where (?:will|might|would|should) (.+?) (?:go|look) (?:to find|for) (.+?)(?: first)?|what (?:does|did|would) (.+?) (?:know|think|believe) about (.+))$/.exec(
      line,
    );
  // A first-person request to find an item asks for its location, not a witness account.
  if (outlook && !/^where (?:would|could|do) i find /.test(line)) {
    const who = actor(w, outlook[1] ?? outlook[3] ?? outlook[5]!);
    const item = get((outlook[2] ?? outlook[4] ?? outlook[6]!).replace(/ first$/, ''));
    if (!/look|search|find/.test(line) || !frame.goals.has(who) || location(scene(events, who), item))
      return view(who, item);
    return goal(who, true);
  }
  const happened =
    /^(?:what (?:happened|changed|moved)|how (?:did|has) (?:it|that|this) change|what did (?:we|i) change)(?: to (.+)| since (.+))?$/.exec(
      line,
    );
  if (happened || /^(?:and )?(?:what was different|what just happened|catch me up|what happened next)$/.test(line)) {
    const item = happened?.[1] ? get(happened[1]) : w.focus;
    if (!known(item)) return;
    const entries = events
      .filter((eventItem) => !eventItem[5] && eventItem[1] === item && positioned(eventItem[0]))
      .slice(-2);
    if (!entries.length) return;
    const first = entries[0]!,
      second = entries[1];
    return about(
      'change',
      item,
      second
        ? proper(narrate(events, first)) + '. Then ' + narrate(events, second) + '.'
        : narrate(events, first) + '.',
    );
  }
  const intent =
    /^(?:what (?:does|did|do) (.+?) (?:want|need|look for)|what (?:is|are|was) (.+?) (?:looking for|trying to find|after)|what should (.+?) do(?: next)?|where should (.+?) (?:look|go|start|search)(?: first| for .+)?|how (?:can|could|should) (.+?) (?:find|get|recover|locate) .+)$/.exec(
      line,
    );
  if (intent)
    return goal(actor(w, intent[1] ?? intent[2] ?? intent[3] ?? intent[4] ?? intent[5]!), !intent[1] && !intent[2]);
  const askWho =
    /^(?:who (?:has|had|got|took|owns|is holding|is carrying|is keeping|is in possession of|ended up with|was given|received|holds|carries)|who does) (.+?)(?: belong to)?$/.exec(
      line,
    );
  if (askWho) {
    const item = get(askWho[1]!);
    if (!known(item)) return;
    if (/\b(?:had|gave|passed|held)\b/.test(line)) {
      const prev = events
        .filter((eventItem) => !eventItem[5] && eventItem[1] === item && eventItem[0] === 'held')
        .at(-2);
      if (prev) return about('who', item, person(prev[2]) + ' had ' + noun(item) + ' before the handoff.');
    }
    return custody(item, /owns|belong/.test(line));
  }
  const shortQuestion = /^(?:and|what about|how about|where(?: is| are)?) (?:the |an? )?([a-z'-]+)$/.exec(line);
  if (shortQuestion && !known(shortQuestion[1]!)) {
    const matches = [
      ...new Set(
        events
          .flatMap((eventItem) => [eventItem[1], eventItem[2]])
          .filter((word) => word.endsWith(' ' + shortQuestion[1]!)),
      ),
    ];
    if (matches.length > 1)
      return unclear('Which one do you mean, ' + noun(matches[0]!) + ' or ' + noun(matches[1]!) + '?');
  }
  const questionLocation =
    /^where (?:(?:is|are|was|were|would be|would i find|can i find|can we find|could i find|did|does|can i look for|do i find|have|has) )?(.+?)(?: at| located| stored| kept| hidden| gone| is| are| went| go| end up| landed| ended up| been| was)?(?: (first|originally|initially|earlier|previously|before that|before|last time|before the move|before moving|previously)| before (.+))?$/.exec(
      line,
    );
  if (questionLocation) {
    const term = questionLocation[1]!;
    const item = get(term);
    if (known(item))
      return where(
        item,
        !!questionLocation[2] || !!questionLocation[3] || /^where (?:was|were) /.test(line),
        questionLocation[3] ? get(questionLocation[3]) : '',
        /first|initially|originally/.test(line) ? 'first' : '',
      );
  }
  const moved =
    /^(?:where (?:did|has|does) (.+?) (?:move|moved|put|take|leave|took|hide|hid|place|stash|drop|bring|carry|store|keep|set|send) (.+?)(?: to)?|where (?:is|was) (.+?) (?:put|placed|kept|left|stored|hidden))$/.exec(
      line,
    );
  if (moved) {
    const item = get(moved[2] ?? moved[3]!);
    const who = moved[1] ? actor(w, moved[1]) : '';
    const event = events.findLast(
      (eventItem) => eventItem[1] === item && !eventItem[5] && place(eventItem[0]) && (!who || who === eventItem[3]),
    );
    if (event) return about('where', item, narrate(events, event) + '.');
    if (!who) return where(item);
  }
  const checks =
    /^(?:is|are|was|were) (.+?) (inside|in|at|on|near|behind|under|within|with|beside|above|outside|by) (.+)$/.exec(
      line,
    );
  if (checks) {
    const item = get(checks[1]!),
      dest = checks[2] === 'with' ? actor(w, checks[3]!) : get(checks[3]!);
    if (!known(item) || !dest) return;
    const segments = path(frame, item);
    const relation = prep(checks[2]!);
    const positive = segments.some(
      (eventItem) =>
        eventItem[2] === dest &&
        (checks[2] === 'with'
          ? eventItem[0] === 'held'
          : eventItem[0] === relation ||
            (['in', 'inside', 'at'].includes(relation) && ['in', 'inside', 'at'].includes(eventItem[0]))),
    );
    const actual = location(frame, item);
    if (positive)
      return about('where', item, 'Yes. ' + proper(ref(events, item)) + ' ' + copula(item) + ' ' + actual + '.');
    const out = events.findLast(
      (eventItem) => eventItem[1] === item && !eventItem[5] && eventItem[2] === dest && positioned(eventItem[0]),
    );
    if (out && actual && segments[0]?.[0] === out[0] && segments[0][2] !== dest)
      return about('where', item, 'No. ' + proper(ref(events, item)) + ' ' + copula(item) + ' ' + actual + ' now.');
    return about(
      'where',
      item,
      'I can’t confirm that.' + (actual ? ' I have ' + ref(events, item) + ' ' + actual + '.' : ''),
      true,
    );
  }
  const holder = /^(?:does|do|did) (.+?) (?:hold|own|have|carry|possess) (.+)$/.exec(line);
  if (holder) {
    const item = get(holder[2]!),
      who = actor(w, holder[1]!);
    const event = / own /.test(line) ? frame.titles.get(item) : frame.positions.get(item);
    if (event && ['held', 'title'].includes(event[0]) && who)
      return about(
        'who',
        item,
        (who === event[2] ? 'Yes. ' : 'No. ') +
          proper(person(event[2])) +
          (event[0] === 'held' ? ' has ' : ' owns ') +
          noun(item) +
          '.',
      );
  }
  const inventory =
    /^(?:what (?:is|are|was) (?:inside|on|in|under|at|with|behind) (.+)|what (?:does|do|did) (.+?) (?:have|hold|carry|contain)|what (?:was|is|are) (.+?) (?:holding|carrying)|who (?:is|was|went) (?:in|at|to) (.+))$/.exec(
      line,
    );
  if (inventory) {
    const target = get(inventory[1] ?? inventory[2] ?? inventory[3] ?? inventory[4]!);
    return contents(target, /^what (?:is|are|was) (inside|on|in|under|at|with|behind) /.exec(line)?.[1]);
  }
  const substitution = /^who (?:did|does) (.+?) (?:give|pass|hand|lend|send) (.+?) to$/.exec(line);
  if (substitution) {
    const from = actor(w, substitution[1]!),
      item = get(substitution[2]!);
    const event = events.findLast(
      (eventItem) => eventItem[1] === item && eventItem[0] === 'held' && eventItem[3] === from && !eventItem[5],
    );
    if (event) return about('who', item, narrate(events, event) + '.');
  }
  const action =
    /^(?:who (?:gave|passed|moved|put|placed|hid|took|picked up|dropped|left|handed|carried|found|stashed) (.+?)(?: (?:in|to|on|under|from|at|there|into) .*)?|what did (.+?) (?:do with|do to) (.+))$/.exec(
      line,
    );
  if (action) {
    const item = get(action[1] ?? action[3]!);
    const event = events.findLast(
      (eventItem) =>
        eventItem[1] === item &&
        eventItem[3] &&
        !eventItem[5] &&
        (!action[2] || actor(w, action[2]) === eventItem[3]) &&
        (!/^who (?:gave|passed|handed)/.test(line) || (eventItem[0] === 'held' && eventItem[2] !== eventItem[3])) &&
        (!/^who (?:moved|put|stashed|placed|hid)/.test(line) || place(eventItem[0])) &&
        (!/^who (?:took|picked up)/.test(line) || (eventItem[0] === 'held' && eventItem[2] === eventItem[3])),
    );
    if (event) return about('who', item, narrate(events, event) + '.');
  }
  const observer =
    /^who (?:knows?|saw|watched|noticed|believes?|thinks?|knew) (?:where |that )?(.+?)(?: is| was| went| moved)?$/.exec(
      line,
    );
  if (observer) {
    const item = get(observer[1]!);
    const last = events.findLast((eventItem) => eventItem[1] === item && !eventItem[5] && positioned(eventItem[0]));
    if (!last) return;
    if (/^who (?:saw|watched|noticed)/.test(line)) {
      const viewers = [
        ...new Set(
          events
            .filter((eventItem) => eventItem[1] === item && !eventItem[5] && eventItem[4])
            .map((eventItem) => person(eventItem[4])),
        ),
      ];
      if (viewers.length) return about('who', item, shortList(viewers) + ' saw ' + noun(item) + '.');
      return about('who', item, 'You didn’t say who saw ' + noun(item) + '.', true);
    }
    const seen = [...new Set([last[3], last[4], last[0] === 'held' ? last[2] : ''].filter(Boolean))];
    return seen.length
      ? about('who', item, shortList(seen.map(person)) + ' would know about the last change.')
      : about('who', item, 'You didn’t say who saw the last change.', true);
  }
  const source =
    /^(?:why|how (?:come|so|do you know|did you know|did you work that out|can you tell)|what makes you (?:say|think) that|explain|how did (.+?) get there|why (?:is|did|was|would|does) (.+))$/.exec(
      line,
    );
  if (source) {
    const item = source[1] ? get(source[1]) : w.focus;
    if (!known(item)) return;
    if (source[2] && !source[2].includes(item) && !/\b(?:he|she|it|they|that)\b/.test(source[2])) return;
    const track = path(w.topic === 'believes' && w.witness ? scene(events, w.witness) : frame, item);
    const first = track[0];
    if (!first) return;
    if (first[6]) return about('why', item, explain(first));
    if (track.length > 1) {
      const prev = track[1]!;
      return about('why', item, 'Because ' + narrate(events, first) + ', and ' + narrate(events, prev) + '.');
    }
    if (source[2] && /\b(?:did|would|does)\b/.test(line))
      return about('why', item, 'I know ' + narrate(events, first) + '. I don’t know the reason.', true);
    return about('why', item, explain(first));
  }
  const tail = /^(?:what about|how about|where about|and) (.+)$/.exec(line);
  if (tail && w.focus) {
    const target = get(tail[1]!);
    if (w.topic === 'believes') return view(actor(w, tail[1]!), w.focus);
    if (w.topic === 'wants') return goal(actor(w, tail[1]!), true);
    if (w.topic === 'who' || w.topic === 'owner') return custody(target, w.topic === 'owner');
    if (w.topic === 'contents') return contents(target);
    return where(target);
  }
  if (/^(?:where|and where|where to|whereabouts)$/.test(line) && w.focus) return where(w.focus);
  if (
    /^(?:before|before that|where before|earlier|previously|what about earlier|what about before that)$/.test(line) &&
    w.focus
  )
    return where(w.focus, true);
  if (/^(?:where is everything|where are they all|where is everyone|summarize the scene)$/.test(line)) {
    const items = [...frame.positions.keys()]
      .reverse()
      .filter((item) => location(frame, item))
      .slice(0, 2);
    if (items.length)
      return about(
        'change',
        items[0]!,
        items
          .map((item) => proper(ref(events, item)) + ' ' + copula(item) + ' ' + location(frame, item) + '.')
          .join(' '),
      );
  }
  if (/^(?:what should (?:we|i) do|any ideas|what next|what do you suggest)$/.test(line) && frame.goals.size) {
    const subject = [...frame.goals.keys()].at(-1)!;
    return goal(subject, true);
  }
  return;
}
