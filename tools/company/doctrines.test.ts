// A hosted room and four independent page modules. CompanyPage checks the room's periodic fingerprints
// as it consumes each batch of turns, including the turns a returning page missed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionState } from '../../client/src/rules/mission.ts';
import { FILES, pads } from '../../server/rooms/missionForTests.ts';
import type { CompanyPage } from '../../shared/rooms/companyForTests.ts';
import { warWith } from '../../shared/war/warForTests.ts';

// CompanyPage types just the fields the older room tests inspect. Read the same snapshot's Conquest field.
function state(page: CompanyPage) {
  const seen = page.state() as ReturnType<CompanyPage['state']> & Pick<MissionState, 'conquest'>;
  assert.ok(seen.conquest);
  return { seat: seen.squad.me, fight: seen.conquest };
}

test('four Company seats share one allied order after a commander rejoins a running Conquest', async () => {
  const file = (alias: string) => ({
    ...FILES.ada,
    alias,
    starter: 'Crimson',
    pledge: 'Crimson',
    haul: { bank: { credits: 6600 } },
  });
  const { arrives, wages, pass, gone, restarts } = pads(
    {},
    {
      ada: file('Harrow'),
      ben: file('Quill'),
      cam: file('Rook'),
      dev: file('Finch'),
    },
  );
  const region = 'calyx/battle-reef';
  wages(warWith({ region, attacker: 'Crimson', defender: 'Dorset' }));
  const ada = await arrives('ada', { flight: { at: region, kind: 'conquest', level: 4, drop: null } });
  const ben = await arrives('ben'),
    cam = await arrives('cam'),
    dev = await arrives('dev');
  const pages = [ada, ben, cam, dev];
  for (const page of pages) page.says({ ready: true });
  pass(3.3);
  assert.equal(ada.rally!.start!.names.length, 4);
  assert.equal(ada.rally!.start!.planned.level, 4);
  for (const page of pages) page.lands();
  pass(1);
  assert.deepEqual(
    pages.map((page) => state(page).seat),
    [0, 1, 2, 3],
  );
  gone(dev);
  pass(6);
  const back = await arrives('dev');
  pass(0.1);
  back.lands();
  pass(1);
  const active = [ada, ben, cam, back];
  for (let n = 0; n < 40; n++) {
    pass(0.5);
    const shown = active.map(state),
      fight = shown[0]!.fight;
    if (!fight.directive || !shown.every(({ fight }) => fight.directive)) continue;
    assert.deepEqual(
      shown.map(({ seat }) => seat),
      [0, 1, 2, 3],
    );
    assert.deepEqual(Object.keys(fight.directive).sort(), ['post', 'section']);
    assert.ok(fight.posts[fight.directive.post]);
    for (const { fight: view } of shown) {
      assert.deepEqual([view.ours, view.theirs], ['Crimson', 'Dorset']);
      assert.ok(Math.abs(fight.t - view.t) < 0.25);
      assert.deepEqual(view.directive, fight.directive);
      assert.deepEqual(
        view.armies.map((army) => army.full),
        fight.armies.map((army) => army.full),
      );
    }
    pass(5.1);
    assert.equal(restarts.count, 0);
    for (const page of active) assert.equal(page.closed, null);
    return;
  }
  assert.fail('no common allied order reached the four pages');
});
