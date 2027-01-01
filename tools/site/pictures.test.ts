import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { latticeLook } from '../../client/src/mission/hostiles/appearance.ts';
import { w, h } from '../../client/src/mission/hostiles/shrikeInk.ts';
import { paintShrike } from '../../client/src/mission/hostiles/shrikeRig.ts';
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
  mkdirSync(join(site, 'sprites'));
  writeFileSync(join(site, 'sprites/anim.json'), '{"husk":{"n":4}}');
  copyFileSync(join(SITE, 'files.json'), join(site, 'files.json'));
  const shown = new Set(rowsOf(filesAt(site)).map((row) => row[3]));
  for (const path of shown) {
    if (path.endsWith('.svg')) continue;
    mkdirSync(join(site, dirname(path)), { recursive: true });
    await painted(320, 180).toFile(join(site, path));
  }
  return site;
}

test('the staged field guide retains the existing sheets and shows the three Shrike strains from the game', async () => {
  const site = await staged();
  try {
    const result = run(site);
    assert.equal(result.status, 0, result.stderr);
    const atlas = JSON.parse(readFileSync(join(site, 'sprites/anim.json'), 'utf8')) as {
      husk: { n: number };
      shrike: {
        forms: string[];
        cols: number;
        anims: Record<string, { base: number; count: number; duration: number }>;
      };
    };
    assert.deepEqual(atlas.husk, { n: 4 });
    const { forms, cols, anims } = atlas.shrike;
    assert.deepEqual(forms, ['Needle', 'Fan', 'Thorn']);
    const room = readFileSync(new URL('../../crates/mission/src/shrike.rs', import.meta.url), 'utf8');
    const strains = Array.from(room.matchAll(/windup: ([\d.]+), speed: ([\d.]+)/g));
    assert.equal(strains.length, forms.length);
    const sheet = join(site, 'sprites/shrike.png');
    for (const [morph, strain] of strains.entries()) {
      const take = (key: string) => anims[morph + '_' + key + '_0']!;
      assert.equal(take('windup').duration, Number(strain[1]));
      assert.equal(take('attack').duration, 10 / Number(strain[2]));
      for (const [key, clip] of [
        ['idle', 'idle'],
        ['walk', 'fly'],
        ['windup', 'charge'],
        ['attack', 'fire'],
      ] as const) {
        const { base, count } = take(key);
        const cell = base + count - 1;
        const image = await sharp(sheet)
          .extract({ left: (cell % cols) * w, top: Math.floor(cell / cols) * h, width: w, height: h })
          .raw()
          .toBuffer();
        const actual = new Uint32Array(w * h);
        const phase = clip === 'idle' || clip === 'fly' ? (count - 1) / count : 1;
        paintShrike(
          actual,
          latticeLook(1847, 'shrike', morph),
          morph,
          clip,
          phase,
          clip === 'fly' ? 1 : 0,
          clip === 'charge',
        );
        assert.deepEqual(image, Buffer.from(actual.buffer));
      }
    }
    assert.match(readFileSync(join(SITE, 'universe.js'), 'utf8'), /'shrike',\s*'Shrike'/);
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});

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
