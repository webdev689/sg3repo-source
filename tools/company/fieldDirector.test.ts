// The actual room and page WASM modules exchange turns over the normal Company link.
// Everyone stays still through the patrol check to exclude crossings triggered by travel.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeGround } from '../../client/src/mission/operations/missionAt.ts';
import { flight, pads, type Page } from './pagesForTests.ts';

function threats(page: Page) {
  const state = page.rules.state()!;
  assert.ok(state.sortie);
  return state.host.filter(({ kind, hp }) => hp > 0 && (kind === 'skitter' || kind === 'husk'));
}

for (const seats of [1, 2, 3, 4]) {
  const alone = seats === 1;
  test(
    alone ? 'the solo room admits a real roaming patrol' : `${seats} pages agree on field enemies after a disconnect`,
    async () => {
      const { ada, ben, page, musters, pass } = await pads(alone, { ...flight, kind: 'open' });
      const people = alone ? [ada] : [ada, ben];
      if (seats >= 3) people.push(page('cy'));
      if (seats === 4) people.push(page('di'));
      for (const one of people) musters(one, false);
      await pass(0.65);
      for (const one of people) musters(one, true);
      await pass(3.5);
      const start = ada.link.rally!.start!;
      assert.equal(start.planned.kind, 'open');
      assert.equal(start.names.length, people.length);
      for (const { link } of people) link.bound(link.rally!.start!);
      await pass(0.5);
      const ground = makeGround(start.planned)!;
      for (const { link, rules } of people) link.lands(rules, ground);
      await pass(2);
      const seen = new Set(threats(ada).map(({ id }) => id));
      if (!alone) {
        ben.net.cut = true;
        ben.net.drop();
      }
      await pass(12);
      const newPatrol = threats(ada).filter(({ id }) => !seen.has(id));
      assert.ok(newPatrol.length >= 2, 'a new patrol should have entered the field');
      if (!alone) {
        assert.equal(ben.link.state, 'rejoining');
        ben.net.cut = false;
      }
      await pass(9);
      // Move apart after the rejoin, fire and settle. Let multiple room checks cover both
      // the new turns and the first strategic traffic survey.
      for (const [seat, one] of people.entries()) one.input = { x: seat % 2 === 0 ? 1 : -1, fire: seat === 0 };
      await pass(0.3);
      for (const one of people) one.input = {};
      await pass(15);
      const leader = threats(ada);
      assert.ok(leader.some(({ id }) => newPatrol.some((foe) => foe.id === id)));
      for (const one of people) {
        assert.ok(one.rules.state()!.sortie!.t > 36);
        assert.equal(one.link.state, 'joined');
        assert.equal(one.net.joins, one === ben ? 2 : 1);
        assert.equal(one.link.outOfStep, false);
        assert.deepEqual(
          threats(one).map(({ id, kind, rank }) => [id, kind, rank]),
          leader.map(({ id, kind, rank }) => [id, kind, rank]),
        );
      }
    },
  );
}
