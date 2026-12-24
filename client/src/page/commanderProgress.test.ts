import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  commanderTitles,
  firstCommanderLevel,
  noTitle,
  levelReading,
  type TitleList,
} from '../../../shared/crew/commanderCareer.ts';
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

test('the title rack shows every title, those of the commander’s level to wear and the rest locked', () => {
  const rack = (list: TitleList) =>
    dressingRoom({}, true, { outfit: [4], headset: [0] }, list).split('data-rack="title"')[1]!;
  const fresh = rack(titleList(firstCommanderLevel));
  assert.equal(fresh.match(/data-title=/g)?.length, commanderTitles.length);
  assert.match(fresh, /data-title="0" aria-pressed="true" aria-label="No title">/);
  assert.equal(fresh.match(/ aria-disabled="true"/g)?.length, commanderTitles.length - 1);
  assert.match(fresh, /aria-label="Newly Sworn · Level 5" aria-disabled="true">Newly Sworn<small>LV 5</);
  assert.match(
    fresh,
    /aria-label="First Light · Locked" aria-disabled="true">First Light</,
    'one a feat gives says no level',
  );
  assert.ok(fresh.indexOf('Stargrim') < fresh.indexOf('First Light'), 'and stands after those a level gives');
  const worn: number[] = [];
  const list = titleList(12, undefined, (title) => worn.push(title));
  assert.deepEqual(list.ids, [noTitle, 7, 8]);
  for (const id of [9, 1, noTitle, 8, 8]) list.select(id);
  assert.deepEqual([list.current, worn], [8, [8]], 'only one they have, and only a change is told');
  assert.match(titleCaption(list), /Deck Officer/);
  assert.match(rack(list), /data-title="8" aria-pressed="true" aria-label="Deck Officer">/);
  assert.equal(titleList(12, 8).current, 8);
  assert.equal(titleList(9, 8).current, noTitle, 'one the level has not earned is not worn');
});
