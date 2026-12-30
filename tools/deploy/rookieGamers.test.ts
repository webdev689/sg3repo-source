import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { bundle, upload } from './rookieGamers.ts';

const version = '123.4.1';
const listed = { slug: 'stargrim', title: 'Stargrim', kind: 'hosted' };
const page =
  '<meta name="viewport"><link href="https://stargrim-art.test.workers.dev">' +
  '<script src="https://rookiegamers.com/sdk/v1.js"></script><script src="./assets/index-test.js"></script>';

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'rookie-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), page);
  for (const name of ['index', 'gameWorker', 'roomWorker', 'musicWorker', 'speechWorker', 'mission', 'room']) {
    const ext = ['room', 'mission'].includes(name) ? 'wasm' : 'js';
    writeFileSync(join(dir, 'assets', name + '-test.' + ext), Buffer.from([0, 127, 255]));
  }
  return dir;
}

test('send the relative build in raw files with index last, never publish or forward the key', async (t) => {
  const folder = fixture(t);
  const sent: string[] = [];
  const count = await upload(folder, 'stargrim', version, 'sample', (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer sample');
    const base = 'https://rookiegamers.com/api/dev/games';
    if (url === base && options.method === 'GET') return Response.json({ games: [listed] });
    assert.equal(options.method, 'PUT');
    const prefix = base + '/stargrim/builds/123.4.1/files/';
    assert.ok(url.startsWith(prefix));
    const name = url.slice(prefix.length);
    sent.push(name);
    assert.deepEqual(options.body, readFileSync(join(folder, name)));
    return new Response(null, { status: 204 });
  });
  assert.equal(count, 8);
  assert.equal(new Set(sent).size, count);
  assert.equal(sent.at(-1), 'index.html');
});

test('the first upload can create only the default hosted Stargrim draft', async (t) => {
  let created = 0;
  await upload(fixture(t), 'stargrim', version, 'sample', (url, options) => {
    if (options.method === 'GET') return Response.json({ games: [] });
    if (options.method === 'POST') {
      assert.equal(url, 'https://rookiegamers.com/api/dev/games');
      assert.ok(typeof options.body === 'string');
      assert.deepEqual(JSON.parse(options.body), { ...listed, tags: ['action', 'shooter'] });
      created++;
      return Response.json({ game: listed });
    }
    return Response.json({ ok: true });
  });
  assert.equal(created, 1);
});

test('stop before touching a linked, pending, active, differently named or unknown listing', async (t) => {
  const folder = fixture(t);
  for (const game of [
    { ...listed, kind: 'linked' },
    { ...listed, version },
    { ...listed, status: 'pending' },
    { ...listed, slug: 'stargrim-2026' },
    listed,
  ]) {
    await assert.rejects(
      upload(folder, game === listed ? 'unknown' : 'stargrim', version, 'sample', (url, options) => {
        assert.ok(url.startsWith('https://rookiegamers.com/api/dev/games'));
        assert.equal(options.method, 'GET');
        return Response.json({ games: [game] });
      }),
      /hosted Stargrim|under review/,
    );
  }
});

test('HTTP errors including 422 abort before the entry page and keep the server response private', async (t) => {
  const folder = fixture(t);
  for (const status of [401, 422, 429, 503]) {
    let puts = 0;
    await assert.rejects(
      upload(folder, 'stargrim', version, 'sample', (url, options) => {
        assert.ok(url.startsWith('https://rookiegamers.com/api/dev/games'));
        if (options.method === 'GET') return Response.json({ games: [listed] });
        puts++;
        return Response.json({ error: 'private' }, { status });
      }),
      (error: Error) => error.message.endsWith('HTTP ' + status) && !error.message.includes('private'),
    );
    assert.equal(puts, 1);
  }
});

test('fail locally on absent key, unsafe paths, linked files, missing workers and a regular site build', async (t) => {
  const folder = fixture(t);
  const offline = (): never => assert.fail('unexpected network request');
  await assert.rejects(upload(folder, 'stargrim', version, '', offline), /ROOKIEGAMERS_API_KEY/);
  await assert.rejects(upload(folder, '../wrong', version, 'sample', offline), /Invalid/);
  await assert.rejects(upload(folder, 'stargrim', '../wrong', 'sample', offline), /Invalid/);
  const file = join(folder, 'assets', 'room-test.wasm');
  rmSync(file);
  assert.throws(() => bundle(folder), /Missing room/);
  symlinkSync(join(folder, 'index.html'), file);
  assert.throws(() => bundle(folder), /Unexpected/);
  rmSync(file);
  writeFileSync(join(folder, 'index.html'), page.replace('./assets/', '/play/assets/'));
  assert.throws(() => bundle(folder), /relative/);
});

test('only stable releases can upload, with no credential or publishing action in the build', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/rookiegamers.yml', import.meta.url), 'utf8');
  const [build = '', stage = ''] = workflow.split('\n  upload:\n');
  assert.match(build, /types: \[published\]/);
  assert.match(build, /!github.event.release.draft && !github.event.release.prerelease/);
  assert.match(build, /!startsWith\(github.event.release.tag_name, 'sg3-handoff-'/);
  assert.match(build, /git merge-base --is-ancestor "\$GITHUB_SHA" refs\/remotes\/origin\/main/);
  assert.doesNotMatch(build, /secrets\.|ROOKIEGAMERS_API_KEY/);
  assert.match(stage, /needs: build\s+if: github.event_name == 'release'/);
  assert.match(stage, /secrets\.ROOKIEGAMERS_API_KEY/);
  assert.doesNotMatch(stage, /npm ci|\/publish\b/);
});
