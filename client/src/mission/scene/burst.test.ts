import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Particle } from '../run.ts';
import { burst, expire, seeded } from './burst.ts';

test("the generator gives the numbers of ChatGPT's seeded Math.random", () => {
  const random = seeded(1847);
  assert.deepEqual([random(), random(), random()], [0.9518773057498038, 0.8084211649838835, 0.47571277152746916]);
});

test("a burst makes the particles ChatGPT's rules made from the same numbers", () => {
  const fx: Particle[] = [];
  burst(fx, 12.5, seeded(1847), 1, 0.4, -20, '#b43827', 3, 4.4);
  assert.deepEqual(fx, [
    {
      x: 1,
      y: 0.4,
      z: -20,
      vx: -1.1345139845825523,
      vy: 1.92890638656442,
      vz: 3.6371004105520246,
      born: 12.5,
      life: 0.2648534714081325,
      color: '#b43827',
      size: 0.023112174972891808,
    },
    {
      x: 1,
      y: 0.4,
      z: -20,
      vx: -2.1716374343973497,
      vy: 2.887114687226012,
      vz: -1.7113394802047028,
      born: 12.5,
      life: 0.31010177893098445,
      color: '#b43827',
      size: 0.03405328423529863,
    },
    {
      x: 1,
      y: 0.4,
      z: -20,
      vx: -2.7561030400120203,
      vy: 3.8352633524669297,
      vz: 1.4703410766061216,
      born: 12.5,
      life: 0.8378175866021775,
      color: '#b43827',
      size: 0.03523603731393814,
    },
  ]);
});

test('past 245 particles the oldest give way, and spent ones expire', () => {
  const fx: Particle[] = [];
  for (let k = 0; k < 18; k++) burst(fx, k * 0.05, seeded(k), 0, 0, 0, '#fff', 14);
  assert.equal(fx.length, 252);
  const first = fx[14];
  burst(fx, 1, seeded(99), 0, 0, 0, '#fff', 14);
  assert.equal(fx.length, 252);
  assert.equal(fx[0], first);
  const alive = expire(fx, 1.3);
  assert.ok(alive.length > 0 && alive.length < fx.length);
  assert.ok(alive.every((x) => 1.3 - x.born < x.life));
  assert.ok(fx.filter((x) => !alive.includes(x)).every((x) => 1.3 - x.born >= x.life));
});
