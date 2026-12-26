import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { notesOf } from '../../shared/patchNoteFile.ts';
import { noteOf, patchNotesOf, plainOf, sectionOf } from './patchNotes.ts';

const merged = '2026-11-25T14:00:00Z';
const body = `## What changed

Developers' words.

## Patch notes: The desktop app

- Stargrim now plays on **phones**, tablets and desktops.
- It opens on a [launcher](https://stargrim.com/) with \`news\`.
<!-- a note to reviewers -->

## How it was tested

Not for players.`;

test("a pull request's notes are its Patch notes section, in plain words, with the title it gives", () => {
  assert.deepEqual(noteOf({ number: 210, title: 'The desktop app on Electron', body, merged_at: merged }), {
    number: 210,
    title: 'The desktop app',
    merged,
    lines: ['Stargrim now plays on phones, tablets and desktops.', 'It opens on a launcher with news.'],
  });
});

test('what a comment hides from the page is no note, though it spans lines or holds a heading', () => {
  const hidden =
    '## Patch notes: Sea\r\n\r\n<!--\r\n- Draft; it is not done.\r\n## Patch notes: Draft\r\n-->\r\n- Ships sail.';
  assert.deepEqual(noteOf({ number: 1, title: 't', body: hidden, merged_at: merged }), {
    number: 1,
    title: 'Sea',
    merged,
    lines: ['Ships sail.'],
  });
  const only = '<!--\n## Patch notes\n\n- A draft.\n-->\n## How it was tested';
  assert.equal(noteOf({ number: 2, title: 't', body: only, merged_at: merged }), null, 'notes only in a comment');
  const open = '## Patch notes: Sea\n\n- Ships sail.\n<!--\n- Draft; it is not done.\n';
  assert.deepEqual(
    noteOf({ number: 3, title: 't', body: open, merged_at: merged })?.lines,
    ['Ships sail.'],
    'never closed',
  );
  // Within a line, a `<!--` never closed is words the page shows.
  const words =
    '## What changed\n\n- The reader drops a `<!--` left open.\n\n## Patch notes\n\n- Ships sail. <!-- a note\n- Arrows fly.\n';
  assert.deepEqual(noteOf({ number: 4, title: 't', body: words, merged_at: merged })?.lines, [
    'Ships sail. <!-- a note',
    'Arrows fly.',
  ]);
  // One never closed that begins a list item or a quote hides the rest of that item or quote alone.
  for (const [number, opened] of [
    [5, '- <!-- a note\n  - A draft.'],
    [6, '> <!-- a note\n> - A draft.'],
  ] as const) {
    const body = `## Patch notes\n\n- Ships sail.\n${opened}\n- Arrows fly.\n`;
    assert.deepEqual(
      noteOf({ number, title: 't', body, merged_at: merged })?.lines,
      ['Ships sail.', 'Arrows fly.'],
      opened,
    );
  }
  // A list item's comment is read from the column its words begin at, over blank lines, to its `-->`.
  const indented =
    '## Patch notes\n\n- Ships sail.\n\n    <!-- kept for later:\n\n    - A draft.\n    -->\n- Arrows fly.\n';
  assert.deepEqual(noteOf({ number: 11, title: 't', body: indented, merged_at: merged })?.lines, [
    'Ships sail.',
    'Arrows fly.',
  ]);
  // One within a line pairs with no `-->` past its paragraph: the template's guidance after it is hidden alone.
  const guided =
    '## What changed\n\n- The reader drops a `<!--` left open.\n\n## Patch notes\n\n<!-- For players. -->\n\n- Ships sail.\n';
  assert.deepEqual(noteOf({ number: 7, title: 't', body: guided, merged_at: merged })?.lines, ['Ships sail.']);
  const inline = guided.replace('<!-- For players. -->\n\n- Ships sail.', '- Ships sail. <!-- a note -->');
  assert.deepEqual(noteOf({ number: 8, title: 't', body: inline, merged_at: merged })?.lines, ['Ships sail.']);
  // One that begins a line runs over a blank line to its `-->`.
  const paragraphs = '## Patch notes\n\n<!--\nA note.\n\nAnother.\n-->\n- Ships sail.\n';
  assert.deepEqual(noteOf({ number: 9, title: 't', body: paragraphs, merged_at: merged })?.lines, ['Ships sail.']);
});

test('code shows a comment as written and hides nothing; a comment begun first holds a fence', () => {
  for (const [number, code] of [
    [1, '```md\n- <!-- a note\n```'],
    [2, '~~~\n> <!-- a note\n~~~'],
    [3, '```md\n## Patch notes: Draft\n\n- A draft.\n```'],
    [4, 'The guidance:\n\n    <!-- a note'],
    [5, '- Left open:\n\n      - <!-- a note'],
    [6, '```\n- <!-- a note\n````'],
    [7, '```js``` and words'],
    [8, '- Run:\n\n  ```md\n  - <!-- a note\n  ```'],
  ] as const) {
    const body = `## What changed\n\n${code}\n\n## Patch notes\n\n- Ships sail.\n`;
    assert.deepEqual(noteOf({ number, title: 't', body, merged_at: merged })?.lines, ['Ships sail.'], code);
  }
  // With no space after it, a list's mark makes no list: the `<!--` is words in a paragraph.
  const unspaced = '## Patch notes\n\n- Ships sail.\n\n1.<!-- a note\n\n- Arrows fly.\n';
  assert.deepEqual(noteOf({ number: 10, title: 't', body: unspaced, merged_at: merged })?.lines, [
    'Ships sail.',
    'Arrows fly.',
  ]);
  const fenceInComment = '## Patch notes\n\n<!--\n```\n-->\n- Ships sail.\n';
  assert.deepEqual(noteOf({ number: 8, title: 't', body: fenceInComment, merged_at: merged })?.lines, ['Ships sail.']);
  const inItem =
    '## How it was tested\n\n- Ran the check:\n  ```\n  cargo xtask check\n- Played.\n\n## Patch notes\n\n- Ships sail.\n';
  assert.deepEqual(
    noteOf({ number: 12, title: 't', body: inItem, merged_at: merged })?.lines,
    ['Ships sail.'],
    'a fence ends with its list item',
  );
  const neverClosed = '## What changed\n\n```md\n## Patch notes\n\n- Ships sail.\n';
  assert.equal(noteOf({ number: 9, title: 't', body: neverClosed, merged_at: merged }), null, 'a fence never closed');
});

test("the notes are read as CommonMark reads the blocks round them, each case's answer CommonMark's own", () => {
  for (const [name, section, lines] of [
    [
      'words carried on keep the list item open',
      '1. Ships sail\non the sea.\n    - Arrows fly.',
      ['Ships sail', 'Arrows fly.'],
    ],
    [
      'a block ends the paragraph a comment begun in it',
      'Words <!-- a\n- Ships sail.\n- Arrows fly. -->',
      ['Ships sail.', 'Arrows fly. -->'],
    ],
    ['code that looks like a list item', 'Run:\n\n    - make\n\n- Ships sail.', ['Ships sail.']],
    ['a list item whose words are code', '-     five spaces\n- Ships sail.', ['Ships sail.']],
    ['a list item whose words are a heading', '- ## In item\n- Ships sail.', ['Ships sail.']],
    ['a rule ends a list', '- Ships sail.\n---\n    - In code.', ['Ships sail.']],
    ['a rule of stars is no list', '- Ships sail.\n\n* * *\n\n- Arrows fly.', ['Ships sail.', 'Arrows fly.']],
    ['words underlined are a heading', '- Ships sail.\n\nFor developers\n---\n\n- Not a note.', ['Ships sail.']],
    [
      'words underlined with equals signs are a heading',
      '- Ships sail.\n\nFor developers\n===\n\n- Not a note.',
      ['Ships sail.'],
    ],
    ["a list item's words underlined are its heading", '- Ships sail.\n  ---\n- Arrows fly.', ['Arrows fly.']],
    ['a list numbered with brackets', '1) Ships sail.\n2) Arrows fly.', ['Ships sail.', 'Arrows fly.']],
    [
      'a tab is four spaces',
      '- Ships sail.\n\n\t<!-- a note\n\n\t- A draft.\n\t-->\n- Arrows fly.',
      ['Ships sail.', 'Arrows fly.'],
    ],
    ['a rule in a list item is no note', '- ***\n- Ships sail.', ['Ships sail.']],
    [
      'a rule of stars opens no list item',
      '- Ships sail.\n\n* * *\n    - In code.\n\n- Arrows fly.',
      ['Ships sail.', 'Arrows fly.'],
    ],
    [
      'words carried on after deeper words',
      '1. Ships sail\n        on the sea\nand on.\n    - Arrows fly.',
      ['Ships sail', 'Arrows fly.'],
    ],
    ['a heading underlined ends the notes', '- Ships sail.\n\nPatch notes\n---\n\n- Not a note.', ['Ships sail.']],
    ['a list item indented by a tab', '- Ships sail.\n\t- Arrows fly.', ['Ships sail.', 'Arrows fly.']],
    [
      "a blank line in a list item's fence",
      '- Ran:\n  ```\n  make\n\n  - Not a note.\n  ```\n- Ships sail.',
      ['Ran:', 'Ships sail.'],
    ],
    ['a tab after a list mark', '-\tShips sail.\n1.\tArrows fly.', ['Ships sail.', 'Arrows fly.']],
    ['a tab runs to the next stop of four', '- Ships sail.\n  \t- Arrows fly.', ['Ships sail.', 'Arrows fly.']],
    ['a number past 1 carries words on', 'Words\n2. Not a note.\n\n- Ships sail.', ['Ships sail.']],
    [
      'a number past 1 carries words on in an item',
      '- Words\n  2. Not a note.\n- Ships sail.',
      ['Words', 'Ships sail.'],
    ],
    [
      'an empty item carries words on, here to a heading',
      '- Ships sail.\n\nWords\n*\n---\n\n- Not a note.',
      ['Ships sail.'],
    ],
    ["a list item's words over lines underlined", '- Not a note\n  carried on\n  ---\n- Ships sail.', ['Ships sail.']],
    [
      "a list item begun with no words takes the next line's",
      '*\n  Ships sail.\n- Arrows fly.',
      ['Ships sail.', 'Arrows fly.'],
    ],
    ['a list item begun with no words ends at a blank line', '- Ships sail.\n-\n\n    - In code.', ['Ships sail.']],
    [
      'code is no note, and a comment begun in it is none',
      '- Ships sail.\n\nWords.\n\n    <!-- a\nFor developers -->\n---\n\n- Not a note.',
      ['Ships sail.'],
    ],
    [
      "a heading's words may end a comment",
      '- Ships sail.\n\nFor <!-- a\ndevelopers -->\n===\n\n- Not a note.',
      ['Ships sail.'],
    ],
    [
      "a number past 1 begins a list after a list item's words",
      '- Ships sail.\n2. Arrows fly.',
      ['Ships sail.', 'Arrows fly.'],
    ],
    ['a 1 under words begins a list', 'Words\n1. Ships sail.', ['Ships sail.']],
    ['a list item begun with no words in a quote', '> *\n>   Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a list item begun with no words, then a rule', '*\n  ---\n- Ships sail.', ['Ships sail.']],
    ['a list item begun with no words, then a list', '*\n  - Ships sail.', ['Ships sail.']],
    ['a list item begun with no words, then a quote', '*\n> Not a note.\n\n- Ships sail.', ['Ships sail.']],
    [
      'words carried on, deeper, close a comment',
      '- Ships sail <!-- a\n      b -->\n- Arrows fly.',
      ['Ships sail', 'Arrows fly.'],
    ],
    ['a list item holding only an empty one is no note', '- -\n\n  Words.\n- Ships sail.', ['Ships sail.']],
    ['a list item that only holds another on its line', '- - Ships sail.', ['Ships sail.']],
    ['a tab between two list marks', '-\t- Ships sail.', ['Ships sail.']],
    ['a list item begun with no words takes words indented past its column', '-\n   Ships sail.', ['Ships sail.']],
    [
      'an empty list item in one with words takes no words less indented',
      '- Ships sail.\n\n  -\n  Words.',
      ['Ships sail.'],
    ],
    ['a list item in a quote in a list item is no note', '- > - Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a list item with spaces after its mark and no words', '-   \n  Ships sail.', ['Ships sail.']],
    ['a list item with a tab after its mark and no words', '-\t\n  Ships sail.', ['Ships sail.']],
    ['a numbered list item with spaces after its mark and no words', '1.   \n   Ships sail.', ['Ships sail.']],
    ['a numbered list in a list item', '- 1. Ships sail.\n  2. Arrows fly.', ['Ships sail.', 'Arrows fly.']],
    ['a heading indented 1 to 3 spaces ends the notes', '- Ships sail.\n\n # Other\n- Not a note.', ['Ships sail.']],
    ['a rule of spaced dashes is no note', '- Ships sail.\n\n- - -\n\n- Arrows fly.', ['Ships sail.', 'Arrows fly.']],
    ['a heading of no words ends the notes', '- Ships sail.\n\n#\n- Not a note.', ['Ships sail.']],
    [
      'a heading in a list item ends nothing',
      '- Ships sail.\n  # In the item\n- Arrows fly.',
      ['Ships sail.', 'Arrows fly.'],
    ],
    [
      'a heading in an HTML block ends nothing',
      '- Ships sail.\n\n<details>\n#\n</details>\n\n- Arrows fly.',
      ['Ships sail.', 'Arrows fly.'],
    ],
    ['a list item in an HTML block is no note', '<div>\n- Not a note.\n</div>\n\n- Ships sail.', ['Ships sail.']],
    ['an HTML block ends at a blank line', '<details><summary>More</summary>\n\n- Ships sail.', ['Ships sail.']],
    ['a tag alone on its line begins an HTML block', '<span>\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a tag alone on its line carries words on', 'Words.\n<span>\n- Arrows fly.', ['Arrows fly.']],
    ['a script runs to its end tag', '<script>\n\n- Not a note.\n</script>\n- Ships sail.', ['Ships sail.']],
    ['a comment that ends on its line', '<!-->\n- Ships sail.', ['Ships sail.']],
    ['a processing instruction runs to its ?>', '<?php\n- Not a note.\n?>\n- Ships sail.', ['Ships sail.']],
    ['a declaration runs to its >', '<!DOCTYPE html\n- Not a note.\n>\n- Ships sail.', ['Ships sail.']],
    ['a CDATA section runs to its ]]>', '<![CDATA[\n- Not a note.\n]]>\n- Ships sail.', ['Ships sail.']],
    [
      'a tag with attributes alone on its line',
      `<a href="x" b='y' c=z d/>\n- Not a note.\n\n- Ships sail.`,
      ['Ships sail.'],
    ],
    ['a closing tag alone on its line', '</span>\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a tag cut short is words', '<a href="x\n- Ships sail.', ['Ships sail.']],
    ['a tag with words after it is words', '<span> words\n- Ships sail.', ['Ships sail.']],
    ['a closing block tag ends words', 'Words.\n</div>\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['an HTML block ends at a line of spaces', '<div>\n  \n- Ships sail.', ['Ships sail.']],
    ['a name that only begins as pre', '<prefix>\n\n- Ships sail.\n</pre>', ['Ships sail.']],
    ['a block tag that holds attributes', '<div class="x"\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a name that only begins as a block tag', 'Words.\n<divx>\n- Ships sail.', ['Ships sail.']],
    ['a block tag in capitals', '<DIV CLASS="x"\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a heading in a list item ends no HTML block', '- <div>\n  # Not a heading\n- Ships sail.', ['Ships sail.']],
  ] as const) {
    const body = `## Patch notes\n\n${section}\n`;
    assert.deepEqual(noteOf({ number: 1, title: 't', body, merged_at: merged })?.lines ?? [], lines, name);
  }
});

test("HTML blocks are read as GitHub's renderer reads them, where CommonMark's differs", () => {
  for (const [name, section, lines] of [
    ['a textarea runs to its end tag', '<textarea>\n\n- Not a note.\n</textarea>\n- Ships sail.', ['Ships sail.']],
    ['source is a block tag', 'Words.\n<source>\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['search is not', 'Words.\n<search>\n- Arrows fly.', ['Arrows fly.']],
    ['a declaration begins in capitals', '<!doctype html\n- Ships sail.', ['Ships sail.']],
    [
      'a tag alone on its line, after a list item and not in it, ends it',
      '- Ships sail faster.\n<img width="300" alt="ship" src="https://example.com/a.png">\n- Not a note.',
      ['Ships sail faster.'],
    ],
    [
      'a tag alone on its line, after a quote, ends it',
      '> Words.\n<span>\n- Not a note.\n\n- Ships sail.',
      ['Ships sail.'],
    ],
    [
      'an HTML block begun so ends at a blank line',
      '- Ships sail.\n<span>\n<script>\n\n- Arrows fly.',
      ['Ships sail.', 'Arrows fly.'],
    ],
    ['a CDATA section begins in any case', '<![cdata[\n- Not a note.\n]]>\n- Ships sail.', ['Ships sail.']],
    ['a vertical tab after a name', '<pre\v\n\n- Not a note.\n</pre>\n- Ships sail.', ['Ships sail.']],
    ['a vertical tab after a block tag', 'Words.\n<div\v\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a vertical tab before an attribute', '<a\vb>\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a form feed after a tag', '<a>\f\n- Not a note.\n\n- Ships sail.', ['Ships sail.']],
    ['a vertical tab after a tag is words', '<a>\v\n- Ships sail.', ['Ships sail.']],
    ['a vertical tab ends a bare value', '<a b=c\v/x>\n- A note.\n\n- Ships sail.', ['A note.', 'Ships sail.']],
    ['a line of a no-break space carries words on', 'Words.\n\u00a0\n<span>\n- Ships sail.', ['Ships sail.']],
    ['a note begun with a no-break space', '- \u00a0Ships sail.', ['Ships sail.']],
    ['a line of a no-break space ends a list item it is not in', '- ```\n\u00a0\n  - Ships sail.', ['Ships sail.']],
    [
      'a line of a no-break space carries a note on, so a dash under it is no heading',
      '- Ships sail.\n\u00a0\n-',
      ['Ships sail.'],
    ],
    ['a no-break space after a mark is words, which begin after its spaces', '  -  \u00a0\n    1. Step.', []],
    ["a no-break space after a mark is the item's words", '- \u00a0\n  Not a note.', []],
    ['a no-break space alone begins words, so = under it makes a heading', '\u00a0\n=\n- Not a note.', []],
    [
      'an empty item waits through a line of spaces as far in as its words',
      '-\n  \n  \n  Ships sail.',
      ['Ships sail.'],
    ],
    ["a no-break space is an empty item's words, not a blank line", '-\n  \u00a0\n  Not a note.', []],
    ['an empty item ends at a blank line less far in', '-\n  \n \n  Not a note.\n- Ships sail.', ['Ships sail.']],
  ] as const) {
    const body = `## Patch notes\n\n${section}\n`;
    assert.deepEqual(noteOf({ number: 1, title: 't', body, merged_at: merged })?.lines ?? [], lines, name);
  }
});

test("the notes' heading is read as CommonMark reads one: indented up to 3 spaces, its closing #s no part of it", () => {
  const note = (body: string) => noteOf({ number: 1, title: 't', body, merged_at: merged });
  assert.deepEqual(note('   ## Patch notes\n\n- Ships sail.')?.lines, ['Ships sail.']);
  assert.equal(note('## Patch notes: The Sea ##\n\n- Ships sail.')?.title, 'The Sea');
  assert.equal(note('    ## Patch notes\n\n- Ships sail.'), null, 'indented 4, it is code');
  assert.equal(note('## Patch notes ##\u00a0\n\n- Ships sail.'), null, 'a closing run before a space of no tab');
  assert.deepEqual(
    note('## Patch notes ## \t\n\n- Ships sail.')?.lines,
    ['Ships sail.'],
    'spaces after its closing run',
  );
  assert.deepEqual(
    note('## Patch notes <!-- a note -->\n\n- Ships sail.')?.lines,
    ['Ships sail.'],
    'a comment after it',
  );
  assert.equal(
    note('## Patch notes <!-- a note -->: The Sea\n\n- Ships sail.')?.title,
    'The Sea',
    'or before its colon',
  );
  assert.equal(note('## Patch notes: The\u2028Sea\n\n- Ships sail.')?.title, 'The Sea', 'a line separator is a space');
  assert.equal(note('## Patch notes: The Sea ##\u00a0\n\n- Ships sail.')?.title, 'The Sea ##');
  assert.equal(note('## Patch notes: The Sea \\#\n\n- Ships sail.')?.title, 'The Sea #', 'an escaped #');
  assert.equal(note('## Patch notes\\: The Sea\n\n- Ships sail.')?.title, 'The Sea', 'an escaped colon');
  assert.equal(sectionOf('## Patch notes:\tThe\tSea\t#\n\n- Ships sail.')?.title, 'The\tSea', 'tabs as written');
});

test('a line ends at a new line or a carriage return, as in CommonMark, and nowhere else', () => {
  const lines = (body: string) => noteOf({ number: 1, title: 't', body, merged_at: merged })?.lines;
  assert.deepEqual(lines('## Patch notes\r\r- Ships sail.\r- Arrows fly.'), ['Ships sail.', 'Arrows fly.']);
  assert.deepEqual(lines('## Patch notes\n\n- Ships sail.\u2028#\n- Arrows fly.'), ['Ships sail. #', 'Arrows fly.']);
  assert.deepEqual(lines('## Patch notes\n\n- Ships sail.\u2029# x\n- Arrows fly.'), [
    'Ships sail. # x',
    'Arrows fly.',
  ]);
  assert.equal(lines('Words\u2028## Patch notes\n\n- Ships sail.'), undefined, 'a heading only at a line start');
});

test("a description of GitHub's most is read in time, however its spaces and tabs run", () => {
  for (const [name, description] of [
    ['tabs after a heading', `## Patch notes\n\n- a\n\n# a${'\t'.repeat(65_506)}b`],
    ['spaces after a heading', `## Patch notes\n\n- a\n\n## Other: a${' '.repeat(65_500)}b`],
    ['tabs in the title', `## Patch notes: a${'\t'.repeat(65_500)}b\n\n- a`],
    ['spaces in a tag', `## Patch notes\n\n<a${' '.repeat(65_500)}b\n\n- a`],
    ['backticks in a note', `## Patch notes\n\n- a${'`'.repeat(50_000)}${'a'.repeat(15_000)}`],
    ['escaped backticks in a note', `## Patch notes\n\n- a${'\\``'.repeat(21_000)}`],
    ['brackets in a note', `## Patch notes\n\n- a${'['.repeat(65_000)}`],
    ['links unclosed in a note', `## Patch notes\n\n- a${'[a]('.repeat(16_000)}`],
    ['code and emphasis marks in a note', `## Patch notes\n\n- ${'`x`a _a _a _a _a _a _a _a _a _a _'.repeat(1_985)}`],
    ['links in a note', `## Patch notes\n\n- a${'[a](b)'.repeat(10_900)}`],
    ['addresses unclosed in a note', `## Patch notes\n\n- a${'[](\\('.repeat(13_000)}`],
    ['a comment begun in a note', `## Patch notes\n\n- Type <!-- to begin one ${'a'.repeat(65_000)}`],
    ['raw HTML begun in a note', `## Patch notes\n\n- a${'<!--a<![CDATA[a<?a<!A a'.repeat(2_800)}`],
    ['processing instructions begun in a note', `## Patch notes\n\n- a${'<?'.repeat(32_000)}`],
    ['declarations begun in a note', `## Patch notes\n\n- a${'<!A '.repeat(16_000)}`],
  ] as const) {
    // The processor's time, as other work on the machine takes a share of the clock's. The slowest of these takes
    // about 0.1 s, and a pattern that goes over what is left again from each mark takes about 1 s or more.
    const start = process.cpuUsage();
    noteOf({ number: 1, title: 't', body: description, merged_at: merged });
    const { user, system } = process.cpuUsage(start);
    assert.ok(user + system < 500_000, `${name}: ${Math.round((user + system) / 1000)} ms`);
  }
});

test("with no title of its own, the notes take the pull request's", () => {
  const note = noteOf({
    number: 1,
    title: 'Faster loading',
    body: '## Patch notes\n\n- Areas load sooner.',
    merged_at: merged,
  });
  assert.equal(note?.title, 'Faster loading');
});

test('a pull request not merged, with no section, or an empty one, has no notes', () => {
  assert.equal(noteOf({ number: 1, title: 't', body, merged_at: null }), null);
  assert.equal(noteOf({ number: 1, title: 't', body: '## What changed\n\nWords.', merged_at: merged }), null);
  assert.equal(noteOf({ number: 1, title: 't', body: '## Patch notes\n\n## Next', merged_at: merged }), null);
  assert.equal(noteOf({ number: 1, title: 't', body: null, merged_at: merged }), null);
});

test('the file written is the one the launcher reads, newest first', () => {
  const file = patchNotesOf([
    { number: 1, title: 'Older', body: '## Patch notes\n- One.', merged_at: '2026-11-20T00:00:00Z' },
    { number: 2, title: 'Newer', body: '## Patch notes\n- Two.', merged_at: '2026-11-24T00:00:00Z' },
    { number: 3, title: 'Silent', body: 'Nothing for players.', merged_at: '2026-11-24T00:00:00Z' },
  ]);
  assert.deepEqual(
    notesOf(JSON.parse(file))?.map((note) => note.number),
    [2, 1],
  );
});

test('markdown is taken out of a line, and a list mark off its start', () => {
  assert.equal(plainOf('  * __Bold__ and `code` and ![a picture](x.png)  '), 'Bold and code and a picture');
  assert.equal(
    plainOf('Press **B** to cut and **K** to strike.'),
    'Press B to cut and K to strike.',
    'each mark pairs with the nearest',
  );
  assert.equal(plainOf('1. First step'), 'First step');
  assert.equal(plainOf('1) First step'), 'First step');
  assert.equal(plainOf('Ships sail \\*faster\\*'), 'Ships sail *faster*', 'a mark escaped is shown');
  assert.equal(plainOf('- 1\\. Step'), '1. Step');
  assert.equal(plainOf('`a\\*b` and \\`c`'), 'a\\*b and `c`', 'in code a backslash is shown');
  assert.equal(plainOf('x `\\-```e y'), 'x `-```e y', 'code ends only at as many backticks as begin it');
  assert.equal(plainOf('``a` and `b``'), 'a` and `b');
  assert.equal(plainOf('`a_b_c` and `<!-- x -->`'), 'a_b_c and <!-- x -->', 'in code, marks are shown');
  assert.equal(plainOf('x <span title="\\*"> y'), 'x <span title="\\*"> y', 'in a tag, as typed');
  assert.equal(plainOf('x <a href="a_b_c"> y'), 'x <a href="a_b_c"> y');
  assert.equal(plainOf('x <https://a.b/c\\_d> y'), 'x https://a.b/c\\_d y', 'a link as GitHub shows it');
  assert.equal(plainOf('<a:b\\*> and <ab:c\\*>'), '<a:b*> and ab:c\\*', 'a link begins with 2 letters or more');
  assert.equal(plainOf('<ab:c d\\*>'), '<ab:c d*>', 'a link holds no space');
  assert.equal(plainOf('[a [b](x) and [c](d(e))'), '[a b and c', 'a link is its brackets nearest its words');
});

test("links, pictures and code end where GitHub's renderer ends them", () => {
  for (const [why, line, shown] of [
    ['an address in <> holds a (', 'See [the guide](<docs/guide (draft.md>) now.', 'See the guide now.'],
    ['a title holds a (', 'See [a](b "(c") d', 'See a d'],
    ["an address's ( need not close", 'See [map](https://x.y/?q=( "t") d', 'See map d'],
    ['an address holds parentheses 32 deep', `[a](${'('.repeat(32)}b${')'.repeat(32)}) y`, 'a y'],
    ['and no deeper', `[a](${'('.repeat(33)}b${')'.repeat(33)}) y`, `[a](${'('.repeat(33)}b${')'.repeat(33)}) y`],
    ['an address ends at a tab', '[a](b\tc) y', '[a](b c) y'],
    ['but not at a vertical tab', '[a](b\vc) y', 'a y'],
    ['an address in <> ends at its >', '[a](<b>c) y', '[a](<b>c) y'],
    ['a backslash keeps a ) in an address', '[a](b\\) c) y', '[a](b) c) y'],
    ['a title ends at its last quote a backslash escapes', '[a](b "a\\"b) y', '[a](b "a"b) y'],
    ['a ] in code closes no link', 'Press [`]`](to close) now', 'Press []](to close) now'],
    ['an address is no code', '`a` [b](c `d`) e`', 'a [b](c d) e`'],
    ['brackets in a link', '[a [b] c](d)', 'a [b] c'],
    ['a picture in a link', '[![b](s)](u)', 'b'],
    ['a link in a picture', 'x ![a [b](c) d](e) y', 'x a b d y'],
    ['an address of parentheses in parentheses', '[a](b(c(d)))', 'a'],
    ['after a link, a ] closes another only after a [', '[a [b](x) [c] d](z)', 'a b [c] d'],
    ['![^ begins no picture', '![^a](b) y', '!^a y'],
    ['a link holds no link', '[a [b](x) c](y) z', '[a b c](y) z'],
    ['a vertical tab is a space before a title', '[a](b \v"t") y', 'a y'],
    ['a title holds a quote a backslash escapes', '[a](b "c\\"d") y', 'a y'],
    ['and a parenthesis', '[a](b (c\\)d)) y', 'a y'],
    ['a title needs a space before it', '[a](<b>"c") y', '[a](<b>"c") y'],
    ['a backslash escapes no space', '[a](b\\ c) y', '[a](b\\ c) y'],
    ['CDATA is shown as typed', 'x <![CDATA[*a*]]> y', 'x <![CDATA[*a*]]> y'],
    ['so is a declaration', 'x <!A *b*> y', 'x <!A *b*> y'],
    ['but not one with no space after its name', 'x <!A*b*> y', 'x <!Ab> y'],
    ['so is a processing instruction', 'x <?a *b* c?> y', 'x <?a *b* c?> y'],
    ['but not one left open', 'x <?a *b* y', 'x <?a b y'],
    ['code begins at 80 backticks at most', `a ${'`'.repeat(80)}b${'`'.repeat(80)} c`, 'a b c'],
    ['and no more', `a ${'`'.repeat(81)}b${'`'.repeat(81)} c`, `a ${'`'.repeat(81)}b${'`'.repeat(81)} c`],
    [
      "once code's end is looked for to the line's end, a length met before it is not looked for again",
      'Use ``` to fence; `a` and `b` work.',
      'Use ``` to fence; a and `b` work.',
    ],
  ] as const) {
    assert.equal(plainOf(line), shown, why);
  }
});

test("comments begin and end where GitHub's renderer reads them", () => {
  for (const [why, line, shown] of [
    ['code holds a <!--', '`<!--` begins a comment and `-->` ends it', '<!-- begins a comment and --> ends it'],
    ['even one never closed', 'Type `<!--` and then -->', 'Type <!-- and then -->'],
    ['so does a tag', 'x <a b="<!--"> c --> y', 'x <a b="<!--"> c --> y'],
    ["and a link's words", '[`<!--`](a) b --> c', '<!-- b --> c'],
    ['<!--> is a comment', 'x <!-->--> y', 'x --> y'],
    ['so is <!--->', 'x <!--->--> y', 'x --> y'],
    ['a comment ends at the first --> after its --', 'x <!-- a --->--> y', 'x y'],
    ['one with --- before its > is words', 'x <!-- a ----> y', 'x <!-- a ----> y'],
    ['and so is any comment after it', 'x <!-- a ----> <!---> y', 'x <!-- a ----> <!---> y'],
    ['<!--> ends before the next line', 'x <!-->\n  b --> y', 'x'],
    ['a comment over two lines is hidden where it stands', 'x <!-<!--\n  -->- a --> y', 'x <!-- a --> y'],
  ]) {
    const body = `## Patch notes\n\n- ${line}\n`;
    assert.equal(noteOf({ number: 1, title: 't', body, merged_at: '2026-11-25T00:00:00Z' })?.lines[0], shown, why);
  }
  // A list item is read on its own: a backtick left open in the one before it begins no code in it.
  const body = '## Patch notes\n\n- a `x\n- b `<!-- c -->` d\n';
  assert.deepEqual(noteOf({ number: 1, title: 't', body, merged_at: '2026-11-25T00:00:00Z' })?.lines, [
    'a `x',
    'b <!-- c --> d',
  ]);
});

test("the repository's pull request template, left unfilled, puts nothing on the launcher", () => {
  const body = readFileSync(new URL('../../.github/pull_request_template.md', import.meta.url), 'utf8');
  assert.match(body, /^## Patch notes$/m);
  assert.equal(noteOf({ number: 1, title: 'A change', body, merged_at: '2026-11-25T00:00:00Z' }), null);
});

test("only a section's list items are notes: a footer after it, or words around them, never reach the launcher", () => {
  const signed = `## Patch notes: The app\n\n- It installs.\n- It updates.\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n\nhttps://claude.ai/code/session_1`;
  assert.deepEqual(noteOf({ number: 1, title: 't', body: signed, merged_at: merged })?.lines, [
    'It installs.',
    'It updates.',
  ]);
});
