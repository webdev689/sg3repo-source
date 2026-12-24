// Puts the owner's saved edits in the code, each in every place that says its words. A place is written only where the
// code then reads back as asked and every other line of its file as it was. What cannot be, an edit with a note and the
// files that still say the old words are listed, for Claude to do by hand.
//
//   node tools/words/board/take.ts <the page's `edits`, as the database lists them: a line of JSON each>
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { wordsOf } from '../gameWords.ts';
import type { Edit } from './edits.ts';
import { boardLines } from './lines.ts';

/** A value filled in: a template's, the callsign's or the rules' `{name}`, or a sum's, with the quotes round it. */
const VALUE = String.raw`(\$\{(?:[^{}]|\{[^{}]*\})*\}|\{\w*\}|(['"])\s*\+[^'"]+?\+\s*\2)`;
const HOLE = /\{\}/;

/** What finds a line's words in the code that holds them, each value caught. */
function patternOf(text: string): RegExp {
  let values = 0;
  const parts = text.split(HOLE).map((part) =>
    [...part]
      .map((char) => {
        if (char === ' ') return String.raw`(?:\s|\\\n|&nbsp;)+`;
        if (char === '&') return '&(?:amp;)?';
        return (/['"\x60]/.test(char) ? String.raw`\\?` : '') + char.replace(/[.*+?^${}()|[\]\\/]/, String.raw`\$&`);
      })
      .join(''),
  );
  return new RegExp(
    parts.reduce((all, part) => all + VALUE.replace(String.raw`\2`, `\\${2 * ++values}`) + part),
    'g',
  );
}

/** The code of `file` once its line `place` says `to`, or null where that cannot be written safely. */
export function rewrite(file: string, code: string, place: number, to: string): string | null {
  const before = wordsOf(file, code);
  const word = before[place];
  if (!word) return null;
  const asked = before.map(({ text }, index) => (index === place ? to : text)).join('\n');
  if (word.text === to) return code;
  const start = code.split('\n', word.line - 1).join('\n').length;
  for (const match of code.matchAll(patternOf(word.text))) {
    if (match.index < start) continue;
    const values = match.slice(1).filter((_value, index) => index % 2 === 0);
    const said = to.split(HOLE);
    if (said.length !== values.length + 1) return null;
    for (const quoted of [(part: string) => part, (part: string) => part.replace(/['"`]/g, '\\$&')]) {
      const put = said.reduce((all, part, index) => all + (index ? values[index - 1] : '') + quoted(part), '');
      const written = code.slice(0, match.index) + put + code.slice(match.index + match[0].length);
      const after = wordsOf(file, written);
      if (after.map(({ text }) => text).join('\n') === asked) return written;
    }
  }
  return null;
}

/** The files the edits change, as they will read, and each edit left for a person with why. */
export function applyEdits(root: string, edits: readonly Edit[]) {
  const lines = boardLines(root);
  const files = new Map<string, string>();
  const left: { readonly edit: Edit; readonly why: string }[] = [];
  for (const edit of edits) {
    // A line keeps its place in its file through the other edits, so the lines are read once.
    const places = lines.filter(({ text }) => text === edit.was);
    if (!places.length) left.push({ edit, why: 'the game no longer says this' });
    for (const { file, place, line } of places) {
      const code = files.get(file) ?? readFileSync(join(root, file), 'utf8');
      const written = rewrite(file, code, place, edit.to);
      if (written === null) left.push({ edit, why: `it cannot be written safely at ${file}:${line}` });
      else files.set(file, written);
    }
    if (places.length && edit.note) left.push({ edit, why: 'it has a note' });
  }
  return { files, left };
}

/** The files that still say an edit's old words: a test that quotes them, a note of the bible, a longer line. */
function stillSaying(root: string, { was }: Edit): string[] {
  const longest = was.split(HOLE).reduce((most, part) => (part.length > most.length ? part : most), '');
  if (longest.trim().length < 12) return [];
  const { stdout } = spawnSync('git', ['grep', '-lF', '-e', longest.trim(), '--', '.', ':!bible/04-Decisions'], {
    cwd: root,
    encoding: 'utf8',
  });
  return stdout.split('\n').filter(Boolean);
}

if (import.meta.main) {
  const [from = ''] = process.argv.slice(2);
  if (!from) throw Error('usage: node tools/words/board/take.ts <edits file>');
  const root = resolve(import.meta.dirname, '../../..');
  const listed = readFileSync(from, 'utf8').split('\n').filter(Boolean);
  const edits = listed.map((each) => (JSON.parse(each) as { data: Edit }).data);
  const { files, left } = applyEdits(root, edits);
  for (const [file, code] of files) writeFileSync(join(root, file), code);
  for (const { edit, why } of left) console.log(`BY HAND, ${why}: ${JSON.stringify(edit)}`);
  for (const edit of edits.filter(({ was, to }) => was !== to)) {
    const files = stillSaying(root, edit);
    if (files.length) console.log(`STILL SAID, “${edit.was}”: ${files.join(', ')}`);
  }
  console.log(`${edits.length} edits taken in, ${left.length} left to do by hand`);
}
