// Inspect the batches sent to the world renderer, with no enemies or crew art to load.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { HoldGate, HoldState, SortieJob, WayOut } from '../../rules/operation.ts';
import { shining } from '../operations/siteKit.ts';
import type { FieldG } from '../render/g.ts';
import { gold, ice, red } from './draw.ts';
import { type Frame, setFrame } from './frame.ts';
import { holdPins } from './holdHud.ts';
import { REF_SCREEN } from './screen.ts';

registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Crew={},Hostiles={},Keel={},Raum={},Wreck={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
globalThis.OffscreenCanvas = class {
  readonly getContext = () => new Proxy({}, { get: () => () => undefined, set: () => true });
} as unknown as typeof OffscreenCanvas;
const { drawSortie } = await import('./sortieWorld.ts');
const { drawHold } = await import('./holdWorld.ts');

const pad: WayOut = { x: 90, z: 0, radius: 8, phase: 'locked', clock: 0, span: 15 };
const core = { x: 0, z: 0, hp: 1000, full: 1000, struck: null };
const hold: HoldState = {
  t: 70,
  phase: 'held',
  clock: 30,
  span: 60,
  core,
  gates: [],
  exit: pad,
  finds: [],
  waves: 2,
  use: null,
  outcome: null,
};
const gate: HoldGate = {
  x: 40,
  z: 0,
  outX: 1,
  outZ: 0,
  inner: true,
  bars: 'shut',
  hp: 420,
  full: 420,
  struck: null,
  called: null,
};
const ink = (colour: string) => shining(parseInt(colour.slice(1), 16));

function field() {
  const kept = new Map<string, string>();
  return (state: object, x = 0) => {
    const built: string[] = [],
      rods: Parameters<FieldG['rod']>[] = [],
      boxes: Parameters<FieldG['box']>[] = [],
      glows: Parameters<FieldG['glow']>[] = [];
    let triangles = 0;
    const g = {
      cam: { x, y: 1.6, z: 0, yaw: 0, pitch: 0 },
      box(...a) {
        boxes.push(a);
      },
      rod(...a) {
        rods.push(a);
      },
      glow(...a) {
        glows.push(a);
      },
      tri() {
        triangles++;
      },
      quad() {},
      tile() {},
      cache(key, draw, revision = '') {
        if (kept.get(key) === revision) return;
        kept.set(key, revision);
        built.push(key);
        draw();
      },
    } satisfies Pick<FieldG, 'cam' | 'box' | 'rod' | 'glow' | 'tri' | 'quad' | 'tile' | 'cache'>;
    const run = { t: 80, p: g.cam, ramps: [], host: [], craters: [], ...state };
    setFrame({
      run,
      g,
      field: { height: () => 0 },
      prefs: { steady: true },
      profile: {},
      screen: REF_SCREEN,
    } as unknown as Frame);
    drawSortie();
    drawHold();
    const bars = boxes.filter(([, , , , h, , col]) => h === 0.14 && typeof col === 'number');
    return { built, rods, boxes, glows, bars, triangles };
  };
}

test('each machine face distinguishes idle, running, stopped and complete, even without flashing', () => {
  const see = field();
  const machine = (state: SortieJob['state'], left: number, x = 0, mates: object[] = []) => {
    const job: SortieJob = { task: 'machine', state, x: 0, z: 0, left, span: 60, beside: 25 };
    const sortie = { jobs: [job], camps: [], caches: [], finds: [], breach: null, call: null, exit: pad, t: 80 };
    return see({ sortie, squad: { fall: null, mates } }, x);
  };
  const idle = machine('open', 60);
  assert.equal(idle.bars.length, 0);
  assert.equal(idle.triangles, 4, 'a start mark on each side');
  const half = machine('running', 30);
  assert.equal(half.bars.length, 12);
  assert.ok(half.bars.every((box) => box[6] === ink(ice)));
  assert.deepEqual(machine('running', 29.9).built, [], 'no rebuild between graduations');
  const part = machine('running', 25);
  assert.deepEqual(part.built, ['gauge/0/0'], 'the shell stays in its cache');
  assert.equal(part.bars.filter(([, , , w, , d]) => Math.max(w, d) === 0.305).length, 4);
  const stopped = machine('running', 25, 25);
  assert.equal(stopped.bars.length, 16);
  assert.ok(stopped.bars.every((box) => box[6] === ink(red)));
  assert.equal(
    stopped.boxes.filter((box) => box[4] === 0.235 && box[6] === ink(red)).length,
    8,
    'paired pause strokes',
  );
  const mate = { p: { x: 6, z: 0 }, fall: null };
  assert.deepEqual(machine('running', 25, 30, [{ ...mate, out: true }]).built, []);
  assert.deepEqual(machine('running', 25, 30, [mate]).bars, part.bars, 'a standing mate resumes the same reading');
  const full = (left: number, state: SortieJob['state']) =>
    machine(state, left).bars.filter(([, , , w, , d]) => Math.max(w, d) === 0.61).length;
  assert.equal(full(0.01, 'running'), 20);
  assert.equal(full(0, 'done'), 24);
});

test('the Defense gauge reads remaining health through the last hit', () => {
  const see = field();
  const health = (hp: number) => see({ hold: { ...hold, core: { ...core, hp } } });
  assert.equal(health(1000).bars.length, 24);
  const half = health(500);
  assert.equal(half.bars.length, 12);
  assert.ok(half.bars.every((box) => box[6] === ink(gold)));
  const last = health(1);
  assert.equal(last.bars.length, 4);
  assert.ok(last.bars.every((box) => box[6] === ink(red)));
  const lost = health(0);
  assert.equal(lost.bars.length, 0);
  assert.equal(lost.glows.filter(([x]) => Math.abs(x) < 2).length, 0, 'a destroyed core has no active lamps');
});

test('eight approaches count down separately from the charging pad and disappear when it leaves', () => {
  const exit = (phase: WayOut['phase'], clock = 0) => {
    const shot = field()({ hold: { ...hold, phase: 'done', exit: { ...pad, phase, clock } } });
    return shot.rods.filter(([a]) => a[0] > 50);
  };
  const group = (rods: ReturnType<typeof exit>, radius: number) => rods.filter((rod) => rod[2] === radius);
  const locked = exit('locked');
  assert.equal(group(locked, 0.048).length, 0);
  const ready = exit('ready');
  assert.equal(group(ready, 0.048).length, 16);
  assert.equal(group(ready, 0.035).filter((rod) => rod[3] === gold).length, 48, 'dashed ring');
  const charging = exit('arriving', 7.5);
  assert.equal(group(charging, 0.035).filter((rod) => rod[3] === ice).length, 18);
  for (const [clock, remaining] of [
    [15, 5],
    [12, 4],
    [7, 3],
    [6, 2],
    [0.1, 1],
  ] as const) {
    const closing = exit('closing', clock);
    const marks = group(closing, 0.048);
    assert.equal(
      group(closing, 0.035).filter(([a]) => Math.hypot(a[0] - pad.x, a[2] - pad.z) > 7).length,
      72,
      'solid boarding ring',
    );
    assert.ok(
      marks.every(([a, b, r]) => Math.min(a[1], b[1]) - r > 0.046),
      'above the paint of the road',
    );
    const ticks = marks.filter(([a, b]) => Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.2);
    assert.equal(marks.length - ticks.length, 16, 'paired chevrons');
    assert.equal(ticks.length, 40);
    assert.equal(ticks.filter((rod) => rod[3] === ink(remaining > 1 ? ice : gold)).length, remaining * 8);
  }
  const gone = exit('gone');
  assert.deepEqual(gone, locked, 'all active exit geometry disappears after departure');
  assert.equal(group(gone, 0.035).filter((rod) => rod[3] === ice).length, 0, 'no charged transmat or boarding ring');
});

test('a gate warns on both sides with the compass, then buckles and leaves an open path', () => {
  const see = field();
  const view = (diff: Partial<HoldGate>, t: number, warning: boolean, phase: HoldState['phase'] = 'held') => {
    const state = { ...hold, t, phase, gates: [{ ...gate, ...diff }] };
    const shot = see({ hold: state });
    const marked = holdPins({ p: { x: 0, z: 0 }, hold: state }).some((pin) => pin.threat === 'contact');
    assert.equal(marked, warning);
    const alarm = shot.glows.filter(([x, y, , , colour]) => x > 30 && x < 50 && y > 7 && colour === red);
    assert.equal(alarm.length, marked ? 4 : 0);
    if (marked) assert.equal(alarm.filter(([x]) => x > gate.x).length, 2);
    return shot.rods.filter(([a]) => a[0] > 30 && a[0] < 50);
  };
  view({ called: 60 }, 71.9, true);
  view({ called: 60 }, 72, false);
  view({ called: 72 }, 72.1, true, 'done');
  const bent = view({ hp: 125, struck: 73 }, 73.1, true);
  assert.ok(bent.some(([, b]) => b[1] === 2.6 && b[0] < gate.x));
  view({ hp: 125, struck: 73 }, 74.5, false);
  const broken = view({ hp: 0, bars: 'broken' }, 75, false);
  assert.equal(broken.filter(([a]) => a[1] === 0).length, 17);
  assert.ok(broken.every(([a, b]) => Math.max(a[1], b[1]) < 0.5 || Math.min(a[1], b[1]) > 6));
});

test('a nest opens visible seams with damage even with motion reduced, then loses its light', () => {
  const see = field();
  const nest = (left: number, t: number) => {
    const camp = { x: 3, z: 0, radius: 9, size: 'light', cleared: left ? null : t, nests: [{ x: 3, z: 0, left }] };
    const sortie = { t, jobs: [], camps: [camp], caches: [], finds: [], call: null, breach: null, exit: pad };
    const shot = see({ sortie });
    return { seams: shot.rods.filter((rod) => rod[3] === shining(0xffac71)), glow: shot.glows.filter(([x]) => x < 10) };
  };
  assert.equal(nest(1, 10).seams.length, 0);
  const hurt = nest(0.6, 11).seams;
  assert.equal(hurt.length, 9);
  assert.deepEqual(nest(0.6, 14).seams, hurt);
  assert.ok(nest(0.2, 15).seams[0]![2] > hurt[0]![2]);
  assert.deepEqual(nest(0, 16), { seams: [], glow: [] });
});
