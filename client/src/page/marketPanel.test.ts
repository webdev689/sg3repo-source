import { archetypeName, weaponStats } from '../../../shared/armory.ts';
import { addCargo, itemInfo, STACK_MOST } from '../../../shared/crew/cargo.ts';
import { newRoster } from '../../../shared/crew/recruitRoster.ts';
import { gunRecord } from '../../../shared/crew/marketWeapon.ts';
import { lootIcon, lootTier } from '../platform/loot.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { finish, marks } from '../platform/marketSigns.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { counters, marketFor, marketNames, type MarketId } from '../../../shared/crew/market.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { enlist } from '../../../shared/crew/crewForTests.ts';
import { envoyStage } from './envoyPanel.ts';
import { type Catalog } from './fieldArmory.ts';
import { bought, inspector, orderSummary, shelves, vendorLabel } from './marketPanel.ts';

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
test('only the Atelier and the four district envoys serve Sol Court', () => {
  for (const id of counters) {
    assert.ok(vendorLabel(id));
    const stage = envoyStage(visit(id));
    assert.ok(stage.includes(marketNames[id]));
    assert.match(stage, /Seller &lt;X&gt;/);
    assert.doesNotMatch(stage, /Recruitment|Faction envoy/);
  }
  assert.deepEqual(
    counters.map((id) => marketNames[id]),
    ['Shard Atelier', ...factions.map((id) => marketNames[id])],
  );
  for (const id of counters) assert.ok(finish[id] && marks[id]);
  assert.equal(marketFor('vendor-2'), undefined);
  assert.equal(marketFor('vendor-3'), undefined);
  assert.equal(marketFor('vendor-atelier'), 'atelier');
  const board = browse('black', 0);
  const noPledge = shelves(visit('black'), board, 0);
  assert.match(noPledge, /You need a Foundry to buy weapons/);
  assert.doesNotMatch(noPledge, /data-frame|mkGun/);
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
  const poor = shelves(visit('convenience'), { ...board, credits: 1000 }, board.items.length - 1);
  assert.match(poor, /id="mkBuy"[^>]*disabled/, 'looks cost Shards');
  assert.match(poor, /<b>0<\/b> Shards/);
  const rich = { ...board, shards: 130 };
  assert.match(shelves(visit('convenience'), rich, board.items.length - 1), /id="mkBuy"[^>]*>Buy/);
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

test('an Inferno’s shelf tells its reach by grade, and the order says who can throw it', () => {
  const board = { ...browse('convenience', 0), credits: 900 };
  const slot = board.items.findIndex(({ item }) => item.name === 'Rare Inferno');
  const shelf = shelves(visit('convenience'), board, slot);
  assert.match(shelf, /Reach<\/small><b>6\.1 m/);
  assert.ok(shelf.includes(lootIcon({ kind: 'inferno', tier: 2 })));
  assert.deepEqual(
    [...shelf.matchAll(/data-item="\d+".*?<b>([^<>]+)<\/b><\/button>/g)].map((match) => match[1]),
    ['Frag pouch', 'Frag sling', 'Inferno', 'Inferno', 'Inferno', 'Vortex', 'Vortex', 'Vortex'],
  );
  assert.match(shelf, /aria-controls="sfItemCard"/);
  assert.match(orderSummary('convenience', board.items[slot]!, board), /take 2 down in place of Frags/);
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
  'each foundry’s entire catalogue rotates through Black Market previews and confirmations',
  { skip: !stage },
  () => {
    const book = JSON.parse(readFileSync(resolve(stage!, ART['mission/arms/catalog'][0]), 'utf8')) as Catalog;
    const data = visit('black');
    for (const foundry of factions) {
      const files = new Map<string, string>();
      const open = () => ({
        getItem: (key: string) => files.get(key) ?? null,
        setItem: (key: string, value: string) => void files.set(key, value),
      });
      enlist(open, data.commander, foundry, 0);
      const seen = new Set<string>();
      for (let day = 0; day < 5; day++) {
        const board = marketDesk(open, data.commander, 'black', day * 86400000);
        assert.equal(board.items.filter((row) => row.item.kind === 'weapon').length, 2);
        for (const i of [0, 1]) {
          const offer = board.items[i]!;
          const item = offer.item;
          assert.ok(item.kind === 'weapon' && item.roll && item.id === foundry);
          const name = book.founders[foundry].arms[item.variant >> 1]!;
          assert.equal(item.name, name);
          seen.add(name);
          const shelf = shelves(data, board, i, book);
          assert.match(shelf, /<time>/);
          assert.match(shelf, /aria-controls="sfGunCard"/);
          assert.match(shelf, /class="sfDossier"/);
          assert.match(shelf, /Weapon perks/);
          assert.match(shelf, /class="sfIntrinsic"/);
          assert.match(shelf, /class="sfLevelTrack"/);
          assert.doesNotMatch(shelf, /data-frame=|background-image:none/);
          assert.ok(shelf.includes('data-item="' + i + '" aria-pressed="true"'));
          const order = orderSummary('black', offer, board);
          assert.ok(order.includes(name) && order.includes('crew armory'));
        }
      }
      assert.deepEqual(seen, new Set(book.founders[foundry].arms));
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
    icons: {},
    fits: { 'Claret/grip': 'SEk=' },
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
      const confirm = orderSummary('black', row, stock);
      assert.ok(
        confirm.includes(
          [row.item.name, lootTier(row.item.roll.tier), archetypeName(row.item.roll.archetype)].join(' · '),
        ),
      );
      assert.match(confirm, /only copy of this roll/);
      rates.add(row.item.roll.archetype);
      assert.match(shelf, row.item.variant >= 8 ? /Projected sight · Red dot · Optic/ : /Irons · Red dot · Optic/);
      assert.equal(shelf.includes('Long range'), row.item.variant === 4 || row.item.variant === 5);
      assert.ok(shelf.includes(archetypeName(row.item.roll.archetype)));
      assert.ok(shelf.includes(weaponStats(row.item.variant, row.item.roll.archetype).rpm + ' RPM'));
      assert.doesNotMatch(shelf, /Legacy name|Old description|data-frame=/);
      for (const perk of row.weapon.perks) {
        assert.ok(shelf.includes(perk.name));
        assert.ok(confirm.includes(perk.name + ' (Lv ' + perk.level + ')'));
      }
      assert.ok(shelf.includes(row.price.toLocaleString('en-US') + ' Credits'));
    }
  }
  assert.equal(rates.size, 4);
  const stock = marketDesk(open, data.commander, 'black', 0);
  const full = { ...stock, credits: 9999, armoryFull: true as const };
  const locked = shelves(data, full, 0, book);
  assert.match(locked, /Armory full/);
  assert.match(locked, /id="sfOpen"/);
  assert.doesNotMatch(locked, /id="mkBuy"/);
  const unrolled = {
    item: { kind: 'weapon' as const, id: 'Crimson' as const, variant: 0, name: 'Claret' },
    owned: 0,
    price: 300,
  };
  assert.equal(orderSummary('black', unrolled, stock), '');
  assert.doesNotMatch(shelves(data, { ...stock, items: [unrolled] }, 0, book), /mkBuy/);
  assert.match(shelves(data, full, 2, book), /id="mkBuy"[^>]*>Buy/);
  const part = shelves(data, stock, 2, book);
  assert.match(part, /fit\/|base64,SEk=/);
  assert.match(part, /Underbarrel/);
  assert.match(part, /recoil/);
  assert.match(shelves(data, stock, 6, book), /One-use finish/);
  const grip = stock.items[2]!;
  assert.ok(grip.item.kind === 'part');
  const confirm = orderSummary('black', { ...grip, held: 4 }, stock);
  assert.ok(confirm.includes(lootTier(grip.item.tier) + ' ' + grip.item.name));
  assert.ok(confirm.includes(itemInfo(grip.item.id, grip.item.tier)));
  assert.match(confirm, /4 → 5 in vessel storage/);
  const finish = orderSummary('black', stock.items[6]!, { ...stock, shards: 90 });
  assert.match(finish, /One-use finish.*0 → 1 in vessel storage.*50 Shards left/);
});

test('Pawn blocks both purchase and trade when the output is full, even in locked storage', () => {
  const crew = newRoster('Rook');
  addCargo(crew, 'material', 0, 5);
  addCargo(crew, 'highGrade', 0, STACK_MOST, true);
  const board = marketDesk(
    () => ({ getItem: () => JSON.stringify(crew), setItem: () => assert.fail('read only') }),
    'Rook',
    'tailor',
    0,
  );
  for (const [i, offer] of board.items.entries()) {
    const panel = shelves(visit('tailor'), board, i);
    if (offer.item.id === 'highGrade') {
      assert.match(panel, /Storage limit reached/);
      assert.doesNotMatch(panel, /id="mkBuy"/);
      assert.equal(orderSummary('tailor', offer, board), '');
    } else assert.doesNotMatch(panel, /Storage limit reached/);
  }
});

test('Pawn shows precise costs, daily limits, empty salvage and the complete sale', () => {
  const data = visit('tailor');
  const board = browse('tailor', 0);
  const empty = shelves(data, board, 3);
  assert.match(empty, /No unlocked salvage in vessel storage/);
  assert.match(empty, /Need more materials · 5/);
  assert.match(shelves(data, { ...board, credits: 5 }, 0), /id="mkBuy"[^>]* disabled>Need.*5 more/);
  assert.match(empty, /Left today<\/small><b>4/);
  const stocked = { ...board, items: [{ ...board.items[3]!, remaining: 0, held: 6 }] };
  const spent = shelves(data, stocked, 0);
  assert.match(spent, /Sold out today/);
  const trade = orderSummary('tailor', { ...board.items[3]!, remaining: 3, held: 14 }, board);
  assert.match(trade, /9 × Materials left\. 2 more/);
  const refused = orderSummary('tailor', board.items[3]!, board);
  assert.match(refused, /Need 5 more Materials/);
  assert.match(refused, /data-pay="buy" disabled/);
  assert.doesNotMatch(refused, /-5 ×/);
  const locked = (held: number) => {
    const offer = { ...board.items[3]!, remaining: 3, held, locked: 4 };
    return shelves(data, { ...board, items: [offer] }, 0) + orderSummary('tailor', offer, board);
  };
  assert.match(locked(1), /id="mkBuy"[^>]* disabled>Unlock materials first<[^]*Unlock your Materials in storage first/);
  assert.match(locked(0), /id="mkBuy"[^>]* disabled>Need more materials · 5<[^]*Need 5 more Materials/);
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
  assert.match(shelf, /Sell all 3 for 300 Credits</);
  assert.match(orderSummary('tailor', offer, salvage), /Sell 3 × Resonant core/);
  assert.match(bought(offer.item), /300 Credits/);
  const fits = { ...salvage, credits: Number.MAX_SAFE_INTEGER - 300 };
  assert.match(orderSummary('tailor', offer, fits), /balance will be 9,007,199,254,740,991 Credits/);
  assert.doesNotMatch(shelves(data, fits, fits.items.length - 1), /id="mkBuy"[^>]* disabled/);
  const full = { ...fits, credits: fits.credits + 1 };
  assert.match(shelves(data, full, full.items.length - 1), /id="mkBuy"[^>]* disabled>Wallet full/);
  const unavailable = orderSummary('tailor', offer, full);
  assert.match(unavailable, /Spend Credits before selling these items/);
  assert.match(unavailable, /data-pay="buy" disabled/);
  assert.doesNotMatch(unavailable, /You’ll receive|balance will be/);
});

test('an owned serial shows its actual cadence, finish and fittings and starts overcharge at zero', () => {
  const founder = { arms: ['Horizon'], intrinsic: '', rule: '', tech: '' };
  const book: Catalog = {
    founders: { Crimson: founder, Dorset: founder, Jovian: founder, Saturnian: founder },
    icons: {},
    types: [{ family: 'Carbine', name: 'Auto', note: 'Obsolete capacity', ...weaponStats(0) }],
  };
  const weapon = gunRecord({
    id: 'g1',
    f: 'Jovian',
    type: 0,
    history: [],
    level: 20,
    xp: 0,
    rarity: 1,
    perks: ['Momentum'],
    upgrades: {},
    archetype: 'medium',
    skin: 'glacier',
    attachments: { mag: { item: 'extended', tier: 2 }, under: { item: 'grip', tier: 4 } },
  });
  assert.ok(weapon);
  const detail = inspector(
    { item: { kind: 'weapon', id: 'Jovian', variant: 0, name: 'Horizon' }, weapon, price: 0, owned: 1 },
    book,
  );
  assert.match(detail, /Medium fire rate/);
  assert.match(detail, /Magazine<\/small><b>41</);
  assert.match(detail, /Rare Extended Mag · \+36% magazine · \+20% total ammo/);
  assert.match(detail, /Isotope Grip · −30% recoil/);
  assert.match(detail, /Glacier finish/);
  assert.match(detail, /Overcharge rank"[^>]*aria-valuenow="0"/);
  assert.match(detail, /Next rank \+1/);
  assert.doesNotMatch(detail, /Obsolete capacity|undefined|NaN/);
});

test('Pawn shows the same single Credit on the shelf, confirmation and receipt', () => {
  const crew = newRoster('Rook');
  addCargo(crew, 'rationTin', 0, 1);
  addCargo(crew, 'bentPlate', 0, 1);
  const board = marketDesk(
    () => ({ getItem: () => JSON.stringify(crew), setItem: () => assert.fail('read only') }),
    'Rook',
    'tailor',
    0,
  );
  const offer = board.items.at(-1)!;
  const shelf = shelves(visit('tailor'), board, board.items.length - 1);
  assert.match(shelf, /Sell for 1 Credit</);
  assert.match(shelf, /The pull tab is still sealed/);
  assert.doesNotMatch(shelf, /Bent plate/);
  assert.match(orderSummary('tailor', offer, board), /receive 1 Credit\./);
  assert.equal(bought(offer.item), 'Sold 1 × Ration tin for 1 Credit.');
});

test('Pawn groups large quantities and identifies the unlocked stock that will be sold', () => {
  const crew = newRoster('Rook');
  addCargo(crew, 'wire', 0, 65535);
  const board = marketDesk(
    () => ({ getItem: () => JSON.stringify(crew), setItem: () => assert.fail('read only') }),
    'Rook',
    'tailor',
    0,
  );
  const sale = board.items.at(-1)!;
  const shelf = shelves(visit('tailor'), board, board.items.length - 1);
  assert.match(shelf, /class="mkNumber"><small>Unlocked<\/small><b>65,535/);
  assert.match(shelf, /aria-describedby="mkOffer"/);
  assert.match(shelf, /every unlocked unit/);
  assert.match(bought(sale.item), /Sold 65,535 × Wiring spool for 327,675 Credits/);
});

test('the fitting mirror compares the same commander in the worn and offered uniform', () => {
  const menu = visit('convenience');
  const stock = browse('convenience', 0);
  const index = stock.items.findIndex(({ item }) => item.kind === 'outfit');
  const offer = stock.items[index]!;
  assert.ok(offer.item.kind === 'outfit');
  const wearing = { ...menu, market: { id: 'convenience' as const, worn: 4 } };
  const mirror = shelves(wearing, stock, index).split('class="mkCompare"')[1]!;
  assert.ok(mirror);
  assert.deepEqual(
    [...mirror.matchAll(/data-fitting="(\d+)"/g)].map((match) => Number(match[1])),
    [4, offer.item.id],
  );
  assert.match(mirror, /Wearing/);
  assert.match(mirror, /Try on/);
  assert.doesNotMatch(inspector(offer, undefined, null, offer.item.id), /mkCompare/);
});
