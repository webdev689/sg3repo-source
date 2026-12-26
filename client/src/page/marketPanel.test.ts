import { archetypeName, weaponStats } from '../../../shared/armory.ts';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { newRoster } from '../../../shared/crew/recruitRoster.ts';
import { lootIcon } from '../platform/loot.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { counters, marketNames, type MarketId } from '../../../shared/crew/market.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import { vendorGreeting } from '../../../shared/crew/marketStock.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { enlist } from '../../../shared/crew/crewForTests.ts';
import { envoyStage } from './envoyPanel.ts';
import { type Catalog } from './fieldArmory.ts';
import { bought, orderSummary, shelves, vendorLabel } from './marketPanel.ts';

/** A counter as a commander with no crew finds it. */
const browse = (id: MarketId, now: number) =>
  marketDesk(() => ({ getItem: () => null, setItem: () => undefined }), 'Rook', id, now);
function visit(id: MarketId): EnvoyMenu {
  return {
    index: counters.indexOf(id),
    name: 'Seller <X>',
    commander: 'Rook',
    market: { id },
    lines: ['Hello'],
    localCrew: true,
    steady: true,
  };
}
test('market stalls use the staffed conversation view and the Armory never presents a starter rack', () => {
  for (const id of counters) {
    const stage = envoyStage(visit(id));
    assert.ok(stage.includes(marketNames[id]));
    assert.match(stage, /Seller &lt;X&gt;/);
    assert.doesNotMatch(stage, /Recruitment|Faction envoy/);
  }
  const board = browse('armory', 0);
  const locked = shelves(visit('armory'), board, 0);
  assert.match(locked, /Foundry record required/);
  assert.doesNotMatch(locked, /pledge|visit an envoy|sign up/i);
  assert.doesNotMatch(vendorGreeting('armory', []), /pledge|visit an envoy/i);
  for (const ward of districts) assert.ok(locked.includes(ward.name));
  assert.doesNotMatch(locked, /mkGun|sfOpen|mkBuy|data-frame|data-item|grenade/i);
});

test('the counter says where a purchase went, and when an outfit can be worn', () => {
  const board = browse('convenience', 0);
  const [outfit, glyph] = board.items.slice(-2).map(({ item }) => bought(item));
  assert.match(outfit!, /added to your wardrobe\. You can wear it the next time you play\.$/);
  assert.match(glyph!, /added to your banner collection\.$/);
  const supplies = board.items.slice(0, 3);
  assert.deepEqual(
    supplies.map(({ item }) => bought(item)),
    [
      'Your crew now goes down with 3 Uncommon Medpatches each.',
      'Your crew now goes down with 3 Rare Medpatches each.',
      'Your crew now goes down with 4 Frags each.',
    ],
  );
});

test('the Market sells neither uniform a commander is issued', () => {
  for (let day = 0; day < 12; day++)
    assert.doesNotMatch(browse('convenience', day * 86_400_000).items.at(-2)!.item.name, /Fleet officer|Militia/);
});

test('stock pages distinguish purchase, insufficient funds and owned products', () => {
  const board = browse('convenience', 0);
  const offer = board.items.at(-1)!;
  const poor = shelves(visit('convenience'), { ...board, credits: 1000 }, 6);
  assert.match(poor, /id="mkBuy"[^>]*disabled/, 'looks cost Shards');
  assert.match(poor, /<b>0<\/b> Shards/);
  const rich = { ...board, shards: 130 };
  assert.match(shelves(visit('convenience'), rich, 6), /id="mkBuy"[^>]*>Buy/);
  assert.match(orderSummary('convenience', offer, rich), /You’ll have 80 Shards left/);
  assert.doesNotMatch(shelves(visit('convenience'), { ...board, items: [{ ...offer, owned: 1 }] }, 0), /id="mkBuy"/);
  const stock = browse('convenience', 0);
  const supply = shelves(visit('convenience'), stock, 0);
  assert.deepEqual(
    [...supply.matchAll(/data-item="\d".*?<b>([^<>]+)<\/b><\/button>/g)].map((match) => match[1]),
    ['Uncommon', 'Rare', 'Medpatch case'],
  );
  assert.match(supply, /Heals<\/small><b>50%[\s\S]*Each soldier<\/small><b>× 3/);
  const done = { ...stock, items: stock.items.map((each) => ({ ...each, owned: 1 })) };
  assert.doesNotMatch(shelves(visit('convenience'), done, 1), /id="mkBuy"/, 'nothing is sold twice');
  assert.match(
    orderSummary('convenience', stock.items[1]!, { ...stock, credits: 200 }),
    /3 Rare Medpatches from now on/,
  );
  assert.match(supply, /aria-controls="sfItemCard"/);
  assert.match(supply, /id="sfItemCard"/);
  assert.match(supply, /Pickup range/);
  assert.match(supply, /Common 25% · Uncommon 50% · Rare 75%/);
  assert.doesNotMatch(supply, /Blast radius|Max healing|sfGunCard/);
  assert.doesNotMatch(supply, /Refresh/);
});

test('the Market offers grenades using the field artwork and never advertises firearms or a pledge', () => {
  const board = browse('convenience', 0);
  const shelf = shelves(visit('convenience'), { ...board, credits: 300 }, 2);
  assert.match(shelf, /Frag pouch/);
  assert.match(shelf, /Each soldier<\/small><b>× 4/);
  assert.ok(shelf.includes(lootIcon({ kind: 'frag', tier: 0 })));
  assert.match(shelf, /id="mkBuy"/);
  const details = shelf.split('id="sfItemCard"')[1]!;
  assert.match(details, /class="sfDossier siSheet"/);
  assert.match(details, /Blast radius/);
  assert.match(details, /Price<\/small><b>300 Credits/);
  assert.doesNotMatch(details, /mkBuy|data-pay|sfGunCard/);
  assert.doesNotMatch(shelf, /mkGun|mkSealed|data-frame|Refresh/);
});
const stage = process.env['STARGRIM_REFERENCE'];
test(
  'each real pledge shows exactly its R5 models and both frames, from the rack through confirmation',
  { skip: !stage },
  () => {
    const book = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
    const data = visit('armory');
    for (const foundry of factions) {
      const files = new Map<string, string>();
      const open = () => ({
        getItem: (k: string) => files.get(k) ?? null,
        setItem: (k: string, value: string) => {
          files.set(k, value);
        },
      });
      enlist(open, data.commander, foundry, 0);
      const seen = new Set<number>();
      for (let day = 0; day < 10; day++) {
        const board = marketDesk(open, data.commander, 'armory', day * 86400000);
        assert.equal(board.items.length, 4);
        assert.ok(vendorLabel('armory', board).includes(foundry));
        const names = [board.items[0]!.item.name, board.items[2]!.item.name];
        const line = vendorGreeting(
          'armory',
          board.items.map((offer) => offer.item),
        );
        assert.ok(line.includes(foundry) && names.every((name) => line.includes(name)));
        for (const [i, offer] of board.items.entries()) {
          const item = offer.item;
          assert.ok(item.kind === 'weapon' && item.id === foundry);
          const variant = item.variant;
          const name = book.founders[foundry].arms[Math.floor(variant / 2)]!;
          const rack = shelves(data, board, i, book);
          assert.deepEqual(
            [...rack.matchAll(/<b>([^<>]+)<\/b><\/button>/g)].map((match) => match[1]),
            names,
          );
          assert.equal(rack.match(/data-frame=/g)?.length, 2);
          assert.ok(rack.includes('data-frame="' + i + '" aria-pressed="true"'));
          assert.match(rack, /<time>/);
          assert.match(rack, /aria-controls="sfGunCard"/);
          const details = rack.split('id="sfGunCard"')[1]!;
          assert.match(details, /class="sfDossier"/);
          assert.match(details, /Weapon perks/);
          assert.match(details, /Sights/);
          assert.match(details, /class="sfIntrinsic"/);
          assert.doesNotMatch(details, /data-pay|id="mkBuy"|id="sfItemCard"/);
          assert.match(details, /class="sfLevelTrack"/);
          assert.match(details, /0 \/ 1000 XP/);
          assert.match(details, /Common weapons have no perk slots/);
          assert.doesNotMatch(rack, /background-image:none/);
          const order = orderSummary('armory', offer, board, book);
          assert.ok(order.includes(name + ' · ' + book.types[variant]!.name));
          assert.ok(order.includes('crew armory'));
          seen.add(variant);
        }
      }
      assert.equal(seen.size, 10);
    }
  },
);

test('the Black Market previews the exact archetype, traits, available sights and attachment sprite', () => {
  const data = visit('black');
  const files = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => files.get(key) ?? null,
    setItem: (key: string, value: string) => void files.set(key, value),
  });
  enlist(open, data.commander, 'Crimson', 0);
  const founder = {
    arms: ['Claret', 'Sanguine', 'Rouge', 'Insurgent', 'Carmine'],
    intrinsic: 'Heat',
    rule: 'Vent',
    tech: 'Heat',
  };
  const book: Catalog = {
    founders: { Crimson: founder, Dorset: founder, Jovian: founder, Saturnian: founder },
    icons: { 'fit/Claret/grip': 'SEk=' },
    types: Array.from({ length: 10 }, () => ({
      family: 'Series',
      name: 'Legacy name',
      note: 'Old description',
      damage: 1,
      range: 1,
      rpm: 1,
      reload: 1,
      mag: 1,
      capacity: 1,
    })),
  };
  const rates = new Set<string>();
  for (let day = 0; day < 30; day++) {
    const stock = marketDesk(open, data.commander, 'black', day * 86_400_000);
    for (const i of [0, 1]) {
      const row = stock.items[i]!;
      assert.ok(row.item.kind === 'weapon' && row.item.roll && row.weapon);
      const shelf = shelves(data, stock, i, book);
      rates.add(row.item.roll.archetype);
      assert.match(shelf, /Irons · Red dot · Optic/);
      assert.equal(shelf.includes('Long range'), row.item.variant === 4 || row.item.variant === 5);
      assert.ok(shelf.includes(archetypeName(row.item.roll.archetype)));
      assert.ok(shelf.includes(weaponStats(row.item.variant, row.item.roll.archetype).rpm + ' RPM'));
      assert.doesNotMatch(shelf, /Legacy name|Old description|data-frame=/);
      for (const perk of row.weapon.perks) assert.ok(shelf.includes(perk.name));
    }
  }
  assert.equal(rates.size, 4);
  const stock = marketDesk(open, data.commander, 'black', 0);
  const part = shelves(data, stock, 2, book);
  assert.match(part, /fit\/|base64,SEk=/);
  assert.match(part, /Underbarrel/);
  assert.match(part, /recoil/);
  assert.match(shelves(data, stock, 6, book), /One-use finish/);
});

test('Pawn shows precise costs, daily limits, empty salvage and the complete two-currency sale', () => {
  const data = visit('tailor');
  const board = browse('tailor', 0);
  const empty = shelves(data, board, 3);
  assert.match(empty, /No salvage in vessel storage/);
  assert.match(empty, /Need more materials/);
  assert.match(empty, /Left today<\/small><b>4/);
  const stocked = { ...board, items: [{ ...board.items[3]!, remaining: 0, held: 6 }] };
  const spent = shelves(data, stocked, 0);
  assert.match(spent, /Sold out today/);
  assert.doesNotMatch(spent, /id="mkBuy"/);
  assert.match(orderSummary('tailor', board.items[3]!, board), /Give up 5 × Materials/);
  const crew = newRoster('Rook');
  addCargo(crew, 'core', 0, 3);
  const salvage = marketDesk(
    () => ({ getItem: () => JSON.stringify(crew), setItem: () => assert.fail('read only') }),
    'Rook',
    'tailor',
    0,
  );
  const offer = salvage.items.at(-1)!;
  const shelf = shelves(data, salvage, salvage.items.length - 1);
  assert.match(shelf, /Sell all 3 for 1,500 Credits and 15 Shards/);
  assert.match(orderSummary('tailor', offer, salvage), /Sell 3 × Resonant core/);
  assert.match(bought(offer.item), /1,500 Credits and 15 Shards/);
});
