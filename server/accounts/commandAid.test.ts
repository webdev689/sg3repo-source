import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pilotPayment, type PilotResult } from '../../shared/crew/commandPayment.ts';
import { deedsAt } from '../../shared/crew/missionDeeds.ts';
import { countDeeds, recordAt, taskDone } from '../../shared/crew/titleTasks.ts';
import { titleOf } from '../../shared/crew/titles.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { aid } from './commandAid.ts';
import { confirmed, validHonours } from './commandHonours.ts';

type Fate = PilotResult['team'][number];
function soldier(pad: number): Fate {
  return {
    status: 'standing',
    maxHp: 95 + 5 * pad,
    damage: 21 + pad * 7,
    downs: 0,
    kills: pad + 1,
    shots: 31,
    secondaryShots: 0,
    rescued: [],
    lastStand: false,
    cause: '',
  };
}

test('a solo, a wipe and a clean withdrawal give no rescue or last stand', () => {
  const pair = [soldier(0), soldier(1)];
  const wipe = pair.map((one) => ({ ...one, status: 'left' as const, downs: 1, damage: one.maxHp }));
  const solo = [soldier(0)];
  for (let seed = 1; seed <= 64; seed++) {
    assert.equal(aid(solo, seed, 4, true), solo);
    assert.equal(aid(wipe, seed, 4, false), wipe);
    assert.equal(aid(pair, seed, 4, false), pair);
  }
  const casualty = { ...pair[1]!, downs: 1, damage: 112 };
  const [helper, patient] = aid([pair[0]!, casualty], 14, 2, false);
  assert.deepEqual(helper, { ...pair[0], rescued: [1], lastStand: true });
  assert.deepEqual(patient, casualty);
});

test('a down belongs to one helper and the stand happens before a revival, with no changes to combat totals', () => {
  let carried = 0,
    revived = 0,
    stood = 0,
    severe = 0;
  for (let size = 2; size <= 4; size++) {
    const squad = Array.from({ length: size }, (_unused, pad) => soldier(pad));
    const before = structuredClone(squad);
    for (let seed = 1; seed <= 384; seed++) {
      const level = seed % 5;
      const team = aid(squad, seed, level, true);
      assert.deepEqual(team, aid(squad, seed, level, true));
      assert.deepEqual(team, aid(team, seed, level, true));
      const rescued = team.flatMap((one) => one.rescued);
      const patients = team.filter((one) => one.downs);
      const carriers = team.filter((one) => one.status === 'carried');
      const hands = team.length - patients.length;
      assert.ok(hands >= 1 && carriers.length <= 1 && patients.length - carriers.length <= 2);
      assert.equal(rescued.length, patients.length);
      assert.equal(new Set(rescued).size, patients.length);
      for (const [pad, one] of team.entries()) {
        const previous = squad[pad]!;
        assert.equal(one.lastStand, !one.downs && hands === 1);
        assert.equal(rescued.includes(pad), !!one.downs);
        assert.ok(!one.rescued.includes(pad));
        assert.equal(one.kills, previous.kills);
        assert.equal(one.shots, previous.shots);
        assert.equal(one.maxHp, previous.maxHp);
        if (!one.downs) assert.equal(one.damage, previous.damage);
        else {
          assert.equal(one.downs, 1);
          assert.deepEqual(one.rescued, []);
          assert.equal(one.damage, one.maxHp + (one.status === 'standing' ? previous.damage : 0));
        }
      }
      if (team.some((one) => one.lastStand) && carriers.length === 0) stood++;
      if (patients.length === 3) severe++;
      carried += carriers.length;
      revived += patients.length - carriers.length;
    }
    assert.deepEqual(squad, before);
  }
  assert.ok(carried && revived && stood && severe);
});

test('one autonomous pad earns Last One Out from empty progress using only corroborated squad outcomes', () => {
  const planned = { kind: 'open', at: REGIONS[0]!, level: 3, cause: null } as const;
  const squad = [soldier(0), soldier(1)];
  const team = squad.map((_one, seat) => ({
    seat,
    id: 'crew' + seat,
    name: 'Crew',
    call: 'Pilot',
    held: 'gun' + seat,
  }));
  const cargo = team.map(() => ({ items: [], deployed: [] }));
  const title = titleOf(21)!;
  let ledger = recordAt(1);
  assert.deepEqual(ledger.earned, []);
  for (let seed = 1; seed <= 2200 && !ledger.earned.includes(title.id); seed++) {
    const result = {
      won: true,
      primary: true,
      alloy: 0,
      shards: 0,
      cargo,
      team: aid(squad, seed, planned.level, true),
    };
    const { sortie } = pilotPayment(
      { planned, team, result, ended: true },
      { seat: 0, there: true },
      { id: 'watch-' + seed, at: seed * 3600000 },
    );
    const earned = confirmed(sortie, deedsAt(planned, team, result, 0));
    assert.ok(earned);
    assert.equal(earned.rescues, Number(result.team[1]!.downs > 0));
    assert.equal(earned.stands, earned.rescues);
    assert.ok(!title.tasks.every((task) => taskDone(task, ledger)));
    ledger = countDeeds(ledger, earned);
  }
  assert.ok(validHonours(ledger));
  assert.ok(title.tasks.every((task) => taskDone(task, ledger)));
  assert.deepEqual(ledger.earned, [title.id]);
});
