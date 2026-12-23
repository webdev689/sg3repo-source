import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { toHttps } from './https.ts';

test('a page asked for over HTTP is sent to the same address over HTTPS, for good, and one over HTTPS is let by', () => {
  const sent = toHttps('http://stargrim.com/play/?opening=off');
  assert.deepEqual([sent?.status, sent?.headers.get('location')], [301, 'https://stargrim.com/play/?opening=off']);
  assert.equal(toHttps('https://stargrim.com/play/'), null);
});

test('every page of the site reaches the Worker first, or its asset would answer over HTTP', () => {
  const config = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  const first = /"run_worker_first": (\[[^\]]*\])/.exec(config)?.[1] ?? '';
  for (const page of ['/', '/play/', '/launcher/', '/panel/']) assert.ok(first.includes(`"${page}"`), page);
});
