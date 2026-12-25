import type { CrewOwner } from '../../../shared/crew/crewOwner.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewUpdates, needsFoundry, signRecord } from './foundry.ts';
import { fileOf, PREFS, runAt, scene, shellAt } from './shellForTests.ts';

const intro = { seed: 742, vessel: 'Night Watch', livery: 47, commander: false, kills: 6 };
const survivor = { seed: 742, points: 14, kills: 6 };

test('the background is confirmed on its own, and the pledge is asked for only after the Foundries are talked over', () => {
  const profile = fileOf({ intro, soldierServicePoints: 14 });
  const { shell, said } = shellAt('create', { profile });
  shell.stepped(runAt('history', { profile }), [scene('history', 'create')]);
  shell.choose({ kind: 'signPledge', faction: 'Jovian' });
  assert.deepEqual(shell.take(), {}, 'nothing is signed on the background form');
  shell.choose({ kind: 'history', origin: 2, path: 3 });
  shell.choose({ kind: 'confirmHistory' });
  assert.deepEqual(shell.take(), { acts: [{ history: { origin: 2, path: 3 } }] });

  const kept = fileOf({ ...profile, origin: 2, path: 3 });
  shell.stepped(runAt('foundries', { profile: kept }), [scene('foundries', 'commission')]);
  assert.equal(shell.route, '');
  shell.choose({ kind: 'signPledge', faction: 'Jovian' });
  assert.deepEqual(shell.take(), {}, 'nor while they talk');
  shell.stepped(runAt('pledge', { profile: kept }), [scene('pledge', 'foundries')]);
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: {
      kind: 'foundry',
      alias: 'Kestrel',
      vessel: 'Night Watch',
      livery: 47,
      online: true,
      returning: false,
      survivor,
    },
    prefs: PREFS,
  });
  shell.choose({ kind: 'signPledge', faction: 'Dorset' });
  assert.deepEqual(shell.take(), { acts: [{ pledge: { origin: 2, path: 3, foundry: 3 } }] });
  assert.equal(shell.profile?.pledge, null);
  assert.equal(shell.profile?.starter, 'Crimson');
  shell.stepped(runAt('pledge', { profile: kept }), []);
  assert.equal(shell.route, 'foundry');

  const signed = fileOf({ ...kept, pledge: 'Dorset', intro: { ...intro, commander: true } });
  shell.stepped(runAt('meeting', { profile: signed }), [scene('meeting', 'pledge')]);
  assert.equal(shell.route, '');
  assert.deepEqual(shell.profile, signed);
  shell.choose({ kind: 'signPledge', faction: 'Crimson' });
  assert.deepEqual(shell.take(), {});
});

test('older unpledged saves sign from orbit without reopening creation or replacing their field gear', () => {
  const old = fileOf({ cleared: true, save: 'orbit', starter: 'Jovian', origin: 6, path: 2 });
  for (const profile of [old, fileOf({ ...old, intro: { ...intro, commander: true } })]) {
    const { shell, said } = shellAt('crossing', { profile }, false);
    shell.stepped(runAt('orbit', { profile }), [scene('orbit', 'crossing')]);
    const view = said.at(-1);
    assert.ok(view?.kind === 'menu' && view.menu?.kind === 'foundry');
    assert.equal(view.menu.returning, true);
    assert.equal(view.menu.online, false);
    assert.equal(view.menu.livery, profile.intro ? 47 : -1);
    assert.deepEqual(view.menu.survivor, profile.intro ? { ...survivor, points: 0 } : undefined);
    assert.equal(shell.playable(), false);
    shell.togglePause();
    shell.choose({ kind: 'history', origin: 0, path: 0 });
    assert.equal(shell.route, 'foundry');
    shell.choose({ kind: 'signPledge', faction: 'Saturnian' });
    assert.deepEqual(shell.take(), { acts: [{ pledge: { origin: 6, path: 2, foundry: 2 } }] });
    assert.deepEqual(shell.profile, profile);
    const signed = fileOf({ ...profile, pledge: 'Saturnian' });
    shell.stepped(runAt('orbit', { profile: signed }), []);
    assert.equal(shell.route, '');
    assert.equal(shell.playable(), true);
    assert.deepEqual(shell.profile, signed);
    assert.deepEqual(said.at(-1), { kind: 'menu', menu: null, prefs: PREFS });
  }
});

test('only an eligible returning commander sees the pledge prompt and foundry indices match the room', () => {
  const old = fileOf({ cleared: true, save: 'orbit' });
  for (const profile of [
    fileOf(),
    fileOf({ ...old, intro }),
    fileOf({ ...old, pledge: 'Jovian' }),
    fileOf({ ...old, practice: true }),
    fileOf({ ...old, drill: true }),
  ]) {
    assert.equal(needsFoundry(profile), false);
    const { shell } = shellAt('crossing', { profile });
    shell.stepped(runAt('orbit', { profile }), [scene('orbit', 'crossing')]);
    assert.equal(shell.route, '');
    shell.choose({ kind: 'signPledge', faction: 'Jovian' });
    assert.deepEqual(shell.take(), {});
    if (profile.practice || profile.drill || profile.pledge) assert.equal(signRecord(profile, 'Dorset'), null);
  }
  for (const [foundry, faction] of ['Crimson', 'Jovian', 'Saturnian', 'Dorset'].entries())
    assert.deepEqual(signRecord(old, faction), { pledge: { origin: 4, path: 1, foundry } });
  assert.equal(signRecord(old, 'Gatling'), null);
});

test('only confirmed campaign snapshots enlist, once per slot and survivor until a fresh session', () => {
  const served: [CrewOwner, number][] = [];
  const enlist = crewUpdates((owner, slot) => served.push([owner, slot]));
  const profile = fileOf({ intro: { ...intro, commander: true }, pledge: 'Crimson', soldierServicePoints: 14 });
  enlist(undefined, 0);
  enlist(fileOf({ intro }), 0);
  enlist({ ...profile, practice: true }, 0);
  enlist({ ...profile, drill: true }, 0);
  assert.deepEqual(served, []);
  const owner = { alias: 'Kestrel', faction: 'Crimson', survivor, earned: 0, patches: 0 } as const;
  enlist(profile, 0);
  enlist({ ...profile, save: 'orbit', cleared: true }, 0);
  enlist(profile, 2);
  assert.deepEqual(served, [
    [owner, 0],
    [owner, 2],
  ]);
  enlist({ ...profile, intro: { ...intro, commander: true, seed: 997 } }, 2);
  assert.deepEqual(served.at(-1), [{ ...owner, survivor: { ...survivor, seed: 997 } }, 2]);
  const bank = { credits: 26, alloy: 0, plate: [], medkit: [2, 1, 0, 0, 0] };
  enlist({ ...profile, haul: { bank, field: bank } }, 2);
  assert.deepEqual(served.at(-1), [{ ...owner, earned: 26, patches: 3 }, 2], 'again as a mission pays');
  const old = fileOf({ cleared: true, save: 'orbit', pledge: 'Jovian' });
  enlist(old, 2);
  enlist(undefined, 2);
  enlist(old, 2);
  const legacy = [{ alias: 'Kestrel', faction: 'Jovian', earned: 0, patches: 0 }, 2];
  assert.deepEqual(served.slice(4), [legacy, legacy]);
});
