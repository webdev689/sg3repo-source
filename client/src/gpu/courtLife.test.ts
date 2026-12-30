import { courtHeight, courtSeats, seatedAt } from './courtAnnex.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { ART } from '../platform/art.ts';
import { envoyApproach } from './districtAlley.ts';
import { courtBoundary, expandCourt } from './districts.ts';
import { resident, residentHz, shortest, type City, type Person } from './raumData.ts';
import { residentFrame } from './raumCards.ts';
import { seatClip, settleTicks } from './courtShift.ts';
import { sitting } from './courtSeat.ts';

function street(staffed = false) {
  const source = (id: string, outfit: number): Person => ({
    id,
    outfit,
    name: id,
    role: 'Worker',
    lines: ['Morning.'],
    track: [[0, 0, 0, 'idle', 0]],
  });
  const people = Array.from({ length: 24 }, (_unused, i) => source('local-' + i, i));
  people.push(source('vendor-atelier', 24), source('squad/31', 25));
  const city: City = {
    people,
    parts: [],
    blocks: [],
    glows: [],
    lights: [],
    movers: [],
    flora: [],
    tex: { glyph0: [0, 0, 1, 1], glyph1: [0, 0, 1, 1], glyph2: [0, 0, 1, 1], glyph3: [0, 0, 1, 1] },
    cutData: {
      clips: staffed ? Array.from({ length: 48 }, () => ({})) : [],
      periods: {
        idle: 4,
        talk: 2.4,
        read: 2.7,
        glanceLeft: 1.8,
        glanceRight: 1.8,
        carryIdle: 1,
        work: 2,
        wave: 2,
        point: 2.4,
      },
      aliases: {},
      once: [],
      samples: '',
      poses: '',
    },
  };
  expandCourt(city, new Float32Array(), () => [0, 0, 1, 1]);
  return city;
}

function spaced(city: City) {
  const paths: [number, number][][] = [];
  const pads = [
    [0, 20],
    [0, -22],
    [8, 0],
    [-8, 0],
  ] as const;
  for (const { id, track } of city.people) {
    if (!/^(local|detail|square)-/.test(id)) continue;
    const path: [number, number][] = [];
    for (const [i, [x, z, yaw, task, age]] of track.entries()) {
      const [endX, endZ, endYaw, endTask, endAge] = track[(i + 1) % track.length]!;
      if (endTask === task) assert.ok(Math.abs(endAge - age - 1 / residentHz) < 1e-8, id);
      else assert.equal(endAge, 0, id);
      const stride = Math.hypot(endX - x, endZ - z);
      assert.ok(Number.isFinite(age) && Math.abs(shortest(yaw, endYaw, 1) - yaw) < 0.8, id);
      assert.ok(stride * residentHz <= 1.3, id);
      if (stride > 0) {
        assert.ok(task === 'walk' || task === 'carry', id);
        assert.ok(Math.cos(yaw - Math.atan2(endX - x, endZ - z)) > 0.999, id);
      }
      if (path.at(-1)?.[0] === x && path.at(-1)?.[1] === z) continue;
      path.push([x, z]);
      assert.ok(courtBoundary(x, z), id);
      for (const [padX, padZ] of pads) assert.ok(Math.hypot(x - padX, z - padZ) > 2.75, id + ' crosses a transfer pad');
      // Require extra clearance even when a corner falls between two native samples.
      for (const block of city.blocks) {
        const across = x - block.x,
          along = z - block.z;
        const outerX = Math.abs(across * block.c - along * block.s) - block.w / 2;
        const outerZ = Math.abs(across * block.s + along * block.c) - block.d / 2;
        assert.ok(Math.max(outerX, outerZ) > 0.46, id + ' crosses a fixture');
      }
      // Compare routes across every relative phase, including the return trips.
      for (const other of paths)
        for (const [otherX, otherZ] of other)
          assert.ok((otherX - x) ** 2 + (otherZ - z) ** 2 >= 1.5 ** 2, id + ' shares a lane');
    }
    paths.push(path);
  }
}

test('one cast works across the square and all four districts, with the Atelier clerk and squad kept separate', () => {
  const city = street();
  assert.equal(city.people.length, 26);
  const counts = [0, 0, 0, 0, 0];
  for (const [i, person] of city.people.entries()) {
    assert.equal(person.outfit, i);
    if (i >= 24) {
      assert.deepEqual(person.track, [[0, 0, 0, 'idle', 0]]);
      continue;
    }
    assert.equal(person.id, 'local-' + i);
    const { x, z } = resident(person, 0);
    const area = Math.abs(z) < 25 ? 4 : (z < 0 ? 0 : 2) + (x < 0 ? 0 : 1);
    counts[area] = counts[area]! + 1;
    const actions = new Set(person.track.map((row) => row[3]));
    assert.ok(actions.has('walk') && actions.has('read'), person.id);
    assert.equal(actions.has('carry'), i < 6);
    assert.equal(actions.has('carryIdle'), i < 6);
    if (i < 6) {
      const { track } = person;
      const transition = (from: string, to: string) =>
        track.some((row, k) => row[3] === from && track[(k + 1) % track.length]![3] === to);
      assert.ok(transition('work', 'carryIdle') && transition('carryIdle', 'work'), person.id);
    }
  }
  assert.deepEqual(counts, [4, 4, 4, 4, 8]);
  spaced(city);
});

test('the market and lookout conversations stay face to face, alternate turns and stop before walking away', () => {
  const city = street();
  for (const [left, right] of [
    [13, 16],
    [18, 19],
  ] as const) {
    const a = city.people[left]!,
      b = city.people[right]!;
    assert.equal(a.track.length, b.track.length);
    const heard = new Set<boolean>();
    for (let i = 0; i < a.track.length; i++) {
      const time = (a.track.length * 100 + i + 0.5) / residentHz;
      const first = resident(a, time),
        second = resident(b, time);
      if (first.action !== 'talk' && second.action !== 'talk') continue;
      const response = first.action === 'talk';
      heard.add(response);
      assert.equal(response ? second.action : first.action, 'idle');
      assert.ok(Math.hypot(first.x - second.x, first.z - second.z) < 2);
      assert.ok(Math.sin(first.yaw) > 0.99 && Math.sin(second.yaw) < -0.99);
    }
    assert.equal(heard.size, 2);
  }
});

test('locals use all four promenades and work inside every hall without walking up the envoy sightline', () => {
  const { people } = street();
  const promenades = new Set<number>();
  const halls = new Set<number>();
  for (const { id, track } of people) {
    if (!id.startsWith('local-')) continue;
    for (const [x, z, , action] of track) {
      const district = (z < 0 ? 0 : 2) + (x < 0 ? 0 : 1);
      if (Math.abs(z) < 24) {
        if (Math.abs(x) > 20 && action !== 'walk') promenades.add(district);
        continue;
      }
      const approach = envoyApproach(district);
      assert.ok(Math.abs(x - approach.x) > 1.8, id + ' blocks the centre of a district');
      if (action === 'work' && Math.hypot(x - approach.x, z - approach.z) < 3) halls.add(district);
    }
  }
  assert.deepEqual(promenades, new Set([0, 1, 2, 3]));
  assert.deepEqual(halls, new Set([0, 1, 2, 3]));
});

test('each gate and hall stays staffed through every shift, with a patrol and a runner in its own uniform', () => {
  const city = street(true);
  const find = (id: string) => city.people.find((actor) => actor.id === id)!;
  const square = city.people.filter((actor) => actor.id.startsWith('square-'));
  assert.equal(square.length, 8);
  const looks = new Set<number>();
  for (let i = 0; i < 4; i++) {
    const member = (job: string) => find('detail-' + i + '-' + job);
    for (const job of ['gate', 'officer', 'patrol', 'runner']) {
      const person = member(job);
      assert.equal(person.outfit % 4, i);
      looks.add(person.outfit);
      for (const [x, z] of person.track) {
        assert.equal((z < 0 ? 0 : 2) + (x > 0 ? 1 : 0), i);
        assert.ok(Math.abs(Math.abs(x) - 15.5) > 1.6, person.id);
        if (job === 'gate') assert.ok(Math.abs(z) > 24 && Math.abs(z) < 27);
        if (job === 'officer') assert.ok(Math.abs(z) > 62 && Math.abs(z) < 65);
      }
      if (job === 'patrol' || job === 'runner') assert.ok(person.track.some((sample) => sample[3] === 'walk'));
    }
    const { track: a } = member('officer'),
      { track: b } = member('runner');
    assert.equal(a.length, b.length);
    for (const [k, [x, z, yaw, task]] of a.entries()) {
      const [otherX, otherZ, angle, job] = b[k]!;
      if (task !== 'talk' && job !== 'talk') continue;
      assert.equal(task === 'talk' ? job : task, 'idle');
      assert.ok(Math.hypot(x - otherX, z - otherZ) < 2);
      assert.ok(Math.cos(yaw - angle) < -0.99);
    }
    assert.ok([a, b].every((path) => path.some((sample) => sample[3] === 'talk')));
  }
  assert.equal(looks.size, 16);
  spaced(city);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('every assigned job is in the original Sol Court actor atlas and clears the full built scene', () => {
    const file = gunzipSync(readFileSync(join(stage, ART['raum/scene'][0])));
    const length = file.readUInt32LE();
    const city = JSON.parse(file.toString('utf8', 4, 4 + length)) as City;
    const offset = 4 + 4 * Math.ceil(length / 4);
    const vertices = new Float32Array(file.buffer, file.byteOffset + offset, (file.byteLength - offset) / 4);
    const actors = city.people.filter((person) => person.id.startsWith('local-'));
    const original = actors.map(({ id, name, role, outfit, lines }) => ({ id, name, role, outfit, lines }));
    const mesh = expandCourt(city, vertices, () => [0, 0, 1, 1]);
    assert.equal(actors.length, 24);
    assert.deepEqual(
      actors.map(({ id, name, role, outfit, lines }) => ({ id, name, role, outfit, lines })),
      original,
    );
    assert.equal(city.people.length, 63);
    assert.deepEqual(
      city.people.filter(({ id }) => id.startsWith('vendor-')).map(({ id, name, role }) => [id, name, role]),
      [['vendor-atelier', 'Mira Venn', 'Shard Atelier']],
    );
    const breaks = city.people.filter((person) => person.seat);
    assert.equal(breaks.length, 6);
    function onSlat(hipsX: number, height: number, hipsZ: number, id: string) {
      let found = false;
      // Look for a physical upper face under this actor, down to a millimetre.
      for (let i = 0; i < mesh.length; i += 36) {
        if (Math.abs(mesh[i + 1]! - height) > 0.001 || mesh[i + 4]! < 0.99) continue;
        const signs = [0, 12, 24].map((offset, index) => {
          const next = i + 12 * ((index + 1) % 3);
          return (
            (mesh[i + offset]! - hipsX) * (mesh[next + 2]! - hipsZ) -
            (mesh[i + offset + 2]! - hipsZ) * (mesh[next]! - hipsX)
          );
        });
        if (
          (signs.every((n) => n >= -1e-8) || signs.every((n) => n <= 1e-8)) &&
          signs.some((n) => Math.abs(n) > 1e-6)
        ) {
          found = true;
          break;
        }
      }
      assert.ok(found, id + ' misses its seat');
    }
    for (const seat of courtSeats) {
      const { x, z } = seatedAt(seat);
      onSlat(x, courtHeight(x, z) + 0.468, z, 'Commander at ' + [x, z].join(', '));
    }
    for (const person of breaks) {
      const { track, id } = person;
      for (const task of ['sitDown', 'getUp'])
        assert.equal(track.filter((row) => row[3] === task).length, settleTicks, id);
      const bench = track.findIndex((row) => row[3] === 'sit');
      assert.ok(bench >= 0);
      const pose = resident(person, (bench + 0.5) / residentHz);
      const {
        hip: [hipsX, height, hipsZ],
      } = sitting({ person, pose })!;
      onSlat(hipsX, height, hipsZ, id);
      for (const [x, z, yaw, action] of track) {
        if (seatClip(action)) assert.ok(x === pose.x && z === pose.z && yaw === pose.yaw, id + ' moves while seated');
        for (const other of city.people)
          if (other !== person) {
            for (const [otherX, otherZ] of other.track)
              assert.ok((x - otherX) ** 2 + (z - otherZ) ** 2 > 1, id + ' overlaps ' + other.id);
          }
      }
    }
    for (const index of [0, 2]) {
      const first = breaks[index]!.track,
        second = breaks[index + 1]!.track;
      assert.equal(first.length, second.length);
      const rests = (task: string) => !!seatClip(task) && task !== 'sitDown' && task !== 'getUp';
      assert.ok(first.every((sample, i) => rests(sample[3]) || rests(second[i]![3])));
    }
    for (const role of ['lamplighter', 'delivery', 'signal', 'observer']) {
      const worker = city.people.find((person) => person.id === 'square-' + role)!;
      assert.ok(
        worker.track.every(([x, z]) => z < -25 && Math.abs(x) > 1.4),
        role + ' leaves the span clear',
      );
      assert.ok(worker.track.some((sample) => sample[3] === 'walk'));
    }
    assert.equal(new Set(city.people.map((actor) => actor.id)).size, city.people.length);
    for (const { track, outfit, id } of city.people) {
      const actions = new Set(track.map((row) => seatClip(row[3]) ?? row[3]));
      if (id.endsWith('-gate')) actions.add('salute');
      if (id.startsWith('envoy-')) actions.add('read').add('glanceLeft');
      if (id === 'vendor-atelier') actions.add('work').add('read');
      for (const clip of actions) {
        const cells = city.cutData.clips[outfit]![clip];
        assert.ok(cells?.length && cells.length % 8 === 0, id + ' lacks ' + clip);
        for (let i = 0; i < 8; i++)
          assert.equal(residentFrame(city.cutData, outfit, clip, i, 0), cells[(cells.length / 8) * i]);
      }
    }
    spaced(city);
  });
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
