import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callOf } from '../mission/scene/squadHud.ts';
import type { Rally, Start } from '../../../shared/rooms/rally.ts';
import type { SharedMission } from '../rules/company.ts';
import { together } from './sharedPlay.ts';
import { fileOf, runAt } from './shellForTests.ts';

test('a Company sees the pack on the current soldier, independent of the local intro save', () => {
  const start = { soldiers: [], names: ['Pilot', 'Rook'], planned: { level: 2 } } as unknown as Start;
  const link = { lands() {}, tick() {} };
  let worn = false;
  const rules = {
    state: () => runAt('operation', { profile: fileOf(worn ? { boostPack: true } : {}) }),
  } as SharedMission;
  for (const boostPack of [true, false]) {
    const file = fileOf({ alias: 'Rook', boostPack });
    const play = together(link, rules, start, 1, file);
    for (worn of [false, true, false]) {
      assert.equal(!!play.state().profile.boostPack, worn);
      assert.equal(play.state().profile.alias, 'Rook');
      assert.equal(file.boostPack, boostPack);
    }
  }
});

test('a squad sees the live pilot, keeps the name through link loss and ignores a different flight', () => {
  const start = {
    receipt: 'one',
    reserveFrom: 1,
    soldiers: [],
    names: ['Harrow', 'AI Ash'],
    planned: { level: 2 },
  } as unknown as Start;
  const link = { lands() {}, tick() {}, rally: null as Rally | null };
  const play = together(link, {} as SharedMission, start, 0, null);
  const run = {
    dead: false,
    company: play.company,
    squad: { me: 0, mates: [{ slot: 1, seat: 1 }] },
  } as unknown as Parameters<typeof callOf>[0];
  const news = (receipt: string, pilot: string, tag = '') =>
    ({ start: { ...start, receipt, names: ['Harrow', pilot], tags: ['', tag] } }) as unknown as Rally;
  assert.equal(callOf(run, 1), 'AI Ash');
  link.rally = news('one', 'Quill', 'WING');
  assert.equal(callOf(run, 1), 'Quill [WING]');
  assert.equal(play.company?.names[1], 'Quill');
  link.rally = null;
  assert.equal(callOf(run, 1), 'Quill [WING]');
  link.rally = news('one', 'Quill');
  assert.equal(callOf(run, 1), 'Quill');
  link.rally = null;
  assert.equal(callOf(run, 1), 'Quill');
  link.rally = news('other', 'River');
  assert.equal(callOf(run, 1), 'Quill');
  link.rally = news('one', 'AI Ash');
  assert.equal(callOf(run, 1), 'AI Ash');
});
