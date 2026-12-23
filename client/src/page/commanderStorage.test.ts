import assert from 'node:assert/strict';
import { test } from 'node:test';
import { personalBanner } from './commanderBanner.ts';
import { titleList } from './commanderProgress.ts';
import { commanderStorage, forgetCommander } from './commanderStorage.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';

function browser() {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  return { kept, storage: () => storage };
}

test("one account's four commanders share a callsign, and none sees another's banner, title or crew", () => {
  const { storage } = browser();
  const earned = [3, 4];
  const slots = [0, 1, 2, 3].map((slot) => commanderStorage(storage, slot));
  personalBanner('Mariner', earned, slots[1]).equip?.(3);
  titleList('Mariner', [2], slots[1]).select(2);
  slots[1]!().setItem(crewKeys('Mariner').primary, 'crew');
  assert.deepEqual(
    slots.map((kept) => personalBanner('Mariner', earned, kept).selected),
    [0, 3, 0, 0],
  );
  assert.deepEqual(
    slots.map((kept) => titleList('Mariner', [2], kept).current === 2),
    [false, true, false, false],
  );
  assert.deepEqual(
    slots.map((kept) => kept().getItem(crewKeys('Mariner').primary)),
    [null, 'crew', null, null],
  );
});

test('the first slot keeps what a commander from before the slots had here', () => {
  const { kept, storage } = browser();
  kept.set('stargrim.banner.v2.Kestrel', '3');
  assert.equal(personalBanner('Kestrel', [3], commanderStorage(storage, 0)).selected, 3);
});

test("a deleted commander's banner, title and crew go, and no one else's", () => {
  const { kept, storage } = browser();
  const second = commanderStorage(storage, 1);
  const { primary, legacy } = crewKeys('Mariner');
  for (const store of [storage, second])
    for (const key of ['stargrim.banner.v2.Mariner', 'stargrim.title.v2.Mariner', primary, primary + '.backup', legacy])
      store().setItem(key, '1');
  second().setItem('stargrim.banner.v2.Warden', '1');
  const before = kept.size;
  forgetCommander(second, 'Mariner');
  assert.equal(kept.size, before - 5);
  assert.equal(second().getItem('stargrim.banner.v2.Warden'), '1');
  assert.equal(storage().getItem(primary), '1');
  assert.doesNotThrow(() =>
    forgetCommander(() => {
      throw new Error('refused');
    }, 'Mariner'),
  );
});
