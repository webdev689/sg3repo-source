// Run after cargo xtask wasm. Example: node tools/survey/field.check.ts both 0 1 20000 1 4
// Select a mission kind, a zero-based shard and count, a campaign day, victories and a level (or 'mixed').
// Print one JSON line per deployment and finish the whole shard even if one place fails.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landsAt } from '../../client/src/game/briefMaps.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { groundFor, survey } from '../../client/src/mission/operations/missionAt.ts';
import { buildings, pitch, solids } from '../../client/src/mission/operations/missionGround.ts';
import { dropAt, edge } from '../../client/src/mission/operations/sortiePlan.ts';
import { missionFrom } from '../../client/src/rules/mission.ts';
import { findsAt } from '../../shared/missionPay.ts';
import { FIELD_METRES, markOf } from '../../shared/rooms/rally.ts';
import { hasGround, REGIONS } from '../../shared/war/galaxy.ts';

const [mode = 'both', part = '0', count = '1', date = '20000', wins = '1', difficulty = '4'] = process.argv.slice(2);
const shard = Number(part),
  total = Number(count),
  day = Number(date),
  won = Number(wins);
const sites = REGIONS.filter(hasGround);
assert.ok(['both', 'open', 'conquest'].includes(mode));
assert.ok([shard, total, day, won].every((n) => Number.isSafeInteger(n) && n >= 0));
assert.ok(shard < total && total <= sites.length);
assert.ok(difficulty === 'mixed' || /^[0-4]$/.test(difficulty));
const module = new WebAssembly.Module(readFileSync(new URL('../../generated/wasm/mission.wasm', import.meta.url)));

function deploy(at: string, kind: 'open' | 'conquest', level: number, attacks: boolean) {
  assert.ok(landing(at));
  const sides = { ours: 'Dorset', theirs: 'Crimson', attacks, garrison: null } as const;
  const made = survey({ at, kind, level, day, won, cause: { front: 0, sides } });
  assert.ok(made.kind === kind);
  const { ground, centre, exit, finds, parts } = made.plan;
  assert.equal((ground.side - 1) * pitch, FIELD_METRES);
  assert.ok(parts.length <= solids);
  assert.ok(new Set(parts.flatMap((p) => (p.built ? [p.built.of] : []))).size <= buildings);
  const targets = [exit, ...finds.map(({ x, z }) => ({ x, z }))];
  for (const [name, expected] of Object.entries(findsAt(level))) {
    assert.equal(finds.filter((find) => find.kind === name).length, expected, name);
  }
  let points = 0;
  if (made.kind === 'open') {
    const { jobs, camps, caches } = made.plan;
    assert.equal(jobs.length, 3);
    targets.push(...camps, ...caches);
    for (const job of jobs) {
      targets.push(job);
      if (job.task === 'carry') targets.push(job.to);
    }
    for (const hard of [...jobs.filter((j) => j.task === 'machine'), ...camps.flatMap((c) => c.nests)]) {
      const corrected = dropAt(made.plan, hard);
      assert.ok(corrected.moved > 0 && corrected.why);
      assert.equal(dropAt(made.plan, corrected).moved, 0);
    }
  } else {
    const { posts, landings, lane } = made.plan;
    assert.equal(posts.length, 5);
    assert.equal(landings.length, 5);
    targets.push(...posts, ...landings);
    points = lane.length;
    assert.ok(points <= 400);
  }
  const request = made.kind === 'open' ? { x: centre.x + edge - 44, z: centre.z } : null;
  const packet = groundFor(made, request);
  const { land, orders } = packet;
  const drop = landsAt(made, request);
  for (const spot of [drop, ...targets]) {
    assert.ok(distance(spot, centre) < edge);
    assert.equal(ground.room[ground.near(spot)], 2, 'disconnected target');
  }
  const rules = missionFrom(module);
  rules.make(
    { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' },
    { assist: false, story: false, steady: false },
    1847,
  );
  rules.deploy(land, orders);
  rules.tick();
  const run = rules.state()!;
  assert.equal(run.step, 'operation');
  assert.ok(kind === 'open' ? run.sortie : run.conquest);
  assert.ok(distance(run.p, drop) < 0.15);
  return {
    bytes: land.length + orders.length,
    parts: parts.length,
    points,
    mark: markOf(packet),
    fromCentre: Math.round(distance(centre, drop)),
  };
}

for (const [index, at] of sites.entries()) {
  if (index % total !== shard) continue;
  for (const kind of ['open', 'conquest'] as const) {
    if (mode !== 'both' && mode !== kind) continue;
    const level = difficulty === 'mixed' ? index % 5 : Number(difficulty),
      attacks = index % 2 === 0;
    const spec = { at, kind, level, day, won, attacks };
    try {
      console.log(JSON.stringify({ ...spec, ...deploy(at, kind, level, attacks) }));
    } catch (error) {
      process.exitCode = 1;
      console.log(JSON.stringify({ ...spec, error: String(error) }));
    }
  }
}
