import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, now } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { gearDesk } from './gearDesk.ts';
import { marketKey } from './market.ts';
import { marketDesk } from './marketDesk.ts';
import { cap } from './marketLimits.ts';
import { going, muster } from './muster.ts';
import { factions } from './portrait.ts';
import { fieldRecord } from './starfarer.ts';
import { drones, issuedUtility, suppliesOf, utilities, type Utility, utilityCount } from './supplies.ts';

function setup() {
  const { open, crew, owner, have } = crewOf(2);
  const { alias } = owner;
  have((roster) => {
    roster.credits = 6000;
  });
  const board = () => gearDesk(open, alias)!;
  const shop = () => marketDesk(open, alias, 'Jovian', now);
  const buy = (key: string) => marketDesk(open, alias, 'Jovian', now, { key, revision: shop().revision });
  const standing = () => have((roster) => (roster.market!.factions = { Jovian: { points: cap, opened: 0 } }));
  const equip = (utility: Utility, index = 0) => {
    const { revision, crew } = board();
    const order = orderOf({ desk: 'gear', order: { revision, id: crew[index]!.id, utility, utilityTier: 2 } });
    assert.ok(order);
    runOrder(open, owner, order, now);
  };
  const sent = () => {
    const ready = muster(open, alias, now)!;
    return going(
      ready,
      board().crew.map((person) => person.id),
    ).map(({ person }) => fieldRecord(person));
  };
  return { open, alias, crew, have, board, buy, standing, equip, sent };
}

test('every envoy sells grades for each drone and extra boxes. The Atelier has none', () => {
  const { open, alias } = setup();
  for (const id of [...factions, 'atelier'] as const) {
    const offers = marketDesk(open, alias, id, now).items.flatMap(({ item, level, price, held }) =>
      item.kind === 'utility' && item.id !== 'medkit' ? [[marketKey(item), level, price, held]] : [],
    );
    assert.deepEqual(
      offers,
      id === 'atelier'
        ? []
        : [
            ['utility/ammoCrate/1', 1, 300, 2],
            ['utility/ammoCrate/2', 2, 600, 3],
            ['utility/medDrone/0', 1, 300, 1],
            ['utility/medDrone/1', 2, 600, 1],
            ['utility/medDrone/2', 3, 900, 1],
            ['utility/supportDrone/0', 1, 300, 1],
            ['utility/supportDrone/1', 2, 600, 1],
            ['utility/supportDrone/2', 3, 900, 1],
          ],
    );
  }
});

test('an Ammo Box is standard issue. A case raises only the patch count and crew upgrades apply at the next muster', () => {
  const { board, buy, crew, equip, sent, standing } = setup();
  equip('ammoCrate');
  assert.equal(crew().credits, 6000);
  assert.equal(sent()[0]!.utility, 'ammoCrate');
  assert.equal(sent()[0]!.utilityTier, 0, 'the order cannot specify its own grade');
  buy('reserve/case');
  assert.equal(utilityCount('medkit', 0, board().supplies), 4);
  assert.equal(utilityCount('ammoCrate', 0, board().supplies), 1);
  buy('utility/ammoCrate/1');
  assert.equal(sent()[0]!.utilityTier, 1);
  assert.throws(() => buy('utility/ammoCrate/2'), /faction level 2/);
  standing();
  buy('utility/ammoCrate/2');
  assert.equal(sent()[0]!.utilityTier, 2);
  assert.throws(() => buy('utility/ammoCrate/1'), /owned/);
  equip('repairTool');
  assert.equal(sent()[0]!.utility, 'repairTool');
  assert.equal('utilityTier' in sent()[0]!, false);
  equip('medkit');
  assert.equal('utility' in sent()[0]!, false);
  assert.equal('utilityTier' in sent()[0]!, false);
});

test('an explicitly empty recruit stays empty on upgrade while a legacy blank keeps standard issue', () => {
  const { board, buy, equip, have, sent } = setup();
  have(({ soldiers }) => {
    soldiers[0]!.utility = utilities.none;
    soldiers[1]!.utility = '';
  });
  buy('utility/medDrone/0');
  buy('utility/ammoCrate/1');
  const [empty, legacy] = sent();
  assert.equal(empty!.utility, 'none');
  assert.equal(legacy!.utility, undefined);
  assert.ok(!('utilityTier' in empty!) && !('utilityTier' in legacy!));
  assert.equal(utilityCount('none', 0, board().supplies), 0);
  equip('medDrone');
  assert.equal(sent()[0]!.utilityTier, 0);
});

for (const kind of drones)
  test(kind + ' unlocks only from the vendor and follows all soldiers assigned to it', () => {
    const { board, crew, buy, equip, have, standing, sent } = setup();
    const before = crew().goods;
    assert.throws(() => equip(kind), /Buy it at a faction desk/);
    assert.throws(() => buy('utility/' + kind + '/2'), /faction level 3/);
    assert.equal(crew().credits, 6000);
    buy('utility/' + kind + '/0');
    equip(kind);
    equip(kind, 1);
    assert.deepEqual(
      sent().map((field) => [field.utility, field.utilityTier]),
      [
        [kind, 0],
        [kind, 0],
      ],
    );
    const stale = board().crew[0]!;
    assert.deepEqual(issuedUtility(stale), { kind, tier: 0 });
    assert.equal(issuedUtility(stale, suppliesOf()).kind, 'medkit', 'a foreign grade cannot grant a purchase');
    standing();
    buy('utility/' + kind + '/2');
    assert.deepEqual(issuedUtility(stale, board().supplies), { kind, tier: 2 });
    assert.deepEqual(
      sent().map((field) => [field.utility, field.utilityTier]),
      [
        [kind, 2],
        [kind, 2],
      ],
    );
    assert.throws(() => buy('utility/' + kind + '/1'), /owned/);
    assert.equal(crew().credits, 4800);
    assert.deepEqual(crew().goods, before, 'a permanent unlock preserves the existing gear and creates no serial');
    assert.throws(() => have((roster) => delete roster.market![kind]), /unreadable/);
    assert.throws(() => have((roster) => Object.assign(roster.market!, { [kind]: 3 })), /unreadable/);
    assert.equal(sent()[0]!.utilityTier, 2);
  });
