import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstFit } from '../../shared/cargo.ts';
import { cargoCommand, CLOSE_CARGO } from '../../shared/fieldCargo.ts';
import { directions } from '../../client/src/mission/operations/expeditionPath.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import { makeGround, survey } from '../../client/src/mission/operations/missionAt.ts';
import { apart, flight, pads, type Page } from './pagesForTests.ts';

async function launch() {
  const { ada, ben, page, musters, pass } = await pads(false, { ...flight, kind: 'expedition' });
  const four = [ada, ben, page('cy'), page('di')];
  for (const each of four) musters(each, false);
  await pass(0.65);
  for (const each of four) musters(each, true);
  await pass(3.5);
  const start = ada.link.rally!.start!;
  assert.equal(start?.planned.kind, 'expedition');
  assert.deepEqual(new Set(start.names), new Set(['Harrow', 'Quill', 'Dunn', 'Oakes']));
  for (const { link } of four) link.bound(link.rally!.start!);
  await pass(0.5);
  for (const { link, rules } of four) link.lands(rules, makeGround(start.planned)!);
  await pass(1);
  return { ada, ben, four, pass, planned: start.planned };
}

test('four commanders share an Expedition, move independently and recover a dropped connection', async () => {
  const { ada, ben, four, pass, planned } = await launch();
  const seats = new Set<number>();
  for (const { link, rules } of four) {
    assert.equal(link.state, 'joined');
    const state = rules.state()!;
    assert.ok(state.expedition);
    assert.equal(state.squad!.mates.length, 3);
    const others = state.squad!.mates.map((mate) => mate.slot);
    seats.add([0, 1, 2, 3].find((n) => !others.includes(n))!);
  }
  assert.equal(seats.size, 4);
  const before = ben.rules.state()!.p.z;
  ben.input = { z: 1 };
  await pass(1.3);
  ben.input = {};
  await pass(1);
  assert.ok(ben.rules.state()!.p.z < before - 2);
  assert.ok(apart(ada, ben) < 0.05);
  // One page misses the actual switch throw. Restoring it must not restart
  // the freight car, forget the crew's decision or replay the interaction.
  const initial = ada.rules.state()!.expedition!;
  const panel = initial.contract?.objective ?? initial.incident!.panel!;
  const place = survey(planned);
  assert.equal(place.kind, 'expedition');
  const route = directions(place.ground.shift);
  assert.equal(initial.incident!.isolated, false);
  for (let step = 0; step < 540; step++) {
    const here = ada.rules.state()!.p;
    if (distance(here, panel) < 1.15) break;
    const path = route(here, panel, ada.rules.state()!.expedition!);
    assert.ok(path.length);
    const [x, z] = path.find(([x, z]) => Math.hypot(x - here.x, z - here.z) > 1.3) ?? path.at(-1)!;
    const east = x - here.x;
    const north = here.z - z;
    ada.input = { look: [Math.atan2(east, north), 0], sprint: true, z: 1 };
    await pass(0.1);
  }
  ada.input = {};
  await pass(0.4);
  const arrived = ada.rules.state()!.p;
  assert.ok(Math.hypot(arrived.x - panel.x, arrived.z - panel.z) < 2.4);
  ben.net.cut = true;
  ben.net.drop();
  ada.input = { interact: true };
  await pass(3);
  ada.input = {};
  await pass(3);
  if (initial.contract) assert.equal(ada.rules.state()!.expedition!.contract!.phase, initial.contract.phase + 1);
  else assert.equal(ada.rules.state()!.expedition!.incident!.isolated, true);
  assert.equal(ben.link.state, 'rejoining');
  ben.net.cut = false;
  await pass(12);
  assert.equal(ben.link.state, 'joined');
  assert.ok(apart(ada, ben) < 0.05);
  const home = ada.rules.state()!.expedition!;
  for (const { rules } of four) {
    const local = rules.state()!.expedition!;
    assert.equal(local.powered, home.powered);
    assert.deepEqual(local.incident, home.incident);
    // The offered interaction belongs to one pair of hands, everything else is shared.
    if (home.contract) assert.deepEqual({ ...local.contract, offered: 0 }, { ...home.contract, offered: 0 });
    assert.equal(local.lift, home.lift);
    assert.equal(local.t, home.t);
  }
});

test('a shared Expedition container keeps each commander’s stock and accepts a cargo move only once across reconnect', async () => {
  const { ada, ben, four, pass, planned } = await launch();
  const place = survey(planned);
  assert.equal(place.kind, 'expedition');
  const { shift, containers } = place.ground;
  const route = directions(shift);
  const spot = containers.find((one) => one.container === 'satchel' && distance(one, shift.exit) < 14);
  assert.ok(spot, 'missing arrival satchel');
  const mission = (page: Page) => page.rules.state()!.expedition!;
  const source = (page: Page) =>
    mission(page).finds.find((one) => one.container === spot.container && distance(one, spot) < 0.01);
  // Walk to the actual satchel. The absent soldier may leave the search
  // point while the room runs the mission on the other players' inputs.
  const approach = async (page: Page) => {
    for (let step = 0; step < 120; step++) {
      const { p, expedition } = page.rules.state()!;
      if (distance(p, spot) < 1.1) break;
      const way = route(p, spot, expedition!);
      assert.ok(way.length);
      const [x, z] = way.find(([x, z]) => Math.hypot(x - p.x, z - p.z) > 1.3) ?? way.at(-1)!;
      page.input = { look: [Math.atan2(x - p.x, p.z - z), 0], sprint: true, z: 1 };
      await pass(0.1);
    }
    page.input = {};
    await pass(0.4);
    assert.ok(source(page)?.target, 'satchel out of reach');
  };
  const search = async (page: Page) => {
    page.input = { interact: true };
    await pass(0.75);
    page.input = {};
    await pass(0.35);
    const view = mission(page);
    const cargo = view.cargo!;
    assert.ok(cargo.source?.items.length);
    assert.equal(
      view.finds[cargo.index!],
      view.finds.find((find) => find.target),
    );
    return cargo;
  };
  await approach(ada);
  await approach(ben);
  const first = await search(ada);
  assert.ok(source(ada)?.searched);
  assert.ok(!source(ben)?.searched);
  const second = await search(ben);
  const item = first.source!.items[0]!;
  const slot = firstFit(first.pack, item);
  assert.ok(slot);
  const command = cargoCommand(first, {
    action: 'move',
    item: item.id,
    from: 'source',
    to: 'pack',
    x: slot.x,
    y: slot.y,
    turned: !!slot.turned,
  });
  assert.notEqual(command, null);
  const replay = { cargo: command! };
  // The same command must fail on another seat even while both are searching.
  ada.input = { acts: [replay, replay] };
  ben.input = { acts: [replay] };
  await pass(1 / 60);
  ada.input = {};
  ben.input = {};
  await pass(0.6);
  const moved = mission(ada).cargo!;
  assert.equal(moved.pack.items.length, first.pack.items.length + 1);
  assert.equal(moved.pack.items.filter((one) => one.id === item.id).length, 1);
  assert.deepEqual(moved.source!.items, first.source!.items.slice(1));
  assert.deepEqual(mission(ben).cargo, second);
  for (const other of four.slice(2)) assert.equal(mission(other).cargo!.opened, 0);

  ada.input = { acts: [{ cargo: CLOSE_CARGO }] };
  await pass(1 / 60);
  ada.input = {};
  await pass(0.4);
  assert.equal(mission(ada).cargo!.source, undefined);
  ada.net.cut = true;
  ada.net.drop();
  await pass(2);
  assert.equal(ada.link.state, 'rejoining');
  ada.net.cut = false;
  await pass(12);
  assert.equal(ada.link.state, 'joined');
  assert.ok(apart(ada, ben) < 0.05);
  if (moved.source!.items.length) {
    await approach(ada);
    assert.deepEqual((await search(ada)).source, moved.source);
  } else assert.equal(typeof source(ada)?.taken, 'number');
  ada.input = { acts: [replay] };
  await pass(1 / 60);
  ada.input = {};
  await pass(0.6);
  assert.deepEqual(mission(ada).cargo!.pack, moved.pack);
  assert.deepEqual(mission(ben).cargo, second);
  if (moved.source!.items.length) assert.deepEqual(mission(ada).cargo!.source, moved.source);
});
