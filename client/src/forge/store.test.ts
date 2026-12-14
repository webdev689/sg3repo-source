import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { BLOCK_BYTES, ForgeStore, PackBlocks, joinedRange, pictureRange } from './store.ts';

const manifest = { base: 'https://renders.example/', index: 'index/a.json', tables: {} };
const index = {
  packs: ['packs/first.webp', 'packs/second.webp'],
  pictures: { 'unisex/body_idle.png': [1, 100, 50, 'image/webp'] as const },
};

test('a picture is read from its pack by its byte range, the last byte included', () => {
  assert.deepEqual(pictureRange(manifest, index, 'unisex/body_idle.png'), {
    url: 'https://renders.example/packs/second.webp',
    range: 'bytes=100-149',
    type: 'image/webp',
  });
});

test('a picture the index does not hold has no range', () => {
  assert.equal(pictureRange(manifest, index, 'unisex/nothing_idle.png'), null);
});

test('pictures that lie in one block of a pack come in one request, and one across two blocks takes both', async () => {
  const pack = Uint8Array.from({ length: BLOCK_BYTES * 2 + 100 }, (_unused, index) => index % 251);
  const asked: string[] = [];
  const read = (_url: string, range: readonly [number, number]) => {
    asked.push(range.join('-'));
    const bytes = pack.slice(range[0], range[1] + 1).buffer;
    return Promise.resolve({ bytes, total: pack.length });
  };
  const blocks = new PackBlocks(read);
  const url = 'https://renders.example/packs/first.webp';
  const one = new Uint8Array(await blocks.bytes(url, 10, 19));
  const two = new Uint8Array(await blocks.bytes(url, 500, 599));
  assert.deepEqual([...one], [...pack.slice(10, 20)]);
  assert.deepEqual([...two], [...pack.slice(500, 600)]);
  assert.deepEqual(asked, [`0-${BLOCK_BYTES - 1}`], 'both from the first block, read once');
  const across = new Uint8Array(await blocks.bytes(url, BLOCK_BYTES - 5, BLOCK_BYTES * 2 + 50));
  assert.deepEqual([...across], [...pack.slice(BLOCK_BYTES - 5, BLOCK_BYTES * 2 + 51)]);
  assert.equal(asked.length, 3, 'the second and the last, shorter, block');
});

test('a pack sent whole for a block is read from its start', async () => {
  const pack = Uint8Array.from({ length: BLOCK_BYTES + 1000 }, (_unused, index) => index % 7);
  const blocks = new PackBlocks(() => Promise.resolve({ bytes: pack.slice().buffer, total: pack.length }));
  const offset = BLOCK_BYTES + 600;
  const read = new Uint8Array(await blocks.bytes('https://renders.example/packs/whole.webp', offset, offset + 9));
  assert.deepEqual([...read], [...pack.slice(offset, offset + 10)]);
});

test('a strip and its depth side by side in one pack are one range, split where the first ends', () => {
  const place = (range: string, url = 'pack.webp', type = 'image/webp') => ({ url, range, type });
  assert.deepEqual(joinedRange(place('bytes=100-199'), place('bytes=200-349')), {
    where: place('bytes=100-349'),
    oneFirst: true,
    split: 100,
  });
  assert.deepEqual(joinedRange(place('bytes=200-349'), place('bytes=100-199')), {
    where: place('bytes=100-349'),
    oneFirst: false,
    split: 100,
  });
  assert.equal(joinedRange(place('bytes=100-199'), place('bytes=201-349')), null, 'a gap between them');
  assert.equal(joinedRange(place('bytes=100-199'), place('bytes=200-349', 'other.webp')), null, 'another pack');
  assert.equal(
    joinedRange(place('bytes=100-199'), place('bytes=200-349', 'pack.webp', 'image/png')),
    null,
    'another kind',
  );
});

test('without a manifest each strip is its own file beside the indexes, read whole', async () => {
  const asked: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string) => {
    asked.push(url);
    const found = url.endsWith('fp/looks.json');
    return Promise.resolve(found ? Response.json({ moves: {} }) : new Response('', { status: 404 }));
  }) as typeof fetch;
  try {
    const store = await ForgeStore.open('/forge/');
    assert.deepEqual(store.where('unisex/body_idle.png'), {
      url: '/forge/unisex/body_idle.png',
      range: null,
      type: 'image/png',
    });
    assert.deepEqual(await store.table('fp'), { moves: {} });
    assert.equal(await store.table('looks'), null, 'none drawn');
    assert.deepEqual(asked, ['/forge/renders.json', '/forge/fp/looks.json', '/forge/looks.json']);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a manifest whose R2 will not answer leaves the store reading the site’s own files', async () => {
  const realFetch = globalThis.fetch;
  const realWarn = console.warn;
  console.warn = () => undefined;
  globalThis.fetch = ((url: string) =>
    Promise.resolve(
      url === '/forge/renders.json'
        ? Response.json({ ...manifest, tables: { looks: 'tables/l.json' } })
        : url === '/forge/looks.json'
          ? Response.json({ bodies: {} })
          : new Response('', { status: 404 }),
    )) as typeof fetch;
  try {
    const store = await ForgeStore.open('/forge/');
    assert.equal(store.where('unisex/body_idle.png')?.url, '/forge/unisex/body_idle.png');
    assert.deepEqual(await store.table('looks'), { bodies: {} }, 'the index from the site, not R2');
  } finally {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
  }
});
