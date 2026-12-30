import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basis, project } from '../render/geometry.ts';
import { survey } from './survey.ts';
import type { FieldAtlas } from '../crew/fieldAtlas.ts';
import { stances } from '../crew/figuresForTests.ts';
import type { G, Picture } from '../render/g.ts';
import { fronts, combatant, facing, hipSocket, firefight, sideFrom } from './fronts.ts';
import { height } from './ground.ts';
import { airframe } from './conflictClock.ts';

test('the opening survey frames all four fronts separately from above the cruiser screen', () => {
  for (const t of [0, 0.9, 2.9]) {
    const c = survey(t);
    assert.ok(c.y > 190 && c.pitch < -0.55);
    const points = fronts.map(({ x, z }) => project(c, basis(c), x, height(x, z), z));
    for (const a of points) {
      assert.ok(a.depth > 200 && a.x > 40 && a.x < 728 && a.y > 55 && a.y < 390);
      for (const b of points) if (b !== a) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 65);
    }
  }
  for (let i = 0; i < 13; i++) for (let t = 0; t < 120; t++) assert.ok(airframe(t, i).y >= 115);
});

test('the rail dives through the battle, clears the ground continuously and stops at the breach', () => {
  assert.deepEqual(survey(-1), survey(0));
  assert.ok(survey(0).y > 275);
  let last = survey(0);
  for (let i = 1; i <= 1080; i++) {
    const c = survey(i / 60);
    assert.ok(c.y > height(c.x, c.z) + 1.5 && c.fov > 0.7 && c.fov < 1.1);
    assert.ok(Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z) < 1.14);
    assert.ok(Math.abs(c.yaw - last.yaw) < 0.02 && Math.abs(c.pitch - last.pitch) < 0.01);
    for (let j = 10; j < 13; j++) {
      const ship = airframe(i / 60, j);
      const clearance = Math.hypot(Math.max(0, Math.abs(ship.x - c.x) - 18), ship.y - c.y, ship.z - c.z);
      assert.ok(clearance > 10);
    }
    last = c;
  }
  assert.ok(Math.abs(survey(9).z - fronts[0].z) < 12 && survey(9).y < 11);
  const end = { x: 11, y: 7.96, z: -47, yaw: 4.705, pitch: -0.04, fov: 0.94 };
  assert.deepEqual(survey(18), end);
  assert.deepEqual(survey(30), end);
});

test('the four allied and opposing rig variants manoeuvre and fire in native atlas rows, away from the apron', () => {
  assert.deepEqual(
    [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ].map(([x, z]) => facing(x!, z!, 0)),
    [0, 2, 4, 6],
  );
  assert.equal(facing(1, 0, Math.PI / 2), 4);
  const teams = new Set<number>();
  for (const front of fronts)
    for (let i = 0; i < front.units; i++) {
      const poses = new Set<number>();
      for (let frame = 0; frame < 768; frame++) {
        const t = frame * 0.01;
        const { team, cel, z, x } = combatant(front, i, t);
        teams.add(team);
        poses.add(cel);
        assert.ok(z < -175 && (x - front.x) * (i % 2 ? 1 : -1) > 10);
      }
      assert.equal(poses.size, 23);
    }
  assert.equal(teams.size, 4);
});

test('interceptors fly against the convoy and stay within their lanes after successive wraps', () => {
  assert.ok(airframe(2, 5).x < airframe(1, 5).x);
  assert.ok(airframe(2, 4).x > airframe(1, 4).x);
  for (let t = 0; t < 1200; t += 0.7) {
    for (let i = 4; i < 10; i++) {
      const ship = airframe(t, i);
      assert.ok(ship.x >= -640 && ship.x < 640 && ship.y >= 115);
      if (i > 4) assert.ok(airframe(t, i - 1).z - ship.z > 5);
    }
  }
});

test('the close flyover shows Dorset and both movement directions plant over a two-cycle advance', () => {
  const front = fronts[0];
  assert.equal(front.teams[1], 2);
  const frame = (ms: number) => combatant(front, 1, (7680 - 1771 - front.spread * 79 + ms) / 1000);
  const travel = (2 * 36 * 1.84) / 60;
  assert.ok(Math.abs(frame(0).x - frame(1920).x - travel) < 1e-6);
  assert.ok(Math.abs(frame(5760).x - frame(3840).x - travel) < 1e-6);
  assert.equal(frame(0).cel, 11);
  assert.equal(frame(3840).cel, 11);
  assert.equal(frame(3920).cel, 22);
});

test('the four fireteams trigger on their own exposure and project the planted hip-fire socket', () => {
  for (const front of fronts) {
    for (const i of [0, 1]) {
      const team = front.teams[i]!;
      const start = 7680 + 1920 - i * 1771 - front.spread * 79;
      const sample = (ms: number) => combatant(front, i, (start + ms) / 1000);
      const trigger = team === 1 ? 24 : 20;
      assert.equal(sample(trigger - 0.01).cel, 1);
      assert.equal(sample(trigger).cel, 2);
      assert.equal(sample(trigger).shot, 0);
      for (let dt = 0; dt < 83; dt++) {
        const frame = sample(trigger + dt).cel - 1;
        for (let dir = 0; dir < 8; dir++) {
          const socket = hipSocket(
            {
              socket(gun, clip, row, step, index) {
                assert.equal(gun, ['Crimson', 'Jovian', null, 'Saturnian'][team]);
                assert.deepEqual([clip, row, step, index], ['Fire', dir, -1, frame]);
                return [row, frame];
              },
            },
            team,
            dir,
            frame,
          );
          if (team !== 2) assert.deepEqual(socket, [dir, frame]);
          else if (dir === 2)
            assert.deepEqual(
              socket,
              [
                [87, 38],
                [85, 35],
                [84, 34],
                [84, 35],
              ][frame - 1],
            );
          else assert.ok(socket[0] > 0 && socket[0] < 96 && socket[1] > 0 && socket[1] < 80);
        }
      }
    }
  }
});

test('every firefight casts its active weapon and stride over the terrain, with a separate contact at its boots', () => {
  const atlas = {} as Picture;
  const rows: Parameters<G['tile']>[] = [];
  const light: Parameters<G['cast']>[] = [];
  const boots: Parameters<G['contact']>[] = [];
  const g = {
    cam: survey(9),
    project: () => ({ depth: 5, k: 12 }),
    tile: (...args: Parameters<G['tile']>) => rows.push(args),
    cast: (...args: Parameters<G['cast']>) => light.push(args),
    contact: (...args: Parameters<G['contact']>) => boots.push(args),
    glow() {},
    rod() {},
  } as unknown as G;
  firefight(g, atlas, 1.2, { socket: () => [42, 38] } as unknown as FieldAtlas);
  assert.equal(
    light.length,
    fronts.reduce((n, f) => n + f.units, 0),
  );
  assert.equal(boots.length, light.length);
  for (const [i, [page, x, y, z, , , uv]] of light.entries()) {
    assert.equal(page, atlas);
    assert.ok(uv && uv !== 'fall');
    const crop = rows[i]![5]!;
    assert.equal(uv[0], crop[0]);
    assert.equal(uv[2], crop[2]);
    assert.equal(Math.floor(uv[1] * 4), Math.floor(crop[1] * 4));
    assert.equal(y, rows[i]![3][1]);
    const [a, b, c, , , , sole] = boots[i]!;
    assert.deepEqual([a, b, c], [x, height(x, z) + 0.021, z]);
    assert.equal(sole?.[0], atlas);
    assert.equal(sole?.[2], crop[1] * 32 * 80 + 72);
  }
});

test('a fighter shows the side that is to the eye, and the same one as it looks about', () => {
  const eye = survey(9);
  for (const { x, z, yaw, side, what } of stances(eye))
    assert.equal(facing(Math.sin(yaw), -Math.cos(yaw), sideFrom(eye, x, z)), side, what);
  // No line leads from an eye to the body it looks out of.
  assert.equal(sideFrom(eye, eye.x, eye.z), eye.yaw);
  const sides = (yaw: number) => {
    const rows: number[] = [];
    const tile = (...[, , , , , crop]: Parameters<G['tile']>) => rows.push(Math.round(crop![1] * 32) % 8);
    const known = { cam: { ...eye, yaw }, project: () => ({ depth: 5, k: 12 }), tile };
    const g = new Proxy(known, { get: (own, name) => own[name as keyof typeof own] ?? (() => undefined) });
    firefight(g as unknown as G, {} as Picture, 1.2, { socket: () => [42, 38] } as unknown as FieldAtlas);
    return rows;
  };
  for (const turn of [-0.8, 0.8]) assert.deepEqual(sides(eye.yaw + turn), sides(eye.yaw));
});
