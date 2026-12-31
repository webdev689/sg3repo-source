import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { MissionState, RescueState } from '../../rules/mission.ts';
import { recoveryPrompt } from '../recovery.ts';
import { Wrist, rescueOpener } from '../wrist.ts';
import { setFrame, type Frame } from './frame.ts';
import { rescueBearing, rescueGuide, rescueMarker, rescueStep, rescueStop } from './rescueGuide.ts';
import { edges, screenOf } from './screen.ts';
import { spot, touchButtons, touchHud } from './touch.ts';

// Draw the real HUD and map without the unrelated weapon and actor atlases.
registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier === '../arms/sheets.ts')
      return {
        url: 'data:text/javascript,export const ARMORY={},iconAtlas={},live=null,getTone=()=>0,prepare=()=>{throw Error("unexpected hand request")}',
        shortCircuit: true,
      };
    if (specifier === './elsewhere.ts')
      return {
        url: 'data:text/javascript,export const Arms={},Hostiles={},Raum={},Keel={},Crew={},Wreck={}',
        shortCircuit: true,
      };
    if (specifier === './vault.ts') return { url: 'data:text/javascript,export const Vault={}', shortCircuit: true };
    if (specifier === './wristArt.ts')
      return { url: 'data:text/javascript,export const wristActor=()=>({})', shortCircuit: true };
    return next(specifier, context);
  },
});
const { hud } = await import('./hud.ts');
const { chart } = await import('./chart.ts');
const { fieldView } = await import('./fieldPlan.ts');
const { rescuePaint } = await import('./rescuePaint.ts');
const { reviveBar } = await import('./rescueHud.ts');
const screen = screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] });
const edge = edges(screen);
const fallen = { x: 1.2, z: 427.45 };
const safe = { x: -1.75, z: 430 };

function setup(phase: RescueState['phase'], p = safe, age = 0, mode = 'touch', steady = true, display = screen) {
  const labels: string[] = [];
  const fills: number[][] = [];
  let images = 0;
  const ctx = {
    fillText: (s: string) => labels.push(s),
    fillRect: (...args: number[]) => fills.push(args),
    measureText: (s: string) => ({ width: s.length * 7 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    arc() {},
    beginPath() {},
    rect() {},
    clip() {},
    stroke() {},
    fill() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    strokeRect() {},
    setLineDash() {},
    drawImage() {
      images++;
    },
  };
  const run = {
    step: 'search',
    p: { ...p, yaw: 0 },
    rescue: { phase, age },
    walls: [],
    host: [],
    cover: [],
    sites: [],
    used: {},
  };
  const g = { project: () => ({ x: 404, y: 230, depth: 2, k: 1 }) };
  setFrame({
    run,
    ctx,
    screen: display,
    g,
    prefs: { steady, ...(mode === 'custom' && { customKeys: { standard: { interact: 'L', forward: 'N' } } }) },
    profile: {},
    touches: new Map(),
    touchMode: mode === 'touch',
    padMode: mode === 'pad',
  } as unknown as Frame);
  return { labels, fills, state: run as unknown as MissionState, images: () => images };
}

test('a fresh search points at Hale, then back and left to safe ground', () => {
  const start = { x: 0, z: 430, yaw: 0 };
  assert.equal(rescueStep({ step: 'search', rescue: null }), undefined);
  assert.equal(rescueStep({ step: 'search', rescue: { phase: 'done', age: 4 } }), undefined);
  assert.equal(rescueStep({ step: 'radio', rescue: { phase: 'find', age: 0 } }), undefined);
  assert.equal(rescueStop('find', start)?.ready, false);
  assert.ok(rescueBearing(start, fallen) > 0);
  const turned = rescueBearing({ ...fallen, yaw: Math.PI }, safe);
  assert.ok(turned > 0 && turned < Math.PI / 2);
  const back = rescueBearing({ ...fallen, yaw: 0 }, safe);
  assert.ok(back < -Math.PI / 2 && back > -Math.PI);
  assert.equal(rescueMarker({ x: 420, y: 202, depth: -1, k: 0 }, edge, true), null);
  const mark = rescueMarker({ x: 624 + edge.r, y: 248 + edge.b, depth: 1, k: 1 }, edge, true);
  assert.ok(mark && mark.y < 211 + edge.b);
});

test('each prompt and its touch hit area agree on range and input device', () => {
  for (const [phase, site, range, action] of [
    ['find', fallen, 1.65, 'Carry Hale'],
    ['carry', safe, 1.1, 'Set Hale down'],
    ['aid', safe, 1.65, 'Revive Hale'],
  ] as const) {
    const outside = setup(phase, { ...site, x: site.x + range + 0.01 });
    hud();
    assert.ok(!outside.labels.includes(action));
    assert.deepEqual(
      touchButtons().map((b) => b[4]),
      ['pause'],
    );
    for (const [mode, key] of [
      ['touch', 'USE'],
      ['pad', 'A'],
      ['keyboard', 'E'],
    ] as const) {
      const { labels } = setup(phase, { ...site, x: site.x + range - 0.01 }, 0, mode);
      hud();
      assert.ok(labels.includes(action) && labels.includes(phase === 'aid' ? 'HOLD ' + key : key));
      assert.doesNotMatch(labels.join(' '), /charge|cancel/i);
      assert.deepEqual(spot(touchButtons().find((b) => b[4] === 'e')!), [624 + edge.r, 248 + edge.b]);
    }
  }
});

test('only the lift, set down and blast hide the movement controls, and Pause stays', () => {
  for (const phase of ['lift', 'lower', 'blast'] as const) {
    const { labels, fills, state } = setup(phase);
    hud();
    touchHud();
    assert.deepEqual([labels, fills, touchButtons().map((b) => b[4])], [['II'], [], ['pause']]);
    assert.equal(new Wrist().input('m', state), false);
  }
});

test('first-person revive leaves the view clear from the first tick through release', () => {
  for (const steady of [false, true]) {
    for (const tick of [0, 1, 12, 90, 179, 180]) {
      const { images, labels } = setup('revive', safe, tick / 60, 'keyboard', steady);
      rescuePaint();
      hud();
      assert.equal(images(), 0);
      assert.ok(labels.includes(tick ? 'Reviving Hale' : 'Revive Hale'));
    }
  }
});

test('the same button remains down for the entire three-second hold, and release resets the bar', () => {
  for (const [mode, key] of [
    ['touch', 'Hold USE'],
    ['pad', 'Hold A'],
    ['keyboard', 'Hold E'],
  ] as const) {
    for (const [phase, age] of [
      ['aid', 0],
      ['revive', 1 / 60],
      ['revive', 1.5],
      ['revive', 179 / 60],
      ['aid', 0],
    ] as const) {
      const { labels, fills } = setup(phase, safe, age, mode);
      hud();
      assert.ok(labels.includes(key.toUpperCase()));
      assert.ok(labels.includes(phase === 'revive' ? 'Reviving Hale' : 'Revive Hale'));
      assert.doesNotMatch(labels.join(' '), /cancel|charge/i);
      const [track, bar] = fills.slice(-2);
      assert.equal(bar![2], track![2]! * (age / 3));
      const buttons = touchButtons();
      assert.deepEqual(
        buttons.map((b) => b[4]),
        ['pause', 'e'],
      );
      assert.deepEqual(spot(buttons[1]!), [624 + edge.r, 248 + edge.b]);
      const { action, hint } = rescueGuide(phase, mode === 'touch', mode === 'pad');
      assert.ok(action.includes(key) && action.includes('3 seconds'));
      assert.match(hint, /reset/);
    }
  }
});

test('the loss shows a short notice, keeps movement available and returns to navigation', () => {
  const { labels } = setup('loss', safe, 1);
  hud();
  assert.deepEqual(labels, ['Hale', 'No pulse']);
  touchHud();
  assert.ok(labels.includes('II'));
  assert.ok(!labels.includes('USE'));
  assert.equal(rescueStep({ step: 'search', rescue: { phase: 'loss', age: 2.5 } }), undefined);
});

test('the wrist plots only the current room task and closes for held interaction', () => {
  assert.deepEqual(rescueOpener(edge), [62 + edge.l, 23 + edge.t]);
  for (const phase of ['find', 'carry', 'aid'] as const) {
    const { labels, state } = setup(phase);
    const wrist = new Wrist();
    assert.ok(wrist.input('m', state));
    assert.equal(wrist.input('focusA', state), false);
    chart(wrist);
    const { order, action, hint } = rescueGuide(phase, true, false);
    assert.ok([order, action, hint].every((s) => labels.join(' ').includes(s)));
    assert.doesNotMatch(labels.join(' '), /intake|rifle|rack|beacon|charge|again|cancel/i);
    wrist.advance(0.1, { ...state, rescue: { phase: 'revive', age: 0 } }, true, false);
    assert.equal(wrist.active, false);
  }
});

test('after rescue the wrist keeps a blocked task without pinning it to the pilot or claiming zero metres', () => {
  for (const [display, mode] of [
    [screen, 'touch'],
    [screenOf({ width: 2048, height: 1536, ratio: 2 }), 'touch'],
    [screenOf({ width: 1920, height: 1080, ratio: 1 }), 'keyboard'],
    [screenOf({ width: 3440, height: 1440, ratio: 1 }), 'pad'],
  ] as const) {
    const { labels, state } = setup('done', { x: 6, z: 196 }, 0, mode, true, display);
    Object.assign(state, {
      step: 'breach',
      age: 15,
      furthestZ: 196,
      sites: [-26, 26].map((x) => ({ x, z: 196, linked: false, progress: 0, radius: 3 })),
      walls: [{ x: -26, z: 196, w: 2, d: 2, high: 4.83, kind: 'hull', broken: -1 }],
    });
    const wrist = new Wrist();
    wrist.raised = true;
    wrist.progress = 1;
    chart(wrist);
    assert.ok(labels.includes('West breaker') && labels.includes('—'));
    assert.ok(labels.includes('20 m') && !labels.includes('0 m'));
    assert.deepEqual(
      wrist.pins.map((pin) => pin.key),
      ['focusB'],
    );
  }
});

test('field prompts and progress follow another teammate without the wreck objective or a hand overlay', () => {
  const ally = { x: 15, z: -40 };
  const player = { x: 16, z: -40 };
  for (const [phase, label] of [
    ['find', 'Carry Ren'],
    ['carry', 'Set Ren down'],
    ['aid', 'Revive Ren'],
  ] as const) {
    const prompt = recoveryPrompt(phase, 'Ren', player, ally, 0.7);
    assert.equal(prompt.action, label);
    assert.equal(prompt.ready, phase !== 'carry');
    assert.equal(prompt.distance, 1);
  }
  const { labels, fills, images } = setup('done');
  reviveBar('Ren', 1.5);
  assert.deepEqual(labels, ['HOLD USE', 'Reviving Ren']);
  assert.equal(fills.at(-1)![2], fills.at(-2)![2]! / 2);
  assert.equal(images(), 0);
});

test('the field chart keeps the soldier and the north-up return arrow visible outside every edge', () => {
  const bearings = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const chartGround = { west: -400, north: -976, metres: 800 };
  const p = { x: 0, z: -132, yaw: 0.4, hp: 100 };
  const run = {
    step: 'operation',
    p,
    host: [],
    sites: [],
    cover: [],
    walls: [],
    craters: [],
    returnToArea: { left: 2, span: 10, bearing: 0 },
    hold: {
      core: { x: 0, z: -576, hp: 100, full: 100 },
      gates: [],
      finds: [],
      exit: { x: 0, z: -600, radius: 4, phase: 'locked' },
    },
  };
  const move: number[][] = [],
    turn: number[] = [];
  const ctx = new Proxy(
    {
      translate: (x: number, y: number) => move.push([x, y]),
      rotate: (angle: number) => turn.push(angle),
      measureText: (s: string) => ({ width: s.length * 6 }),
      createRadialGradient: () => ({ addColorStop() {} }),
    },
    {
      get: (target, key): unknown => Reflect.get(target, key) ?? (() => undefined),
    },
  );
  const wrist = new Wrist();
  const field = { height: () => 0, solids: [], chart: chartGround };
  setFrame({ screen, field, run, ctx, prefs: { steady: true }, profile: {} } as unknown as Frame);
  for (const [x, z] of [
    [0, -132],
    [0, -1020],
    [444, -576],
    [-444, -576],
    [-493, -84],
  ] as const) {
    Object.assign(p, { x, z });
    for (const zoom of [false, true]) {
      wrist.zoom = zoom;
      const view = fieldView(x, z, zoom),
        px = view.across(x),
        py = view.down(z);
      assert.ok(px >= 60 + view.gutter + 25 && px <= 466 - 25 && py >= 74 + 25 && py <= 296 - 25);
      assert.equal(view.scale, zoom ? 3.72 : 0.27);
      if (zoom) assert.deepEqual([px, py], [306, 188]);
      for (const bearing of bearings) {
        turn.length = move.length = 0;
        run.returnToArea.bearing = bearing;
        chart(wrist);
        const player = turn.indexOf(p.yaw);
        const point = move.findIndex(([u, v]) => u === px && v === py);
        assert.ok(player >= 0 && point >= 0);
        assert.deepEqual(turn.slice(player, player + 2), [p.yaw, bearing]);
        assert.deepEqual(move.slice(point, point + 2), [
          [px, py],
          [px + 17 * Math.sin(bearing), py - 17 * Math.cos(bearing)],
        ]);
      }
    }
  }
});

test('the rescue HUD and the Codex follow custom movement, use and revive keys', () => {
  const start = setup('find', { x: 0, z: 430 }, 0, 'custom');
  hud();
  assert.ok(start.labels.includes('NASD'));
  const { labels, state } = setup('find', fallen, 0, 'custom');
  hud();
  assert.ok(labels.includes('L'));
  const wrist = new Wrist();
  assert.ok(wrist.input('m', state));
  chart(wrist);
  assert.match(labels.join(' '), /Press L beside Hale/);
  const aid = setup('revive', safe, 0.5, 'custom');
  hud();
  assert.ok(aid.labels.includes('HOLD L'));
});

test('at the turret of the intro, whose keys stay as they are, the Codex names those', () => {
  const { labels, state } = setup('done', { x: 0, z: 0 }, 0, 'custom');
  Object.assign(state, { step: 'chase', age: 1, craters: [], pursuit: { ride: 1 } });
  chart(new Wrist());
  assert.ok(labels.includes('E') && !labels.includes('L'), labels.join(' '));
});
