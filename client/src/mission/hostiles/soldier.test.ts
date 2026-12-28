import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mock, test } from 'node:test';
import { deflateSync, inflateSync } from 'node:zlib';
import { ART, type ArtName } from '../../platform/art.ts';
import { fieldAtlas } from '../crew/fieldAtlas.ts';
import { stances } from '../crew/figuresForTests.ts';
import { barrelPoint, lightYaw } from '../field/fronts.ts';
import type { G, Point } from '../render/g.ts';
import type { Host, Run } from '../run.ts';
import { setFrame, type Frame } from '../scene/frame.ts';
import { REF_SCREEN } from '../scene/screen.ts';
import { enemySize } from '../scene/shared.ts';
import {
  drawSoldier,
  loadSoldiers,
  patrolApproach,
  rifleAim,
  rifleTrail,
  soldierDirection,
  soldierPose,
} from './soldier.ts';
import { STRIKE } from './soldierIssue.ts';
import { LOOKS } from './soldierLooks.ts';
import { Spans } from './spans.ts';

let cellsPainted = 0;
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData: () => void cellsPainted++,
  });
} as unknown as typeof OffscreenCanvas;
setFrame({ run: { craters: [] } as unknown as Run, screen: REF_SCREEN } as Frame);

test('the reveal walks each file into its real post, stops on a footfall and hands control back in idle', () => {
  const posts = [
    [-10.6, -113],
    [5.4, -117],
    [-3.3, -119],
    [-20, -116.5],
    [17, -124],
    [8, -120],
    [15.2, -122.5],
    [22.2, -116],
    [-18.5, -126],
    [2, -125.8],
  ] as const;
  const frames = new Set<number>();
  for (let first = 0; first < 10; first++) {
    const guards = posts.map(([x, z], index) => ({ x, z, id: index + first }));
    const previous = guards.map((g) => patrolApproach(g, 0)!);
    for (let tick = 1; tick <= 360; tick++) {
      const age = tick / 60;
      for (const [i, guard] of guards.entries()) {
        const pose = patrolApproach(guard, age);
        if (age === 6) assert.equal(pose, undefined);
        if (!pose) continue;
        const last = previous[i]!;
        const step = Math.hypot(pose.x - last.x, pose.z - last.z);
        assert.ok(step < 0.0193);
        if (pose.frame === null) {
          assert.equal(pose.x, guard.x);
          assert.equal(pose.z, guard.z);
        } else frames.add(pose.frame);
        previous[i] = pose;
      }
      for (const [i, a] of previous.entries())
        for (let j = i + 1; j < previous.length; j++) {
          const b = previous[j]!;
          assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.2);
        }
    }
  }
  assert.equal(frames.size, 12);
});

function guard() {
  const e = { id: 0, status: 'attack', age: 0, cool: 0 } as Host;
  const gun: NonNullable<Host['rifle']> = {
    class: 'light',
    faction: 'Dorset',
    blade: false,
    charge: 0,
    locked: true,
    aim: [0, 1, 0],
    tracer: [0, 1, 0],
    facing: Math.PI,
    fired: null,
    reloading: false,
    suppressed: 0,
  };
  return { e, gun };
}

test('Dorset view rows follow the actor and camera through full turns', () => {
  for (const camera of [-5.1, 0, 1.8, 19]) {
    for (let row = 0; row < 8; row++) {
      const yaw = camera + Math.PI - (row * Math.PI) / 4;
      assert.equal(soldierDirection(camera, yaw), row);
      assert.equal(soldierDirection(camera, yaw + 6 * Math.PI), row);
    }
  }
});

test('the rifle lifts, holds its aim, then plays each burst from the trigger clock', () => {
  const { e, gun } = guard();
  assert.deepEqual(soldierPose(e, gun, 10), ['Raise', 0]);
  e.age = 0.14;
  assert.deepEqual(soldierPose(e, gun, 10.14), ['Raise', 7]);
  e.wind = true;
  e.age = 0.65;
  assert.deepEqual(soldierPose(e, gun, 10.65), ['Raise', 11]);
  e.age = 0.67;
  assert.deepEqual(soldierPose(e, gun, 10.67), ['AimFire', 0]);
  for (const [i, fire] of [10.68, 11, 11.32].entries()) {
    gun.fired = fire;
    gun.burst = i + 1;
    e.wind = false;
    e.dealt = true;
    e.age = fire - 10;
    assert.deepEqual(soldierPose(e, gun, fire), ['AimFire', 1]);
    assert.deepEqual(soldierPose(e, gun, fire + 0.08), ['AimFire', 4]);
    assert.deepEqual(soldierPose(e, gun, fire + 0.26), ['AimFire', 9]);
    e.age += 0.31;
    assert.deepEqual(soldierPose(e, gun, fire + 0.31), ['AimFire', 0]);
  }
  gun.suppressed = 0.4;
  assert.equal(soldierPose(e, gun, 11.34)[0], 'Idle');
});

test('the empty magazine leaves room for recoil and seats the replacement on the sound cue', () => {
  const { e, gun } = guard();
  gun.fired = 20;
  gun.reloading = true;
  e.status = 'idle';
  const sample = (cool: number) => {
    e.cool = cool;
    return soldierPose(e, gun, 21.7 - cool);
  };
  assert.deepEqual(sample(1.7), ['AimFire', 1]);
  assert.deepEqual(sample(1.56), ['Reload', 0]);
  assert.deepEqual(sample(0.49601), ['Reload', 25]);
  assert.deepEqual(sample(0.496), ['Reload', 26]);
  assert.deepEqual(sample(0), ['Reload', 35]);
});

test('the final shot settles into the twelve native Lower cels without an extra trigger delay', () => {
  const { e, gun } = guard();
  gun.fired = 31;
  e.status = 'idle';
  assert.deepEqual(soldierPose(e, gun, 31.299), ['AimFire', 9]);
  for (let i = 0; i < 12; i++) assert.deepEqual(soldierPose(e, gun, 31.3 + i * 0.02), ['Raise', 11 - i]);
  assert.equal(soldierPose(e, gun, 31.54)[0], 'Idle');
});

/** The soldiers' file with nothing painted in it, served in place of the art. */
async function unpainted() {
  mock.method(globalThis, 'fetch', () => {
    const cells = LOOKS * 122 * 8;
    const out = new ArrayBuffer(12 + 2 * cells + 4 * (cells + 1));
    new Uint32Array(out, 0, 3).set([0x32524f44, cells, 2 * cells]);
    return Promise.resolve(new Response(new Uint8Array(deflateSync(new Uint8Array(out)))));
  });
  await loadSoldiers();
  mock.restoreAll();
}

test('a guard can turn back to the patrol while the tracer keeps the original firing row', async () => {
  await unpainted();
  const { e, gun } = guard();
  e.x = e.z = 0;
  e.status = 'walk';
  gun.aim = [0, 1, -24];
  gun.tracer = [0, 1, -43];
  gun.fired = 1;
  gun.heading = Math.PI / 2;
  const g = {
    cam: { x: 0, y: 1, z: 0, yaw: 0 },
    dirty: () => {},
    cast: () => {},
    contact: () => {},
    sprite: () => {},
    rod: () => {},
  } as unknown as G;
  const rows: number[] = [];
  drawSoldier(g, e, gun, 1.15, 0, true, undefined, undefined, (cell) => {
    rows.push(cell % 8);
    return [55, 20];
  });
  assert.deepEqual(rows, [2, 4]);
});

test('a soldier who aims at the player shows his front wherever in the view he is, and fires from that picture', async () => {
  await unpainted();
  const cam = { x: 3, y: 1.6, z: 9, yaw: 0.7, pitch: 0 };
  for (const { x, z, yaw, side, what } of stances(cam)) {
    const { e, gun } = guard();
    Object.assign(e, { x, z, hurt: 0, wind: true, age: 0.8 });
    // The next round of a burst is due while the last one's tracer is still in the air.
    const aim: Point = [x + 8 * Math.sin(yaw), 1.2, z - 8 * Math.cos(yaw)];
    Object.assign(gun, { facing: yaw, aim, tracer: aim, fired: 9.88, burst: 1 });
    const rows: number[] = [],
      glints: number[][] = [];
    const g = new Proxy(
      { cam, glow: (...at: number[]) => glints.push(at.slice(0, 3)) },
      { get: (own, name) => own[name as keyof typeof own] ?? (() => undefined) },
    ) as unknown as G;
    drawSoldier(g, e, gun, 10, 0, true, undefined, undefined, (cell) => {
      rows.push(cell % 8);
      return [55, 20];
    });
    assert.deepEqual(rows, [side, side], what);
    // His barrel ends in the plane his picture stands in, which is square to the lens.
    assert.deepEqual(glints.at(-1), barrelPoint([x, 0, z], cam.yaw, enemySize.soldier / 60, [55, 20]), what);
  }
});

test('every shot is announced along its own line, from the first of the warning to the last round', () => {
  const lines = (change: Partial<Host>, weapon: Partial<NonNullable<Host['rifle']>>) => {
    const { e, gun } = guard();
    e.x = 0;
    e.z = -20;
    const quads: Parameters<G['quad']>[] = [];
    const g = {
      cam: { x: 0, y: 1.61, z: 0, yaw: 0, pitch: 0 },
      quad: (...args: Parameters<G['quad']>) => quads.push(args),
      glow: () => {},
    } as unknown as G;
    rifleAim(g, [0, 1.4, -20], { ...e, ...change }, { ...gun, aim: [0, 1.2, 0], ...weapon }, 5, true);
    return quads;
  };
  for (const kind of ['light', 'heavy', 'scout'] as const) {
    const warned = lines({ wind: true, age: 0.2 }, { class: kind, charge: 0.2, locked: false });
    assert.ok(warned.length > 10, kind);
    // Held, one unbroken ribbon joins the dashes.
    const held = lines({ wind: true, age: 0.2 }, { class: kind, charge: 0.2, locked: true });
    assert.equal(held.length, warned.length + 1, kind);
    assert.ok(lines({ wind: false, dealt: true }, { class: kind, charge: 1, locked: true, burst: 1 }).length, kind);
  }
  assert.equal(lines({ wind: true }, { blade: true }).length, 0);
  assert.equal(lines({ wind: true }, { suppressed: 0.3 }).length, 0);
  assert.equal(lines({ status: 'idle' }, {}).length, 0);
});

test('the heavy rifle, the marksman and the blade each keep their own clock', () => {
  const { e, gun } = guard();
  e.wind = true;
  gun.class = 'heavy';
  e.age = 0.9;
  assert.deepEqual(soldierPose(e, gun, 10), ['Raise', 11]);
  e.age = 0.94;
  assert.deepEqual(soldierPose(e, gun, 10), ['AimFire', 0]);
  gun.class = 'scout';
  assert.deepEqual(soldierPose(e, gun, 10), ['Raise', 11]);
  // His rifle is still climbing when a carbine would be coming down.
  Object.assign(e, { status: 'idle', wind: false });
  gun.fired = 10;
  assert.deepEqual(soldierPose(e, gun, 10.4), ['AimFire', 9]);
  gun.blade = true;
  e.status = 'attack';
  const cel = (age: number) => soldierPose({ ...e, age }, gun, 12);
  assert.deepEqual(cel(0), ['Blade', 0]);
  assert.deepEqual(cel(0.6), ['Blade', 6]);
  assert.deepEqual(cel(STRIKE - 0.01), ['Blade', 7]);
  assert.deepEqual(cel(STRIKE), ['Blade', 8]);
  assert.deepEqual(cel(1.34), ['Blade', 11]);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const open = (name: ArtName) => new Uint8Array(inflateSync(readFileSync(join(stage, ART[name][0])))).buffer;
  test("each look's barrel is where its flash is painted, and the Sentry's where the player's own rig has it", () => {
    const rig = fieldAtlas(open('mission/crew/field'));
    const sheet = new Spans(open('mission/soldiers/dorset'), LOOKS * 122 * 8);
    const firing = 12 + 16 + 24 + 12;
    for (let look = 0; look < LOOKS; look++)
      for (let dir = 0; dir < 8; dir++) {
        const cell = (look * 122 + firing + 1) * 8 + dir;
        const [u, v] = sheet.extra.subarray(2 * cell, 2 * cell + 2);
        if (look < 3) assert.deepEqual([u, v], rig.socket('Dorset', 'AimFire', dir, -1, 1));
        let hot = 0;
        sheet.visit(cell, (pixel, colour) => {
          const near = Math.hypot((pixel % 96) - u!, Math.floor(pixel / 96) - v!) < 7;
          if (near && (colour & 255) > 220 && ((colour >> 8) & 255) > 150) hot++;
        });
        assert.ok(hot > 8, `${look}/${dir} has ${hot}`);
      }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test('feet follow travel rather than render time and adopt the lasting limp', () => {
  const { e, gun } = guard();
  e.status = 'walk';
  gun.step = (40 * 1.85) / 60;
  assert.deepEqual(soldierPose(e, gun, 0), ['Sprint', 8]);
  assert.deepEqual(soldierPose(e, gun, 20), ['Sprint', 8]);
  gun.fired = 19.85;
  assert.deepEqual(soldierPose(e, gun, 20), ['Sprint', 8]);
  e.limp = true;
  gun.step = (18 * 1.85) / 60;
  assert.deepEqual(soldierPose(e, gun, 20), ['Walk', 6]);
  gun.step *= 2;
  assert.deepEqual(soldierPose(e, gun, 21), ['Walk', 0]);
});

test('a tracer terminates at the actual impact, including a shot blocked by cover', () => {
  const rods: [Point, Point][] = [];
  let lights = 0;
  const g = {
    cam: { x: 0, y: 1, z: 0 },
    rod: (a: Point, b: Point) => rods.push([a, b]),
    glow: () => lights++,
  } as unknown as G;
  const origin: Point = [0, 1, -10];
  const end: Point = [0, 1, -3];
  rifleTrail(g, origin, end, 0.078, true);
  assert.equal(lights, 1);
  assert.equal(rods.length, 1);
  const [from, to] = rods[0]!;
  assert.deepEqual(to, end);
  assert.ok(from[2] > origin[2] && from[2] < end[2]);
  rifleTrail(g, origin, end, 0.12, false);
  rifleTrail(g, origin, origin, 0.06, false);
  rifleTrail(g, origin, end, -0.03, false);
  assert.equal(rods.length, 1);
});

test('the same rifle exposure casts from the light as the eye goes all the way round him', () => {
  const { e, gun } = guard();
  e.x = 2;
  e.z = -113;
  e.hurt = 0;
  gun.facing = Math.PI;
  gun.fired = 10;
  const lit: unknown[][] = [];
  const seen: unknown[] = [];
  const boots: unknown[][] = [];
  for (let i = 0; i < 8; i++) {
    const yaw = lightYaw + (i * Math.PI) / 4;
    const g = {
      cam: { x: 2 - 3 * Math.sin(yaw), y: 2, z: -113 + 3 * Math.cos(yaw), yaw },
      casts: true,
      dirty() {},
      cast: (...args: unknown[]) => lit.push(args),
      contact: (...args: unknown[]) => boots.push(args),
      sprite: (page: unknown) => seen.push(page),
      glow() {},
      rod() {},
    } as unknown as G;
    drawSoldier(g, e, gun, 10.08, 0.018, true, undefined, undefined, () => [52, 22]);
  }
  assert.equal(new Set(seen).size, 8);
  assert.equal(lit.length, 8);
  // The light sees what an eye along its rays does, wherever the player's is.
  for (const [page, x, , z, , , uv] of lit)
    assert.deepEqual([page === seen[0], x, z, uv], [true, 2, -113, [0, 0, 1, 1]]);
  for (const [i, [x, y, z, , , , sole]] of boots.entries()) {
    assert.deepEqual([x, y, z], [2, 0.018, -113]);
    assert.deepEqual(sole, [seen[i], 48, 72]);
  }
});

test('a soldier is painted from the side of the light only for a renderer that casts his shadow', () => {
  const { e, gun } = guard();
  const calls: string[] = [];
  const draw = (id: number, casts?: boolean) => {
    const pen = { cam: { x: 0, y: 2, z: 8, yaw: lightYaw + Math.PI, pitch: 0 }, casts };
    const g = new Proxy(pen, {
      get: (own, name: string): unknown => (name in own ? own[name as keyof typeof own] : () => void calls.push(name)),
    }) as unknown as G;
    cellsPainted = 0;
    drawSoldier(g, { ...e, id, hurt: 0 }, gun, 5, 0, true, undefined, undefined, () => [52, 22]);
    return [cellsPainted, calls.splice(0).filter((name) => name === 'cast').length];
  };
  // Each has a look of his own, so none of his cells has been painted yet.
  assert.deepEqual(
    [draw(7), draw(8, true)],
    [
      [1, 0],
      [2, 1],
    ],
  );
});

test('a nearby squad shot proposes one short lamp at the real muzzle in its own tracer colour', () => {
  const offered: Parameters<G['light']>[] = [];
  const g = {
    cam: { x: 0, y: 1, z: 0 },
    light: (...a: Parameters<G['light']>) => offered.push(a),
    glow() {},
    rod() {},
  } as unknown as G;
  const tip: Point = [0.05, 1.2, -3];
  const end: Point = [0, 1, -14];
  rifleTrail(g, tip, end, 0.01, false, tip, '#a9efe4');
  rifleTrail(g, tip, end, 0.01, true);
  rifleTrail(g, tip, end, 0.06, false);
  rifleTrail(g, end, tip, 0.01, false);
  assert.equal(offered.length, 1);
  assert.deepEqual(offered[0]!.slice(0, 4), [...tip, '#a9efe4']);
  assert.equal(offered[0]![6], 'muzzle');
});

test('issued bursts and magazine changes follow their field timing on the class sheet', () => {
  const { e, gun } = guard();
  gun.drill = { variant: 1, interval: 0.12, spread: 0.88, burst: 3, reload: 1.52 };
  gun.burst = 1;
  gun.fired = 10;
  e.dealt = true;
  e.age = 0.79;
  assert.deepEqual(soldierPose(e, gun, 10.11), ['AimFire', 0]);
  gun.reloading = true;
  e.status = 'idle';
  e.cool = 1.52;
  assert.deepEqual(soldierPose(e, gun, 20), ['Reload', 0]);
  e.cool = 0;
  assert.deepEqual(soldierPose(e, gun, 21.52), ['Reload', 35]);
});
