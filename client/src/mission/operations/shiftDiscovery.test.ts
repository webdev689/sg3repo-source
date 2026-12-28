import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { deck, planExpedition } from './expeditionPlan.ts';
import { ShiftLog } from './expeditionLog.ts';
import { gallery, galleryEvidence, shaftTop } from './shiftGalleries.ts';
import { elevation } from './shiftStrata.ts';
import { traceSites } from './traceSites.ts';

const quiet: ExpeditionState = {
  t: 60,
  powered: false,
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

test('replaying a missed frame cannot spend a drawing before the soldier sees it', () => {
  for (let seed = 1; seed <= 9; seed++) {
    const plan = planExpedition(seed, 1);
    const log = new ShiftLog();
    const site = traceSites(plan).find((mark) => mark.type === 'trace')!;
    const here = {
      x: site.x + site.nx * 1.8,
      z: site.z + site.nz * 1.8,
      yaw: Math.atan2(-site.nx, site.nz),
      motion: { kind: 'ground' as const, height: site.floor },
    };
    const read = (t: number, behind: boolean) => {
      log.read(plan, { dead: false, t, p: here, expedition: { ...quiet, t } }, behind);
      return log.drain();
    };
    assert.equal(read(60, true), null);
    assert.equal(read(61, true), null);
    assert.equal(read(62, false)?.kind, 'trace');
    assert.equal(read(63, false), null);
  }
});

test('catching up mid-caption files one seen copy, catching up later files none', () => {
  const plan = planExpedition(21, 4);
  for (const resume of [13, 18]) {
    const log = new ShiftLog();
    const read = (t: number, behind = false) => {
      log.read(plan, { dead: false, t, expedition: { ...quiet, t, powered: t >= 12 } }, behind);
      return log.drain();
    };
    assert.equal(read(11), null);
    assert.equal(read(12, true), null);
    const found = read(resume);
    if (resume === 13) assert.equal(found?.kind, 'document');
    else assert.equal(found, null);
    assert.equal(read(resume + 1), null);
  }
});

test('upper letters can only be inspected from the open side of a locker', () => {
  for (let seed = 1; seed <= 36; seed++) {
    const plan = planExpedition(seed, 1);
    const room = plan.rooms.find((s) => s.form === 'court')!;
    const spot = galleryEvidence(room, plan);
    const { approach } = gallery(room, plan);
    const log = new ShiftLog();
    const yaw = approach > 0 ? 0 : Math.PI;
    const read = (t: number, distance = 1.25, bearing = yaw, pitch = 0) => {
      const p = {
        x: spot.x,
        z: spot.z + distance * approach,
        yaw: bearing,
        pitch,
        motion: { kind: 'ground' as const, height: deck + elevation(plan, room.z) + shaftTop },
      };
      log.read(plan, { p, t, dead: false, expedition: { ...quiet, t } });
      return log.drain();
    };
    assert.equal(read(60), null);
    assert.equal(read(61, -1.25, yaw + Math.PI), null);
    assert.equal(read(62, 1.25, yaw + Math.PI), null);
    assert.equal(read(63, 1.25, yaw, 1.1), null);
    assert.equal(read(64)?.kind, 'letter');
    assert.equal(read(65), null);
  }
});
