import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G } from '../render/g.ts';
import { gateDepth, gateHeight, opening, planExpedition, type Door } from './expeditionPlan.ts';
import { alarm, amber, deck, enamel, ice, pair } from './shiftKit.ts';
import { doors, work } from './shiftWorks.ts';
import { contractReader } from './shiftContract.ts';
import { shutter } from './shiftDoors.ts';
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
const words = { relay: 'ISOLATION', roll: 'CREW ROLL', release: 'FREIGHT DOOR' };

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
      const status = { ...state, t };
      doors(g as G, plan, status, 'seed4', steady, shutter(plan, status, steady));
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

test('only a witnessed intake trip runs the closing stroke, with the emergency markings on both faces', () => {
  const waiting = {
    ...states.relay,
    incident: { job: 0 as const, spent: false, age: 11.9, intake: true, isolated: false },
  };
  const spent = { ...waiting, incident: { ...waiting.incident, spent: true, age: 12, intake: false } };
  const { at, halves, lamps } = testLock('relay');
  const closed = [-opening / 2, opening / 2];
  assert.deepEqual(at(11.9, waiting), []);
  assert.equal(lamps.filter((col) => col === alarm).length, 4);
  const start = at(12, spent);
  assert.ok(start[2]! > opening / 2);
  assert.deepEqual(halves, [0, 0, 0.5, 0.5]);
  const middle = at(12.21, spent);
  assert.ok(Math.abs(middle[2]! - start[2]! / 2) < 1e-6);
  assert.deepEqual(at(12.21, spent), middle);
  assert.deepEqual(at(12.45, spent), closed);
  assert.deepEqual(testLock('relay').at(12.1, spent), closed);
  at(18, waiting);
  assert.deepEqual(at(18.1, spent, 6, 0, true), closed);
  at(20, waiting);
  assert.deepEqual(at(19.9, spent), closed);
  at(22, waiting);
  assert.deepEqual(at(23, spent), closed);
});

test('both readers revise their face and floor for a copied roll without changing the freight lock', () => {
  const plan = planExpedition(4, 1);
  const incident = { job: 3 as const, spent: false, intake: true, isolated: false };
  const send = { ...states.relay, recovered: true, incident };
  const reader = enamel('SEND ROLL', amber);
  for (const role of ['relay', 'release']) {
    const room = plan.rooms.find((r) => r.role === role)!;
    let last = '',
      count = 0;
    const shot: Pick<G, 'cam' | 'box' | 'quad' | 'rod' | 'glow' | 'tile' | 'cache'> = {
      cam: { x: room.x + 5, y: deck + 1.6, z: room.z, yaw: 0, pitch: 0 },
      box() {},
      quad() {},
      rod() {},
      glow() {},
      tile(image) {
        if (image === reader) count++;
      },
      cache(_key, draw, revision) {
        if (last !== revision) {
          last = revision!;
          draw();
        }
      },
    };
    const at = (state: ExpeditionState) => {
      count = 0;
      work(shot as G, room, state, 0, 'revision', plan.site);
      return count;
    };
    assert.equal(at({ ...send, recovered: false }), 0);
    assert.equal(at(send), 5);
    assert.equal(at(send), 1);
    assert.equal(at({ ...send, exit: { ...send.exit, phase: 'ready' } }), 0);
    assert.equal(send.shortcut, false);
  }
});

const freight = planExpedition(109, 1);
const winch = {
  kind: 1,
  phase: 0,
  completed: false,
  objective: freight.relay,
  action: 1,
  alternative: 0,
  offered: 0,
  progress: 0,
  mask: 0,
  survivor: false,
  power: 0,
  clock: 0,
  flood: 0,
  loss: 0,
  depth: 0,
};

test('Dead Freight revises its four readers and approach plate without changing the physical door', () => {
  const room = freight.rooms.find((r) => r.role === 'relay')!;
  const revisions: string[] = [];
  const signs: string[] = [];
  const plates = new Map([
    [enamel('WINCH', amber), 'winch'],
    [enamel('ARMORY POWER', amber), 'armory'],
    [enamel('SUPPLIED', ice), 'supplied'],
    [enamel('SEND ROLL', amber), 'send'],
    [enamel('RELAY', amber), 'relay'],
  ]);
  const g: Pick<G, 'cam' | 'box' | 'quad' | 'rod' | 'glow' | 'tile' | 'cache'> = {
    cam: { x: room.x + 5, y: deck + 1.6, z: room.z, yaw: 0, pitch: 0 },
    box() {},
    quad() {},
    rod() {},
    glow() {},
    tile(image) {
      for (const [face, key] of plates) if (face === image) signs.push(key);
    },
    cache(key, draw, revision) {
      assert.equal(key, 'shift/post/relay');
      if (revision === revisions.at(-1)) return;
      revisions.push(revision!);
      draw();
    },
  };
  const at = (s: ExpeditionState) => {
    signs.length = 0;
    work(g as G, room, s, s.t, 'one', freight.site);
    return [...signs];
  };
  const live = { ...idle, contract: winch };
  const advanced = { ...winch, phase: 1, action: 2, objective: freight.roll };
  assert.deepEqual(at(live), Array(5).fill('winch'));
  assert.deepEqual(at({ ...live, t: 0.4 }), ['winch']);
  assert.deepEqual(at({ ...live, powered: true, contract: advanced }), Array(5).fill('armory'));
  assert.deepEqual(at({ ...live, powered: true, contract: { ...advanced, power: 1 } }), Array(4).fill('supplied'));
  assert.deepEqual(at(live), Array(5).fill('winch'));
  assert.equal(revisions.length, 4);
  assert.deepEqual(at(idle), Array(5).fill('relay'));
});

test('every contract plate follows the current action even when its circuit is already live', () => {
  const panel = { ...freight.rooms[1]!, role: 'panel' };
  const incident = { job: 3 as const, panel, intake: true, isolated: false, spent: false };
  const state = { ...idle, incident, powered: true, recovered: true, shortcut: true };
  const stations = { relay: freight.relay, panel, roll: freight.roll, release: freight.release, box: freight.box };
  for (const [kind, action, role, label] of [
    [1, 1, 'relay', 'WINCH'],
    [1, 2, 'roll', 'CARRIAGE'],
    [1, 3, 'roll', 'ESCORT'],
    [1, 4, 'release', 'SECURE LOAD'],
    [2, 5, 'relay', 'TO REGISTER'],
    [2, 6, 'panel', 'TO FREIGHT'],
    [2, 7, 'release', 'PUMPS'],
    [2, 8, 'box', 'SEAL SUMP'],
    [3, 9, 'panel', 'SOUND CAVE'],
    [3, 10, 'roll', 'CUT ROOTS'],
    [3, 11, 'box', 'CORE SAMPLE'],
    [4, 12, 'relay', 'ARMORY POWER'],
    [4, 13, 'panel', 'PAD POWER'],
    [4, 14, 'release', 'SEAL HULL'],
    [4, 15, 'roll', 'AIR SUPPLY'],
    [5, 16, 'relay', 'RELAY AERIAL'],
    [5, 17, 'panel', 'FIELD AERIAL'],
    [5, 18, 'roll', 'ROOF AERIAL'],
    [5, 19, 'box', 'FIND SOURCE'],
    [6, 20, 'relay', 'PATROL LOG'],
    [6, 21, 'release', 'FIELD TAG'],
    [6, 22, 'box', 'MATCH NAMES'],
    [7, 23, 'roll', 'BURN NEST'],
    [7, 24, 'release', 'FLUSH DUCT'],
    [7, 25, 'panel', 'SEAL VENT'],
    [7, 26, 'relay', 'QUARANTINE'],
    [8, 27, 'relay', 'SHAFT LOCK'],
    [8, 28, 'roll', 'SAMPLE'],
    [8, 29, 'release', 'GO DEEPER'],
    [8, 30, 'box', 'DRILL HEAD'],
  ] as const) {
    const room = { ...stations[role], role };
    const target = action === 3 ? { ...room, x: room.x + 3.2 } : room;
    const optional = action === 29 || action === 30;
    const job = { ...winch, kind, action, objective: target };
    const contract = optional
      ? { ...job, completed: true, objective: freight.exit, action: 0, alternative: action, other: target }
      : job;
    assert.deepEqual(contractReader({ ...state, contract }, room), { label, status: 'active' });
  }
  const roll = { ...freight.roll, role: 'roll' };
  const aerials = { ...winch, kind: 5, action: 16, alternative: 17, other: panel };
  assert.equal(contractReader({ ...state, contract: aerials }, roll)?.label, 'ROOF AERIAL');
  const vents = { ...winch, kind: 7, action: 23, objective: roll, alternative: 24, other: freight.release };
  assert.equal(contractReader({ ...state, contract: vents }, panel)?.label, 'SEAL VENT');
  const rescue = { ...winch, kind: 6, phase: 1, action: 21, objective: freight.release, rescue: roll };
  assert.equal(contractReader({ ...state, contract: rescue }, roll)?.label, 'SURVIVOR');
  assert.equal(
    contractReader({ ...state, contract: { ...rescue, loss: 8 } }, { ...freight.relay, role: 'relay' })?.label,
    'AIR VALVES',
  );
});
