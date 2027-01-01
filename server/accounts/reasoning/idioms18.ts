// A spoken example can name the conventional thing first or the local term
// first. Collapse both forms into the existing dictionary before saving them.
// In particular, speakers' names and complete reported sentences need not be
// copied into a second store.
import { bare, cap } from './schema.ts';
import { many, ing } from './speech16Morph.ts';
import type { Notebook, Thought } from '../commandOpen.ts';
import { facts12, remove12 } from './memory12.ts';

const words =
  /^(?:my|our|their|the|a) (?:word|saying|phrase|expression|nickname|term|slang|shorthand) for (.+?) (?:is|was|would be) (.+)$/;
const called = /^(.+?) (?:is|was|used to be) (?:called|known as|nicknamed|referred to as) (.+)$/;
const means =
  /^(.+?) (?:is|was|used to be) (?:my |our |their |the |a )(?:word|term|expression|phrase|slang|shorthand|nickname) for (.+)$/;
// These require a speech verb and a marker describing how to interpret the
// quotation. Mere repetition of a line is not a teaching event.
const saying =
  /^(?:the |our |my )?([a-z-]+(?: [a-z-]+)?) (?:here |there )?(?:used to |would |often )?(?:say|says|said|yell|shout|call out) (["'].+?["']) (?:when|whenever|if|instead of|to mean|for) (.+)$/;
const community =
  /^(?:a?round here|hereabouts|locally|in these parts|here)[,:] |^(?:to|for) (?:us|me|them), |^(?:back )?where (?:i|we|they) (?:grew up|come from|lived|worked), /;
const around = / (?:around here|hereabouts|in (?:my|our|their|the) (?:dialect|language|lingo|slang|jargon))$/;
const localPair = /^(.+?) (?:means|is|was|stands for|translates to) (.+)$/;
const nick =
  /^(?:we|i|they) (?:used to )?(?:call|called|nicknamed) ((?:the |an? )?[a-z-]+(?: [a-z-]+){0,3}?) (?:the |an? )(.+)$/;
// Normalize a generic household vocabulary construction, leaving requests
// about specific people subject to the ordinary privacy filter.
export function dialectContext(text: string) {
  // Remove the adverb only from a teaching clause. A question retains it
  // as a reference to the current setting.
  if (
    /^(?:a?round here|hereabouts|locally|in these parts|here)[,:] .+? (?:means|stands for|is|was|translates to) /.test(
      text,
    )
  )
    return text.replace(/^[^,:]+[,:] /, 'to us, ');

  if (
    /\b(?:aunt|uncle|grandmother|grandfather|parent|child|cousin|daughter|son|niece|nephew|relative|partner)\b/.test(
      text,
    )
  )
    return text;
  if (
    /^(?:in|among) (?:my|our) family, (?:an?|the) [a-z-]+(?: [a-z-]+){0,2} (?:is|was|means|stands for|translates to) /.test(
      text,
    )
  ) {
    return text.replace(' family,', ' household,');
  }
  if (
    /^(?:in|among) (?:my|our) family, (?:what|how|which|forget) /.test(text) ||
    /^(?:forget|what|how|which) .+ (?:in|among) (?:my|our) family$/.test(text)
  )
    return text.replace(' family', ' household');
  if (/^(?:what|how) (?:would|did|do|does) (?:my|our) family (?:call (?:a|an|the) |say )/.test(text)) {
    return text.replace(' family ', ' household ').replace(/ family (word|term|phrase)$/, ' household $1');
  }
  return text;
}
const strip = (text: string) => text.replace(/^["']|["']$/g, '').trim();
export function spokenLesson(body: string, where: string) {
  const phrase = body.replace(community, '').replace(around, '');
  const marked = phrase !== body;
  const place = where || (marked ? 'local dialect' : '');
  const pair =
    (place && /^(?:an?|the) /.test(phrase) && called.exec(phrase)) ||
    words.exec(phrase) ||
    ((marked || /^(?:we|i|they) (?:called|used to call) /.test(phrase)) && nick.exec(phrase));
  if (pair && !/^(?:our|my|his|her|their|your|it|that|this)\b/.test(pair[1]!)) {
    return { name: bare(strip(pair[2]!)), value: strip(pair[1]!), place };
  }
  const gloss =
    means.exec(phrase) ??
    (marked && !/^(?:my|our|her|his|their|your|it|that|this) /.test(phrase) ? localPair.exec(phrase) : null);
  if (gloss) return { name: bare(strip(gloss[1]!)), value: strip(gloss[2]!), place };
  const quote =
    /^(?:when|whenever) (?:the |our |my )?([a-z-]+(?: [a-z-]+)?) (?:say|says|said|shout|call out) (["'].+?["']),? (?:they|we|he|she) (?:mean|means|meant|are saying) (.+)$/.exec(
      phrase,
    ) ?? saying.exec(phrase);
  if (quote) {
    const group = quote[1]!.replace(/ (?:here|there|often|would)$/, '');
    return {
      name: bare(strip(quote[2]!)),
      value: strip(quote[3]!).replace(/^there(?:'s| is| are| was| were) /, ''),
      place: place || (group.endsWith('s') ? group : 'local dialect'),
    };
  }
  return;
}

// Distinguish a request using a learned phrase from a query about the
// physical item. An unqualified follow-up can only use the active pointer.
export function expressionUse(query: string, question: boolean) {
  const reference =
    /\b(?:(?:asks?|asked|asking|tell|tells|told) (?:me|you|us|them) to|(?:i|we|they) say (?:i|we|they) (?:need|want)|asks? for|asked for|asking for|called for|ordered|mean by|saying|actually doing|really doing|warning|warned|referring to|in (?:plain|ordinary|other) words|which (?:item|room|object)|what (?:item|object|problem)|ordinary (?:word|term|name))\b/.test(
      query,
    );
  const report =
    !question &&
    /^(?:i|we|they|he|she) (?:just )?(?:saw|heard|noticed|observed|caught|said|shouted|yelled|overheard|watched) /.test(
      query,
    );
  return { reference: question && reference, report };
}

// A reverse lookup also works in an erasure request. Delete both directions,
// including superseded entries and messages. No term is copied into the reply.
export function forgetByMeaning(book: Notebook, query: string, place: string): Thought | undefined {
  const target =
    /^(?:(?:can|could|would) you )?(?:forget|erase|remove|unlearn|delete|stop mentioning) (?:(my|our|the) )?(?:word|phrase|expression|saying|idiom) for (.+)$/.exec(
      query,
    );
  if (!target) return;
  const owner = target[1];
  const term = place
    ? target[2]!.replace(
        / (?:in|at|on|among|within|during|around|for) (?:my |our |the |an? )?[a-z-]+(?: [a-z-]+){0,2}$/,
        '',
      )
    : target[2]!;
  const value = bare(strip(term));
  const entry = (name: string, kind: string) =>
    (kind === 'glossary' || kind === 'message') && name.startsWith('word for ') && bare(name.slice(9)) === value;
  const shared = new Set(
    facts12(book)
      .filter((row) => entry(row.subject, row.relation))
      .map((row) => row.object),
  );
  const found = remove12(book, (name, kind, object) => {
    if (place) return kind === 'means at ' + place && bare(object) === value;
    if (entry(name, kind)) return owner !== 'my';
    if (kind !== 'means' || bare(object) !== value) return false;
    if (owner === 'my') return !shared.has(name);
    return owner !== 'our' || !shared.size || shared.has(name);
  });
  return found
    ? { kind: 'retire', text: 'I cleared my notes for that expression.' }
    : { kind: 'forget', text: 'I have no matching entry in this glossary.' };
}

// Style instructions apply to an utterance, not to the location where a
// speaker heard it. Keep all real scope restrictions in the lookup.
const register =
  /\bin (?:your own|other|different|fresh|simple|simpler|plain|everyday|ordinary|clear|clearer|layman's) (?:words|english|terms|language)\b/;
const rewrite =
  /\b(?:rephrase|reword|paraphrase|restate|(?:another|a different|a simpler) way to (?:say|put|word|express)|how else (?:can|could|would|do) (?:you|we|i) (?:put|say|word|express)|(?:put|say|word|explain|express|tell) .{1,72} (?:differently|another way|in a different way|(?:more )?(?:plainly|simply|clearly))|without (?:using|repeating|saying) (?:the |this |that |those )?(?:original )?(?:expression|term|phrase|saying|idiom|words?|slang|jargon))\b/;
export function rewordRequest(query: string) {
  const frame = query.replace(/"[^"]+"|(?:^| )'[^']+'/g, ' phrase ');
  // An equivalence statement teaches a translation. Only the request
  // form asks us to use one, even when the statement contains two quotes.
  if (
    /^(?!what|which|how|is |are |can |could |would ).+? (?:is|was|are|were) (?:another|a different|a simpler) way to /.test(
      query,
    )
  )
    return;
  if (!rewrite.test(frame) && !register.test(frame)) return;
  return {
    line: register.test(frame) ? query.replace(register, '').replace(/ +/g, ' ').trim() : query,
    implicit: /\b(?:it|that|this|those words|the expression|the phrase|the same thing)\b/.test(frame),
  };
}
// Use the supplied verb and its complement. Replacing one with an arbitrary
// near-synonym can change a task or turn a description into a different one.
export function rewordValue(value: string, turn: number) {
  const action = /^(?:to )?([a-z-]+) ((?:the|an?) [a-z][a-z -]*)$/.exec(value);
  if (
    action &&
    !/^(?:on|at|in|from|under|over|inside|outside|around|by|near|for|to|without|with|beside|behind|like|as|after|before|above|below|through|of|is|was|are|were|not|and|or|has|had|an?|the)$/.test(
      action[1]!,
    ) &&
    !/\b(?:and|or|if|then|unless)\b/.test(action[2]!)
  ) {
    const verb = action[1]!,
      object = action[2]!;
    if (turn % 2) return cap(object) + (many(object) ? ' need ' : ' needs ') + ing(verb) + '.';
    return 'It’s ' + object + ' they want you to ' + verb + '.';
  }
  if (/^(?:a|an|the|some) /.test(value)) return 'They’re talking about ' + value + '.';
  return 'In plain terms, it means “' + value + '”.';
}
