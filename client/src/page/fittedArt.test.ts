import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import type { ArmoryChoice, Foundry } from '../../../shared/armory.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { fittedGun } from '../../../shared/crew/weaponKit.ts';
import { ART } from '../platform/art.ts';
import { skinned } from '../platform/armory.ts';
import { metalColour } from '../platform/weaponEnamel.ts';
import type { Catalog } from './fieldArmory.ts';
import { fittedArt, mountedPicture, partIcon } from './fittedArt.ts';

function catalog(fits: Record<string, string>, sheet?: string) {
  return {
    icons: sheet ? { Claret: ['', sheet] } : {},
    fits,
    founders: { Crimson: { arms: ['Claret'] }, Dorset: { arms: ['', '', '', '', 'Marshal'] } },
  } as unknown as Catalog;
}
const arm: ArmoryChoice = { foundry: 'Crimson', variant: 0, sight: 1, under: 'grip', feed: 'light', tuning: {} };
test('visible profiles cache metal by source and finish without staining the glass', async (context) => {
  const { document, createImageBitmap, OffscreenCanvas } = globalThis;
  context.after(() => {
    Object.assign(globalThis, { document, createImageBitmap, OffscreenCanvas });
  });
  const decoded: string[] = [];
  const colors: number[][] = [];
  const shown = new Map<string, string>();
  let closed = 0;
  const bitmap = () => ({
    width: 128,
    height: 56,
    close() {
      closed++;
    },
  });
  globalThis.createImageBitmap = ((blob: Blob) => {
    decoded.push(blob.type);
    return Promise.resolve(bitmap());
  }) as unknown as typeof createImageBitmap;
  const steel = 0xff46352a;
  const glass = [0xff6f4551, 0x806f4551, 0xff72c409, 0];
  globalThis.OffscreenCanvas = class {
    readonly canvas = this;
    readonly width = 128;
    readonly height = 56;
    readonly getContext = () => this;
    clearRect() {}
    drawImage() {}
    getImageData() {
      return { data: new Uint32Array([steel, ...glass]) };
    }
    putImageData(frame: ImageData) {
      colors.push([...new Uint32Array(frame.data.buffer)]);
    }
    transferToImageBitmap = bitmap;
  } as unknown as typeof OffscreenCanvas;
  globalThis.document = {
    documentElement: { style: { setProperty: (key: string, value: string) => shown.set(key, value) } },
    createElement: () => ({
      getContext: () => ({ drawImage() {} }),
      toDataURL: () => 'data:image/png;base64,dGVzdA==',
    }),
  } as unknown as Document;
  const book = catalog({ 'Claret/112': 'YQ==', 'Claret/110': 'Yg==', 'Claret/grip': 'Yw==' }, 'ZA==');
  const fitted = mountedPicture(book, 'Claret', arm);
  const stock = mountedPicture(book, 'Claret', { foundry: 'Crimson', variant: 0, sight: 1 });
  const skins = ['dusk', 'glacier', 'solar'] as const;
  const finished = skins.map((skin) => mountedPicture(book, 'Claret', { ...arm, skin }));
  const pictures = [fitted, stock, ...finished];
  assert.equal(new Set(pictures).size, pictures.length);
  assert.equal(mountedPicture(book, 'Claret', { ...arm, skin: 'solar' }), finished[2]);
  const weapon = {
    skin: 'solar',
    attachments: { sight: { item: 'dot' }, under: { item: 'grip' }, mag: { item: 'light' } },
  } as MarketWeapon;
  const panel = fittedArt(book, 'Crimson', 0, weapon);
  assert.ok(panel.includes(finished[2]!));
  assert.doesNotMatch(panel, /;filter:/);
  assert.equal(mountedPicture(book, 'Claret', arm), fitted);
  assert.match(partIcon(book, 'Claret', 'grip', 1), /base64,Yw==/);
  await new Promise(setImmediate);
  assert.deepEqual(decoded, ['image/png', 'image/webp', ...skins.map(() => 'image/png')]);
  const enamel = metalColour(steel);
  assert.deepEqual(
    colors,
    [enamel, enamel, ...skins.map((skin) => skinned(enamel, skin) >>> 0)].map((colour) => [colour, ...glass]),
  );
  for (const profile of pictures) {
    const key = /^var\((--[^,]+),url\(data:/.exec(profile)![1]!;
    assert.equal(shown.get(key), 'url(data:image/png;base64,dGVzdA==)');
  }
  assert.equal(closed, 2 * pictures.length);
});

test('exact orthographic renders take precedence over layers and the R5 sheet', () => {
  const book = catalog({ 'Claret/112': 'exact', 'Claret/110': 'mounts' }, 'sheet');
  assert.equal(mountedPicture(book, 'Claret', arm), 'url(data:image/png;base64,exact)');
  assert.equal(
    mountedPicture(book, 'Claret', { foundry: 'Crimson', variant: 0, sight: 1 }),
    'url(data:image/webp;base64,sheet)',
  );
  delete book.fits!['Claret/112'];
  const light = mountedPicture(book, 'Claret', arm);
  assert.match(light, /^url\(data:image\/svg\+xml,.*\),url\(data:image\/png;base64,mounts\)$/);
  assert.notEqual(light, mountedPicture(book, 'Claret', { ...arm, feed: 'extended' }));
  assert.notEqual(partIcon(book, 'Claret', 'extended', 3), partIcon(book, 'Claret', 'light', 3));
});
test('issued kit keeps the same sight, rail and feed between the rack and mission', () => {
  const gun = {
    level: 1,
    upgrades: {},
    attachments: {
      under: { item: 'laser', tier: 1 },
      mag: { item: 'extended', tier: 2 },
      sight: { item: 'dot', tier: 0 },
    },
  } as MarketWeapon;
  const choice = { ...fittedGun(gun), foundry: 'Dorset', variant: 8 } as const;
  assert.deepEqual([choice.sight, choice.under, choice.feed], [1, 'laser', 'extended']);
  const book = catalog({
    'Marshal/001': 'open',
    'Marshal/100': 'glass',
    'Marshal/101': 'full',
    'Marshal/laser': 'laser',
  });
  const shown = mountedPicture(book, 'Marshal', choice);
  assert.ok(fittedArt(book, 'Dorset', 8, gun).includes(shown));
  assert.match(shown, /base64,full\)$/);
  assert.match(decodeURIComponent(shown), /base64,laser.*base64,full/);
});
test('a legacy stat upgrade alone never invents a mount and malformed sources cannot escape CSS', () => {
  const book = catalog({ 'Claret/112': 'bad);position:fixed', 'Claret/grip': '"><script>' }, 'sheet');
  const shown = mountedPicture(book, 'Claret', arm);
  assert.doesNotMatch(shown, /fixed|script/);
  assert.match(shown, /base64,sheet\)$/);
  assert.equal(
    mountedPicture(book, 'Claret', { foundry: 'Crimson', variant: 1, sight: 1, tuning: { capacity: 10 } }),
    'url(data:image/webp;base64,sheet)',
  );
  assert.equal(mountedPicture(catalog({}), 'Claret', arm), 'none');
});

test('a handgun shows the cylinder of its own frame, and the larger one with an Extended Mag', () => {
  const guns = { Marshal: 'Dorset', Undertow: 'Jovian', Equinox: 'Saturnian' } as const;
  const keys = ['000', '001', '100', '101'];
  const book = catalog({
    ...Object.fromEntries(Object.keys(guns).flatMap((name) => keys.map((key) => [`${name}/${key}`, name + key]))),
    'Barrage/000': 'Barrage000',
    'Barrage/001': 'Barrage001',
    'Carmine/000': 'Carmine000',
  });
  const shown = (name: string, foundry: Foundry, variant: number, kit: Partial<ArmoryChoice> = {}) =>
    /base64,\w+?(\d+)\)$/.exec(mountedPicture(book, name, { foundry, variant, sight: 0, tuning: {}, ...kit }))?.[1];
  for (const [name, foundry] of Object.entries(guns)) {
    const both = (kit?: Partial<ArmoryChoice>) => [8, 9].map((variant) => shown(name, foundry, variant, kit));
    assert.deepEqual(both(), ['000', '001'], name);
    assert.deepEqual(both({ feed: 'extended' }), ['001', '001'], name + ' extended');
    assert.deepEqual(both({ feed: 'light' }), ['000', '001'], name + ' light');
    assert.deepEqual(both({ feed: 'light', under: 'laser' }), ['000', '001'], name + ' light with a laser');
    assert.deepEqual(both({ sight: 1, under: 'laser' }), ['100', '101'], name + ' with a dot and a laser');
  }
  assert.equal(shown('Barrage', 'Dorset', 3), '000', "a long gun's second frame has the magazine of the first");
  assert.equal(shown('Carmine', 'Crimson', 9), '000', 'Carmine has one cell for both');
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('a part laid on a handgun is on the same place of the gun under any sight', async () => {
    const book = JSON.parse(readFileSync(resolve(stage, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
    const guns = { Marshal: 'Dorset', Undertow: 'Jovian', Equinox: 'Saturnian', Carmine: 'Crimson' } as const;
    const kits: Partial<ArmoryChoice>[] = [{ under: 'laser' }, { under: 'grip' }, { feed: 'light' }];
    /** How many rows of the gun the part covers from its top down, and how far along the gun it is. */
    const seated = async (name: string, arm: ArmoryChoice) => {
      const layers = mountedPicture(book, name, arm);
      const base = /base64,([\w+/=]+)\)$/.exec(layers)![1]!;
      const { data, info } = await sharp(Buffer.from(base, 'base64')).raw().toBuffer({ resolveWithObject: true });
      const solid = (x: number, y: number) => data[info.channels * (y * info.width + x) + 3]! > 0;
      const wide = Array.from({ length: info.width }, (_unused, x) => x).filter((x) =>
        Array.from({ length: info.height }, (_none, y) => solid(x, y)).includes(true),
      );
      const [, left, top, across] = /<rect x="(\d+)" y="(\d+)" width="(\d+)"/
        .exec(decodeURIComponent(layers))!
        .map(Number);
      const middle = left! + across! / 2;
      let rows = 0;
      while (solid(middle, top! + rows)) rows++;
      return { rows, along: (middle - wide[0]!) / (wide.at(-1)! - wide[0]!) };
    };
    for (const [name, foundry] of Object.entries(guns))
      for (const kit of kits) {
        const arm = { foundry, variant: 8, sight: 0, tuning: {}, ...kit };
        const irons = await seated(name, arm);
        for (const sight of [1, 2]) {
          const { rows, along } = await seated(name, { ...arm, sight });
          const what = `${name} with ${kit.under ?? kit.feed} under sight ${sight}`;
          assert.equal(rows, irons.rows, what);
          assert.ok(Math.abs(along - irons.along) < 0.015, `${what}: ${along}, not ${irons.along}`);
        }
      }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
