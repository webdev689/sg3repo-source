import assert from 'node:assert/strict';
import { test } from 'node:test';
import { torchPose } from './flamethrower.ts';
import { guns } from './guns.ts';
import { drumPose } from './lobber.ts';
import type { OrdnanceArt } from './ordnanceArt.ts';
import { Gauges } from './ordnanceHeld.ts';
import { cycle, frame, pose, rotaryIndex } from './pose.ts';
import { detached } from './reload.ts';

test('all three reloads hold each drawing for four ticks and show the last pose before returning', () => {
  for (const gun of ['Gatling', 'Flamethrower', 'Lobber']) {
    const load = (age: number) => pose({ gun, action: 'reload', aim: 0, age })!;
    const times = Array.from({ length: 164 }, (_, t) => load(t / 60)[1]);
    assert.equal(new Set(times).size, 41);
    times.forEach((value, i) => assert.equal(value, times[i - (i % 4)]));
    assert.equal(times.at(-1), guns[gun]!.reload);
    assert.equal(load(2.72)[0], 'Idle');
    if (gun === 'Gatling') continue;
    const clip = guns[gun]!.clips['Reload']!;
    const cels = times.map((t) => frame(clip, t));
    assert.equal(cels.at(-1), 67);
    assert.deepEqual([cels[112], cels[116]], [47, 48]);
    for (const cel of cels) assert.equal(detached('Reload', cel), cel >= 16 && cel < 48);
    assert.equal(detached('Idle', 20), false);
  }
});

test('recoil, pressure and shoulder movement leave both reload hands on their track', () => {
  const art = {
    moves: { Idle: [[4, 3]], ADS: [[1, 1]], Reload: [[8, 2]] },
    lobber: { ADS: [[1, 1]] },
  } as unknown as OrdnanceArt;
  const load = { clip: 'Reload', frame: 0, aim: 1, steady: false };
  const barrel = torchPose(art, { ...load, time: 1, press: 1 });
  const drum = drumPose(art, { ...load, since: 0 });
  for (const p of [barrel, drum]) assert.deepEqual([p.dx, p.dy], [4, -1]);
  const aim = { ...load, clip: 'ADS', steady: true };
  const still = torchPose(art, { ...aim, time: 1, press: 1 });
  const braced = drumPose(art, { ...aim, since: 0 });
  for (const p of [still, braced]) assert.deepEqual([p.dx, p.dy], [0, 0]);
});

test('the rotor and its sparks wrap together on every ninth round', () => {
  for (let n = 0; n < 72; n++) {
    const ammo = 71 - n;
    assert.equal(rotaryIndex(ammo), n % 9);
    assert.equal(cycle({ gun: 'Gatling', ammo }, 0), 0.24 + 0.12 * (n % 9));
  }
});

test('a paused frame cannot heat the tank twice or carry a hot barrel through a rewind', () => {
  const gauges = new Gauges();
  const heavy = { press: 1, lit: 0, lean: 0 };
  const gun = { gun: 'Flamethrower', action: 'idle', aim: 0, ammo: 352, heavy };
  const step = (time: number) => gauges.step({ ...gun, time }, 'Idle', 0);
  step(10);
  step(10.1);
  const heat = gauges.heat;
  assert.ok(heat > 0);
  step(10.1);
  assert.equal(gauges.heat, heat);
  step(0);
  assert.equal(gauges.heat, 0);
  assert.equal(gauges.needle, 1);
  gauges.step({ ...gun, time: 2 }, 'Reload', 47);
  assert.equal(gauges.needle, 0);
  gauges.step({ ...gun, time: 3 }, 'Reload', 48);
  assert.equal(gauges.needle, 1);
});
