import { strew } from './searchPlaces.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findsAt } from '../../../../shared/missionPay.ts';
import { checkSources } from './findsForTests.ts';
import { missionFrom } from '../../rules/mission.ts';
import type { FieldPart } from './fieldDamage.ts';
import { footing } from './footing.ts';
import { chartPixels } from './groundChart.ts';
import { distance, random } from './land.ts';
import { landing } from './landings.ts';
import { buildings, pitch, solids } from './missionGround.ts';
import { generateRegion } from './regions.ts';
import { roundEdge, sortieGround } from './sortieGround.ts';
import { difficulties } from '../../platform/difficulty.ts';
import {
  campRadius,
  circles,
  dropAt,
  edge,
  firstDrop,
  OpenGround,
  planSortie,
  radius,
  sizes,
  type SortiePlan,
} from './sortiePlan.ts';
import { length, Ways } from './ways.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
const FILE = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' };
const planned = (at: string, level: number) => {
  const { province, seed, shape } = landing(at)!;
  return { seed, shape, plan: planSortie(generateRegion(province, seed, shape), seed, level) };
};
/** A place of the galaxy map in each of four unlike landforms, each at another difficulty. */
const PLACES = [
  ['juniper/sower-fen', 'Timberline', 0],
  ['rusk/cinder-cone', 'Rift canyon', 1],
  ['nacre/breakwater', 'Archipelago', 3],
  ['thorn/needle-field', 'Fallen city', 4],
] as const;
const made = PLACES.map(([at, , level]) => ({ at, level, ...planned(at, level) }));

/** What the rules hold of a mission's first tick. */
function landed(plan: SortiePlan, seed: number, drop = firstDrop(plan)) {
  const { land, orders } = sortieGround(plan, seed, drop),
    mission = missionFrom(MODULE);
  mission.make(FILE, { assist: false, story: false, steady: false }, 1847);
  mission.deploy(land, orders);
  mission.tick();
  return mission.state()!;
}

test('a mission goes to the circles with the most ground to walk, on a region of either size', () => {
  const { province, seed, shape } = landing('castor/rotor-beach')!;
  for (const wide of [1024, 1472] as const) {
    const region = generateRegion(province, seed, shape, wide),
      steep = footing(region),
      found = circles(region, random(1));
    const samples = Array.from({ length: 2 * Math.floor(wide / 24) + 1 }, (_, n) => (n - Math.floor(wide / 24)) * 24);
    const walked = found.map((at) => {
      const inside = samples.flatMap((x) =>
        samples.filter((z) => distance({ x, z }, at) <= radius).map((z) => region.height(x, z) > 0.3 && !steep(x, z)),
      );
      return inside.filter(Boolean).length / inside.length;
    });
    const near = 0.92 * Math.max(...walked),
      few = walked.findIndex((share) => share <= near);
    assert.ok(few > 1 && walked.length > few, `${wide}: ${few} of ${walked.length}`);
    // Any of the best will do, in no order; the rest come the most to walk first.
    for (const [n, share] of walked.slice(few).entries())
      assert.ok(share <= near && share <= (walked[few + n - 1] ?? 1), `${wide}: ${n}`);
  }
});

test('the return area has real ground and cover but no new landing sites', () => {
  const { plan, seed } = made[0]!,
    { ground, centre, region } = plan,
    { land, parts } = sortieGround(plan, seed, firstDrop(plan)),
    packet = new DataView(land.buffer, land.byteOffset, land.length),
    west = packet.getInt32(4, true) / 1000,
    north = packet.getInt32(8, true) / 1000,
    side = packet.getInt32(16, true),
    steep = footing(region);
  assert.equal(packet.getInt32(20, true), side);
  assert.ok(side <= 2049 && parts.length <= solids);
  assert.ok(new Set(parts.flatMap((p) => (p.built ? [p.built.of] : []))).size <= buildings);
  assert.ok(parts.some((part) => distance(part, centre) > radius + 12 && distance(part, centre) < edge + 96));
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const x = centre.x + dx * (edge + 96),
      z = centre.z + dz * (edge + 96),
      col = (x - west) / pitch,
      row = (z - north) / pitch,
      id = row * side + col,
      y = region.height(x, z);
    assert.ok(Math.min(col, row) >= 0 && Math.max(col, row) < side);
    assert.equal(packet.getInt16(24 + 2 * id, true), Math.round(y * 100));
    assert.equal(land[24 + 2 * side * side + id]! & 1, Number(y < -0.5 || steep(x, z)));
    assert.equal(ground.refuses(ground.near({ x, z }), Infinity), 'Past the edge');
  }
});

test('Lost Harbor has ten seconds of Panther travel on all sides, including the hills beyond its eastern seam', () => {
  // The daily picker can now choose an inland site. Exercise the eastern seam
  // on the actual Lost Harbor terrain independently of that day's camp score.
  const { province, seed, shape } = landing('calyx/lost-harbor')!,
    region = generateRegion(province, seed, shape),
    centre = { x: region.radius - 6 - edge, z: 144 },
    ground = new OpenGround(region, centre, []),
    { land } = ground.survey(roundEdge(centre), []),
    packet = new DataView(land.buffer, land.byteOffset, land.length),
    west = packet.getInt32(4, true) / 1000,
    north = packet.getInt32(8, true) / 1000,
    across = packet.getInt32(16, true),
    along = packet.getInt32(20, true),
    east = west + (across - 1) * pitch,
    south = north + (along - 1) * pitch;
  assert.ok(east > region.radius + 224);
  assert.ok(Math.min(centre.x - west, east - centre.x, centre.z - north, south - centre.z) >= edge + 10 * 28 + 4);
  const steep = footing(region);
  // From the seam fan to the 32 m mountain mesh. Preserve both grade and deep water.
  let open = 0,
    closed = 0;
  for (let z = centre.z - 224; z <= centre.z + 224; z += pitch) {
    for (let x = region.radius + pitch; x <= east; x += pitch) {
      const id = (x - west) / pitch + ((z - north) / pitch) * across,
        y = region.height(x, z);
      const shut = y < -0.5 || steep(x, z);
      if (shut) closed++;
      else open++;
      assert.equal(packet.getInt16(24 + id * 2, true), Math.round(y * 100));
      const flags = land[24 + across * along * 2 + id]!;
      assert.equal(flags & 1, Number(shut));
      assert.equal(flags & 32, y < -0.5 ? 32 : 0);
    }
  }
  assert.ok(open && closed);
});

test('the rules take the mission of each kind of land, and the soldier stands where the map said', () => {
  for (const [i, { at, plan, seed, shape, level }] of made.entries()) {
    assert.equal(shape, PLACES[i]![1], at);
    const drop = firstDrop(plan),
      run = landed(plan, seed, drop);
    assert.equal(run.step, 'operation', at);
    assert.equal(run.front?.ours, plan.field.ours, at);
    assert.equal(run.front?.region, plan.field.region, at);
    const posts = run.front.sites.filter((site) => site.kind === 'post' || site.kind === 'rescue');
    assert.equal(run.front.friends.length > 0, posts.length > 0, at);
    assert.ok(posts.length <= 3, at);
    assert.ok(distance(run.p, drop) < 0.1, `${at}: moved`);
    assert.ok(Math.abs(run.p.motion!.height - plan.region.height(run.p.x, run.p.z)) < 0.1, `${at}: off the ground`);
    const { jobs, camps, caches, level: told } = run.sortie!;
    assert.equal(told, level);
    assert.deepEqual(
      jobs.map(({ task }) => task),
      plan.jobs.map(({ task }) => task),
    );
    assert.deepEqual(
      camps.map(({ size, radius, nests }) => [size, radius, nests.length]),
      plan.camps.map(({ size, nests }) => [size, campRadius[size], nests.length]),
    );
    assert.equal(caches.length, plan.caches.length);
  }
});

test('roadside cover uses the deployed army, leaves all posts reachable and preserves the survey for another landing', () => {
  const { plan, seed } = made[0]!;
  const original = plan.parts.slice(),
    drop = firstDrop(plan),
    built = sortieGround(plan, seed, drop),
    again = sortieGround(plan, seed, drop);
  assert.ok(built.works.outposts.length);
  assert.deepEqual(built.land, again.land);
  assert.deepEqual(built.orders, again.orders);
  assert.equal(built.positions.length, 4);
  assert.deepEqual(plan.parts, original);
  assert.deepEqual(built.parts.slice(0, original.length), original);
  const ground = built.plan.ground;
  for (const position of built.positions) {
    assert.equal(ground.outdoors(ground.near(position)), true);
    assert.ok([drop, plan.exit, ...plan.jobs, ...plan.caches].every((at) => distance(at, position) >= 16));
  }
  for (const structure of built.works.outposts) {
    assert.equal(structure.army, plan.field.ours);
    assert.ok(structure.parts.length);
    for (const part of structure.parts) assert.ok(built.parts.includes(part));
  }
});

test('a mission’s Alloy and Shards lie apart, on ground a soldier can walk to, and the Shards off everyone’s way', () => {
  for (const { at, plan, level, seed } of made) {
    const { finds, ground, camps, caches, jobs } = plan,
      run = landed(plan, seed),
      told = run.sortie!.finds;
    const loose = told.filter((one) => !one.container);
    checkSources(at, ground, plan.parts, plan.containers, told, run.p);
    // The rules leave Shards on one mission in four, and not on this one.
    const laid = finds.filter(({ kind }) => kind !== 'shards');
    assert.deepEqual(
      loose.map(({ kind, count, taken }) => [kind, count, taken]),
      laid.map(({ kind, count }) => [kind, count, null]),
      at,
    );
    for (const [i, find] of laid.entries()) assert.ok(distance(loose[i]!, find) < 0.01, at);
    for (const [i, { x, z }] of finds.entries()) {
      assert.equal(ground.room[ground.near({ x, z })], 2, `${at}: nobody can stand there`);
      for (const other of finds.slice(i + 1)) assert.ok(distance(other, { x, z }) > 5, `${at}: two as one`);
    }
    const [shards, alloy] = (['shards', 'alloy'] as const).map((kind) => finds.filter((find) => find.kind === kind));
    assert.deepEqual([shards!.length, alloy!.length], [findsAt(level).shards, findsAt(level).alloy], at);
    for (const find of shards!)
      for (const spot of [...camps, ...caches, ...jobs]) assert.ok(distance(find, spot) > 40, `${at}: in the way`);
    const weapons = finds.filter(({ kind }) => kind === 'weapon'),
      strongest = Math.max(...camps.slice(1).map(({ size }) => campRadius[size]));
    assert.equal(weapons.length, findsAt(level).weapon, at);
    assert.ok(
      camps.slice(1).some((camp) => campRadius[camp.size] === strongest && distance(camp, weapons[0]!) < 26),
      `${at}: a weapon that nobody guards`,
    );
  }
});

test('camps keep their distance from one another and the jobs, and a harder mission holds more of them', () => {
  for (const { at, plan } of made) {
    const [target, ...others] = plan.camps,
      camps = plan.camps.filter(({ size }) => size !== 'post');
    assert.ok(target!.nests.length >= 1, at);
    for (const [i, camp] of camps.entries()) {
      assert.equal(camp.nests.length, sizes.indexOf(camp.size), at);
      for (const other of camps.slice(i + 1)) assert.ok(distance(camp, other) > 150, `${at}: two camps as one`);
      for (const job of plan.jobs) if (job.task !== 'nest') assert.ok(distance(camp, job) > 95, `${at}: on a job`);
      assert.ok(distance(camp, plan.exit) > 115, `${at}: on the way out`);
      assert.ok(distance(camp, plan.centre) < edge, at);
    }
    assert.ok(
      others.some(({ size }) => size === 'post'),
      `${at}: no guard posts`,
    );
  }
  // A hard mission is one: these once came out with a camp or two.
  for (const [at, level, most] of [
    ['parch/rust-lantern', 3, 6],
    ['tern/cold-harbor', 4, 7],
  ] as const) {
    const { plan } = planned(at, level),
      held = plan.camps.filter(({ size }) => size !== 'post');
    assert.equal(held.length, most, at);
    const solid = plan.camps.flatMap((camp) => camp.nests);
    for (const [i, crate] of plan.caches.entries())
      for (const other of [...solid, ...plan.caches.slice(i + 1)]) assert.ok(distance(crate, other) > 5, at);
    for (const job of plan.jobs) if (job.task === 'carry') assert.ok(distance(job.to, plan.exit) > 40, at);
  }
  const nests = ({ camps }: SortiePlan) => camps.reduce((sum, camp) => sum + camp.nests.length, 0);
  assert.ok(nests(made[3]!.plan) > nests(made[0]!.plan));
});

test('the enemy holds the machine, the cell and its cradle, and few posts stand elsewhere', () => {
  for (const { at, plan, level } of made) {
    const places = plan.jobs.flatMap((job) =>
        job.task === 'nest' ? [] : job.task === 'carry' ? [job, job.to] : [job],
      ),
      posts = plan.camps.filter(({ size }) => size === 'post'),
      own = (post: { x: number; z: number }) => places.some((place) => distance(place, post) === 0);
    assert.equal(places.length, 3, at);
    assert.equal(posts.filter(own).length, 3, `${at}: a job nobody holds`);
    const others = posts.filter((post) => !own(post));
    assert.ok(others.length <= [1, 2, 2, 2, 3][level]!, `${at}: ${others.length} posts between the jobs`);
    for (const post of others) for (const place of places) assert.ok(distance(place, post) > 60, at);
  }
});

test('a landing is where it was asked for, or as near as can be and says why', () => {
  for (const { at, plan } of made) {
    const first = firstDrop(plan);
    assert.equal(first.why, undefined, at);
    assert.ok(first.near > 60, `${at}: the map starts beside the enemy`);
    let [stayed, moved] = [0, 0];
    for (let x = -360; x <= 360; x += 90)
      for (let z = -360; z <= 360; z += 90) {
        const asked = { x: plan.centre.x + x, z: plan.centre.z + z },
          drop = dropAt(plan, asked);
        // Its ground is known every two metres.
        assert.ok(drop.why ? drop.moved > 0 : drop.moved < 1.5, `${at}: ${drop.why} but moved ${drop.moved}`);
        if (drop.why) moved++;
        else stayed++;
        assert.equal(dropAt(plan, drop).why, undefined, `${at}: moved to where nobody can land`);
        assert.ok(distance(drop, plan.camps[drop.camp]!) === drop.near);
      }
    assert.ok(stayed && moved, `${at}: ${stayed} stayed, ${moved} moved`);
    assert.equal(dropAt(plan, { x: plan.centre.x + 2 * edge, z: plan.centre.z }).why, 'Past the edge');
  }
});

test('there is a way on foot from the landing to every job, never through what stands', () => {
  for (const { at, plan } of made) {
    const ways = new Ways(plan.ground),
      from = firstDrop(plan);
    for (const to of [...plan.jobs, plan.exit]) {
      const way = ways.between(from, to);
      assert.deepEqual(way.at(-1), [to.x, to.z]);
      assert.ok(length(from, way) >= distance(from, to) - 0.01, at);
      assert.ok(length(from, way) < 2400, `${at}: ${length(from, way)} m`);
      let last: { x: number; z: number } = from;
      for (const [x, z] of way.slice(0, -1)) {
        const parts = Math.ceil(Math.hypot(x - last.x, z - last.z));
        for (let n = 0.5; n < parts; n++) {
          const near = plan.ground.near({
            x: last.x + ((x - last.x) * n) / parts,
            z: last.z + ((z - last.z) * n) / parts,
          });
          assert.equal(plan.ground.room[near], 2, `${at}: through a wall`);
        }
        last = { x, z };
      }
    }
  }
});

test('a way is looked for a little at a time, and is the same one in the end', () => {
  const { plan } = made[0]!,
    from = firstDrop(plan),
    [whole, slow] = [new Ways(plan.ground), new Ways(plan.ground)],
    way = whole.between(from, plan.exit);
  assert.ok(way.length > 1);
  assert.deepEqual(
    slow.between(from, plan.exit, 2000),
    [[plan.exit.x, plan.exit.z]],
    'straight there until it is found',
  );
  let looks = 1;
  while (slow.between(from, plan.exit, 2000).length === 1) assert.ok(++looks < 100);
  assert.ok(looks > 3);
  assert.deepEqual(slow.between(from, plan.exit, 2000), way);
  // Others asked for between do not push out the one in use.
  for (const camp of plan.camps) for (const to of [camp, plan.exit]) slow.between(from, to, 2000);
  assert.deepEqual(slow.between(from, plan.exit, 0), way);
});

test('the same place, seed and difficulty make the same mission to the byte, and another day another', () => {
  const { province, seed, shape } = landing(PLACES[0][0])!,
    region = generateRegion(province, seed, shape);
  const bytes = (own: number) => {
    const plan = planSortie(region, own, 0);
    return sortieGround(plan, own, firstDrop(plan)).orders;
  };
  assert.deepEqual(bytes(seed), sortieGround(made[0]!.plan, seed, firstDrop(made[0]!.plan)).orders);
  assert.notDeepEqual(bytes(seed), bytes(seed + 1));
  assert.equal(difficulties.length, 5);
});

test('the map shows ground nobody can stand on by its pattern, not only by a darker color', () => {
  // One landing can have no 8 by 8 blocks of steep rock. Measure every
  // surveyed shape, including the archipelago, at the same spacing and contrast.
  let [hatched, all] = [0, 0];
  for (const {
    plan: { ground },
  } of made) {
    const { side, pixels } = chartPixels(ground, ground.within),
      bright = (u: number, v: number) => pixels[(v * side + u) * 4 + 2]!;
    assert.equal(side, (ground.side - 1) * 2 + 1);
    assert.equal(pixels[3], 0, 'the map goes on past the mission');
    for (let j = 4; j < ground.side - 8; j += 5)
      for (let i = 4; i < ground.side - 8; i += 5) {
        const block = Array.from({ length: 64 }, (_, n) => ground.shut[(j + (n >> 3)) * ground.side + i + (n & 7)]);
        const inside = [0, 63].every((n) => pixels[((j * 2 + (n >> 3) * 2) * side + i * 2 + (n & 7) * 2) * 4 + 3]);
        if (!inside || !block.every((kind) => kind === 1)) continue;
        all++;
        const row = Array.from({ length: 14 }, (_, n) => bright(i * 2 + n, j * 2 + 7));
        hatched += Number(Math.max(...row) > Math.min(...row) * 1.5);
      }
  }
  assert.ok(all > 10 && hatched / all > 0.95, `${hatched} of ${all}`);
});

test('nobody lands, walks or is led inside a wall thinner than two samples are apart', () => {
  const { region, centre, ground, exit } = made[0]!.plan,
    // The first open place with room for the walls round it.
    at = ground.place(ground.room.findIndex((room, id) => room === 2 && ground.flat(id) && open(ground, id))),
    plate = (x: number, z: number, yaw: number): FieldPart => ({
      ...{ id: 'plate', kind: 'shell', paint: 0, x: at.x + x, z: at.z + z, y: region.height(at.x + x, at.z + z) },
      ...{ w: 14.2, h: 9, d: 0.12, yaw },
    }),
    plates = [plate(0, 7, 0), plate(0, -7, 0), plate(7, 0, Math.PI / 2), plate(-7, 0, Math.PI / 2)];
  for (const [walls, inside] of [
    [plates.slice(1), true],
    [plates, false],
  ] as const) {
    const shut = new OpenGround(region, centre, walls),
      here = shut.near(at);
    shut.flood(shut.near(exit), 1, 2);
    assert.equal(shut.room[here] === 2, inside, `${walls.length} walls`);
    assert.equal(shut.refuses(here, Infinity), inside ? undefined : 'No way in');
    // Astride a wall there is nowhere to set four soldiers down, though every sample has room.
    assert.equal(shut.refuses(shut.near({ x: at.x, z: at.z - 8 }), Infinity), 'No room to land');
    // The way in from the walled north is by the open south.
    if (inside) assert.ok(length(at, new Ways(shut).between(at, { x: at.x, z: at.z - 10 })) > 24);
  }
});

/** Whether a sample has nothing but open, walkable ground for 14 m each way. */
function open(ground: OpenGround, id: number) {
  for (let j = -7; j <= 7; j++)
    for (let i = -7; i <= 7; i++) if (ground.room[ground.step(id, i, j)] !== 2) return false;
  return true;
}

test('a remote Shard roll never displaces a reserved interaction', () => {
  const home = { x: 0, z: 0 },
    reserved = { x: 100, z: 0 },
    free = { x: 80, z: 0 };
  const result = strew([home], home, [reserved], [reserved, free], { shards: 1, alloy: 0, weapon: 0 });
  assert.equal(result[0]!.x, free.x);
});
