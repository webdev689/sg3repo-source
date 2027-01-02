// Checks the talk library: every move has the lines people say for it (`says/`) and the replies a commander may give
// (`server/accounts/talk/library/`), and every reply keeps the laws on dialogue. `node tools/talk/check.ts [domain …]`
// prints what is wrong, and how much each domain holds.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Move, Wonder } from '../../server/accounts/talk/types.ts';

const root = join(import.meta.dirname, '../..');
const SAYS = join(root, 'tools/talk/says');
const LIBRARY = join(root, 'server/accounts/talk/library');

export const SLOTS = new Set(
  'name who they them their thing when number place soldier soldier2 lost ship planet friend rival union faction'.split(
    ' ',
  ),
);
/** What is answered is known by what was done, how somebody is or what it is about, and not by lines (`wonder.ts`). */
const WONDERS = new Set(['deeds', 'states', 'things']);
const WONDER_SLOTS = new Set([...SLOTS, 'it', 'does', 'is', 'has', 'was']);
const THEN = new Set(['past', 'now', 'ahead']);
const GAPS = new Set('when long where who why many name'.split(' '));
const IFS = new Set('lost hurt flew won failed mission party friend rival union bonded new'.split(' '));
const TONES = new Set(['warm', 'dry', 'blunt', 'playful', 'formal']);
/** The fewest lines and replies a move may have, the most a reply may hold, and the most words in one sentence. */
const LINES = 24;
const REPLIES = 8;
const WONDER_REPLIES = 4;
const LENGTH = 200;
const WORDS = 14;
/** What nobody in the game says. */
const STALE =
  /\b(?:as an ai|i understand how|that sounds (?:like|really|so)|i'm here for you|great question|it's important to|i hear you|absolutely|certainly|delve|tapestry|testament to|rest assured|i'm sorry to hear)\b/i;

function read<T>(folder: string, domain: string): Record<string, T> {
  const file = join(folder, `${domain}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, T>) : {};
}

export const domains = () =>
  [...new Set([SAYS, LIBRARY].flatMap((folder) => readdirSync(folder)))]
    .filter((name) => name.endsWith('.json'))
    .map((name) => basename(name, '.json'))
    .filter((name, place, all) => all.indexOf(name) === place)
    .sort();

/** What is wrong with the words of one thing a commander says. */
export function faults(say: string, slots: ReadonlySet<string> = SLOTS): string[] {
  const found: string[] = [];
  const bare = say.replace(/\{\w+\}/g, 'word');
  if (say.length > LENGTH) found.push(`${say.length} characters, ${LENGTH} at most`);
  for (const sentence of bare.split(/[.?!]+(?:\s|$)/))
    if (sentence.trim().split(/\s+/).length > WORDS) found.push(`a sentence over ${WORDS} words: "${sentence.trim()}"`);
  if (/[–—]|--/.test(say)) found.push('a dash');
  if (/\.\.|…/.test(say)) found.push('an ellipsis');
  if (/[‘’“”]/.test(say)) found.push('a curly quote: write it straight');
  if (/\b[A-Z]{4,}\b/.test(bare)) found.push('all capitals');
  if (/\p{Extended_Pictographic}/u.test(say)) found.push('an emoji');
  if (STALE.test(say)) found.push(`a stock phrase: "${STALE.exec(say)![0]}"`);
  for (const [, slot] of say.matchAll(/\{(\w*)\}/g)) if (!slots.has(slot!)) found.push(`no slot {${slot}}`);
  return found;
}

/** What is wrong with when a reply may be said. */
function misfits(reply: Wonder, library: ReadonlyMap<string, unknown>): string[] {
  const then = reply.then?.split(' ') ?? [];
  return [
    ...(reply.if ?? []).filter((need) => !IFS.has(need)).map((need) => `no condition ${need}`),
    ...(reply.about ?? []).filter((about) => !library.has(about)).map((about) => `no domain ${about} to be about`),
    ...(reply.tone && !TONES.has(reply.tone) ? [`no tone ${reply.tone}`] : []),
    ...(reply.of && !/^(?:you|other)$/.test(reply.of) ? [`of is "you" or "other", and not ${reply.of}`] : []),
    ...then.filter((each) => !THEN.has(each)).map((each) => `no time ${each}`),
    ...(reply.gap && !GAPS.has(reply.gap) ? [`no gap ${reply.gap}`] : []),
  ];
}

/** Everything wrong with the library, or with some of its domains. */
export function problems(only: readonly string[] = domains()): string[] {
  const found: string[] = [];
  const all = domains();
  const library = new Map(all.map((domain) => [domain, read<Move>(LIBRARY, domain)]));
  const says = new Map(all.map((domain) => [domain, read<string[]>(SAYS, domain)]));
  const moves = new Set([...library.values()].flatMap((domain) => Object.keys(domain)));
  const heard = new Map<string, string>();
  for (const [domain, lines] of says)
    for (const [id, all] of Object.entries(lines))
      for (const line of all) {
        const key = line.toLowerCase().replace(/[^a-z0-9 ]/g, '');
        const before = heard.get(key);
        if (before && (only.includes(domain) || only.includes(before.split('.')[0]!)))
          found.push(`${id}: "${line}" is already said in ${before}`);
        heard.set(key, id);
      }
  for (const domain of only) {
    const [own, lines] = [library.get(domain) ?? {}, says.get(domain) ?? {}];
    for (const id of new Set([...Object.keys(own), ...Object.keys(lines)])) {
      const wrong = (what: string) => found.push(`${id}: ${what}`);
      const [move, examples] = [own[id], lines[id] ?? []];
      if (!new RegExp(`^${domain}\\.[a-z0-9_]+$`).test(id)) wrong(`is no name for a move of ${domain}`);
      if (!move) {
        wrong('has lines and no replies');
        continue;
      }
      // What a reaction answers is known by the moves that want it, and not by lines of its own.
      const read = domain !== 'react' && !WONDERS.has(domain);
      if (read && examples.length < LINES) wrong(`has ${examples.length} lines, ${LINES} at least`);
      for (const line of examples) if (!line.trim() || line.length > 240) wrong(`a line nobody can send: "${line}"`);
      if (!move.when?.trim()) wrong('does not say when');
      if (move.feel !== undefined && ![-1, 0, 1].includes(move.feel)) wrong('feel is -1, 0 or 1');
      if (read && !move.wants?.length) wrong('does not say what reaction it wants');
      for (const want of move.wants ?? [])
        if (!moves.has(`react.${want}`)) wrong(`wants ${want}, which is no reaction`);
      for (const other of move.after ?? [])
        if (!moves.has(other) && !library.has(other)) wrong(`follows ${other}, which is no move`);
      const least = WONDERS.has(domain) ? WONDER_REPLIES : REPLIES;
      if (move.replies.length < least) wrong(`has ${move.replies.length} replies, ${least} at least`);
      const replies = move.replies.map((reply): Wonder => (typeof reply === 'string' ? { say: reply } : reply));
      if (!replies.some(({ say, if: needs }) => !say.includes('{') && !needs?.length))
        wrong('needs a reply that fits everybody, with no slot and no condition');
      for (const reply of replies) {
        for (const key of ['say', 'why', 'yes', 'no', 'other'] as const)
          for (const fault of reply[key] === undefined ? [] : faults(reply[key], read ? SLOTS : WONDER_SLOTS))
            wrong(`${key} "${reply[key]!.slice(0, 50)}": ${fault}`);
        misfits(reply, library).forEach(wrong);
      }
      const said = replies.map(({ say }) => say.toLowerCase());
      if (new Set(said).size < said.length) wrong('says the same thing twice');
    }
  }
  return found;
}

if (import.meta.main) {
  const only = process.argv.slice(2);
  const found = problems(only.length ? only : undefined);
  for (const problem of found.slice(0, 200)) console.log(problem);
  let [moves, lines, replies] = [0, 0, 0];
  for (const domain of only.length ? only : domains()) {
    const [own, says] = [read<Move>(LIBRARY, domain), read<string[]>(SAYS, domain)];
    const count = [
      Object.keys(own).length,
      Object.values(says).flat().length,
      Object.values(own).flatMap((move) => move.replies).length,
    ];
    [moves, lines, replies] = [moves + count[0]!, lines + count[1]!, replies + count[2]!];
    console.log(`${domain}: ${count[0]} moves, ${count[1]} lines, ${count[2]} replies`);
  }
  console.log(`${moves} moves, ${lines} lines, ${replies} replies, ${found.length} problems`);
  process.exitCode = found.length ? 1 : 0;
}
