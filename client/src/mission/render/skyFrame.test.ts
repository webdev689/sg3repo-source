import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldSun } from './fieldSun.ts';
import { AT, FRAME_FLOATS } from './frameUniform.ts';
import type { Camera } from './g.ts';
import { CAM, made } from './rendererForTests.ts';
import { SkyFrame } from './skyFrame.ts';

const weather = {
  wave: [1, 0, 0] as const,
  climate: 1,
  fixed: false,
  lightning: 0.8,
  bolt: [120, -245] as const,
  residue: 0.45,
  patina: 0x99f2c9,
};
const atmosphere = {
  haze: 0xaabbcc,
  zenith: 0x778899,
  front: 0.6,
  visibility: 660,
  water: 0x223344,
  moons: [],
  terrainKey: 'briar',
  weather,
};

test('weather inputs and the actual bolt reach the frame, then clear outside the field', async () => {
  const { g, frame } = await made();
  const draw = (cam: Camera) => {
    g.begin(cam, !!cam.atmosphere);
    g.end();
    return frame();
  };
  const lit = draw({ ...CAM, atmosphere });
  assert.deepEqual([...lit.slice(AT.bolt, AT.bolt + 2)], weather.bolt);
  assert.deepEqual(
    [lit[AT.residue], lit[AT.patina], lit[AT.lightning]],
    [weather.residue, weather.patina, weather.lightning].map(Math.fround),
  );
  const held = draw({ ...CAM, atmosphere, steadyLeaves: true });
  assert.equal(held[AT.lightning], 0);
  const clear = draw(CAM);
  assert.deepEqual(
    [AT.residue, AT.patina, AT.lightning, AT.climate].map((i) => clear[i]),
    [0, 0, 0, 0],
  );
  assert.deepEqual([...clear.slice(AT.bolt, AT.bolt + 2)], [CAM.x, CAM.z]);
  draw({ ...CAM, skyTime: 0, sheltered: true });
  g.release();
  assert.equal(draw({ ...CAM, skyTime: 0 })[AT.exposure], 1, 'new mission starts without exposure history');
});

function meter() {
  const sky = new SkyFrame(),
    data = new Float32Array(FRAME_FLOATS);
  return (time: number, sheltered: boolean, other: Partial<Camera> = {}) => {
    sky.write(data, { ...CAM, atmosphere, skyTime: time, sheltered, ...other }, true);
    return data[AT.exposure]!;
  };
}

test('time under a roof opens the eye gradually, independently of frame rate and lightning', () => {
  const slow = meter(),
    fast = meter();
  assert.equal(slow(0, false), 1);
  assert.equal(fast(0, false), 1);
  const quarter = slow(0.25, true);
  assert.ok(quarter > 1 && quarter < 1.17);
  assert.equal(slow(0.25, true), quarter, 'paused clock');
  for (let i = 1; i < 30; i++) fast(i / 60, true);
  const dusk = slow(0.5, true);
  assert.equal(fast(0.5, true), dusk);
  assert.ok(dusk > quarter);
  const exit = slow(0.75, false);
  assert.ok(exit > 1 && exit < quarter, 'leaving shelter closes the eye faster');
  assert.equal(slow(2, false), 1, 'long gaps reset adaptation');
  const night = slow(5, true, { solar: fieldSun('briar', 0)! });
  assert.equal(night, Math.fround(1.28));
  assert.equal(slow(4.5, false), 1, 'rewinding cannot carry over an old adaptation');
  slow(9, true);
  assert.equal(slow(9.1, false, { atmosphere: { ...atmosphere, terrainKey: 'castor' } }), 1, 'new survey');
  assert.equal(slow(NaN, false), 1);
});
