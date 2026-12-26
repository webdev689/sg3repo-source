import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BOX, FIRST, type PressFiles, THUMBNAILS } from './pictures.ts';

const SITE = fileURLToPath(new URL('../../site/', import.meta.url));
const SCRIPT = fileURLToPath(new URL('pictures.ts', import.meta.url));
const filesAt = (site: string) => JSON.parse(readFileSync(join(site, 'files.json'), 'utf8')) as PressFiles;
const rowsOf = (files: PressFiles) => Object.values(files.groups).flat();
const pixels = (file: string) => sharp(file).removeAlpha().raw().toBuffer();
const run = (site: string) => spawnSync(process.execPath, [SCRIPT, site], { encoding: 'utf8' });

/** A picture whose every pixel differs from the next, as a painted one's do. */
const painted = (width: number, height: number) =>
  sharp(Buffer.from(Uint8Array.from({ length: width * height * 3 }, (_unused, index) => (index * 7919) >> 5)), {
    raw: { width, height, channels: 3 },
  });

/** The website's own page and list in a folder of their own, with a picture for each one they name. */
async function staged(): Promise<string> {
  const site = mkdtempSync(join(tmpdir(), 'website-'));
  for (const name of ['index.html', 'files.json', 'gameplay.js']) copyFileSync(join(SITE, name), join(site, name));
  const shown = new Set([`art/${FIRST}`, ...rowsOf(filesAt(site)).map((row) => row[3])]);
  for (const path of shown) {
    if (path.endsWith('.svg')) continue;
    mkdirSync(join(site, dirname(path)), { recursive: true });
    await painted(320, 180).toFile(join(site, path));
  }
  return site;
}

test("the page's first picture is sent as a WebP of the same pixels, by one name wherever the page has it", async () => {
  const site = await staged();
  try {
    const { status, stderr } = run(site);
    assert.equal(status, 0, stderr);
    const page = readFileSync(join(site, 'index.html'), 'utf8');
    assert.ok(!page.includes(FIRST), 'the PNG is fetched nowhere in the page');
    assert.match(page, /<link rel="preload" href="art\/Crimson-Flight\.webp" as="image"/);
    assert.match(page, /<img class="sky visible" src="art\/Crimson-Flight\.webp"/);
    assert.match(page, /<button data-scene="Crimson-Flight\.webp"/);
    const gallery = readFileSync(join(site, 'gameplay.js'), 'utf8');
    assert.match(gallery, /'Key art', 'art\/Crimson-Flight\.png', 'art\/Crimson-Flight\.webp'\]/);
    const [before, after] = [
      await pixels(join(site, 'art', FIRST)),
      await pixels(join(site, 'art/Crimson-Flight.webp')),
    ];
    assert.ok(before.equals(after), 'not one pixel differs');
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});

test('the press kit shows a small picture for each file, and what it saves stays as it was', async () => {
  const site = await staged();
  try {
    const before = rowsOf(filesAt(site));
    assert.equal(run(site).status, 0);
    const after = rowsOf(filesAt(site));
    assert.deepEqual(
      after.map((row) => row.slice(0, 3)),
      before.map((row) => row.slice(0, 3)),
    );
    for (const [index, [name, , , shown]] of after.entries()) {
      if (shown.endsWith('.svg')) continue;
      assert.ok(shown.startsWith(`${THUMBNAILS}/`), name);
      const { width, height } = await sharp(join(site, shown)).metadata();
      assert.ok(width <= BOX.width && height <= BOX.height, `${name} is ${width}x${height}`);
      assert.notEqual(shown, before[index]?.[3]);
    }
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});

test('a picture the pack lacks stops the deploy', async () => {
  const site = await staged();
  try {
    rmSync(join(site, 'images/front.jpg'));
    assert.notEqual(run(site).status, 0);
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});
