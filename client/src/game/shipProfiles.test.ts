import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToPage } from '../platform/messages.ts';
import { PageLink } from './pageLink.ts';
import { fileOf, runAt, shellAt } from './shellForTests.ts';
import { shipProfiles } from './shipProfiles.ts';

const intro = { seed: 31, vessel: 'Warden', livery: 2, commander: true };
const file = fileOf({ intro, cleared: true, save: 'orbit' });
const commander = file.alias;
const request = { kind: 'readPledge', commander, slot: 0, request: 1 };
const confirmed = { ...request, kind: 'crewPledge', faction: 'Dorset' } as const;

test('the saved crossing, court and returning bridge use the same local pledge without mutating the room file', () => {
  const messages: ToPage[] = [];
  const link = new PageLink((message) => messages.push(message), undefined);
  const { shell } = shellAt('title', { saved: file, profile: fileOf({ alias: '' }) }, false);
  const render = () => shipProfiles(shell, link, 0);
  assert.equal(render().saved?.pledge, null);
  assert.deepEqual(messages, [request]);
  link.heard(confirmed);
  shell.stepped(runAt('crossing', { saved: file, profile: fileOf({ alias: '' }) }), []);
  assert.deepEqual(render().saved, { ...file, pledge: 'Dorset' });
  assert.equal(render().profile?.pledge, null);
  shell.stepped(runAt('orbit', { profile: file }), []);
  assert.deepEqual(render().profile, { ...file, pledge: 'Dorset' });
  assert.deepEqual(messages, [request], 'no storage polling in frames');
  assert.equal(file.pledge, null);
  assert.deepEqual(shell.take(), {});
});

test('the first successful local pledge updates this ship live and late answers cannot paint a different commander', () => {
  const messages: ToPage[] = [];
  const link = new PageLink((message) => messages.push(message), undefined);
  const { shell } = shellAt('meeting', { profile: file, paused: true }, false);
  const render = () => shipProfiles(shell, link, 0).profile;
  assert.equal(render()?.pledge, null);
  link.heard({ ...confirmed, faction: null });
  assert.equal(render()?.pledge, null);
  link.heard(confirmed);
  assert.equal(render()?.pledge, 'Dorset');
  shell.stepped(runAt('orbit', { profile: file }), []);
  assert.equal(render()?.pledge, 'Dorset');
  assert.deepEqual(link.takeChoices(), [], 'the badge never acts as menu or travel input');
  shell.made(runAt('orbit', { profile: fileOf({ alias: 'Rook' }) }), []);
  assert.equal(render()?.pledge, null);
  link.heard(confirmed);
  assert.equal(render()?.pledge, null);
  link.heard({ ...confirmed, request: 2, commander: 'Rook', faction: 'Jovian' });
  assert.equal(render()?.pledge, 'Jovian');
  assert.deepEqual(messages, [request, { ...request, request: 2, commander: 'Rook' }]);
  assert.equal(file.pledge, null);
});

test('anonymous soldiers, practice, and hosted commanders never borrow a local crew insignia', () => {
  const messages: ToPage[] = [];
  const link = new PageLink((message) => messages.push(message), undefined);
  const local = shellAt('orbit', { profile: file }, false).shell;
  shipProfiles(local, link, 0);
  link.heard(confirmed);
  assert.equal(shipProfiles(local, link, 0).profile?.pledge, 'Dorset');
  const online = shellAt('orbit', { profile: file }, true).shell;
  assert.equal(shipProfiles(online, link, 0).profile?.pledge, null);
  for (const profile of [
    fileOf({ intro: { ...intro, commander: false } }),
    fileOf({ alias: '' }),
    fileOf({ practice: true }),
    fileOf({ drill: true }),
  ]) {
    link.heard(confirmed);
    const anonymous = shellAt('commission', { profile }, false).shell;
    assert.equal(shipProfiles(anonymous, link, 0).profile?.pledge, null);
  }
  assert.deepEqual(messages, [request]);
  assert.equal(shipProfiles(local, link, 0).profile?.pledge, null);
  assert.deepEqual(messages, [request, { ...request, request: 2 }]);
});

test('a repeated callsign clears its old badge during a slot switch and ignores late replies in both directions', () => {
  const messages: ToPage[] = [];
  const link = new PageLink((message) => messages.push(message), undefined);
  const { shell } = shellAt('title', { saved: file }, false);
  const badge = (slot: number) => shipProfiles(shell, link, slot).saved?.pledge;
  assert.equal(badge(0), null);
  link.heard(confirmed);
  assert.equal(badge(0), 'Dorset');
  assert.equal(badge(2), null);
  link.heard(confirmed);
  link.heard({ ...confirmed, request: 2 });
  assert.equal(badge(2), null);
  const second = { ...confirmed, slot: 2, request: 2, faction: 'Jovian' } as const;
  link.heard(second);
  assert.equal(badge(2), 'Jovian');
  assert.equal(badge(0), null);
  link.heard(second);
  link.heard(confirmed);
  assert.equal(badge(0), null);
  link.heard({ ...confirmed, request: 3, faction: 'Crimson' });
  assert.equal(badge(0), 'Crimson');
  assert.deepEqual(messages, [request, { ...request, slot: 2, request: 2 }, { ...request, request: 3 }]);
});

test('the verified campaign insignia outranks a conflicting local record', () => {
  const link = new PageLink(() => {}, undefined);
  const signed = fileOf({ ...file, pledge: 'Saturnian' });
  const { shell } = shellAt('orbit', { profile: file }, false);
  shipProfiles(shell, link, 0);
  link.heard(confirmed);
  shell.stepped(runAt('orbit', { profile: signed }), []);
  assert.deepEqual(shipProfiles(shell, link, 0).profile, signed);
});
