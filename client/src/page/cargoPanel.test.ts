import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOUNDRY_MODELS, type Foundry, variantFor } from '../../../shared/armory.ts';
import type { CargoItem } from '../../../shared/cargo.ts';
import {
  addCargo,
  isPart,
  type ItemKey,
  itemName,
  materials,
  parts,
  rewards,
  salvage,
  trinkets,
  scrap,
  skins,
} from '../../../shared/crew/cargo.ts';
import { boardOf } from '../../../shared/crew/gearDesk.ts';
import { protection } from '../../../shared/crew/protection.ts';
import { marketNames } from '../../../shared/crew/market.ts';
import { gunRecord } from '../../../shared/crew/marketWeapon.ts';
import { newRoster, pledge, standardRoll } from '../../../shared/crew/recruitRoster.ts';
import { storageLimit } from '../../../shared/crew/storage.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { currencies, lootColor } from '../platform/loot.ts';
import { capacityOf, equipment, issueChoices } from './cargoLoadout.ts';
import { cargoDialog, cargoHint, cargoTransfer, cells, inspectCargo } from './cargoPanel.ts';
import { fieldPanel, stores } from './cargoScreens.ts';
import { cargoStyle } from './cargoStyle.ts';
import type { Catalog } from './fieldArmory.ts';
import { fittedArt } from './fittedArt.ts';
import { pausedAt } from './pausedForTests.ts';
import { inventory } from './pauseInventory.ts';
import { workshopPanel } from './workshopPanel.ts';

const gun = { id: 'g1', kind: 'weapon', variant: 6, tier: 1, count: 1, x: 0, y: 0 } as const;
const weapon = gunRecord({
  ...standardRoll(),
  f: 'Dorset',
  id: 'g1',
  history: [],
  perks: ['Deadeye'],
  rarity: 1,
  xp: 1000,
  level: 4,
})!;
const pack = { width: 5, height: 4, items: [{ ...gun, weapon }] };
const locker = { key: 'pack', name: 'Kestrel', grid: pack };
const data = { lockers: [locker], foundry: 'Dorset', materials: 2 } as const;
const maker = (name: Foundry) => ({ arms: [...FOUNDRY_MODELS[name]], intrinsic: '', rule: '', tech: '' });
const book: Catalog = {
  founders: {
    Crimson: maker('Crimson'),
    Jovian: maker('Jovian'),
    Saturnian: maker('Saturnian'),
    Dorset: maker('Dorset'),
  },
  types: [],
  icons: { Rouge: ['plain'] },
  fits: { 'Rouge/000': 'bare', 'Rouge/311': 'full' },
};
/** What a player reads of some markup. */
const words = (html: string) =>
  html
    .replace(/<svg[^]*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

test('an equipped weapon and the loose copy share rarity, size, XP, cap and perk readings', () => {
  const first = cells(data, locker, 0);
  assert.match(first, /Inspect Uncommon Breacher, 3 by 2/);
  assert.match(first, /gunFrame/);
  const ready = inspectCargo(data, locker, pack.items[0]!);
  assert.match(ready, /1000 \/ 1000 XP/);
  assert.match(ready, /Level 5 · Deadeye/);
  assert.match(ready, /Upgrade ready in the workshop/);
  const capped = inspectCargo(data, { ...locker, fixed: true }, { ...gun, weapon: { ...weapon, level: 20 } });
  assert.match(capped, /Max level/);
  assert.doesNotMatch(capped, /data-do="dismantle"/);
  const locked = inspectCargo(data, locker, { ...gun, locked: true });
  assert.match(locked, /Unlock/);
  assert.match(locked, /data-do="dismantle" disabled/);
  assert.match(locked, /Unlock to spend or dismantle this item/);
  assert.match(cargoDialog(true), /cgClose/);
});

test('only a deployed Starfarer sees the field grid, with the actual source, grade and remaining cells', () => {
  const cargo = {
    pack,
    pad: 0,
    revision: 1,
    opened: 1,
    index: 0,
    label: 'Desk <a>',
    source: { width: 3, height: 2, items: [] },
    ...{ frags: 0, medkit: [] },
  };
  const run = pausedAt('operation', { cargo, pledge: 'Dorset', context: 'deployment', shared: true });
  const panel = fieldPanel(cargo, run);
  const source = cells(panel, panel.lockers[0]!, 0);
  assert.match(source, /Desk &lt;a&gt;/);
  assert.match(source, /0 \/ 6 cells/);
  assert.match(cells(panel, panel.lockers[1]!, 1), /6 \/ 20 cells/);
  assert.match(inspectCargo(panel, locker, pack.items[0]!), /Upgrade aboard/);
  assert.match(inventory(run, null), /aria-controls="cgCard"/);
  assert.equal(inventory({ ...run, context: 'intro' }, null), '');
});

test('the field grid explains the actual transfer step and never promises a training payout', () => {
  const alloy = { id: 'field-ore', kind: 'alloy', tier: 0, count: 2, x: 0, y: 0 } as const;
  const cargo = {
    pack,
    pad: 0,
    revision: 1,
    opened: 1,
    index: 0,
    label: 'Alloy ore',
    source: { width: 2, height: 1, items: [alloy] },
    frags: 0,
    medkit: [],
  };
  const run = pausedAt('operation', { context: 'deployment', shared: true });
  const online = fieldPanel(cargo, run);
  const source = online.lockers[0]!;
  assert.equal(online.canTake, true);
  assert.match(cargoHint(online), /choose To pack.*Take what fits/);
  const full = fieldPanel({ ...cargo, pack: { ...pack, width: 3, height: 2 } }, run);
  assert.equal(full.canTake, false);
  assert.match(cargoHint(full), /No room/);
  assert.match(
    words(inspectCargo(online, source, alloy)),
    /At source .*Not packed .*Move it to your pack first.*anyone extracts.*To pack/,
  );
  const transfer = cargoTransfer(online, source, alloy)!;
  const after = { ...cargo, source: transfer.result['source']!, pack: transfer.result['pack']! };
  const packed = fieldPanel(after, run);
  assert.equal(packed.canTake, false);
  assert.match(cargoHint(packed), /Source empty/);
  assert.match(words(inspectCargo(packed, packed.lockers[1]!, alloy)), /In pack .*Shared haul .*squad shares/);
  assert.match(cargoHint({ lockers: [locker] }), /Codex.*silver-veined rocks/);
  const training = fieldPanel(cargo, pausedAt('operation', { context: 'deployment' }));
  assert.equal(training.canTake, true);
  assert.match(cargoHint(training), /unchanged in training/);
  assert.doesNotMatch(words(inspectCargo(training, training.lockers[0]!, alloy)), /squad shares/);
  assert.match(words(inspectCargo(training, training.lockers[1]!, alloy)), /Training only/);
});

test('inspection identifies the next perk, currency risk and where to retrieve dismantled materials', () => {
  const item = pack.items[0]!;
  assert.match(inspectCargo(data, locker, item), /Next level unlocks Deadeye/);
  assert.match(cells(data, locker, 0), /aria-valuetext="14 cells free"/);
  const source = { ...locker, key: 'source' };
  const field = { lockers: [source, locker] };
  assert.match(inspectCargo(field, source, item, true), /for 2 Materials\? Collect them here and extract to keep them/);
  assert.match(inspectCargo(field, locker, item, true), /Extract with them to keep them/);
  const patch = { kind: 'medkit', tier: 0, id: 'med', x: 0, y: 0, count: 1 } as const;
  assert.match(inspectCargo(field, source, patch, true), /for 1 Material\? Collect it here and extract to keep it\./);
  assert.match(inspectCargo(field, locker, patch, true), /for 1 Material\? Extract with it to keep it\./);
  assert.match(inspectCargo(field, locker, { ...item, locked: true }), /Unlock to return/);
  assert.match(inspectCargo(field, source, { kind: 'medkit', tier: 2, id: 'med', x: 0, y: 0, count: 2 }), /Healing/);
  const grip = { kind: 'grip', tier: 2, id: 'field-l0', x: 0, y: 0, count: 1 } as const;
  assert.match(
    inspectCargo(field, source, grip),
    /Rare · 1 × 1[\s\S]*Grip[\s\S]*−20% recoil[\s\S]*Extract with this stack/,
  );
  assert.match(inspectCargo(field, source, grip), /Breaks down to 2 Materials.*data-do="dismantle"/);
});

test('inspection distinguishes a Vendor sale, a pile of scrap and a single spare attachment', () => {
  const vessel = { ...locker, key: 'vessel' };
  const stored = { ...data, lockers: [vessel] };
  const item = { id: 'i1', x: 0, y: 0, count: 1, tier: 0 };
  const read = (kind: CargoItem['kind'], count: number) =>
    words(inspectCargo(stored, vessel, { ...item, kind, count }));
  assert.match(read('rationTin', 1), /Trade goods .*Pack limit 5 .*Vendor · 1 Credit /);
  assert.match(read('surveyCamera', 3), /Trade goods 2 × 1 .*Pack limit 3 .*Vendor · 36 Credits for ×3/);
  assert.match(read('brassTelescope', 1), /Trade goods 3 × 1 .*Pack limit 1 .*Vendor · 35 Credits/);
  for (const key of [...trinkets, ...salvage]) assert.doesNotMatch(read(key, 2), /Dismantle/);
  for (const key of scrap) {
    assert.match(read(key, 1), /Scrap .*Breaks down to/);
    assert.doesNotMatch(read(key, 1), /Vendor|Trade goods/);
  }
  assert.match(read('seizedMotor', 3), /Breaks down to 6 Materials/);
  assert.match(read('brokenPump', 1), /Scrap 2 × 2 .*Breaks down to 3 Materials/);
  for (const [tier, count] of [1, 1, 2, 2, 3].entries()) {
    const stack = { ...item, kind: 'grip' as const, tier, count: 3 };
    assert.match(inspectCargo(stored, vessel, stack), /data-do="dismantle">Dismantle one/);
    assert.match(inspectCargo(stored, vessel, { ...stack, locked: true }), /data-do="dismantle" disabled/);
    const prompt = words(inspectCargo(stored, vessel, stack, true));
    assert.ok(prompt.includes(`Dismantle one Grip for ${count} Material${count > 1 ? 's' : ''}?`));
    assert.match(prompt, /Keep item Dismantle one/);
  }
});

test('Alloy stacks past ten, while a full grid still respects the exact material limits', () => {
  const alloy = { id: 'field-0-1', kind: 'alloy', tier: 0, count: 2, x: 0, y: 0 } as const;
  const source = { key: 'source', name: 'Field loot', grid: { width: 2, height: 1, items: [alloy] } };
  const show = (count: number) =>
    inspectCargo(
      {
        lockers: [source, { ...locker, grid: { width: 2, height: 1, items: [{ ...alloy, id: 'field-0-0', count }] } }],
      },
      source,
      alloy,
    );
  assert.doesNotMatch(show(9), /Stack 2 \/ 10/);
  assert.match(show(9), /Breaks down to 1 Material</);
  assert.match(show(9), /data-do="transfer">To pack/);
  assert.match(show(10), /data-do="transfer">To pack/);
  assert.match(show(4294967294), /data-do="transfer" aria-describedby="cgSplit">To pack/);
  assert.match(show(4294967294), /Moves now<\/small><b>1 of 2<\/b>/);
  assert.match(words(show(4294967294)), /Moves now 1 of 2 Left at source 1 New pack total 4,294,967,295/);
  assert.doesNotMatch(show(4294967293), /cgSplit/);
  assert.match(show(4294967295), /data-do="transfer" disabled>No room/);
  for (const [kind, name, cap] of [
    ['highGrade', 'Legendary', 3],
    ['anomalous', 'Isotope', 2],
  ] as const) {
    const card = inspectCargo({ lockers: [source] }, source, { ...alloy, kind });
    assert.ok(card.includes(name) && card.includes('Stack 2 / ' + cap));
  }
});

test('the preview counts both a top-up and a new pack stack from a bulk vessel pile', () => {
  const stock = { id: 'i1', kind: 'material', tier: 0, x: 0, y: 0, count: 65535 } as const;
  const vessel = { key: 'vessel', name: 'Vessel', grid: { width: 10, height: 12, items: [stock] } };
  const to = { key: 's1', name: 'Kestrel', grid: { width: 5, height: 4, items: [{ ...stock, id: 'i2', count: 8 }] } };
  const card = inspectCargo({ lockers: [vessel, to], materials: stock.count }, vessel, stock);
  assert.match(card, /Moves now<\/small><b>12 of 65,535<\/b>/);
  assert.match(words(card), /Left aboard 65,523 New pack total 20/);
  assert.match(card, /data-do="transfer" aria-describedby="cgSplit"/);
});

test('bulk supplies explain their safe dismantle location instead of offering an illegal field stack', () => {
  const frag = { id: 'i1', kind: 'frag', tier: 0, count: 11, x: 0, y: 0 } as const;
  const held = { ...locker, grid: { ...pack, items: [frag] } };
  const field = inspectCargo({ lockers: [held] }, held, frag);
  assert.match(field, /data-do="dismantle" disabled>Dismantle aboard/);
  assert.match(inspectCargo(data, held, frag), /Breaks down to 11 Materials<\/p><button[^>]*data-do="dismantle">/);
});

test('a narrow storage badge keeps the precise quantity in the label and inspector', () => {
  const coil = { id: 'i3', kind: 'coil', tier: 0, count: 65535, x: 0, y: 0 } as const;
  const shelf = { key: 'vessel', name: 'Stores', grid: { width: 10, height: 12, items: [coil] } };
  const cell = cells(data, shelf, 0);
  assert.match(cell, /data-compact="65K">65535</);
  assert.match(cell, /quantity 65,535/);
  assert.match(inspectCargo(data, shelf, coil), /Copper winding<b> × 65,535/);
});

test('storage, loot and pause use the same square cell size independent of capacity', () => {
  assert.equal(cargoStyle.match(/--cell:/g)?.length, 1);
  assert.match(cargoStyle, /:is\(#cgCard,#pause \.cgMini,#pause \.pGrid\),#envoy #wk \.wkGrid\{--cell:/);
  assert.doesNotMatch(cargoStyle, /:has\(b\) \.cgArt/);
  assert.ok(cargoStyle.includes('repeat(var(--cols),var(--cell))'));
  assert.ok(cargoStyle.includes('repeat(var(--rows),var(--cell))'));
  assert.doesNotMatch(cargoStyle, /width:min\(100%,calc\(var\(--cols\)/);
});

test('a gun has its cadence, rank, fittings and finish, and the picture the rack and the market draw of it', () => {
  const issue = { ...standardRoll(), f: 'Crimson', history: [], type: variantFor(4, 'burst'), archetype: 'burst' };
  const slot = (id: string, more: object) => {
    const weapon = gunRecord({ ...issue, id, ...more })!;
    return { id, kind: 'weapon', variant: issue.type, tier: weapon.tier, count: 1, x: 0, y: 0, weapon } as const;
  };
  const plain = slot('g2', {});
  const best = slot('g3', {
    level: 20,
    plus: 7,
    skin: 'solar',
    attachments: {
      sight: { item: 'scope', tier: 4 },
      under: { item: 'grip', tier: 3 },
      mag: { item: 'extended', tier: 4 },
    },
  });
  const show = (item: typeof plain) => {
    const bay = { key: 'vessel', name: 'Vessel', grid: { width: 10, height: 12, items: [item] } };
    const panel = { lockers: [bay], foundry: 'Crimson', materials: 0, book } as const;
    const art = fittedArt(book, 'Crimson', item.variant, item.weapon);
    const tile = cells(panel, bay, 0);
    const card = inspectCargo(panel, bay, item);
    assert.ok(tile.includes(art) && card.includes(art), 'both draw the fitted picture in its finish');
    return { art, tile, card: words(card), asked: words(inspectCargo(panel, bay, item, true)) };
  };
  const [bare, full] = [show(plain), show(best)];
  assert.match(bare.card, /Rouge Crimson · Burst /);
  assert.match(bare.card, /Level 1 \/ 20 0 \/ 1000 XP/);
  assert.doesNotMatch(bare.card, /\+|finish/);
  assert.match(bare.asked, /\? This is permanent\./);
  assert.match(full.asked, /\? Its finish is lost\. Its parts go back to storage\. This is permanent\./);
  assert.match(full.card, /Rouge Crimson · Burst /);
  assert.match(full.card, /Isotope Long Range · Legendary Grip · Isotope Extended Mag · Solar finish/);
  assert.match(full.card, /Level 20 \/ 20 \+7 Max level/);
  assert.match(full.tile, /title="Common Rouge, 5 by 2, quantity 1, Burst, level 20 \+7"/);
  assert.notEqual(bare.art, full.art);
  assert.match(
    cargoStyle,
    /:is\(#cgCard,#pause \.cgMini,#envoy \.fxHold,#unionHall \.fxHold\) \.mkGun\{/,
    'the picture has its size in every host',
  );
});

test('only what has a grade is given one, and the rest has the colour the workshop gives it', () => {
  const now = 1_780_000_000_000;
  const crew = pledge(newRoster('Kestrel'), 'Crimson', Math.floor(now / 86400000), now, {
    seed: 73,
    points: 17,
    kills: 2,
  });
  const goods = [...materials, ...skins, ...salvage, ...trinkets, ...scrap, ...parts];
  for (const [n, kind] of goods.entries()) addCargo(crew, kind, isPart(kind) ? n % 5 : 0, 2);
  const board = boardOf(crew);
  const who = crew.soldiers[0]!.id;
  const bench = workshopPanel(board, book, { gun: crew.guns[0]!.id, pack: who });
  const panel = stores(board, who, book);
  const hold = cells(panel, panel.lockers[0]!, 0);
  // The two finer materials are of a grade of their own.
  const graded = (kind: ItemKey) =>
    isPart(kind)
      ? '(Common|Uncommon|Rare|Legendary|Isotope) '
      : (({ highGrade: 'Legendary ', anomalous: 'Isotope ' } as Partial<Record<ItemKey, string>>)[kind] ?? '');
  for (const kind of goods) {
    const name = itemName(kind).replace(/s?$/, 's?');
    const tone = new RegExp(`aria-label="${name}(?: · \\w+)? ×2"[^>]*--tier:([^"]+)"`).exec(bench)?.[1];
    const [, label, grade] =
      new RegExp(`aria-label="Inspect ((?:\\w+ )?${name}), [^>]*--grade:([^;]+);`).exec(hold) ?? [];
    assert.ok(tone, kind);
    assert.equal(grade, tone, `${kind} has the workshop's colour`);
    assert.match(label!, new RegExp(`^${graded(kind)}${name}$`));
  }
  const pick = (kind: CargoItem['kind'], tier = 0) => {
    const item = { id: 'field-1', kind, tier, count: 1, x: 0, y: 0 } as const;
    return inspectCargo({ lockers: [locker] }, locker, item);
  };
  for (const kind of ['anomalous', 'solar', 'repairTool', ...currencies] as const)
    assert.doesNotMatch(words(pick(kind)), /Common/, kind);
  for (const kind of currencies) assert.ok(pick(kind).includes(lootColor({ kind, tier: 0 })), kind);
  assert.match(pick('medkit', 2), /Rare · 2 × 1/);
  assert.match(pick('frag'), /Common · 1 × 1/);
});

test('the Materials ready for an upgrade are those not locked, and one spare too many is one item', () => {
  const now = 1_780_000_000_000;
  const crew = pledge(newRoster('Kestrel'), 'Crimson', Math.floor(now / 86400000), now, {
    ...{ seed: 73, points: 17, kills: 2 },
  });
  const who = crew.soldiers[0]!.id;
  addCargo(crew, 'material', 0, 9, true);
  assert.equal(stores(boardOf(crew), who, book).materials, 0);
  addCargo(crew, 'material', 0, 5);
  const board = boardOf(crew);
  assert.equal(stores(board, who, book).materials, 5);
  const told = (over: number) => {
    const items = [
      ...Array.from({ length: storageLimit }, () => gun),
      ...Array.from({ length: over }, () => ({ id: 'i1', kind: 'fieldHelm' as const, count: 1, tier: 3, x: 0, y: 0 })),
    ];
    const storage = { vessel: { ...pack, items }, [who]: { ...pack, items: [] } };
    return stores({ ...board, storage }, who, book).notice;
  };
  assert.deepEqual([0, 1, 2].map(told), [
    undefined,
    'Sell or dismantle 1 spare item before your next mission.',
    'Sell or dismantle 2 spare items before your next mission.',
  ]);
});

test('one of a thing is singular, a button is three words at most, and no text names a shop that is not there', () => {
  const one = (kind: CargoItem['kind'], tier = 0, count = 1) =>
    ({ id: 'field-1', kind, tier, count, x: 0, y: 0, ...(kind === 'weapon' && { variant: 4 }) }) as const;
  const source = { ...locker, key: 'source' };
  const field = { lockers: [source, locker], foundry: 'Dorset' } as const;
  const read = (item: ReturnType<typeof one>) => {
    const held = { ...locker, grid: { ...pack, items: [item] } };
    return words(inspectCargo({ ...field, lockers: [source, held] }, held, item));
  };
  assert.match(read(one('frag')), / Put back Breaks down to 1 Material Dismantle Lock $/);
  assert.match(read(one('medkit', 0, 3)), / Put back Rotate Breaks down to 3 Materials Dismantle Lock $/);
  assert.match(read(one('weapon', 2)), / Breaks down to 3 Materials and 1 High Grade Material Dismantle Lock $/);
  assert.match(
    read(one('weapon', 4)),
    / Breaks down to 5 Materials, 2 High Grade Materials and 1 Anomalous Material Dismantle Lock $/,
  );
  assert.match(read(one('material')), /1 × 1 .*Material .*Standard upgrades/);
  assert.doesNotMatch(read(one('material', 0, 2)), /Breaks down/);
  const kinds = [
    'weapon',
    'medkit',
    'frag',
    'repairTool',
    ...currencies,
    ...materials,
    ...skins,
    ...salvage,
    ...trinkets,
    ...scrap,
    ...parts,
    ...protection,
    ...rewards,
  ];
  for (const kind of kinds as CargoItem['kind'][])
    for (const tier of [0, 4])
      for (const from of [source, locker])
        for (const confirm of [false, true])
          for (const locked of [false, true]) {
            const card = inspectCargo(field, from, { ...one(kind, tier), locked }, confirm);
            const labels = [...card.matchAll(/<button[^>]*data-do[^>]*>(.*?)<\/button>/g)].map((hit) => hit[1]!);
            assert.ok(labels.length, kind);
            for (const label of labels) assert.ok(label.split(' ').length <= 3, label);
            assert.doesNotMatch(card, /Tailor|undefined/, kind);
          }
  // A second tap where Dismantle was has to land on the button that keeps the item.
  const [asked, question] = [false, true].map((confirm) => inspectCargo(field, locker, one('weapon'), confirm));
  const fromEnd = (card: string, key: string) =>
    [...card.matchAll(/data-do="(\w+)"/g)].reverse().findIndex((hit) => hit[1] === key);
  assert.equal(fromEnd(asked!, 'dismantle'), fromEnd(question!, 'cancel'));
  for (const kind of currencies)
    assert.ok(inspectCargo(field, locker, one(kind)).includes(itemFacts(kind)!.summary), kind);
  assert.match(itemFacts('shards')!.summary, new RegExp(marketNames.atelier));
});

test("a finger that lands on an item scrolls the storage, and the pause's small pack is touched like any button", () => {
  assert.match(cargoStyle, /#cgCard \.cgSlot\{touch-action:pan-x pan-y\}/);
  assert.doesNotMatch(cargoStyle, /touch-action:none/);
});

test('compact currency badges always have exact accessible and inspected quantities', () => {
  for (const kind of currencies) {
    const item = { id: 'field-big', kind, tier: 0, count: 4294967295, x: 0, y: 0 };
    const pack = { key: 'pack', name: 'Pack', grid: { width: 2, height: 1, items: [item] } };
    const shown = { lockers: [pack] };
    const chip = cells(shown, pack, 0);
    assert.match(chip, /quantity 4,294,967,295/);
    assert.match(chip, /data-compact="4B">4.2B/);
    const detail = inspectCargo(shown, pack, item);
    assert.match(detail, /4,294,967,295/);
    assert.match(detail, kind === 'credits' ? /your wallet/ : /squad shares/);
    assert.doesNotMatch(detail, /Stack .+ \/ 10/);
    assert.match(
      inspectCargo(shown, pack, item, true),
      /Dismantle all 4,294,967,295 (Credits|Alloy|Shards) for 1 Material/,
    );
    assert.equal(itemFacts(kind)!.category, 'Currency');
  }
});

test('the transfer shows the final count for just this grade, without combining locked and unlocked stacks', () => {
  const item = { id: 'field-1', kind: 'medkit', count: 2, tier: 2, x: 0, y: 0 } as const;
  const source = { key: 'source', name: 'Supply crate', grid: { width: 2, height: 1, items: [item] } };
  const held = {
    ...locker,
    grid: {
      width: 6,
      height: 1,
      items: [
        { ...item, id: 'field-2', locked: true },
        { ...item, id: 'field-3', tier: 1, x: 2 },
        { ...item, id: 'field-4', x: 4 },
      ],
    },
  };
  const field = { lockers: [source, held] };
  const plan = cargoTransfer(field, source, item)!;
  assert.equal(plan.left, 1);
  assert.deepEqual(
    plan.result['pack']!.items.map((entry) => entry.count),
    [2, 2, 3],
  );
  assert.match(words(inspectCargo(field, source, item)), /Moves now 1 of 2 Left at source 1 New pack total 5/);
  assert.doesNotMatch(inspectCargo(field, source, item, true), /cgPlan|cgNoSpace/);
  assert.doesNotMatch(inspectCargo(field, held, held.grid.items[0]!), /cgPlan|cgNoSpace/);
  assert.equal(cargoTransfer(field, held, held.grid.items[0]!), undefined);
});

test('field totals are separate, exact and absent from pause miniatures and vessel storage', () => {
  const cash = { id: 'field-1', kind: 'credits', count: 4000000000, tier: 0, x: 0, y: 0 } as const;
  const held = { ...locker, grid: { ...pack, items: [cash] } };
  const source = { ...locker, key: 'source', grid: { ...pack, items: [{ ...cash, id: 'field-2', count: 12345 }] } };
  const field = { lockers: [source, held] };
  const crate = cells(field, source, 0);
  const player = cells(field, held, 1);
  assert.match(crate, /data-funds="source"[\s\S]*<dd>12,345<\/dd>/);
  assert.match(player, /data-funds="pack"[\s\S]*<dd>4,000,000,000<\/dd>/);
  assert.doesNotMatch(crate, /4,000,000,000/);
  assert.doesNotMatch(player, /12,345/);
  assert.doesNotMatch(cells(field, held, 1, true), /cgMoney/);
  assert.doesNotMatch(cells(data, locker, 0), /cgMoney/);
});

test('capacity deducts from the upgraded reserve of each issued gun and from the whole Crimson charge', () => {
  const tuned = { capacity: 155, mag: 38 };
  assert.equal(capacityOf(tuned, false, true), 125);
  assert.equal(capacityOf(tuned, true, true), 116);
  for (const heat of [true, false]) assert.equal(capacityOf(tuned, heat, false), 155);
});

test('empty utility slots still accept either standard issue', () => {
  const crew = pledge(newRoster('Kestrel'), 'Crimson', 20000, 20000 * 86400000, { seed: 74, points: 0 });
  const member = crew.soldiers[0]!;
  member.utility = 'No utility';
  const panel = stores(boardOf(crew), member.id, book);
  assert.match(equipment(panel), /data-mount="utility"[^>]*>[\s\S]*?<strong>Empty<\/strong>/);
  const choices = issueChoices(panel, 'utility');
  assert.match(choices, /data-issue="medkit" aria-pressed="false"/);
  assert.match(choices, /data-issue="repairTool" aria-pressed="false"/);
});

test('the utility slot names what it holds, so a Med Drone does not read as a Medpatch', () => {
  const crew = pledge(newRoster('Kestrel'), 'Crimson', 20000, 20000 * 86400000, { seed: 74, points: 0 });
  crew.market = {
    version: 1,
    lastPurchase: 0,
    outfits: [],
    glyphs: [],
    weapons: [],
    patches: 0,
    medDrone: 0,
    supportDrone: 0,
  };
  const member = crew.soldiers[0]!;
  const named = (utility: string) => {
    member.utility = utility;
    return /data-mount="utility"[^>]*>[\s\S]*?<strong>([^<]*)</.exec(
      equipment(stores(boardOf(crew), member.id, book)),
    )?.[1];
  };
  const slots = ['Medical cartridge', 'Repair Tool', 'Ammo Box', 'Med Drone', 'Support Drone'].map(named);
  assert.deepEqual(slots, ['Medpatch', 'Drill', 'Ammo Box', 'Med Drone', 'Support']);
});

test('the inspector compares the selected serial with both worn slots, skipping packed and unassigned gear', () => {
  const person = pledge(newRoster('Kestrel'), 'Crimson', 20000, 20000 * 86400000, { seed: 74, points: 0 });
  const who = person.soldiers[0]!.id;
  const wear = (item: 'siegeVest' | 'siegeHelm', slot: 'armor' | 'headgear') => {
    addCargo(person, item, 4, 1);
    Object.assign(person.goods!.at(-1)!, { where: slot + '-' + who, x: 0, y: 0, plus: 10 });
  };
  wear('siegeVest', 'armor');
  wear('siegeHelm', 'headgear');
  addCargo(person, 'scoutVest', 0, 1);
  addCargo(person, 'fieldVest', 3, 1);
  addCargo(person, 'material', 0, 1, true);
  addCargo(person, 'material', 0, 2);
  const panel = stores(boardOf(person), who, book);
  assert.equal(panel.gearUsed, 5);
  const vessel = panel.lockers[0]!;
  const item = vessel.grid.items.find((one) => one.kind === 'scoutVest')!;
  const card = inspectCargo(panel, vessel, item);
  assert.match(words(card), /This piece −3 \+8 Worn now \+50 −12 If fitted \+17 \+4/);
  assert.match(words(card), /Swap Siege vest \+10 · −33 HP · \+16 stamina/);
  assert.match(card, /data-fit="upgrade" disabled/);
  assert.match(card, /3 Materials · 2 available/);
  assert.match(card, /Need 1 more aboard/);
  const armor = panel.lockers.find((bay) => bay.protection === 'armor')!;
  const mounted = inspectCargo(panel, armor, armor.grid.items[0]!);
  assert.match(mounted, /Fully reinforced/);
  assert.doesNotMatch(mounted, /If fitted|data-fit="upgrade"|Weapon XP/);
  const field = inspectCargo({ lockers: [locker] }, locker, item);
  assert.match(field, /Equip and upgrade at the crew console/);
  assert.doesNotMatch(field, /Worn now|If fitted/);
});

test('faction reward inspection explains where to spend it and never previews a field transfer', () => {
  for (const kind of rewards) {
    const item = { id: 'i7', count: 2, x: 0, y: 0, kind, tier: 0, locked: true };
    const hold = { key: 'vessel', name: 'Vessel', grid: { ...pack, items: [item] } };
    const panel = { lockers: [hold, locker], materials: 20 };
    assert.equal(cargoTransfer(panel, hold, item), undefined);
    const card = inspectCargo(panel, hold, item);
    assert.match(card, /Vessel only/);
    assert.match(card, /Choose Rewards/);
    assert.match(card, /Unlock this reward/);
    assert.doesNotMatch(card, /data-do="transfer"|No space|Pack limit/);
  }
});

test('the gear cap still permits top-ups and whole stacks, and never previews an extra supply serial', () => {
  const item = { id: 'i1', count: 8, x: 0, y: 0, kind: 'frag', tier: 0 } as const;
  const hold = { key: 'vessel', name: 'Vessel', grid: { ...pack, items: [item] } };
  const empty = { ...locker, key: 's1-c', grid: { ...pack, items: [] } };
  const panel = { lockers: [hold, empty], materials: 20, gearUsed: storageLimit };
  assert.equal(cargoTransfer(panel, hold, item), undefined);
  assert.match(inspectCargo(panel, hold, item), /Gear full/);
  const room = cargoTransfer({ ...panel, gearUsed: storageLimit - 1 }, hold, item)!;
  assert.equal(room.left, 5);
  const top = { ...locker, key: 's1-c', grid: { ...pack, items: [{ ...item, count: 2, id: 'i2' }] } };
  const partial = cargoTransfer({ ...panel, lockers: [hold, top] }, hold, item)!;
  assert.equal(partial.left, 7);
  assert.deepEqual(
    partial.result['s1-c']!.items.map(({ count }) => count),
    [3],
  );
  const only = { ...item, count: 3 };
  const full = { ...hold, grid: { ...pack, items: [only] } };
  const whole = cargoTransfer({ ...panel, lockers: [full, empty] }, full, only)!;
  assert.equal(whole.left, 0);
  assert.equal(whole.result['s1-c']!.items[0]!.id, only.id);
});
