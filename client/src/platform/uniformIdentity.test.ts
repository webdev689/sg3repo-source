import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attireFrom, defaults } from '../../../shared/crew/look.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { fieldIdentity as actor, handOf, memberIdentity as member } from './fieldIdentity.ts';
import { embroideryOf, fieldIdentity, memberIdentity } from './uniformIdentity.ts';

const profile = { alias: 'Sentry', look: defaults, intro: { seed: 0 } };
const recruit = (): Starfarer => ({ ...actor(profile).soldier! });

test('the squad, mission pilot and repeated frames share one dressed appearance without changing the speaker or hands', () => {
  const pilot = recruit();
  pilot.uniform = { outfit: true, headgear: 2 };
  const deployed = { ...profile, pilot };
  const speaker = actor(deployed);
  assert.ok(speaker.look.outfit >= attireFrom);
  const visual = memberIdentity(pilot);
  assert.equal(fieldIdentity(deployed), visual);
  assert.equal(fieldIdentity({ ...deployed }), visual);
  assert.equal(visual.soldier, pilot);
  assert.deepEqual(visual, { ...speaker, look: { ...speaker.look, outfit: 7, headset: 2 } });
  assert.equal(member(pilot), speaker);
  assert.equal(handOf({}, deployed), speaker.look.skin);
  assert.equal(handOf({}, { ...deployed, steel: true, drill: true }), 'Bionic');
});

test('headgear changes refresh only the dressed portrait and removing the uniform restores the original object', () => {
  const pilot = recruit();
  const base = member(pilot);
  assert.equal(memberIdentity(pilot), base);
  pilot.uniform = { outfit: false, headgear: 1 };
  const cap = memberIdentity(pilot);
  assert.equal(cap.look.outfit, base.look.outfit);
  assert.equal(cap.look.headset, 1);
  pilot.uniform.headgear = 3;
  assert.equal(fieldIdentity({ ...profile, pilot }).look.headset, 0);
  assert.equal(cap.look.headset, 1);
  pilot.uniform.headgear = 0;
  assert.equal(memberIdentity(pilot), base);
  delete pilot.uniform;
  assert.equal(fieldIdentity({ ...profile, pilot }), base);
});

test('the opening recruit and practice commander retain their original looks', () => {
  assert.equal(fieldIdentity(profile), actor(profile));
  const practice = { ...profile, practice: true };
  assert.equal(fieldIdentity(practice).look, defaults);
  assert.equal(fieldIdentity(practice).soldier, null);
});

test('a deployed crest belongs to the worn look, survives a handoff and never alters the original crew record', () => {
  const pilot = recruit();
  const regular = member(pilot).look;
  const sigil = { base: 1, mark: 5, tint: 2 };
  pilot.uniform = { outfit: true, headgear: 1, sigil };
  const shown = fieldIdentity({ ...profile, pilot }).look;
  assert.equal(shown, memberIdentity(pilot).look);
  assert.equal(embroideryOf(shown), sigil);
  assert.equal(embroideryOf(regular), undefined);
  assert.deepEqual(Object.keys(shown).sort(), Object.keys(regular).sort());
  const next = { ...sigil, mark: 2 };
  pilot.uniform.sigil = next;
  assert.equal(embroideryOf(memberIdentity(pilot).look), next);
  assert.equal(embroideryOf(shown), sigil);
  pilot.uniform.outfit = false;
  assert.equal(embroideryOf(memberIdentity(pilot).look), undefined);
});
