// Ground an imaginary use or a comparison in facts a pilot actually heard.
// A proposed combination is a conversation topic. It never enters the graph.
import { conceptTraits, type Concepts } from './commandConcept.ts';
import { article, capital } from './commandConceptGrammar.ts';
import { cast } from './commandCasualWorld.ts';

export type Idea = [first: string, second: string];
const creative =
  /\b(?:invent|combine|blend|put together|mix|mash up|design|come up with|make something|make up|build something|pair up|cross between|new use|use together|work together)\b/;
const likes =
  /\b(?:your (?:opinion|thoughts?) (?:on|about|of)|(?:what |how )?(?:would|do|could) you (?:want|like|feel about|think (?:about|of)|pick|prefer|choose|try|keep|take|bring|buy|own|rather)|would you use|imagine (?:having|owning|finding)|if you had)\b/;
const explain =
  /^(?:(?:but|ok|so|wait|and|yeah) )?(?:why|why that|why those|what do you mean|how would (?:that|it) work|explain|go on|then what|what else|how come|how so|say more|what could go wrong|what if (?:that|it) fails|how would you test (?:that|it)|what about the other way|the other way|in reverse|reverse it|backwards|another idea|try again|another one|try something else)[.?! ]*$/;
const compare = /\b(?:compare|different|alike|have in common|difference between|versus|vs)\b/;
const ability = (items: string[]) => items.find((row) => row.startsWith('can ')) ?? items[0]!;
const best = (items: string[]) => ability(items).replace(/^can /, '');
const describe = (thing: string) => article(thing);
export function imagineKnown(state: Concepts, prior: Idea | undefined, line: string, id: number, turn: number) {
  const resume = prior && explain.test(line);
  // Only an invitation can start an invention. “A brush can mix paints”
  // teaches a skill, even though “mix” can also begin a creative request.
  const request = line.replace(
    /^(?:(?:ok|please|so|hey|well|now|let's|try to|try|can you|would you|could you|can we|could we|help me|how would you|how could we|how would we|what if (?:you|we)|what happens if (?:you|we))[, ]+)+/,
    '',
  );
  const invent =
    creative.exec(request)?.index === 0 ||
    (/^(?:what|how) (?:could|would|can) (?:i|we|you|they) .*/.test(request) && creative.test(request));
  const pair =
    compare.exec(request)?.index === 0 ||
    (compare.test(request) && (/^(?:what|how|are|do|would|is)\b/.test(request) || /\b(?:versus|vs)\b/.test(request)));
  if (!resume && !invent && !pair && !likes.test(line)) return;
  if (!state.facts.length) return;
  const voice = cast(id, turn);
  const subjects = [...new Set(state.facts.map((fact) => fact[0]))];
  const names = resume
    ? prior
    : [...subjects]
        .sort((a, b) => b.length - a.length)
        .filter(
          (word) =>
            (' ' + line.replace(/[^a-z0-9'-]+/g, ' ') + ' ').includes(' ' + word + ' ') ||
            (' ' + line.replace(/[^a-z0-9'-]+/g, ' ') + ' ').includes(' ' + word + 's '),
        );
  if (
    !names.length &&
    invent &&
    /\b(?:what (?:you|i) (?:learned|taught)|those|ideas|something (?:new|different)|our words|your notes)\b/.test(line)
  )
    names.push(
      ...subjects.filter((word) => state.facts.some((note) => note[0] === word && note[1] === 'can' && !note[3])),
    );
  const x = names[0] && conceptTraits(state, names[0]);
  if (!x) return;
  const other = names.find((word) => word !== x.subject && !x.subject.includes(word));
  const y = other ? conceptTraits(state, other) : undefined;
  const first = describe(x.subject);
  const what = ability(x.facts);
  const idea: Idea = [x.subject, y?.subject ?? ''];
  const say = (text: string) => ({ text, idea, subject: x.subject, kind: 'idea' });
  if (resume && y) {
    if (what.startsWith('can ') && ability(y.facts).startsWith('can ')) {
      if (/go wrong|fails|test /.test(line)) {
        return say(
          'What if we could still ' +
            best(x.facts) +
            ' but lost the ability to ' +
            best(y.facts) +
            '? I’d keep ' +
            describe(y.subject) +
            ' around as a backup.',
        );
      }
      if (/reverse|other way|backwards|another|try /.test(line)) {
        const swap: Idea = [y.subject, x.subject];
        return {
          ...say('Okay, we ' + best(y.facts) + ' first. Then we ' + best(x.facts) + '. Which part would you change?'),
          idea: swap,
          subject: y.subject,
        };
      }
      return say(
        'I’d try to ' + best(x.facts) + ' first, then ' + best(y.facts) + '. Would it still work the other way around?',
      );
    }
    return say(
      'I’m going on two things. ' +
        capital(first) +
        ' ' +
        what +
        ', and ' +
        describe(y.subject) +
        ' ' +
        ability(y.facts) +
        '. I’d test it before betting on it.',
    );
  }
  if (y) {
    const second = describe(y.subject);
    const common = x.facts.find((word) => y.facts.includes(word));
    if (pair) {
      if (common) return say('Here’s the link. Each one ' + common + '. That’s as far as I can tell.');
      return say(
        capital(first) +
          ' ' +
          what +
          '. ' +
          capital(second) +
          ' ' +
          ability(y.facts) +
          '. I don’t know whether they share either trait.',
      );
    }
    if (invent) {
      const hybrid = capital(x.subject.split(' ')[0]!) + '-' + y.subject.split(' ').at(-1)!;
      const predicate =
        what.startsWith('can ') && ability(y.facts).startsWith('can ')
          ? what + ' and ' + best(y.facts)
          : what + ' and ' + ability(y.facts);
      if (what === ability(y.facts))
        return say('Both could do the same job if each one ' + what + '. I’d try one as a backup for the other.');
      return say(
        voice.pick(
          'invention',
          'Call it the ' + hybrid + '. Imagine something that ' + predicate + '. What would break first?',
          'The ' + hybrid + '. If it ' + predicate + ', what do you think we could use it for?',
          'I’d put the two together. Something that ' + predicate + '. I’d call it the ' + hybrid + '.',
        ),
      );
    }
    const [chosen, detail] =
      voice.appetite(x.subject) > voice.appetite(y.subject) ? [first, what] : [second, ability(y.facts)];
    return say('I’d go with ' + chosen + '. I heard it ' + detail + '. What would you pick?');
  }
  if (resume) {
    const detail = x.facts.find((word) => word !== what);
    return say(
      detail
        ? 'One more thing. It ' + detail + '. Does that change how you’d use it?'
        : 'All I know is that it ' + what + '. I’m guessing about the rest.',
    );
  }
  const ending = voice.pick(
    'trial',
    'What’s the catch?',
    'Would you trust one?',
    'You’d have to show me how it works.',
    'What would you do with one?',
  );
  if (what.startsWith('can ')) return say('If ' + first + ' ' + what + ', I’d want to see that for myself. ' + ending);
  return say('I heard ' + first + ' ' + what + '. ' + ending);
}
