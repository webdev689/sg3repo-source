import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from './commanderCrew.ts';
import { type CommanderFile, crewOwner } from './crewOwner.ts';
import { type CrewOrder, orderOf, runOrder } from './crewOrder.ts';
import { marketKey } from './market.ts';
import { marketDesk } from './marketDesk.ts';
import { inspectRecruitBoard } from './recruitDesk.ts';
import { recruitFile } from './recruitSave.ts';

const file: CommanderFile = {
  alias: 'Mariner',
  pledge: 'Jovian',
  soldierServicePoints: 14,
  intro: { seed: 9, kills: 3 },
  haul: { bank: { credits: 426 } },
};
const owner = crewOwner(file)!;
const now = 20_000 * 86_400_000;

function crew() {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  syncCrew(open, owner, now);
  return open;
}

test("a crew takes its commander's name, foundry, survivor and Credits earned from their file", () => {
  assert.deepEqual(owner, {
    ...{ alias: 'Mariner', faction: 'Jovian', earned: 426, patches: 0 },
    survivor: { seed: 9, points: 14, kills: 3 },
  });
  assert.deepEqual(crewOwner({ alias: 'Mariner', pledge: 'Dorset' }), {
    ...{ alias: 'Mariner', faction: 'Dorset', earned: 0, patches: 0 },
  });
  for (const none of [{ alias: '' }, { pledge: null }, { practice: true }, { drill: true }])
    assert.equal(crewOwner({ ...file, ...none }), null, JSON.stringify(none));
});

test('an order said to the accounts and read back does what the desk does here', () => {
  const open = crew();
  const said = (order: CrewOrder) => runOrder(open, owner, orderOf(JSON.parse(JSON.stringify(order)))!, now);
  const board = () => inspectRecruitBoard(open, 'Mariner', 'Jovian', now, owner.survivor);
  const [pinned, hired] = board().candidates;
  said({ desk: 'recruit', faction: 'Jovian', action: { kind: 'pin', revision: board().revision, id: pinned!.id } });
  assert.equal(board().pinned, pinned!.id);
  const { revision } = board();
  const hire = { kind: 'hire', revision, id: hired!.id, mode: 'credits' } as const;
  said({ desk: 'recruit', faction: 'Jovian', action: hire });
  assert.deepEqual(
    recruitFile(open, 'Mariner').crew!.soldiers.map(({ id }) => id),
    [board().returning!.id, hired!.id],
  );
  assert.throws(() => said({ desk: 'recruit', faction: 'Jovian', action: hire }), /changed/);
  const shop = marketDesk(open, 'Mariner', 'Jovian', now);
  const index = shop.items.findIndex(({ item }) => item.kind === 'throwable');
  const order = { revision: shop.revision, key: marketKey(shop.items[index]!.item) };
  said({ desk: 'market', id: 'Jovian', order });
  assert.equal(marketDesk(open, 'Mariner', 'Jovian', now).items[index]!.owned, 1);
  assert.throws(() => said({ desk: 'market', id: 'Jovian', order }), /changed/);
});

test('what is no order is none: a pledge above all, which only the room takes', () => {
  const action = { kind: 'hire', revision: '1', id: 's1-1', mode: 'credits' };
  const recruit = { desk: 'recruit', faction: 'Jovian', action };
  assert.ok(orderOf(recruit));
  for (const none of [
    ...[null, 'hire', [], {}, { ...recruit, desk: 'crew' }, { ...recruit, faction: 'Gatling' }],
    { ...recruit, action: { ...action, kind: 'pledge' } },
    { ...recruit, action: { ...action, mode: 'gift' } },
    { ...recruit, action: { ...action, id: 7 } },
    { desk: 'market', id: 'toString', order: { revision: '1', key: 'throwable/Frag' } },
    { desk: 'market', id: 'Jovian', order: { revision: '1' } },
  ])
    assert.equal(orderOf(none), null, JSON.stringify(none));
});
