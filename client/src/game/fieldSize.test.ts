import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import { FIELD_METRES, type Planned } from '../../../shared/rooms/rally.ts';
import { distance } from '../mission/operations/land.ts';
import { groundFor, makeGround, survey } from '../mission/operations/missionAt.ts';
import { pitch } from '../mission/operations/missionGround.ts';
import { fieldPin, fieldView } from '../mission/scene/fieldPlan.ts';
import { type Frame, setFrame } from '../mission/scene/frame.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { Wrist, selectControl } from '../mission/wrist.ts';
import { missionFrom } from '../rules/mission.ts';
import { landsAt, mapOf } from './briefMaps.ts';
import { pictures } from './planForTests.ts';

pictures(beforeEach, afterEach);
const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const sides = { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: null } as const;

// Lava at Brass Gate can split the only circle with all five landmarks. A second survey must still fit the fight.
for (const [kind, site] of [
  ['open', 'juniper/sower-fen'],
  ['conquest', 'rusk/brass-gate'],
] as const)
  test(`${kind} at ${site} uses the full kilometre in the briefing, wrist, room and rules`, async () => {
    const request: Planned = { kind, at: site, level: 4, day: 20_000, won: 1, cause: { front: 0, sides }, drop: null },
      made = survey(request);
    assert.ok(made.kind !== 'hold');
    const { ground, centre, exit } = made.plan,
      [map, chart] = mapOf(made);
    assert.equal(FIELD_METRES, 1000);
    assert.deepEqual([pitch, ground.side, map.metres, map.reach], [2, 501, FIELD_METRES, 494]);
    assert.equal(ground.within(centre.x + map.reach, centre.z), 0);
    assert.equal(ground.room[ground.near(exit)], 2);
    setFrame({ run: {}, screen: REF_SCREEN, field: { chart } } as unknown as Frame);
    const overview = fieldView(0, 0, false);
    assert.deepEqual([overview.cx, overview.cz], [centre.x, centre.z]);
    assert.equal(overview.down(chart.north + chart.metres) - overview.down(chart.north), 216);
    const close = fieldView(centre.x, centre.z + 400, true);
    assert.deepEqual([close.scale, close.across(centre.x), close.down(centre.z + 400)], [3.72, 306, 188]);
    for (const sign of [-1, 1]) {
      const { y } = fieldPin(overview, { x: centre.x, z: centre.z + sign * (map.reach - 25) });
      assert.ok(y - 15 >= 74 && y + 15 <= 296, 'full task diamond fits near the map edge');
    }

    let asked = null;
    if (made.kind === 'open') {
      const id = ground.room.findIndex(
        (room, id) => room === 2 && ground.flat(id) && distance(ground.place(id), centre) > 420,
      );
      assert.ok(id >= 0);
      asked = ground.place(id);
    } else {
      assert.equal(made.plan.posts.length, 5);
      assert.ok(made.plan.posts.every((post) => ground.room[ground.near(post)] === 2));
      assert.ok(made.plan.lane.length > 0 && made.plan.lane.length <= 400);
    }
    const drop = landsAt(made, asked),
      { land, orders } = groundFor(made, asked);
    if (kind === 'open') assert.ok(distance(drop, centre) > 400);
    // The room starts from the plan alone, without using the page's cached mission.
    survey({ ...request, kind: kind === 'open' ? 'conquest' : 'open' });
    assert.deepEqual(makeGround({ ...request, drop: asked }), { land, orders });
    const rules = missionFrom(module);
    rules.make(
      { version: 3, alias: 'Mercer', save: 'pad', starter: 'Dorset' },
      { assist: false, story: false, steady: false },
      1847,
    );
    rules.deploy(land, orders);
    rules.tick();
    const run = rules.state()!;
    assert.equal(run.step, 'operation');
    assert.ok(distance(run.p, drop) < 0.1);

    // Even a route that brushes the edge before returning to its destination stays on the overview.
    const { chart: draw } = await import('../mission/scene/chart.ts');
    const wrist = new Wrist();
    wrist.raised = true;
    wrist.progress = 1;
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop: () => undefined, width: 1 }) });
    setFrame({
      run,
      ctx,
      screen: REF_SCREEN,
      profile: {},
      prefs: { steady: true },
      field: {
        chart,
        route: (_from: unknown, to: { x: number; z: number }) => [
          [centre.x, centre.z + 465],
          [to.x, to.z],
        ],
      },
    } as unknown as Frame);
    draw(wrist);
    assert.deepEqual(
      wrist.pins.map(({ x, y }) => selectControl(x, y, wrist.pins)),
      ['focusA', 'focusB'],
    );
    assert.ok(wrist.input('zoom', run));
    assert.equal(wrist.pins.length, 0);
  });

test('the wrist keeps its existing scale at a walled site', () => {
  const made = survey({ kind: 'hold', at: 'juniper/sower-fen', level: 2, day: 20_000, won: 0, cause: null });
  assert.ok(made.kind === 'hold');
  const [, chart] = mapOf(made);
  setFrame({ run: { hold: made.ground.hold }, screen: REF_SCREEN, field: { chart } } as unknown as Frame);
  assert.equal(fieldView(0, 0, false).scale, 0.27);
  assert.equal(fieldView(0, 0, true).scale, 3.72);
});
