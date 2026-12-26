import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BOX, type PressFiles, THUMBNAILS } from './pictures.ts';

const SITE = fileURLToPath(new URL('../../site/', import.meta.url));
const SCRIPT = fileURLToPath(new URL('pictures.ts', import.meta.url));
const filesAt = (site: string) => JSON.parse(readFileSync(join(site, 'files.json'), 'utf8')) as PressFiles;
const rowsOf = (files: PressFiles) => Object.values(files.groups).flat();
const run = (site: string) => spawnSync(process.execPath, [SCRIPT, site], { encoding: 'utf8' });

/** A picture whose every pixel differs from the next, as a painted one's do. */
const painted = (width: number, height: number) =>
  sharp(Buffer.from(Uint8Array.from({ length: width * height * 3 }, (_unused, index) => (index * 7919) >> 5)), {
    raw: { width, height, channels: 3 },
  });

/** The website's own list in a folder of its own, with a picture for each one it names. */
async function staged(): Promise<string> {
  const site = mkdtempSync(join(tmpdir(), 'website-'));
  copyFileSync(join(SITE, 'files.json'), join(site, 'files.json'));
  const shown = new Set(rowsOf(filesAt(site)).map((row) => row[3]));
  for (const path of shown) {
    if (path.endsWith('.svg')) continue;
    mkdirSync(join(site, dirname(path)), { recursive: true });
    await painted(320, 180).toFile(join(site, path));
  }
  return site;
}

test('the press library shows a small picture for each file, and what it saves stays as it was', async () => {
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
