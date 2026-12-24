import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RescueSound } from '../platform/soundSaid.ts';
import { RescueTrack } from './rescueTrack.ts';

function listen() {
  const sent: (RescueSound | null)[] = [];
  const track = new RescueTrack(({ cue }) => sent.push(cue));
  return (
    phase: RescueSound['phase'] | 'done',
    age: number,
    changes: Partial<Parameters<RescueTrack['follow']>[0]> = {},
  ) => {
    track.follow({
      step: 'search',
      dead: false,
      paused: false,
      rescue: { phase, age },
      p: { x: 0, z: 430, yaw: 0 },
      ...changes,
    });
    return sent.splice(0);
  };
}

test('the conduit stays on the wall, Hale moves with the player and is put down by the seats', () => {
  const hear = listen();
  const first = hear('find', 0)[0]!;
  assert.ok(first.wire.pan > 0 && first.body.pan > 0);
  const facingAway = hear('find', 0.1, { p: { x: 0, z: 430, yaw: Math.PI } })[0]!;
  assert.ok(facingAway.wire.pan < 0 && facingAway.body.pan < 0);
  const carried = hear('carry', 0)[0]!;
  assert.equal(carried.body.gain, 1);
  const moved = hear('carry', 1, { p: { x: -2, z: 432, yaw: 2.8 } })[0]!;
  assert.deepEqual(moved.body, carried.body);
  assert.ok(moved.wire.gain < first.wire.gain);
  const down = hear('aid', 0)[0]!;
  assert.ok(down.body.pan < 0);
  assert.deepEqual(hear('revive', 0)[0]!.body, down.body);
  assert.ok(hear('revive', 0.2, { p: { x: -2.1, z: 431.1, yaw: 0 } })[0]!.body.pan > 0);
});

test('enter, cancel, restart and leave bypass routine panning throttles and pause freezes the pose', () => {
  const hear = listen();
  assert.equal(hear('revive', 2.1)[0]?.age, 2.1);
  assert.deepEqual(hear('revive', 2.12), []);
  assert.deepEqual(hear('revive', 2.5, { paused: true }), []);
  assert.equal(hear('aid', 0)[0]?.phase, 'aid');
  assert.equal(hear('revive', 0)[0]?.phase, 'revive');
  assert.equal(hear('revive', 2.9)[0]?.age, 2.9);
  assert.equal(hear('revive', 0.03)[0]?.age, 0.03);
  assert.deepEqual(hear('revive', 0.04, { dead: true }), [null]);
  assert.deepEqual(hear('done', 0), []);
  assert.equal(hear('find', 0)[0]?.phase, 'find');
  assert.deepEqual(hear('find', 0, { step: 'title' }), [null]);
  assert.equal(hear('loss', 5.39)[0]?.phase, 'loss');
  assert.deepEqual(hear('done', 0), [null]);
  assert.deepEqual(hear('find', 0, { rescue: null }), []);
});
