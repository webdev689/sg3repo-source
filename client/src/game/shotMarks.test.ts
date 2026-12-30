import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sparked } from './sparks.ts';
import type { MissionState } from '../rules/mission.ts';
import { Brush, dot, type V } from '../mission/ordnance/kit.ts';
import { boxFace, Marks } from '../mission/ordnance/marks.ts';
import { Cards, type StrikeLayer } from '../mission/render/strikeLayer.ts';
import type { Particle, Run } from '../mission/run.ts';
import { setFrame, type Frame } from '../mission/scene/frame.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { drawHits, trackHits } from '../mission/scene/shotMarks.ts';
import { wreckMark } from '../mission/scene/wreckMarks.ts';

const shot = { at: [0, 1.6, -5] as V, size: 0.09, born: 1, seed: 7 };
function studio(eye: V = [0, 1.6, 0]) {
  const dust = new Cards(16, 1000);
  const layer = { dust, view: { eye, ahead: [0, 0, -1] } } as unknown as StrikeLayer;
  const brush = new Brush(layer);
  return { dust, layer, brush };
}
const wall = { x: 0, y: 1.5, z: -5.5, w: 4, h: 3, d: 1, yaw: 0 };
const bulkhead = { ...wall, high: 3, kind: 'frag', broken: -1 };
const trace = { x: 0, y: 1.6, z: -5, born: 1, kind: 'Dorset', impact: true, organic: false, beam: false };
const state = {
  t: 1,
  step: 'breach',
  trace,
  p: { x: 0, y: 1.6, z: 0, yaw: 0 },
  walls: [bulkhead],
  cover: [],
  host: [],
  ramps: [],
} as unknown as MissionState;

test('a confirmed shot survives skipped frames and cools. Breaking the hull retires it even after repair', () => {
  const { dust, layer } = studio();
  let particles = sparked([], null, state, []);
  const draw = (t: number, broken = -1) => {
    dust.count = 0;
    const run = { ...state, t, walls: [{ ...bulkhead, broken }], fx: particles };
    setFrame({
      run,
      profile: {},
      prefs: { steady: false },
      g: { cards: () => layer },
      screen: REF_SCREEN,
    } as unknown as Frame);
    drawHits();
    return dust.count;
  };
  assert.equal(draw(1), 0);
  particles = sparked(particles, state, { ...state, t: 1.1 }, []);
  assert.equal(draw(1.1), 1);
  assert.equal(draw(7), 1);
  // A Company's clock steps back a little when the room takes a late turn: the wall keeps its marks.
  particles = sparked(particles, { ...state, t: 1.1 }, { ...state, t: 1.08, trace: null }, []);
  assert.equal(draw(7), 1);
  assert.equal(dust.data[13], 13);
  assert.ok(dust.data[15]! > 5);
  assert.equal(draw(8, 7.5), 0);
  assert.equal(draw(9), 0);
});
test('a raised remnant only accepts hits on its remaining faces', () => {
  const marks = new Marks();
  const { brush, dust } = studio();
  const run = { walls: [{ ...bulkhead, kind: 'hull', base: 2, fracture: true }] } as unknown as Run;
  wreckMark(marks, shot, run, true);
  assert.equal(marks.count, 0);
  wreckMark(marks, { ...shot, at: [0, 2, -5.4] }, run, true);
  marks.draw(brush, undefined, 5, true, run);
  assert.equal(dust.count, 1);
  assert.ok(dust.data[1]! < 2 && dust.data[1]! > 1.98);
  assert.equal(dust.data[15], 30);
});
test('rotated upstairs glass and inclined deck contacts use real slopes and retire with the correct floor', () => {
  const marks = new Marks();
  const yaw = 0.78,
    sine = Math.sin(yaw),
    cosine = Math.cos(yaw);
  const glass = { ...wall, yaw, y: 5, glass: true };
  let upper = true;
  const field = { solids: [wall, glass], stands: (i: number) => i === 0 || upper };
  const hit: V = [sine * 0.5, 5, wall.z + cosine * 0.5];
  const { brush, dust } = studio([0, 5, 0]);
  marks.hit({ ...shot, at: hit }, field);
  marks.draw(brush, field, 8);
  assert.equal(dust.count, 1);
  assert.equal(dust.data[9], 2);
  const normal: V = [sine, 0, cosine];
  for (const i of [3, 6])
    assert.ok(Math.abs(dot(normal, [dust.data[i]!, dust.data[i + 1]!, dust.data[i + 2]!])) < 1e-7);
  upper = false;
  marks.draw(brush, field, 8);
  assert.equal(marks.count, 0);
  const face = boxFace({ ...wall, stair: 1, d: 6 }, [0, 2, wall.z + 1]);
  assert.ok(face);
  assert.ok(Math.abs(dot(face.face, [0, 1, 2])) < 1e-7);
});
test('seams clip the rim, and the shared history evicts the oldest of 161 marks', () => {
  const marks = new Marks();
  const { brush, dust } = studio();
  const field = { solids: [wall], stands: () => true };
  for (let i = 0; i < 161; i++) marks.hit({ ...shot, seed: i, at: [1.98, 1.6, -5] }, field);
  marks.draw(brush, field, 8);
  assert.equal(dust.count, 160);
  assert.equal(dust.data[14], 1);
  assert.ok(dust.data[3]! < 0.02 && dust.data[3]! > 0.01);
});

test('squad, enemy and friendly fire use the shared budget. Body hits and open rays leave no hole', () => {
  const { layer, dust } = studio();
  const rifle = { fired: 1, tracer: shot.at, launch: [0, 1.6, 0], impact: 'surface' };
  const gunner = { rifle, x: 0, z: 0, id: 3 };
  const snapshot = {
    ...state,
    trace: { ...trace, organic: true },
    squad: {
      me: 0,
      mates: [
        { p: state.p, trace, slot: 1 },
        { p: state.p, trace: { ...trace, impact: false }, slot: 2 },
      ],
    },
    conquest: { friends: [gunner] },
    host: [
      gunner,
      { ...gunner, rifle: { ...rifle, impact: 'body' } },
      { ...gunner, rifle: { ...rifle, impact: undefined } },
    ],
  } as unknown as MissionState;
  const particles: Particle[] = [];
  trackHits([], particles, snapshot, false);
  trackHits(particles, particles, snapshot, false);
  setFrame({
    run: { ...snapshot, fx: particles, t: 5 },
    field: { solids: [wall], stands: () => true },
    prefs: {},
    g: { strikes: layer },
    screen: REF_SCREEN,
  } as unknown as Frame);
  drawHits();
  assert.equal(dust.count, 3);
  dust.count = 0;
  trackHits(particles, particles, { ...state, trace: null }, true);
  drawHits();
  assert.equal(dust.count, 0);
});

test('a surviving breach fragment retains its own marks when another opening renumbers the fragments', () => {
  const { brush, dust } = studio();
  const marks = new Marks();
  const part = { ...wall, id: 'cut/3/99/0' };
  const field = { solids: [part], stands: () => true };
  marks.hit(shot, field);
  field.solids = [{ ...part, id: 'cut/2/16/0' }, { ...part }];
  marks.draw(brush, field, 5);
  assert.equal(dust.count, 1);
  field.solids.pop();
  marks.draw(brush, field, 6);
  assert.equal(marks.count, 0);
});

test('an opposing roof gun scars a standing overpass at tracer arrival and loses the mark on collapse', () => {
  const { layer, dust } = studio([0, 5.34, 0]);
  const span = { kind: 'support', x: 6, y: 0, z: -10, broken: null as number | null };
  const snapshot = {
    ...state,
    trace: null,
    vehicles: [{ id: 2, frame: 'panther', turret: { fired: 1 } }],
    pursuit: { road: { bends: [] }, ride: 1, raiders: [{ id: 2, tracer: [0, 5.34, -7.7] }], hazards: [span] },
  } as unknown as MissionState;
  const particles: Particle[] = [];
  trackHits([], particles, snapshot, false);
  const draw = (t: number) => {
    dust.count = 0;
    setFrame({
      run: { ...snapshot, t, fx: particles },
      profile: {},
      prefs: {},
      g: { strikes: layer },
      screen: REF_SCREEN,
    } as unknown as Frame);
    drawHits();
    return dust.count;
  };
  assert.equal(draw(1.04), 0);
  assert.equal(draw(1.1), 1);
  span.broken = 1.3;
  assert.equal(draw(1.4), 0);
});
