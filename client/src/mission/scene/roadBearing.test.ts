import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { gearPosition, gearRow } from '../arms/hud.ts';
import type { Run } from '../run.ts';
import { approach } from '../field/pantherDrive.ts';
import { pantherLine } from '../../platform/panthers.ts';
import { roadBearing, roadCall, transmatGuide } from './guidance.ts';
import { orders } from './watchOrders.ts';
import { edges, REF_SCREEN, screenOf } from './screen.ts';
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

test('the wrist and pause snapshots distinguish charging and waiting inside on every control scheme', () => {
  const guide = (step: 'pad' | 'siege' | 'strafe', x: number, age = 0, key = '') =>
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
  assert.equal(guide('pad', 0, 0, 'touch').action, 'Tap Use to start charging.');
  assert.equal(guide('pad', 0, 0, 'pad').action, 'Press A to start charging.');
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
    stroke() {},
    fill() {},
    moveTo() {},
    lineTo() {},
    scale() {},
    arc() {},
  };
  return { ctx, labels, hints, turns, origins, brackets: () => brackets };
}

test('the two intro seals teach the throw and yield the prompt to real mounts', () => {
  const supply = { x: -1.65, z: 304 };
  const sealed = { supply, broken: -1, slots: [], near: -1, taken: -1 };
  const weapon = { foundry: 'Jovian', weapon: 'Horizon', variant: 0, sight: 1, x: -2.92, z: 298.2 } as const;
  const wall = { kind: 'frag', x: -21, z: 196, w: 1.45, d: 5.2, high: 4.83, broken: -1 } as const;
  for (const mode of ['keyboard', 'pad', 'touch']) {
    const { ctx, hints, labels, brackets } = fieldCanvas();
    const p = { x: 0, z: 306, yaw: 0, hp: 100, stam: 100 };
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
      prefs: {},
    };
    function draw(
      state: Pick<Run, 'frags' | 'rack'> &
        Partial<Pick<Run, 'walls' | 'step' | 'action' | 'canFrag'>> & { p?: typeof p },
    ) {
      setFrame({ ...frame, run: { ...run, ...state } } as unknown as Frame);
      hud();
    }
    const key = mode === 'touch' ? 'THROW' : mode === 'pad' ? 'RB' : 'G';
    draw({ frags: 0, rack: sealed });
    assert.match(hints.pop()!, /case for a frag grenade/);
    assert.equal(brackets(), 0);
    draw({ frags: 1, rack: sealed });
    assert.equal(brackets(), 1);
    assert.match(hints.pop()!, /grenade at the cracked weld/);
    assert.ok(labels.includes(key));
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
  }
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
});
