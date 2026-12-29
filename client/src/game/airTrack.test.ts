import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flash, galeRate, stormWave, weatherAt } from '../mission/operations/front.ts';
import { drift, forecast } from '../mission/operations/weather.ts';
import type { G, Point } from '../mission/render/g.ts';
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

test('each visit has one local stereo bed, with the wind separate and the front passing over both', () => {
  for (const { id, terrain } of provinces) {
    const voice = 'air.land.' + terrain;
    assert.deepEqual(
      soundsOn(terrain).filter((name) => name.startsWith('air.land.')),
      [voice],
    );
    const hear = (time: number, x: number, yaw = 0) => {
      const run = there(id, time, x);
      const sounds = airOf({ ...run, p: { ...run.p, yaw } });
      assert.equal(new Set(sounds.map((sound) => sound.id)).size, sounds.length);
      assert.ok(sounds.some((sound) => sound.voice === 'air.gale'));
      const [land, ...extra] = sounds.filter((sound) => sound.voice.startsWith('air.land.'));
      assert.ok(land && land.voice === voice && land.gain > 0 && land.gain < 1 && extra.length === 0, id);
      assert.ok(Math.abs(land.pan) < 0.15 && land.cut && land.cut < 6200, id);
      return land;
    };
    const open = hear(16, 0),
      covered = hear(60, 0),
      turned = hear(16, 0, Math.PI);
    assert.ok(covered.cut! < open.cut!, id);
    assert.ok(Math.abs(open.pan + turned.pan) < 1e-8, id);
    assert.equal(open.gain, turned.gain);
    assert.notEqual(open.gain, hear(16, 64).gain);
    if (terrain === 'spore') assert.ok(covered.gain < open.gain * 0.7);
  }
});

test('a storm heard across slow frames comes from the drawn stroke after its sound crosses the land', () => {
  const region = { seed: 77, province: provinces.find(({ id }) => id === 'kestrel')! };
  const cam = { x: 0, y: 32, z: 0, yaw: 0, pitch: 0 };
  // Sample either side of a storm bolt missing the brief light. Locate the bolt from its first rendered ribbon.
  const peak = 51.8 - flash(region.seed, 51.8 * galeRate).since / galeRate;
  const stroke: Point[] = [];
  const pen: Pick<G, 'cam' | 'quad' | 'tri'> = {
    cam,
    tri() {},
    quad(a: Point, b: Point) {
      if (!stroke.length) stroke.push(a, b);
    },
  };
  drift(pen as G, region, peak, forecast(region, cam, peak));
  assert.equal(stroke.length, 2);
  const [x, y, z] = stroke[0]!.map((value, i) => (value + stroke[1]![i]!) / 2) as [number, number, number];
  const range = Math.hypot(x, y - cam.y, z),
    arrival = peak + range / 340;
  for (const yaw of [0, Math.PI]) {
    const track = new AirTrack(),
      said: ScoreCommand[] = [];
    const visit = (t: number) => {
      const run = there('kestrel', t);
      track.follow(
        { ...run, p: { ...run.p, yaw: t > peak + 0.4 ? yaw : 0 } },
        (sound) => said.push(sound),
        () => undefined,
      );
    };
    for (const t of [peak - 0.3, peak + 0.3, arrival - 0.001]) visit(t);
    assert.equal(said.length, 0);
    visit(arrival + 0.001);
    visit(arrival + 0.2);
    assert.equal(said.length, 1);
    const sound = said[0];
    assert.ok(sound?.kind === 'fx' && sound.voice === 'air.thunder');
    assert.ok(Math.abs(sound.pan - 0.65 * Math.sin(Math.atan2(x, -z) - yaw)) < 1e-8);
    assert.ok(Math.abs(sound.gain! - 260 / range) < 1e-8);
  }
});

test('a new mission forgets the last call sequence and any bolt still on its way', () => {
  const gather = (track: AirTrack, seed: number, from: number, ticks: number) => {
    const said: [number, ScoreCommand][] = [];
    for (let tick = 0; tick < ticks; tick++) {
      const t = from + tick / 10,
        run = there('kestrel', t);
      track.follow(
        { ...run, world: { ...run.world!, sky: seed } },
        (what) => said.push([t, what]),
        () => undefined,
      );
    }
    return said;
  };
  const track = new AirTrack();
  const first = gather(track, 77, 0, 520);
  assert.ok(first.length > 3);
  assert.deepEqual(gather(track, 77, 0, 520), first);
  assert.deepEqual(gather(track, 84, 52, 1200), gather(new AirTrack(), 84, 52, 1200));
});

test('local calls leave each other space, and wildlife falls silent in a passing front', () => {
  for (const { id } of provinces) {
    let previous = -Infinity;
    for (const [time, sound] of calls(id, 6)) {
      if (!sound.at) continue;
      assert.ok(time - previous >= 1.79, id);
      previous = time;
      if (sound.voice === 'air.beast' || sound.voice === 'air.chirp')
        assert.ok(weatherAt(stormWave(77, time), 0, 0) <= 0.55, id);
    }
  }
});

test('the open ramp muffles the weather below its lintel and carries machinery only with restored power', () => {
  const run = there('briar', 30);
  const air = (height: number, powered: boolean, z = 0) =>
    airOf({
      ...run,
      world: { ...run.world!, pump: { x: 0, z: 0, floor: 2, powered } },
      p: { ...run.p, z, motion: { ...run.p.motion!, height } },
    });
  const outside = airOf(run);
  assert.deepEqual(air(7.25, true), outside);
  assert.equal(air(2, false).length, outside.length);
  const inside = air(2, true);
  assert.equal(inside.at(-1)?.voice, 'machine.run');
  assert.ok(inside[0]!.gain < outside[0]!.gain / 5);
  assert.ok(air(2, true, 10)[0]!.gain > inside[0]!.gain);
});
