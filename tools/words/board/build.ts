// Builds the owner's text board: every line of the game as it is now, the laws on text, and the page that edits them,
// ready to publish from the folder.
//
//   node tools/words/board/build.ts <the page's folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { termsOf } from '../breaches.ts';
import { areas, UNSORTED } from './areas.ts';
import { boardLines } from './lines.ts';

const [out = ''] = process.argv.slice(2);
if (!out) throw Error('usage: node tools/words/board/build.ts <page folder>');
const root = resolve(import.meta.dirname, '../../..');
/** Names that stay, so a new version of the page replaces the last one's files. */
const NAMES = { entryFileNames: 'board.js', assetFileNames: 'board[extname]' };
mkdirSync(out, { recursive: true });
await build({
  configFile: false,
  root: import.meta.dirname,
  base: './',
  logLevel: 'warn',
  build: {
    outDir: resolve(out),
    emptyOutDir: true,
    minify: false,
    modulePreload: false,
    rolldownOptions: { output: NAMES },
  },
});
const lines = boardLines(root);
const terms = termsOf(readFileSync(join(root, 'bible/01-Rules/Terms.md'), 'utf8'));
writeFileSync(join(out, 'lines.json'), `[\n${lines.map((line) => JSON.stringify(line)).join(',\n')}\n]\n`);
writeFileSync(join(out, 'about.json'), JSON.stringify({ made: new Date().toISOString(), areas, terms }) + '\n');
console.log(`built ${out}: ${lines.length} lines`);
for (const file of new Set(lines.flatMap(({ area, file }) => (area === UNSORTED ? file : []))))
  console.log(`NOT SORTED YET, name its section in areas.ts: ${file}`);
