import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FoundryMenu } from '../platform/foundry.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { historyCard } from './menuText.ts';
import { foundryPanel, type FoundryView } from './foundryPanel.ts';
import { foundryReadings } from './foundryReadings.ts';
import { factionGlyph } from './starfarerArt.ts';
import type { Catalog } from './fieldArmory.ts';

const survivor = { seed: 83544, points: 1200, kills: 86 };
const menu: FoundryMenu = {
  kind: 'foundry',
  alias: 'Kestrel',
  vessel: 'Silent Horizon',
  livery: 1,
  online: false,
  returning: false,
  survivor,
};
const draft: FoundryView = {
  index: -1,
  tab: 'weapons',
  variant: 0,
  paused: false,
  sound: false,
  error: '',
  fixed: null,
};

test('the final step opens four briefings without a pledge action, even while the catalog loads', () => {
  assert.match(historyCard(menu.vessel), /Confirm background/);
  assert.doesNotMatch(historyCard(), /Confirm background/);
  const lobby = foundryPanel(menu, null, draft);
  assert.equal(lobby.match(/data-fo="card/g)?.length, 4);
  assert.doesNotMatch(lobby, /data-fo="(review|sign)"/);
  for (const faction of factions) assert.ok(lobby.includes(factionGlyph(faction)));
  // There is no way back from it: the background was confirmed long before.
  assert.doesNotMatch(lobby, /Background|data-fo="back"/);
});

test('each history, ship and final review belongs to the selected Foundry and the same rescued Starfarer', () => {
  const person = openingRecruit(menu.alias, survivor);
  for (const [index, faction] of factions.entries()) {
    const view = { ...draft, index };
    const lore = foundryPanel(menu, null, { ...view, tab: 'lore' });
    assert.ok(lore.includes(districts[index]!.name));
    assert.ok(lore.includes(districts[index]!.faction));
    assert.doesNotMatch(lore, /data-fo="sign"|foMovie/);
    const hull = foundryPanel(menu, null, { ...view, tab: 'vessel' });
    assert.match(hull, /Silent Horizon/);
    assert.match(hull, /Cobalt \/ Yard/);
    assert.ok(hull.includes(person.name));
    assert.match(hull, /86 field kills/);
    assert.doesNotMatch(hull, /data-fo="sign"/);
    const review = foundryPanel(menu, null, { ...view, tab: 'review' });
    assert.equal(review.match(/data-fo="sign"/g)?.length, 1);
    assert.ok(review.includes('Pledge to ' + faction));
    assert.match(review, /permanently/);
    const hosted = foundryPanel({ ...menu, online: true }, null, { ...view, tab: 'review' });
    assert.doesNotMatch(hosted, /First Starfarer|Recruit through/);
  }
});

test('briefings cannot sign across an existing allegiance or expose controls on an unreadable record', () => {
  const other = foundryPanel(menu, null, { ...draft, tab: 'review', index: 2, fixed: 'Jovian' });
  assert.doesNotMatch(other, /data-fo="sign"/);
  assert.match(other, /already serves Jovian/);
  const failed = foundryPanel({ ...menu, alias: '<pilot>', vessel: '<ship>' }, null, { ...draft, error: '<retry>' });
  assert.doesNotMatch(failed, /<pilot>|<ship>|<retry>|data-fo="card/);
  assert.match(failed, /data-fo="retry"/);
});

test('five demonstration models and both variants remain independent of standard issue', () => {
  const maker = {
    tech: 'Beam',
    intrinsic: 'Resonance',
    rule: 'Repeat hits',
    arms: ['Furrow', 'Thresher', 'Solstice', 'Sickle', 'Equinox'],
  };
  const types = Array.from({ length: 10 }, (_unused, variant) => ({
    name: 'Build ' + variant,
    family: 'Model',
    mag: 1,
    damage: 10 + variant,
    rpm: 70,
    range: 10,
    capacity: 10,
    reload: 1,
    note: '',
  }));
  const book: Catalog = {
    founders: { Crimson: maker, Jovian: maker, Saturnian: maker, Dorset: maker },
    types,
    icons: {},
  };
  for (let variant = 0; variant < 10; variant++) {
    const view = { ...draft, index: 2, variant, paused: true };
    const range = foundryPanel(menu, book, view);
    assert.ok(range.includes('<h2>' + maker.arms[variant >> 1]! + '</h2>'));
    assert.equal(range.match(/data-fo="gun/g)?.length, 5);
    assert.equal(range.match(/data-fo="mode/g)?.length, 2);
    assert.match(range, /Play weapon preview/);
    assert.match(range, /Sound off/);
    assert.doesNotMatch(range, /data-fo="sign"/);
    assert.ok(range.includes(foundryReadings(book, 'Saturnian', variant)));
    assert.match(range, /id="foClose"/);
    assert.match(range, /aria-current="page"/);
    const record = foundryPanel(menu, book, { ...view, tab: 'review' });
    assert.ok(record.includes('Standard issue</span><strong>Furrow'));
    assert.ok(record.includes('86 field kills'));
  }
});

test('missing records stay unavailable and an offline armory can be retried without blocking other tabs', () => {
  const view = { ...draft, index: 1, steady: true };
  const offline = foundryPanel(menu, null, view);
  assert.match(offline, /data-reduced-motion/);
  assert.match(offline, /data-fo="reload"/);
  assert.match(offline, /data-fo="vessel"/);
  assert.doesNotMatch(offline, /data-fo="(gun|sign|mode)|sfMeters/);
  const loading = foundryPanel(menu, null, { ...view, loading: true });
  assert.match(loading, /Loading weapons/);
  assert.doesNotMatch(loading, /data-fo="reload"/);
  const ship = { ...view, tab: 'vessel' } as const;
  const legacy = foundryPanel({ ...menu, survivor: { seed: 83544, points: 1200 } }, null, ship);
  assert.match(legacy, /Field kills unavailable/);
  assert.doesNotMatch(legacy, /Standard issue|0 field kills/);
  const aboard = foundryPanel({ ...menu, survivor: { ...survivor, kills: 1 } }, null, ship);
  assert.match(aboard, /1 field kill</);
});
