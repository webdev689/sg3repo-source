import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { gearPosition, gearRow } from '../arms/hud.ts';
import type { Run } from '../run.ts';
import { approach } from '../field/pantherDrive.ts';
import { pantherLine } from '../../platform/panthers.ts';
import { roadBearing, roadCall, transmatGuide } from './guidance.ts';
import { orders } from './watchOrders.ts';
import { sortie, exit } from './missionHudForTests.ts';
import { edges, REF_SCREEN, screenOf } from './screen.ts';
import { unitOrigin, projection } from '../wrist.ts';
import { wristFeedBounds } from './pickups.ts';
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

test('the wrist distinguishes charging and waiting inside on every control scheme', () => {
  const guide = (step: 'pad' | 'siege' | 'strafe', x: number, age = 0, key = '') =>
    transmatGuide({ step, age, p: { x, z: -101, yaw: Math.PI } }, key === 'touch', key === 'pad');
  assert.equal(guide('pad', 3).action, 'Press E to start charging.');
  assert.equal(guide('pad', 3.45).action, 'Step into the transmat.');
  assert.deepEqual(guide('siege', 0, 20), {
    order: 'Defend the transmat',
    action: 'Panthers behind you.',
    hint: 'Fletcher in 3 s.',
  });
  assert.equal(guide('strafe', 2.38).order, 'Return to the ring');
  assert.deepEqual(guide('strafe', 2.37, 4.1), {
    order: 'Hold at the ring',
    action: 'Fletcher overhead.',
    hint: 'Pass ends in 2.2 s.',
  });
  assert.equal(guide('pad', 0, 0, 'touch').action, 'Tap Use to start charging.');
  assert.equal(guide('pad', 0, 0, 'pad').action, 'Press A to start charging.');
});

// Exercise the real HUD and its controls without asking Node to decode browser-only textures.
const pictures = new Map([
  ['../arms/sheets.ts', 'export const ARMORY={glyphs:{}},iconAtlas={}'],
  ['./elsewhere.ts', 'export const Arms={draw(){}},Hostiles={},Raum={},Keel={},Crew={portrait(){}},Wreck={}'],
  ['../itemArt.ts', 'export function drawItem(){}'],
  ['../arms/ordnanceArt.ts', 'export function ordnanceIcon(){}'],
]);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../arms/ordnanceArt.ts' && !context.parentURL?.endsWith('/scene/hud.ts'))
      return next(specifier, context);
    const source = pictures.get(specifier);
    return source ? { url: 'data:text/javascript,' + source, shortCircuit: true } : next(specifier, context);
  },
});
const { hud, returnWarning } = await import('./hud.ts');
const { strikeBottom } = await import('./strikeHud.ts');
const { navigation } = await import('./compass.ts');

function fieldCanvas() {
  const labels: string[] = [];
  const hints: string[] = [];
  const bracket = gearPosition(edges(REF_SCREEN), true);
  let brackets = 0;
  const turns: number[] = [];
  const origins: number[][] = [];
  const ctx = {
    font: '',
    fillText(s: string) {
      labels.push(s);
      // The face and size a prompt says its action in.
      if (ctx.font === '12px Space, sans-serif') hints.push(s);
    },
    measureText: (s: string) => ({ width: s.length * 6 }),
    rotate: (r: number) => turns.push(r),
    translate: (x: number, y: number) => origins.push([x, y]),
    createLinearGradient: () => ({ addColorStop() {} }),
    save() {},
    restore() {},
    fillRect(x: number, y: number, w: number, h: number) {
      if (x === bracket.x - 3 && y === bracket.y - 1 && w === 2 && h === gearRow.height + 2) brackets++;
    },
    beginPath() {},
    closePath() {},
    clip() {},
    drawImage() {},
    stroke() {},
    fill() {},
    moveTo() {},
    lineTo() {},
    scale() {},
    arc() {},
  };
  return { ctx, labels, hints, turns, origins, brackets: () => brackets };
}

test('the intro and chase do not pulse controls over the field or conceal suit and sound captions', () => {
  for (const mode of ['keys', 'pad', 'touch']) {
    const { ctx, hints, labels, origins } = fieldCanvas();
    const p = { x: 0, z: 429, yaw: 0, pitch: 0, hp: 100, stam: 100, motion: { kind: 'ground', height: 0, ledge: 0 } };
    const base = { step: 'search', action: 'idle', p, walls: [], ammo: {}, host: [], sites: [], fx: [], cover: [] };
    const draw = (age: number, more = {}) => {
      labels.length = hints.length = origins.length = 0;
      setFrame({
        ctx,
        screen: REF_SCREEN,
        touchMode: mode === 'touch',
        padMode: mode === 'pad',
        prefs: { steady: true },
        profile: { look: { skin: 1 } },
        g: { cam: { focus: [0, 1, -5] }, project: () => ({ x: 384, y: 216, depth: 2 }) },
        run: { ...base, age, t: age, ...more },
      } as unknown as Frame);
      hud();
      assert.doesNotMatch(labels.join(' '), /Capture mouse|Drag left|Left stick|Steady|Hold click|Hold FIRE|Hold RT/);
    };
    for (const age of [0, 2, 4, 8, 9, 0]) draw(age);
    draw(2, {
      hollow: {
        beat: 2,
        since: 0.6,
        taken: true,
        cuts: 1,
        seals: [],
        threats: 0,
        target: { x: 0, z: 417 },
        signal: 'Signal lost. No carrier.',
      },
    });
    assert.ok(labels.includes('Signal lost') && labels.includes('No carrier.'));
    assert.ok(labels.includes('Knocking in the walls'));
    const chase = {
      step: 'chase',
      pursuit: { ride: 1, raiders: [], pace: 16, marked: null, boom: [0, 0, 3, 0] },
      vehicles: [{ id: 1, frame: 'panther', hp: 100, full: 100, wrecked: null, turret: { locked: false, heat: 0 } }],
    };
    for (const age of [1.01, 3, 7.99, 9, 2]) {
      draw(age, chase);
      assert.ok(
        origins.some(([x, y]) => x === 384 && y === 216),
        'chase reticle stays visible',
      );
    }
  }
});

test('the two intro seals teach the throw and yield the prompt to real mounts', () => {
  const supply = { x: -1.65, z: 304 };
  const sealed = { supply, broken: -1, slots: [], near: -1, taken: -1 };
  const weapon = { foundry: 'Jovian', weapon: 'Horizon', variant: 0, sight: 1, x: -2.92, z: 298.2 } as const;
  const wall = { kind: 'frag', x: -21, z: 196, w: 1.45, d: 5.2, high: 4.83, broken: -1 } as const;
  for (const mode of ['keyboard', 'custom', 'pad', 'touch']) {
    const { ctx, hints, labels, brackets } = fieldCanvas();
    const p = { x: 0, z: 306, yaw: 0, hp: 100, stam: 100, motion: { kind: 'ground', height: 0, ledge: 0 } };
    const run = {
      step: 'search',
      action: 'idle',
      age: 80,
      p,
      walls: [],
      ammo: {},
      host: [],
      sites: [],
      fx: [],
      cover: [],
    };
    const frame = {
      ctx,
      screen: REF_SCREEN,
      touchMode: mode === 'touch',
      padMode: mode === 'pad',
      profile: { look: { skin: 1 } },
      prefs: mode === 'keyboard' ? {} : { customKeys: { standard: { grenade: 'L', interact: 'N' } } },
    };
    function draw(
      state: Pick<Run, 'frags' | 'rack'> &
        Partial<Pick<Run, 'walls' | 'step' | 'action' | 'canFrag'>> & { p?: typeof p },
    ) {
      setFrame({ ...frame, run: { ...run, ...state } } as unknown as Frame);
      hud();
    }
    const key = mode === 'touch' ? 'THROW' : mode === 'pad' ? 'RB' : mode === 'custom' ? 'L' : 'G';
    draw({ frags: 0, rack: sealed });
    assert.match(hints.pop()!, /case for a frag grenade/);
    assert.equal(brackets(), 0);
    draw({ frags: 1, rack: sealed });
    assert.equal(brackets(), 1);
    assert.match(hints.pop()!, /grenade at the cracked weld/);
    assert.ok(labels.includes(key));
    if (mode === 'custom') assert.match(orders()[2], /^L   Throw/);
    labels.length = 0;
    const west = { step: 'breach' as const, frags: 1, p: { ...p, x: -14, z: 196, yaw: -Math.PI / 2 }, walls: [wall] };
    draw(west);
    assert.equal(brackets(), 2);
    assert.match(hints.pop()!, /grenade at the orange X/);
    assert.ok(labels.includes(key));
    draw({ ...west, p: { ...west.p, x: -18 } });
    assert.match(labels.join(' '), /Back up to the yellow line/);
    hints.length = 0;
    labels.length = 0;
    draw({ ...west, canFrag: false });
    assert.ok(!labels.includes(key));
    assert.equal(brackets(), 2);
    draw({ ...west, action: 'frag', canFrag: false });
    assert.equal(hints.length, 0);
    draw({ ...west, action: 'frag', canFrag: false, p: { ...west.p, x: -16 } });
    assert.deepEqual(hints.splice(0), ['Back up! Live grenade.']);
    draw({ ...west, walls: [{ ...wall, broken: 0 }] });
    assert.equal(hints.length, 0);
    assert.equal(brackets(), 2);
    // The same HUD must still draw a real prompt when the room offers a weapon.
    draw({ frags: 0, p: { ...p, x: -2, z: 298 }, rack: { ...sealed, broken: 2, near: 0, slots: [weapon] } });
    assert.equal(hints.length, 1, mode);
    assert.match(hints[0]!, /Take Horizon/);
    if (mode === 'custom') {
      assert.ok(labels.includes('N'));
      assert.match(orders()[2], /^N   Take Horizon/);
    }
  }
});

test('the wrist and the field hint send a pilot who backed away to the marked drop lane', () => {
  for (const [z, outside] of [
    [-44, true],
    [-47.25, false],
    [-52.9, false],
    [-53, true],
  ] as const) {
    const { ctx, hints } = fieldCanvas();
    const p = { x: 0, z, yaw: 0, hp: 100, stam: 100 };
    const run = { step: 'throw', age: 20, p, walls: [], ammo: {}, host: [], sites: [], fx: [], cover: [] };
    setFrame({ run, ctx, screen: REF_SCREEN, profile: { look: { skin: 1 } }, prefs: {} } as unknown as Frame);
    hud();
    const [order, stops, action] = orders();
    assert.equal(stops[0]!.z, -50);
    assert.equal(order, outside ? 'Reach the drop zone' : 'Call the Gatling');
    assert.deepEqual(hints, outside ? [action] : []);
  }
});

test('the field plate follows the real Gatling shortcut inside the lane, and clears for flight', () => {
  for (const [mode, binding, action, ordnanceMode, key] of [
    ['keys', 'TAP Q', 'Press 1 to call Gatling', 'toggle'],
    ['keys', 'HOLD Q', 'Press 1 to call Gatling', 'hold'],
    ['keys', 'TAP L', 'Press 1 to call Gatling', 'toggle', 'L'],
    ['keys', 'HOLD L', 'Press 1 to call Gatling', 'hold', 'L'],
    ['pad', 'HOLD D-PAD ↑', 'Press A to call Gatling'],
    ['touch', 'ORBITALS', 'Tap Gatling'],
  ] as const) {
    for (const screen of [
      REF_SCREEN,
      screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] }),
      screenOf({ width: 2048, height: 1536, ratio: 2 }),
      screenOf({ width: 3440, height: 1440, ratio: 1 }),
    ]) {
      const { ctx, hints, labels, origins } = fieldCanvas();
      const p = { x: 0, z: -48, yaw: 0, hp: 100, stam: 100 };
      const support = { selected: 0, available: [true, false, false, false], cooldown: [0, 0, 0, 0] };
      const run = {
        step: 'throw',
        age: 20,
        t: 20,
        action: 'idle',
        support,
        p,
        walls: [],
        ammo: {},
        host: [],
        sites: [],
        fx: [],
        cover: [],
      };
      const frame = {
        run,
        ctx,
        screen,
        profile: { look: { skin: 1 } },
        prefs: { ordnanceMode, customKeys: key && { standard: { orbitals: key } } },
        touchMode: mode === 'touch',
        padMode: mode === 'pad',
      };
      setFrame(frame as unknown as Frame);
      hud();
      assert.deepEqual(hints.splice(0), [action]);
      assert.ok(labels.includes(binding));
      if (key) assert.equal(orders()[3], ordnanceMode === 'hold' ? 'Hold L and press 1.' : 'Tap L, then press 1.');
      const edge = edges(screen);
      assert.ok(
        origins.some(([x = 0, y]) => x >= 233 + edge.l && y === 365 + edge.b),
        'clear of the equipment slots',
      );
      setFrame({ ...frame, run: { ...run, step: 'inbound', action: 'throw', age: 0.24 } } as unknown as Frame);
      hud();
      assert.deepEqual(hints, []);
    }
  }
});

test('the final boarding instruction wins over nearby field supplies on the live plate', () => {
  const { ctx, hints } = fieldCanvas();
  const p = { x: 0, z: -32, yaw: 0, hp: 100, stam: 100 };
  const support = {
    selected: 0,
    available: [false, false, false, false],
    cooldown: [0, 0, 0, 0],
    crate: { x: 0, z: -32, near: true },
  };
  const run = {
    step: 'operation',
    action: 'idle',
    age: 20,
    t: 20,
    p,
    support,
    walls: [],
    ammo: {},
    host: [],
    sites: [],
    fx: [],
    cover: [],
  };
  for (const phase of ['ready', 'closing']) {
    const task = { ...sortie, exit: { ...exit, phase, clock: 3, span: 15 } };
    setFrame({
      run: { ...run, sortie: task },
      ctx,
      screen: REF_SCREEN,
      profile: { look: { skin: 1 } },
      prefs: {},
    } as unknown as Frame);
    hud();
    assert.equal(hints.shift(), phase === 'ready' ? 'Resupply' : 'Get inside the ring');
  }
});

test('backtracking keeps the next bend on both instruments until the vault, then leads through the airlock', () => {
  const p = { x: 5, z: 49, yaw: 0 };
  const run = { step: 'vault', age: 10, p, walls: [], host: [], sites: [], cover: [] } as unknown as Run;
  setFrame({ run, screen: REF_SCREEN, profile: {} } as unknown as Frame);
  const target = () => orders()[1][0]!;
  const compass = () => navigation(run).waypoints[0]!;
  assert.deepEqual(target().path.slice(0, 2), [
    [5, 44],
    [-4, 34],
  ]);
  assert.deepEqual(target().path.at(-1), [0, -55]);
  assert.equal(compass().bearing, 0);
  assert.equal(compass().distance, Math.ceil(target().distance));

  run.step = 'throw';
  p.x = 0;
  p.z = -44.97;
  assert.deepEqual(target().path[0], [0, -45]);
  p.z = -45.15;
  assert.equal(compass().bearing, 0, 'no backward pin after walking past a bend');
  assert.deepEqual(target().path[0], [0, -48]);

  run.step = 'exit';
  p.x = 7;
  p.z = -79;
  assert.deepEqual(target().path[0], [1.9, -79.74]);
  assert.equal(compass().bearing, Math.atan2(1.9 - p.x, p.z + 79.74));
  p.x = 0;
  p.z = -84.7;
  assert.ok(target().z < -85.1 && target().z >= -86);
  assert.equal(compass().bearing, 0, 'keep walking until the room triggers the exit');
});

test('one needle inside the wave rail, with no world projection, even facing away on a notched phone', () => {
  const screen = screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] });
  const edge = edges(screen);
  const { ctx, labels, turns, origins } = fieldCanvas();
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

  // The ring takes deliveries after the pass. It cannot extract the squad.
  labels.length = 0;
  run.step = 'strafe';
  run.age = 4.1;
  hud();
  assert.ok(labels.includes('FLETCHER / TIME LEFT'));
  assert.ok(labels.includes('2.2 S'));
  assert.ok(labels.includes('Hold until Fletcher clears the yard'));
  assert.equal(orders()[3], 'Pass ends in 2.2 s.');
});

test('the return arrow follows the camera on foot and the soldier on the wrist, clear of the sights', () => {
  const phone = screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] });
  const notched = { width: 768, height: 432, safe: [10, 50, 35, 22] as const };
  const tablet = screenOf({ width: 1024, height: 768, ratio: 1 });
  const wide = screenOf({ width: 3440, height: 1440, ratio: 1 });
  for (const screen of [REF_SCREEN, phone, notched, tablet, wide]) {
    for (const wrist of [true, false]) {
      const { ctx, labels, turns, origins } = fieldCanvas();
      const edge = edges(screen);
      const p = { hp: 100, yaw: Math.PI / 2 };
      const clock = { left: 9.98, span: 10, bearing: Math.PI / 2 };
      const run = { p, returnToArea: clock, works: [{}] };
      const frame = {
        ctx,
        screen,
        run,
        g: { cam: { yaw: 0 } },
        touchMode: screen === phone || screen === notched,
        padMode: screen === wide,
      };
      setFrame(frame as unknown as Frame);
      returnWarning(wrist);
      assert.deepEqual(turns, [wrist ? 0 : Math.PI / 2]);
      assert.ok(labels.includes('Return to mission area') && labels.includes('10 s'));
      const top = origins[0]![1]!;
      if (wrist) {
        const [, y] = unitOrigin(edge);
        const feed = wristFeedBounds(edge);
        assert.ok(top >= y + projection.bottom + 5 && top + 34 < 432 + edge.b);
        // The reading and final padding extend 5 + 9 + 24 + 10 pixels past the arrow's pivot.
        assert.ok(origins[0]![0]! + origins[1]![0]! + 48 < feed.right - feed.width * feed.scale);
      } else assert.ok(top > strikeBottom() && top + 34 < 216 + edge.y);
      if (!wrist) {
        origins.length = 0;
        setFrame({ ...frame, run: { ...run, works: [] } } as unknown as Frame);
        returnWarning(wrist);
        assert.ok(origins[0]![1]! + 34 <= 216 + edge.y - 55, 'over the arc of a hit from ahead');
        origins.length = 0;
        const theater = { event: 2, started: 60, target: 0, x: 0, z: 0 };
        const conquest = { theater, t: 62, won: null, outcome: null };
        setFrame({ ...frame, run: { ...run, p: { ...p, x: 3, z: 0 }, works: [], conquest } } as unknown as Frame);
        returnWarning(wrist);
        assert.ok(origins[0]![1]! > strikeBottom(), 'under the arrow out of a Fleetfall');
        setFrame(frame as unknown as Frame);
      }
      labels.length = 0;
      p.hp = 0;
      returnWarning(wrist);
      assert.equal(labels.length, 0);
    }
  }
});
