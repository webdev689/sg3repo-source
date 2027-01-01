import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createRegistry, register } from './registry.ts';
import { frigateCost } from './catalog.ts';
import { roomPlans, roomQuote } from './plans.ts';

for (const plan of roomPlans)
  test(plan + ' purchases only missing items and returns all placed pieces to stock on undo', () => {
    const state = createRegistry(1);
    const ada = register(state, { id: 'Ada', name: 'Ada', ai: false, foundry: 'Crimson', credits: 20000 });
    const run = (action: unknown) => act(state, ada.id, action);
    run({ type: 'apply' });
    run({ type: 'found', tag: 'NOVA', name: 'Nova Watch', sigil: { base: 0, tint: 1, mark: 2 } });
    run({ type: 'pledge', credits: frigateCost });
    run({ type: 'frigate' });
    run({ type: 'board' });
    const house = state.unions['NOVA']!;
    const quote = () => roomQuote(plan, state.day, ada, house);
    const fresh = quote();
    const order = { type: 'furnish', plan, cost: fresh.cost, donating: fresh.donating };
    const refused = (change: object) => {
      const before = JSON.stringify(state);
      assert.throws(() => run({ ...order, ...change }));
      assert.equal(JSON.stringify(state), before);
    };
    refused({});
    refused({ plan: '__proto__' });
    ada.earned = ada.writs = 400;
    run({ type: 'purchase', item: 'sofa' });
    run({ type: 'donate', kind: 'sofa' });
    run({ type: 'purchase', item: 'table' });
    const owed = quote();
    assert.deepEqual(owed, {
      pieces: fresh.pieces,
      cost: fresh.cost - 15,
      donating: fresh.pieces - 1,
      buying: fresh.pieces - 2,
    });
    refused({});
    refused({ cost: owed.cost });
    refused({ donating: owed.donating });
    run({ ...order, cost: owed.cost, donating: owed.donating });
    const ship = house.ship!;
    assert.equal(ship.props.length, fresh.pieces);
    assert.equal(ada.spent, fresh.cost);
    assert.equal(ada.writs, 400 - fresh.cost);
    refused({});
    const first = { ...ship.props[0]! };
    run({ type: 'move', id: first.id, x: -6, z: -4, turn: 2 });
    run({ type: 'undo' });
    assert.deepEqual(
      ship.props.find(({ id }) => id === first.id),
      first,
    );
    run({ type: 'undo' });
    assert.equal(ship.props.length, 0);
    assert.equal(
      Object.values(house.stock).reduce((sum, count) => sum + count, 0),
      fresh.pieces,
    );
    assert.equal(ada.spent, fresh.cost);
    assert.equal(ada.writs, 400 - fresh.cost);
    assert.deepEqual(quote(), { pieces: fresh.pieces, cost: 0, donating: 0, buying: 0 });
    run({ ...order, cost: 0, donating: 0 });
    assert.equal(ship.props.length, fresh.pieces);
    assert.equal(ada.spent, fresh.cost);
    assert.equal(house.log[0]!.text, 'Ada installed ' + plan + '.');
    run({ type: 'undo' });
    house.stock.sofa = house.stock.sofa! - 1;
    const one = quote();
    assert.equal(one.donating, 1);
    run({ ...order, cost: one.cost, donating: 1 });
    assert.match(house.log[0]!.text, /donated 1 piece\.$/);
  });
