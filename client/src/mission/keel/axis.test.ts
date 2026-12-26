import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORBIT, type Impact } from '../../gpu/bridgeAxis.ts';
import { SKY_WORLDS } from '../../platform/skyCatalog.ts';
import { drawAxisBody, drawAxisBeam, type AxisDrawing } from '../field/axis.ts';
import { roundly } from '../render/geometry.ts';
import { passage, windowAxis } from './axis.ts';

const over = (elapsed: number, planet = 'Brindle', steady = false) => ({
  time: elapsed,
  planet,
  war: {
    planet,
    hour: 480018 + elapsed / 3600,
    elapsed,
    steady,
    present: true,
    firing: true,
    regions: [0, 0, 0, 0, 1],
  },
});
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`);

test('a strike only belongs to this vessel’s settled known sky, separate from the film', () => {
  const view = over(6);
  for (const orbit of [
    { ...view, planet: 'Nacre' },
    over(6, 'Unknown'),
    { ...view, streaks: 0.1 },
    { ...view, wound: 1 },
    { ...view, war: undefined },
    { ...view, war: { ...view.war, present: false } },
  ]) {
    assert.equal(passage(orbit), undefined);
  }
  const still = passage(over(0, 'Brindle', true))!;
  assert.deepEqual(passage(over(65, 'Brindle', true)), still);
  assert.equal(still.force, 0);
  assert.equal(still.flash, 0);
  assert.equal(still.width, 1);
  assert.deepEqual(
    passage({ ...view, war: { ...view.war, firing: false } }),
    still,
    'a saved last front stops the firing',
  );
});

test('the first wave begins at the illuminated foot, follows the film and survives a jump', () => {
  const first = passage(over(0))!;
  assert.equal(first.force, 0);
  assert.ok(first.hits.every((hit) => hit[3] < 0));
  const strike = passage(over(6))!;
  assert.equal(strike.force, 1);
  // The film's front travels at 70 m/s after 0.25 seconds of initial light.
  close(strike.hits[0][3] * 5600, 122.5);
  const jump = passage(over(14.5))!;
  assert.equal(jump.width, 0);
  assert.ok(jump.hits[0][0] < 0 && jump.hits[1][0] > 0);
  assert.ok(jump.hits[0][3] < 0 && jump.hits[1][3] > 0);
  assert.equal(jump.force, 0);
  const next = passage(over(22))!;
  close(next.hits[0][3], strike.hits[0][3]);
  assert.ok(next.hits[1][3] > strike.hits[0][3]);
  assert.equal(next.width, 1);
});

test('each target is on the visible cap and the scar stays at the same map longitude across the handover', () => {
  const { sin, cos, atan2, hypot } = Math;
  for (const { id } of SKY_WORLDS) {
    const pole = id === 'raum' ? ORBIT.pitch.raum : id === 'nacre' ? ORBIT.pitch.nacre : ORBIT.pitch.other;
    const longitude = ([x, y, z]: Impact, time: number) => atan2(x, y * cos(pole) - z * sin(pole)) + time * ORBIT.spin;
    for (let turn = 0; turn < 12; turn++) {
      const time = 4 + turn * 16;
      const hit = passage(over(time, id))!.hits[0];
      const [x, y, z] = hit;
      close(hypot(x, y, z), 1);
      const down = cos(ORBIT.tilt) - ORBIT.radius * y,
        ahead = sin(ORBIT.tilt) - ORBIT.radius * z;
      assert.ok(ahead > 0.06 && down > 0 && Math.abs(atan2(x * ORBIT.radius, ahead)) < 0.4);
      assert.ok(down * y + ahead * z > x * x * ORBIT.radius, 'the planet does not hide the strike');
      const later = passage(over(time + 16, id))!.hits;
      close(longitude(hit, time), longitude(later[1], time + 16));
      assert.ok(hypot(...later[0].slice(0, 3).map((v, i) => v - later[1][i]!)) > 0.024);
    }
  }
});

test('the window contains the field mesh and beam, with their own glow pass and reusable buffers', () => {
  const render = windowAxis();
  const mesh = render(over(6))!.mesh!;
  let corners = 0,
    lights = 0;
  const counter: AxisDrawing = {
    tri() {
      corners += 3;
    },
    quad() {
      corners += 6;
    },
    rod(_a, _b, r, _color, sides) {
      corners += 12 * roundly(r, sides);
    },
    glow() {
      lights += 6;
    },
  };
  const axis = { x: 0, y: 490, z: 0, power: 1, open: 1 };
  drawAxisBody(counter, axis, 6, false);
  drawAxisBeam(counter, axis, 0, 1, 6, false);
  assert.deepEqual(
    mesh.specs.map((s) => [s.mode, s.len]),
    [
      [0, corners],
      [5, lights],
    ],
  );
  assert.ok(corners > 4000 && lights > 100);
  assert.ok(mesh.data.subarray(0, mesh.count).every(Number.isFinite));
  assert.equal(render(over(6.01))!.mesh, mesh);
  assert.equal(render(over(7))!.mesh!.data, mesh.data);
  assert.equal(render({ planet: 'Brindle', time: 7 }), undefined);
});

test('every strike in a full three-day stand clears the two cooling impact centres, including after a late join', () => {
  const { hypot } = Math;
  for (const planet of ['Brindle', 'Nacre']) {
    for (let seconds = 4; seconds < 72 * 3600; seconds += 16) {
      const [hit, first, second] = passage(over(seconds, planet))!.hits;
      for (const last of [first, second]) {
        if (last[3] < 0) continue;
        const separation = hypot(hit[0] - last[0], hit[1] - last[1], hit[2] - last[2]);
        assert.ok(separation > 0.024, `${planet} ${seconds} seconds, separation ${separation}`);
      }
    }
  }
  const later = over(20 * 3600 + 5.25);
  assert.deepEqual(
    passage(later),
    passage({ ...later, time: 0.01 }),
    'the game tick clock has no bearing on the attack',
  );
});

test('the whole ring and beam are culled behind the player, but the wave and light stay', () => {
  const view = Float32Array.of(0, 1.6, -15, 1, -1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 0, 0);
  const build = windowAxis();
  const behind = build(over(6), view)!;
  assert.equal(behind.mesh, undefined);
  assert.ok(behind.hits[0][3] > 0 && behind.flash > 0);
  view[14] = -1;
  const front = build(over(6), view)!;
  assert.ok(front.mesh && front.mesh.count > 0);
  assert.deepEqual(behind.hits, front.hits);
});
