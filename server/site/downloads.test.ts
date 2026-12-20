import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type DownloadBucket, type DownloadObject, download, rangeOf } from './downloads.ts';

const installer = 'Stargrim-2026.1125.1230-windows-x64-setup.exe';
const appImage = 'Stargrim-2026.1125.1230-linux-x86_64.AppImage';

/** A bucket holding `files` under the downloads' folder, read as R2 reads one range. */
function bucketOf(files: Record<string, string>): DownloadBucket {
  const objectOf = (key: string, range?: Headers): DownloadObject | null => {
    const text = files[key.replace(/^desktop\//, '')];
    if (text === undefined || !key.startsWith('desktop/')) return null;
    const asked = /^bytes=(\d+)-(\d*)$/.exec(range?.get('range') ?? '');
    const offset = asked ? Number(asked[1]) : 0;
    const end = asked?.[2] ? Number(asked[2]) + 1 : text.length;
    const body = new Response(text.slice(offset, end)).body;
    return {
      size: text.length,
      httpEtag: `"${text.length}"`,
      ...(body ? { body } : {}),
      ...(asked ? { range: { offset, length: end - offset } } : {}),
    };
  };
  return {
    get: (key, options) => Promise.resolve(objectOf(key, options?.range)),
    head: (key) => Promise.resolve(objectOf(key)),
  };
}

const bucket = bucketOf({
  'latest.yml': 'version: 2026.1125.1230\n',
  [installer]: '0123456789',
  [appImage]: 'ELF',
  'latest.json': JSON.stringify({ files: { windows: installer, 'mac-arm64': '../../secrets' } }),
});
const ask = (path: string, init?: RequestInit) => download(new Request(`https://stargrim.com${path}`, init), bucket);

test('a feed is read afresh each time; an installer is kept for good and saved as a file', async () => {
  const feed = await ask('/download/latest.yml');
  assert.equal(feed.status, 200);
  assert.equal(await feed.text(), 'version: 2026.1125.1230\n');
  assert.equal(feed.headers.get('cache-control'), 'no-cache');
  const file = await ask(`/download/${installer}`);
  assert.equal(file.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(file.headers.get('content-disposition'), `attachment; filename="${installer}"`);
  assert.equal(file.headers.get('accept-ranges'), 'bytes');
});

test('an AppImage is saved under a name with no version, which each update then keeps', async () => {
  const file = await ask(`/download/${appImage}`);
  assert.equal(file.headers.get('content-disposition'), 'attachment; filename="Stargrim-linux-x86_64.AppImage"');
});

test('a range is answered with its bytes alone, as the updater asks for the parts that changed', async () => {
  const part = await ask(`/download/${installer}`, { headers: { range: 'bytes=2-5' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-5/10');
  assert.equal(await part.text(), '2345');
});

test('a list of ranges, which R2 cannot read, is answered with the whole file', async () => {
  const whole = await ask(`/download/${installer}`, { headers: { range: 'bytes=0-1,4-5' } });
  assert.equal(whole.status, 200);
  assert.equal(await whole.text(), '0123456789');
});

test('a name that never moves sends the player to the newest installer of its kind', async () => {
  const moved = await ask('/download/windows');
  assert.equal(moved.status, 302);
  assert.equal(moved.headers.get('location'), `/download/${installer}`);
  assert.equal((await ask('/download/linux-deb')).status, 404, 'nothing of that kind released yet');
  assert.equal((await ask('/download/mac-arm64')).status, 404, 'a listed name that is no release file is refused');
});

test('only release files are read: no other key of the bucket, and nothing outside the folder', async () => {
  assert.equal((await ask('/download/latest.json')).status, 404);
  // An address that climbs out is no download: the URL drops the climb before the Worker sees it.
  assert.equal(new URL(new Request('https://stargrim.com/download/../art/index.json').url).pathname, '/art/index.json');
  assert.equal((await ask('/download/Stargrim-2026.1201.900-windows-x64-setup.exe')).status, 404);
  assert.equal((await ask(`/download/${installer}`, { method: 'POST' })).status, 405);
});

test('a HEAD says the size without the bytes', async () => {
  const head = await ask(`/download/${installer}`, { method: 'HEAD' });
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal(await head.text(), '');
});

test("a range's bytes are named from its offset, its length or its suffix", () => {
  assert.equal(rangeOf(undefined, 10), null);
  assert.equal(rangeOf({ offset: 0, length: 10 }, 10), null);
  assert.equal(rangeOf({ offset: 4 }, 10), '4-9/10');
  assert.equal(rangeOf({ suffix: 3 }, 10), '7-9/10');
});

test('a latest.json that does not read sends no one anywhere', async () => {
  const broken = bucketOf({ 'latest.json': '{ not json' });
  const moved = await download(new Request('https://stargrim.com/download/windows'), broken);
  assert.equal(moved.status, 404);
});

test('a range R2 cannot read is past the end (416), not written as bytes (the whole file), or a failure', async () => {
  // R2 throws on any single range it cannot read, as this bucket does on a range of the installer.
  const refusing: DownloadBucket = {
    get: async (key, options) => {
      if (options?.range) throw new Error('InvalidRange');
      return bucket.get(key);
    },
    head: (key) => bucket.head(key),
  };
  const asking = (range: string) =>
    download(new Request(`https://stargrim.com/download/${installer}`, { headers: { range } }), refusing);
  const past = await asking('bytes=900-999');
  assert.deepEqual([past.status, past.headers.get('content-range')], [416, 'bytes */10']);
  const words = await asking('lines=1-2');
  assert.deepEqual([words.status, await words.text()], [200, '0123456789']);
  await assert.rejects(asking('bytes=2-5'), /InvalidRange/, 'a range the file holds failed for another reason');
});

test('a range written backwards, which R2 cannot read, is ignored and the whole file sent', async () => {
  const backwards = (headers?: Headers) => /^bytes=(\d+)-(\d+)$/.exec(headers?.get('range') ?? '');
  const strict: DownloadBucket = {
    ...bucket,
    get: async (key, options) => {
      const asked = backwards(options?.range);
      if (asked && Number(asked[2]) < Number(asked[1])) throw new Error('InvalidRange');
      return bucket.get(key, options);
    },
  };
  const whole = await download(
    new Request(`https://stargrim.com/download/${installer}`, { headers: { range: 'bytes=5-2' } }),
    strict,
  );
  assert.equal(whole.status, 200);
  assert.equal(await whole.text(), '0123456789');
});
