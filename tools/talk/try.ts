// Tries the commanders' talk with a made-up commander and no database.
// `node --no-warnings tools/talk/try.ts <in.jsonl ...> --out <out.jsonl>` runs exam files straight through and writes
// what was answered to each line. With no file, it talks with you here, and says which move it took each line for.
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { roll } from '../../server/accounts/commandTemper.ts';
import { talk } from '../../server/accounts/talk/talk.ts';
import { begin, step } from '../../shared/war/war.ts';
import { sceneOf } from '../../server/accounts/talk/sceneOf.ts';
import { askOf, NOW } from '../../server/accounts/talk/talkForTests.ts';
import type { Turn } from '../../server/accounts/talk/types.ts';

interface Exam {
  readonly id: string;
  readonly lines: readonly { readonly say: string; readonly good: string }[];
}

/** A war two days old, so that there is something to say of it. */
function warScene() {
  const hour = Math.floor(NOW / 3_600_000);
  let war = begin(hour - 48);
  for (let past = hour - 48; past < hour; past++) war = step(war, past);
  return sceneOf(war, undefined, NOW);
}
const scene = warScene();

/** A talk that remembers itself: each line is answered with everything before it in mind. */
function conversation(seed: number) {
  const past: Turn[] = [];
  let now = NOW;
  return (line: string) => {
    now += 40_000;
    const ask = askOf(line, { past: [...past], seed: roll(seed + past.length) });
    const answer = talk({ ...ask, scene: { ...scene, now } });
    past.push({ by: 'you', text: line, at: now }, { by: 'me', text: answer.say, at: now + 9000, mark: answer.mark });
    return answer;
  };
}

/** A number of its own for each talk, so that one commander does not choose alike in all of them. */
const seedOf = (id: string) => [...id].reduce((sum, letter) => roll(sum + letter.charCodeAt(0)), 7);

export function sit({ id, lines }: Exam) {
  const say = conversation(seedOf(id));
  return {
    id,
    turns: lines.map((line) => {
      const { say: reply, mark, sure } = say(line.say);
      return { say: line.say, good: line.good, reply, move: mark.move, sure: Math.round(sure * 1000) / 1000 };
    }),
  };
}

async function chat() {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const say = conversation(Date.now());
  terminal.setPrompt('> ');
  terminal.prompt();
  for await (const line of terminal) {
    if (line.trim()) {
      const { say: reply, mark, sure, moment } = say(line);
      const taken = moment.reads.slice(0, 3).map((one) => `${one.move} ${one.sure.toFixed(2)}`);
      console.log(`${reply}\n    [${mark.move} ${sure.toFixed(2)}; read as ${taken.join(', ') || 'nothing'}]`);
    }
    terminal.prompt();
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } });
  if (!positionals.length) await chat();
  else {
    const exams = positionals.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((row) => row.trim())
        .map((row) => JSON.parse(row) as Exam),
    );
    const rows = exams.map((exam) => `${JSON.stringify(sit(exam))}\n`).join('');
    if (values.out) writeFileSync(values.out, rows);
    else process.stdout.write(rows);
  }
}
