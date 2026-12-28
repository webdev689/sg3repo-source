import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { ShiftLog } from './expeditionLog.ts';
import { planExpedition } from './expeditionPlan.ts';
import { shiftStores } from './shiftStorage.ts';
import { papers } from './shiftPapers.ts';
import { contractOf } from './shiftContract.ts';

const grid = { width: 2, height: 2, items: [] };
const cargo = { pad: 0, revision: 1, opened: 1, pack: grid, index: 0, source: grid };
const quiet: ExpeditionState = {
  t: 60,
  powered: true,
  recovered: true,
  opened: false,
  shortcut: false,
  use: null,
  warning: null,
  outcome: null,
  charge: null,
  finds: [],
  exit: { x: 0, z: 0, phase: 'ready', clock: 0, span: 0, radius: 6 },
};

test('the first 54 new surveys carry all 90 papers, independent of filing order or difficulty', () => {
  const saved = new Map<string, string>();
  for (let seed = 109; seed <= 162; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const stack = papers(plan);
    assert.equal(!!stack, !!contractOf(seed));
    assert.deepEqual(papers(planExpedition(seed + 54, 4 - (seed % 5))), stack);
    const log = new ShiftLog();
    for (const [i, kind] of (['locker', 'desk'] as const).entries()) {
      const store = shiftStores(plan).find((s) => s.find.container === kind)!;
      assert.ok(store);
      const finds = [{ ...store.find, searched: true, taken: null }];
      const t = 60 + i * 7;
      const run = { t, dead: false, expedition: { ...quiet, finds, cargo, t } };
      log.read(plan, { ...run, expedition: { ...quiet, finds, t } });
      assert.equal(log.drain(), null);
      log.read(plan, run, true);
      assert.equal(log.inspection, undefined);
      assert.equal(log.drain(), null);
      log.read(plan, { ...run, paused: true });
      assert.equal(log.drain(), null);
      const note = log.read(plan, run);
      const found = log.drain();
      if (!stack) {
        assert.equal(found, null);
        continue;
      }
      assert.ok(found);
      assert.equal(found.kind, kind);
      assert.equal(found.room, store.room.name);
      assert.equal(found.text, note?.text);
      assert.equal(note?.channel, undefined);
      assert.deepEqual(log.inspection, [found.who, found.text]);
      assert.equal(saved.has(found.id), false);
      saved.set(found.id, found.text);
      log.read(plan, run);
      assert.equal(log.drain(), null);
    }
    log.clear();
    assert.equal(log.inspection, undefined);
  }
  assert.equal(saved.size, 90);
  assert.equal(new Set(saved.values()).size, 90);
  assert.equal(papers(planExpedition(108, 2)), undefined);
  assert.match(saved.get('desk/1/wreck/a')!, /Ren, age seven/);
  assert.match(saved.get('locker/2/wreck/a')!, /blue mitten/);
  assert.match(saved.get('desk/1/derelict/a')!, /year 8/);
  assert.match(saved.get('desk/1/wreck/b')!, /year 38/);
});

test('a soldier can see a paper over the open pack while the radio finishes', () => {
  const plan = planExpedition(109, 0),
    log = new ShiftLog();
  const store = shiftStores(plan).find((s) => s.find.container === 'desk')!;
  const finds = [{ ...store.find, taken: null, searched: true }];
  const read = (t: number, changed: Partial<ExpeditionState> = {}) =>
    log.read(plan, { t, dead: false, expedition: { ...quiet, finds, opened: true, t, ...changed } });
  read(60, { opened: false });
  assert.equal(read(61, { cargo })?.channel, 'recording');
  assert.equal(log.inspection?.[0], 'Boarding pass');
  assert.equal(log.drain()?.kind, 'recording');
  read(62);
  assert.equal(log.inspection, undefined);
  assert.equal(read(67)?.who, 'Boarding pass');
  assert.equal(log.drain()?.kind, 'desk');
});

test('clearing a route or calling the pad retires a stale switch order', () => {
  const plan = planExpedition(118, 1);
  for (const called of [false, true]) {
    const log = new ShiftLog();
    const line = { seconds: 17, strength: 1, cleared: false, linked: false, full: false };
    const read = (t: number, changed: Partial<ExpeditionState> = {}) =>
      log.read(plan, { t, dead: false, expedition: { ...quiet, t, ...changed } });
    read(60);
    assert.match(read(61, { returnLine: line })!.text, /Cut the growth/);
    const end = called
      ? { exit: { ...quiet.exit, phase: 'arriving' as const }, returnLine: line }
      : { returnLine: { ...line, cleared: true }, shortcut: true };
    assert.doesNotMatch(read(62, end)?.text ?? '', /Cut the growth/);
  }
});
