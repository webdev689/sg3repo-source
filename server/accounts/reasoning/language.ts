// Spoken variants resolve to an existing question. Require a known action,
// so "I wanna go home" still goes to the social listener in a new notebook.
import { trim, hit, mentions, type BaseBook } from './schema.ts';
import { label } from '../commandMechanismGraph.ts';
const filler =
  /^(?:(?:listen|honestly|ok|okay|so|hey|yo|man|bro|dude|right|well|look|hmm|uh|um|lol|alright|random question|quick question|out of curiosity|just wondering|let me ask you something|remind me again)[.,! ]+)+/;
const shorten = (text: string) => text.replace(/\b(?:the|an?|some|just|really) /g, '').replace(/\b(\w{4,})s\b/g, '$1');
const intent =
  /^(?:(?:what if|if|say|suppose|imagine|let's say|lets say|assuming) )?(?:(?:i|we|you) (?:had|have|got|gotta|wanted|need|needed|want|would like|really need|am trying|were trying|was trying)(?: to)?|i(?:'m|m) (?:trying|looking) to|i(?:'d| would) like to|i wanna|we wanna|trying to|gotta|need to|any way to|is there (?:anything|a way) (?:that )?(?:can|to)|anything (?:here )?(?:that )?(?:can|to|to help me)|what (?:should|could|can|would) (?:i|we|you) (?:pick|use|bring|choose|recommend|take|grab) (?:for|to)|what(?:'s| is) (?:good|best) for|which .+? would (?:let|help) (?:me|us)) (.+)$/;
export function natural(book: BaseBook, line: string) {
  if (/^(?:when i say|if i say|by) /.test(trim(line)) || book.words.some(([word]) => hit(trim(line), word)))
    return line;
  const query = trim(line)
    .replace(filler, '')
    .replace(/[, ]+(?:pls|please|lol|tho|again|man|dude|bro|for me)$/, '');
  if (!query) return line;
  const goal = intent.exec(query);
  if (goal) {
    const action = goal[1]!
      .split(/[.?!,;]/)[0]!
      .replace(/(?: in a hurry| right now| quickly| asap| though| somehow)$/, '');
    const known = book.facts.facts.filter((row) => row[1] === 'can');
    const target = shorten(action);
    const exact = known.find((row) => shorten(row[2]) === target);
    if (exact) return 'what can ' + exact[2] + '?';
    if (known.some((row) => hit(target, shorten(row[2])))) return 'what can ' + action + '?';
  }
  if (
    !line.includes('?') &&
    !/\b(?:probably|maybe|or|might|if|possibly|guess|perhaps|think|i|we|my|you|someone|something|probably|suppose|what|where|how|why|who|could|would|pretend|imagine|say)\b/.test(
      query,
    )
  ) {
    const needs =
      /^(.+?) (?:can(?:not|'t|t) (?:run|work|operate|function|start|open|move|fly|survive) without|only (?:works|runs|functions|operates) (?:on|with)|gets all (?:its|of its) power from|depends entirely on|relies solely on|is completely dependent on) (.+)$/.exec(
        query,
      );
    const lost = /^without (.+?), (.+?) (?:stops working|fails|goes offline|can't (?:run|function|start|work))$/.exec(
      query,
    );
    if (needs || lost) {
      const subject = (needs?.[1] ?? lost![2]!).replace(/^(?:the|an?) /, '');
      const part = (needs?.[2] ?? lost![1]!).replace(/^(?:the|an?) /, '');
      if (label(subject) && label(part)) return subject + ' needs ' + part + '.';
    }
  }
  if (!book.facts.facts.length) return line;
  const names = mentions(
    query,
    book.facts.facts.map((row) => row[0]),
  );
  const name =
    names.length === 1
      ? names[0]
      : names.length === 0 && book.domain === 'concept' && /\b(?:it|this thing|that one)\b/.test(query)
        ? book.facts.focus
        : undefined;
  if (name) {
    if (
      /^(?:what|which) (?:colou?r|shade|hue) (?:did i (?:say|tell you)|was|would|is)|^what(?:'s| was| is) (?:the )?colou?r of/.test(
        query,
      )
    )
      return 'what color is ' + name + '?';
    if (
      /^(?:give me (?:a |the )?(?:rundown|recap|summary|lowdown) (?:of|on)|what (?:was|is) (?:that|the deal with)|what(?:'s| was| is) (?:the )?(?:deal|story) (?:with|on)|remind me (?:of|about|what)|refresh my memory (?:about|on)|what (?:all )?(?:have i|did i|had i) (?:teach|tell|taught|told) (?:you|ya) (?:about|regarding)|what (?:do we|have we) (?:know|learned) about)\b/.test(
        query,
      )
    )
      return 'tell me about ' + name + '?';
    if (
      /^(?:what(?:'s| is| are| was)? .+? (?:good for|good at|used for|capable of|useful for)|(?:how (?:can|would|do) (?:i|we|you) use|what can (?:i|we|you) do with|what (?:was|is) the point of|what did (?:it|.+?) do)\b)/.test(
        query,
      )
    )
      return 'what can ' + name + ' do?';
    if (
      /^(?:(?:no|nah|wait|oops|sorry|nope)[, ]+)?(?:i meant|i mean|correction)[, ]+/.test(query) &&
      /\b(?:is|can|has|cannot)\b/.test(query)
    )
      return 'actually, ' + query.replace(/^.*?(?:i meant|i mean|correction)[, ]+/, '') + '.';
    if (/^(?:what|who|where|why|which|is|does|can|how|could|when) /.test(query) && query !== trim(line))
      return query + '?';
  }
  return line;
}
