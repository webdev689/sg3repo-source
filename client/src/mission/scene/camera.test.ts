import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import type { Camera } from '../render/g.ts';
import { loadBlade } from '../arms/blade.ts';
import { loadFirearms } from '../arms/firearmAtlas.ts';
import { noteShot, kickOf, shotsFor } from '../arms/kick.ts';
import type { Run, Step } from '../run.ts';
import { section } from '../passages.ts';
import { EYE_FOV, basis, project } from '../render/geometry.ts';
import { stageOf } from '../../platform/introStage.ts';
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
    p: { x: 0.4, z: -12, y: 1.61, yaw: 0.3, pitch: -0.05, hp: 80, lag: 90, stam: 70, vx: 0, vz: 0, bob: 4.2 },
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
    {
      x: 0.4,
      y: 1.61,
      z: -12,
      yaw: 0.5755102040816326,
      pitch: 0.04839650145772592,
      fov: 1.1814868804664722,
    },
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
  ['awaken', { age: 6.4 }, false, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: EYE_FOV }],
  ['survey', { age: 3 }, false, { x: 3, y: 2, z: -100, yaw: 0.5, pitch: -0.1, fov: 0.9 }],
  ['survey', { age: 10 }, true, { x: 11.4, y: 2, z: -100, yaw: 0.5, pitch: -0.1, fov: 0.9 }],
  ['survey', { age: 30 }, true, { x: 15, y: 2, z: -100, yaw: 0.5, pitch: -0.1, fov: 0.9 }],
  ['descent', { age: 0 }, false, { x: -9, y: 3.28, z: 400, yaw: 3.02, pitch: -0.16, fov: 0.88 }],
  ['descent', { age: 2.5 }, false, glide(pathIn, 2.5 / 12.5)],
  ['descent', { age: 7.3 }, true, { x: 0.03, y: 1.58, z: 417, yaw: 3.2, pitch: -0.04, fov: 0.88 }],
  ['descent', { age: 13 }, false, { x: -0.12, y: 1.11, z: 427.14, yaw: 3.1, pitch: -0.075, fov: 0.88 }],
  ['wake', { age: 0 }, false, { x: -0.12, y: 1.11, z: 427.14, yaw: 3.1, pitch: -0.075, fov: 0.88 }],
  [
    'wake',
    { age: 2 },
    false,
    {
      x: -0.09040780213723863,
      y: 1.1765824451912132,
      z: 427.2065824451912,
      yaw: 3.108507756885544,
      pitch: -0.08979609893138069,
      fov: 0.88,
    },
  ],
  [
    'create',
    { age: 0.2 },
    false,
    { x: -0.04000000000000001, y: 1.29, z: 427.32, yaw: 3.4730000000000003, pitch: -0.115, fov: 0.88 },
  ],
  [
    'create',
    { age: 1 },
    false,
    { x: -0.04000000000000001, y: 1.29, z: 427.32, yaw: 3.4730000000000003, pitch: -0.115, fov: 0.88 },
  ],
  [
    'eyes',
    { age: 0.3 },
    false,
    {
      x: -0.04000000000000001,
      y: 1.3429217996012446,
      z: 427.5148484439864,
      yaw: 3.383963930406027,
      pitch: -0.115,
      fov: 0.88,
    },
  ],
  [
    'eyes',
    { age: 0.3 },
    true,
    { x: -0.04000000000000001, y: 1.29, z: 427.32, yaw: 3.383963930406027, pitch: -0.115, fov: 0.88 },
  ],
  [
    'eyes',
    { age: 0.93 },
    false,
    { x: -0.04000000000000001, y: 1.5099258353158742, z: 428.1297269391175, yaw: 3.123, pitch: -0.115, fov: 0.88 },
  ],
  ['emerge', { age: 0 }, false, { x: 0, y: 1.61, z: -86.3, yaw: 0, pitch: -0.03, fov: EYE_FOV }],
  [
    'emerge',
    { age: 3.3 },
    false,
    { x: 0, y: 1.61, z: -87.85182499999999, yaw: -0.28060601727995765, pitch: 0.2189735598170988, fov: EYE_FOV },
  ],
  ['emerge', { age: 3.3 }, true, { x: 0, y: 1.61, z: -87.85182499999999, yaw: 0, pitch: 0, fov: EYE_FOV }],
  ['search', {}, false, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: EYE_FOV }],
  [
    'breach',
    { shake: 0.4, aim: 1, t: 31.27 },
    false,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.31125621826423866, pitch: -0.04268345812824488, fov: EYE_FOV - 0.35 },
  ],
  [
    'breach',
    { shake: 0.4, aim: 1, t: 31.27 },
    true,
    { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: EYE_FOV - 0.35 },
  ],
  ['inbound', { age: 0.5 }, false, { x: 0.4, y: 1.61, z: -12, yaw: 0.3, pitch: -0.05, fov: EYE_FOV }],
];

test('the approach uses the expanded hull while the vault and exterior retain their framing', () => {
  for (const [step, fields, steady, want] of cameras) {
    setFrame({ run: run({ step, ...fields }), prefs: { steady }, screen: REF_SCREEN } as unknown as Frame);
    assert.deepEqual(shot(camera()), want, step + ' ' + JSON.stringify(fields) + (steady ? ' steady' : ''));
  }
});

test('the way in holds at the ends and navigates the triage turns with clearance', () => {
  assert.deepEqual(glide(pathIn, -1), { x: -9, y: 3.28, z: 400, yaw: 3.02, pitch: -0.16, fov: 0.88 });
  assert.deepEqual(glide(pathIn, 2), { x: -0.12, y: 1.11, z: 427.14, yaw: 3.1, pitch: -0.075, fov: 0.88 });
  let previous = 399;
  for (let i = 0; i <= 660; i++) {
    const c = glide(pathIn, i / 660);
    assert.ok(c.z > previous);
    previous = c.z;
    const corridor = section(c.z);
    if (corridor) {
      assert.ok(Math.abs(c.x - corridor.x) < corridor.r - 0.25);
      assert.ok(c.y - corridor.y > 1 && c.y - corridor.y < 3.36);
    }
  }
});

test('a sniper scope blurs the world outside its glass once the gun is up, and no other sight does', async (context) => {
  const plain = { icon: '', icon64: '' };
  const Rouge = { sheet: '', at: [], views: [plain, plain, { ...plain, glass: [47, 47, 47] }] };
  context.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({ Rouge })));
  Object.assign(globalThis, { createImageBitmap: () => Promise.resolve({ close() {} }) });
  context.after(() => Reflect.deleteProperty(globalThis, 'createImageBitmap'));
  await loadFirearms();
  const at = (aim: number, fields: object = {}) => {
    const rouge = { foundry: 'Crimson', weapon: 'Rouge', variant: 4, sight: 2 };
    setFrame({
      run: run({ aim, gun: 'Crimson', ammo: {}, armory: rouge, ...fields }),
      prefs: { steady: true },
      screen: REF_SCREEN,
    } as unknown as Frame);
    return camera().glass;
  };
  assert.deepEqual(at(1), [188, 188, 188, 14]);
  assert.deepEqual(at(0.75), [188, 188, 188, 7], 'the blur comes on as the scope settles');
  assert.equal(at(0.5), undefined, 'still at the hip');
  for (const action of ['reload', 'orbitals', 'throw', 'frag', 'equip', 'fill']) {
    assert.equal(at(0.85, { action }), undefined, action);
  }
  assert.deepEqual(at(0.75, { action: 'fire' }), at(0.75), 'the scope follows aim throughout the shot');
  assert.equal(at(1, { armory: { foundry: 'Crimson', weapon: 'Rouge', variant: 4, sight: 1 } }), undefined);
});

test('camera shake scales impact displacement while preserving aim and access to a steady view', () => {
  const view = (shake: number, steady = false) => {
    setFrame({ run: run({ shake: 1, aim: 0.8 }), prefs: { shake, steady }, screen: REF_SCREEN } as unknown as Frame);
    return camera();
  };
  const full = view(1),
    half = view(0.5),
    off = view(0);
  assert.notEqual(full.yaw, off.yaw);
  assert.equal(full.fov, off.fov);
  assert.ok(Math.abs((off.yaw + full.yaw) / 2 - half.yaw) < 1e-10);
  assert.equal(view(1, true).yaw, off.yaw);
});

test('a first-person salvo follows the range, preserving stronger damage shake and the room aim', () => {
  const fx: Run['fx'] = [];
  const model = run({ fx, gun: 'Crimson', ammo: { Crimson: 36 }, action: 'fire' });
  const aimBefore = { ...model.p };
  const frame = { run: model, prefs: { steady: false }, screen: REF_SCREEN } as unknown as Frame;
  setFrame(frame);
  for (const aim of [0, 1]) {
    model.aim = aim;
    for (const index of [0, 1, 2]) {
      const born = (index * 5) / 60;
      const trace = { born, kind: 'Crimson', beam: false, impact: true, organic: false, x: 0, y: 1, z: -20 } as const;
      noteShot(fx, fx, { t: born, p: model.p, trace }, index === 0);
      for (let tick = 0; tick < 5; tick++) {
        model.act = tick / 60;
        model.t = born + model.act;
        model.shake = Math.max(0, 0.05 - 1.28 * model.act);
        const eye = camera();
        const original = basis({ ...eye, yaw: model.p.yaw, pitch: model.p.pitch }).F;
        const at = project(eye, basis(eye), eye.x + original[0], eye.y + original[1], eye.z + original[2]);
        const kick = kickOf(shotsFor(fx), model.t, aim);
        assert.ok(Math.abs(at.x - 384 - Math.round(380 * (0.85 * kick.yaw))) < 1e-8);
        assert.ok(Math.abs(at.y - 216 - Math.round(380 * (0.85 * kick.pitch))) < 1e-8);
      }
    }
  }
  const quiet = camera();
  model.shake = 0.42;
  assert.notEqual(camera().yaw, quiet.yaw);
  frame.prefs.steady = true;
  assert.equal(camera().yaw, model.p.yaw);
  assert.equal(camera().pitch, model.p.pitch);
  assert.deepEqual(model.p, aimBefore);
});

test('putting away a firing gun clears its camera kick without suppressing a separate hit', () => {
  const fx: Run['fx'] = [];
  const model = run({ fx, gun: 'Crimson', ammo: {}, action: 'equip', t: 1 / 60, shake: 0.073 - 1.28 / 60 });
  const trace = { born: 0, kind: 'Gatling', beam: false, impact: true, organic: false, x: 0, y: 1, z: -20 } as const;
  noteShot([], fx, { t: 0, trace, p: model.p, kick: { power: 1, shotYaw: model.p.yaw } }, false);
  setFrame({ run: model, prefs: { steady: false }, screen: REF_SCREEN } as unknown as Frame);
  assert.equal(camera().yaw, model.p.yaw);
  assert.equal(camera().pitch, model.p.pitch);
  model.shake += 0.2;
  assert.notEqual(camera().yaw, model.p.yaw);
});

function expedition(s: Step, age: number, steady = false) {
  const profile = { intro: { seed: 83544, vessel: 'Silent Horizon', livery: 1, commander: false } };
  setFrame({ run: run({ step: s, age }), profile, prefs: { steady }, screen: REF_SCREEN } as unknown as Frame);
  return camera();
}

test('the new wake goes directly to eyes without panning into empty space for the old editor', () => {
  const settled = expedition('wake', stageOf('wake').film!);
  assert.deepEqual(settled, expedition('eyes', 0));
  assert.ok(Math.abs(settled.yaw - Math.PI) < 0.03);
  assert.ok(expedition('eyes', 0.8).z > settled.z);
  assert.equal(expedition('eyes', 0.8, true).z, settled.z);
});

test('the look and the background are chosen on the picture the boarding film ends on, its camera at rest', () => {
  const editor = expedition('create', 0);
  assert.deepEqual(expedition('history', 39), editor);
  assert.deepEqual(expedition('create', 19, true), editor);
  assert.deepEqual(expedition('boarding', stageOf('boarding').film!), editor);
  assert.deepEqual(expedition('boarding', stageOf('boarding').film! - 1, true), editor);
  assert.deepEqual(expedition('pledge', 7), expedition('foundries', stageOf('foundries').film!));
  const foot = project(editor, basis(editor), 1.16, 0, -9.82);
  assert.ok(Math.abs(foot.x - 768 * 0.295) < 8, `turn controls stay under the commander, ${foot.x}`);
  assert.ok(foot.y < 432 * 0.85 && foot.y - 63 * foot.k * 0.031 > 62, 'room above and below the native rig');
});

test('a held trigger lifts the view once, without lateral jitter, zoom pumping or stacking generic shake', () => {
  for (const [gun, variant, period] of [
    ['Crimson', 0, 60 / 780],
    ['Saturnian', 1, 60 / 350 / 2.25],
    ['Dorset', 2, 60 / 240],
    ['Jovian', 3, 60 / 750],
    ['Gatling', -1, 0.12],
  ] as const) {
    for (const aim of [0, 1]) {
      const fx: Run['fx'] = [];
      const rotary = gun === 'Gatling';
      const model = run({
        fx,
        gun,
        aim,
        action: 'fire',
        ammo: { [gun]: 24 },
        armory: rotary ? undefined : { foundry: gun, variant, sight: 0 },
      });
      const frame = { run: model, prefs: { steady: false, shake: 1 }, screen: REF_SCREEN } as unknown as Frame;
      setFrame(frame);
      const forward = basis(model.p).F;
      const samples: number[] = [];
      let next = 0,
        born = 0;
      for (let i = 0; i < 122; i++) {
        const t = i / 60;
        if (t >= next && i < 90) {
          born = t;
          next += period;
          noteShot(
            fx,
            fx,
            {
              t,
              p: model.p,
              trace: { born, kind: gun, x: 0, y: 1, z: -23, organic: false, impact: true, beam: false },
            },
            i === 0,
          );
        }
        model.t = t;
        model.act = t - born;
        model.shake = Math.max(0, (rotary ? 0.073 : 0.05) - model.act * 1.28);
        const view = camera();
        const at = project(view, basis(view), view.x + forward[0], view.y + forward[1], view.z + forward[2]);
        assert.equal(view.yaw, model.p.yaw);
        assert.ok(Math.abs(at.x - 384) < 1e-8);
        samples.push(Math.round(at.y - 216));
        assert.deepEqual(shot(camera()), shot(view));
        frame.prefs.shake = 0;
        const still = camera();
        assert.equal(still.pitch, model.p.pitch);
        assert.equal(still.yaw, model.p.yaw);
        assert.equal(still.fov, view.fov);
        frame.prefs.shake = 1;
      }
      assert.equal(Math.min(...samples), 0);
      assert.equal(Math.max(...samples), (rotary ? 2 : 3) - aim);
      if (variant === 0 || variant === 3) assert.equal(new Set(samples.slice(9, 88)).size, 1);
      assert.equal(samples.at(-1), 0);
    }
  }
});

test('the view follows the blade smoothly, clockwise, right, down and nearer, a quarter as far as its pictures say, unless the motion is reduced', async (context) => {
  // A blade of one drawing, which leans the view, and a soldier of no poses.
  const table = {
    first: { clips: { heavy: [0] }, guard: [0, 0, 0, 0], settle: {}, lean: [[2, 9, 18, 0.1]], inks: {}, tones: [] },
    third: { rows: { heavy: [0, 1] }, joins: {}, hipPaint: {} },
    timing: { heavy: { length: 950, hit: [0], miss: [0], impact: 0 } },
    soldierStart: 0,
    cells: 0,
  };
  const head = Buffer.from(JSON.stringify(table)),
    size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const file = new Uint8Array(deflateSync(Buffer.concat([size, head, Buffer.alloc(2 + 4 * 128 * 56)])));
  context.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(file)));
  const swing = { action: 'heavy', p: 0.5, drawn: true, linkIn: false, linkOut: false, connected: true, ready: false };
  const model = run({ gun: 'Dorset', fx: [], ammo: { Dorset: 30 } });
  const seen = (steady: boolean, shake: number, blade?: object, wrist?: object) => {
    const prefs = { steady, shake };
    setFrame({ run: Object.assign(model, { blade }), prefs, screen: REF_SCREEN, ...wrist } as unknown as Frame);
    return camera();
  };
  const level = seen(false, 1);
  assert.deepEqual(seen(false, 1, swing), level, 'the blade has not loaded yet');
  await loadBlade();
  // The picture is there at once, and the view goes after it: no frame of it jumps, and none goes past.
  const frames = Array.from({ length: 30 }, () => {
    model.t += 1 / 60;
    return -(seen(false, 1, swing).roll ?? 0);
  });
  const moves = frames.map((roll, i) => roll - (frames[i - 1] ?? 0));
  assert.ok(Math.min(...moves) >= 0 && Math.max(...moves) < frames.at(-1)! / 4, moves.join(', '));
  assert.ok(Math.abs(frames.at(-1)! - (0.25 * 2 * Math.PI) / 180) < 1e-4, String(frames.at(-1)));
  const view = seen(false, 1, swing);
  assert.deepEqual(seen(true, 1, swing), seen(true, 1));
  assert.deepEqual(seen(false, 0, swing), seen(false, 0));
  // What was straight ahead goes left of the middle and above it, and what stands upright leans to the right.
  const at = (up: number) => {
    const { F, U } = basis(level);
    const [x, y, z] = [0, 1, 2].map((i) => F[i]! * 10 + U[i]! * up) as [number, number, number];
    return project(view, basis(view), level.x + x, level.y + y, level.z + z);
  };
  const foot = at(0),
    top = at(1);
  assert.ok(foot.x < 384 - 8 && foot.x > 384 - 12, String(foot.x));
  assert.ok(foot.y < 216 - 17 && foot.y > 216 - 22, String(foot.y));
  assert.ok(top.x > foot.x && top.y < foot.y);
  assert.ok(Math.abs(Math.tan(level.fov! / 2) / Math.tan(view.fov! / 2) - 1.025) < 1e-4);
  // The player still looks where they did, for whatever is told by where they look.
  assert.deepEqual(
    [[model.p.yaw, model.p.pitch], view.look],
    [
      [0.3, -0.05],
      [0.3, -0.05],
    ],
  );
  // The map and the Orbital list put the blade out of view, each by its own time, and the view comes home as it goes.
  for (const [gone, raised] of [
    [0.36, (progress: number) => ({ wrist: { progress } })],
    [0.46, (orbitalWrist: number) => ({ orbitalWrist })],
  ] as const) {
    const leans = [0, 0.1, 0.2, 0.3, gone, 1].map((up) => Math.abs(seen(false, 1, swing, raised(up)).roll ?? 0));
    const said = `gone at ${gone}: ${leans.join(', ')}`;
    assert.equal(leans[0], Math.abs(view.roll!));
    for (const [i, lean] of leans.slice(1).entries()) assert.ok(lean < leans[i]! || !lean, said);
    assert.deepEqual(leans.slice(-2), [0, 0], said);
    assert.ok(leans.at(-3)! > 0, said);
  }
  // With the swing over it eases home, and is level again.
  model.t += 1 / 60;
  assert.ok(Math.abs(seen(false, 1).roll!) > 0.8 * Math.abs(view.roll!));
  for (let i = 0; i < 40; i++) {
    model.t += 1 / 60;
    seen(false, 1);
  }
  assert.deepEqual(seen(false, 1), level);
});

test('a throw leaves the view where it was', () => {
  const thrown = (action: string, act: number) => {
    const model = run({ gun: 'Dorset', fx: [], ammo: { Dorset: 30 }, action, act });
    setFrame({ run: model, prefs: { steady: false, shake: 1 }, screen: REF_SCREEN } as unknown as Frame);
    return camera();
  };
  for (const action of ['frag', 'throw'])
    for (let act = 0; act < 1.2; act += 0.1)
      assert.deepEqual(thrown(action, act), thrown('idle', 0), `${action} ${act}`);
});
