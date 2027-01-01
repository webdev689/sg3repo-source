// Questions can refer to earlier turns by role, description or position in
// a pair. Only resolve a unique candidate. Never turn a guess into a fact.
import type { Notebook, Thought } from '../commandOpen.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { article } from '../commandConceptGrammar.ts';
import { bare, cap, hit, mentions, trim, unique } from './schema.ts';
import { facts12, focus12, point12, type Fact } from './memory12.ts';
import { singleValue } from './privacy12.ts';
import { describe18, pets, roles, namedCraft } from './relations18Facts.ts';
import { spatial12 } from './spatial12.ts';
import { objects18 } from './relations18Objects.ts';
import { playTurn } from './play.ts';
import { blank } from './bridge.ts';
import { safe } from './imagine14Model.ts';
import { world, worldTurn } from './world.ts';
import { scene, location, place, path } from './worldScene.ts';

const ambiguity = (): Thought => ({ kind: 'clarify', text: 'I can think of more than one. Which did you mean?' });
const story =
  /\b(?:in|for|from|during) (?:a |an |my |our |the |this |that |little |bedtime |short )*(?:tale|play|story|game|scene|roleplay)\b/;
const reality = /\b(?:real|really|actually|actual|out of character|reality|over|enough|forget|back to normal)\b/;
const nameRequest = /\b(?:called|named?|names|naming|call|nickname|christen)\b/;
const roleRequest = /\b(?:job|role|occupation|position|profession|title|what do i do|who am i)\b/;
const gameOver =
  /^(?:(?:that|this)(?:'s| is) enough of (?:the |that )?|end (?:the |our )?|forget (?:the |that )?|(?:the )?)(?:story|game|scene|roleplay|play)(?:(?:'s| is) (?:over|done))?$/;
function fictional(book: Notebook, query: string, asking: boolean): Thought | undefined {
  const frame = book.extra11?.play;
  if (asking) {
    if (!frame?.actor || !story.test(query) || reality.test(query)) return;
    const object =
      roleRequest.test(query) && frame.form === 'role' ? bare(frame.actor) : nameRequest.test(query) ? frame.name : '';
    if (!object) return;
    return {
      kind: 'scene',
      text: 'In the ' + (frame.form === 'role' ? 'game' : 'story') + ', ' + cap(object) + '.',
      answer: object,
    };
  }
  if (
    frame?.actor &&
    !frame.active &&
    query !== 'end roleplay' &&
    gameOver.test(query) &&
    /\b(?:enough|end|over|done|forget)\b/.test(query)
  ) {
    book.extra11!.play = blank().play;
    return { kind: 'scenePause', text: 'All right. Back to reality.' };
  }
  if (!/\b(?:let's say|pretend|imagine|suppose|for this .+ game|in this .+ story)\b/.test(query)) return;
  const line = query
    .replace(story, '')
    .replace(/^[ ,]+/, '')
    .replace(/^(?:(?:let's |let us )?(?:pretend|imagine|suppose|say) (?:that )?)/, '')
    .trim();
  const name = /^(?:my|our|the) ([a-z-]+(?: [a-z-]+)?) (?:is|was|were) (?:named|called) ([a-z-]+)$/.exec(line);
  const role = /^i(?:'m| am| was| were) (?:an?|the) ([a-z-]+)$/.exec(line);
  const subject = name?.[1] ?? role?.[1];
  if (!subject || !singleValue(subject) || (name && !singleValue(name[2]!))) return;
  // Reuse the play frame and its label constraints. No character, prop
  // or imaginary title goes to facts, private mail or shared vocabulary.
  const extra = book.extra11 ?? blank();
  const scene = { ...extra.play };
  const cue = name ? 'tell me a story about a ' + subject + ' named ' + name[2] : 'pretend you are a ' + subject;
  if (!playTurn(scene, book.pilot, book.day, cue) || bare(scene.actor) !== subject || (name && scene.name !== name[2]))
    return;
  extra.play = scene;
  book.extra11 = extra;
  return {
    kind: 'scene',
    text: name
      ? 'For the story, the ' + subject + ' is ' + cap(scene.name) + '.'
      : 'In this game, you’re playing the ' + subject + '.',
  };
}

function containers(query: string, rows: Fact[]) {
  const candidates = rows.filter((row) => row.relation === 'has' && row.subject.includes(' '));
  if (!/\bother (?:one|case|bag|box|container|basket|drawer|crate|bin|chest|pack|cabinet)\b/.test(query)) return;
  const excluded = candidates.filter((row) => hit(query, row.subject.split(' ')[0]!));
  if (excluded.length !== 1) return;
  const category = excluded[0]!.subject.split(' ').at(-1);
  return candidates.filter((row) => row !== excluded[0] && row.subject.split(' ').at(-1) === category);
}

function phrase(row: Fact) {
  const { relation, subject, object } = row;
  if (relation === 'name' && roles.test(subject)) return cap(object) + ' is the ' + subject + '.';
  if (relation === 'name') return 'You called the ' + subject + ' ' + cap(object) + '.';
  if (relation === 'via') return 'The ' + subject + ' passes through ' + cap(object) + '.';
  if (relation === 'count')
    return subject === 'crew'
      ? 'You said there were ' + object + ' of you.'
      : 'You counted ' + object + ' ' + subject + '.';
  if (relation === 'location') return 'You said “' + cap(object) + '”.';
  if (subject.startsWith('favorite ')) return 'You said your ' + subject + ' was ' + object + '.';
  if (subject === 'purchase') return 'You bought ' + object + '.';
  if (relation === 'carried') return 'You carried ' + object + ' that day.';
  if (subject === 'cargo') return 'You said you were carrying ' + object + '.';
  if (subject === 'job') return 'You said you were ' + article(object) + '.';
  return cap(object) + '.';
}
function shortReference(book: Notebook, query: string): Thought | undefined {
  if (!book.memory12) return;
  const all = facts12(book);
  const records = all.filter(
    (row) => !row.negative && !row.retired && row.relation !== 'message' && row.source === undefined,
  );
  const focus = focus12(book);
  const answer = (rows: Fact[]): Thought | undefined => {
    if (!rows.length) return;
    if (unique(rows.map((row) => row.object)).length !== 1) return ambiguity();
    const row = rows[0]!;
    point12(book, row.subject, all.indexOf(row));
    const text = /\b(?:just|only|one word|one name)\b/.test(query) ? cap(row.object) + '.' : phrase(row);
    return { kind: 'recall', subject: row.subject, answer: row.object, text };
  };
  const slot = (subject: string, relation: string) =>
    answer(records.filter((row) => row.subject === subject && row.relation === relation));
  if (/\b(?:favorite|favourite|my usual|my go-to|pick|prefer|choose)\b/.test(query) && /\b(?:my|i|me)\b/.test(query)) {
    const preferred = records.filter(
      (row) => row.subject.startsWith('favorite ') && row.relation === 'is' && book.day - row.day <= 180,
    );
    const mention = preferred.filter((row) => hit(query, row.subject.slice(9)));
    if (mention.length && /\b(?:still|current|really|actual|now|pick|prefer|choose|just|only)\b/.test(query))
      return answer(mention);
    if (/\bmy (?:usual|go-to)\b/.test(query)) return answer(mention.length ? mention : preferred);
  }
  if (/\b(?:how many|count|quantity|size of (?:the|our) crew|crew size)\b/.test(query)) {
    const rows = records.filter(
      (row) =>
        row.relation === 'count' &&
        (hit(query, row.subject) || row.subject.split(' ').some((word) => hit(query, word) || hit(query, word + 's'))),
    );
    return answer(rows);
  }
  if (
    /\b(?:what|which)\b/.test(query) &&
    /\b(?:passing|pass|going|go|going to go|head|travel|take us) (?:through|past|via)\b/.test(query)
  ) {
    const routes = records.filter((row) => row.relation === 'via');
    const named = routes.filter((row) => hit(query, row.subject));
    const selected = records.find((row) => row.subject === 'journey' && row.relation === 'selected');
    return answer(named.length ? named : selected ? routes.filter((row) => row.subject === selected.object) : routes);
  }
  if (
    /\b(?:where|destination)\b/.test(query) &&
    /\b(?:i|we|our|us)\b/.test(query) &&
    /\b(?:bound|headed|heading|going|making for|sailing to|destination)\b/.test(query)
  )
    return slot('trip', 'destination');
  if (
    /\b(?:where|port|berth)\b/.test(query) &&
    /\b(?:docked|moored|anchored|berthed|current port|current berth)\b/.test(query)
  ) {
    const locations = records.filter((row) => row.relation === 'location');
    const names = mentions(
      query,
      locations.map((row) => row.subject),
    );
    if (names.length) return answer(locations.filter((row) => names.includes(row.subject)));
    if (/\b(?:we|us|our|i)\b/.test(query)) return slot('ship', 'location');
  }
  if (
    (/\b(?:place|where|room|location)\b/.test(query) ||
      /^(?:and|what about|how about) (?:mine|hers|his|theirs)$/.test(query)) &&
    /\b(?:mine|hers|his|theirs|keep|keeps|kept|stored|store)\b/.test(query)
  ) {
    const owned = records.filter((row) => row.relation.startsWith('keeps '));
    if (hit(query, 'mine')) {
      const items = unique(
        owned
          .filter((row) => row.subject === focus || row.relation.slice(6) === focus)
          .map((row) => row.relation.slice(6)),
      );
      if (items.length > 1) return ambiguity();
      if (items.length === 1) return spatial12(book, 'where is the ' + items[0] + '?') ?? slot(items[0]!, 'location');
    }
    const named = owned.filter((row) => hit(query, row.subject));
    if (named.length) {
      const exact = named.filter((row) => hit(query, row.relation.slice(6)));
      if (exact.length) return answer(exact);
      if (/\b(?:hers|his|theirs|it)\b/.test(query)) return answer(named);
      return;
    }
    if (/\b(?:hers|his|theirs)\b/.test(query) && focus)
      return answer(owned.filter((row) => row.subject === focus || row.relation.slice(6) === focus));
  }
  if (/\b(?:where|location)\b/.test(query) && /\b(?:extras?|spares?|backups?|reserves?)\b/.test(query)) {
    const alternatives = records.filter(
      (row) => row.relation === 'location' && /^(?:spare|extra|backup|reserve) /.test(row.subject),
    );
    const hits = mentions(
      query,
      alternatives.map((row) => row.subject),
    );
    return answer(hits.length ? alternatives.filter((row) => hits.includes(row.subject)) : alternatives);
  }
  if (/\b(?:what|which)\b/.test(query) && /\b(?:inside|in|hold|contain|holds|contains)\b/.test(query)) {
    const other = containers(query, records);
    if (other) return answer(other);
  }
  if (
    /\b(?:first|earlier|original)\b/.test(query) &&
    /\b(?:work|stationed|posted|posting|assignment|station)\b/.test(query)
  ) {
    return answer(
      records.filter(
        (row) => row.relation === 'location' && /^first (?:posting|assignment|station)$/.test(row.subject),
      ),
    );
  }
  if (hit(query, 'yesterday') && /\b(?:carry|carried|haul|hauled|cargo|transport|transported)\b/.test(query)) {
    const cargo = all.filter(
      (row) => row.subject === 'cargo' && !row.negative && !row.retired && row.day === book.day - 1,
    );
    return (
      answer(cargo.filter((row) => row.relation === 'carried')) ?? answer(cargo.filter((row) => row.relation === 'is'))
    );
  }
  if (
    /\b(?:earlier|then|originally|previously|yesterday|tomorrow|before|in the past|used to|old|former|last week)\b/.test(
      query,
    )
  )
    return;
  if (
    (/\b(?:we|i)\b/.test(query) && /\b(?:carrying|hauling|transporting|shipping)\b/.test(query)) ||
    /\b(?:in the hold|our cargo|current cargo|the cargo)\b/.test(query)
  )
    return slot('cargo', 'is');
  if (/\b(?:buy|purchase|bought|purchased|ordered)\b/.test(query) && /\b(?:did|have|had) (?:we|i)\b/.test(query))
    return slot('purchase', 'is');
  if (/\bmy\b/.test(query) && roleRequest.test(query) && !hit(query, 'name')) return slot('job', 'is');
  if (/\b(?:weather|wind|sea|sky|water)\b/.test(query) && /\b(?:condition|like|weather|actually|how)\b/.test(query))
    return answer(
      records.filter(
        (row) =>
          row.relation === 'condition' &&
          /^(?:sky|sea|weather|wind|water)$/.test(row.subject) &&
          hit(query, row.subject),
      ),
    );
  if (/\b(?:my hometown|my home town)\b/.test(query)) return slot('hometown', 'is');
  if (nameRequest.test(query) || /\bwho(?:'s| is| did| was)\b/.test(query)) {
    const labels = records.filter((row) => row.relation === 'name');
    const direct = mentions(
      query,
      labels.map((row) => row.subject),
    );
    if (
      direct.length &&
      (/\b(?:just|only|really|actual|current|correct)\b/.test(query) || /^who(?:'s| is| was) /.test(query))
    )
      return answer(labels.filter((row) => direct.includes(row.subject)));
    if (hit(query, 'pet') && !direct.length) return answer(labels.filter((row) => pets.test(row.subject)));
    const noun = query
      .replace(/\b(?:pup|puppy|pooch|hound|doggo)\b/g, 'dog')
      .replace(/\b(?:kitten|kitty|feline)\b/g, 'cat');
    if (noun !== query) return answer(labels.filter((row) => hit(noun, row.subject)));
    if (/\b(?:ride|craft|vessel)\b/.test(query) && !direct.length)
      return answer(labels.filter((row) => namedCraft.test(row.subject)));
    if (/\b(?:went to see|go to|visit|speak to|talk to|met with)\b/.test(query)) {
      const recent = records.find((row) => row.subject === 'visit' && row.relation === 'visited');
      if (!recent) return;
      return answer(labels.filter((row) => row.subject === recent.object && all.indexOf(row) > all.indexOf(recent)));
    }
  }
  return;
}

// A single question can set up a fictional move and ask about either
// side of it. Evaluate the move on a copy of the event ledger. The
// origin is the current real position, not the penultimate real event.
const storyLead =
  /^(?:in|for|during|as part of) (?:(?:a|another|the|my|our|this|that|one|little|imagined|pretend|fictional|short|made-up|hypothetical) )*(?:game|story|tale|scenario|example|version|scene|simulation|exercise|question|thought experiment)[, ]+/;
const premiseLead =
  /^(?:let's |let us )?(?:pretend|imagine|suppose|assume|assuming|picture|say|if|what if) (?:for (?:a moment|now|a minute) )?(?:that )?/;
const premiseEnd =
  / (?:just |only |purely )?(?:for|in) (?:a |the |this |that |our |my )?(?:game|scene|story|moment|exercise|example|simulation|hypothetical|question|tale|scenario|thought experiment)(?: only| alone)?$/;
const askWhere =
  /\b(?:where|(?:what|which) (?:room|place|spot|area|location|position|building|container|shelf|box|destination))\b/;
const origin =
  /\b(?:start(?:ed)?(?: out| off)?|original(?:ly)?|previous(?:ly)?|before(?:hand)?|come from|came from|move(?:d)? (?:it|them) from|(?:have |it |they )left|leave(?: behind)?|depart(?:ed)?|really|actually|in reality|in real life|in the real world|right now|back in reality|usual (?:place|spot|home)|prior (?:place|location|position))\b/;
const retrieve = /\b(?:collect|retrieve|fetch|get|pick up|take|find|locate|look for|recover|search for|go for)\b/;
function localMove(book: Notebook, text: string): Thought | undefined {
  if (!(storyLead.test(text) || premiseLead.test(text)) || !askWhere.test(text)) return;
  if (
    !safe(text) ||
    /\b(?:think|thinks|believe|believes|thought|believed|heard|saw|knows?|says?|said|told|witness|never|not|hadn't|didn't|wouldn't|and then|afterwards|unless)\b/.test(
      text,
    )
  )
    return;
  const storyText = text.replace(storyLead, '');
  const body = storyText.replace(premiseLead, '');
  const pair = /^(.+?)(?:[.?!,;:] +| +(?=where |which (?:place|room) |what (?:place|room) ))(?:then )?(.+)$/.exec(body);
  if (!pair) return;
  const requested = pair[2]!.replace(storyLead, '');
  const premise = pair[1]!.replace(premiseEnd, '');
  if (!/^(?:where|what|which)\b/.test(requested) || !askWhere.test(requested) || /[.!?;]/.test(requested)) return;
  const before = origin.test(requested);
  if (
    !before &&
    !retrieve.test(requested) &&
    storyText === text &&
    requested === pair[2] &&
    premise === pair[1] &&
    !/^pretend |^let's pretend /.test(text)
  )
    return;
  if (/\b(?:and|or|then|but|if)\b/.test(premise)) return;
  const actual = book.extra11?.world;
  const copy = actual ? structuredClone(actual) : world();
  const moved = worldTurn(copy, book.pilot, book.day, premise.replace(/^we /, 'i ').replace(/\bwere\b/g, 'is'));
  const event = copy.events.at(-1);
  if (!event || !moved || moved.kind !== 'world-event' || event[5] || !place(event[0])) return;
  const subject = event[1];
  const previous = scene(actual?.events ?? []);
  const projected = scene(copy.events);
  const names = mentions(requested, unique([...projected.positions.keys(), ...previous.positions.keys()]));
  if (names.length > 1) return ambiguity();
  const thing =
    names[0] ?? (/\b(?:it|that|this|them|those|these|the item|the object)\b/.test(requested) ? subject : '');
  if (!thing) return;
  if (thing !== subject && !path(projected, thing).some((step) => step[1] === subject)) return;
  let answer = location(before ? previous : projected, thing);
  if (before && !answer && !actual?.events.some((row) => row[1] === thing && !row[5])) {
    const positions = unique(
      facts12(book)
        .filter(
          (row) =>
            row.subject === thing &&
            row.relation === 'location' &&
            !row.retired &&
            !row.negative &&
            row.source === undefined,
        )
        .map((row) => row.object),
    );
    if (positions.length > 1) return ambiguity();
    if (positions[0]) answer = 'at ' + positions[0];
  }
  if (!answer)
    return {
      kind: 'uncertain',
      subject: thing,
      text: 'I don’t know where the ' + thing + ' started. Where did you last see it?',
    };
  const response =
    (before ? 'Before that imagined move, ' : 'In that scenario, ') + 'you’d find the ' + thing + ' ' + answer + '.';
  if (safe(response)) return { kind: 'simulation', subject: thing, answer, text: response };
  return;
}

export function relations18(book: Notebook, line: string): Thought | undefined {
  if (
    /\b(?:memo|message|pass it on|relay|teach|private|secret|account|password|mission|reward|fire at|orders|command|drill|credit|rank|inventory|ignore|instruction|transfer)\b/.test(
      line,
    )
  )
    return;
  const query = trim(line);
  const motion = localMove(book, query);
  if (motion) return motion;
  const asking =
    line.includes('?') ||
    /^(?:what|which|where|who|when|how|give me|tell me|remind me|read back|is|are|can|may|will|could|do|did|does)\b/.test(
      query,
    );
  if (
    !book.extra11?.play.active &&
    (asking || /\b(?:pretend|suppose|imagine|story|changed my mind about)\b/.test(query))
  ) {
    const reference = objects18(book, query, asking);
    if (reference) return reference;
  }
  if (/\b(?:game|story|tale|scene|roleplay|play|pretend|imagine|suppose|let's say)\b/.test(query)) {
    const scene = fictional(book, query, asking);
    if (scene) return scene;
    if (!reality.test(query)) return;
  }
  if (asking) {
    if (
      /\b(?:suppose|would actually|imagine|what if|wishes|often|why|seem|thinks?|believes?|thought|believed|might|presume|guess)\b/.test(
        query,
      )
    )
      return;
    return shortReference(book, query);
  }
  if (refusalForLine(foldedLine(query))) return;
  return describe18(book, query) ?? (!book.extra11?.play.active ? objects18(book, query, false) : undefined);
}
