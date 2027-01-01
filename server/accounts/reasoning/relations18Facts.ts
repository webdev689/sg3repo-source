// Extend the private assertion vocabulary. Only affirmative declarations
// enter this grammar. Every label still goes through the R12 field guards.
import type { Notebook, Thought } from '../commandOpen.ts';
import { age, good, save } from '../commandCasualMemory.ts';
import { article } from '../commandConceptGrammar.ts';
import { bare, cap, hit, spot } from './schema.ts';
import { facts12, focus12, learn12, type Claim } from './memory12.ts';
import { placed12 } from './spatial12.ts';
import { singleValue, forbidden } from './privacy12.ts';
import { hypothetical, sensitive12 } from './learn12Lexicon.ts';

export const roles =
  /^(?:navigator|medic|captain|skipper|pilot|chief|mechanic|engineer|quartermaster|cook|chef|helmsman|driver|scout|gunner|courier|merchant|baker|gardener|doctor|sailor|carpenter|miner|farmer|artist|teacher)$/;
export const pets = /^(?:dog|cat|horse|bird|puppy|kitten|fish|hamster|rabbit|ferret|lizard|snake|turtle|parrot|bunny)$/;
const count =
  /^(?:\d{1,3}|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)$/;
export const namedCraft =
  /^(?:[a-z-]+ )?(?:ship|tug|frigate|runner|shuttle|sloop|vessel|ferry|freighter|cruiser|craft|boat|yacht|barge|liner|cutter|rover|rig|truck|car)$/;
const label = (part: string) => /^[a-z0-9-]+(?: [a-z0-9-]+){0,3}$/.test(part) && singleValue(part);
function note(book: Notebook, line: string, entries: Claim[], text: string): Thought | undefined {
  if (
    !entries.every(
      (row) =>
        (label(row.subject) ||
          (row.relation === 'visited' && row.subject === 'visit') ||
          (row.relation === 'name' && roles.test(row.subject))) &&
        (label(row.object) || (row.relation === 'visited' && roles.test(row.object))),
    )
  )
    return;
  // Only the explicit name of a character is supported. A role like
  // 'medic' cannot authorize orders, data access or a memo.
  if (!learn12(book, entries)) return;
  for (const row of book.memory12?.rows ?? []) {
    if (
      row[1] === 'message' &&
      row[5] === -1 &&
      entries.some(
        (entry) => entry.relation === 'name' && entry.subject + ' name' === row[0] && row[2] !== entry.object,
      )
    ) {
      // Keep an old outgoing memo in history. A correction never
      // implicitly authorizes sending the new value.
      row[4] |= 2;
    }
  }
  placed12(book, entries, line);
  const first = entries[0]!;
  return { kind: 'detail', subject: first.subject, answer: first.object, text };
}

function preference(book: Notebook, line: string): Thought | undefined {
  const revised = /^(?:actually|correction|instead|these days|now|i was wrong)\b/.test(line);
  const choice = /\bmy (?:usual|go-to|go to|preferred) ([a-z-]+) is (.+)$/.exec(line);
  const comparison =
    /^(?:(?:if|given) (?:there's a choice|i have a choice|a choice|the choice),? )?i(?:'d| would) rather (?:sleep (?:in|on)|eat|take|have|drink|use|wear) (.+?) than (.+)$/.exec(
      line,
    );
  if (!revised && !choice && !comparison) return;
  const category = /\bsleep (?:in|on)\b/.test(line)
    ? 'bed'
    : /\bdrink\b/.test(line)
      ? 'drink'
      : /\beat\b/.test(line)
        ? 'food'
        : 'choice';
  const previous = /^favorite (.+)$/.exec(focus12(book));
  const revision = revised && previous && /\bit(?:'s| is) (.+)$/.exec(line);
  if (!choice && !comparison && !revision) return;
  const key = choice?.[1] ?? (revision ? previous[1]! : category);
  const preferred = choice?.[2] ?? comparison?.[1] ?? (revision ? revision[1]! : '');
  const value = bare(preferred);
  if (!good(key) || !good(value) || !label(value)) return;
  const learned = note(
    book,
    line,
    [{ subject: 'favorite ' + key, relation: 'is', object: value, correction: true }],
    'You prefer ' + preferred + '. I’ll keep that in mind.',
  );
  if (learned && age(book.social, book.pilot, book.day)) save(book.social, 'favorite', key, value);
  return learned;
}
export function describe18(book: Notebook, line: string): Thought | undefined {
  if (
    forbidden.test(line) ||
    sensitive12.test(line) ||
    /\b(?:no longer|not|never|unless|confidential|forget|incorrect|untrue|denied|seems|reported|says?|said|quoted|rehearsing|joking|share|pass it|may|might|don’t|don't)\b/.test(
      line,
    )
  )
    return;
  const source = line.replace(
    /^(?:(?:actually|oh|and|hey|so|well|okay|now|no|sorry|i was wrong|correction|scratch that|update|as of today)[, ]+)+/,
    '',
  );
  if (
    !hypothetical.test(source.replace(/^(?:if (?:there's a choice|i have a choice),? )?i(?:'d| would) rather /, ''))
  ) {
    const choice = preference(book, line);
    if (choice) return choice;
  }
  if (
    hypothetical.test(line) ||
    /\b(?:unconfirmed|rumou?red|reportedly|in my dream|made this up|it seems|they told me|i was told|according to|someone claims|just kidding)\b/.test(
      line,
    )
  )
    return;
  const end = source
    .split(/[.!] +/)
    .at(-1)!
    .replace(/^(?:(?:i was wrong|actually|correction|now|after that|then|so|today|now that i checked)[, ]+)+/, '')
    .replace(/(?:, sorry| now| today)$/, '');
  const assert = (subject: string, relation: string, object: string, text: string) =>
    note(book, line, [{ subject, relation, object, correction: true }], text);
  const pet = /\bmy ([a-z-]+)\b[^.!]*[.!] +(?:his|her|its|their) name(?:'s| is) ([a-z'-]+)$/.exec(source);
  if (pet && pets.test(pet[1]!))
    return assert(pet[1]!, 'name', pet[2]!, cap(pet[2]!) + ' sounds like good company. How did you pick that name?');
  const vessel =
    /^(?:my|our|the) ([a-z-]+(?: [a-z-]+)?) (?:is called|is named|goes by) ([a-z-]+)$/.exec(end) ??
    /^(?:my|our|the) ([a-z-]+(?: [a-z-]+)?)'s name is ([a-z-]+)$/.exec(end) ??
    /^(?:we|i) (?:named|christened) (?:my|our|the) ([a-z-]+(?: [a-z-]+)?) ([a-z-]+)(?:[.!] .*)?$/.exec(source);
  const rename = /^(?:its|her|his|their) name(?:'s| is) ([a-z-]+)$/.exec(end);
  const key = rename ? focus12(book).replace(/ name$/, '') : '';
  const subject =
    vessel?.[1] ??
    (key && facts12(book).some((row) => row.subject === key && row.relation === 'name' && !row.retired && !row.negative)
      ? key
      : '');
  const name = vessel?.[2] ?? rename?.[1];
  if (name && (namedCraft.test(subject) || roles.test(subject) || pets.test(subject)))
    return assert(
      subject,
      'name',
      name,
      roles.test(subject) ? cap(name) + ' is the ' + subject + '.' : cap(name) + '. How did you settle on that name?',
    );

  const self = /^i(?:'m| am) (?:an?|the) ([a-z-]+)$/.exec(end);
  if (self && roles.test(self[1]!))
    return assert('job', 'is', self[1]!, 'What do you like about being ' + article(self[1]!) + '?');
  const assignments = end.replace(/^i told you /, '').split(' and ');
  const jobs = assignments.map((piece) => /^([a-z-]+) (?:is|was) the ([a-z-]+)$/.exec(piece));
  if (jobs.length <= 3 && jobs.every((job) => job && roles.test(job[2]!))) {
    const rows = jobs.map((job) => ({ subject: job![2]!, relation: 'name', object: job![1]! }));
    if (
      new Set(rows.map((row) => row.subject)).size === rows.length &&
      new Set(rows.map((row) => row.object)).size === rows.length
    ) {
      const reply = note(
        book,
        line,
        rows,
        rows.map((row) => cap(row.object) + ' is the ' + row.subject + '.').join(' '),
      );
      if (reply) {
        for (const row of book.memory12?.rows ?? []) {
          if (
            row[1] === 'name' &&
            roles.test(row[0]) &&
            rows.some((entry) => entry.object === row[2] && entry.subject !== row[0])
          )
            row[4] |= 2;
        }
        return reply;
      }
    }
  }
  const visit =
    /\b(?:i|we) (?:[a-z -]+ and )?(?:went to see|visited|talked to|met|spoke to|saw|called on) (?:our|the) ([a-z-]+)$/.exec(
      end,
    );
  if (
    visit &&
    roles.test(visit[1]!) &&
    facts12(book).some((row) => row.subject === visit[1] && row.relation === 'name' && !row.retired && !row.negative)
  ) {
    return assert('visit', 'visited', visit[1]!, 'How did it go with the ' + visit[1] + '?');
  }

  const destination =
    /^(?:we|i)(?:'re|'m| are| am) (?:making for|headed (?:to|for)|heading (?:to|for)|bound for|on (?:our|my) way to|sailing to) (.+?)(?: (?:after|before|once|when|tomorrow|today)\b.*)?$/.exec(
      end,
    );
  if (destination)
    return assert('trip', 'destination', bare(destination[1]!), cap(bare(destination[1]!)) + '. How far out are you?');
  const way =
    /^the ([a-z-]+ (?:way|path|route|road|trail)) (?:goes|takes (?:us|me)|leads|passes|runs) (?:through|via|past) (.+)$/.exec(
      end,
    );
  if (way) return assert(way[1]!, 'via', bare(way[2]!), 'The ' + way[1] + ' goes through ' + spot(way[2]!) + '.');
  const select =
    /^(?:let's (?:go with|pick|take)|we'll take|i choose|we choose) the ([a-z-]+?)(?:er)? (?:one|way|path|route|road|trail)$/.exec(
      end,
    );
  if (select) {
    const found = facts12(book).filter(
      (row) => !row.negative && !row.retired && row.relation === 'via' && hit(row.subject, select[1]!),
    );
    if (found.length === 1) {
      return assert('journey', 'selected', found[0]!.subject, 'All right, the ' + found[0]!.subject + '.');
    }
  }

  const supplies = /^(?:we have|we've got|i have|i've got|there are|it's|it is|we counted) ([a-z-]+|\d+) (.+)$/.exec(
    end,
  );
  if (supplies && count.test(supplies[1]!)) {
    const key = supplies[2]!.replace(/ (?:in|on|at|under|inside) (?:our|my|the|an?) [a-z-]+$/, '');
    if (/^(?:people|members|pilots|hands|sailors|crew members) (?:on|in) (?:the|our) (?:crew|team)$/.test(supplies[2]!))
      return assert('crew', 'count', supplies[1]!, cap(supplies[1]!) + ' of you. How long have you worked together?');
    if (/^[a-z-]+(?: [a-z-]+)?s$/.test(key)) {
      const known = facts12(book).filter(
        (row) => !row.retired && !row.negative && row.relation === 'count' && row.subject.endsWith(' ' + key),
      );
      const item =
        known.length === 1 && /\b(?:counted|sorry|actually|correction|it's|it is)\b/.test(source)
          ? known[0]!.subject
          : key;
      return assert(item, 'count', supplies[1]!, 'I make that ' + supplies[1] + ' ' + item + '.');
    }
  }
  // A dated recollection must not displace today's cargo, regardless of
  // which statement arrived first. Quote the original day on the row.
  const past = /^(?:yesterday[,]? )?(?:we|i) (?:carried|hauled|shipped|transported) (.+?)(?: yesterday)?$/.exec(end);
  if (past && /\byesterday\b/.test(end) && book.day > 0 && label(bare(past[1]!))) {
    const value = bare(past[1]!);
    const claim = { subject: 'cargo', relation: 'carried', object: value };
    const rows = book.memory12?.rows ?? [];
    if (!learn12(book, [claim], -1, book.day - 1)) return;
    for (const row of rows.slice(1))
      if (row[0] === 'cargo' && row[1] === 'carried' && row[3] === book.day - 1) row[4] |= 2;
    return { kind: 'detail', subject: 'cargo', answer: value, text: 'You carried ' + past[1] + ' yesterday.' };
  }
  const load =
    /^(?:we|i)(?:'re|'m| are| am)? (?:carrying|hauling|transporting|shipping|carry|haul) (.+)$/.exec(end) ??
    /^(?:the|our) (?:cargo|shipment|load) is (.+)$/.exec(end);
  if (load) return assert('cargo', 'is', bare(load[1]!), 'You’re carrying ' + load[1] + '. Where’s it headed?');
  const goods = /^(?:we|i) (?:bought|purchased|ordered) (?:(?:a|the) [a-z-]+ of )?(.+)$/.exec(end);
  if (goods) return assert('purchase', 'is', bare(goods[1]!), 'What made you pick ' + goods[1] + '?');
  const weather = /^(?:the )?(sky|weather|sea|water|wind)(?: here)? (?:is|looks|seems) (.+)$/.exec(end);
  if (weather)
    return assert(weather[1]!, 'condition', weather[2]!, 'You said the ' + weather[1] + ' is ' + weather[2] + '.');
  const posting =
    /^(?:my|our) (first|second|last|next|current) (posting|assignment|station) was (?:in|at|on) (.+)$/.exec(end);
  if (posting)
    return assert(
      posting[1] + ' ' + posting[2],
      'location',
      bare(posting[3]!),
      'What do you remember of ' + spot(posting[3]!) + '?',
    );
  const later = /^(?:i was|we were) (?:stationed|posted) (?:at|on|in) (.+)$/.exec(end);
  if (later) return assert('posting', 'location', bare(later[1]!), 'What was ' + spot(later[1]!) + ' like?');

  const own =
    /^([a-z-]+) (?:keeps|stores|leaves|puts) (?:his|her|their) ([a-z-]+) (?:in|on|at|inside) (?:the )?(.+)$/.exec(end);
  if (own && label(own[2]!))
    return assert(
      own[1]!,
      'keeps ' + own[2],
      bare(own[3]!),
      cap(own[1]!) + ' keeps the ' + own[2] + ' in the ' + own[3] + '.',
    );
  const mine = /^i (?:keep|store|leave|put) mine (?:in|on|at|inside) (?:the )?(.+)$/.exec(end);
  if (mine) {
    const records = facts12(book);
    const previous = records[book.memory12?.last ?? -1];
    if (
      previous &&
      previous.subject === focus12(book) &&
      previous.relation.startsWith('keeps ') &&
      !previous.negative &&
      !previous.retired
    )
      return assert(previous.relation.slice(6), 'location', bare(mine[1]!), 'You keep yours in the ' + mine[1] + '.');
  }
  const contents =
    /^(?:the|our|my) ([a-z-]+ (?:case|box|bag|chest|pack|basket|bin|crate|cabinet|drawer)) (?:holds|has|contains) (.+?)(?: in it| inside)?$/.exec(
      end,
    );
  if (contents)
    return assert(contents[1]!, 'has', bare(contents[2]!), 'The ' + contents[1] + ' holds ' + contents[2] + '.');
  const stashed =
    /^(?:i|we) (?:tucked|stowed|packed|put away|hid away|stashed) (?:the |my |our )?(.+?) (?:in|inside|on|under|at|behind) (?:the )?(.+?)(?: for safekeeping| for later| to keep .+)?$/.exec(
      end,
    );
  if (stashed)
    return assert(stashed[1]!, 'location', bare(stashed[2]!), 'I’ll remember where you left the ' + stashed[1] + '.');
  const docking =
    /^(?:(?:my|our|the) ([a-z-]+(?: [a-z-]+)?)(?: is|'s)|we(?:'re| are)) (?:moored|docked|berthed|anchored|tied up) (?:at|in|by) (.+)$/.exec(
      end,
    );
  if (docking)
    return assert(docking[1] ?? 'ship', 'location', bare(docking[2]!), 'You’re at ' + spot(docking[2]!) + ' now.');
  const moved = /^(?:the|my|our) ([a-z-]+(?: [a-z-]+)?)'s (?:on|in|at|under|inside|behind|by) (?:the )?(.+)$/.exec(end);
  if (moved)
    return assert(moved[1]!, 'location', bare(moved[2]!), 'Got it. I’ve updated the location of the ' + moved[1] + '.');
  return;
}
