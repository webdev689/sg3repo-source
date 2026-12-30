import { fieldSkins } from '../../../shared/armory.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import type { Foundry } from '../../../shared/armory.ts';
import { materials, parts, salvage, trinkets, scrap, resale, itemName, rewards } from '../../../shared/crew/cargo.ts';
import { protection } from '../../../shared/crew/protection.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { ART, artAt } from '../platform/art.ts';
import { itemCell, itemSide, lootIcon, gradeInk } from '../platform/loot.ts';
import { cargoIcon } from './cargoIcon.ts';
import { cells, inspectCargo } from './cargoPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { art } from './marketPanel.ts';
import { fittedArt, partIcon } from './fittedArt.ts';

test('all loose goods use separate sheet cells in storage, on a rack and when inspected', () => {
  const seen = new Set<number>();
  const book = { founders: {} } as Catalog;
  for (const kind of [...parts, ...materials, ...salvage, ...fieldSkins, ...trinkets, ...scrap]) {
    const item = { kind, id: kind, count: 1, x: 0, y: 0, tier: 0 };
    const locker = { name: 'Field loot', key: 'source', grid: { width: 5, height: 4, items: [item] } };
    const panel = { lockers: [locker] };
    const index = itemCell(kind, 0);
    assert.ok(index >= 20 * itemSide && index < 58 * itemSide && !seen.has(index));
    seen.add(index);
    const ink = cargoIcon(kind, 0);
    const found = [...trinkets, ...scrap].some((key) => key === kind);
    assert.ok(ink.includes(artAt(found ? 'mission/items/finds' : 'mission/items/icons')));
    const left = index - (found ? 41 * itemSide : 0);
    assert.ok(left >= 0 && left < (found ? 17 : 41) * itemSide);
    assert.ok(ink.includes(`viewBox="${left} 0 ${itemSide} ${itemSide}"`));
    const credits = resale(kind);
    if (credits)
      assert.ok(
        art({ kind: 'sale', id: kind, serial: 'i1', tier: 0, count: 1, name: itemName(kind), credits }).includes(ink),
      );
    assert.equal(ink, lootIcon(item));
    assert.equal(ink, partIcon(book, 'Sentry', kind, 0));
    assert.ok(cells(panel, locker, 0).includes(ink));
    assert.ok(inspectCargo(panel, locker, item).includes(ink));
  }
  assert.equal(seen.size, 38);
  for (const kind of [...parts, 'frag'] as const) {
    const colors = kind === 'frag' ? gradeInk.slice(0, 3) : gradeInk;
    for (const [tier, color] of colors.entries()) {
      assert.equal(itemCell(kind, tier), itemCell(kind, 0));
      assert.equal(lootIcon({ kind, tier }).split(`fill="${color}"`).length - 1, tier + 1);
    }
  }
});

test('each issued piece and faction reward has distinct artwork shared by the hold, inspection and vendors', () => {
  const seen = new Set<string>();
  const inspect = (kind: (typeof protection)[number] | (typeof rewards)[number], tier: number) => {
    const slot = { kind, tier, count: 1, id: 'i1', x: 0, y: 0 };
    const locker = { name: 'Vessel', key: 'vessel', grid: { width: 5, height: 4, items: [slot] } };
    const panel = { lockers: [locker], materials: 0 };
    const ink = cargoIcon(kind, tier);
    assert.ok(cells(panel, locker, 0).includes(ink));
    assert.ok(inspectCargo(panel, locker, slot).includes(ink));
    assert.ok(!seen.has(ink));
    seen.add(ink);
    return ink;
  };
  for (const kind of protection) {
    for (const [tier, color] of gradeInk.entries()) {
      const ink = inspect(kind, tier);
      assert.ok(ink.includes(color));
      assert.ok(art({ kind: 'protection', id: kind, tier, name: itemName(kind) }).includes(ink));
    }
  }
  for (const kind of rewards) inspect(kind, 0);
});

const stage = process.env['STARGRIM_REFERENCE'];
test(
  'the pack uses the workshop profile, including mounts and finish, on both frames of all twenty guns',
  { skip: !stage },
  () => {
    const book = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
    const profiles = new Set<string>();
    for (const foundry of Object.keys(book.founders) as Foundry[]) {
      for (const [index, name] of book.founders[foundry].arms.entries()) {
        for (const variant of [index * 2, index * 2 + 1]) {
          const weapon: MarketWeapon = {
            source: 'owned',
            id: name,
            tier: 1,
            rarity: 'Uncommon',
            level: 1,
            cap: 20,
            xp: 0,
            perLevel: 1000,
            perks: [],
            upgrades: {},
            skin: 'glacier',
            attachments: {
              sight: { item: index === 2 ? 'scope' : 'dot', tier: 1 },
              ...(index !== 4 && { under: { item: 'grip', tier: 2 } }),
              mag: { item: 'extended', tier: 0 },
            },
          };
          const slot = {
            kind: 'weapon' as const,
            id: name,
            x: 0,
            y: 0,
            count: 1,
            tier: 1,
            variant,
            weapon,
            turned: true,
          };
          const locker = { name: 'Pack', key: 'pack', grid: { width: 5, height: 5, items: [slot] } };
          const panel = { lockers: [locker], book, foundry };
          const shown = fittedArt(book, foundry, variant, weapon);
          assert.notEqual(shown, fittedArt(book, foundry, variant, { ...weapon, attachments: {} }));
          assert.match(shown, /base64,/);
          assert.doesNotMatch(shown, /;filter:/, 'a whole-picture filter would tint the optics');
          const grid = cells(panel, locker, 0);
          assert.ok(grid.includes(shown) && grid.includes('data-turn'), name);
          assert.ok(inspectCargo(panel, locker, slot).includes(shown), name);
          profiles.add(shown);
        }
      }
    }
    assert.equal(profiles.size, 20);
  },
);

test(
  'every legal combination of optics, underbarrel and feed has a distinct fitted profile per model',
  { skip: !stage },
  () => {
    const book = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
    let combinations = 0;
    for (const foundry of Object.keys(book.founders) as Foundry[]) {
      for (const [idx, name] of book.founders[foundry].arms.entries()) {
        const profiles = new Set<string>();
        const empty: MarketWeapon = {
          source: 'owned',
          id: name,
          tier: 0,
          rarity: 'Common',
          level: 1,
          cap: 20,
          xp: 0,
          perLevel: 1000,
          perks: [],
          upgrades: {},
        };
        for (const sight of [undefined, 'dot', 'optic', 'scope'] as const) {
          if (sight === 'scope' && idx !== 2) continue;
          for (const under of [undefined, 'grip', 'laser'] as const) {
            for (const mag of [undefined, 'extended', 'light'] as const) {
              const model = fittedArt(book, foundry, idx * 2, {
                ...empty,
                attachments: {
                  ...(sight && { sight: { item: sight, tier: 0 } }),
                  ...(under && { under: { item: under, tier: 0 } }),
                  ...(mag && { mag: { item: mag, tier: 0 } }),
                },
              });
              assert.ok(model.includes('base64,') && !profiles.has(model), [name, sight, under, mag].join('/'));
              profiles.add(model);
              combinations++;
            }
          }
        }
      }
    }
    assert.equal(combinations, 576);
  },
);
