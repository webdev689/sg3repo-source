import { readFileSync, writeFileSync } from 'node:fs';
import { source, model } from './bundle.mjs';
import { variants } from './model.mjs';
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const rows = readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
for (const scenario of ['baseline', 'scarce', 'busy', 'quiet', 'perfect', 'skew', 'lowC', 'lowOut']) {
  const group = rows.filter((r) => r.scenario === scenario);
  if (!group.length || group.length % 4 || group.some((r, i) => r.mode !== variants[i % 4]))
    throw Error('Incomplete ' + scenario);
}
const html = read('page.html')
  .replace('/*ENGINE*/', () => source() + model())
  .replace('/*ROWS*/', () => JSON.stringify(rows).replaceAll('<', '\\u003c'))
  .replace('/*UI*/', () => read('ui.js'));
writeFileSync(process.argv[3], html);
