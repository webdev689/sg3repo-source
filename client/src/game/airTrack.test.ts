import assert from 'node:assert/strict';
import { test } from 'node:test';
import { provinces } from '../mission/operations/provinces.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { SOUNDS, soundsOn } from '../platform/soundSheet.ts';
import { airOf, type AirRun, AirTrack, gustAt } from './airTrack.ts';

const there = (id: string, t: number, x = 0) => {
  const { terrain } = provinces.find((province) => province.id === id)!;
  return { t, p: { x, z: 0, yaw: 0 }, dead: false, paused: false, world: { id, ground: terrain, sky: 77 } } as AirRun;
};
/** What is heard now and then over `minutes` on the planet `id`, at its second. */
function calls(id: string, minutes: number): [number, Extract<ScoreCommand, { kind: 'fx' }>][] {
  const track = new AirTrack(),
    heard: [number, Extract<ScoreCommand, { kind: 'fx' }>][] = [];
  for (let t = 0; t < minutes * 60; t += 0.1)
    track.follow(
      there(id, t),
      (command) => command.kind === 'fx' && heard.push([t, command]),
      () => undefined,
    );
  return heard;
}

test('every planet has an air, of sounds its ground has fetched', () => {
  for (const { id, terrain } of provinces) {
    const fetched = soundsOn(terrain);
    for (const { voice, gain, rate, pan } of airOf(there(id, 30))) {
      assert.ok(fetched.includes(voice), `${id}: ${voice}`);
      assert.ok(gain >= 0 && gain < 2 && rate > 0.5 && rate < 2 && Math.abs(pan) <= 1, `${id}: ${voice}`);
    }
    const heard = calls(id, 6);
    assert.ok(heard.length >= 8 && heard.length <= 90, `${id}: ${heard.length} in six minutes`);
    for (const [, { voice }] of heard) assert.ok(fetched.includes(voice), `${id}: ${voice}`);
  }
});

test('nothing is heard of a planet away from one', () => {
  const { t, p, dead, paused } = there('briar', 3);
  assert.deepEqual(airOf({ t, p, dead, paused }), []);
});

test('two planets of the same ground do not sound alike, and one sounds as itself each time', () => {
  const [briar, lark] = [airOf(there('briar', 30)), airOf(there('lark', 30))];
  assert.deepEqual(briar, airOf(there('briar', 30)));
  assert.notDeepEqual(
    briar.map(({ rate }) => rate),
    lark.map(({ rate }) => rate),
  );
  assert.deepEqual(calls('briar', 2), calls('briar', 2));
});

test('the rain falls where the front is, and what lives there goes quiet under it', () => {
  const heard = Array.from({ length: 90 }, (_none, nth) => airOf(there('briar', 40, nth * 40)));
  const gains = (voice: string) => heard.map((air) => air.find((sound) => sound.voice === voice)!.gain);
  const [rain, insects] = [gains('air.rain'), gains('air.insects')];
  const wet = rain.indexOf(Math.max(...rain)),
    dry = rain.indexOf(Math.min(...rain));
  assert.ok(rain[wet]! > 0.5 && rain[dry]! < 0.1);
  assert.ok(insects[wet]! < insects[dry]! / 3);
});

test('no planet’s air is steady static', () => {
  for (const { id } of provinces)
    for (let t = 0; t < 900; t += 7)
      for (const { voice, cut } of airOf(there(id, t))) {
        assert.ok(!['air.breeze', 'air.sand'].includes(voice), `${id} plays ${voice}`);
        if (voice === 'air.rain') assert.ok(cut && cut <= 800, 'the rain is heard without its hiss');
      }
});

test('the wind is gone between its gusts', () => {
  for (const { id, terrain } of provinces) {
    if (terrain === 'cinder') continue;
    const wind = [...Array(300).keys()].flatMap((t) =>
      airOf(there(id, t))
        .filter(({ voice }) => voice === 'air.gale')
        .map(({ gain }) => gain),
    );
    assert.ok(Math.min(...wind) < 0.35 * Math.max(...wind), id);
  }
});

test('the wind comes in gusts, and stays between calm and full', () => {
  const blown = Array.from({ length: 3000 }, (_none, nth) => gustAt(5, nth / 5));
  assert.ok(Math.min(...blown) < 0.1 && Math.max(...blown) > 0.8);
  assert.ok(blown.every((gust) => gust >= 0 && gust <= 1));
});

test('thunder comes after its lightning, on the planets that have it', () => {
  const thunder = (id: string) => calls(id, 8).filter(([, { voice }]) => voice === 'air.thunder').length;
  assert.ok(thunder('kestrel') > 5);
  assert.equal(thunder('bastion'), 0);
});

test('what lives on each planet has a voice of its own, and a crystal rings in tune', () => {
  const rates = (id: string, voice: string) =>
    calls(id, 12).flatMap(([, cue]) => (cue.voice.startsWith(voice) ? [cue.rate] : []));
  const mean = (all: (number | undefined)[]) => all.reduce<number>((sum, rate) => sum + rate!, 0) / all.length;
  assert.ok(Math.abs(mean(rates('briar', 'air.beast')) - mean(rates('sylva', 'air.beast'))) > 0.02);
  const sung = rates('suture', 'air.sing');
  assert.ok(sung.length > 5 && sung.every((rate) => rate === undefined));
  assert.ok(Object.keys(SOUNDS).filter((name) => name.startsWith('air.sing')).length === 3);
});

test('a mission caught up with does not say all that was missed at once', () => {
  const track = new AirTrack();
  // Four seconds of the mission a tick, for ten minutes of it.
  for (let t = 0; t < 600; t += 4)
    track.follow(
      there('kestrel', t),
      (command) => assert.fail(`it says ${JSON.stringify(command)}`),
      () => undefined,
    );
});

test('what is heard now and then is near enough to hear', () => {
  for (const { id } of provinces)
    for (const [, { voice, at, gain = 1 }] of calls(id, 12)) {
      if (!at) continue;
      // Halved by the distance of the sheet's `far`, and again each time that doubles (`page/placedSound.ts`).
      const lost = 20 * Math.log10((gain * 16) / Math.max(16, Math.hypot(...at)));
      assert.ok(SOUNDS[voice]!.far, `${id}: ${voice} is heard from beside it alone`);
      assert.ok(lost > -24, `${id}: ${voice} is ${lost.toFixed()} dB down`);
    }
});
