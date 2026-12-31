import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { itemName, type ItemKey, materials, parts, salvage, skins } from '../../../shared/crew/cargo.ts';
import { fragClock, goodsName, itemFacts } from './itemFacts.ts';
import { lootIcon, lootName } from './loot.ts';
import { fieldFrag } from './market.ts';

const rust = (file: string) =>
  readFileSync(new URL('../../../crates/mission/src/' + file + '.rs', import.meta.url), 'utf8');

test('the campaign Frag inspector uses the room’s timings, peak, damage radius and personal danger radius', () => {
  const source = rust('frag');
  const damage = /let damage = libm::ceil\(([\d.]+) \* unit/.exec(source);
  const danger = /const DANGER: f64 = ([\d.]+)/.exec(source);
  const reach = /const REACH: \[f64; 3\] = \[([\d., ]+)\]/.exec(source);
  assert.ok(damage && danger && reach);
  const metres = reach[1]!.split(',').map(Number);
  assert.deepEqual(metres, [4.8, 5.6, 6.4]);
  const facts = itemFacts(fieldFrag.id)!;
  assert.equal(facts.name, fieldFrag.name);
  assert.equal(facts.summary, 'Throw to damage enemies and destroy the environment.');
  assert.equal(facts.art, 'frag');
  assert.equal(itemFacts(fieldFrag.name), facts);
  assert.equal(itemFacts('frag', 0), facts);
  for (const [grade, radius] of metres.entries()) {
    const card = itemFacts('frag', grade)!;
    assert.deepEqual(
      card.stats.map((row) => row.value),
      [String(Number(damage[1])), radius + ' m', fragClock.fuse + ' s', fragClock.release + ' s'],
    );
    assert.ok(card.notes.some((row) => row.text.includes((Number(danger[1]) * radius) / metres[0]! + ' m')));
  }
});

test('a Vortex’s card has the reach and the pull’s length of the rules, by grade', () => {
  const reach = /const REACH: \[f64; 3\] = \[([\d., ]+)\]/.exec(rust('frag'));
  assert.ok(reach);
  const metres = reach[1]!.split(',').map((each) => Number(each).toFixed(1) + ' m');
  for (const [tier, value] of metres.entries()) assert.equal(itemFacts('vortex', tier)!.stats[0]!.value, value);
  // What an Inferno's fire reaches is measured by the rules' own test (`crates/mission/tests/grenades.rs`).
  const measured = readFileSync(new URL('../../../crates/mission/tests/grenades.rs', import.meta.url), 'utf8');
  for (const tier of [0, 1, 2])
    assert.ok(measured.includes(itemFacts('inferno', tier)!.stats[0]!.value.replace(' m', '')), 'grade ' + tier);
  for (const kind of ['inferno', 'vortex']) assert.equal(itemFacts(kind, 0)!.art, kind);
});

test('campaign Medpatches use three healing grades, same-grade stacks and the real pickup limits', () => {
  const source = rust('loot');
  const reach = /const REACH: f64 = ([\d.]+)/.exec(source);
  const lifetime = /const LIFETIME: f64 = ([\d.]+)/.exec(source);
  assert.ok(reach && lifetime);
  assert.deepEqual(itemFacts('alloy')!.stats, [{ label: 'Pickup', value: 'Ore and containers' }]);
  assert.match(itemFacts('alloy')!.summary, /Mine Alloy ore.*into your pack/);
  for (const id of ['medkit', 'credits'] as const) {
    const facts = itemFacts(id)!;
    assert.equal(facts.name, lootName({ kind: id, tier: 0 }));
    assert.equal(facts.art, id);
    assert.ok(facts.stats.some((row) => row.value === reach[1] + ' m'));
    assert.ok(facts.stats.some((row) => row.value === Number(lifetime[1]) / 60 + ' min'));
  }
  for (const [tier, value] of ['25%', '50%', '75%', '75%', '75%'].entries()) {
    const patch = itemFacts('medkit', tier)!;
    assert.equal(patch.stats[0]!.value, value);
    assert.equal(patch.stats[1]!.value, '3');
    assert.match(patch.summary, /maximum HP.*bionic arm/);
    assert.deepEqual(itemFacts('Medpatch', tier), patch);
  }
  const overview = itemFacts('medkit')!;
  assert.equal(overview.stats[0]!.value, 'By grade');
  assert.equal(overview.notes[0]!.text, 'Common 25% · Uncommon 50% · Rare 75%');
  assert.equal(itemFacts('shards')!.slot, 'Field pack');
});

test('only the workshop’s materials have a plural, and one of them is singular', () => {
  const named = (item: ItemKey) => [goodsName(item, 1), goodsName(item, 2)];
  assert.deepEqual(materials.map(named), [
    ['Material', 'Materials'],
    ['High Grade Material', 'High Grade Materials'],
    ['Anomalous Material', 'Anomalous Materials'],
  ]);
  for (const item of [...parts, ...skins, ...salvage]) assert.deepEqual(named(item), [itemName(item), itemName(item)]);
});

test('the Repair Tool’s card has the rules’ reach and pace', () => {
  const source = rust('repairs');
  const reach = /const REACH: f64 = ([\d.]+)/.exec(source);
  const rate = /const RATE: f64 = ([\d.]+)/.exec(source);
  assert.ok(reach && rate);
  const facts = itemFacts('Repair Tool')!;
  assert.deepEqual([facts.slot, facts.art], ['Utility', 'repair']);
  assert.deepEqual(
    facts.stats.map((row) => row.value),
    [Math.round(1 / Number(rate[1])) + ' s', reach[1] + ' m', 'No limit'],
  );
});

test('unknown equipment stays unclassified', () => {
  for (const unknown of ['', 'Utility', '__proto__', 'toString', 'Other']) assert.equal(itemFacts(unknown), undefined);
});

test('equipment facts and icons show three distinct issues per utility', () => {
  for (const kind of ['ammoCrate', 'medDrone', 'supportDrone'] as const) {
    const art = new Set<string>();
    for (const tier of [0, 1, 2]) {
      const facts = itemFacts(kind, tier)!;
      assert.deepEqual(itemFacts(facts.name, tier), facts);
      assert.equal(facts.slot, 'Utility');
      const capacity =
        kind === 'ammoCrate'
          ? String(tier + 1)
          : kind === 'medDrone'
            ? 50 * (tier + 1) + ' HP'
            : 30 * (tier + 1) + ' rounds';
      assert.ok(facts.stats.some((row) => row.value === capacity));
      art.add(lootIcon({ kind: facts.art, tier }));
    }
    assert.equal(art.size, 3);
  }
  assert.notEqual(lootIcon({ kind: 'medDrone', tier: 2 }), lootIcon({ kind: 'supportDrone', tier: 2 }));
});

test('grade changes only the reserve of a drone', () => {
  for (const kind of ['medDrone', 'supportDrone']) {
    const base = itemFacts(kind, 0)!;
    assert.equal(base.stats[1]?.value, kind === 'medDrone' ? '12 HP/s' : '22 m');
    assert.equal(base.stats[2]?.value, '45 s');
    for (const tier of [1, 2]) assert.deepEqual(itemFacts(kind, tier)!.stats.slice(1), base.stats.slice(1));
  }
});
