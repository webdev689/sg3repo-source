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

test('Shops & resources follows the live hall, wallet and field controls, even after skipping First Watch', () => {
  const bank = { credits: 341, alloy: 73, plate: [], medkit: [] };
  for (const [index, pledge] of factions.entries()) {
    for (const mode of [{}, { touch: true }, { pad: true }]) {
      const run = pausedAt('orbit', { context: 'vessel', pledge, ...mode, haul: { bank, field: bank } });
      const html = pausedCard(run, { ...freshPrefs(false), customKeys: { standard: { interact: 'L' } } });
      assert.match(html, /id="fundOpen"[^>]*aria-controls="fundCard"/);
      const guide = html.split('<dialog id="fundCard"')[1]!.split('</dialog>')[0]!;
      assert.ok(guide.includes(districts[index]!.name));
      assert.ok(guide.includes(run.touch ? 'Tap Directory' : run.pad ? 'Press View' : 'Press Tab'));
      assert.ok(guide.includes('Hold <b>' + (run.touch ? 'Use' : run.pad ? 'A' : 'L') + '</b>'));
      assert.match(guide, /Alloy<\/h3><b>73<\/b>/);
      assert.match(
        guide,
        /mine a silver-veined rock.*grid opens.*drag Alloy into your pack.*select it.*To pack.*Take what fits/,
      );
      assert.doesNotMatch(guide, /Keep holding|Inspect/);
      assert.match(guide, /Offline missions pay no rewards/);
      assert.match(guide, /anyone extracts/);
      assert.match(guide, /Cosmetic Shop.*Sol Memorial.*Sol Relay.*vessel passage/);
      assert.ok(guide.includes('hold <b>' + (run.touch ? 'Sol Court' : run.pad ? 'Y' : 'N') + '</b> to land'));
      assert.ok(guide.includes(run.touch ? 'tap the prompt' : run.pad ? 'press A' : 'press E'));
      assert.match(guide, /Hire at your faction’s hall/);
      assert.doesNotMatch(guide, /Pledge to a faction/);
      assert.doesNotMatch(guide, /Training/);
    }
  }
  const guide = (shared: boolean, alone = false) =>
    pausedCard(
      pausedAt('search', {
        context: 'deployment',
        ...(shared && { shared: true }),
        ...(alone && { alone: true, squad: true }),
      }),
      freshPrefs(false),
    );
  assert.match(guide(false), /This run pays no rewards/);
  assert.doesNotMatch(guide(false), /anyone extracts/);
  assert.doesNotMatch(guide(true), /This run pays no rewards/);
  assert.match(guide(true), /anyone extracts/);
  assert.match(guide(true, true), /Extract to keep the Alloy/);
  assert.doesNotMatch(guide(true, true), /anyone extracts/);
  assert.doesNotMatch(pausedCard(pausedAt('wake', { context: 'intro' }), freshPrefs(false)), /fundOpen|fundCard/);
});

test('aboard a Union frigate the pause menu names it and its planet, its controls and the way to the shops', () => {
  const run = pausedAt('orbit', { context: 'city', frigate: { name: 'Night Ledger', planet: 'Cress' } });
  const html = pausedCard(run, freshPrefs(false), false, null, crew);
  assert.match(html, /Cress <b>\/<\/b> Night Ledger/);
  assert.match(html, /Galaxy map at the table<\/th><td>E \/ M/);
  assert.match(html, /Union hall<\/th><td>Tab/);
  assert.match(html, /Leave the frigate by its airlock to reach Sol Court\./);
  for (const gone of ['Board vessel', 'City directory', 'You’re in Sol Court']) assert.ok(!html.includes(gone), gone);
});

test('a city visitor without a campaign pledge sees the route and the Crew requirement', () => {
  for (const record of [null, crew]) {
    const city = pausedAt('orbit', { context: 'city' });
    const html = pausedCard(city, freshPrefs(false), false, null, record);
    const guide = html.split('<dialog id="fundCard"')[1]!.split('</dialog>')[0]!;
    assert.match(guide, /You’re in Sol Court.*Press Tab/);
    assert.match(guide, /Pledge to a faction.*Crew/);
    assert.doesNotMatch(guide, /to land|Hire at your faction’s hall/);
  }
});
