import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { itemName, type ItemKey, materials, parts, salvage, skins } from '../../../shared/crew/cargo.ts';
import { fragClock, goodsName, itemFacts } from './itemFacts.ts';
import { lootName } from './loot.ts';
import { fieldFrag } from './market.ts';

const rust = (file: string) =>
  readFileSync(new URL('../../../crates/mission/src/' + file + '.rs', import.meta.url), 'utf8');

test('the campaign Frag inspector uses the room’s timings, peak, damage radius and personal danger radius', () => {
  const source = rust('frag');
  const damage = /let damage = libm::ceil\(([\d.]+) \* unit\(\(([\d.]+) - gap\)/.exec(source);
  const danger = /danger < ([\d.]+)/.exec(source);
  assert.ok(damage && danger);
  const facts = itemFacts(fieldFrag.id)!;
  assert.equal(facts.name, fieldFrag.name);
  assert.equal(facts.summary, 'Throw to damage enemies and destroy the environment.');
  assert.equal(facts.art, 'frag');
  assert.equal(itemFacts(fieldFrag.name), facts);
  assert.deepEqual(
    facts.stats.map((row) => row.value),
    [String(Number(damage[1])), damage[2] + ' m', fragClock.fuse + ' s', fragClock.release + ' s'],
  );
  assert.ok(facts.notes.some((row) => row.text.includes(danger[1] + ' m')));
});

test('a Vortex’s card has the reach and the pull’s length of the rules, by grade', () => {
  const reach = /const VORTEX: \[f64; 3\] = \[([\d., ]+)\]/.exec(rust('frag'));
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
  assert.deepEqual(itemFacts('alloy')!.stats, [{ label: 'Pickup', value: 'By hand' }]);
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
    assert.match(patch.summary, /maximum HP.*Bionic arms/);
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

test('portable items use the deployed Starfarer’s traits, drill and pack without changing them', () => {
  const trait = (id: string) => ({ id, name: id, text: '' });
  const member = { traits: [trait('F4'), trait('C5')], drills: [trait('Equipment')], pack: 'Ordnance Pack' };
  const before = structuredClone(member);
  const normal = itemFacts('Medical cartridge', undefined, 'portable')!;
  const trained = itemFacts('Medical cartridge', undefined, 'portable', member)!;
  assert.deepEqual(
    normal.stats.map((row) => row.value),
    ['40 HP', '1.10 s', '1'],
  );
  assert.deepEqual(
    trained.stats.map((row) => row.value),
    ['50 HP', '0.99 s', '1'],
  );
  const grenade = itemFacts('Frag', undefined, 'portable', member)!;
  assert.deepEqual(
    grenade.stats.map((row) => row.value),
    ['138', '5 m', '24 m', '0.95 s'],
  );
  assert.match(grenade.notes[0]!.text, /572 ms/);
  assert.match(grenade.notes[1]!.text, /four grenades/);
  assert.match(itemFacts('Frag', undefined, 'portable')!.notes[0]!.text, /650 ms/);
  assert.deepEqual(member, before);
  for (const unknown of ['', 'Utility', '__proto__', 'toString', 'Other']) assert.equal(itemFacts(unknown), undefined);
});
