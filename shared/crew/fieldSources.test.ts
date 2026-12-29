import assert from 'node:assert/strict';
import { test } from 'node:test';
import { active, affectedLimb, fieldSources, hasFieldSource, type FieldRecord } from './fieldSources.ts';

const enrolled: FieldRecord = {
  handling: 'H5',
  skill: 'F2',
  habit: 'T1',
  conditioning: 'C2',
  drills: ['Equipment', 'Rescue'],
  effects: [
    { id: 'E3', remaining: 2 },
    { id: 'E6', remaining: 0 },
  ],
  bionics: [],
};

test('The service record keeps its four permanent traits, then shows training and unexpired effects in field order', () => {
  const before = structuredClone(enrolled);
  const sources = fieldSources(enrolled);
  assert.deepEqual(
    sources.map(({ id }) => id),
    ['H5', 'F2', 'T1', 'C2', 'Equipment', 'Rescue', 'E3'],
  );
  assert.equal(sources[0]?.name, 'Firm Grip');
  assert.equal(active(enrolled, 'E6'), undefined);
  assert.deepEqual(enrolled, before);
});

test('A bionic effect follows the affected limb and never infers a limb from an ambiguous pair', () => {
  const base = { ...enrolled, bionics: ['left arm', 'right leg'] };
  const refit = (limb?: string) => ({ ...base, effects: [{ id: 'B2', remaining: 1, ...(limb && { limb }) }] });
  const adaptation = (record: FieldRecord) => fieldSources(record).find((source) => source.id === 'B2');
  const arm = refit('left arm');
  const leg = refit('right leg');
  assert.equal(affectedLimb(arm, active(arm, 'B2')), 'arm');
  assert.match(adaptation(arm)!.text, /firearm/);
  assert.equal(affectedLimb(leg, active(leg, 'B2')), 'leg');
  assert.match(adaptation(leg)!.text, /stamina/);
  assert.equal(adaptation(refit('right arm')), undefined);
  assert.equal(adaptation(refit()), undefined);
  assert.deepEqual(adaptation({ ...refit(), bionics: ['right leg'] }), adaptation(leg));
});

test('Unknown roster codes do not contribute descriptions or duplicate legitimate sources', () => {
  const bad = ['constructor', '__proto__', 'Z1'];
  for (const code of bad) assert.equal(hasFieldSource(code), false);
  assert.deepEqual(
    fieldSources({ ...enrolled, drills: [...bad, ...enrolled.drills, 'Rescue'] }),
    fieldSources(enrolled),
  );
});

test('each permanent trait has a unique name and a measurable benefit in its own slot', () => {
  const empty = { ...enrolled, handling: '', skill: '', habit: '', conditioning: '', drills: [], effects: [] };
  const names = new Set<string>();
  for (const [slot, letter] of Object.entries({ handling: 'H', skill: 'F', habit: 'T', conditioning: 'C' })) {
    for (let n = 1; n <= (letter === 'H' ? 7 : 6); n++) {
      const id = letter + n;
      const [trait] = fieldSources({ ...empty, [slot]: id });
      assert.equal(trait?.id, id);
      assert.match(trait.text, /\d/);
      names.add(trait.name);
    }
  }
  assert.equal(names.size, 25);
  assert.match(fieldSources({ ...empty, handling: 'H1' })[0]!.text, /5% less recoil/);
});

test('a code in the wrong slot cannot grant a second trait or bypass training', () => {
  const mixed = {
    ...enrolled,
    handling: 'C1',
    drills: ['Equipment', 'H3'],
    effects: [
      { id: 'Rescue', remaining: 2 },
      { id: 'T4', remaining: 1 },
    ],
  };
  assert.deepEqual(
    fieldSources(mixed).map(({ id }) => id),
    ['F2', 'T1', 'C2', 'Equipment'],
  );
});
