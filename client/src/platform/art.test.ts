import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connection } from '../../../vite.config.ts';

test('the page connects early to the art where it is served elsewhere, and as its files are asked for', () => {
  const address = 'https://art.example';
  const link = { rel: 'preconnect', href: address, crossorigin: '' };
  assert.deepEqual(connection(address), [{ tag: 'link', attrs: link, injectTo: 'head-prepend' }]);
  assert.deepEqual(connection(''), []);
});
