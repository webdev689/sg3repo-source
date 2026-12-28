import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { FieldG } from '../render/g.ts';
import { deck, planExpedition } from './expeditionPlan.ts';
import { furniture } from './interiors.ts';
import { searchPoint } from './searchPlaces.ts';
import { drawShift } from './shiftArt.ts';
import { shiftStores } from './shiftStorage.ts';
import { movingFittings } from './shiftFittings.ts';

const gradient = () => ({ addColorStop() {} });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    fillRect() {},
    drawImage() {},
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  });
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

test('each storage body is drawn once in the room cache with the mission runner facing its search point', () => {
  const types = new Set<string>(),
    sites = new Set<string>();
  let above = false;
  for (let seed = 1; seed <= 18; seed++) {
    const plan = planExpedition(seed, seed % 5);
    for (const { room, part, find } of shiftStores(plan)) {
      if (!part) continue;
      const { x, y, z, w, d, h, yaw, storage } = part;
      assert.ok(storage);
      types.add(storage);
      sites.add(plan.site);
      assert.deepEqual([w, h], furniture[storage]);
      const floor = y - h / 2;
      assert.ok(Math.abs(find.y! - floor) < 0.001);
      if (floor > deck + 1) above = true;
      const front = searchPoint(x, z, yaw);
      assert.deepEqual(front, { x: find.x, z: find.z });
      let drawing = false,
        bodies = 0,
        runners = 0;
      const close = (a: number, b: number) => Math.abs(a - b) < 1e-4;
      const g: Pick<FieldG, 'cam' | 'cache' | 'rod' | 'tri' | 'tile' | 'box' | 'quad' | 'glow' | 'light'> = {
        cam: { ...front, y: floor + 1.62, yaw: -yaw, pitch: -0.2 },
        cache(key, draw) {
          if (key !== 'shift/room/' + room.id) return;
          drawing = true;
          draw();
          drawing = false;
        },
        tri() {},
        rod() {},
        tile() {},
        quad() {},
        glow() {},
        light() {},
        box(u, v, at, width, height, depth, _paint, angle = 0) {
          if (!drawing) return;
          // The desk's slab spans the full solid. Only a back plate spans a metal case.
          const desk = storage === 'desk';
          const body = desk ? height === 0.1 && close(v, floor + h) : height === h && close(v, y);
          const inset = desk ? 0 : (0.06 - d) / 2;
          if (!desk && body && width === w) assert.equal(depth, 0.06, 'opaque block filling the shelves');
          if (
            body &&
            width === w &&
            depth === (desk ? d : 0.06) &&
            close(u, x + inset * Math.sin(yaw)) &&
            close(at, z + inset * Math.cos(yaw))
          ) {
            assert.ok(close(Math.cos(angle - yaw), 1));
            bodies++;
          }
          if (height === 0.023 && depth === 1.5 && close(v, floor + 0.019)) {
            const face = d / 2 + 0.796;
            if (close(u, x + face * Math.sin(yaw)) && close(at, z + face * Math.cos(yaw))) runners++;
          }
        },
      };
      drawShift(g as FieldG, g.cam, plan, idle, true);
      assert.equal(bodies, 1, part.id);
      assert.equal(runners, 1, part.id);
    }
  }
  assert.deepEqual(types, new Set(Object.keys(furniture)));
  assert.equal(sites.size, 3);
  assert.ok(above);
});

test('live fronts follow only the targeted hold and retain a distinct empty pose', () => {
  const plan = planExpedition(3, 0);
  const seen = new Set<string>();
  for (const { room, find, part } of shiftStores(plan)) {
    if (!part?.storage) continue;
    seen.add(part.storage);
    const sample = (fraction: number, searched = false, empty = false, steady = false, seals = 3, target = true) => {
      const shape: number[][] = [];
      const frame = {
        cache(_key: string, draw: () => void) {
          draw();
        },
        box: (x: number, y: number, z: number, w: number, h: number, d: number, _ink: unknown, yaw = 0) =>
          shape.push([x, y, z, w, h, d, yaw]),
        rod() {},
        tri() {},
        quad() {},
      };
      const state: ExpeditionState = {
        ...idle,
        finds: [{ ...find, target, taken: empty ? 4 : null, searched, seals }],
        use: { does: 'take', held: fraction * 0.4, seconds: 0.4 },
      };
      movingFittings(frame as unknown as FieldG, room, plan, state, steady);
      assert.ok(shape.length > 0 && shape.flat().every(Number.isFinite));
      return shape;
    };
    const shut = sample(0);
    const moving = sample(0.58);
    const full = sample(1);
    assert.notDeepEqual(shut, moving);
    assert.notDeepEqual(full, moving);
    assert.deepEqual(shut, sample(0.58, false, false, true));
    assert.deepEqual(shut, sample(0.58, false, false, false, 3, false));
    assert.notDeepEqual(sample(0, true), shut);
    assert.notDeepEqual(sample(0, false, true), full);
    if (part.storage === 'safe') {
      assert.deepEqual(sample(1, false, false, false, 1), shut);
      assert.deepEqual(sample(1, false, false, false, 2), shut);
    }
    const panel = (rows: number[][]) =>
      rows.find(
        (row) => row[3] === (part.storage === 'safe' ? part.w - 0.2 : part.storage === 'desk' ? 0.71 : part.w * 0.45),
      )!;
    if (part.storage === 'desk') {
      assert.ok(
        Math.abs(Math.hypot(panel(full)[0]! - panel(shut)[0]!, panel(full)[2]! - panel(shut)[2]!) - 0.48) < 1e-5,
      );
    } else {
      // The stock stays behind the door, even when a wheel is turning but
      // the vault is still closed. Opening the front must not spawn parcels.
      for (const rows of [shut, sample(0.22), moving, full]) {
        const bundle = rows.find((row) => row[3] === (part.storage === 'safe' ? 0.37 : 0.188));
        assert.ok(bundle);
        const depth = (bundle[0]! - part.x) * Math.sin(part.yaw) + (bundle[2]! - part.z) * Math.cos(part.yaw);
        assert.ok(Math.abs(depth) + bundle[5]! / 2 < part.d / 2 - 0.08);
      }
      // The width of a hinged door is constant, its yaw turns in the mirrored site frame.
      assert.ok(Math.abs(panel(full)[6]! - panel(shut)[6]!) > 1);
    }
  }
  assert.equal(seen.size, 4);
});
