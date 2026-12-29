import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIECE } from '../mission/ordnance/clock.ts';
import { STRIKE_SOUNDS } from '../platform/strikeSounds.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';
import { bodySound } from './bodySound.ts';
import { heavyBeds, HeavyTrack, type HeavyRun } from './heavyTrack.ts';

type Heard = HeavyRun & Pick<MissionState, 't'>;
const says = (name: string) => ({ kind: 'fx', name, pan: 0, voice: null }) satisfies MissionEvent;
const when = (t: number, fields: object = {}) => ({ t, gun: 'Flamethrower', ...fields }) as Heard;
const near = () => ({ far: 3, pan: 0 });
const voices = (track: HeavyTrack, run: Heard, last: Heard, names: string[] = []) =>
  track.heard(run, last, names.map(says), near).map(({ voice }) => voice);

test('each thing the hands do has its sound, and no other path plays it', () => {
  const track = new HeavyTrack();
  const names = ['flameStart', 'flameStop', 'flameEmpty', 'flameHandle', 'flameUnlatch', 'flameLatch', 'dryClick'];
  const lobber = ['lobFire', 'lobTurn', 'lobHandle', 'lobUnlatch', 'lobLatch', 'lobClick', 'lobFuse'];
  names.push('packOn', 'packFill', 'packFilled');
  const said = voices(track, when(1), when(0.98), [...names, ...lobber]);
  assert.equal(said.length, names.length + lobber.length);
  assert.ok(said.every((voice) => STRIKE_SOUNDS.has(voice)));
  for (const name of [...names, ...lobber]) assert.equal(bodySound(says(name), null)[2], null, name);
  assert.deepEqual(voices(track, when(2), when(1.98), ['reload']), [], 'the shared sounds go their own way');
});

test('the pack fills a weapon with that weapon’s own sound', () => {
  const fills = (gun: string) =>
    voices(new HeavyTrack(), when(1, { gun }), when(0.98, { gun }), ['packFill', 'packFilled']);
  assert.deepEqual(fills('Flamethrower'), ['flame.fill', 'flame.latch']);
  assert.deepEqual(fills('Lobber'), ['lobber.fill', 'lobber.latch']);
  assert.deepEqual(fills('Gatling'), ['ordnance.fill', 'ordnance.filled']);
});

test('a long burn dies away louder than a touch of it', () => {
  const after = (seconds: number) => {
    const track = new HeavyTrack();
    const burning = { heavy: { spares: 2, press: 1 } };
    for (let tick = 1; tick <= seconds * 60; tick++)
      track.heard(when(tick / 60, burning), when((tick - 1) / 60, burning), [], near);
    return track.heard(when(seconds + 0.02), when(seconds), [says('flameStop')], near)[0]!.gain!;
  };
  assert.ok(after(0.1) < 0.65 && after(3) > 0.95, `${after(0.1)} ${after(3)}`);
});

test('a link is heard to open and what it brought to settle, once each; a weapon taken is heard, a pack goes on', () => {
  const track = new HeavyTrack();
  const waits = (slot: number) => ({ landed: [{ slot, x: 1, z: 1, born: 1, near: true }] });
  const gun = waits(PIECE.lobber);
  assert.deepEqual(voices(track, when(0.99, gun), when(0.97, gun)), []);
  assert.deepEqual(voices(track, when(1.01, gun), when(0.99, gun)), ['link.open']);
  assert.deepEqual(voices(track, when(1.03, gun), when(1.01, gun)), []);
  assert.deepEqual(voices(track, when(1.96, gun), when(1.94, gun)), ['link.land']);
  assert.deepEqual(voices(track, when(3), when(2.98, gun)), ['link.land']);
  for (const slot of [PIECE.pack, PIECE.boost])
    assert.deepEqual(voices(track, when(3), when(2.98, waits(slot)), ['packOn']), ['ordnance.pack']);
});

test('the Flamethrower roars while it burns, and hisses while it can', () => {
  const beds = (fields: object) =>
    heavyBeds(when(1, { brought: [], ammo: { Flamethrower: 100 }, heavy: { spares: 1 }, ...fields }), near).map(
      ({ id }) => id,
    );
  assert.deepEqual(beds({}), ['pilot']);
  assert.deepEqual(beds({ heavy: { spares: 1, press: 0.6 } }), ['flame', 'pilot']);
  assert.deepEqual(beds({ ammo: { Flamethrower: 0 } }), [], 'nothing left to burn');
  assert.deepEqual(beds({ action: 'reload', act: 1 }), [], 'its tank is off');
  assert.deepEqual(beds({ action: 'reload', act: 2.3 }), ['pilot'], 'the new one is lit');
  assert.deepEqual(beds({ blade: { drawn: true } }), []);
  assert.deepEqual(beds({ gun: 'Lobber' }), []);
});

test('what another commander holds is heard from where they stand, by its own sounds, and only the nearest roars', () => {
  const place = (x: number) => ({ far: x, pan: x > 5 ? 1 : 0 });
  const mate = (gun: string, x: number, press?: number) => ({ gun, p: { x, z: 0 }, heavy: { press, pack: 2 } });
  const squad = { mates: [mate('Flamethrower', 4, 1), mate('Flamethrower', 9, 1), mate('Lobber', 20)] };
  const run = when(1, { gun: 'Crimson', squad });
  const fills = (x: number) =>
    new HeavyTrack()
      .heard(run, run, [{ ...says('packFill'), at: [x, 0] }], place)
      .map(({ voice, far }) => [voice, far]);
  assert.deepEqual(
    [...fills(4), ...fills(20)],
    [
      ['flame.fill', 4],
      ['lobber.fill', 20],
    ],
  );
  const beds = heavyBeds(run, place);
  assert.deepEqual(
    beds.map(({ id, pan }) => [id, pan]),
    [['flameNear', 0]],
  );
  assert.ok(beds[0]!.gain < 1.05);
});
