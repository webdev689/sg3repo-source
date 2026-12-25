import { PIECE } from '../mission/ordnance/clock.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScoreCommand } from '../platform/messages.ts';
import { STRIKE_SOUNDS, type StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent } from '../rules/mission.ts';
import type { OrdnanceEvent, StrikeWork } from '../rules/ordnance.ts';
import type { FieldRun } from './menuState.ts';
import { runAt } from './shellForTests.ts';
import { heardAt, strikeBeds, StrikeTrack } from './strikeTrack.ts';

const work = (slot: number, age: number, fields: Partial<StrikeWork> = {}): StrikeWork => ({
  ...{ slot, age, x: 0, y: 0, z: -30, yaw: 0, seed: 7 },
  ...fields,
});
const happened = (what: OrdnanceEvent['what'], fields: Partial<OrdnanceEvent> = {}) =>
  ({
    ...{ kind: 'ordnance', what, x: 0, y: 0, z: -30, dx: 0, dy: 0, dz: 0, on: '', size: 1, born: 0 },
    ...fields,
  }) as OrdnanceEvent;

/** What the page is told as the ticks of a mission with ordnance pass. */
function listener(brings: Partial<FieldRun> = { brought: [] }) {
  const said: ScoreCommand[] = [];
  const track = new StrikeTrack((command) => said.push(command));
  let time = 3;
  return (works: StrikeWork[], events: MissionEvent[] = [], fields: Partial<FieldRun> = {}) => {
    said.length = 0;
    const ear = { x: 0, z: 0, y: 1.6, yaw: 0 } as FieldRun['p'];
    track.heard(runAt('operation', { p: ear, t: (time += 1 / 30), works, ...brings, ...fields }), events);
    return said.flatMap((command) => (command.kind === 'strike' ? [command.sound] : []));
  };
}
const voices = (sounds: readonly (StrikeSound | 'prepare' | null)[]) =>
  sounds.map((sound) => (sound && typeof sound === 'object' ? sound.voice : sound));
/** What the page builds of several, each a line of the sheet as well. */
const known = (sounds: ReturnType<typeof voices>) => sounds.every((name) => name && STRIKE_SOUNDS.has(name));

test('a place is heard on its own side and as far off as it is', () => {
  const ear = { x: 0, z: 0, yaw: 0 } as FieldRun['p'];
  assert.deepEqual(heardAt(ear, 0, -10), { far: 10, pan: 0 });
  assert.ok(heardAt(ear, 10, 0).pan > 0.99 && heardAt(ear, -10, 0).pan < -0.99);
  assert.ok(heardAt({ ...ear, yaw: Math.PI / 2 }, 0, -10).pan < -0.99, 'the player has turned to the right');
});

test('the sounds are readied as ordnance comes into play, and nothing is said of a mission without any', () => {
  const hear = listener();
  assert.deepEqual(hear([]), ['prepare']);
  assert.deepEqual(hear([]), []);
  assert.deepEqual(listener({})([], [happened('bomb')]), []);
});

test('a building is heard to give way, and to strike the ground as its roof does', () => {
  const hear = listener();
  hear([]);
  const said = hear([], [happened('collapse', { size: 26 })]);
  assert.ok(known(voices(said)));
  const strikes = said.find((sound) => sound !== 'prepare' && sound?.voice === 'strike.deep') as StrikeSound;
  assert.ok(Math.abs(strikes.after! - 3.1) < 0.1, String(strikes.after));
  assert.deepEqual(voices(hear([], [happened('torn', { size: 26 })])), ['strike.rubble', 'strike.rock']);
  assert.deepEqual(voices(hear([], [happened('wrecked', { size: 1.5 })])), ['called.ram']);
});

test('each piece sounds once as its beacon locks, timed to what is still to come', () => {
  const lane = { x: 0, y: 0, z: -48, dx: 0, dz: 1 } as NonNullable<StrikeWork['lane']>;
  const pieces = [
    [PIECE.artillery, {}, ['strike.thud', 'strike.flyby']],
    [PIECE.strafe, { lane }, ['strike.thud', 'strike.flyby', 'strike.hits', 'strike.guns']],
    [PIECE.beam, {}, ['strike.thud', 'beam.charge']],
    [PIECE.barrage, {}, ['strike.thud']],
    [PIECE.walking, {}, ['strike.thud']],
    [PIECE.railcannon, {}, ['strike.thud', 'vessel.aim']],
  ] as const;
  for (const [slot, fields, wanted] of pieces) {
    const hear = listener();
    hear([]);
    assert.deepEqual(hear([work(slot, 1.3, fields)]), [], 'it is still in the air');
    const said = hear([work(slot, 1.4, fields)]);
    assert.deepEqual(voices(said), wanted);
    assert.ok(known(voices(said)));
    assert.deepEqual(hear([work(slot, 1.45, fields)]), []);
  }
  const hear = listener();
  hear([]);
  const jet = hear([work(PIECE.artillery, 1.5)])[1] as StrikeSound;
  assert.ok(Math.abs(jet.after! - 1.18) < 1e-9, 'overhead 2.68 s after the call');
});

test('what the rules say happened is heard, from where it did', () => {
  const said: [OrdnanceEvent, string[]][] = [
    [happened('bomb'), ['strike.bomb']],
    [happened('shell'), ['vessel.gun', 'strike.whistle']],
    [happened('shellHit'), ['strike.shell']],
    [happened('slug'), ['vessel.rail']],
    [happened('slugHit'), ['strike.slug']],
    [happened('roundOff'), ['strike.whine']],
    [happened('roundFlesh'), ['strike.thud']],
    [happened('beamOn'), ['beam.slam']],
    [happened('beamOff'), ['beam.stop', ...Array<string>(5).fill('beam.cool')]],
    [happened('ash'), ['fire.catch']],
    [happened('thud', { size: 6 }), ['strike.thud']],
    [happened('thud', { size: 2 }), []],
  ];
  const hear = listener();
  hear([]);
  for (const [event, wanted] of said) {
    const found = hear([], [event]);
    assert.deepEqual(voices(found), wanted, event.what);
    assert.ok(known(voices(found)), event.what);
  }
  assert.deepEqual(hear([], [happened('bomb')], { paused: true }), [], 'a pause says nothing');
});

test('what the beam cuts through is heard falling, and the Railcannon ticks to each enemy it turns to', () => {
  const hear = listener();
  const crack: MissionEvent = { kind: 'fx', name: 'crack', pan: 0, voice: 'crack' };
  const beam = work(PIECE.beam, 5, { foot: [2, 0, -12] });
  hear([beam]);
  assert.deepEqual(voices(hear([beam], [crack])), ['strike.rubble']);
  assert.deepEqual(hear([], [crack]), []);
  const aims = (target: number) => voices(hear([work(PIECE.railcannon, 1.4, { target })]));
  aims(3);
  assert.deepEqual([aims(3), aims(4), aims(4)], [[], ['strike.tick'], []]);
});

test('the beam and the fires are held for as long as they burn, duller from further off', () => {
  const beds = (foot: number, patches: readonly (readonly number[])[] = []) => {
    const works = foot ? [work(PIECE.beam, 5, { foot: [0, 0, -foot] })] : [];
    const fire = { patches } as unknown as NonNullable<FieldRun['fire']>;
    return strikeBeds(runAt('operation', { brought: [], works, fire }));
  };
  assert.deepEqual(beds(0), []);
  const [near, far] = [beds(3), beds(40)];
  assert.deepEqual(
    near.map(({ id }) => id),
    ['beam', 'beamGround'],
  );
  assert.ok(near[0]!.gain > far[0]!.gain && near[0]!.cut! > far[0]!.cut!);
  const both = [40, 3].map((foot, seed) => ({ ...work(PIECE.beam, 5, { foot: [0, 0, -foot] }), seed }));
  const several = strikeBeds(runAt('operation', { brought: [], works: both }));
  assert.deepEqual(several, near, 'of several beams the nearest is held');
  const patch = (z: number) => [0, 0, z, 0, 0, 0, 0, 1];
  const [one, many] = [beds(0, [patch(-2)]), beds(0, [patch(-2), patch(-3), patch(-4)])];
  assert.deepEqual([one[0]!.voice, many.length], ['fire.ground', 1], 'all the fires are one sound');
  assert.ok(many[0]!.gain > one[0]!.gain);
});
