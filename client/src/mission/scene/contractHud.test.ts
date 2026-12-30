import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { directions } from '../operations/expeditionPath.ts';
import { planExpedition } from '../operations/expeditionPlan.ts';
import { ShiftLog } from '../operations/expeditionLog.ts';
import { contractOf } from '../operations/shiftContract.ts';
import { setFrame, type Frame } from './frame.ts';
import { screenOf } from './screen.ts';
import { listed, missionHint, missionPins, missionTasks, tracking } from './missionHud.ts';

const screen = screenOf({ width: 1480, height: 828, ratio: 2, safe: [4, 30, 17, 42] });
const shift = planExpedition(115, 0);
const path = directions(shift);
const job = {
  kind: 5,
  phase: 4,
  completed: true,
  objective: shift.exit,
  action: 0,
  alternative: 0,
  offered: 0,
  progress: 0,
  mask: 7,
  survivor: true,
  power: 0,
  clock: 0,
  flood: 0,
  loss: 0,
  depth: 0,
};
const done: ExpeditionState = {
  t: 120,
  powered: true,
  recovered: true,
  shortcut: false,
  opened: false,
  finds: [],
  charge: null,
  use: null,
  warning: null,
  outcome: null,
  contract: job,
  exit: { ...shift.exit, phase: 'ready', clock: 0, span: 0, radius: 6 },
};
function field(expedition: ExpeditionState, p = shift.release) {
  const run = { p, expedition };
  const route = (a: typeof p, b: typeof p) => path(a, b, expedition);
  setFrame({ screen, run, field: { shift, route } } as unknown as Frame);
  return run;
}

test('a contract runner can finish opening freight after another soldier calls the transmat', () => {
  for (const phase of ['ready', 'arriving', 'closing'] as const) {
    const run = field({
      ...done,
      exit: { ...done.exit, phase, clock: 8, span: 12 },
      contract: { ...job, offered: 33 },
      use: { does: 'site', held: 0.5, seconds: 2 },
    });
    const orders = missionTasks(run, 'E');
    assert.equal(orders[1][0]!.title, 'Freight door');
    assert.equal(missionPins(run)[0]!.distance, 0);
    const prompt = missionHint(run, 'E');
    assert.match(prompt![0], /Open freight door/);
    assert.equal(prompt![1]?.progress, 0.25);
    if (phase !== 'ready') assert.match(orders[3], /8 S/);
    const after = field({ ...run.expedition, shortcut: true, use: null });
    assert.equal(missionTasks(after, 'E')[1][0]!.title, phase === 'ready' ? 'Entry pad' : 'Transmat');
    assert.ok(missionPins(after)[0]!.distance > 0);
    if (phase === 'closing') assert.match(missionHint(after, 'E')![0], /inside the ring/);
  }
});

test('an air leak only directs the crew to valves while they can still be closed', () => {
  for (const phase of ['ready', 'arriving', 'closing'] as const) {
    const run = field(
      {
        ...done,
        shortcut: true,
        contract: { ...job, kind: 4, loss: 14 },
        exit: { ...done.exit, phase, clock: 8, span: 12 },
      },
      shift.exit,
    );
    const hint = missionHint(run, 'E');
    if (phase === 'ready') assert.match(hint![0], /air valves/);
    else assert.equal(hint, undefined);
  }
});

test('the watch names a breach, a closing intake and a pinned case during contract recovery', () => {
  const warning = { ...shift.box, clock: 2, guardian: 'tyrant' as const, guard: 'mate' as const };
  const danger = field({ ...done, warning }, shift.box);
  const orders = missionTasks(danger, 'E');
  assert.equal(orders[0], 'TYRANT');
  assert.match(orders[2], /Cover your squadmate/);
  const incident = { job: 0 as const, isolated: false, intake: true, spent: false, age: 7 };
  const alert = field({ ...done, incident }, shift.box);
  assert.match(missionTasks(alert, 'E')[3], /5 S/);
  const weapon = { ...shift.box, x: shift.box.x + 4, kind: 'weapon' as const, count: 1, taken: null };
  const sealed = { ...incident, age: 15, spent: true, intake: false };
  const caseRun = field({ ...done, incident: sealed, shortcut: true, opened: true, finds: [weapon] }, shift.box);
  assert.match(missionHint(caseRun, 'E')![0], /weapon case/);
  const selected = listed(caseRun, -1, true)!;
  assert.equal(missionTasks(caseRun, 'E', selected)[1][0]!.title, 'Weapon case');
  assert.match(missionTasks(caseRun, 'E', selected)[3], /Inspect the weapon/);
  assert.equal(tracking({ expedition: { ...caseRun.expedition, finds: [] } }, selected), undefined);
});

test('prepowered sites still play dispatch and file one document when work starts, including after a late join', () => {
  for (const seed of [115, 120]) {
    const plan = planExpedition(seed, 0);
    const log = new ShiftLog();
    function read(t: number, phase: number, powered = true) {
      const expedition = {
        ...done,
        t,
        powered,
        recovered: false,
        exit: { ...done.exit, phase: 'locked' as const },
        contract: { ...job, kind: contractOf(seed), phase, completed: false, action: seed === 115 ? 16 : 23 },
      };
      return log.read(plan, { t, dead: false, expedition });
    }
    assert.equal(read(0, 0, false), null);
    assert.equal(read(0.1, 0), null);
    assert.equal(log.drain(), null);
    assert.equal(read(1.5, 0)?.who, 'Dispatch');
    read(6, 0);
    read(11, 1);
    assert.equal(log.drain()?.kind, 'document');
    read(12, 2);
    assert.equal(log.drain(), null);
    log.clear();
    assert.equal(read(60, 1), null);
    assert.equal(log.drain(), null);
    log.clear();
    assert.equal(read(60, 0), null);
    read(61, 1);
    assert.equal(log.drain()?.kind, 'document');
  }
});
