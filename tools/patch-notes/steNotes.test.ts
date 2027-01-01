import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LINES_MOST, LINE_MOST, TITLE_MOST } from '../../shared/patchNoteFile.ts';
import {
  NOT_A_VERB,
  STE_INSTRUCTION_MOST,
  STE_PARAGRAPH_MOST,
  STE_SENTENCE_MOST,
  steFindings,
  steSentences,
  steWords,
} from './steNotes.ts';

const REPO = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, REPO), 'utf8');
/** A description whose notes are `body`, with a section after them the check never reads. */
const described = (body: string) =>
  `## Patch notes: The Sea\n\n${body}\n\n## What changed\n\nRewrote it; it's been broken, so nothing here counts.`;
/** The rules a description's notes break, in order. */
const rules = (body: string) => steFindings(described(body)).map((finding) => finding.rule);
/** A sentence of `count` words. */
const sentence = (count: number, first = 'Ships') =>
  `${[first, ...Array.from({ length: count - 1 }, () => 'sail')].join(' ')}.`;

test("the limits are STE's: 25 words a sentence, 20 an instruction, six sentences an item", () => {
  assert.deepEqual([STE_SENTENCE_MOST, STE_INSTRUCTION_MOST, STE_PARAGRAPH_MOST], [25, 20, 6]);
});

test('words are counted as STE counts them: a hyphenated word, a number with its unit and a name are one each', () => {
  assert.deepEqual(steWords('The high-tide bell rings in 60 s, or 1.5s.'), [
    ...['the', 'high-tide', 'bell', 'rings', 'in', '60', 'or', '1.5s'],
  ]);
  assert.deepEqual(steWords('Bows hit 35 % harder → and faster.'), ['bows', 'hit', '35', 'harder', 'and', 'faster']);
  const twentyTwo = sentence(22).slice(0, -1);
  assert.deepEqual(rules(`- ${twentyTwo} **Settings Gameplay Fishing** \`tide-bells on\` "E: board".`), [], '25');
  assert.deepEqual(rules(`- ${twentyTwo} Settings Gameplay Fishing and Sailing.`), ['length'], 'unmarked, 27');
});

test('a sentence of 25 words passes and one of 26 does not; an instruction stops at 20, its condition first', () => {
  assert.deepEqual(rules(`- ${sentence(25)}`), []);
  assert.deepEqual(rules(`- ${sentence(26)}`), ['length']);
  assert.deepEqual(rules(`- ${sentence(20, 'Select')}`), []);
  assert.deepEqual(rules(`- ${sentence(21, 'Select')}`), ['length']);
  assert.match(steFindings(described(`- ${sentence(21, 'Select')}`))[0]?.message ?? '', /^an instruction of 21 words/);
  assert.deepEqual(rules(`1) ${sentence(25)}`), [], 'a list numbered with brackets: its number is no word');
  assert.match(steFindings(described(`1) ${sentence(21, 'Select')}`))[0]?.message ?? '', /^an instruction of 21/);
  const instruction =
    '- If a foe sinks your ship at sea, take a boat from the shore back to your ship before the dark comes.';
  assert.deepEqual(rules(instruction), ['length'], 'a condition, then a command: an instruction of 22 words');
  const statement =
    '- If a foe sinks your ship at sea, nothing drops from your hold and your crew waits on the shore for you.';
  assert.deepEqual(rules(statement), [], 'a condition before a statement makes no instruction: a sentence of 22 words');
});

test('a list item holds six sentences at most, and a full stop in a number or after "e.g." ends none', () => {
  const six = Array.from({ length: 6 }, () => 'Bows hit harder.').join(' ');
  assert.deepEqual(rules(`- ${six}`), []);
  assert.deepEqual(rules(`- ${six} Arrows fly faster.`), ['paragraph']);
  assert.deepEqual(rules(`- ${six}\n- Arrows fly faster.`), [], 'a new item is a new paragraph');
  assert.deepEqual(steSentences('The bell rings 1.5s later now. Tools, e.g. the axe, wear less.'), [
    'The bell rings 1.5s later now.',
    'Tools, e.g. the axe, wear less.',
  ]);
});

test('no more items, and none longer, than the launcher shows', () => {
  const items = (count: number) => Array.from({ length: count }, () => '- Ships sail.').join('\n');
  assert.deepEqual([rules(items(LINES_MOST)), rules(items(LINES_MOST + 1))], [[], ['cut']]);
  const long = (count: number) => `- ${'Ships sail. '.repeat(3)}**${'x'.repeat(count - 36)}**`;
  assert.deepEqual([rules(long(LINE_MOST)), rules(long(LINE_MOST + 1))], [[], ['cut']]);
});

test('the title shown on both pages fits before the feed cuts it, including the pull request fallback', () => {
  const exact = 'A'.repeat(TITLE_MOST);
  const long = exact + 'B';
  const check = (heading: string, title = long) =>
    steFindings(`## Patch notes${heading}\n\n- Ships sail.`, title).map((finding) => finding.rule);
  assert.deepEqual(check('', exact), []);
  assert.deepEqual(check(''), ['cut']);
  assert.deepEqual(check(': **' + exact + '**'), []);
  assert.deepEqual(check(': ' + long, 'Short'), ['cut']);
  assert.deepEqual(check(': [](x)'), ['cut']);
});

test('no semicolon: STE writes two sentences', () => {
  assert.deepEqual(rules('- Bows hit harder; arrows fly faster.'), ['semicolon']);
  assert.deepEqual(rules('- Bows hit harder. Arrows fly faster.'), []);
  assert.deepEqual(
    rules('- The smith &amp; the shipwright sell it. Type `a; b` in the console.'),
    [],
    'not the writer’s',
  );
});

test('no -ing form of a verb, but in a name', () => {
  assert.deepEqual(rules('- Picking a lock is now a game.'), ['ing'], 'a sentence’s first capital is no name’s');
  assert.deepEqual(rules('- You now pick a lock in a game, including chests.'), ['ing']);
  assert.deepEqual(rules('- Other crews are heard while sailing.'), ['ing']);
  assert.deepEqual(rules('- Bows are hard-hitting.'), ['ing'], 'each part of a hyphenated word is read');
  assert.deepEqual(rules('- You now pick a lock in a game. This includes chests.'), []);
  assert.deepEqual(rules('- Your Fishing level sets the window. The **Casting Net** tugs. Set `tide-bells` on.'), []);
  assert.deepEqual(
    rules('- Nothing drops. A new setting is in Settings. Rings and buildings stay. Rain falls during a storm.'),
    [],
  );
  for (const word of ['thing', 'ring', 'setting', 'during', 'rigging']) assert.ok(NOT_A_VERB.has(word), word);
  assert.deepEqual(
    steFindings('## Patch notes: Fishing and Sailing\n\n- Ships sail.'),
    [],
    'a title’s capitals are names',
  );
  const title = steFindings('## Patch notes: Boarding without ramming\n\n- Ships board.');
  assert.match(title[0]?.message ?? '', /^"ramming" is an -ing form/);
  const notes = '## Patch notes\n\n- Ships sail.';
  const pulled = steFindings(notes, 'Fishing: the float sinking');
  assert.deepEqual(
    pulled.map((finding) => finding.rule),
    ['ing'],
    "the launcher shows the pull request's title",
  );
  assert.match(pulled[0]?.message ?? '', /^"sinking" is an -ing form/);
  assert.deepEqual(
    steFindings('## Patch notes: [](x)\n\n- Ships sail.', 'A float sinking'),
    [
      {
        rule: 'ing',
        message: '"sinking" is an -ing form, STE uses none but in a name (mark it **bold**): "A float sinking"',
      },
    ],
    'the notes give a title that shows nothing',
  );
  assert.deepEqual(steFindings('## Patch notes: Floats\n\n- Ships sail.', 'A float sinking'), [], 'they give one');
});

test('no contraction: STE writes both words', () => {
  assert.deepEqual(rules("- The gear doesn't drop."), ['contraction']);
  assert.deepEqual(rules("- It's safe now."), ['contraction']);
  assert.deepEqual(rules('- You can’t store it.'), ['contraction'], 'a curly apostrophe too');
  assert.deepEqual(rules("- The gear does not drop. The captain's gear stays."), [], 'a possessive is no contraction');
});

test('no helping verb that makes a complex verb: the simple present, the simple past or the future', () => {
  assert.deepEqual(rules('- The charge has been used up.'), ['helping-verb']);
  assert.deepEqual(rules('- We have fixed a bug.'), ['helping-verb']);
  assert.deepEqual(rules('- The tow has now taken the ship alongside.'), ['helping-verb']);
  assert.deepEqual(rules('- The bug has changed.'), ['helping-verb']);
  assert.deepEqual(rules('- We fixed a bug. The charge is used up. The ship will come alongside.'), []);
  assert.deepEqual(rules('- Chests have enchanted items. Ships have hit points. Dungeons have hidden doors.'), []);
  assert.deepEqual(
    rules('- Ships have leftover rum. Logs have read-only pages.'),
    [],
    'a participle inside a word is none',
  );
});

test("only the notes are read: a description's other sections, the template and a description without notes are not", () => {
  assert.deepEqual(steFindings(read('.github/pull_request_template.md')), [], 'the template holds no notes');
  assert.deepEqual(steFindings("## What changed\n\nIt's rewritten; having been broken."), []);
  assert.deepEqual(steFindings(null), []);
  const heading = '## Patch notes: Boarding without ramming\n\nNo list here, so the launcher shows nothing.';
  assert.deepEqual(steFindings(heading), [], 'a heading with no list item is no notes');
  assert.deepEqual(rules('- Ships sail.\n<!-- a note; for reviewers, it’s not shown -->'), []);
  assert.deepEqual(rules('<!--\n- A draft; it’s not shown.\n-->\n- Ships sail.'), [], 'nor one over lines');
  const [found] = steFindings(described('- Select **Stand Fast**; the crew holds.'));
  assert.equal(found?.message, 'a semicolon, STE writes two sentences: "Select **Stand Fast**; the crew holds."');
});

/** The check as a program, run from `root`, on a description of `body`. */
function runCheck(root: string, body: string, title?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'ste-notes-'));
  try {
    writeFileSync(join(dir, 'description.md'), body);
    if (title !== undefined) writeFileSync(join(dir, 'title.txt'), title);
    const script = join(root, 'tools/patch-notes/steNotes.ts');
    const titled = title === undefined ? [] : [join(dir, 'title.txt')];
    return spawnSync(process.execPath, [script, join(dir, 'description.md'), ...titled], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the check runs as a program: 1 with each finding named, 0 where the notes keep the rules or there are none', () => {
  const root = fileURLToPath(REPO);
  const broken = runCheck(root, described("- Picking a lock doesn't cost anything."));
  assert.equal(broken.status, 1);
  assert.match(broken.stdout, /break STE, or are cut, in 2 places/);
  assert.match(broken.stdout, /"Picking" is an -ing form/);
  assert.match(broken.stdout, /"doesn't" is a contraction/);
  const kept = runCheck(root, described('- You now pick a lock in a game. A pick that breaks is gone.'));
  assert.equal(kept.status, 0, kept.stdout);
  const none = runCheck(root, read('.github/pull_request_template.md'));
  assert.equal(none.status, 0);
  assert.match(none.stdout, /no patch notes/);
  assert.match(runCheck(root, '## Patch notes: Ramming\n\nNo list.').stdout, /no patch notes/);
  assert.match(runCheck(root, '## Patch notes: Ramming\n\n-\n\n1.').stdout, /no patch notes/, 'empty list items');
  const titled = runCheck(root, '## Patch notes\n\n- Ships sail.', 'Fishing: the float sinking');
  assert.equal(titled.status, 1, titled.stdout);
  assert.match(titled.stdout, /"sinking" is an -ing form/);
});

test("the pull request's check reads every description as data, with a read-only token, on GitHub's machines", () => {
  const workflow = read('.github/workflows/patch-notes.yml');
  assert.match(workflow, /\non:\n {2}pull_request:\n {4}types: \[opened, edited, reopened, synchronize\]\n/);
  assert.match(
    workflow,
    /\n {4}runs-on: ubuntu-latest\n/,
    "anyone's pull request runs this job, a stranger's fork too",
  );
  assert.doesNotMatch(workflow.replace(/^\s*#.*$/gm, ''), /pull_request_target/);
  assert.match(workflow, /\npermissions:\n {2}contents: read\n/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /\n {10}DESCRIPTION: \$\{\{ github\.event\.pull_request\.body \}\}\n/);
  assert.match(workflow, /\n {10}TITLE: \$\{\{ github\.event\.pull_request\.title \}\}\n/);
  for (const [field, what] of [
    ['body', 'description'],
    ['title', 'title'],
  ]) {
    const pasted = workflow.match(new RegExp(`github\\.event\\.pull_request\\.${field}`, 'g'));
    assert.equal(pasted?.length, 1, `the ${what} is pasted nowhere else`);
  }
  assert.match(
    workflow,
    /set -o pipefail\n[\s\S]*node tools\/patch-notes\/steNotes\.ts "\$RUNNER_TEMP\/description\.md" "\$RUNNER_TEMP\/title\.txt" \| tee -a/,
  );
  const sparse = /\n {10}sparse-checkout: \|\n((?: {12}\S+\n)+)/.exec(workflow)?.[1]?.trim().split(/\s+/) ?? [];
  const root = mkdtempSync(join(tmpdir(), 'ste-sparse-'));
  try {
    for (const path of [...sparse, 'package.json']) cpSync(new URL(path, REPO), join(root, path), { recursive: true });
    const sparseRun = runCheck(root, described('- Picking a lock is a game.'));
    assert.equal(sparseRun.status, 1, `the sparse checkout runs the check: ${sparseRun.stderr}`);
    assert.match(sparseRun.stdout, /"Picking" is an -ing form/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  assert.match(
    read('.github/pull_request_template.md'),
    /Simplified Technical English[\s\S]*tools\/patch-notes\/steNotes\.ts/,
  );
});
