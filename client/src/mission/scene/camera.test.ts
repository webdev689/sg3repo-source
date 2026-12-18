import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Camera } from '../render/g.ts';
import type { Run, Step } from '../run.ts';
import type { Frame } from './frame.ts';

// The modules ported beside the scene are only declared to it; of them, the camera reads the survey's flight, here a
// straight line in its time.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Raum={survey:t=>({x:t,y:2,z:-100,yaw:.5,pitch:-.1,fov:.9})},Wreck={},Hostiles={},Arms={},Crew={},Keel={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
const { camera, glide, pathIn } = await import('./camera.ts');
const { setFrame } = await import('./frame.ts');
const { REF_SCREEN } = await import('./screen.ts');

/** A run as the camera reads it: the step's clocks, the player, the gun's kick and the shake. */
const run = (fields: object) =>
  ({
    step: 'search',
    t: 30,
    age: 2,
    act: 0.5,
    action: 'idle',
    aim: 0,
    shake: 0,
    recoil: 0,
    dash: null,
    evadeAt: -2,
    p: { x: 0.4, z: -12, y: 1.61, yaw: 0.3, pitch: -0.05, hp: 80, lag: 90, regen: 0, stam: 70, vx: 0, vz: 0, bob: 4.2 },
    ...fields,
  }) as unknown as Run;

/** The camera's own fields, as the renderer reads them. */
const shot = (c: Camera) =>
  Object.fromEntries(
    Object.entries(c).filter(([k]) => ['x', 'y', 'z', 'yaw', 'pitch', 'fov', 'skyTime', 'vault'].includes(k)),
  );

// What ChatGPT's `camera()` (`paint.js`) gives for each of these runs, with and without steady camera.
const cameras: [Step, object, boolean, Camera][] = [
  [
    'awaken',
    { age: 0.2, entry: { yaw: 1, pitch: 0.2 } },
    false,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.5755102040816326, pitch: 0.04839650145772592, fov: 0.9914868804664724 },
  ],
  [
    'awaken',
    { age: 0.5 },
    false,
    { x: -0.658195800862992, y: 1.16, z: -64.44, yaw: 0.11783215037773191, pitch: 0.03749030734311591, fov: 0.831 },
  ],
  [
    'awaken',
    { age: 3.1 },
    false,
    {
      x: 0.36101751268314686,
      y: 0.8699999999999999,
      z: -63.33914378006998,
      yaw: -0.054146886098473374,
      pitch: 0.13410990139637743,
      fov: 0.875,
    },
  ],
  ['awaken', { age: 3.1 }, true, { x: 0, y: 1.36, z: -63.38, yaw: -0, pitch: 0.08289120063974476, fov: 0.89 }],
  ['awaken', { age: 6.4 }, false, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: 1.04 }],
  ['survey', { age: 3 }, false, { x: 3, y: 2, z: -100, yaw: 0.5, pitch: -0.1, fov: 0.9 }],
  ['survey', { age: 10 }, true, { x: 11.4, y: 2, z: -100, yaw: 0.5, pitch: -0.1, fov: 0.9 }],
  ['survey', { age: 30 }, true, { x: 15, y: 2, z: -100, yaw: 0.5, pitch: -0.1, fov: 0.9 }],
  ['descent', { age: 0 }, false, { x: 0.6, y: 2.63, z: -26, yaw: 2.84, pitch: -0.13, fov: 0.88 }],
  [
    'descent',
    { age: 2.5 },
    false,
    {
      x: 1.193347577009767,
      y: 1.430875751314801,
      z: -19.267327197595794,
      yaw: 2.7901544891059356,
      pitch: 0.0010701540195341627,
      fov: 0.88,
    },
  ],
  ['descent', { age: 7.3 }, true, { x: -0.8, y: 1.94, z: -10, yaw: 3.45, pitch: -0.05, fov: 0.88 }],
  ['descent', { age: 12 }, false, { x: -0.12, y: 1.11, z: -2.86, yaw: 3.1, pitch: -0.075, fov: 0.88 }],
  ['wake', { age: 0 }, false, { x: -0.12, y: 1.11, z: -2.86, yaw: 3.1, pitch: -0.075, fov: 0.88 }],
  [
    'wake',
    { age: 2 },
    false,
    {
      x: -0.09040780213723863,
      y: 1.1765824451912132,
      z: -2.7934175548087867,
      yaw: 3.108507756885544,
      pitch: -0.08979609893138069,
      fov: 0.88,
    },
  ],
  [
    'create',
    { age: 0.2 },
    false,
    { x: -0.04000000000000001, y: 1.29, z: -2.68, yaw: 3.228184072126221, pitch: -0.115, fov: 0.88 },
  ],
  [
    'create',
    { age: 1 },
    false,
    { x: -0.04000000000000001, y: 1.29, z: -2.68, yaw: 3.4730000000000003, pitch: -0.115, fov: 0.88 },
  ],
  [
    'eyes',
    { age: 0.3 },
    false,
    {
      x: -0.04000000000000001,
      y: 1.3429217996012446,
      z: -2.4851515560136,
      yaw: 3.383963930406027,
      pitch: -0.115,
      fov: 0.88,
    },
  ],
  [
    'eyes',
    { age: 0.3 },
    true,
    { x: -0.04000000000000001, y: 1.29, z: -2.68, yaw: 3.383963930406027, pitch: -0.115, fov: 0.88 },
  ],
  [
    'eyes',
    { age: 0.93 },
    false,
    { x: -0.04000000000000001, y: 1.5099258353158742, z: -1.8702730608824636, yaw: 3.123, pitch: -0.115, fov: 0.88 },
  ],
  ['emerge', { age: 0 }, false, { x: 0, y: 1.61, z: -86.3, yaw: 0, pitch: -0.04, fov: 1.04 }],
  [
    'emerge',
    { age: 3.3 },
    false,
    { x: 0, y: 1.61, z: -87.85182499999999, yaw: -0.3077614383070504, pitch: 0.16423612328746384, fov: 1.04 },
  ],
  ['emerge', { age: 3.3 }, true, { x: 0, y: 1.61, z: -87.85182499999999, yaw: 0, pitch: 0, fov: 1.04 }],
  ['meeting', { age: 0 }, false, { x: -3.25, y: 1.6, z: -10.2, yaw: 1.54, pitch: -0.008, fov: 0.93 }],
  ['meeting', { age: 4 }, false, { x: -3.25, y: 1.6, z: -10.2, yaw: 1.54, pitch: -0.008, fov: 0.7966666666666667 }],
  ['search', {}, false, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: 1.04 }],
  [
    'breach',
    { shake: 0.4, recoil: 0.7, aim: 1, t: 31.27 },
    false,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.31125621826423866, pitch: -0.039883458128244884, fov: 0.73 },
  ],
  [
    'breach',
    { shake: 0.4, recoil: 0.7, aim: 1, t: 31.27 },
    true,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: 0.73 },
  ],
  ['inbound', { age: 0.5 }, false, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.06455168445248591, fov: 1.04 }],
  ['inbound', { age: 0.95 }, true, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: 1.04 }],
  [
    'siege',
    { action: 'frag', act: 0.4 },
    false,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.30939416839406425, pitch: -0.039311799768277284, fov: 1.04 },
  ],
  [
    'siege',
    { action: 'frag', act: 0.7 },
    false,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.29011052070356, pitch: -0.06410046203566164, fov: 1.04 },
  ],
  ['siege', { action: 'frag', act: 0.7 }, true, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: 1.04 }],
  [
    'strafe',
    { dash: { x: 1, z: 0, t: 0 }, t: 40.1, evadeAt: 40 },
    false,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: 1.1003110371534326 },
  ],
  [
    'strafe',
    { dash: { x: 1, z: 0, t: 0 }, t: 40.1, evadeAt: 40 },
    true,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: 1.04 },
  ],
];

test('each step frames its shot as ChatGPT built it', () => {
  for (const [step, fields, steady, want] of cameras) {
    setFrame({ run: run({ step, ...fields }), prefs: { steady }, screen: REF_SCREEN } as unknown as Frame);
    assert.deepEqual(shot(camera()), want, step + ' ' + JSON.stringify(fields) + (steady ? ' steady' : ''));
  }
});

// The way in, at points along it and past both ends.
const glides: [number, Camera][] = [
  [-0.5, { x: 0.6, y: 2.63, z: -26, yaw: 2.84, pitch: -0.13, fov: 0.88 }],
  [0, { x: 0.6, y: 2.63, z: -26, yaw: 2.84, pitch: -0.13, fov: 0.88 }],
  [
    0.13,
    { x: 0.932824375, y: 1.86285375, z: -22.2649375, yaw: 2.7272250000000002, pitch: -0.06583687499999999, fov: 0.88 },
  ],
  [
    0.5,
    { x: 0.34687499999999993, y: 1.7137499999999999, z: -12.4375, yaw: 3.465, pitch: 0.05062500000000001, fov: 0.88 },
  ],
  [
    0.77,
    {
      x: -1.047934375,
      y: 1.4016843749999999,
      z: -6.54383625,
      yaw: 2.9766350000000004,
      pitch: -0.06934281250000002,
      fov: 0.88,
    },
  ],
  [1, { x: -0.12, y: 1.11, z: -2.86, yaw: 3.1, pitch: -0.075, fov: 0.88 }],
  [1.4, { x: -0.12, y: 1.11, z: -2.86, yaw: 3.1, pitch: -0.075, fov: 0.88 }],
];

test('the way in glides through its six stops and holds at both ends', () => {
  for (const [f, want] of glides) assert.deepEqual(glide(pathIn, f), want, String(f));
  assert.deepEqual(glide(pathIn, 2), glide(pathIn, 1));
});
