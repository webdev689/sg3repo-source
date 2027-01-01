import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guns } from '../arms/guns.ts';
import { noteShot } from '../arms/kick.ts';
import type { Point } from '../render/g.ts';
import type { Gun, Particle } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { discharges } from './weaponFire.ts';
import { PIXELS } from '../render/repaintedForTests.ts';

// The clips come with the art; this one stands in for them.
const still = { ms: [1000], columns: 1, durationMs: 1000, loop: false, recoilPx: [[0, 0]] as [number, number][] };
for (const gun of Object.values(guns)) gun.clips = { Fire: still, AimFire: still };

const p = { x: 0, y: 1.6, z: -100, yaw: 0, pitch: 0, hp: 100, stam: 100, bob: 0, lag: 100 };
const hit = { x: 0, y: 1.2, z: -120 };

/** Where the shot's light is drawn `age` seconds after it left, by a player looking down the lane. */
function lit(kind: Gun, age: number, smoke: Point[] = [], organic = false, impact = true, swap = false): Point[] {
  const drawn: Point[] = [];
  const at = (...[x, y, z]: number[]) => void drawn.push([x!, y!, z!]);
  const line = (from: Point, to: Point) => void drawn.push(from, to);
  const trace = { ...hit, born: 30, beam: kind === 'Saturnian', kind, impact, organic };
  const fx: Particle[] = [];
  const armory = { foundry: 'Dorset' as const, weapon: 'Breacher', variant: 7 };
  noteShot([], fx, { t: 30, trace, p, ...(swap && { armory }) }, false);
  setFrame({
    run: {
      t: 30 + age,
      step: 'siege',
      p,
      gun: kind,
      aim: 0,
      action: 'fire',
      act: age,
      ammo: {},
      fx,
      trace,
      walls: [],
      ...(swap && { armory: { ...armory, weapon: 'Sentry', variant: 0, secondaryActive: true } }),
    },
    prefs: { steady: false },
    profile: { look: { skin: 2 } },
    g: {
      cam: { ...p },
      sprite: (_ink: unknown, x: number, y: number, z: number) => smoke.push([x, y, z]),
      glow: at,
      light: at,
      box: at,
      rod: line,
    },
    screen: REF_SCREEN,
  } as unknown as Frame);
  discharges();
  return drawn;
}

test('a Breacher round still lands eight pellets after a swap without lighting the new barrel', () => {
  const near = ([x, y, z]: Point) => Math.hypot(x - hit.x, y - hit.y, z - hit.z) < 3;
  const rifle = lit('Dorset', 0.06);
  const swapped = lit('Dorset', 0.06, [], false, true, true);
  assert.ok(rifle.some((point) => !near(point)));
  assert.ok(swapped.every(near));
  assert.equal(swapped.length, rifle.filter(near).length + 8);
});

test("a player's shot lights the muzzle and the hit, and nothing on its way between them", () => {
  for (const kind of ['Crimson', 'Jovian', 'Saturnian', 'Dorset', 'Gatling'] as const) {
    let [muzzle, struck] = [0, 0];
    for (let age = 0; age < 0.6; age += 1 / 120)
      for (const [x, y, z] of lit(kind, age)) {
        if (Math.hypot(x - p.x, y - p.y, z - p.z) < 1) muzzle++;
        else if (Math.hypot(x - hit.x, y - hit.y, z - hit.z) < 3) struck++;
        else assert.fail(`${kind} draws a tracer at ${z.toFixed(1)}, ${age.toFixed(3)} s after the shot`);
      }
    assert.ok(muzzle > 0 && struck > 0, `${kind}: ${muzzle} at the muzzle, ${struck} at the hit`);
  }
});

test('the displaced dust is rooted at a real hard contact and leaves organic hits and open rays alone', (t) => {
  const original = globalThis.OffscreenCanvas;
  t.after(() => {
    globalThis.OffscreenCanvas = original;
  });
  globalThis.OffscreenCanvas = class {
    getContext = () => PIXELS;
  } as unknown as typeof OffscreenCanvas;
  const smoke: Point[] = [];
  lit('Dorset', 0.18, smoke, true);
  lit('Dorset', 0.18, smoke, false, false);
  assert.equal(smoke.length, 0);
  lit('Dorset', 0.18, smoke);
  assert.equal(smoke.length, 1);
  const [x, y, z] = smoke[0]!;
  assert.equal(x, hit.x);
  assert.ok(y > hit.y && z > hit.z && z - hit.z < 0.1);
});
