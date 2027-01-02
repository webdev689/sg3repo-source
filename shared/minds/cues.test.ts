import assert from 'node:assert/strict';
import { test } from 'node:test';
import { one } from '../rustForTests.ts';
import { PLANETS } from '../war/galaxy.ts';
import { FACTIONS } from '../war/territory.ts';
import type { Front } from '../war/war.ts';
import { ACTS, attackerCue, CUES, planetCue, planetNamed } from './cues.ts';
import { PEOPLE } from './people.ts';

test('a number on a mission means in the accounts what it means in the rules', () => {
  const wits = 'squad/wits.rs';
  for (const name of ['WORK', 'PRESS', 'BACK', 'COVER', 'FLANK', 'CLOSE', 'GUARD', 'HELP', 'DROP', 'SHIELD'] as const)
    assert.equal(ACTS[name], one(wits, name), name);
  const call = 'squad/wits/call.rs';
  assert.deepEqual(
    [ACTS.TOGETHER, ACTS.GATHER, ACTS.CHARGE, ACTS.GIVE],
    ['WORK', 'GATHER', 'PRESS', 'GIVE'].map((name) => one(call, name)),
  );
  for (const name of ['COMES', 'PUSHES', 'YIELDS', 'STANDS', 'HOME'] as const)
    assert.equal(ACTS[name], one('squad/wits/others.rs', name), name);
  const between = ['LEVEL', 'ATTACKER', 'PLANET', 'PEOPLED', 'EMPTY', 'GONE_SO_FAR', 'ENDS'];
  const people = ['WHO', 'GONE', 'LIES'];
  for (const [name, cue] of Object.entries(CUES))
    if (!between.includes(name) && !people.includes(name)) assert.equal(cue, one('squad/wits/cues.rs', name), name);
  for (const name of people) assert.equal(CUES[name as 'WHO'], one('../../mind/src/party.rs', name), name);
});

test('no two things have one number, and none is somebody’s own', () => {
  const places = [...PLANETS.values()].map(({ regions }) => planetCue(regions[0]!));
  const region = PLANETS.get('ember')!.regions[0]!;
  const came = (attacker: Front['attacker'], planet = 'orison') =>
    attackerCue({ fronts: [{ region, attacker } as Front], axis: { planet, until: 0, took: 0 } }, region)!;
  const sides = [came('Lattice'), came('Lattice', 'ember'), ...FACTIONS.map((faction) => came(faction)), came(null)];
  assert.deepEqual(sides, [90, 91, 92, 93, 94, 95, 96]);
  assert.equal(attackerCue({ fronts: [], axis: null }, region), undefined, 'nobody fights there');
  const spread = (from: number, many: number) => Array.from({ length: many }, (_unused, index) => from + index);
  // `KIND` is where a row of them begins, and the first of `places` and of `sides` is the cue that names the row.
  const all = [
    ...Object.entries(CUES).flatMap(([name, cue]) => (name === 'KIND' ? [] : [cue])),
    ...[...places.slice(1), ...sides.slice(1)],
    ...[spread(CUES.KIND + 1, 7), spread(CUES.WHO + 1, 3), spread(CUES.GONE + 1, 1), spread(CUES.LIES + 1, 3)].flat(),
    ...[spread(CUES.CALLED + 1, 2), spread(CUES.LEVEL + 1, 9), spread(CUES.GONE_SO_FAR + 1, 3)].flat(),
  ];
  assert.deepEqual(
    all.filter((cue, index) => all.indexOf(cue) !== index),
    [],
  );
  assert.ok(Math.max(...all) < PEOPLE);
  const acts = Object.values(ACTS);
  assert.equal(new Set(acts).size, acts.length);
  for (const [id, { regions }] of PLANETS) assert.equal(planetNamed(planetCue(regions[0]!)), id);
  assert.equal(planetNamed(CUES.HURT), undefined);
});
