import { hasTrip } from './commandExercise.ts';
import { crewCue } from './reasoning/dispatch18.ts';
import { mechanismLine } from './commandMechanism.ts';
// Account-private Company. These notes follow a specific player and a specific
// pilot across watches. The public career never sees this state.
import type { Pilot } from '../../shared/commanders.ts';
import { playerNumber } from '../../shared/minds/people.ts';
import type { Thread } from './commandDialogue.ts';
import type { Db } from './database.ts';
import {
  attributed,
  converse,
  exchange,
  initiate,
  notebook,
  validNotebook,
  type Notebook,
  type Thought,
} from './commandOpen.ts';
import { clears, forgets, forgetsMe } from './commandForget.ts';
import { preferCasual } from './commandCasual.ts';
import { discreet, protectedInput } from './reasoning/privacy12.ts';
import { mend12, messageFor } from './reasoning/memory12.ts';
import { HOUR } from './limits.ts';

const DAY = HOUR * 24;
const factQuestion =
  /^(?:(?:hey|wait|so|and|but|ok|actually|no|nah|tell me|remind me)[, ]+)*(?:what (?:is|are|does|can|do you know about)|what's|can |is (?:a |an |the |it )|are |does |which |who told you|where did you (?:learn|hear)|what do you call|if i say|when i say|by |forget our (?:conversation|chats)|clear (?:your |our )?(?:notebook|chat memory))\b/;
const field =
  /\b(?:mission|recruit|deployment|drill|alloy|stratagem|ordnance|extract(?:ion)?|revive|combat|planet|crew|ship|vessel|front|squad|hard|brutal|grim|medic|pinned|rally|wingmate|foundry|weapon|faction|gear|credits|armor|discovery|last (?:run|drop)|our plan|lesson|who are you|who do you trust|what have you learned|your (?:role|specialty|career|rank|plans?|level|record|stats|job)|are you (?:real|human|a (?:bot|player|commander)|an? ai))\b/;
const promptOnly =
  /^(?:yes|no|no thanks|deal|i agree|accept|decline|cancel|i promise|i will|agreed|sure|do it|nevermind|never mind)[ .?!]*$/;
export function privateChoice(line: string, previous: Thread | undefined, topic: string | undefined) {
  if (clears(line) || forgets(line) || discreet(line) || protectedInput(line)) return true;
  if (previous?.draft || previous?.invite || previous?.plan?.state === 'asked') return false;
  if (previous?.topic !== 'open' && promptOnly.test(line)) return false;
  if (topic === 'trials' || topic === 'mission') return false;

  // A valid, explicit handoff can include field vocabulary such as "wingmate".
  if (messageFor(line) || crewCue(line)) return true;
  if (
    /^(?:(?:a |leave a )?(?:message|memo|note) for (?:the )?(?:next |other )?(?:crew|team|pilot|commander|wingmate|squad)\b|(?:who|what|where|did|was|is|someone) .{0,85}\b(?:message|memo|crew note)\b)/.test(
      line,
    )
  )
    return true;
  if (
    /^(?:(?:please|could you|can you|hey|so|ok)[, ]+)*(?:(?:share|teach|pass along|pass on|send|relay|spread|forward|retract|withdraw|adopt|accept|use) (?:the |our |my |that |their |your )?(?:shared |working |new |crew )?(?:pattern|category|group name|term|word|idea|endorsement)\b|(?:what|how|who|did) .{0,60}\b(?:the pattern|the shared word|many sources|the crew call|other commanders call|your evidence)\b)/.test(
      line,
    )
  )
    return true;
  if (!topic || mechanismLine(line)) return true;
  if (
    previous?.topic === 'open' &&
    /^(?:(?:but|and|ok|then|so) )?(why|who told you|how come|what else|tell me more|what about (it|that|you)|you sure|who taught you that|what did i say|where did you hear that)[.?! ]*$/.test(
      line,
    )
  )
    return true;
  if (
    previous?.topic !== 'open' &&
    previous &&
    /^(why|how come|what else|what about you|who told you|tell me more|go on|what if|yes|no|instead)\b/.test(line)
  )
    return false;
  if (field.test(line)) return false;
  if (
    [
      'instruction',
      'learned',
      'recruit',
      'plan',
      'cancel',
      'recap',
      'reviewRisk',
      'reviewMood',
      'reviewSource',
      'roster',
      'lesson',
      'discovery',
      'rescueReview',
      'influence',
      'intel',
      'habit',
      'observed',
    ].includes(topic)
  )
    return false;
  return (
    /^(?:where (?:is|are|was|were|did)|where's|where'd|who (?:has|had|took|holds|moved|owns)|what happened to|what became of) (?:the |an? |that |those |my )/.test(
      line,
    ) ||
    /^(?:compare |(?:what|how) .*(?:have in common|corresponds to|same role|point of failure|weak point)|tell me a story|let's roleplay|continue (?:the |our )?story|give me an analogy)/.test(
      line,
    ) ||
    preferCasual(line) ||
    factQuestion.test(line) ||
    previous?.topic === 'open' ||
    /\b(?:means|is a|are a|can be|used to|i mean|i call|joke|made up|made-up)\b/.test(line)
  );
}
type Row = { pilot: string; body: string; revision: string; updated: number };
interface Page {
  pilot: string;
  revision: string | null;
  book: Notebook;
}
interface Change {
  page: Page;
  erase: boolean;
  /** The pilot is to forget the player as well, and not only their chats. */
  stranger?: boolean;
}
export interface Letter {
  text: string;
  thread: Thread;
  changes: Change[];
  peer: string | null;
}
async function read(database: Db, account: string, pilot: string, now: number): Promise<Page> {
  const record = await database
    .prepare('SELECT pilot,body,revision,updated FROM command_notebooks WHERE account_id=?1 AND pilot=?2')
    .bind(account, pilot)
    .first<Row>();
  const revision = record?.revision ?? null;
  if (record && record.updated > now - 180 * DAY && record.updated <= now) {
    let body: unknown;
    try {
      body = JSON.parse(record.body);
    } catch {
      return { pilot, revision, book: notebook() };
    }
    if (!validNotebook(body)) mend12((body as Partial<Notebook> | null)?.memory12);
    if (validNotebook(body) && body.pilot === Number(pilot.slice(1))) return { pilot, revision, book: body };
  }
  return { pilot, revision, book: notebook() };
}
export async function privateLetter(
  database: Db,
  account: string,
  now: number,
  pilot: Pilot,
  group: Pilot[],
  prompt?: string,
  recallTrip = false,
): Promise<Letter | undefined> {
  const day = Math.floor(now / DAY),
    id = Number(pilot.id.slice(1));
  const page = await read(database, account, pilot.id, now);
  if (recallTrip && !hasTrip(page.book)) return;
  if (
    prompt === undefined &&
    (!page.revision || (!page.book.turns && !page.book.facts.facts.length && !page.book.culture?.pages.length))
  )
    return;
  const opening = prompt === undefined ? initiate(page.book, id, day) : undefined;
  if (prompt === undefined && !opening) return;
  const response: Thought = opening
    ? { kind: 'question', text: opening }
    : converse(page.book, id, day, prompt!, 4, false);
  const allowed = (n: number) => group.some((person) => person.id === 'p' + n);
  // A refusal carries no new lesson. In particular a first rejected prompt
  // must not persist an unassigned (-1) notebook or renew its retention time.
  const erase = response.kind === 'forgot';
  const changes: Change[] =
    response.kind === 'private' ? [] : [{ page, erase, stranger: erase && forgetsMe(prompt ?? '') }];
  let peer: string | null = null;
  // A private attachment is the only audience. Pass one structured proposition
  // to one present wingmate. Never relay expressions, preferences or a transcript.
  if (
    prompt !== undefined &&
    (response.kind === 'dispatch' ||
      response.kind === 'share' ||
      (page.book.domain === 'concept' && ['learn', 'correction'].includes(response.kind)))
  ) {
    const others = group.filter((person) => person.id !== pilot.id);
    const target = others[(day + id + page.book.turns) % Math.max(1, others.length)];
    if (target) {
      const second = await read(database, account, target.id, now);
      if (exchange(page.book, second.book, id, Number(target.id.slice(1)), day)) {
        peer = target.id;
        changes.push({ page: second, erase: false });
      }
    }
  }
  // A delivery receipt also names a pilot. Apply the same contact filter on
  // future polls as we do when a wingmate names the source of a message.
  const citation =
    response.kind === 'dispatch' || response.kind === 'share'
      ? peer
      : response.source !== undefined && allowed(response.source)
        ? 'p' + response.source
        : undefined;
  return {
    text:
      response.kind === 'share'
        ? peer
          ? 'I passed the ' +
            (response.answer === 'withdrawal' ? 'withdrawal' : 'pattern') +
            ' to ' +
            group.find((person) => person.id === peer)!.name +
            '.'
          : 'I kept the pattern here. No new copy went out.'
        : response.kind === 'dispatch'
          ? peer
            ? 'I passed your message to ' + group.find((person) => person.id === peer)!.name + '.'
            : 'I kept the message in my notes. No copy went out.'
          : attributed(response, allowed),
    thread: { topic: 'open', depth: 1, ...(citation && { citation }) },
    changes,
    peer,
  };
}

// Guard both notebook versions in the same write as the source, active seats,
// preferences and audience. A losing poll must earn a new transmission before
// it can advance memory. A note never lives on the visible radio row.
export const unchangedNotes = `AND json_extract(?4,'$[0]')='attachment' AND json_extract(?4,'$[1]')=?1 AND ?5 IS NULL
 AND NOT EXISTS (SELECT 1 FROM json_each(?19) AS saved
    WHERE (SELECT revision FROM command_notebooks WHERE account_id=?1 AND pilot=saved.key) IS NOT saved.value
       OR EXISTS (SELECT 1 FROM command_notebooks WHERE account_id=?1 AND pilot=saved.key AND updated>?2))
 AND (?20 IS NULL OR (NOT EXISTS (SELECT 1 FROM command_contacts WHERE account_id=?1 AND pilot=?20 AND (bond='blocked' OR muted=1))
    AND EXISTS (SELECT 1 FROM json_each(json_extract(?4,'$[2]')) WHERE json_extract(value,'$[0]')=?20)))`;
export function revisions(letter: Letter) {
  return JSON.stringify(Object.fromEntries(letter.changes.map(({ page }) => [page.pilot, page.revision])));
}
export function storeLetter(database: Db, account: string, now: number, radio: string, letter: Letter) {
  return letter.changes.flatMap(({ page, erase, stranger }) => [
    erase
      ? database
          .prepare(
            'DELETE FROM command_notebooks WHERE account_id=?1 AND pilot=?2 AND EXISTS (SELECT 1 FROM command_radio WHERE id=?3)',
          )
          .bind(account, page.pilot, radio)
      : database
          .prepare(
            `INSERT INTO command_notebooks(account_id,pilot,revision,updated,body)
 SELECT ?1,?2,?3,?4,?5 WHERE EXISTS (SELECT 1 FROM command_radio WHERE id=?3)
 ON CONFLICT (account_id,pilot) DO UPDATE SET revision=excluded.revision,updated=excluded.updated,body=excluded.body`,
          )
          .bind(account, page.pilot, radio, now, JSON.stringify(page.book)),
    // Their mind may be away on a mission. Whoever wakes it from now on finds this first, and the minds' own turn,
    // which alone writes there, sees to it for good.
    ...(stranger
      ? [
          database
            .prepare(
              `INSERT INTO command_forgotten(who,person,at)
 SELECT ?1,?2,?3 WHERE EXISTS (SELECT 1 FROM command_radio WHERE id=?4)
 ON CONFLICT (who,person) DO UPDATE SET at=excluded.at`,
            )
            .bind(page.pilot, String(playerNumber(account)), now, radio),
        ]
      : []),
  ]);
}
