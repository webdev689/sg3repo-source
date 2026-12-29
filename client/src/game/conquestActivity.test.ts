import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { occupied } from '../../../shared/war/territory.ts';
import { chart } from './conquestJourneyForTests.ts';
import { transfers, transitFraction, weave, flotillas } from './conquestActivity.ts';
import { ChartPaint } from './conquestPaint.ts';
import { camera, geometry } from './conquestProjection.ts';
import { ChartFlight } from './conquestFlight.ts';
import { drawTable } from './conquestTable.ts';
import { plot } from './conquestHud.ts';
import { ChartSignals } from './conquestSignal.ts';
import type { XY, Bounds } from './conquestTypes.ts';

test('one pulse per actual change, without replay on reconnect or rollback', () => {
  const a = { war: warWith(), hour: HOUR_NOW, pledge: null };
  const b = { ...a, war: { ...a.war, held: occupied(a.war, 'nacre/east-pier', 'Lattice') } };
  assert.deepEqual(transfers(null, a, 1), []);
  const pulses = transfers(a, b, 1);
  assert.deepEqual(pulses, [{ world: 'nacre', ink: '#ff5f9a', time: 1 }]);
  assert.deepEqual(transfers(b, b, 2, pulses), pulses);
  assert.deepEqual(transfers(b, b, 4, pulses), []);
  assert.deepEqual(transfers(b, null, 2, pulses), []);
  assert.deepEqual(transfers(b, { ...a, war: { ...a.war, hour: HOUR_NOW - 1 } }, 2, pulses), []);
});

test('front hatching is split at both edges of a concave notch', () => {
  const { state } = chart();
  const paint = new ChartPaint({}, state.data);
  const cuts: number[][] = [];
  paint.line = (x, y, endX, endY) => {
    cuts.push([x, y, endX, endY]);
  };
  const outline: XY[] = [
    [0, 0],
    [90, 0],
    [90, 80],
    [60, 80],
    [60, 25],
    [30, 25],
    [30, 80],
    [0, 80],
  ];
  weave(paint, outline, '#ffeedd', 0.8, 10, 0.5);
  assert.ok(cuts.length >= 15);
  for (const [x, y, endX, endY] of cuts as [number, number, number, number][]) {
    for (let j = 0; j <= 20; j++) {
      const a = x + ((endX - x) * j) / 20,
        b = y + ((endY - y) * j) / 20;
      assert.ok(a >= 0 && a <= 90 && b >= 0 && b <= 80 && (a <= 30 || a >= 60 || b <= 25));
    }
  }
});

test('only an actual fleet in transit lights a lane and it never outruns a late report', () => {
  const { state } = chart();
  const paint = new ChartPaint({}, state.data);
  const marks: Bounds[] = [];
  const seen: number[] = [];
  paint.glow = (x) => {
    seen.push(x);
  };
  const spots = state.data.worlds.map((world, index) => ({
    world,
    x: index * 120,
    y: 90,
    mini: true,
    known: undefined,
    globe: 4,
  }));
  flotillas(paint, state, spots, () => undefined, marks);
  assert.deepEqual(marks, []);
  const war = warWith();
  assert.ok(war.fleets);
  const ship = { ...war.fleets.Crimson, at: 'nacre', route: ['tern'], until: HOUR_NOW + 1 };
  const fleets = { ...war.fleets, Crimson: ship };
  for (const hour of [HOUR_NOW, HOUR_NOW + 0.5, HOUR_NOW + 1]) {
    state.theater = { war: { ...war, fleets }, hour, pledge: null };
    flotillas(paint, state, spots, () => undefined, marks);
  }
  assert.ok(marks.length > 0);
  assert.ok(seen[0]! < seen[1]! && seen[1]! < seen[2]!);
  assert.equal(transitFraction(31, 2, 40), 1);
  assert.equal(transitFraction(31, 2, 28), 0);
  assert.equal(transitFraction(31, 2, 29.375), 0.375);
});

test('cinematic removes targets, refuses hidden orders and exits on a tap or Escape', () => {
  const { state, keys, activate, navigation, input } = chart();
  const paint = new ChartPaint({}, state.data);
  const box = { x: 0, y: 0, w: 840, h: 390 };
  keys('h');
  assert.ok(state.cinematic);
  paint.begin({ width: 840, height: 390, ratio: 1 }, box, 0, false);
  drawTable(paint, state, box);
  assert.equal(paint.pick(420, 195), '');
  activate('warp', 'land', 'open-system', 'bridge');
  assert.equal(state.course, undefined);
  assert.equal(state.plan, undefined);
  assert.equal(navigation.closed, false);
  assert.equal(state.level, 0);
  keys('Escape');
  assert.equal(state.cinematic, false);
  activate('tools', 'cinematic');
  input(
    { kind: 'move', x: 450, y: 390, dx: 0, dy: 0 },
    { kind: 'press', touch: true, down: true },
    { kind: 'press', touch: true, down: false },
  );
  assert.equal(state.cinematic, false);
  assert.equal(state.world.id, 'nacre');
});

test('a squad ping names the inspected location and cannot travel or plan', () => {
  const { state, keys, activate } = chart();
  const sent: string[] = [];
  const signals = new ChartSignals(
    () => {},
    (destination) => {
      sent.push(destination);
      return true;
    },
  );
  state.signals = signals;
  keys('p');
  assert.deepEqual(sent, []);
  const report = { player: 1, commanders: [{ player: 1 }, { player: 2, beacon: 'tern' }] };
  signals.update(2, report, new Map(), false);
  keys('p');
  assert.deepEqual(sent, ['nacre']);
  state.at = state.world;
  activate('inspect');
  signals.update(5000, report, new Map(), false);
  keys('p');
  assert.equal(sent[1], 'nacre');
  keys('j');
  assert.equal(state.world.id, 'tern');
  assert.equal(state.at?.id, 'nacre');
  assert.equal(state.plan, undefined);
  assert.equal(state.course, undefined);
});

test('one polar mesh stays locked to the world at every angle, even when backing out mid-turn', () => {
  for (const [width, height] of [
    [390, 844],
    [1280, 720],
    [844, 390],
  ] as const)
    for (const yaw of [-170, 0, 177]) {
      const { state } = chart();
      state.yaw = yaw;
      const flight = new ChartFlight();
      const fan = state.map.sectors[0]!,
        tile = fan.territories[0]!;
      flight.frame({ ...state, level: 0 }, width, height, false, true);
      let last: XY | undefined;
      for (let i = 0; i <= 70; i++) {
        const level = i < 44 ? 1 : 0;
        const time = i === 44 ? 0.43 : (i > 44 ? i - 2 : i) * 0.01;
        const frame = flight.frame({ ...state, level, time }, width, height, false, true);
        if (!frame) {
          assert.ok(i > 44);
          break;
        }
        assert.equal(frame.layers.length, 1);
        const { view, lens } = frame.layers[0]!;
        assert.equal(lens.opacity, 1);
        const mesh = geometry(camera(view, plot(view, width, height)), fan, tile);
        assert.ok(Math.hypot(mesh.center[0] - lens.globe!.x, mesh.center[1] - lens.globe!.y) < 1e-6);
        const corner = mesh.border[0]!;
        if (last) assert.ok(Math.hypot(corner[0] - last[0], corner[1] - last[1]) < (i === 44 ? 1e-5 : height * 0.18));
        last = corner;
      }
    }
});
