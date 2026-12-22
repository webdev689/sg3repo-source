import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BUILDS, buildFile } from './builds.ts';
import type { DownloadBucket } from './downloads.ts';

const script = 'index-CyNTjcB7.js';

/** What a version of the site that lacks the build asked for answers: only the bucket has its script. */
function ask(path: string, method = 'GET'): Promise<Response> {
  const held = (key: string) => Promise.resolve(key === `play/assets/${script}` ? { size: 4, httpEtag: '"b"' } : null);
  const bucket: DownloadBucket = {
    get: async (key) => {
      const object = await held(key);
      const { body } = new Response('play');
      return object && body ? { ...object, body } : null;
    },
    head: held,
  };
  return buildFile(new Request(`https://stargrim.com${path}`, { method }), bucket);
}

test('a page of another build finds its script in the bucket, as a script and kept for good', async () => {
  const found = await ask(`/play/assets/${script}`);
  assert.equal(found.status, 200);
  assert.equal(await found.text(), 'play');
  assert.equal(found.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(found.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const asked = await ask(`/play/assets/${script}`, 'HEAD');
  assert.equal(asked.status, 200);
  assert.equal(await asked.text(), '');
});

test('a file of no build is not found, nor is another key of the bucket', async () => {
  for (const path of ['index-00000000.js', '..%2f..%2fdesktop%2flatest-00000000.json', ''])
    assert.equal((await ask(`/play/assets/${path}`)).status, 404, path);
});

test("the deploy puts a build's files where the site reads them before their page goes live", () => {
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const puts = workflow.indexOf(`r2 object put "stargrim-art/${BUILDS}`);
  assert.ok(puts > 0, 'the deploy puts them');
  assert.ok(puts < workflow.indexOf('wrangler deploy --config server/site/wrangler.jsonc'), 'before the page');
  // The rule that clears old files out names their folder alone: with none it would clear out the art too.
  const rules = [...workflow.matchAll(/lifecycle add (.*?) --/g)].map((found) => found[1]);
  assert.deepEqual(rules, [`stargrim-art builds ${BUILDS}`]);
});
