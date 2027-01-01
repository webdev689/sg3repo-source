import {
  type World,
  type Reply,
  idOk,
  tick,
  privateLine,
  validWorld,
  proper,
  person,
  plural,
  copula,
  noun,
  positioned,
  store,
  summarize,
  ref,
  scene,
  location,
  narrate,
} from './worldScene.ts';
import { record } from './worldRecord.ts';
import { question } from './worldQuery.ts';
export { world, validWorld, type World } from './worldScene.ts';
const opening =
  /^(?:(?:so|ok|okay|well|hey|yo|look|guess what|btw|alright|like|say|fyi|dude|man|you know|anyway|and then)[, ]+)+/;
const guess = (w: World, id: number, day: number) =>
  idOk(id) && tick(day) && (w.owner === -1 || w.owner === id) && w.day <= day;
function perform(working: World, id: number, text: string) {
  const line = text
    .replace(opening, '')
    .replace(/,? (?:lol|btw|tho|though|right|ok|okay)$/, '')
    .trim();
  const answer = question(working, line, id);
  if (answer) return answer;
  if (
    /^(?:what|where|how|when|which|why|who|is|was|are|were|does|did|do|can|could|will|would|should|have|if|pretend|suppose|imagine)\b/.test(
      line,
    )
  )
    return;
  return record(working, line);
}
export function worldTurn(w: World, id: number, day: number, line: string): Reply | undefined {
  if (typeof line !== 'string' || line.length > 240 || !guess(w, id, day) || !validWorld(w)) return;
  const normalized = line.toLowerCase().replace(/[’‘]/g, "'").replace(/[”“]/g, '"').replace(/\s+/g, ' ').trim();
  if (!normalized || privateLine.test(normalized)) return;
  const clean = normalized
    .replace(opening, '')
    .replace(/[.!?]+$/, '')
    .trim();
  const work = { ...w, owner: id, day, events: w.events.slice() };
  if (day - w.day > 2) {
    work.item = '';
    work.focus = '';
    work.agent = '';
    work.there = '';
    work.witness = '';
    work.topic = 'where';
  }
  const hypothesis =
    /^(?:what if|if|suppose|imagine|pretend|say that|assuming) (.+?)(?:[,;.] +| then )((?:where|who|what|would|does|is|could|how) .+)$/.exec(
      clean,
    );
  if (hypothesis) {
    const premise = hypothesis[1]!.replace(/\b(?:were|would be)\b/g, 'is');
    if (record(work, premise)?.kind === 'world-question' || work.events.at(-1) === w.events.at(-1)) return;
    const ask = hypothesis[2]!
      .replace(/^where would (.+?) (?:be|end up)$/, 'where is $1')
      .replace(/^who would (?:have|hold) /, 'who has ')
      .replace(/^would (.+?) be /, 'is $1 ');
    const response = question(work, ask, id);
    if (response)
      return summarize(
        'world-idea',
        'Just in that case, ' + response.text[0]!.toLowerCase() + response.text.slice(1),
        response.subject,
      );
    return;
  }
  if (/^(?:what if|if|suppose|imagine|pretend|assuming|say that)\b/.test(clean)) return;
  const pieces = clean.split(
    /(?:[.?!;] +|,? (?:and then|then|and|while|but) (?=(?:(?:a|the|an) )?[a-z'-]+ (?:is|are|was|went|walked|gives|gave|takes|took|gets|moves|moved|has|puts|put|left|enters|goes|ran|dropped|hid|hides|does|do|can|did|wants|holds|picked|places|stays|looks|steps|now|there)\b|(?:where|who|what|why|how)\b)|, (?:and )?(?=then |now |where |what |who |why ))/,
  );
  if (pieces.length > 5) return;
  let response: Reply | undefined;
  for (const [index, fragment] of pieces.entries()) {
    if (!fragment.trim()) continue;
    const askOnly = index === pieces.length - 1 && normalized.endsWith('?');
    response = askOnly ? question(work, fragment.trim().replace(opening, ''), id) : perform(work, id, fragment.trim());
    if (!response) return;
    if (response.kind === 'world-question') return response;
  }
  if (!response) return;
  store(work);
  if (!validWorld(work)) return;
  Object.assign(w, work);
  return response;
}
export function worldAsk(w: World, id: number, day: number): string | undefined {
  if (!guess(w, id, day) || !validWorld(w) || w.asked >= day || !w.events.length || day - w.day > 7) return;
  const frame = scene(w.events);
  let text = '';
  for (const [name, need] of frame.goals) {
    const item = need[1];
    if (frame.positions.get(item)?.[2] !== name) {
      text = 'Did ' + person(name) + ' ever find ' + noun(item) + '?';
      break;
    }
  }
  if (!text) {
    const event = w.events.findLast((eventItem) => !eventItem[5] && positioned(eventItem[0]));
    if (!event) return;
    const item = event[1],
      last = location(frame, item);
    if (!last) text = 'Did you ever find out where ' + ref(w.events, item) + ' ended up?';
    else
      text =
        (id % 2 ? 'Last I heard, ' : 'I remember ') +
        ref(w.events, item) +
        (plural(item) ? ' were ' : ' was ') +
        last +
        '. Has that changed?';
    w.focus = item;
    w.item = item;
  }
  w.asked = day;
  w.day = day;
  store(w);
  return text.length <= 225 ? text : 'Anything change in the scene you described?';
}
export function worldNotes(w: World): string[] {
  if (!validWorld(w)) return [];
  const events = w.events,
    frame = scene(events);
  const entries = [...frame.positions.values(), ...frame.titles.values(), ...frame.goals.values()].sort(
    (a, b) => b[7] - a[7],
  );
  const notes = entries.slice(0, 8).map((eventItem) => {
    const current = positioned(eventItem[0]) && location(frame, eventItem[1]);
    return (
      proper(
        current ? ref(events, eventItem[1]) + ' ' + copula(eventItem[1]) + ' ' + current : narrate(events, eventItem),
      ) + '.'
    );
  });
  const belief = events.findLast((eventItem) => eventItem[5]);
  if (belief) notes.push(proper(person(belief[4])) + ' thinks ' + narrate(events, belief) + '.');
  return notes;
}
