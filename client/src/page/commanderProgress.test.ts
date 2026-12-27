import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  titleIds,
  firstCommanderLevel,
  noTitle,
  levelReading,
  type TitleList,
} from '../../../shared/crew/commanderCareer.ts';
import { commanderExperience, titleList, titleCaption } from './commanderProgress.ts';
import { commanderLook } from './commanderLook.ts';
import { dressingRoom } from './commanderWardrobe.ts';
import { personalBanner, pausedBanner, bannerChoice, bannerIds, collection, pauseHeader } from './commanderBanner.ts';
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
  assert.equal(fresh.match(/data-title=/g)?.length, titleIds.length);
  assert.match(fresh, /data-title="0" aria-pressed="true" aria-label="No title">/);
  assert.equal(fresh.match(/ aria-disabled="true"/g)?.length, titleIds.length - 1);
  assert.match(
    fresh,
    /aria-label="Signal Keeper · Level 15" aria-disabled="true">.*Signal Keeper<\/span><small>LV 15</,
  );
  assert.doesNotMatch(fresh, /Newly Sworn|First Light|Stargrim/);
  const worn: number[] = [];
  const list = titleList(30, undefined, (title) => worn.push(title));
  assert.deepEqual(list.ids, [noTitle, 9, 12]);
  for (const id of [8, 1, 15, noTitle, 12, 12]) list.select(id);
  assert.deepEqual([list.current, worn], [12, [12]]);
  assert.match(titleCaption(list), /ccRibbon.*Pathfinder/);
  assert.match(rack(list), /data-title="12" aria-pressed="true" aria-label="Pathfinder">/);
  assert.equal(titleList(30, 12).current, 12);
  assert.equal(titleList(29, 12).current, noTitle);
  assert.doesNotMatch(titleCaption(titleList(100, 8)), /ccRibbon/);
});

test('equipped and available titles keep their own case and the shared heading face', () => {
  const list = titleList(90, 24);
  assert.match(titleCaption(list), /ccRibbon[^>]*>Warden of Raum</);
  const wardrobe = dressingRoom({}, true, { outfit: [4], headset: [0] }, list);
  assert.match(wardrobe, /data-value="title" class="ccRibbon"[^>]*>Warden of Raum</);
  assert.match(commanderLook, /#pause \.ccRibbon,[^{]+\{[^}]*var\(--title\)[^}]*text-transform:none/);
});

test('Founder is an extra account grant, never a sixteenth market cell or a saved entitlement', () => {
  const denied = personalBanner('Mercer', [1], () => ({ getItem: () => '16', setItem: () => {} }));
  assert.equal(bannerChoice(denied), 0);
  assert.doesNotMatch(collection(denied), /Founder/);
  const granted = personalBanner('Mercer', [16]);
  granted.equip?.(16);
  assert.match(collection(granted), /data-glyph="16"[^>]*aria-pressed="true"/);
  assert.match(pauseHeader('Court', '04:23', 'Esc', granted), /Founder banner.*data-founder.*<svg/);
  assert.equal((collection(granted).match(/data-glyph=/g) ?? []).length, 17);
});

test('a live selection survives blocked storage and a redraw, but never overrides missing grants', () => {
  const denied = () => {
    throw Error('Storage unavailable');
  };
  const run = { alias: 'Vale', earnedGlyphs: [16, 8], glyph: 16 };
  const wear = (glyph: number) => {
    run.glyph = glyph;
  };
  const open = () => pausedBanner(run, null, denied, wear);
  assert.equal(bannerChoice(open()), 16);
  open().equip?.(8);
  assert.equal(bannerChoice(open()), 8);
  open().equip?.(7);
  assert.equal(bannerChoice(open()), 8);
  run.earnedGlyphs = [16];
  assert.equal(bannerChoice(open()), 0);
  open().equip?.(16);
  assert.equal(bannerChoice(open()), 16);
  assert.equal(
    bannerChoice(pausedBanner({ ...run, glyph: 0 }, null, () => ({ getItem: () => '16', setItem() {} }), wear)),
    0,
  );
});
