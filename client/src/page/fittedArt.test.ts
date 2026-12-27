import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArmoryChoice } from '../../../shared/armory.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { fittedGun } from '../../../shared/crew/weaponKit.ts';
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
    'Marshal/000': 'empty',
    'Marshal/001': 'full',
    'Marshal/dot': 'glass',
    'Marshal/laser': 'laser',
  });
  const shown = mountedPicture(book, 'Marshal', choice);
  assert.ok(fittedArt(book, 'Dorset', 8, gun).includes(shown));
  assert.match(shown, /base64,full\)$/);
  assert.match(decodeURIComponent(shown), /base64,laser.*base64,glass/);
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
