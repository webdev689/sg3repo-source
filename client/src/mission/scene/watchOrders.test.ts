import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionState } from '../../rules/mission.ts';
import type { Run } from '../run.ts';
import { navigation } from './compass.ts';
import { Wrist } from '../wrist.ts';
import { setFrame, type Frame } from './frame.ts';
import { screenOf } from './screen.ts';
import { activeStop, orders } from './watchOrders.ts';

const controls = [
  ['keys', 'Press E', 'Press Space', 'Tap Q, then press 1.', 'Tap Q.', 'Press 3'],
  ['pad', 'Press A', 'Press LB', 'Hold D-pad up and press A.', 'Tap D-pad up.', 'Hold B'],
  ['touch', 'Tap Use', 'Tap Climb', 'Tap Orbitals, then Gatling.', 'Tap Cast.', 'Tap Sheathe'],
] as const;

function scene(
  step: Run['step'],
  x: number,
  z: number,
  mode = 'keys',
  prefs: Pick<Frame['prefs'], 'keyPreset' | 'ordnanceMode' | 'customKeys'> = {},
) {
  const run = {
    step,
    age: 35,
    p: { x, z, yaw: 0 },
    furthestZ: z,
    frags: 2,
    walls: [],
    sites: [],
    cover: [],
    host: [],
    ordnance: 'locked',
  } as unknown as Run;
  const screen = screenOf({ width: 844, height: 390, ratio: 1, safe: [0, 31, 12, 31] });
  setFrame({
    run,
    profile: {},
    prefs,
    screen,
    touchMode: mode === 'touch',
    padMode: mode === 'pad',
  } as unknown as Frame);
  return run;
}

const wall = (kind: 'frag' | 'mantle' | 'climb', x: number, z: number) => ({
  kind,
  x,
  z,
  w: 1.45,
  d: 5.2,
  high: 1.84,
  broken: -1,
});

const station = (x: number, z: number, radius = 2.8) => ({ x, z, radius, linked: false, progress: 0, alerted: true });

test('the selected breaker gets the right instruction, even when the other one is sealed or already reset', () => {
  for (const [mode, use, climb] of controls) {
    const run = scene('breach', -16, 196, mode);
    const seal = wall('frag', -21, 196);
    run.walls = [seal, wall('mantle', 21, 196)];
    const east = station(26, 196);
    run.sites = [station(-26, 196), east];
    const wrist = new Wrist();
    const snapshot = run as unknown as MissionState;
    assert.ok(wrist.input('m', snapshot));
    assert.ok(wrist.input(mode === 'touch' ? 'focusB' : 'down', snapshot));
    const read = () => orders(wrist.tracked(run));
    assert.deepEqual(activeStop(read()[1], wrist.tracked(run)), { active: 1, pinned: true });
    assert.equal(read()[2], climb + ' at the yellow rail.');
    assert.match(read()[3], /east breaker/);
    run.p.x = 23;
    assert.equal(read()[2], 'Step inside the east ring.');
    assert.doesNotMatch(read()[1][1]!.hint, /Climb/);
    run.p.x = 26;
    assert.equal(read()[2], use + ' to reset the east breaker.');
    seal.broken = 1;
    east.linked = true;
    assert.deepEqual(activeStop(read()[1], wrist.tracked(run)), { active: 0, pinned: false });
    assert.equal(read()[2], 'Step inside the west ring.');
    assert.equal(read()[3], use + ' to reset the west breaker.');
    run.p.x = -26;
    assert.equal(read()[2], use + ' to reset the west breaker.');
    const [, , action, hint] = read();
    assert.doesNotMatch(action + ' ' + hint, /climb|rail|frag|seal/i);
  }
});

test('the west recorder loses progress and the east recorder pauses, even with one recording already copied', () => {
  const run = scene('survivors', -17, 70);
  run.walls = [wall('climb', -21, 70), wall('climb', 21, 70)];
  const west = station(-26, 70, 3.5),
    east = station(24.7, 74, 3.5);
  run.sites = [west, east];
  assert.match(orders()[2], /Space.*ledge/);
  assert.match(orders()[3], /5 s/);
  assert.match(orders(1)[3], /moving ring/);
  run.p.x = -22.5;
  assert.equal(orders()[2], 'Enter the west ring.');
  run.p.x -= 0.01;
  assert.match(orders()[2], /Stay inside/);
  west.progress = 0.42;
  run.p.x = -22.5;
  assert.match(orders()[3], /losing progress/);
  assert.match(orders()[1][0]!.hint, /Losing sync.*42%/);
  west.linked = true;
  east.progress = 0.5;
  east.z = 70;
  assert.match(orders(0)[2], /Catch up/);
  assert.match(orders(0)[1][1]!.hint, /Paused.*50%/);
  run.p.x = east.x;
  assert.match(orders()[2], /Follow the moving ring/);
  assert.match(orders()[1][1]!.hint, /Copying.*50%/);
});

test('the Codex never sends the recruit through an exit while another wave is due', () => {
  for (const step of ['breach', 'survivors'] as const) {
    const run = scene(step, 0, step === 'breach' ? 196 : 70);
    run.sites = [-26, 26].map((x) => ({ ...station(x, run.p.z), linked: true }));
    run.host = [{ x: -10, z: run.p.z, t: -0.1, hp: 2 }] as unknown as Run['host'];
    assert.deepEqual(orders().slice(0, 2), ['Clear the area', []]);
    assert.deepEqual(navigation(run).waypoints, []);
    run.host[0]!.t = 0;
    assert.equal(orders()[1][0]!.title, 'Nearest contact');
    assert.equal(navigation(run).waypoints[0]?.threat, 'contact');
    run.host[0]!.hp = 0;
    assert.equal(orders()[0], step === 'breach' ? 'Reach quarantine' : 'Reach the drop zone');
    assert.equal(navigation(run).waypoints[0]?.id, 0);
  }
});

test('live enemy advice on the wrist follows the two actual strafe bindings and never advertises a demonstration', () => {
  for (const [mode, keys] of [
    ['keys', 'O / L'],
    ['pad', 'Left stick'],
    ['touch', 'Drag left side'],
  ] as const) {
    const prefs = { customKeys: { standard: { left: 'O', right: 'L' } } };
    const run = scene('survivors', -17, 16, mode, prefs);
    run.sites = [-26, 26].map((x) => ({ ...station(x, 70), linked: true }));
    run.host = [{ x: -17, z: 7, hp: 3, t: 0, shrike: { phase: 'charge' } }] as unknown as Run['host'];
    assert.equal(orders()[3], keys + '   Sidestep the Shrike’s bolt');
    // The glass encounter is on the way to the archive. A Flicker at a
    // recorder is a guard and must keep the clearance order on the wrist.
    const gallery = scene('survivors', 11, 150, mode, prefs);
    gallery.sites = [-26, 26].map((x) => station(x, 70));
    const marker = { x: 11, z: 143, hp: 3, t: 0 };
    gallery.host = [{ ...marker, flicker: { state: 'charge', demo: false } }] as unknown as Run['host'];
    assert.equal(orders()[3], keys + '   Sidestep when the beam locks');
    for (const change of [
      { state: 'listen', demo: false },
      { state: 'charge', demo: true },
    ]) {
      gallery.host = [{ ...marker, flicker: change }] as unknown as Run['host'];
      assert.equal(orders()[3], 'Arrows point uphill.');
    }
  }
});

test('the roof encounter keeps the drop zone on the Codex and compass while the HUD tracks the Shrike', () => {
  for (const [mode] of controls) {
    const run = scene('survivors', -17, 16, mode);
    run.sites = [-26, 26].map((x) => ({ ...station(x, 70), linked: true }));
    const before = orders();
    const pins = navigation(run).waypoints;
    assert.equal(before[0], 'Reach the drop zone');
    assert.equal(pins.length, 1);
    const wing = { x: -17.5, z: 7, hp: 3, t: -0.1, shrike: { phase: 'cruise' } };
    run.host = [wing] as unknown as Run['host'];
    assert.deepEqual(orders(), before);
    assert.deepEqual(navigation(run).live, []);
    wing.t = 0;
    assert.deepEqual(orders().slice(0, 3), before.slice(0, 3));
    assert.match(orders()[3], /Shrike/);
    assert.deepEqual(navigation(run).waypoints, pins);
    assert.deepEqual(navigation(run).live, [wing]);
    wing.hp = 0;
    assert.deepEqual(orders(), before);
    assert.deepEqual(navigation(run).waypoints, pins);
    assert.deepEqual(navigation(run).live, []);
  }
});

test('a nearer optional flight never hides a mandatory guard or discloses a staged one', () => {
  const run = scene('survivors', 0, 70);
  run.sites = [-26, 26].map((x) => ({ ...station(x, 70), linked: true }));
  const guard = { x: 9, z: 70, hp: 2, t: -1 };
  run.host = [{ x: -3, z: 70, hp: 3, t: 1, shrike: {} }, guard] as unknown as Run['host'];
  assert.deepEqual(orders().slice(0, 2), ['Clear the area', []]);
  assert.deepEqual(navigation(run).waypoints, []);
  guard.t = 0;
  assert.equal(orders()[1][0]!.x, guard.x);
  assert.equal(navigation(run).waypoints[0]?.distance, guard.x);
  guard.hp = 0;
  assert.equal(orders()[0], 'Reach the drop zone');
  assert.equal(navigation(run).waypoints[0]?.threat, undefined);
});

test('the Codex separates keyboard layout from how the orbital list is opened', () => {
  for (const ordnanceMode of ['toggle', 'hold'] as const) {
    for (const keyPreset of ['standard', 'close', 'classic'] as const) {
      const run = scene('throw', 0, -48, 'keys', { ordnanceMode, keyPreset });
      assert.equal(orders()[3], ordnanceMode === 'hold' ? 'Hold Q and press 1.' : 'Tap Q, then press 1.');
      run.blade = { drawn: true } as NonNullable<Run['blade']>;
      assert.ok(orders()[2].includes(keyPreset === 'classic' ? 'Press Z' : 'Press 3'));
    }
  }
});

test('the drop distinguishes choosing, casting, flight and pickup on all three controls', () => {
  for (const [mode, use, , call, cast, sheathe] of controls) {
    const run = scene('throw', 0, -48, mode);
    assert.equal(orders()[3], call);
    run.blade = { drawn: true } as NonNullable<Run['blade']>;
    assert.ok(orders()[2].includes(sheathe));
    delete run.blade;
    run.ordnance = 'ready';
    assert.equal(orders()[3], cast);
    run.step = 'inbound';
    assert.deepEqual(orders().slice(0, 2), ['Track the drop', []]);
    run.thrown = { x: 1, z: -51 } as Run['thrown'];
    assert.equal(orders()[1][0]!.z, -51);
    const [, , action, hint] = orders();
    assert.doesNotMatch(action + ' ' + hint, /equip|collect|transmat/i);
    run.step = 'heavy';
    assert.equal(orders()[3], use + ' to equip it.');
  }
});

test('the Bulwark objective advances as each shoulder breaks and the relay uses the correct control', () => {
  const run = scene('boss', 0, -53);
  const boss = { kind: 'bulwark', x: 1, z: -70, t: 1, hp: 60, mask: 0 };
  run.host = [boss] as unknown as Run['host'];
  for (const [mask, target] of [
    [0, /both shoulders/],
    [1, /last amber shoulder/],
    [2, /last amber shoulder/],
    [3, /core.*chest/],
  ] as const) {
    boss.mask = mask;
    assert.match(orders()[2], target);
    assert.match(orders()[3], /marked ground/);
  }
  for (const [mode, use] of controls) {
    const field = scene('pad', 34, -129, mode);
    field.sites = [station(-36, -114, 3.15), station(34, -129, 3.15)];
    assert.equal(orders()[2], use + ' to link the east relay.');
    assert.equal(orders(0)[3], use + ' to link the west relay.');
  }
});
