import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CommandRecord } from '../../../shared/crew/commandRecord.ts';
import { districts } from '../../../shared/crew/districts.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { pausedCard } from './menuPauseText.ts';
import { pausedAt } from './pausedForTests.ts';
import { freshPrefs } from './menuText.ts';
import { factionGlyph } from './starfarerArt.ts';

const crew: CommandRecord = {
  faction: 'Jovian',
  credits: 967,
  shards: 0,
  active: 2,
  berths: 8,
  reports: [],
  missions: 0,
  kills: 17,
  rescues: 2,
  wins: 1,
};

test("a campaign pledge reaches the commander ID and campaign header before a crew is known, never beside another foundry's", () => {
  for (const [index, pledge] of factions.entries()) {
    const profile = pausedAt('orbit', {
      context: 'vessel',
      vesselName: 'Silent Horizon',
      origin: 3,
      path: 5,
      pledge,
      online: true,
    });
    const record = pledge === crew.faction ? null : crew;
    const html = pausedCard(profile, freshPrefs(false), false, null, record);
    const dialog = html.split('<dialog id="ccCard"')[1]!.split('</dialog>')[0]!;
    const faction = districts[index]!.faction;
    assert.ok(dialog.includes('<small>Allegiance</small><strong>' + faction + '</strong>'));
    assert.ok(dialog.includes(factionGlyph(pledge)));
    assert.match(dialog, /Shelter or faith<\/small><b>Deep Reach theorist/);
    assert.ok(html.includes('<small>' + faction + '</small><h2>Silent Horizon</h2>'));
    assert.doesNotMatch(html, /Starfarer roster|Squad kills|Credits <b>967/);
    if (!record) assert.match(pausedCard(profile, freshPrefs(false), false, null, crew), /Starfarer roster/);
  }
});

test('an unverified background never creates membership and old local command records remain legible', () => {
  const profile = pausedAt('orbit', { context: 'city', path: 1 });
  const noRecord = pausedCard(profile, freshPrefs(false));
  assert.match(noRecord, /Allegiance<\/small><strong>Unrecorded/);
  assert.match(noRecord, /Shelter or faith<\/small><b>Crimson Foundry/);
  const old = pausedCard(profile, freshPrefs(false), false, null, crew);
  assert.match(old, /Allegiance<\/small><strong>Jovian Syndicate/);
  assert.ok(old.includes(factionGlyph('Jovian')));
  assert.match(old, /Starfarer roster/);
  const conflict = pausedCard({ ...profile, pledge: 'Saturnian' }, freshPrefs(false), false, null, crew);
  assert.match(conflict, /Allegiance<\/small><strong>Saturnian Collective/);
  assert.doesNotMatch(conflict, /Jovian Syndicate|Starfarer roster/);
  const hidden = pausedCard({ ...profile, pledge: 'Dorset', anonymous: true }, freshPrefs(false), false, null, crew);
  assert.doesNotMatch(hidden, /Dorset Consortium|ccCard|Starfarer roster/);
});

test('the Credits show as unknown until the accounts say the crew, never as all that was ever earned', () => {
  const profile = pausedAt('orbit', { context: 'vessel', pledge: 'Dorset', online: true });
  const empty = { credits: 0, alloy: 0, plate: [], medkit: [] };
  const run = { ...profile, haul: { bank: { ...empty, credits: 426, alloy: 17 }, field: empty } };
  const card = (said: boolean) => pausedCard(run, freshPrefs(false), false, null, null, undefined, undefined, said);
  assert.match(card(true), /Credits <b>426/);
  assert.match(card(false), /Credits <b><span aria-label="Unavailable">—/);
  assert.match(card(false), /Alloy <b>17/);
});
