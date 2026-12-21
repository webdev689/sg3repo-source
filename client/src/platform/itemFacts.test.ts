import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fragClock, itemFacts } from './itemFacts.ts';
import { lootName, lootTier } from './loot.ts';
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

test('the field pack preserves each Medpatch grade and uses actual pickup limits without promising healing', () => {
  const source = rust('loot');
  const reach = /const REACH: f64 = ([\d.]+)/.exec(source);
  const lifetime = /const LIFETIME: f64 = ([\d.]+)/.exec(source);
  assert.ok(reach && lifetime);
  for (const id of ['medkit', 'credits', 'alloy'] as const) {
    const facts = itemFacts(id)!;
    assert.equal(facts.name, lootName({ kind: id, tier: 0 }));
    assert.equal(facts.art, id);
    assert.ok(facts.stats.some((row) => row.value === reach[1] + ' m'));
    assert.ok(facts.stats.some((row) => row.value === Number(lifetime[1]) / 60 + ' min'));
  }
  for (let tier = 0; tier < 5; tier++) {
    const patch = itemFacts('medkit', tier)!;
    assert.equal(patch.stats[0]!.value, lootTier(tier));
    assert.doesNotMatch(JSON.stringify(patch), /\bHP\b|cartridge|cooldown/i);
    assert.deepEqual(itemFacts('Medpatch', tier), patch);
  }
  assert.equal(itemFacts('medkit')!.stats[0]!.value, 'By grade');
  assert.equal(itemFacts('shards')!.slot, 'Wallet');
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
