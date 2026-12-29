import { PIECE } from '../mission/ordnance/clock.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionState } from '../rules/mission.ts';
import type { Host, Run } from '../mission/run.ts';
import { marked } from '../mission/ordnance/warnings.ts';
import { broughtMission, landed } from './deploymentForTests.ts';
import { controls, hear } from './controls.ts';
import { edge } from '../mission/scene/frame.ts';
import type { InputEvent } from '../platform/input.ts';
import { pieceOf } from '../platform/ordnance.ts';
import { orbitalLayout, orbitalSlots, orbitalStatus } from '../mission/scene/quickOrbitals.ts';
import { biggest, settled, strikeCue, strikeResult, wayOut } from '../mission/scene/strikeCue.ts';
import { touchButtons } from '../mission/scene/touch.ts';
import { landedPrompt } from '../mission/scene/supportCue.ts';
import { key, padOf, painted, pointer, shellAt, VIEW } from './shellForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const FOUR = ['beam', 'barrage', 'railcannon', 'strafe'];
const status = (run: MissionState, id: keyof typeof PIECE) => orbitalStatus(run, PIECE[id]);

test('each piece brought is thrown by its own key and waits as long as the vessel shows', () => {
  for (const [row, id] of (['beam', 'barrage', 'railcannon', 'strafe'] as const).entries()) {
    const { mission, state } = broughtMission(MODULE, FOUR);
    const { shell } = shellAt('operation', state(), false);
    const tick = () => {
      mission.tick(shell.take());
      shell.stepped(state(), mission.events());
      return state();
    };
    assert.deepEqual(
      orbitalSlots({ ...state(), profile: {} }),
      FOUR.map((name) => PIECE[name as 'beam']),
    );
    const code = String(row + 1);
    hear(shell, [key('q'), key(code), key(code, false), key('q', false)], VIEW);
    assert.equal(tick().support?.selected, PIECE[id]);
    assert.equal(tick().support?.flight?.slot, PIECE[id]);
    assert.equal(status(state(), id), 'INBOUND');
    for (let i = 0; i < 100; i++) mission.tick();
    assert.equal(state().works?.[0]?.slot, PIECE[id]);
    const left = state().brought![row]!.wait;
    const wait = pieceOf(PIECE[id])?.ranks[0]?.wait;
    assert.ok(wait, `${id} has a rank one wait`);
    assert.ok(Math.abs(wait - left - 101 / 60) < 1e-9, `${id}: ${left} s left of ${wait}`);
  }
});

test('a mission is played at the ranks the vessel has, and what is said of a barrage follows its own', () => {
  const ordnance = { barrage: 4, strafe: 3, boost: 3 };
  const intro = { seed: 7, vessel: 'Rook', livery: 0, commander: true, rack: 8, modules: 63, ordnance };
  const armory = { foundry: 'Dorset', variant: 8, sight: 0 };
  const file = { version: 3, alias: 'Mercer', save: 'orbit', cleared: true, starter: 'Dorset', armory, intro };
  const { rules } = landed(MODULE, file, FOUR);
  const state = () => rules.state()!;
  const passes = (run: MissionState) => run.brought!.map(({ left }) => left);
  assert.deepEqual(passes(state()), [3, undefined, undefined, 4]);
  assert.equal(state().p.motion?.takes, undefined, 'the rank of a pack left aboard gives no movement bonus');
  rules.tick({ acts: [{ call: 'barrage' }] });
  rules.tick({ acts: ['ordnance'] });
  assert.ok(Math.abs(state().support!.flight!.reach! - 30.6) < 1e-9, 'the ring is drawn as wide as the shells fall');
  for (let i = 0; i < 100; i++) rules.tick();
  const [work] = state().works!;
  assert.deepEqual([work!.salvos, work!.rounds!.length], [6, 18]);
  const first = { ...work!, salvos: 5 };
  assert.ok(Math.abs(settled(work!) - settled(first) - 4.5) < 1e-9, 'it is at work a salvo longer');
  assert.equal(strikeCue({ works: [{ ...work!, age: 12 }] })?.state, 'SALVO 1 OF 6');
  // Its harm ends as much nearer the beacon.
  const beside = (far: number) => wayOut(work!, { x: work!.x + far, z: work!.z });
  assert.deepEqual([beside(37.7) !== null, beside(37.9)], [true, null]);
});

test('a Boost pack stays at the beacon until taken, with a separate delivery timer and jump recharge', () => {
  const intro = { seed: 7, vessel: 'Rook', livery: 0, commander: true, rack: 8, modules: 63, ordnance: { boost: 3 } };
  const armory = { foundry: 'Dorset', variant: 8, sight: 0 };
  const file = {
    version: 3,
    alias: 'Mercer',
    save: 'orbit',
    cleared: true,
    starter: 'Dorset',
    armory,
    intro,
    boostPack: true,
  };
  const { rules } = landed(MODULE, file, ['boost', 'gatling', 'supply', 'artillery']);
  const state = () => rules.state()!;
  assert.ok(!state().profile.boostPack, 'no pack from the old intro save');
  assert.equal(state().p.motion?.takes, undefined);
  const { yaw } = state().p;
  rules.tick({ acts: [{ call: 'boost' }], look: [yaw, -0.9] });
  rules.tick({ acts: ['ordnance'] });
  assert.equal(status(state(), 'boost'), 'INBOUND');
  for (let i = 0; i < 230; i++) rules.tick();
  assert.equal(state().landed?.[0]?.slot, PIECE.boost);
  assert.equal(status(state(), 'boost'), '6:12');
  for (let i = 0; i < 220 && !state().landed?.[0]?.near; i++) rules.tick({ look: [yaw, -0.9], z: 1 });
  const arrived = state();
  assert.ok(!arrived.profile.boostPack);
  assert.equal(landedPrompt('E', arrived, arrived.profile), 'E   Take the Boost pack');
  rules.tick({ acts: ['use'] });
  assert.equal(state().profile.boostPack, true);
  assert.equal(state().p.motion?.takes, 12);
  assert.ok(!state().landed?.length);
  for (let i = 0; i < 60; i++) rules.tick();
  rules.tick({ acts: ['jump'] });
  for (let i = 0; i < 5; i++) rules.tick();
  rules.tick({ acts: ['jump'] });
  assert.equal(state().p.motion?.kind, 'boost');
  assert.equal(state().p.motion?.recharge, 150);
  assert.ok(!state().brought![0]!.ready, 'boosting does not restore another delivery');
});

/** A mission played through the shell, with what the hand is doing after each tick. */
function played() {
  const { mission, state } = broughtMission(MODULE, FOUR);
  const { shell } = shellAt('operation', state(), false);
  const tick = (times = 1) => {
    for (let i = 0; i < times; i++) {
      mission.tick(shell.take());
      shell.stepped(state(), mission.events());
    }
    const { action, act, support } = state();
    return { action, act: Math.round(act * 100) / 100, armed: support?.selected, thrown: support?.flight?.slot };
  };
  return { shell, tick };
}
const RAISED = { action: 'throw', act: 0.24, armed: PIECE.beam, thrown: undefined };

test('a key held keeps the beacon up to aim, letting go throws it, and the right button puts it away', () => {
  const { shell, tick } = played();
  hear(shell, [key('q'), key('1'), key('q', false)], VIEW);
  assert.deepEqual(tick(90), RAISED);
  assert.equal(shell.orbitalsOpen, false);
  hear(shell, [key('1', false)], VIEW);
  assert.equal(tick().thrown, PIECE.beam);

  const other = played();
  hear(other.shell, [key('q'), key('1')], VIEW);
  other.tick(30);
  hear(other.shell, [pointer('down', 'mouse', 300, 200, 2)], VIEW);
  assert.deepEqual([other.tick().action, other.tick().armed], ['equip', 0]);
  hear(other.shell, [key('1', false), key('q', false), pointer('up', 'mouse', 300, 200, 2)], VIEW);
  assert.deepEqual([other.tick(60).action, other.shell.quick.active], ['idle', false]);
});

test('the finger that chose a call aims it and throws it as it lifts, and a lost finger puts it away', () => {
  for (const lost of [false, true]) {
    const { shell, tick } = played();
    painted(shell);
    const layout = orbitalLayout(edge, true, [PIECE.beam]);
    hear(shell, [pointer('down', 'touch', layout.right - 20, layout.top + 8, 0, 4)], VIEW);
    hear(shell, [pointer('up', 'touch', layout.right - 20, layout.top + 8, 0, 4)], VIEW);
    assert.ok(shell.orbitalsOpen);
    const row = layout.top + layout.height + 12;
    hear(shell, [pointer('down', 'touch', layout.left + 40, row, 0, 5)], VIEW);
    assert.deepEqual(tick(60), RAISED);
    const { yaw } = shell.run!.p;
    hear(shell, [pointer('move', 'touch', layout.left - 60, row, 0, 5)], VIEW);
    tick();
    assert.ok(shell.run!.p.yaw < yaw - 0.1, 'sliding the finger turns the look');
    painted(shell);
    assert.ok(!touchButtons().some(([label]) => label === 'CAST'));
    if (lost) hear(shell, [{ kind: 'pointer', phase: 'lost', id: 5 } as InputEvent], VIEW);
    else hear(shell, [pointer('up', 'touch', layout.left - 60, row, 0, 5)], VIEW);
    assert.deepEqual([tick().thrown, tick(2).armed], [lost ? undefined : PIECE.beam, 0]);
  }
});

test('a pad’s face button holds the beacon up too, and its left trigger puts it away', () => {
  for (const away of [false, true]) {
    const { shell, tick } = played();
    const hold = (...buttons: number[]) => controls(shell, padOf(buttons));
    hold(12);
    hold(12, 0);
    assert.deepEqual(tick(60), RAISED);
    hold(0);
    assert.deepEqual(tick(30), RAISED, 'the d-pad can go');
    if (away) hold(0, 6);
    else hold();
    assert.deepEqual([tick().thrown, tick(2).armed], [away ? undefined : PIECE.beam, 0]);
  }
});

test('a beacon held up as the game pauses is put away once it goes on', () => {
  const { shell, tick } = played();
  hear(shell, [key('q'), key('1')], VIEW);
  tick(30);
  shell.resetInput();
  assert.deepEqual([tick().armed, tick(30).action], [0, 'idle']);
});

test('the railcannon’s aim shows the biggest creature near the beacon, and never a nest', () => {
  const foe = (id: number, kind: string, x: number, full: number) =>
    ({ id, kind, x, z: 0, hp: full, full, appearance: 1 }) as unknown as Host;
  const host = [foe(1, 'nest', 1, 900), foe(2, 'husk', 3, 60), foe(3, 'skitter', 0, 20), foe(4, 'husk', 2, 60)];
  assert.equal(biggest(host, { x: 0, z: 0 }, 10)?.id, 4);
  assert.equal(biggest(host.slice(0, 1), { x: 0, z: 0 }, 10), null);
});

test('the readout says what a strike is doing from the aim to what it did, in the rules’ own time', () => {
  const said = (id: keyof typeof PIECE) => {
    const { mission, state } = broughtMission(MODULE, [id, ...FOUR.filter((one) => one !== id)].slice(0, 4));
    const states: string[] = [];
    let [bar, deeds] = [1, 0];
    mission.tick({ acts: [{ call: id }] });
    for (let i = 0; i < 60 * 45; i++) {
      const run = state();
      const cue = strikeCue(run);
      if (cue && states.at(-1) !== cue.state) states.push(cue.state);
      if (cue) assert.ok(cue.full >= 0 && cue.full <= 1, `${id} ${cue.state}: ${cue.full}`);
      bar = cue?.full ?? bar;
      if (strikeResult(run.works)) deeds++;
      mission.tick(i === 1 ? { acts: ['ordnance'] } : {});
    }
    assert.ok(deeds > 60, `${id} says what it did`);
    return states;
  };
  const thrown = ['AIMING', 'THROWING', 'BEACON OUT'];
  assert.deepEqual(said('artillery'), [...thrown, 'INCOMING']);
  assert.deepEqual(said('strafe'), [...thrown, 'INCOMING', 'FIRING', 'INCOMING']);
  assert.deepEqual(said('beam'), [...thrown, 'CHARGING', 'FIRING']);
  assert.deepEqual(said('railcannon'), [...thrown, 'AIMING', 'FIRED']);
  const salvos = [1, 2, 3, 4, 5].map((salvo) => `SALVO ${salvo} OF 5`);
  assert.deepEqual(said('barrage'), [...thrown, 'FIRING IN', ...salvos]);
  assert.deepEqual(said('walking'), [...thrown, 'FIRING IN', ...salvos]);
});

test('a railcannon says that a roof saved the enemy it locked onto, and not that nobody was there', () => {
  const over = { slot: PIECE.railcannon, x: 0, y: 0, z: 0, yaw: 0, seed: 1 };
  const said = (rest: object) => {
    const work = { ...over, ...rest, age: 0 };
    return strikeResult([{ ...work, age: settled(work) }])?.said;
  };
  assert.equal(said({}), 'Nothing in its reach');
  assert.equal(said({ target: 7 }), 'Missed its target');
  assert.equal(said({ target: 7, killed: 2 }), '2 KILLED');
});

test('the way out of a strike leads away from it, and only while there is harm to come', () => {
  const work = { slot: PIECE.artillery, age: 2, x: 0, y: 0, z: -10, yaw: 0, seed: 1 };
  assert.deepEqual(wayOut(work, { x: 0, z: -4 }), [0, 1]);
  assert.equal(wayOut(work, { x: 0, z: 40 }), null);
  assert.equal(wayOut({ ...work, age: 4 }, { x: 0, z: -4 }), null);
  const beam = { ...work, slot: PIECE.beam, age: 6, foot: [3, 0, -10] as const };
  assert.deepEqual(wayOut(beam, { x: 5, z: -10 }), [1, 0], 'from where the beam is now');
  const lane = { x: 0, y: 0, z: 0, dx: 0, dz: -1 } as NonNullable<MissionState['works']>[number]['lane'];
  const pass = { ...work, slot: PIECE.strafe, age: 1, ...(lane && { lane }) };
  assert.ok(Math.abs(wayOut(pass, { x: 1, z: -10 })![0]) === 1, 'across the lane, never along it');
  assert.ok(settled(pass) > 2.6);
});

test('a high strafe keeps its warning, escape direction and result in step with the last airborne round', () => {
  const lane = { x: 0, z: 0, dx: 0, dz: -1 };
  const shot = [0, 90, -30, 0, -1, 0] as const;
  const pass = { slot: PIECE.strafe, x: 0, y: 0, z: -2, age: 5.81, yaw: 0, seed: 23, lane, fired: 156, shots: [shot] };
  const player = { x: 1, z: -10 };
  const active = { works: [pass], p: player } as unknown as Run;
  assert.ok(wayOut(pass, player));
  assert.equal(strikeCue(active)?.state, 'INCOMING');
  assert.equal(strikeCue(active)?.left, '1');
  assert.equal(strikeResult([pass]), null);
  assert.equal(marked(active, () => 0)[0]?.close, -155 / 156);
  const finished = { ...pass, shots: [], killed: 2 };
  const done = { ...active, works: [finished] };
  assert.equal(wayOut(finished, player), null);
  assert.equal(strikeCue(done), null);
  assert.equal(strikeResult([finished])?.said, '2 KILLED');
  assert.equal(marked(done, () => 0).length, 0);
});
