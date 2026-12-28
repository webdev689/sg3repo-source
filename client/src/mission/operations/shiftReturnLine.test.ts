import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { insideLanding } from './shiftLimits.ts';
import { elevation } from './shiftStrata.ts';
import { ShiftLog } from './expeditionLog.ts';
import { planExpedition } from './expeditionPlan.ts';
import { manifest } from './shiftManifest.ts';
import { busStop, failureLevel, front, hazardMessage } from './shiftReturnLine.ts';
import { shiftStores } from './shiftStorage.ts';

const line = { seconds: 17, strength: 1, cleared: false, linked: false, full: false };
const quiet: ExpeditionState = {
  t: 60,
  powered: true,
  recovered: true,
  opened: false,
  shortcut: true,
  use: null,
  warning: null,
  outcome: null,
  charge: null,
  finds: [],
  exit: { x: 0, z: 0, phase: 'ready', clock: 0, span: 0, radius: 6 },
};
test('each vault paper reaches the right room on the first visible inspection only', () => {
  const ids = new Set<string>(),
    text = new Set<string>();
  for (let seed = 1; seed <= 27; seed++) {
    const plan = planExpedition(seed, 1);
    const store = shiftStores(plan).find((s) => s.find.cache === 'vault');
    assert.ok(store);
    const log = new ShiftLog();
    const grid = { width: 2, height: 2, items: [] };
    const finds = [{ ...store.find, taken: null, searched: true, seals: 3 }];
    const cargo = { pad: 0, revision: 1, opened: 3, pack: grid, index: 0, source: grid };
    const run = { t: 60, dead: false, expedition: { ...quiet, finds, cargo } };
    log.read(plan, { ...run, expedition: { ...quiet, finds } });
    assert.equal(log.drain(), null);
    log.read(plan, run, true);
    assert.equal(log.drain(), null);
    const note = log.read(plan, run);
    const found = log.drain();
    assert.equal(found?.kind, 'manifest');
    assert.equal(note?.who, 'S-417');
    assert.equal(found?.room, store.room.name);
    assert.equal(found.text, manifest(plan)[1]);
    log.read(plan, run);
    assert.equal(log.drain(), null);
    ids.add(found.id);
    text.add(found.text);
  }
  assert.equal(ids.size, 27);
  assert.equal(text.size, 27);
});
test('the bus, dark intervals and clock warnings agree through a purge', () => {
  const plan = planExpedition(3, 1);
  const low = plan.rooms.find((r) => r.role === 'store') ?? plan.rooms.find((r) => r.role === 'gallery')!;
  assert.ok(low);
  for (const [i, loc] of [plan.roll, low, plan.release, plan.relay, plan.exit].entries()) {
    const room = plan.rooms.find((r) => r.x === loc.x && r.z === loc.z)!;
    assert.equal(busStop(plan, room, { ...line, low }), i);
  }
  assert.equal(front(line)?.at, 'freight');
  assert.equal(failureLevel({ ...quiet, returnLine: line }), 1);
  assert.equal(failureLevel({ ...quiet, returnLine: { ...line, seconds: 30 } }), 0);
  assert.equal(failureLevel({ ...quiet, returnLine: { ...line, strength: 0, cleared: true } }), 0);
  assert.match(hazardMessage({ ...quiet, returnLine: { ...line, seconds: 79 } }), /transmat in 3 s/);
  assert.match(hazardMessage({ ...quiet, returnLine: { ...line, cleared: true, linked: true } }), /Both/);
});

test('ordinary safes and incomplete seals cannot issue a crew receipt', () => {
  const plan = planExpedition(1, 0);
  const store = shiftStores(plan).find((s) => s.find.cache === 'vault')!;
  const grid = { width: 2, height: 2, items: [] };
  const cargo = { pad: 0, revision: 1, opened: 3, pack: grid, index: 0, source: grid };
  const safe = { ...store.find, taken: null, searched: true, seals: 3 };
  const { cache: unused, ...plain } = safe;
  assert.equal(unused, 'vault');
  const log = new ShiftLog();
  for (const found of [plain, { ...safe, seals: 1 }, { ...safe, searched: false }]) {
    const expedition = { ...quiet, finds: [found], cargo };
    assert.equal(log.read(plan, { t: 60, dead: false, expedition }), null);
    assert.equal(log.drain(), null);
  }
});

test('a paper interrupted by a reconnect remains readable once after the radio clears', () => {
  const plan = planExpedition(1, 0);
  const store = shiftStores(plan).find((s) => s.find.cache === 'vault')!;
  const grid = { width: 2, height: 2, items: [] };
  const cargo = { pad: 0, revision: 1, opened: 3, pack: grid, index: 0, source: grid };
  const finds = [{ ...store.find, taken: null, searched: true, seals: 3 }];
  const log = new ShiftLog();
  const read = (t: number, opened = true, paused = false, behind = false) =>
    log.read(
      plan,
      { t, dead: false, paused, expedition: { ...quiet, t, opened, finds, ...(opened && { cargo }) } },
      behind,
    );
  read(60, false);
  assert.equal(read(61)?.channel, 'recording');
  assert.equal(log.drain()?.kind, 'recording');
  read(62);
  read(80, true, true);
  assert.equal(log.drain(), null);
  read(81, true, false, true);
  assert.equal(log.drain(), null);
  assert.equal(read(82)?.who, 'S-417');
  assert.equal(log.drain()?.kind, 'manifest');
  read(100);
  assert.equal(log.drain(), null);
});

test('boarding uses the landing deck even on the descending cave and high wreck', () => {
  for (const seed of [1, 2, 3, 5, 7]) {
    const plan = planExpedition(seed, 4);
    const exit = { ...plan.exit, radius: 8 };
    const floor = 0.5 + elevation(plan, exit.z);
    const p = { x: exit.x + 8, z: exit.z };
    assert.ok(insideLanding(plan, p, exit));
    assert.ok(insideLanding(plan, { ...p, motion: { height: floor + 1.99 } }, exit));
    assert.ok(!insideLanding(plan, { ...p, motion: { height: floor + 2 } }, exit));
    assert.ok(!insideLanding(plan, { ...p, x: p.x + 0.01 }, exit));
  }
});

test('a missing outlet never advertises a hazard and a cut cancels the countdown', () => {
  const early = { ...line, seconds: 11 };
  assert.equal(front(early)?.at, 'freight');
  assert.equal(front({ ...early, low: { x: 2, z: 1 } })?.at, 'lower deck');
  assert.equal(front({ ...early, cleared: true }), undefined);
  assert.match(hazardMessage({ ...quiet, returnLine: { ...line, cleared: true } }), /receding/);
});
