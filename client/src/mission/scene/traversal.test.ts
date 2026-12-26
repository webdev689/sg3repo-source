import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom } from '../../rules/mission.ts';
import { painter } from '../arms/painter.ts';
import { buffTiles } from '../arms/weaponBuffs.ts';
import type { Run, Step } from '../run.ts';
import { boostState, boostTime, drawBoostGauge } from './boostGauge.ts';
import { setFrame, type Frame } from './frame.ts';
import { drawGear, fieldStrip } from './gear.ts';
import { edges, REF_SCREEN } from './screen.ts';
import { boostRelay, traversalHud } from './traversal.ts';

function draw(step: Step, fitted: boolean, tired = false, drill = false, bonuses = false, touchMode = false) {
  const batches: string[] = [];
  const labels: string[] = [];
  const boxes: number[][] = [];
  const run = {
    step,
    sites: [],
    aim: 0,
    p: { x: 0, z: 196, hp: 100, stam: 16, tired, motion: { charge: 1, kind: 'jump' } },
    gun: 'Crimson',
    ammo: { Crimson: 14, Gatling: 92 },
    ...(bonuses && { weaponEffects: { weapon: 'Crimson', effects: [{ tag: 'Active', name: 'Momentum' }] } }),
  } as unknown as Run;
  const profile = { boostPack: fitted, ...(drill && { drill }) };
  const edge = edges(REF_SCREEN);
  setFrame({
    run,
    profile,
    touchMode,
    prefs: { steady: false },
    screen: REF_SCREEN,
    g: {
      cache(key: string, body: () => void) {
        batches.push(key);
        body();
      },
      box() {},
      rod() {},
      glow() {},
      project: () => ({ x: 350, y: 200, depth: 6 }),
    },
    ctx: { fillRect: (...r: number[]) => boxes.push(r), fillText: (value: string) => labels.push(value) },
  } as unknown as Frame);
  boostRelay();
  traversalHud();
  const pen = painter({ rect: (x, y, w, h) => boxes.push([x, y, w, h]), icon() {} }, { glyphs: {} });
  pen.text = (value) => {
    labels.push(value);
  };
  if (fitted) drawBoostGauge(pen, run, edge, touchMode, true);
  const boost = fieldStrip(run, profile, edge, 'keys').cells.some(
    (item) => item.label === 'BOOST' && item.key === 'SPACE',
  );
  return { batches, labels, boxes, boost };
}

test('the west relay marks the boost call until issue and stays out of drills and other rooms', () => {
  const stocked = draw('breach', false);
  assert.deepEqual(stocked.batches, ['booster-relay']);
  assert.deepEqual(stocked.labels, ['BOOST RELAY  9 M']);
  for (const step of ['breach', 'survivors', 'vault'] as const) {
    const issued = draw(step, true);
    assert.deepEqual(issued.batches, []);
    assert.ok(!issued.labels.some((text) => text.includes('BOOST RELAY')));
  }
  for (const trial of [draw('survivors', false), draw('breach', false, false, true)]) {
    assert.deepEqual(trial.batches, []);
    assert.deepEqual(trial.labels, []);
  }
});

test('charge alone does not promise a boost while the pilot is still winded', () => {
  const ready = draw('breach', true);
  const winded = draw('breach', true, true);
  assert.ok(ready.labels.includes('READY'));
  assert.ok(ready.boost);
  assert.ok(winded.labels.includes('LOW'));
  assert.ok(!winded.boost);
});

test('the charge rail clears all five buff icons and the touch movement stick', () => {
  for (const touch of [false, true]) {
    const { boxes } = draw('pad', true, false, false, true, touch);
    const first = buffTiles(edges(REF_SCREEN), touch, true, 5)[0]!;
    assert.ok(boxes.length > 0);
    for (const box of boxes) {
      assert.ok(box[1]! + box[3]! < first.y);
      if (touch) assert.ok(box[0]! > 80 + 30);
    }
  }
});

test('the fitted pack follows one or two weapons inside the safe area and disappears on death', () => {
  const run = {
    step: 'breach',
    action: 'idle',
    gun: 'Crimson',
    aim: 0,
    frags: 0,
    dead: 0,
    p: { hp: 100, stam: 100, motion: { kind: 'ground', charge: 1 } },
  } as Run;
  const edge = edges({ width: 960, height: 432, safe: [0, 24, 9, 16] });
  function gauge(fitted: boolean, secondary: boolean) {
    const marks: number[][] = [];
    let strip = false;
    const ctx = {
      fillRect(x: number, y: number, w: number, h: number) {
        if (!strip && x < 177 + edge.l) marks.push([x, y, w, h]);
      },
      save() {
        strip = true;
      },
      translate() {},
      scale() {},
      restore() {},
    } as unknown as OffscreenCanvasRenderingContext2D;
    drawGear(ctx, { glyphs: {} }, run, { boostPack: fitted }, edge, 'touch', secondary);
    return marks;
  }
  assert.equal(gauge(false, true).length, 0);
  for (const secondary of [true, false]) {
    const marks = gauge(true, secondary);
    assert.equal(Math.min(...marks.map((r) => r[0]!)), 13 + edge.l);
    assert.equal(Math.max(...marks.map((r) => r[1]! + r[3]!)), 419 + edge.b - (secondary ? 78 : 47) - 4);
    assert.ok(marks.every((r) => r[1]! > 269 + edge.b + 34));
  }
  run.dead = 1;
  assert.equal(gauge(true, true).length, 0);
});

test('boost accounts for takeoff stamina, interrupted inputs and ledge priority', () => {
  const run = { step: 'pad', p: { stam: 23, motion: { charge: 1, kind: 'ground' } }, action: 'idle' } as Run;
  assert.equal(boostState(run), 'low');
  run.p.stam = 24;
  assert.equal(boostState(run), 'ready');
  run.p.motion = { ...run.p.motion!, ledge: 1 };
  assert.equal(boostState(run), 'wait');
  run.p.motion = { ...run.p.motion, kind: 'fall', ledge: 0 };
  run.p.stam = 13;
  assert.equal(boostState(run), 'low');
  run.p.stam = 14;
  assert.equal(boostState(run), 'armed');
  assert.ok(
    fieldStrip(run, { boostPack: true }, edges(REF_SCREEN), 'pad').cells.some(
      (c) => c.key === 'LB' && c.label === 'BOOST',
    ),
  );
  for (const action of ['frag', 'throw'] as const) {
    run.action = action;
    assert.equal(boostState(run), 'wait');
  }
});

test('the displayed cooldown follows the room through landing and the last tenth of a second', () => {
  const room = missionFrom(
    new WebAssembly.Module(readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url))),
  );
  room.make(
    { version: 3, alias: 'Pilot', starter: 'Crimson', save: 'pad', boostPack: true },
    { assist: false, story: false, steady: false },
    1847,
  );
  room.tick({ acts: ['begin'] });
  for (let n = 0; n < 180 && room.state()?.step === 'crossing'; n++) room.tick();
  room.tick({ acts: ['jump'] });
  for (let n = 0; n < 5; n++) room.tick();
  assert.equal(boostState(room.state()!), 'armed');
  room.tick({ acts: ['jump'] });
  for (let tick = 0; tick < 180; tick++) {
    const run = room.state()!;
    assert.equal(boostState(run), 'charging');
    assert.equal(boostTime(run.p.motion!.charge), (3 - Math.floor(tick / 6) / 10).toFixed(1) + 'S');
    room.tick();
  }
  assert.equal(boostState(room.state()!), 'ready');
});
