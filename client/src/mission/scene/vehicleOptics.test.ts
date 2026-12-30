import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RoamState, VehicleState } from '../../rules/vehicles.ts';
import type { Mount } from '../mount.ts';
import { falling } from '../vehicles/rounds.ts';
import { drawCalled } from './calledVehicles.ts';
import { type Frame, setFrame } from './frame.ts';
import { edges, REF_SCREEN } from './screen.ts';
import { instrumentReadings, vehicleOptics } from './vehicleOptics.ts';
import { caseOf, clearsBrow, opticsReady, warmOptics } from './vehicleOpticsCase.ts';

const sight: Mount = {
  id: 0,
  boom: [0, 0, 0, 0],
  close: 0,
  marked: null,
  target: [0, 0, -60],
  tilt: [-0.52, 0.8],
};
const car = (frame: VehicleState['frame']) => falling({ frame, side: null }, [0, 0, 0], 0, 0);

test('the dial follows actual traverse through north and reports true elevation', () => {
  const base = car('panther');
  const one = Math.PI / 180;
  const shot = { ...base, yaw: 358 * one, turret: { ...base.turret, yaw: 3 * one, pitch: -6 * one, fired: 1 } };
  const reading = instrumentReadings(shot, sight, 1.03, false);
  assert.equal(reading.azimuth, 5);
  assert.equal(reading.elevation, -6);
  assert.equal(reading.serial, 'TWIN');
  assert.ok(reading.flash > 0);
  assert.equal(instrumentReadings(shot, sight, 1.03, true).flash, 0);
  assert.equal(instrumentReadings(shot, sight, 0.99, false).flash, 0);
  assert.equal(instrumentReadings(shot, sight, 1.5, false).flash, 0);
});

test('each turret has its own feed and an empty magazine overrides overheat or loading', () => {
  const base = car('meerkat');
  const read = (arms: RoamState['arms'], locked = false, left = 1) => {
    const tank = { ...base, roam: { arms } as RoamState, turret: { ...base.turret, wait: 0.7, locked } };
    return instrumentReadings(tank, { ...sight, rounds: [left, 30] }, 5, true);
  };
  assert.equal(read('cannon').telltale, 'LOAD');
  assert.equal(read('cannon', false, 0).telltale, 'OUT');
  assert.equal(read('auto').serial, 'AUTO');
  assert.equal(read('auto').telltale, undefined);
  assert.equal(read('auto', true).telltale, 'HOT');
  assert.equal(read('auto', true, 0).telltale, 'OUT');
  assert.equal(read('launcher').serial, 'GL');
  assert.equal(instrumentReadings(car('mastiff'), sight, 0, false).serial, 'MG');
});

test('the corner pieces leave the sight clear and stay cached across magnification and resize', () => {
  let made = 0;
  const noop = () => undefined;
  class Piece {
    width: number;
    height: number;
    constructor(w: number, h: number) {
      made++;
      this.width = w;
      this.height = h;
      assert.ok(w <= 380 && h <= 216);
    }
    readonly getContext = () => ({ fillRect: noop, createPattern: noop });
  }
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  Object.defineProperty(globalThis, 'OffscreenCanvas', { value: Piece, configurable: true });
  try {
    for (const frame of ['mastiff', 'meerkat', 'panther'] as const) {
      const base = car(frame);
      const ride = frame === 'mastiff' ? { ...base, roam: { contact: 1 } as RoamState } : base;
      const before = made;
      if (frame === 'mastiff') {
        // A full approach takes one single sprite per frame, plus one shared tile for the entire fleet.
        for (let i = 0; i < 7; i++) {
          assert.equal(opticsReady(frame), false);
          warmOptics(frame);
          assert.equal(made, i + 2);
        }
        assert.ok(opticsReady(frame));
      } else if (frame === 'meerkat') {
        // A Conquest tank belongs to a field crew and has no called-vehicle seat record.
        const approach = (x: number) => {
          const conquest = { armour: { crews: [{ id: base.id, side: 'ours' }], falls: [] } };
          const run = { p: { x, z: 0 }, t: 1, vehicles: [base], conquest };
          setFrame({ run, prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
          drawCalled();
        };
        approach(90);
        assert.equal(made, before);
        approach(6);
        assert.equal(made - before, 1);
        assert.equal(opticsReady(frame), false);
      }
      for (const [w, h] of [
        [768, 432],
        [932, 432],
        [768, 576],
        [1280, 432],
      ] as const) {
        const labels: string[] = [];
        let lastBaseline = 0;
        let indicator = 0;
        const images: Piece[] = [];
        const stack: [number, number, number][] = [];
        let dx = 0,
          dy = 0,
          sign = 1;
        const pen = {
          save: () => stack.push([dx, dy, sign]),
          restore: () => {
            [dx, dy, sign] = stack.pop()!;
          },
          scale: (x: number) => {
            sign *= x;
          },
          translate: (x: number, y: number) => {
            dx += x * sign;
            dy += y;
          },
          fillRect: (x: number, _y: number, width: number, height: number) => {
            if (width === 4 && height === 30) indicator = dx + sign * x;
          },
          fillText: (label: string, _x: number, y: number) => {
            labels.push(label);
            lastBaseline = dy + y;
          },
          drawImage: (image: Piece, x: number, y: number, width = image.width, height = image.height) => {
            images.push(image);
            const left = dx + x * sign,
              right = left + width * sign;
            assert.ok(
              Math.max(left, right) < w / 2 - 72 ||
                Math.min(left, right) > w / 2 + 72 ||
                dy + y + height < h / 2 - 50 ||
                dy + y > h / 2 + 50,
            );
          },
        } as unknown as OffscreenCanvasRenderingContext2D;
        vehicleOptics(pen, { w, h }, ride, sight, 0, false);
        assert.equal(stack.length, 0);
        assert.ok(opticsReady(frame));
        warmOptics(frame);
        assert.ok(labels.includes('AZ') && labels.includes('EL'));
        assert.ok(images.length > 6 && images.every((image) => image.width <= 188));
        assert.ok(caseOf(frame).console.height <= 28);
        assert.deepEqual(labels, ['AZ', 'EL', '0°', '0°']);
        const count = made;
        labels.length = 0;
        vehicleOptics(pen, { w, h }, ride, { ...sight, close: 1 }, 1, false);
        assert.equal(labels.length, 0);
        // The display sits clear of the home gesture area, then fades as one unit before it clips.
        const phone = edges({ width: w, height: h, safe: [0, 35, 21, 44] });
        for (const side of [1, 3] as const) {
          const struck = { ...ride, roam: { shows: 1, side } as RoamState };
          for (const close of [0, 0.18, 0.4, 1]) {
            labels.length = 0;
            vehicleOptics(pen, phone, struck, { ...sight, close }, 1, false);
            assert.equal(indicator, side === 1 ? w - 37 : 46);
            assert.equal(labels.length, close < 0.4 ? 4 : 0);
            if (labels.length) assert.ok(lastBaseline < h - 21);
          }
        }
        assert.equal(made, count);
        assert.equal(stack.length, 0);
      }
      assert.equal(made - before, frame === 'mastiff' ? 8 : 7);
    }
  } finally {
    if (saved) Object.defineProperty(globalThis, 'OffscreenCanvas', saved);
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  }
});

test('the Mastiff reads the equipped feed and the siege gun cycles independently of the tank', () => {
  const base = car('mastiff');
  for (const [arms, serial, seconds] of [
    ['machine', 'MG', 0],
    ['repeater', 'AC', 0],
    ['siege', 'SIEGE', 2.4],
    ['salvo', 'GL', 0],
    ['cannon', 'GUN', 2.1],
  ] as const) {
    const gun = { ...base, roam: { arms } as RoamState, turret: { ...base.turret, wait: seconds / 2, heat: 0.25 } };
    const reading = instrumentReadings(gun, sight, 4, false);
    assert.equal(reading.serial, serial);
    assert.equal(reading.telltale, seconds ? 'LOAD' : undefined);
    assert.equal(reading.feed, seconds ? 0.5 : 0.75);
    assert.equal(instrumentReadings(gun, { ...sight, rounds: [0, 20] }, 4, false).feed, 0);
  }
});

test('a captured or wrecked vehicle retains its fitting when the crew packet is gone', () => {
  for (const [frame, arms, expected] of [
    ['meerkat', 'launcher', 'GL'],
    ['meerkat', 'auto', 'AUTO'],
    ['mastiff', 'siege', 'SIEGE'],
    ['mastiff', 'repeater', 'AC'],
    ['mastiff', 'salvo', 'GL'],
    ['panther', 'rack', 'RACK'],
  ] as const) {
    const hull = { ...car(frame), arms };
    assert.equal(instrumentReadings(hull, sight, 0, true).serial, expected);
  }
});

test('a round under the sloped visor lip uses a cue until zoom clears the glass', () => {
  for (const x of [43, 725]) {
    for (const frame of ['mastiff', 'meerkat'] as const) {
      assert.ok(!clearsBrow(frame, x, 50, 768, 0));
      assert.ok(clearsBrow(frame, x, 50, 768, 1));
    }
    assert.ok(clearsBrow('panther', x, 50, 768, 0));
  }
});
