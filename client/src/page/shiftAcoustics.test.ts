import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acoustics, reflections, roomSend } from './shiftAcoustics.ts';
import { ECHOES } from './scoreTables.ts';

test('the room follows the player, survives a cue change and restores the outdoor send', () => {
  const param = () =>
    ({
      value: 0,
      setTargetAtTime(this: { value: number }, next: number) {
        this.value = next;
      },
      cancelScheduledValues() {},
    }) as unknown as AudioParam;
  const wet = { gain: param() } as GainNode,
    filter = param(),
    taps = ECHOES.map(param);
  reflections(wet, filter, taps);
  roomSend(wet, 0.13, 0);
  acoustics(wet, 'duct', 1);
  assert.ok(taps[0]!.value > taps[3]!.value * 12);
  const cutoff = filter.value;
  acoustics(wet, 'stone', 2);
  assert.ok(filter.value < cutoff);
  const last = taps[3]!.value;
  acoustics(wet, 'chamber', 3);
  assert.ok(taps[3]!.value > last);
  roomSend(wet, 0.22, 4);
  assert.ok(wet.gain.value > 0.8);
  acoustics(wet, null, 5);
  assert.equal(wet.gain.value, 0.22);
  assert.deepEqual(
    taps.map((tap) => tap.value),
    ECHOES.map((echo) => echo[1]),
  );
});
