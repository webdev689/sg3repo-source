import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commanderTitles, noTitle, levelReading } from '../platform/commanderCareer.ts';
import { commanderExperience, titleList, titleCaption } from './commanderProgress.ts';
import { dressingRoom } from './commanderWardrobe.ts';
import { personalBanner, bannerChoice, bannerIds, collection, pauseHeader } from './commanderBanner.ts';
test('Oathwing is the starter. Only the owner’s granted preset IDs can replace it.', () => {
  const values = new Map<string, string>();
  const store = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  const initial = personalBanner('Sol', undefined, store);
  const picker = collection(initial);
  assert.equal(picker.match(/data-glyph=/g)?.length, 16);
  assert.equal(picker.match(/ disabled/g)?.length, 15);
  assert.match(picker, /Oathwing/);
  assert.doesNotMatch(picker, /palette|backdrop|type="color"/i);
  assert.deepEqual([...bannerIds([12, 12, 27, 1.5, -1])], [0, 12]);
  const granted = personalBanner('Sol', [12], store);
  granted.equip?.(11);
  assert.equal(bannerChoice(granted), 0);
  granted.equip?.(12);
  const selected = personalBanner('Sol', [12], store);
  assert.equal(bannerChoice(selected), 12);
  assert.match(pauseHeader('Relay', '04:23', 'Esc', selected), /White Hart banner/);
  assert.equal(bannerChoice(personalBanner('Vale', [12], store)), 0);
  assert.equal(bannerChoice(personalBanner('Sol', [1], store)), 0);
  assert.equal(bannerChoice(personalBanner('Sol', [], store)), 0);
  selected.equip?.(0);
  assert.equal(bannerChoice(personalBanner('Sol', [12], store)), 0);
});

test('Commander XP has its own level range and never interpolates missing XP thresholds', () => {
  for (const value of [
    undefined,
    { level: 0 },
    { level: 1.5 },
    { level: 101 },
    { level: 19, current: 0, required: 0 },
    { level: 9, current: -1, required: 50 },
    { level: 10, current: 400 },
  ]) {
    const html = commanderExperience(value);
    assert.match(html, /data-state="pending"/);
    assert.match(html, /Levels 1–100/);
    assert.doesNotMatch(html, /aria-valuenow|class="filled"/);
  }
  for (const paper of [true, false]) {
    assert.match(commanderExperience({ level: 1 }, paper), /aria-valuemin="1" aria-valuemax="100" aria-valuenow="1"/);
    const middle = commanderExperience({ level: 37, current: 1250, required: 2500 }, paper);
    assert.match(middle, /1,250 \/ 2,500 XP/);
    assert.match(middle, /aria-valuenow="37.5"/);
    assert.match(middle, /class="partial"/);
    const cap = commanderExperience({ level: 100 }, paper);
    assert.equal(cap.match(/class="filled"/g)?.length, 20);
    assert.match(cap, /Max level/);
    assert.doesNotMatch(cap, /101|NaN|undefined/);
  }
  assert.equal(levelReading({ level: 14, current: 399, required: 400 })?.level, 14);
});

test('Title selection stays with its Commander and never grants a locked or revoked title', () => {
  const values = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  const initial = titleList('Sol', undefined, storage);
  const rack = (list: typeof initial) =>
    dressingRoom({}, true, { outfit: [4], headset: [0] }, list).split('data-rack="title"')[1]!;
  assert.match(rack(initial), /data-title="6" aria-pressed="true" aria-label="No title">/);
  assert.equal(rack(initial).match(/ · Locked" disabled/g)?.length, 6);
  const sol = titleList('Sol', [4, 0, 4, -1, 80, 3.4], storage);
  assert.deepEqual(sol.ids, [noTitle, 0, 4]);
  sol.select(1);
  assert.equal(sol.current, noTitle);
  sol.select(0);
  assert.match(titleCaption(sol), /Of the Last Fleet/);
  assert.match(rack(sol), /data-title="0" aria-pressed="true" aria-label="Of the Last Fleet">/);
  assert.equal(rack(sol).match(/ disabled/g)?.length, 4);
  assert.equal(titleList('Sol', [0], storage).current, 0);
  assert.equal(titleList('Sol', [4], storage).current, noTitle);
  assert.equal(titleList('Tor', [0, 4], storage).current, noTitle);
  assert.deepEqual(commanderTitles, [
    'Of the Last Fleet',
    'First Light',
    'Keeper of Sol',
    'The Unbroken',
    'Wayfarer',
    'Lost in Orbit',
    'No title',
  ]);
  sol.select(noTitle);
  assert.equal(titleList('Sol', [4, 0], storage).current, noTitle);
});
