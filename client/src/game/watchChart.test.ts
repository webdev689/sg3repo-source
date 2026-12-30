import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { chart } from './conquestJourneyForTests.ts';
import { dismiss, projection } from './conquestDisplay.ts';
import { ChartPaint } from './conquestPaint.ts';
import type { Paint } from './conquestTypes.ts';
import { watchChart } from './watchChart.ts';

const keyboard = { touch: false };
const pad = { touch: false, padMode: true };
const finger = { touch: true };

test('First Watch reads real Intel without travel, a briefing, an order or a live war report', () => {
  for (const guest of [true, false]) {
    const { state, activate, keys, navigation } = chart();
    state.guest = guest;
    activate('cell-raum');
    assert.match(watchChart(state, keyboard, 'intel').hint, /Left or Right/);
    assert.match(watchChart(state, pad, 'intel').hint, /D-pad/);
    assert.match(watchChart(state, finger, 'intel').hint, /Tap/);
    const chosen = { at: 'tern/south-cut', locked: true };
    state.chosen = chosen;
    keys('ArrowRight', 'ArrowRight');
    assert.equal(state.world.id, 'tern');
    assert.match(watchChart(state, keyboard, 'intel').hint, /Press I/);
    assert.match(watchChart(state, pad, 'intel').hint, /press A/);
    assert.match(watchChart(state, finger, 'intel').hint, /Tap Intel/);
    assert.equal(watchChart(state, keyboard, 'intel').done, false);
    keys('i');
    for (const goal of ['crew', 'range', 'operations', 'court'] as const)
      assert.equal(watchChart(state, keyboard, goal).done, false);
    const { done, hint } = watchChart(state, keyboard, 'intel');
    assert.equal(done, true);
    assert.match(hint, guest ? /leader/ : /Warp/);
    assert.equal(state.firstWatch?.hint, hint);
    assert.deepEqual(watchChart(state, keyboard, 'scouted'), { done: false, hint });
    assert.deepEqual([state.details, state.at?.id, state.chosen, navigation.closed], [true, 'raum', chosen, false]);
    assert.deepEqual([state.course, state.plan, state.landing], [undefined, undefined, undefined]);
  }
});

test('Raum and gas planets guide the player back even from the ship shortcut', () => {
  const { state, keys, activate, navigation } = chart();
  const gas = {
    ...state.world,
    id: 'aurum',
    kind: 'gas',
    regions: [{ ...state.world.regions[0]!, id: 'aurum/crown-spar' }],
  };
  state.data.worlds.push(gas);
  for (const planet of [state.at!, gas]) {
    state.at = planet;
    navigation.resume();
    activate('position');
    assert.equal(state.level, 3);
    assert.match(watchChart(state, keyboard, 'intel').hint, /Esc/);
    keys('i');
    assert.deepEqual(watchChart(state, finger, 'intel'), { done: false, hint: 'Tap Map to go back.' });
    keys('Escape');
    assert.match(watchChart(state, pad, 'intel').hint, /Press B/);
    keys('Escape');
    assert.ok(state.level < 3);
    activate('index', 'dir-world-tern', 'details');
    assert.equal(watchChart(state, finger, 'intel').done, true);
    assert.equal(state.at, planet);
  }
});

test('an early visit points back to the desk, defers to other instruments and clears on skip', () => {
  const { state, activate } = chart();
  for (const goal of ['crew', 'range', 'operations', 'court'] as const) {
    assert.ok(watchChart(state, finger, goal).hint);
    assert.equal(state.firstWatch?.target, 'bridge');
    activate('open-system');
    assert.match(watchChart(state, pad, goal).hint, /Press B/);
    assert.equal(state.firstWatch?.target, 'up');
    activate('up');
  }
  state.at = state.world;
  assert.match(watchChart(state, keyboard, 'court').hint, /Find Raum/);
  activate('index', 'dir-world-raum');
  assert.match(watchChart(state, keyboard, 'court').hint, /Warp to Raum/);
  assert.equal(state.course, undefined);
  state.guest = true;
  assert.match(watchChart(state, keyboard, 'court').hint, /leader/);
  for (const id of ['tools', 'index', 'cinematic']) {
    assert.ok(watchChart(state, keyboard, 'intel').hint);
    activate(id);
    assert.equal(watchChart(state, keyboard, 'intel').hint, '');
    assert.equal(state.firstWatch, undefined);
    activate(id === 'index' ? 'dir-close' : id);
  }
  assert.ok(watchChart(state, keyboard, 'intel').hint);
  assert.equal(watchChart(state, keyboard, undefined).hint, '');
  assert.equal(state.firstWatch, undefined);
});

test('the real map keeps First Watch clear of controls and highlights the existing Intel button', () => {
  const { state, activate } = chart();
  activate('cell-tern');
  const paint = new ChartPaint({ 'mono?': [0, 0, 6, 8, 10, 0, -4, 6] }, state.data);
  const labels: Parameters<Paint['text']>[] = [];
  const text = paint.text.bind(paint);
  paint.text = (...args) => {
    labels.push(args);
    text(...args);
  };
  for (const [width, height] of [
    [500, 280],
    [568, 320],
    [1024, 768],
    [1440, 810],
    [2560, 1080],
  ] as const) {
    for (const details of [false, true]) {
      state.details = details;
      const { hint } = watchChart(state, finger, details ? 'crew' : 'intel');
      labels.length = 0;
      paint.begin({ width, height, ratio: 1 }, { x: 0, y: 0, w: width, h: height }, 0);
      if (details) dismiss(paint, state, width, 48);
      else projection(paint, state, width, height);
      const button = labels.find(([label]) => label === (details ? 'MAP' : 'Intel'));
      assert.ok(button);
      assert.equal(paint.pick(button[1], button[2]), 'details');
      const cue = labels.filter(([label, , y]) => y < 64 && hint.includes(label));
      assert.equal(cue.map(([label]) => label).join(' '), hint);
      for (const [line, x, y, size, , face, , maximum] of cue) {
        const span = paint.width(line, size, face);
        assert.ok(span <= maximum! && x > 0 && x + span < width && y > 0 && y < height);
        for (const point of [x, x + span]) assert.equal(paint.pick(point, y), '');
      }
      if (!details) assert.equal(paint.pick(width / 2, height - 40), 'warp');
    }
  }
});

test('Intel explains what the selected region allows and never changes its order', () => {
  const { state, activate } = chart();
  activate('cell-tern');
  state.at = state.world;
  activate('details');
  const tip = () => watchChart(state, finger, 'scouted').hint;
  assert.match(tip(), /landing sites/);
  activate('details', 'position', 'details');
  assert.match(tip(), /open the pads/);
  state.theater = { war: warWith(), pledge: 'Dorset', hour: HOUR_NOW };
  assert.match(tip(), /open to your faction/);
  state.guest = true;
  assert.match(tip(), /leader/);
  assert.equal(state.plan ?? state.course, undefined);
  activate('details');
  assert.equal(tip(), '');
  assert.equal(state.firstWatch, undefined);
});

test('a guest can review the chosen region without asking for a mission or a warp', () => {
  const { state, activate } = chart();
  activate('cell-tern');
  state.at = state.world;
  state.guest = true;
  activate('position', 'details');
  const tip = () => watchChart(state, finger, 'scouted').hint;
  assert.match(tip(), /leader picks/);
  const region = state.world.regions[state.site]!.id;
  state.chosen = { at: region, locked: false };
  assert.match(tip(), /View mission/);
  state.chosen = { at: region, locked: true };
  assert.match(tip(), /locked in/);
  assert.equal(state.plan ?? state.course, undefined);
});
