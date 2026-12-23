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
import { recruitDesk } from '../../../shared/crew/recruitDesk.ts';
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
  const board = browse('tailor', 0);
  const [outfit, glyph] = board.items.map(({ item }) => bought(item, board));
  assert.match(outfit!, /added to your wardrobe\. You can wear it the next time you play\.$/);
  assert.match(glyph!, /added to your banner collection\.$/);
});

test('the Tailor sells neither uniform a commander is issued', () => {
  for (let day = 0; day < 12; day++)
    assert.doesNotMatch(browse('tailor', day * 86_400_000).items[0]!.item.name, /Fleet officer|Militia/);
});

test('stock pages distinguish purchase, insufficient funds and owned products', () => {
  const board = browse('tailor', 0);
  const offer = board.items[1]!;
  assert.match(shelves(visit('tailor'), { ...board, credits: 0 }, 1), /id="mkBuy"[^>]*disabled/);
  assert.match(shelves(visit('tailor'), { ...board, credits: 100 }, 1), /id="mkBuy"[^>]*>Buy/);
  assert.doesNotMatch(shelves(visit('tailor'), { ...board, items: [{ ...offer, owned: 1 }] }, 0), /id="mkBuy"/);
  const supply = shelves(visit('convenience'), browse('convenience', 0), 0);
  assert.match(supply, /Medpatch/);
  assert.match(supply, /aria-controls="sfItemCard"/);
  assert.match(supply, /id="sfItemCard"/);
  assert.match(supply, /Pickup range/);
  assert.match(supply, /By grade/);
  assert.match(supply, /Common 25% · Uncommon 50% · Rare 75%/);
  assert.doesNotMatch(supply, /Blast radius|Max healing|sfGunCard/);
  assert.doesNotMatch(supply, /Refresh/);
});

test('Ada offers grenades using the field artwork and never advertises firearms or a pledge', () => {
  const board = browse('black', 0);
  const shelf = shelves(visit('black'), { ...board, credits: 100 }, 0);
  assert.match(shelf, /Frag grenade/);
  assert.match(shelf, /class="pFrag"/);
  assert.match(shelf, /id="mkBuy"/);
  const details = shelf.split('id="sfItemCard"')[1]!;
  assert.match(details, /class="sfDossier siSheet"/);
  assert.match(details, /Blast radius/);
  assert.match(details, /Unit price/);
  assert.match(details, /In stores/);
  assert.doesNotMatch(details, /mkBuy|data-pay|sfGunCard/);
  assert.doesNotMatch(shelf, /mkGun|mkSealed|data-frame|data-item|Refresh/);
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
      const { revision } = recruitDesk(open, data.commander, foundry, 0);
      recruitDesk(open, data.commander, foundry, 0, { kind: 'pledge', revision });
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
          if (variant < 8) {
            assert.match(details, /class="sfLevelTrack"/);
            assert.match(details, /0 \/ 100 XP/);
            assert.match(details, /Common weapons have no perk slots/);
          } else assert.doesNotMatch(details, /sfLevelTrack|sfAdvance/);
          assert.doesNotMatch(rack, /background-image:none/);
          const order = orderSummary('armory', offer, board, book);
          assert.ok(order.includes(name + ' · ' + book.types[variant]!.name));
          assert.ok(order.includes(variant >= 8 ? 'personal collection' : 'crew armory'));
          seen.add(variant);
        }
      }
      assert.equal(seen.size, 10);
    }
  },
);
