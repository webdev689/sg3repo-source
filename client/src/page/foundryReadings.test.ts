import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { Catalog } from './fieldArmory.ts';
import { foundryReadings } from './foundryReadings.ts';
import { shelves } from './marketPanel.ts';
import { weaponMeters, weaponReference } from './weaponInspection.ts';

const maker = (gun: string) => ({ arms: [gun], intrinsic: '', rule: '', tech: '' });
const frame = { family: 'Carbine', mag: 36, capacity: 600, note: '' };
const book: Catalog = {
  founders: { Crimson: maker('Claret'), Jovian: maker('Horizon'), Saturnian: maker('Furrow'), Dorset: maker('Sentry') },
  types: [
    { ...frame, name: 'Auto', damage: 10, range: 18, rpm: 780, reload: 1.5 },
    { ...frame, name: 'Burst', damage: 20, range: 35, rpm: 350, reload: 1.52 },
    { ...frame, name: 'Powered', damage: 120, range: 90, rpm: 60, reload: 1.5 },
  ],
  icons: {},
};

test('switching fire control uses Weapon Details values, labels and whole-catalog scale', () => {
  const before = structuredClone(book);
  const ref = weaponReference(book.types);
  assert.deepEqual(ref, { damage: 120, range: 90, rpm: 780, reload: 1.5 });
  const auto = foundryReadings(book, 'Crimson', 0);
  const burst = foundryReadings(book, 'Crimson', 1);
  assert.ok(auto.includes(weaponMeters(book.types[0]!, ref, 'Vent')));
  assert.match(auto, /Vent speed<\/small><b>1\.50 s/);
  assert.match(auto, /width:20%/);
  assert.match(burst, /aria-label="Claret · Burst base stats"/);
  assert.ok(burst.includes(weaponMeters(book.types[1]!, ref, 'Vent')));
  for (const value of ['20', '35 m', '350 RPM', '1.52 s']) assert.ok(burst.includes('<b>' + value + '</b>'));
  assert.ok(burst.includes('width:' + (1.5 / 1.52) * 100 + '%'));
  assert.match(foundryReadings(book, 'Dorset', 1), /Reload speed<\/small><b>1\.52 s/);
  assert.doesNotMatch(burst, /sfAmmo|XP|perk|equipped|issued|level/i);
  assert.deepEqual(book, before);
});

test('fractional values follow the shared rounding and catalog names stay inside the label', () => {
  const edited = structuredClone(book);
  edited.founders.Jovian.arms[0] = 'Horizon "A"';
  edited.types[0] = { ...edited.types[0]!, name: 'Auto <A>', damage: 15.875, range: 21.4, rpm: 400.6, reload: 2.125 };
  const html = foundryReadings(edited, 'Jovian', 0);
  assert.match(html, /Horizon &quot;A&quot; · Auto &lt;A&gt; base stats/);
  for (const value of ['15.88', '21.4 m', '401 RPM', '2.13 s']) assert.ok(html.includes('<b>' + value + '</b>'));
});

test('missing models, incomplete comparisons and unknown variants cannot invent readings', () => {
  const invalid = structuredClone(book);
  invalid.types[1]!.reload = 0;
  for (const html of [
    foundryReadings(book, 'Jovian', 2),
    foundryReadings(book, 'Dorset', 11),
    foundryReadings(invalid, 'Saturnian', 0),
  ]) {
    assert.match(html, /Weapon stats unavailable/);
    assert.doesNotMatch(html, /sfReading|NaN|Infinity|undefined/);
  }
});

const stage = process.env.STARGRIM_REFERENCE;
test('all 40 staged frames match the armory shelf and the inspector before upgrades', { skip: !stage }, () => {
  const catalog = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
  const rows = (html: string) => html.match(/<div class="sfReading"[\s\S]*?<\/div>/g) ?? [];
  assert.equal(catalog.types.length, 10);
  for (const faction of factions) {
    for (const variant of catalog.types.keys()) {
      const name = catalog.founders[faction].arms[variant >> 1]!;
      const item = { kind: 'weapon', id: faction, variant, name } as const;
      const market = shelves(
        {
          index: 2,
          name: 'Tal',
          commander: 'Rook',
          market: { id: 'armory' },
          lines: [],
          localCrew: false,
          steady: true,
        },
        {
          pledge: faction,
          items: [{ item, price: 100, owned: 0 }],
          credits: 0,
          shards: 0,
          revision: '',
          resetsAt: null,
        },
        0,
        catalog,
      );
      const comparison = rows(foundryReadings(catalog, faction, variant));
      assert.equal(comparison.length, 4);
      assert.deepEqual(rows(market), [...comparison, ...comparison]);
    }
  }
});
