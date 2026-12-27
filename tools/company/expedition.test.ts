import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeGround } from '../../client/src/mission/operations/missionAt.ts';
import { apart, flight, pads } from './pagesForTests.ts';

test('four commanders share an Expedition, move independently and recover a dropped connection', async () => {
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
  ben.net.cut = true;
  ben.net.drop();
  await pass(6);
  assert.equal(ben.link.state, 'rejoining');
  ben.net.cut = false;
  await pass(12);
  assert.equal(ben.link.state, 'joined');
  assert.ok(apart(ada, ben) < 0.05);
  assert.deepEqual(ben.rules.state()!.expedition!.powered, ada.rules.state()!.expedition!.powered);
});
