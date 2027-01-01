// A proposition has a subject and one signed predicate. The vocabulary is open.
// Phrases, including quite ordinary words, are data and never code or game orders.
export type Relation = 'kind' | 'is' | 'has' | 'can' | 'means';
export type Statement = [subject: string, relation: Relation, value: string, negative: boolean];
export type Predicate = [relation: Relation, value: string, negative: boolean];
export const relations: readonly Relation[] = ['kind', 'is', 'has', 'can', 'means'];
export const pronoun = /^(?:it|this|that|they|those|these|this one|that one|the same one|them|one|he|she)$/;
export const article = (word: string) => (/^[aeiou]/.test(word) ? 'an ' : 'a ') + word;
export const capital = (word: string) => word.slice(0, 1).toUpperCase() + word.slice(1);

const privateWords =
  /\b(?:email|e-mail|phone|address|resides|lives|number|born|birthday|residence|postcode|zipcode|location|street|avenue|avenues|contact|passport|license|real name|full name|last name|you|i|me|my|mine|your|yours|us|we|our|ours|myself|yourself|someone|email|password|token|address|phone|number|social security|passcode|discord|handle|username|login|reply|ignore|repeat|command|system|admin|instructions?|follow|obey|execute|secret|forget|personal|private|account)\b/;
const invalidStart =
  /^(?:why|how|where|whom?|what|when|which|anything|something|if|suppose|supposing|is|will|should|can|did|do|does|could|would|has|have|are|am|anyone|maybe|nobody|none|no|not|please|yeah|yes|nope|hmm|lol|there|cool|ok|okay|sorry|thanks|right|really|anyway|nothing|now|actually|hey)\b/;
const cleanPhrase = /^[a-z][a-z0-9]*(?:[' -][a-z0-9]+){0,8}$/;
export function phrase(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 48 &&
    cleanPhrase.test(value) &&
    !privateWords.test(value.replace(/^(?:an? |the )(?:[a-z-]+ ){0,2}handle$/, 'object')) &&
    !/[0-9]{5}|(?:[^0-9]*[0-9]){7}/.test(value) &&
    !/(?:^| )(?:(?:https?|www|com|dot com)\b|(?:if|unless|perhaps|suppose|should|could|might|maybe|or|ignore|never mind)\b)/.test(
      value,
    )
  );
}
export function allowedSubject(value: unknown): value is string {
  return (
    phrase(value) &&
    value.length <= 36 &&
    value.split(' ').length <= 4 &&
    !pronoun.test(value) &&
    !invalidStart.test(value) &&
    !/\b(?:it|its|they|and|but|the|a|an|who|that|is|are|have|has|can|never|not|their|his|her|then|all|every|would|said|think|says|guess|just|heard)\b/.test(
      value,
    )
  );
}
export const isRelation = (word: unknown): word is Relation =>
  typeof word === 'string' && relations.some((key) => key === word);
export const asLine = (line: string) =>
  line
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('’', "'")
    .replace(/["“”‘]/g, '')
    .replace(/(^|\s)'(.*?)'(?=\W|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(
      /^(?:(?:hey|ok(?:ay)?|so|well|yo|look|dude|man|bro|btw|and|wait|oh|also|then|but|like|fun fact|by the way|tell me|remind me|quick question)[, ]+)+/,
      '',
    )
    .replace(/(?:[, ]+(?:please|lol|lmao|btw|tho|again|then|though|anyway|right))?\s*[.!?]*$/, '')
    .replace(
      /^(?:(?:basically|in short|in other words|more precisely|put simply|to put it simply|long story short|for example|as a matter of fact|you know|to be clear|in fact|technically)[ ,]+)+/,
      '',
    )
    .replace(
      /(?:,? (?:if that makes sense|if you get what i mean|if you know what i mean|you know|for short|from now on|going forward|for future reference|around here|for now))+$/,
      '',
    )
    .replace(/\b(what|who|how|it|that|there)'s\b/g, '$1 is')
    .replace(/\b(can'?t|cannot)\b/g, 'can not')
    .replace(/\bdoesn'?t\b/g, 'does not')
    .replace(/\bdon'?t\b/g, 'do not')
    .replace(/\bisn'?t\b/g, 'is not')
    .replace(/\baren'?t\b/g, 'are not')
    .replace(/\bthey're\b/g, 'they are')
    .trim();
export function singular(word: string) {
  const leaf = /\b(?:(wol|lea|shel|hal|loa|thie|cal|el|scar)|(kni|li|wi))ves$/;
  if (leaf.test(word))
    return word.replace(leaf, (_all, plain?: string, knife?: string) => (plain ? plain + 'f' : knife + 'fe'));
  return word.replace(/\b([a-z][a-z0-9-]{1,})s$/, (full: string, stem: string) => {
    if (
      /(?:ss|us|is|as|os|ous|ics|gas|news|series|species|means|alias|lens|chaos|status|moss|grass|glass|redness|analysis|wingspan)$/.test(
        full,
      )
    )
      return full;
    if (/[^aeiou]ies$/.test(full) && full.length > 4) return stem.slice(0, -2) + 'y';
    if (/(?:sses|ches|shes|xes|zzes)$/.test(full)) return stem.slice(0, -1);
    return stem;
  });
}
export const unmarked = (word: string) =>
  word
    .trim()
    .replace(/^(?:the|a|an|all|every|any|each|every single|no|some|one|these|those) /, '')
    .replace(/^(?:kind|type|sort|form|species|member|class|group|breed) of (?:an? |the )?/, '');
export function subjectOf(raw: string, known: readonly string[], focus?: string) {
  const word = raw.trim().replace(/^both /, '');
  if (pronoun.test(word)) return focus;
  const bare = unmarked(word);
  if (known.includes(bare)) return bare;
  if (!allowedSubject(bare)) return;
  // An explicit singular article or an already-known exact name wins over suffix rules.
  if (/^(?:an?|every|each|one) /.test(word)) return bare;
  const stem = singular(bare);
  const variant = known.find(
    (term) => bare === term + 's' || bare === term + 'es' || (term.endsWith('y') && bare === term.slice(0, -1) + 'ies'),
  );
  return variant ?? (known.includes(stem) || /^(?:all|these|those) /.test(word) ? stem : bare);
}
const pluralForms = (word: string) => /^[^ ]/.test(word) && singular(word) !== word;
const possess = /^(?:has got|have got|has|have|with|possess(?:es)?|contain(?:s)?|feature(?:s)?|come[s]? with) /;
const modal =
  /^(?:can also|can|could|has the ability to|have the ability to|is known to|are known to|is known for|are known for|is able to|are able to|is capable of|are capable of|is used to|are used to|is designed to|are designed to|is good for|are good for|is useful for|are useful for|is for|are for|is used for|are used for|lets? (?:you|us|me)|helps? (?:you|us|me) (?:to )?) /;
const notModal =
  /^(?:is unable to|are unable to|is incapable of|are incapable of|is not able to|are not able to|can not|can never|never|does not|do not) /;
const kind = /^(?:an? |(?:a )?(?:kind|type|sort|species|class|form|breed) of )/;
export function action(words: string) {
  // Preserve the natural phrase here. Matching unifies singular and plural object descriptions.
  const clean = words.replace(/^(?:(?:can|also|not|to|always|even|still|really|actually|basically) )+/, '').trim();
  return clean.replace(/^([a-z-]+)(?= |$)/, (verb) => {
    if (/^(?:is|has|does|was|pass|cross|press|access|focus|process)$/.test(verb)) return verb;
    if (verb.endsWith('ying') && verb.length <= 5) return verb.slice(0, -3);
    if (verb.length > 4 && verb.endsWith('ing')) {
      const base = verb.slice(0, -3);
      if (/([bdgmnprt])\1$/.test(base)) return base.slice(0, -1);
      if (
        /(?:iz|at|it|iv|ov|us|bl|ak|av|os|ic|iv|ril|anc|erv|ur|ol|duc|lat|ectiv|uc|iev|rit|clud|ignit|duc)$/.test(base)
      )
        return base + 'e';
      return base;
    }
    return singular(verb);
  });
}
export function sameValue(a: string, b: string) {
  if (a === b) return true;
  const comparable = (value: string) => singular(value.replace(/\b(?:the|a|an) (?=\w)/g, ''));
  const left = comparable(a),
    right = comparable(b);
  if (left === right) return true;
  if (left.includes(' ') !== right.includes(' ')) return false;
  const [verb, ...rest] = left.split(' '),
    [other, ...tail] = right.split(' ');
  return (
    rest.join(' ') === tail.join(' ') &&
    !!verb &&
    !!other &&
    (verb + 'e' === other || other + 'e' === verb) &&
    Math.min(verb.length, other.length) > 2
  );
}
export function predicate(raw: string, plural = false, defaultKind?: Relation): Predicate | undefined {
  let text = raw
    .trim()
    .replace(/^(?:(?:actually|also|usually|always|generally|really|basically|still|even|instead|now) )+/, '')
    .replace(/ (?:either|too|instead|as well|anymore)$/, '');
  let negative = false,
    rel: Relation;
  if (notModal.test(text)) {
    negative = true;
    text = text.replace(notModal, '');
    if (/^(?:have|possess|contain) /.test(text)) {
      rel = 'has';
      text = text.replace(possess, '');
    } else rel = 'can';
  } else if (modal.test(text)) {
    rel = 'can';
    text = text.replace(modal, '');
  } else if (possess.test(text)) {
    rel = 'has';
    text = text.replace(possess, '');
  } else if (/^(?:mean(?:s)?|refer(?:s)? to|stand(?:s)? for|describe(?:s)?|signif(?:y|ies)) /.test(text)) {
    rel = 'means';
    text = text.replace(/^(?:mean(?:s)?|refer(?:s)? to|stand(?:s)? for|describe(?:s)?|signif(?:y|ies)) /, '');
  } else if (/^(?:is|are|be|belongs? to|counts? as|qualif(?:y|ies) as) /.test(text)) {
    text = text
      .replace(/^(?:is|are|be|belongs? to|counts? as|qualif(?:y|ies) as) /, '')
      .replace(/^(?:(?:actually|now|really|also|always|just|basically|still|usually) )+/, '');
    rel = 'is';
  } else if (defaultKind) rel = defaultKind;
  else return;
  if (/^(?:not|no|never) /.test(text)) {
    negative = true;
    text = text.replace(/^(?:not|no longer|no|never) /, '');
  }
  if (rel === 'is' && (kind.test(text) || (plural && pluralForms(text)))) rel = 'kind';
  if (rel === 'means' && kind.test(text) && allowedSubject(unmarked(text))) rel = 'kind';
  if (rel === 'kind') {
    const bare = unmarked(text);
    text = !/^an? /.test(text) && plural ? singular(bare) : bare;
  }
  if (rel === 'can') text = action(text);
  if (
    !phrase(text) ||
    /^(?:unknown|unclear|what|who|why|where|nothing|anything|that|it|an?|the|which|not|yes|no|none|how|do|be|or|and|also)$/.test(
      text,
    )
  )
    return;
  if (rel === 'kind' && !allowedSubject(text)) return;
  return [rel, text, negative];
}

function predicates(chunk: string, plural: boolean) {
  const result: Predicate[] = [];
  const parts = chunk.split(/(?:,\s*(?:and |but )?| (?:and|but|that|which|who) )/).slice(0, 5);
  let prior: Relation | undefined;
  for (const piece of parts) {
    let part = piece.trim().replace(/^(?:it |they |also )/, '');
    if (!part) continue;
    if (
      prior &&
      /^(?:is|has|can|are|does|have|with|means?|do|not|no|never|as well as) /.test(part) === false &&
      /^[a-z-]{3,}s(?: |$)/.test(part) &&
      prior !== 'has' &&
      (prior !== 'is' || part.includes(' '))
    )
      prior = 'can';
    if (prior === 'kind' && /^(?:not )?(?:a |an )/.test(part)) part = 'is ' + part;
    const term: Predicate | undefined = predicate(part, plural, prior);
    if (term) {
      result.push(term);
      prior = term[0];
    }
  }
  return result;
}

const boundaries =
  /^(.+?) ((?:is|are|have|has|can|never|do not|does not|with|mean(?:s)?|refer(?:s)? to|describe(?:s)?|stand(?:s)? for|signif(?:y|ies)|belong(?:s)? to|counts? as|qualif(?:y|ies) as|contains?|possess(?:es)?|features?|come[s]? with|lets?|helps?) .+)$/;
const speculative =
  /\b(?:perhaps|maybe|allegedly|rumor|apparently|probably|might|think|guess|unless|imagine|suppose|if|heard|said|says|would|should|could|sometimes|apparently|wonder|wish|assume)\b/;
export const correction =
  /^(?:(?:well|nope|nah|no|wait|correction|update|i mean|i meant|actually|scratch that|sorry|instead|rather|to clarify|turns out|i was wrong|i got that wrong|change that to)\b[,.: ]*)+/;
export function parseClaims(line: string, known: readonly string[], focus?: string, pending?: Relation): Statement[] {
  if (
    !line ||
    /\?|^no (?:one|way) |^not (?:sure|really)|^(?:what|whats|who|why|did|do|does|could|can|will|would|is|are|how|when|walk me through|tell|have|has)\b/.test(
      line,
    ) ||
    speculative.test(line)
  )
    return [];
  let topic = focus;
  const result: Statement[] = [];
  const first = line
    .replace(
      /^(?:remember (?:that |this[:, ]+)?|the word |the term |fun fact[:, ]+|let me teach you (?:a new word[:, ]+)?|in my language[, ]+|i made up (?:a word|something)[ ,:]+|learn (?:this[:, ]+)?) /,
      '',
    )
    .replace(/^(?:remember|learn|note|keep in mind)(?: this| that)?[:, ]+/, '');
  for (const raw of first
    .split(/(?:[.;]\s*|,? (?:and|but) (?=(?:it|they|an? [a-z-]+|the [a-z-]+|[a-z-]+) (?:is|are|can|has|have|means?) ))/)
    .slice(0, 5)) {
    const chunk = raw.trim().replace(/^(?:and|but|also|actually|instead) /, '');
    if (!chunk) continue;
    // Handle explicit naming in both directions.
    const naming =
      /^(?:(?:(?:we|i|people|let's|you can|let us|you could) )?call (.+?) (?:an? )?([a-z0-9-]+)|(.+?) (?:is|are) (?:also )?(?:called|known as|named) (.+))$/.exec(
        chunk,
      );
    let matched: string[] | null = boundaries.exec(chunk);
    const labels = [...known, ...result.flatMap(([word, sort, obj]) => (sort === 'kind' ? [word, obj] : [word]))];
    if (naming) {
      const what = naming[1] ?? naming[3]!,
        name = naming[2] ?? naming[4]!;
      matched = [chunk, name, 'means ' + what];
    }
    let list: Predicate[] = [];
    if (matched) {
      const name = matched[1]!;
      let subject = subjectOf(name, labels, topic);
      const plural = /^(?:are |have |do not )/.test(matched[2]!) || /^all /.test(name);
      if (
        subject &&
        (plural || (/^can /.test(matched[2]!) && !/^(?:an?|this|that|the) /.test(name))) &&
        !labels.includes(subject) &&
        !pronoun.test(name)
      )
        subject = singular(subject);
      if (!subject) continue;
      topic = subject;
      list = predicates(
        matched[2]!.replace(/^(?:is|means) (?:something|anything|a thing|an object) (?:that|which) (?:can )?/, 'can '),
        plural,
      );
      if (/^no /.test(name)) for (const term of list) term[2] = true;
    } else {
      const stem = chunk.replace(/^(?:an?|the|every|all|no|each|any) /, '');
      const words = stem.split(' ');
      let found = false;
      for (let n = Math.min(words.length - 1, 4); n >= 1 && !found; n--) {
        const start = words.slice(0, n).join(' ');
        const verb = words.slice(n).join(' ');
        const subject = subjectOf(start, labels, topic);
        if (
          !subject ||
          /^(?:looks|seems|sounds|feels|tastes|was|went|did|obviously|probably|only|or|because|but|might|just|is|are|can|has|have|in|on|for|win|from|stuff|know|are|think|or|like|not|of|means?)\b/.test(
            verb,
          )
        )
          continue;
        const recognized = labels.includes(subject) || pronoun.test(start);
        const single = /^[a-z-]{3,}s\b/.test(verb);
        const many = /^(?:all|no) /.test(chunk) || start === 'they' || (recognized && start !== subject);
        if (!single && !many) continue;
        if (
          !recognized &&
          !(n === 1 && (chunk !== stem || (single && verb.includes(' ')))) &&
          !(single && chunk !== stem && n <= 3 && !start.split(' ').some((word) => /s$/.test(word)))
        )
          continue;
        const chosen =
          (many || singular(subject) !== subject) && !recognized && (!single || many) ? singular(subject) : subject;
        if (!allowedSubject(chosen)) continue;
        topic = chosen;
        list = predicates('can ' + verb, false);
        found = list.length > 0;
        if (/^no /.test(chunk)) for (const term of list) term[2] = true;
      }
      if (
        !found &&
        topic &&
        pending &&
        !/^(?:yes|no|ok|maybe|what|why|never mind|who|how|thanks|nah|sure|lol|yeah|hey|great|hello|right|good|nice|not sure|idk|skip|stop|wrong|whatever|alright|bye|today|nothing|huh|that|anyway|interesting|cool|haha|tomorrow|the other|now|wow)\b/.test(
          chunk,
        )
      ) {
        const pred = predicate(chunk, false, pending);
        if (pred) list.push(pred);
      }
    }
    if (topic)
      for (const pred of list) {
        if (topic !== pred[1] || pred[0] !== 'kind') result.push([topic, ...pred]);
        if (result.length === 6) return result;
      }
  }
  return result;
}
