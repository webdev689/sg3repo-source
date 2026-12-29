import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInThisContext } from 'node:vm';
import * as war from '../../shared/war/war.ts';
import * as fleet from '../../shared/war/fleet.ts';
import * as territory from '../../shared/war/territory.ts';
import { source } from './bundle.mjs';
import { offer, scores, classify, summary, run, defaults, start } from './model.mjs';

const engine = runInThisContext(source() + 'engine');
const stock = { war, fleet, territory };
const o = {
  region: 'nacre/east-pier',
  front: 1,
  hour: 2,
  ends: 8,
  until: 11,
  attacker: 'Jovian',
  defender: 'Crimson',
  raid: 1,
  guard: 0,
};
const world = { hour: 3, orbits: [o], fronts: [{ ...o, opened: 1 }] };

test('prompt follows a current, eligible, unanswered watch, including legacy counters', () => {
  assert.equal(offer(world, 'Crimson', 'answer'), o);
  for (const other of ['Dorset', 'Jovian', 'Saturnian']) assert.equal(offer(world, other, 'answer'), undefined);
  for (const more of [{ hour: 1 }, { hour: 8 }, { fronts: [] }, { fronts: [{ ...o, opened: 2 }] }])
    assert.equal(offer({ ...world, ...more }, 'Crimson', 'all'), undefined);
  for (const more of [{ winner: null }, { winner: 'Jovian' }, { guardRuns: 1 }])
    assert.equal(offer({ ...world, orbits: [{ ...o, ...more }] }, 'Crimson', 'answer'), undefined);
  const empty = { ...world, orbits: [{ ...o, raid: 0 }] };
  assert.equal(offer(empty, 'Crimson', 'answer'), undefined);
  assert.ok(offer(empty, 'Crimson', 'all'));
  assert.ok(offer({ ...world, orbits: [{ ...o, raid: 0, raidRuns: 1 }] }, 'Crimson', 'answer'));
});

test('all 324 score states preserve both-side gate, symmetry and exact fractions', () => {
  let count = 0;
  for (let a = 0; a <= 6; a++)
    for (let b = 0; b <= 6; b++)
      for (let x = 0; x <= Math.min(a, 2); x++)
        for (let y = 0; y <= Math.min(b, 2); y++) {
          const orbit = { ...o, raidRuns: a, guardRuns: b, raid: x, guard: y };
          const first = { raid: x > 0, guard: y > 0 };
          const result = scores(fleet, orbit, first);
          assert.equal(result.live, x * b === y * a ? null : x * b > y * a ? o.attacker : o.defender);
          const mirror = scores(
            fleet,
            { ...orbit, raidRuns: b, guardRuns: a, raid: y, guard: x, attacker: o.defender, defender: o.attacker },
            { raid: first.guard, guard: first.raid },
          );
          assert.deepEqual(mirror, result);
          if (!a || !b) assert.equal(result.first, null);
          count++;
        }
  assert.equal(count, 324);
});

test('negative controls expose volume and absence rewards, first-only erases recovery', () => {
  const one = { raid: true, guard: true };
  assert.deepEqual(scores(fleet, { ...o, guard: 2 }, one), {
    live: null,
    first: null,
    volume: 'Crimson',
    walkover: null,
  });
  assert.equal(scores(fleet, o, one).walkover, 'Jovian');
  const late = scores(fleet, { ...o, raidRuns: 2, guardRuns: 1 }, { raid: false, guard: false });
  assert.equal(late.first, null);
  assert.equal(late.live, 'Jovian');
  const s = summary();
  classify(s, fleet, { ...o, guardRuns: 1 }, { raid: true, guard: false }, true);
  assert.equal(s.earlyWins, 1);
  assert.equal(s.controls, 0);
});

test('solo and four seats earn one identical relay mark, duplicate, missed and stale results cannot add one', () => {
  let w = war.begin(start);
  while (!w.orbits.length && w.hour < start + 96) w = war.step(w, w.hour + 1);
  const battle = w.orbits[0];
  const r = {
    id: 'x',
    region: battle.region,
    opened: battle.front,
    level: 1,
    out: true,
    pledges: [battle.attacker],
    fleet: { hour: battle.hour, secured: true },
  };
  const solo = war.report(w, r).war;
  assert.equal(solo.orbits[0].raid, 1);
  assert.deepEqual(solo.orbits, war.report(w, { ...r, pledges: Array(4).fill(battle.attacker) }).war.orbits);
  assert.equal(war.report(solo, r).war, solo);
  for (const more of [
    { out: false },
    { fleet: { hour: r.fleet.hour - 1, secured: true } },
    { pledges: [battle.attacker, battle.defender] },
    { fleet: undefined },
  ])
    assert.deepEqual(war.report(w, { ...r, ...more }).war.orbits, w.orbits);
});

test('browser copy matches direct imports, paired schedules agree at zero uptake', () => {
  const opts = { ...defaults, days: 9, uptake: 0 };
  const live = run(stock, opts, 'standard');
  assert.deepEqual(run(engine(6), opts, 'answer'), live);
  assert.deepEqual(run(stock, opts, 'all'), live);
  assert.equal(live.missions, opts.daily * opts.days);
  assert.equal(live.controls + live.earlyWins, live.live);
  assert.equal(live.empty + live.one + live.equal + live.live, live.watches);
  assert.ok(live.hours <= 3 * live.controls);
});

test('quiet wars never award control, perfect C always ties, even with longer watches', () => {
  for (const length of [6, 9]) {
    const e = engine(length);
    assert.equal(e.fleet.WATCH, length);
    assert.equal(e.fleet.CONTROL, 3);
    const quiet = run(e, { ...defaults, daily: 0, days: 4 }, 'all');
    assert.ok(quiet.watches > 0);
    assert.equal(quiet.empty, quiet.watches);
    const perfect = run(e, { ...defaults, daily: 48, capture: 1, days: 6 }, 'all');
    assert.ok(perfect.equal > 0);
    assert.equal(perfect.live, 0);
  }
});
