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
    names: ['Harrow', 'Ash'],
    badges: [{ level: 3 }, { level: 17 }],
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
    ({
      start: {
        ...start,
        receipt,
        names: ['Harrow', pilot],
        tags: ['', tag],
        badges: [{ level: 3 }, pilot === 'Ash' ? { level: 17 } : { level: 41, title: 'Signal Keeper' }],
      },
    }) as unknown as Rally;
  const badge = () => play.company!.badges?.[1];
  const occupied = { level: 41, title: 'Signal Keeper' };
  assert.equal(callOf(run, 1), 'Ash');
  assert.deepEqual(badge(), { level: 17 });
  link.rally = news('one', 'Quill', 'WING');
  assert.equal(callOf(run, 1), 'Quill [WING]');
  assert.equal(play.company?.names[1], 'Quill');
  assert.deepEqual(badge(), occupied);
  link.rally = null;
  assert.equal(callOf(run, 1), 'Quill [WING]');
  link.rally = news('one', 'Quill');
  assert.deepEqual(badge(), occupied);
  assert.equal(callOf(run, 1), 'Quill');
  link.rally = null;
  assert.equal(callOf(run, 1), 'Quill');
  assert.deepEqual(badge(), occupied);
  link.rally = news('other', 'Ash');
  assert.deepEqual(badge(), occupied);
  assert.equal(callOf(run, 1), 'Quill');
  link.rally = news('one', 'Ash');
  assert.equal(callOf(run, 1), 'Ash');
  assert.deepEqual(badge(), { level: 17 });
});

test('an AI commander without a seat is known by callsign and level, and the starfarer they sent by their own', () => {
  const crew = { name: 'Reed', call: 'Reed', faction: 'Jovian', seed: 7, seat: 0, points: 0 };
  const relief = { id: 'p42', name: 'Ash', tag: 'LARK', role: 'Medic', trait: 'Loyal', level: 17 };
  const sent = { ...crew, name: 'Otto Marin', call: 'Match', relief };
  const start = { soldiers: [crew, sent], names: ['Harrow'], planned: { level: 2 } };
  const play = together({ lands() {}, tick() {} }, {} as SharedMission, start as unknown as Start, 0, null);
  const pilots = play.company!.airRoster!;
  assert.deepEqual(
    pilots.map((pilot) => [pilot?.name, pilot?.level]),
    [
      [undefined, undefined],
      ['Ash', 17],
    ],
  );
  const { company, members } = play;
  const run = { company, members, squad: { me: 0, mates: [{ slot: 1 }] } } as unknown as Parameters<typeof callOf>[0];
  assert.equal(callOf(run, 1), 'Ash [LARK]');
  assert.deepEqual([members[1]!.name, members[1]!.call], ['Otto Marin', 'Match']);
});
