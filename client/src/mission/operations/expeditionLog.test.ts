import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { ShiftLog } from './expeditionLog.ts';
import { planExpedition, workplaces } from './expeditionPlan.ts';

const quiet: ExpeditionState = {
  t: 60,
  powered: true,
  recovered: false,
  opened: false,
  shortcut: false,
  use: null,
  warning: null,
  outcome: null,
  charge: null,
  finds: [],
  exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
};

function visit(seed: number, name: string) {
  const shift = planExpedition(seed, 1);
  const room = shift.rooms.find((r) => r.name === name)!;
  assert.ok(room, name);
  const log = new ShiftLog();
  const read = (t: number, p = room, updates: Partial<ExpeditionState> = {}) =>
    log.read(shift, { p, t, dead: false, expedition: { ...quiet, ...updates, t } });
  return { log, read, room, shift };
}

test('each service detour has its own local evidence, once per landing alongside the earlier clue', () => {
  for (const [seed, name, detail] of [
    [4, 'Sterilizer', /clip/i],
    [5, 'Blasting shelter', /lunch/i],
    [8, 'Fan house', /file/i],
    [9, 'Air plant', /clock/i],
    [15, 'Customs', /shoes/i],
    [130, 'Scrub room', /wristband/i],
  ] as const) {
    const { log, read, shift, room } = visit(seed, name);
    const first = shift.rooms.find((r) => r.name === workplaces[shift.site])!;
    assert.equal(read(60, first), null);
    assert.equal(read(61, first)?.who, first.name);
    assert.equal(read(68, first), null);
    assert.equal(read(69, { ...room, x: room.x + 7 }), null);
    const clue = read(70);
    assert.equal(clue?.who, name);
    assert.match(clue.text, detail);
    assert.equal(read(77), null);
    assert.equal(read(78, first), null);
    assert.equal(read(100), null);
    assert.equal(read(101), null, 'a gap in snapshots should not repeat the discovery');
    log.clear();
    assert.equal(read(60), null);
    assert.equal(read(61)?.who, name);
  }
});

test('a local observation yields immediately to a warning or recording and never queues behind it', () => {
  const { read, room } = visit(8, 'Fan house');
  const warning = { ...room, clock: 2 };
  assert.equal(read(60), null);
  assert.equal(read(61, room, { warning }), null);
  assert.equal(read(62, room, { use: { does: 'take', held: 0.1, seconds: 1 } }), null);
  assert.equal(read(63)?.who, room.name);
  assert.equal(read(64, room, { warning }), null);
  assert.equal(read(65), null);
  const other = visit(4, 'Sterilizer');
  const recovered = { recovered: true, exit: { ...quiet.exit, phase: 'ready' as const } };
  assert.equal(other.read(60, other.room, recovered), null);
  assert.equal(other.read(61, other.room, recovered)?.who, other.room.name);
  const opened = { ...recovered, opened: true };
  assert.match(other.read(62, other.room, opened)!.text, /belt/);
  assert.equal(other.read(69, other.room, opened), null);
});

test('a detour can stand alone and stays quiet while aiming, taking fire or hearing an order', () => {
  const { log, shift, room } = visit(46, 'Scrub room');
  assert.ok(!shift.rooms.some((r) => r.name === workplaces[shift.site]));
  const at = (t: number) => ({ t, p: room, expedition: { ...quiet, t }, dead: false });
  assert.equal(log.read(shift, at(60)), null);
  assert.equal(log.read(shift, { ...at(61), aim: 1 }), null);
  assert.equal(log.read(shift, { ...at(62), hurt: 0.8 }), null);
  assert.equal(log.read(shift, { ...at(63), note: { who: 'Dispatch', text: 'Wait.', born: 63, end: 64 } }), null);
  assert.equal(log.read(shift, at(64))?.who, room.name);
});
