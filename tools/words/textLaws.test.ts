import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { breaches, termsOf } from './breaches.ts';
import { gameWords, looksLikeWords, wordsIn, wordsOfPage, wordsOfRust, wordsOfScript } from './gameWords.ts';
import { textLaws } from './textLaws.ts';

const root = join(import.meta.dirname, '../..');
const many = (count: number) => Array<string>(count).fill('word').join(' ');

test('every line a player reads keeps the laws on text, in the game and outside it', () => {
  const read = gameWords(root);
  for (const [part, least] of [
    ['client/src/', 2000],
    ['server/bot/', 800],
    ['site/index.html', 60],
    ['site/launcher/dispatch.json', 60],
    ['site/launcher/settings.js', 60],
    ['site/panel/', 200],
  ] as const)
    assert.ok(read.filter(({ file }) => file.startsWith(part)).length > least, `the reader finds the lines of ${part}`);
  assert.deepEqual(textLaws(root), []);
});

test('each kind of line holds its most words and not one more', () => {
  for (const [kind, most] of [
    ['label', 3],
    ['heading', 6],
    ['message', 12],
    ['hover', 25],
    ['line', 14],
    ['bark', 5],
  ] as const) {
    assert.deepEqual(breaches({ text: many(most), kind }), [], kind);
    assert.match(breaches({ text: many(most + 1), kind })[0]!, new RegExp(`^${most + 1} words`), kind);
  }
  assert.match(breaches({ text: many(26), kind: '' })[0]!, /a sentence of 26 words/);
  assert.match(breaches({ text: `${many(21)}. ${many(20)}.`, kind: '' })[0]!, /41 words/);
});

test('a message is one sentence that never pleads, and no line shouts, pads or takes a dash', () => {
  const refused = (text: string, kind: Parameters<typeof breaches>[0]['kind'] = '') => breaches({ text, kind }).join();
  assert.match(refused('The crew changed. Open it again.', 'message'), /2 sentences/);
  assert.match(refused('Please choose a commander', 'message'), /never says sorry/);
  assert.match(refused('EXIT BLAST AREA'), /all capitals/);
  assert.equal(refused('GET CLEAR'), '');
  assert.equal(refused('PANTHERS / FLETCHER IN'), '', 'a mark parts two labels');
  assert.match(refused('Simply press Play to begin'), /pads/);
  assert.match(refused('The gate — it moved.', 'line'), /a dash/);
  assert.equal(refused('3–18 letters or digits'), '', 'a range is no dash');
  assert.match(refused('I heard... something.', 'line'), /an ellipsis/);
  assert.match(refused('I heard.. something.', 'line'), /a full stop/);
  assert.match(refused('Wait.. Stop!', 'bark'), /a full stop/);
  assert.equal(refused('I heard something. Stop.', 'line'), '');
  assert.equal(refused('*static and a very long scream over the whole radio call* Seek us.', 'line'), '');
});

test('the term list refuses each word it says never to use, whole words only', () => {
  const terms = termsOf(
    '# Terms\n\n| Thing | Say | Never say | From |\n|---|---|---|---|\n| Ledge | Climb | Mantle, Vault up | x |\n',
  );
  assert.deepEqual(terms, [{ say: 'Climb', never: ['Mantle', 'Vault up'] }]);
  assert.match(breaches({ text: 'Mantle the rail', kind: '' }, terms)[0]!, /say "Climb"/);
  assert.deepEqual(breaches({ text: 'Dismantled', kind: '' }, terms), []);
});

test('the reader finds words in sums, templates and markup, and leaves code alone', () => {
  const read = (code: string) => wordsOfScript('client/src/page/x.ts', code).map(({ text, kind }) => [text, kind]);
  assert.deepEqual(read("const a = 'Visit ' + name + ' to recruit.';"), [['Visit {} to recruit.', '']]);
  assert.deepEqual(read('const a = `<h2>Your crew</h2><button title="Turn it round">Turn left</button>`;'), [
    ['Your crew', 'heading'],
    ['Turn it round', 'hover'],
    ['Turn left', 'label'],
  ]);
  assert.deepEqual(read("throw Error('Not enough Credits.'); throw Error('Incomplete atlas for it');"), [
    ['Not enough Credits.', 'message'],
  ]);
  assert.deepEqual(read("view.error = 'Choose a commander';"), [['Choose a commander', 'message']]);
  assert.deepEqual(read("import 'Some Thing'; if (a === 'Some Thing') el.querySelector('Some Thing');"), []);
  for (const code of ['M12 4 L8 9', '#pause .row', 'mission/utility/icon', 'color:var(--ice)', '0a1b2c 112233'])
    assert.equal(looksLikeWords(code), false, code);
  assert.deepEqual(read("const a = 'Easy, {call}. You are aboard.';"), [['Easy, {call}. You are aboard.', '']]);
  assert.deepEqual(read("const a = 'I’m {commander}.';"), [['I’m {commander}.', '']]);
  assert.deepEqual(read("const a = 'I’m {unknown}.';"), []);
  assert.deepEqual(wordsIn('Plain words'), [{ text: 'Plain words', kind: null }]);
  assert.deepEqual(
    wordsOfRust(
      'crates/mission/src/x.rs',
      '// "Not this one."\nlet a = "Hold the ring.";\n#[cfg(test)]\nlet b = "Nor this.";',
    ).map(({ text, line }) => [text, line]),
    [['Hold the ring.', 2]],
  );
});

test('a page and a feed are read with their places, and each paragraph or point is a line of its own', () => {
  const read = (file: string, code: string) => wordsOfPage(file, code).map(({ line, text }) => [line, text]);
  assert.deepEqual(read('site/x.html', '<h2>\n  After Sol\n</h2>\n<!-- Not this. -->\n<p>Hold the <b>ring</b>.</p>'), [
    [2, 'After Sol'],
    [5, 'Hold the ring.'],
  ]);
  assert.deepEqual(read('site/x.json', '{\n"id": "orbit",\n"notes": [["Break both.", 4]]}'), [[3, 'Break both.']]);
  const points = wordsOfScript(
    'server/bot/x.ts',
    "const a = 'Use a ticket for:\\n• A player\\n\\nBugs go elsewhere.';",
  );
  assert.deepEqual(
    points.map(({ text }) => text),
    ['Use a ticket for:', '• A player', 'Bugs go elsewhere.'],
  );
});
