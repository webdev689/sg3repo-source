import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currencyStackLimit } from '../../shared/loot.ts';
import { realClock } from '../../shared/rooms/clock.ts';
import type { Fought } from '../accounts/ballots.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { deedsOf } from '../../shared/crew/titleTasks.ts';
import { After } from '../../shared/war/aftermath.ts';
import type { Planned } from '../../shared/rooms/rally.ts';
import { countFor, evidenceOf, payOf, type Result } from './missionPay.ts';

const planned: Planned = {
  at: 'kestrel/high-kite',
  kind: 'open',
  level: 2,
  drop: null,
  day: 20_000,
  won: 0,
  cause: null,
};
const fate = {
  status: 'standing',
  maxHp: 100,
  damage: 30,
  downs: 0,
  kills: 6,
  lastStand: false,
  cause: 'fire',
} as const;
/** Two commanders' soldiers on the four pads in turn. Both crews have somebody by the first's id. */
const team = ['s1-1', 's1-1', 's2-2', 's2-9'].map((id, pad) => ({
  seat: pad % 2,
  id,
  held: `g${pad}`,
  name: `Ivo ${pad}`,
  call: `Vale ${pad}`,
}));
const result: Result = {
  ...{ primary: true, won: true, alloy: 24, shards: 20 },
  cargo: team.map((_person, pad) => ({
    deployed: [],
    items: [
      { id: 'field-a' + pad, kind: 'alloy', count: 6, tier: 0, x: 0, y: 0 },
      { id: 'field-s' + pad, kind: 'shards', count: 5, tier: 0, x: 2, y: 0 },
      ...(pad === 1 ? [{ id: 'field-c1', kind: 'credits' as const, count: 15, tier: 0, x: 3, y: 0 }] : []),
    ],
  })),
  team: team.map((_none, pad) => ({ ...fate, rescued: pad ? [] : [1, 2] })),
};
const flown = { planned, team, result, ended: true };
const done = { id: 'm1', at: 1_766_600_000_000 };
const went = { alias: null, seed: 7, began: done.at - 60_000, until: done.at };
const pay = (change: object = {}, there = true, seat = 0) => {
  const { credits, alloy, shards, sortie } = payOf({ ...flown, ...change }, { seat, there, went }, done);
  assert.deepEqual(sortieOf(JSON.parse(JSON.stringify(sortie))), sortie, 'the accounts take it as it is said');
  return { paid: [credits, alloy, shards], sortie };
};

test('a mission pays by its difficulty and how it came out, and each what they were there for', () => {
  assert.deepEqual(pay().paid, [140, 24, 20]);
  assert.deepEqual(pay({ planned: { ...planned, level: 4 } }).paid, [320, 24, 20]);
  const lost = { result: { ...result, won: false } };
  assert.deepEqual(pay(lost).paid, [35, 0, 0], 'nobody came out: a quarter, and what they carried stays there');
  assert.deepEqual(pay({ result: { ...result, won: false, primary: false } }).paid, [0, 0, 0]);
  assert.deepEqual(pay({}, false).paid, [0, 0, 0], 'one who had left it long before');
  assert.deepEqual(pay({ ended: false }).paid, [0, 0, 0], 'everyone left it');
});

test('the Credits an enemy left are theirs who picked them up, once the squad is out', () => {
  const second = (change: object = {}, there = true) => pay(change, there, 1);
  assert.deepEqual(second().paid, [155, 24, 20]);
  assert.equal(second().sortie.credits, 155, 'and the debrief says the same');
  assert.deepEqual(second({ result: { ...result, won: false } }).paid, [35, 0, 0]);
  assert.deepEqual(second({}, false).paid, [0, 0, 0], 'one who had left it long before');
  assert.deepEqual(second({ ended: false }).paid, [0, 0, 0], 'everyone left it');
});

test('a full currency stack on every pad preserves exact personal and squad totals in the receipt', () => {
  const cargo = team.map((_one, pad) => ({
    deployed: [],
    items: [
      { id: 'field-c' + pad, kind: 'credits', count: currencyStackLimit, tier: 0, x: 0, y: 0 },
      { id: 'field-s' + pad, kind: 'shards', count: currencyStackLimit, tier: 0, x: 1, y: 0 },
      { id: 'field-a' + pad, kind: 'alloy', count: currencyStackLimit, tier: 0, x: 2, y: 0 },
    ],
  }));
  const all = 4 * currencyStackLimit;
  const large = { result: { ...result, alloy: all, shards: all, cargo } };
  const { paid, sortie } = pay(large);
  assert.deepEqual(paid, [2 * currencyStackLimit + 140, all, all]);
  assert.equal(sortie.credits, paid[0]);
  assert.equal(sortieOf({ ...sortie, credits: Number.MAX_SAFE_INTEGER }), null);
  assert.deepEqual(pay(large, false).paid, [0, 0, 0]);
});

test('a carried soldier brings their own pack, never the one left behind, and the squad’s Alloy is everyone’s', () => {
  const change = {
    result: { ...result, team: result.team.map((one, pad) => ({ ...one, status: pad === 0 ? 'left' : 'carried' })) },
  };
  const { sortie, paid } = pay(change);
  assert.deepEqual(paid, [140, 24, 20]);
  assert.deepEqual(
    sortie.cargo?.map((pack) => pack.items.length),
    [0, 2],
  );
  assert.equal(sortie.weapon, undefined);
  assert.deepEqual(
    pay({}, false).sortie.cargo?.map((pack) => pack.items.length),
    [0, 0],
  );
});

test('each commander is told what became of everyone, their own by the ids their crew has them under', () => {
  const [hers, theirs] = [pay().sortie, pay({}, true, 1).sortie];
  assert.deepEqual(
    hers.team.map(({ id }) => id),
    ['s1-1', 'other-1', 's2-2', 'other-3'],
  );
  assert.deepEqual(
    theirs.team.map(({ id }) => id),
    ['other-0', 's1-1', 'other-2', 's2-9'],
  );
  assert.deepEqual(
    [hers.team[0]!.rescued, theirs.team[0]!.rescued],
    [
      ['other-1', 's2-2'],
      ['s1-1', 'other-2'],
    ],
  );
  assert.deepEqual(
    [hers, theirs].map(({ team }) => team.map(({ gun }) => gun)),
    [
      ['g0', undefined, 'g2', undefined],
      [undefined, 'g1', undefined, 'g3'],
    ],
    'and the weapons their own went with, which no other crew is told',
  );
  const { id, at, place, objective, primary, credits } = hers;
  assert.deepEqual({ id, at }, done);
  assert.deepEqual([place, objective, primary, credits], ['High Kite, Kestrel', 'Operation', true, 140]);
  assert.equal(pay({ ended: false }).sortie.primary, false, 'a mission everyone left is none they won');
});

test('the room only trains the serials a commander’s own fired', () => {
  const fired = { ...result, team: result.team.map((member, pad) => ({ ...member, shots: pad * 10 + 1 })) };
  const shots = ({ sortie }: ReturnType<typeof pay>) => sortie.team.map((one) => one.shots);
  assert.deepEqual(shots(pay({ result: fired })), [1, 0, 21, 0]);
  assert.deepEqual(shots(pay({ result: fired }, true, 1)), [0, 11, 0, 31]);
  const unarmed = team.map((one) => ({ ...one, held: null }));
  for (const unpaid of [
    pay({ result: fired, ended: false }),
    pay({ result: fired }, false),
    pay({ result: fired, team: unarmed }),
  ])
    assert.deepEqual(shots(unpaid), [0, 0, 0, 0]);
});

test('missing or malformed relay evidence cannot award a mark or count a missed run', async () => {
  const fleet = {
    hour: 10,
    job: 'raid',
    faction: 'Jovian',
    region: planned.at,
    front: 8,
    ends: 16,
    ours: 0,
    theirs: 0,
  } as const;
  const sides = { ours: 'Jovian', theirs: 'Crimson', attacks: true, garrison: null, fleet } as const;
  const mission = { ...planned, kind: 'conquest', cause: { front: 8, sides } } as const;
  const start = { planned: mission, number: 1, seed: 1, manifest: '{}', ground: '', soldiers: [], names: [] };
  const reports: Fought[] = [];
  const count = (flight: Fought) => {
    reports.push(flight);
    return Promise.resolve({ moved: 0.1, bar: 0.6 });
  };
  for (const flags of [undefined, -1, 4.5, 36, 0, 4]) {
    const receipt = await countFor(
      { count },
      (millis, fire) => realClock.after(millis, fire),
      start,
      { id: String(flags), pledges: ['Jovian'], voters: [] },
      { ...result, ...(flags !== undefined && { heldPosts: flags }) },
    );
    assert.equal(receipt?.moved, 0.1);
  }
  assert.deepEqual(
    reports.map(({ fleet }) => fleet),
    [undefined, undefined, undefined, undefined, { hour: 10, secured: false }, { hour: 10, secured: true }],
  );
});

test('the room privately records the gun actually flown, even when crews have matching serials', () => {
  const equipped = ['g1', 'g1', 'g2', 'g3'];
  const sent = team.map((one, pad) => ({ ...one, held: equipped[pad]! }));
  for (const seat of [0, 1]) {
    const { sortie } = pay({ team: sent }, true, seat);
    assert.deepEqual(
      sortie.cargo!.map((pack) => pack.equipped),
      seat ? ['g1', 'g3'] : ['g1', 'g2'],
    );
  }
});

test('a commander is told what their own took down, whether any of it came back or they were there to bring it', () => {
  const down = team.map((_one, pad) => [
    { id: 'i' + pad, kind: 'material' as const, tier: 0, count: 5 },
    { id: 'g' + pad, kind: 'weapon' as const, tier: 1, count: 1, parts: [{ item: 'grip' as const, tier: 2 }] },
  ]);
  const change = {
    team: team.map((one, pad) => ({ ...one, down: down[pad]! })),
    result: { ...result, cargo: result.cargo.map((pack, pad) => ({ ...pack, deployed: ['i' + pad] })) },
  };
  for (const [there, seat] of [
    [true, 0],
    [true, 1],
    [false, 0],
  ] as const)
    assert.deepEqual(
      pay(change, there, seat).sortie.cargo!.map((pack) => pack.down),
      [down[seat], down[seat + 2]],
    );
  assert.ok(
    pay().sortie.cargo!.every((pack) => !('down' in pack)),
    'nor is anything said of one with no crew',
  );
});

test('the room forwards only fresh simulation evidence, independently of launch damage and fleet assignment', async () => {
  const survey = { hour: 9, cycle: 2 };
  const sides = { ours: 'Jovian', theirs: 'Crimson', attacks: true, garrison: null, scars: 0xabcdef, survey } as const;
  const reports: Fought[] = [];
  const count = (flight: Fought) => {
    reports.push(flight);
    return Promise.resolve({ moved: 0.1, bar: 0.6 });
  };
  const tell = (changes: Partial<Result>, contest = true) => {
    const mission: Planned = {
      ...planned,
      kind: contest ? 'conquest' : 'open',
      cause: { front: 8, sides: contest ? sides : null },
    };
    const start = { planned: mission, number: 1, seed: 1, manifest: '{}', ground: '', soldiers: [], names: [] };
    return countFor(
      { count },
      (delay, fire) => realClock.after(delay, fire),
      start,
      { id: String(reports.length), pledges: ['Jovian'], voters: [] },
      { ...result, ...changes },
    );
  };
  await tell({ heldPosts: 3, fieldReport: 64 });
  await tell({ heldPosts: 0, fieldReport: 0 });
  await tell({ heldPosts: 31 });
  await tell({ heldPosts: 32, fieldReport: 1 });
  await tell({ heldPosts: 4, fieldReport: 9999 });
  await tell({ heldPosts: 3, fieldReport: 64 }, false);
  const before = reports.length;
  await tell({ heldPosts: 3, fieldReport: 64, primary: false });
  assert.equal(reports.length, before, 'a failed assault cannot claim even partial influence');
  assert.deepEqual(
    reports.map(({ battle }) => battle),
    [{ held: 3, report: 64, survey }, { held: 0, report: 0, survey }, undefined, undefined, undefined, undefined],
  );
});

test('the mission room separates physical changes from records and survivors that must get out', () => {
  const facts = { ...result, powered: true, engineers: true, recorder: true };
  const expedition = { ...planned, kind: 'expedition' as const };
  assert.deepEqual(evidenceOf(expedition, facts), { kind: 'expedition', power: true, intel: true });
  assert.deepEqual(evidenceOf(expedition, { ...facts, won: false }), { kind: 'expedition', power: true, intel: false });
  assert.deepEqual(evidenceOf(planned, facts), { kind: 'open', engineers: true });
  assert.equal(evidenceOf(planned, { ...facts, won: false }), undefined);
  assert.equal(evidenceOf({ ...planned, kind: 'conquest' }, facts), undefined);
  const wiped = { ...facts, primary: false, won: false };
  const hold = { ...planned, kind: 'hold' as const };
  assert.equal(evidenceOf(hold, wiped), undefined);
  assert.deepEqual(evidenceOf(hold, { ...wiped, machineLost: true }), { kind: 'hold', lost: true });
});

test('only a confirmed marked kill can consume the recorder from this landing', () => {
  const open = {
    ...planned,
    cause: { front: 1, sides: null, revision: 17, field: { ours: 'Jovian', region: 'held', after: 8 } },
  } as const;
  assert.equal(evidenceOf(open, result), undefined, 'earlier room results contain no evidence of a kill');
  assert.equal(evidenceOf(open, { ...result, targetKilled: false }), undefined, 'a fallback sweep leaves the target');
  assert.equal(evidenceOf(open, { ...result, targetKilled: true, primary: false }), undefined);
  assert.equal(
    evidenceOf(planned, { ...result, targetKilled: true }),
    undefined,
    'daily hunts carry no regional target',
  );
  assert.deepEqual(evidenceOf(open, { ...result, targetKilled: true, won: false }), {
    kind: 'open',
    target: 17,
    engineers: false,
  });
  assert.deepEqual(evidenceOf(open, { ...result, targetKilled: false, engineers: true }), {
    kind: 'open',
    engineers: true,
  });
});

test('the room says what each commander’s own did toward their titles, and nothing of one who was not there at the end', () => {
  const deeds = (change: object = {}, seat = 0, there = true) =>
    payOf({ ...flown, ...change }, { seat, there, went }, done).deeds;
  const base = { kind: 'open', level: 2, region: 'kestrel/high-kite', won: true, home: true, jobs: [] };
  assert.deepEqual(deeds(), { ...base, kills: 12, rescues: 2, stands: 0 });
  assert.deepEqual(deeds({}, 1), { ...base, kills: 12, rescues: 0, stands: 0 }, 'the other crew’s are theirs');
  assert.deepEqual(deedsOf(JSON.parse(JSON.stringify(deeds()))), deeds(), 'the accounts take it as it is said');
  assert.equal(deeds({}, 0, false), undefined);
  assert.equal(deeds({ ended: false }), undefined);
  // A last stand counts for one who got out, on a mission lost as well.
  const last = result.team.map((one, pad) => ({
    ...one,
    lastStand: pad % 2 === 0,
    status: pad === 2 ? ('left' as const) : one.status,
  }));
  const lost = deeds({ result: { ...result, team: last, won: false } });
  assert.deepEqual([lost?.stands, lost?.home, lost?.won, lost?.kills], [1, false, false, 12]);
});

test('a mission’s special jobs are only those the room’s own rules saw done', () => {
  const field = { after: After.intel | After.infested };
  const cause = { front: 1, revision: 5, field, sides: { fleet: { hour: 3 } } };
  const jobs = (kind: Planned['kind'], more: Partial<Result>, planned_: object = { cause }) =>
    payOf(
      { ...flown, planned: { ...planned, ...planned_, kind }, result: { ...result, ...more } },
      { seat: 0, there: true, went },
      done,
    ).deeds!.jobs;
  assert.deepEqual(jobs('open', { targetKilled: true, engineers: true }), ['target', 'engineers']);
  assert.deepEqual(jobs('open', { targetKilled: true }, { cause: null }), ['target'], 'a day’s own hunt');
  assert.deepEqual(jobs('open', { targetKilled: false }), [], 'the rest of the camp is not it');
  assert.deepEqual(jobs('expedition', { powered: true, recorder: true }), ['recorder', 'power']);
  assert.deepEqual(jobs('expedition', { powered: true, recorder: true, won: false }), []);
  assert.deepEqual(jobs('hold', {}), ['reclaimed']);
  assert.deepEqual(jobs('hold', { won: false }), ['reclaimed'], 'the settlement is secured, though nobody got out');
  assert.deepEqual(jobs('hold', { won: false, primary: false, machineLost: true }), []);
  assert.deepEqual(jobs('hold', {}, { cause: { ...cause, field: { after: 0 } } }), []);
  assert.deepEqual(jobs('conquest', { heldPosts: 0b11111 }), ['relay', 'posts']);
  assert.deepEqual(jobs('conquest', { heldPosts: 0b00100 }), ['relay']);
  assert.deepEqual(jobs('conquest', { heldPosts: 0b11011 }), []);
  assert.deepEqual(jobs('conquest', { heldPosts: 0b11111 }, { cause: { ...cause, sides: {} } }), ['posts']);
  for (const wrong of [{}, { heldPosts: 0b111111 }, { heldPosts: -1 }, { heldPosts: 0b11111, won: false }])
    assert.deepEqual(jobs('conquest', wrong), []);
});

test('the same secondary serial on two crews has separate shot counts and appears only on its own receipt', () => {
  const paired = team.map((one, pad) => (pad < 2 ? { ...one, secondaryHeld: 'g9' } : one));
  const fired = {
    ...result,
    team: result.team.map((one, pad) => ({ ...one, shots: pad + 2, secondaryShots: pad + 10 })),
  };
  const change = { team: paired, result: fired };
  for (const seat of [0, 1]) {
    const issued = pay(change, true, seat).sortie;
    assert.deepEqual(
      issued.team.map((one) => one.secondary),
      team.map((_one, pad) => (pad === seat ? 'g9' : undefined)),
    );
    assert.deepEqual(
      issued.team.map((one) => one.secondaryShots),
      team.map((_one, pad) => (pad === seat ? seat + 10 : undefined)),
    );
    assert.equal(issued.team[seat]!.shots, seat + 2);
    assert.deepEqual(
      issued.cargo!.map((one) => one.secondary),
      ['g9', undefined],
    );
    for (const missed of [pay(change, false, seat), pay({ ...change, ended: false }, true, seat)]) {
      const member = missed.sortie.team[seat]!;
      assert.deepEqual([member.secondary, member.shots, member.secondaryShots], ['g9', 0, 0]);
    }
  }
});

test('each visiting pilot recovers only their pack, rescues and gun history on a completed witnessed flight', () => {
  const crew = team.map((one, pad) =>
    pad % 2
      ? {
          ...one,
          seat: -2 - pad,
          held: 'g0',
          secondaryHeld: 'g5',
          relief: 'p' + pad,
          cargoKeys: ['iprivate'],
          down: [{ id: 'iprivate', kind: 'medkit' as const, count: 1, tier: 0 }],
        }
      : one,
  );
  const packs = result.cargo.map((pack, pad) =>
    pad % 2
      ? {
          deployed: ['aboard-0'],
          items: [...pack.items, { id: 'aboard-0', kind: 'medkit' as const, count: 1, tier: 0, x: 0, y: 2 }],
        }
      : pack,
  );
  const fates = result.team.map((one, pad) => ({
    ...one,
    shots: 10 + pad,
    secondaryShots: 2 + pad,
    rescued: [0],
    status: pad === 3 ? ('left' as const) : one.status,
  }));
  const flight = { ...flown, team: crew, result: { ...result, cargo: packs, team: fates } };
  const viewer = { seat: 0, there: true, went };
  const human = payOf(flight, viewer, done);
  assert.equal(human.credits, 140);
  assert.equal(human.sortie.team[0]?.shots, 10);
  assert.doesNotMatch(JSON.stringify(human.sortie), /iprivate|aboard-0|g5/);
  const [returned, lost] = human.reliefPay!;
  assert.equal(returned!.pilot, 'p1');
  assert.equal(returned!.sortie.credits, 155);
  assert.equal(returned!.alloy, 24);
  assert.equal(returned!.shards, 20);
  const report = sortieOf(returned!.sortie)!;
  assert.deepEqual(report.team[1]!.rescued, ['other-0']);
  assert.equal(report.team[0]!.shots, 0);
  assert.equal(report.team[1]!.shots, 11);
  assert.equal(report.team[1]!.secondaryShots, 3);
  assert.equal(report.team[3]!.gun, undefined);
  assert.deepEqual(report.cargo![0]!.deployed, ['iprivate']);
  assert.equal(report.cargo![0]!.items.at(-1)!.id, 'iprivate');
  assert.doesNotMatch(JSON.stringify(report), /Ivo 0|Vale 0|Ivo 3|Vale 3/);
  assert.equal(lost!.pilot, 'p3');
  assert.deepEqual(sortieOf(lost!.sortie)!.cargo![0]!.items, []);
  assert.equal(payOf({ ...flight, ended: false }, viewer, done).reliefPay, undefined);
  assert.equal(payOf(flight, { ...viewer, there: false }, done).reliefPay, undefined);
});

test('only a confirmed pad returns its frozen procedure and none enters the human sortie', () => {
  const drill = { when: 'down', act: 'rescue', by: 'nearest', then: 'cover' } as const;
  const crew = team.map((one, pad) =>
    pad % 2 ? { ...one, seat: -2 - pad, relief: 'p' + pad, cargoKeys: [], drill } : one,
  );
  const seen = (drilled: number) => {
    const flight = { ...flown, team: crew, result: { ...result, drilled } };
    const receipt = payOf(flight, { seat: 0, there: true, went }, done);
    assert.doesNotMatch(JSON.stringify(receipt.sortie), /drill|nearest/);
    return receipt.reliefPay!.map((record) => record.drill);
  };
  assert.deepEqual(seen(2), [drill, undefined]);
  assert.deepEqual(seen(8), [undefined, drill]);
  assert.deepEqual(seen(10), [drill, drill]);
  for (const mask of [0, -1, 1, 4, 2.5, 18, 2 ** 32 + 2]) assert.deepEqual(seen(mask), [undefined, undefined]);
});

test('a field breakdown follows its original serial even when two visitors both carried aboard-0', () => {
  const crew = team.map((one, pad) =>
    pad % 2
      ? {
          ...one,
          seat: -2 - pad,
          relief: 'p' + pad,
          cargoKeys: ['i' + pad],
          down: [{ id: 'i' + pad, kind: 'medkit' as const, count: 1, tier: 0 }],
        }
      : one,
  );
  const item = { id: 'field-scrap0-aboard-0', kind: 'material' as const, count: 2, found: 1, tier: 0, x: 0, y: 0 };
  const cargo = result.cargo.map((pack, pad) => (pad % 2 ? { deployed: ['aboard-0'], items: [item] } : pack));
  const witness = payOf({ ...flown, team: crew, result: { ...result, cargo } }, { seat: 0, there: true, went }, done);
  assert.equal(witness.reliefPay?.length, 2);
  for (const { sortie, pad } of witness.reliefPay) {
    const report = sortieOf(sortie);
    assert.ok(report);
    const pack = report.cargo![0]!;
    assert.deepEqual(pack.deployed, ['i' + pad]);
    assert.deepEqual(pack.items, [{ ...item, id: 'field-scrap0-i' + pad }]);
  }
  assert.equal(item.id, 'field-scrap0-aboard-0');
});

test('witnessed human moves and local AI results reach only an eligible paid pilot, separately from mission success', () => {
  const plan = 19 * 64 + 63 + (2 << 12) + (3 << 15);
  const drill = { when: 'separated', act: 'regroup', by: 'any', then: 'none' } as const;
  const crew = team.map((one, pad) =>
    pad % 2 ? { ...one, seat: -2 - pad, relief: 'p' + pad, cargoKeys: [], ...(pad === 1 ? { plan } : { drill }) } : one,
  );
  const steps = 19 + (2 << 6) + (3 << 9);
  const scores = result.team.map((one, pad) => ({
    ...one,
    ...(pad === 0
      ? { sample: steps + (2 << 17) }
      : pad === 1
        ? { sample: steps + 4096 }
        : pad === 3
          ? { regrouped: true }
          : {}),
  }));
  const issue = { ...flown, team: crew, result: { ...result, won: false, drilled: 8, team: scores } };
  const receipt = payOf(issue, { seat: 0, there: true, went }, done);
  assert.doesNotMatch(JSON.stringify(receipt.sortie), /sample|regrouped/);
  assert.deepEqual(receipt.reliefPay![0]!.samples, [
    { plan, sample: steps },
    { plan, sample: steps + 4096 },
  ]);
  assert.equal(receipt.reliefPay![1]!.samples, undefined);
  assert.equal(receipt.reliefPay![1]!.regrouped, true);
  assert.equal(payOf({ ...issue, ended: false }, { seat: 0, there: true, went }, done).reliefPay, undefined);
});
