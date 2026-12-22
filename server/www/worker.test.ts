import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { toBareDomain } from './worker.ts';

test('www sends every address to the same path and query on the bare domain, for good', () => {
  const answer = toBareDomain(new Request('https://www.stargrim.com/play/?opening=off#x'));
  assert.equal(answer.status, 301);
  assert.equal(answer.headers.get('location'), 'https://stargrim.com/play/?opening=off#x');
  assert.equal(toBareDomain(new Request('https://www.stargrim.com/')).headers.get('location'), 'https://stargrim.com/');
});

test('the deploy puts the rooms right after the page they let in, and www and the Pages project after both', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const [, served = ''] = workflow.split('cp -R dist target/served/play');
  // the first four of Wrangler's deploys once the game is built under /play/
  const order = [...served.matchAll(/wrangler (?:pages )?deploy (?:--config server\/)?("?[$\w]+)/g)].map(
    (found) => found[1],
  );
  assert.deepEqual(order.slice(0, 4), ['site', 'rooms', 'www', '"$RUNNER_TEMP']);
});
