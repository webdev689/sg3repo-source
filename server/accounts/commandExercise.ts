// The standalone radio has no Company room. Its practice board uses the front
// generator for the selected day. No simulated orders enter the live service.
import { begin } from '../../shared/war/war.ts';
import { identity } from './commandPopulation.ts';
import { missionAsk, squadWords } from './commandMissionAsk.ts';
import { briefing, type MissionFocus } from './commandMission.ts';
import type { Notebook, Thought } from './commandOpen.ts';
import { fitBook, switchTopic } from './reasoning/bridge.ts';
import { facts12, fit12 } from './reasoning/memory12.ts';
import { conceptForget } from './commandConcept.ts';

// A remembered destination can explain an otherwise ambiguous question.
// A drop, landing or mission question still asks for the squad's orders.
export function tripQuestion(line: string, name?: string) {
  return /^where(?:'re| are| should| do| will| shall)? we (?:going|heading|headed)(?: to)?$/.test(
    squadWords(line, name),
  );
}
export function hasTrip(book: Notebook) {
  return facts12(book).some(
    (row) => row.subject === 'trip' && row.relation === 'destination' && !row.retired && !row.negative,
  );
}
export function exerciseMission(book: Notebook, line: string, focus?: MissionFocus): Thought | undefined {
  const person = identity(book.pilot);
  const ask = missionAsk(line, !!focus, person.name);
  if (!ask || (!focus && ask.topic === 'site' && tripQuestion(line, person.name) && hasTrip(book))) return;
  const reply = briefing(person, ask, { fronts: begin(book.day * 24).fronts }, focus);
  switchTopic(book);
  conceptForget(book.facts);
  book.domain = 'none';
  delete book.imagination;
  delete book.idea;
  if (book.review) delete book.review.focus;
  book.turns = Math.min(10000000, book.turns + 1);
  book.briefing = reply.focus;
  if (JSON.stringify(book).length > 16000) delete book.briefing;
  fit12(book);
  fitBook(book);
  return { kind: 'mission', text: reply.text };
}
