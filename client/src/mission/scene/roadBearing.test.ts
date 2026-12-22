import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { approach } from '../field/pantherDrive.ts';
import { pantherLine } from '../../platform/panthers.ts';
import { roadBearing, roadCall, transmatGuide } from './guidance.ts';
import { orders } from './watchOrders.ts';
import { edges, screenOf } from './screen.ts';
import { setFrame, type Frame } from './frame.ts';

test('the pilot west of the ring sees the lead cross left to right, not a pointer to a parked vehicle', () => {
  const p = { x: -8, z: -139, yaw: 0 };
  assert.equal(roadCall(15, p), 'Watch for flanking riflemen.');
  assert.equal(roadCall(15.1, p), 'Panthers to your left.');
  assert.equal(roadCall(19, p), 'Panthers to your right.');
  assert.equal(roadCall(21, p), 'Panther guns on the ring.');
  for (let tick = 906; tick < 1260; tick++) {
    const t = tick / 60;
    const lead = approach(pantherLine[0], t);
    const yaw = Math.atan2(lead.x - p.x, p.z - lead.z);
    assert.equal(roadBearing(t, { ...p, yaw }), 0);
    assert.equal(roadCall(t, { ...p, yaw }), 'Panthers ahead.');
    assert.equal(roadCall(t, { ...p, yaw: yaw + Math.PI }), 'Panthers behind you.');
  }
});

test('the wrist and pause snapshots distinguish charging, waiting inside, and boarding on every control scheme', () => {
  const guide = (step: 'pad' | 'siege' | 'strafe' | 'extract', x: number, age = 0, key = '') =>
    transmatGuide({ step, age, p: { x, z: -101, yaw: Math.PI } }, key === 'touch', key === 'pad');
  assert.equal(guide('pad', 3).action, 'Press E to start charging.');
  assert.equal(guide('pad', 3.45).action, 'Move into the blue ring.');
  assert.deepEqual(guide('siege', 0, 20), {
    order: 'Defend the transmat',
    action: 'Panthers behind you.',
    hint: 'Fletcher in 3 s.',
  });
  assert.equal(guide('strafe', 2.38).order, 'Return to the ring');
  assert.deepEqual(guide('strafe', 2.37, 4.1), {
    order: 'Hold at the ring',
    action: 'Fletcher overhead.',
    hint: 'Ring live in 2.2 s.',
  });
  assert.equal(guide('extract', 2.38).order, 'Step into the ring');
  assert.equal(guide('extract', 0, 0, 'touch').action, 'Tap Use to board Iron Vow.');
  assert.equal(guide('extract', 0, 0, 'pad').action, 'Press A to board Iron Vow.');
});

// Exercise the real HUD without requesting the armoury or creature atlases.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === '../arms/sheets.ts'
      ? { url: 'data:text/javascript,export const ARMORY={glyphs:{}},iconAtlas={}', shortCircuit: true }
      : specifier === './elsewhere.ts'
        ? {
            url: 'data:text/javascript,export const Arms={draw(){}},Hostiles={},Raum={},Keel={},Crew={portrait(){}},Wreck={}',
            shortCircuit: true,
          }
        : next(specifier, context),
});
const { hud } = await import('./hud.ts');

test('one needle inside the wave rail, with no world projection, even facing away on a notched phone', () => {
  const screen = screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] });
  const edge = edges(screen);
  const labels: string[] = [];
  const turns: number[] = [];
  const origins: number[][] = [];
  const ctx = {
    fillText: (s: string) => labels.push(s),
    rotate: (r: number) => turns.push(r),
    translate: (x: number, y: number) => origins.push([x, y]),
    createLinearGradient: () => ({ addColorStop() {} }),
    save() {},
    restore() {},
    fillRect() {},
    beginPath() {},
    closePath() {},
    stroke() {},
    fill() {},
    moveTo() {},
    lineTo() {},
    scale() {},
    arc() {},
  };
  const p = { x: 0, z: -101, hp: 100, stam: 100, yaw: Math.PI };
  const run = {
    step: 'siege',
    age: 20,
    wave: 2,
    p,
    walls: [],
    ammo: {},
    frags: 2,
    host: [],
    sites: [],
    fx: [],
    cover: [],
  };
  const frame = { run, ctx, screen, touchMode: true, profile: { look: { skin: 1 } }, prefs: {} };
  setFrame(frame as unknown as Frame);
  hud();
  assert.deepEqual(turns, [-Math.PI]);
  assert.deepEqual(origins.slice(-2), [
    [384 + (edge.l + edge.r) / 2, edge.t + 36],
    [-86, 8],
  ]);
  // The wrist keeps the order while the field rail prioritises the approaching convoy.
  assert.equal(orders()[0], 'Defend the transmat');
  assert.equal(orders()[2], 'Panthers behind you.');
  assert.ok(!labels.some((s) => s.includes('WAVE')));
  assert.ok(labels.includes('PANTHERS / FLETCHER IN'));
  assert.ok(labels.includes('3 S'));
  labels.length = turns.length = 0;
  run.age = 21;
  run.wave = 3;
  hud();
  assert.deepEqual(turns, []);
  assert.ok(labels.some((s) => s.includes('WAVE 03')));
  assert.ok(labels.includes('2 S'));
  assert.ok(!labels.some((s) => s.includes('PANTHERS')));
});
