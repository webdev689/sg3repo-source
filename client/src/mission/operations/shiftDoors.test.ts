import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G } from '../render/g.ts';
import { gateDepth, gateHeight, opening, planExpedition, type Door } from './expeditionPlan.ts';
import { alarm, amber, deck, enamel, ice, pair } from './shiftKit.ts';
import { doors } from './shiftWorks.ts';
import { unsealed } from './expeditionPath.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ fillRect() {}, drawImage() {} });
} as unknown as typeof OffscreenCanvas;
const idle: ExpeditionState = {
  t: 0,
  powered: false,
  recovered: false,
  opened: false,
  shortcut: false,
  charge: null,
  warning: null,
  exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
  finds: [],
  use: null,
  outcome: null,
};
const states = {
  relay: { ...idle, powered: true },
  roll: { ...idle, recovered: true },
  release: { ...idle, shortcut: true },
};
const words = { relay: 'NO POWER', roll: 'CREW ROLL', release: 'FREIGHT DOOR' };

function testLock(kind: Door['kind']) {
  // Seed four contains both orientations. Capture the actual plates and split decal UVs.
  const plan = planExpedition(4, 1);
  const d = plan.doors.find((x) => x.kind === kind)!;
  const axis = d.acrossX ? 'x' : 'z',
    forward = d.acrossX ? 'z' : 'x';
  plan.doors = [d];
  const revisions: string[] = [];
  const plates: number[] = [];
  const halves: number[] = [];
  const lamps: (number | string)[] = [];
  const g: Pick<G, 'cam' | 'box' | 'rod' | 'tile' | 'cache' | 'glow'> = {
    cam: { x: d.x, z: d.z, y: deck + 1.6, yaw: 0, pitch: 0 },
    cache(name, draw, revision) {
      assert.equal(name, 'shift/lock/' + kind);
      if (revisions.at(-1) === revision) return;
      revisions.push(revision!);
      draw();
    },
    rod() {},
    glow(_x, _y, _z, _r, col) {
      lamps.push(col);
    },
    box(x, _y, z, w, h, depth) {
      if (h === gateHeight && depth === gateDepth) {
        const centre = (d.acrossX ? x : z) - d[axis];
        plates.push(centre - w / 2, centre + w / 2);
      }
    },
    tile(art, _a, _b, _c, _d, uv) {
      if (art !== enamel(words[kind], amber) && art !== enamel('<<<  >>>', ice)) return;
      assert.ok(uv);
      assert.equal(uv[2] - uv[0], 0.5);
      halves.push(uv[0]);
    },
  };
  return {
    d,
    revisions,
    lamps,
    halves,
    at(this: void, t: number, state = states[kind], normal = 6, side = 0, steady = false) {
      plates.length = halves.length = lamps.length = 0;
      g.cam[axis] = d[axis] + side;
      g.cam[forward] = d[forward] + normal;
      doors(g as G, plan, { ...state, t }, 'seed4', steady);
      return plates.slice().sort((a, b) => a - b);
    },
  };
}

test('all three pressure doors keep their two plates until both slide behind the jambs', () => {
  for (const kind of ['relay', 'roll', 'release'] as const) {
    const { d, at, halves, lamps, revisions } = testLock(kind);
    assert.deepEqual(at(0, idle), [-opening / 2, opening / 2]);
    assert.deepEqual(halves, [0, 0, 0.5, 0.5]);
    assert.deepEqual(lamps, [alarm, alarm]);
    for (const other of Object.values(states))
      if (!unsealed(d, other)) {
        assert.deepEqual(at(0.1, other), []);
        assert.deepEqual(lamps, [alarm, alarm]);
      }
    assert.deepEqual(at(0.2), [-opening / 2, 0, 0, opening / 2]);
    assert.deepEqual(lamps, [ice, ice]);
    let gap = 0;
    for (let i = 1; i <= 20; i++) {
      const t = 0.2 + i / 24;
      const pose = at(t);
      assert.deepEqual(halves, [0, 0, 0.5, 0.5]);
      assert.equal(pose.length, 4);
      assert.ok(pose[2]! > gap);
      assert.ok(Math.abs(pose[1]! + pose[2]!) < 1e-6);
      assert.ok(Math.abs(pose[1]! - pose[0]! - opening / 2) < 1e-6);
      assert.deepEqual(at(t), pose);
      gap = pose[2]!;
    }
    assert.ok(gap > opening / 2);
    assert.deepEqual(at(1.1), []);
    assert.equal(revisions.length, 2);
    assert.deepEqual(at(1.2, idle), [-opening / 2, opening / 2]);
  }
});

test('direct entry, a long frame gap, a rewind and steady mode show the accepted state immediately', () => {
  const { at } = testLock('relay');
  assert.deepEqual(at(3), []);
  at(3.1, idle);
  assert.deepEqual(at(8), []);
  at(8.01, idle);
  assert.equal(at(8.02).length, 4);
  assert.deepEqual(at(1), []);
  at(1.1, idle);
  assert.deepEqual(at(1.2, states.relay, 6, 0, true), []);
  assert.deepEqual(at(1.3), []);
});

test('a soldier waiting at either face has clearance immediately, without the doors reversing as they move away', () => {
  for (const kind of ['relay', 'release'] as const)
    for (const face of pair)
      for (const side of pair) {
        const { at } = testLock(kind);
        at(1, idle);
        const plates = at(1.02, states[kind], face * 0.7, side * 1.8);
        assert.ok(plates[2]! >= 2.35);
        assert.deepEqual(at(1.1, states[kind], -face * 4), plates);
        assert.deepEqual(at(2), []);
      }
});
