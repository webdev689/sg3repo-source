import assert from 'node:assert/strict';
import { test } from 'node:test';
import { courtSight } from '../gpu/courtSight.ts';
import { resident, type City, type Person } from '../gpu/raumData.ts';
import { CourtCrowd } from './courtCrowd.ts';
import { canAddress, courtResident } from './courtResidents.ts';

const post: Person = {
  id: 'detail-0-gate',
  name: 'Gate',
  role: 'gate',
  lines: [],
  outfit: 36,
  track: [[0, -2, 0, 'idle', 0]],
};
function street(...people: Person[]): City {
  return {
    people: people.map(courtResident),
    parts: [],
    tex: {},
    lights: [],
    glows: [],
    flora: [],
    movers: [],
    blocks: [],
    cutData: { clips: [], periods: { salute: 1.44 }, aliases: {}, once: [], samples: '', poses: '' },
  };
}

test('an oncoming commander receives one salute, never a civilian prompt or a salute through a wall', () => {
  const city = street(post);
  const actor = city.people[0]!;
  assert.equal(actor.name, '');
  assert.ok(!canAddress(actor));
  const crowd = new CourtCrowd(city);
  const sample = (t: number, x = 2, z = 2) => crowd.sample(t, [], { x, z })[0]!.pose;
  assert.equal(sample(0, 0, -5).action, 'idle');
  assert.equal(sample(1, 0, -5).action, 'idle');
  assert.equal(sample(3).action, 'idle');
  const response = sample(3.7);
  assert.equal(response.action, 'salute');
  assert.ok(Math.abs(response.yaw - Math.atan2(2, 4)) < 1e-6);
  assert.equal(sample(5.6).action, 'idle');
  assert.equal(sample(15).action, 'idle');
  sample(16, 0, 13);
  sample(17);
  assert.equal(sample(18).action, 'salute');
  const blocked = street(post);
  blocked.parts.push({ id: 'Wall', first: 0, count: 3, min: [-3, 0, 0], max: [3, 4, 0], track: [] });
  const data = new Float32Array(36);
  data.set([-3, 0, 0], 0);
  data.set([3, 0, 0], 12);
  data.set([0, 4, 0], 24);
  const wall = courtSight(blocked, [data]);
  const hidden = new CourtCrowd(blocked);
  for (const t of [0, 0.7, 1.3]) assert.equal(hidden.sample(t, wall, { x: 0, z: 2 })[0]!.pose.action, 'idle');
});

test('a porter waits without losing the parcel, resumes from the same spot and leaves the other clocks alone', () => {
  const parcel: Person = {
    ...post,
    id: 'local-0',
    outfit: 8,
    track: Array.from({ length: 40 }, (_unused, i) => [0, i / 6, 0, 'carry', i / 6]),
  };
  const pair: Person = { ...parcel, id: 'square-parts', track: [...parcel.track, [0, 7, 0, 'talk', 0]] };
  const crowd = new CourtCrowd(street(parcel, pair));
  const player = { x: 0, z: 2 };
  assert.equal(crowd.sample(0, [], player)[0]!.pose.action, 'carry');
  const wait = crowd.sample(1, [], player);
  assert.equal(wait[0]!.pose.action, 'carryIdle');
  const held = crowd.sample(4, [], player);
  assert.equal(held[0]!.pose.z, 1);
  assert.equal(held[0]!.pose.age, 3);
  assert.deepEqual(held[1]!.pose, resident(pair, 4));
  const clear = { x: 2, z: 2 };
  assert.deepEqual(crowd.sample(4.1, [], clear)[0]!.pose, resident(parcel, 1));
  assert.deepEqual(crowd.sample(4.6, [], clear)[0]!.pose, resident(parcel, 1.5));
});
