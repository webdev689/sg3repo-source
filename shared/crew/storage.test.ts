import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CargoOrder, type CargoSlot, salvage, stackLimit, validGrid } from '../cargo.ts';
import { addCargo, type ItemKey, STACK_MOST, vessel } from './cargo.ts';
import { crewKeys } from './starfarer.ts';
import { marketDesk } from './marketDesk.ts';
import { workshopDesk } from './workshop.ts';
import { crewOf, now, sent, sortie } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { flightCargo } from './flightCargo.ts';
import { type GearBoard, gearDesk } from './gearDesk.ts';
import { diagnose } from './medical.ts';
import { going, muster } from './muster.ts';
import { reservedGear, storeGun } from './recruitRoster.ts';
import { sortieOf } from './sortie.ts';
import { packSize, storageLimit, transfer, storageOf } from './storage.ts';
import { rollFind } from './weaponFind.ts';

const held = (board: GearBoard, item: ItemKey = 'material') =>
  board.cargo.reduce((sum, stack) => sum + (stack.item === item ? stack.count : 0), 0);
/** How many of `kind` there are in the storage and every pack. */
const units = ({ storage }: GearBoard, kind: string) =>
  Object.values(storage)
    .flatMap(({ items }) => items)
    .reduce((sum, item) => sum + (item.kind === kind ? item.count : 0), 0);
const trait = (id: string) => ({ id, name: id, text: id });

test('an applicant rolls a stable size, modified and bounded by Quartermaster and Packs Light', () => {
  const names = new Set<string>();
  for (let seed = 0; seed < 100; seed++) {
    const size = (...traits: string[]) => packSize({ seed, traits: traits.map(trait) });
    const pack = size();
    names.add(pack.name);
    assert.deepEqual(pack, size('H3', 'F2'));
    assert.deepEqual(pack, size('F5', 'T5'));
    assert.equal(pack.width, pack.height + 1);
    assert.equal(size('F5').width, Math.min(7, pack.width + 1));
    assert.equal(size('T5').width, Math.max(5, pack.width - 1));
  }
  assert.deepEqual([...names].sort(), ['Large', 'Medium', 'Small']);
});

function desk() {
  const made = crewOf(2);
  const board = () => gearDesk(made.open, 'Mariner')!;
  const id = board().crew[0]!.id;
  const command = (cargo: CargoOrder, revision = board().revision) => {
    const request = orderOf({ desk: 'gear', order: { revision, id, cargo } });
    assert.ok(request);
    runOrder(made.open, made.owner, request, now);
    return board();
  };
  const move = (item: string, from: string, to: string, x = 0, y = 0, turned = false) =>
    command({ action: 'move', item, from, to, x, y, turned });
  return { ...made, board, id, command, move };
}

test('the desk resolves an old armory by serial, moves atomically, and the room takes that exact pack', () => {
  const { open, have, board, id, command, move } = desk();
  have((crew) => {
    storeGun(crew, 9, 'Sidearm');
    storeGun(crew, 2, 'Rifle');
  });
  const { storage, revision } = board();
  const [side, rifle] = storage['vessel']!.items;
  const moved = move(side!.id, 'vessel', id, 0, 0, true);
  assert.equal(moved.storage[id]!.items[0]!.turned, true);
  assert.deepEqual(muster(open, 'Mariner', now)!.crew[0]!.pack, moved.storage[id]);
  assert.throws(() => move(rifle!.id, 'vessel', id), /room/);
  assert.throws(() => move(rifle!.id, 'vessel', id, 6, 0), /room/);
  assert.throws(() => move(rifle!.id, 'vessel', board().crew[1]!.id), /room/);
  assert.throws(() => command({ action: 'lock', from: 'vessel', item: side!.id }, revision), /changed/);
  assert.deepEqual(board(), moved, 'a rejected command never mutates either side');
  const protectedGun = { from: id, item: side!.id };
  command({ action: 'lock', ...protectedGun });
  assert.throws(() => command({ action: 'dismantle', ...protectedGun }), /Unlock/);
  const equipped = gearDesk(open, 'Mariner', { revision: board().revision, id, gun: side!.id })!;
  const from = 'equipped-' + id;
  assert.equal(equipped.storage[from]!.items[0]!.locked, true);
  assert.equal(equipped.storage[id]!.items[0]!.id, storage[from]!.items[0]!.id);
  command({ action: 'lock', from, item: side!.id });
  assert.throws(() => command({ action: 'dismantle', from, item: side!.id }), /unequip/);
  assert.throws(() => move(side!.id, from, 'vessel'), /room/);
  const scrapped = command({ action: 'dismantle', from: 'vessel', item: rifle!.id });
  assert.equal(held(scrapped), salvage(rifle!)[0]);
  assert.equal(
    board().guns.some((gun) => gun.id === rifle!.id),
    false,
  );
  assert.throws(() => command({ action: 'dismantle', from: 'vessel', item: rifle!.id }), /no longer/);
  assert.equal(held(board()), held(scrapped));
});

test('field rolls, positions and locks survive extraction exactly once. Funds never remain as cargo', () => {
  const { crew, fly, id, board, command } = desk();
  const lead = crew().soldiers[0]!;
  const { tier, variant, weapon } = rollFind(crew(), 'field-w0', 4);
  const items: CargoSlot[] = [
    { id: 'field-w0', kind: 'weapon', tier, variant, weapon, count: 1, locked: true, x: 0, y: 0 },
    { id: 'field-f', kind: 'frag', count: 2, tier: 1, x: 1, y: 2 },
    { id: 'field-p', kind: 'material', count: 6, tier: 0, x: 2, y: 2 },
    { id: 'field-g', kind: 'grip', count: 1, tier: 3, x: 1, y: 3 },
    { id: 'field-c', kind: 'credits', count: 15, tier: 0, x: 0, y: 2 },
    { id: 'field-a', kind: 'alloy', count: 2, tier: 0, x: 3, y: 2 },
    { id: 'field-s', kind: 'shards', count: 10, tier: 0, x: 0, y: 3 },
    { id: 'field-0-16-0', kind: 'relic', count: 1, tier: 0, x: 5, y: 2 },
    { id: 'field-0-16-1', kind: 'highGrade', count: 1, tier: 0, x: 3, y: 3 },
    { id: 'field-l0-alloy0-1', kind: 'solar', count: 1, tier: 0, x: 4, y: 3 },
  ];
  const flown = sortieOf(sortie('m1', [sent(lead)], { credits: 0, cargo: [{ id, deployed: [], items }] }))!;
  assert.ok(flown);
  assert.equal(fly([flown]).error, undefined);
  const before = board();
  fly([flown]);
  assert.deepEqual(board(), before);
  assert.deepEqual([held(before), held(before, 'grip')], [6, 1]);
  assert.deepEqual([held(before, 'relic'), held(before, 'highGrade'), held(before, 'solar')], [1, 1, 1]);
  const pack = before.storage[id]!;
  assert.equal(pack.items.length, 2);
  const gun = pack.items.find((item) => item.kind === 'weapon')!;
  assert.match(gun.id, /^g/);
  assert.equal(gun.locked, true);
  assert.equal(gun.variant, variant);
  assert.deepEqual(gun.weapon, { ...weapon, id: gun.id, attachments: {} });
  assert.deepEqual(crew().reports[0]!.found, { variant, tier, archetype: weapon.archetype });
  const frag = pack.items.find((item) => item.kind === 'frag')!;
  assert.deepEqual([frag.x, frag.y, frag.count], [1, 2, 2]);
  assert.equal(held(command({ action: 'dismantle', item: frag.id, from: id })), 8);
  const retry = sortie('m2', [sent(lead)], { cargo: [{ id, deployed: [gun.id], items: [{ ...gun, y: 1 }] }] });
  fly([retry]);
  assert.equal(board().storage[id]!.items[0]!.id, gun.id);
  assert.equal(board().storage[id]!.items[0]!.y, 1);
  assert.equal(board().guns.length, 3);
  const lost = sortie('m3', [sent(lead, { status: 'left' })], { cargo: [{ id, deployed: [gun.id], items: [] }] });
  fly([lost]);
  assert.ok(!board().guns.some((item) => item.id === gun.id));
});

test('goods moved at the workshop keep their lock, and locked ones never join those that are not', () => {
  const { open, owner, crew, have, board, id, command } = desk();
  have((crew) => addCargo(crew, 'material', 0, 7));
  command({ action: 'lock', item: crew().goods!.find((one) => one.kind === 'material')!.id, from: vessel });
  have((crew) => addCargo(crew, 'material', 0, 4));
  const stacks = (hold: string) =>
    board().cargo.flatMap((stack) => (stack.hold === hold ? [[stack.cell, stack.count, !!stack.locked]] : []));
  const move = (hold: string, cell: number, to: string, units?: number) => {
    const action = { kind: 'move', from: { hold, cell }, to, ...(units && { units }) } as const;
    const request = orderOf({ desk: 'workshop', order: { ...action, revision: board().revision } });
    runOrder(open, owner, request!, now);
  };
  assert.deepEqual(stacks(vessel), [
    [0, 4, false],
    [1, 7, true],
  ]);
  move(vessel, 1, id, 5);
  assert.deepEqual(
    [stacks(id), stacks(vessel)],
    [
      [[0, 5, true]],
      [
        [0, 4, false],
        [1, 2, true],
      ],
    ],
  );
  move(vessel, 0, id, 1);
  assert.deepEqual(stacks(id), [
    [0, 1, false],
    [1, 5, true],
  ]);
  move(vessel, 1, id);
  move(vessel, 0, id);
  assert.deepEqual(
    [stacks(id), stacks(vessel)],
    [
      [
        [0, 4, false],
        [1, 7, true],
      ],
      [],
    ],
  );
  move(id, 1, vessel);
  assert.deepEqual([stacks(id), stacks(vessel)], [[[0, 4, false]], [[0, 7, true]]]);
});

test('invalid manifests fail closed and no request can supply the value, rarity or count of an item', () => {
  const { crew, id, board } = desk();
  const lead = crew().soldiers[0]!;
  const one = { id: 'field-1', kind: 'frag', count: 1, tier: 0, x: 0, y: 0 };
  const pack = { id, deployed: [], items: [one] };
  const report = sortie('m1', [sent(lead)]);
  for (const change of [
    { id: 's0-0' },
    { items: [one, one] },
    { items: [{ ...one, x: -1 }] },
    { items: [{ ...one, id: 'i1' }] },
    { items: [{ ...one, kind: 'weapon' }] },
    { items: [{ ...one, count: 1.5 }] },
    { items: [{ ...one, locked: 'false' }] },
  ])
    assert.equal(sortieOf({ ...report, cargo: [{ ...pack, ...change }] }), null);
  assert.equal(sortieOf({ ...report, weapon: 4, cargo: [pack] }), null);
  const { revision } = board();
  assert.equal(orderOf({ desk: 'gear', order: { id, revision, cargo: { action: 'grant', ...one } } }), null);
});

test('a mission that began under the older pack limits still pays, and splits what no longer fits', () => {
  const { crew, fly, id, board } = desk();
  const items: CargoSlot[] = [
    { id: 'field-f', kind: 'frag', count: 6, tier: 1, x: 0, y: 0 },
    { id: 'field-r', kind: 'relic', count: 2, tier: 0, x: 1, y: 0 },
    { id: 'field-w', kind: 'wire', count: 7, tier: 0, x: 2, y: 0 },
  ];
  const flown = sortieOf(sortie('m1', [sent(crew().soldiers[0]!)], { cargo: [{ id, deployed: [], items }] }));
  assert.ok(flown, 'the room kept to the limits it was built with');
  fly([flown]);
  assert.deepEqual([held(board(), 'relic'), held(board(), 'wire')], [2, 7]);
  assert.equal(units(board(), 'frag'), 6);
  const grids = Object.values(board().storage);
  assert.ok(grids.every(validGrid) && board().storage[id]!.items.every((item) => item.count <= stackLimit(item)));
});

test('a large legacy armory stays intact, and dismantling one spare allows the next launch', () => {
  const { open, have, board, command, crew: read } = desk();
  have((crew) => {
    // Include worn armor when setting up a save exactly one item over capacity.
    while (reservedGear(crew) <= storageLimit) storeGun(crew, 2, 'Existing gun');
  });
  const grid = board().storage['vessel']!;
  assert.ok(validGrid(grid) && grid.height > 12);
  assert.equal(reservedGear(read()), storageLimit + 1);
  assert.equal(grid.items.length, read().guns.length - 2);
  assert.equal(muster(open, 'Mariner', now)!.crew[0]!.unfit, 'Clear storage');
  command({ action: 'dismantle', item: grid.items[0]!.id, from: 'vessel' });
  assert.equal(muster(open, 'Mariner', now)!.crew[0]!.unfit, null);
});

test('a pack dismantle pays only for the deployed serial, once, even when two desks had it open', () => {
  for (const simultaneous of [true, false]) {
    const { crew, have, id, move, board, command, fly } = desk();
    have((crew) => {
      storeGun(crew, 9, 'Sidearm');
    });
    const item = board().storage['vessel']!.items[0]!;
    move(item.id, 'vessel', id);
    const [count] = salvage(item) as [number];
    const parts = { id: 'field-scrap0-' + item.id, kind: 'material', count, tier: 0, x: 0, y: 0 } as const;
    const pack = { id, deployed: [item.id], items: [parts] };
    const report = sortie('m1', [sent(crew().soldiers[0]!)], { cargo: [pack] });
    assert.equal(sortieOf({ ...report, cargo: [{ ...pack, items: [parts, { ...item, y: 1 }] }] }), null);
    if (simultaneous) command({ action: 'dismantle', from: id, item: item.id });
    fly([sortieOf(report)!]);
    assert.equal(held(board()), count);
    assert.ok(!board().guns.some((gun) => gun.id === item.id));
  }
});

test('four commanders can roll sixteen loose weapons and one crew can bring all four of theirs home', () => {
  const { open, crew, fly } = crewOf(4);
  const team = muster(open, 'Mariner', now)!.crew.map(({ person, gun }, seat) => ({
    person,
    seat,
    faction: gun!.foundry,
  }));
  const all = flightCargo(team, 123, 4);
  assert.equal(all.perSeat, 4);
  assert.equal(all.weapons.length, 16);
  assert.equal(new Set(all.weapons.map(({ id }) => id)).size, 16);
  const own = flightCargo(
    team.map((one) => ({ ...one, seat: 0 })),
    123,
    4,
  );
  assert.deepEqual(own.weapons, all.weapons.slice(0, 4));
  const cargo = team.map(({ person }, i) => ({
    id: person.id,
    deployed: [],
    items: [{ ...own.weapons[i]!, x: 0, y: 0 }],
  }));
  const report = sortie(
    'all-four',
    team.map(({ person }) => sent(person)),
    { cargo },
  );
  assert.equal(sortieOf({ ...report, cargo: [cargo[0], { ...cargo[1], items: cargo[0]!.items }] }), null);
  const verified = sortieOf(report);
  assert.ok(verified);
  assert.equal(fly([verified]).error, undefined);
  const recovered = crew().reports[0]!.recovered;
  assert.deepEqual(
    recovered,
    own.weapons.map(({ variant, tier, weapon }) => ({ variant, tier, archetype: weapon!.archetype })),
  );
  assert.equal(crew().guns.length, 8);
  const back = muster(open, 'Mariner', now)!.crew;
  for (const [i, { pack }] of back.entries()) {
    const item = pack!.items[0]!;
    assert.deepEqual(item.weapon, { ...own.weapons[i]!.weapon, id: item.id, attachments: {} });
  }
});

test('a full armory compacts repeated assignment lines only, keeping every serial, owner and provenance', () => {
  const { crew, have } = crewOf(8);
  const first = 'Assigned to Reinhold Sparrow “Landfall”.';
  const second = 'Assigned to Marion Amber “Tundra”.';
  const found = 'Recovered on Relay.';
  const assignments = [...Array.from({ length: 9 }, () => [first, second]).flat(), found, found];
  const ids: string[] = [];
  have((crew) => {
    while (crew.guns.length < storageLimit) storeGun(crew, 2, found);
    for (const gun of crew.guns) {
      ids.push(gun.id);
      gun.history = [...assignments];
    }
    assert.ok(JSON.stringify(crew).length > 256 * 1024);
  });
  const after = crew();
  assert.ok(JSON.stringify(after).length < 192 * 1024);
  assert.deepEqual(
    after.guns.map((gun) => gun.id),
    ids,
  );
  for (const gun of after.guns) assert.deepEqual(gun.history, [first, second, found, found]);
});

test('a stale roster selection can only send a soldier, their gun and their pack once', () => {
  const { open, crew, have, board, move, id } = desk();
  have((crew) => {
    storeGun(crew, 9, 'Spare');
  });
  const spare = board().storage['vessel']!.items[0]!;
  move(spare.id, 'vessel', id);
  const roster = muster(open, 'Mariner', now)!;
  const [lead, mate] = roster.crew;
  assert.equal(lead!.held, crew().soldiers[0]!.weapon);
  const pads = going(roster, [id, id, mate!.person.id, id]);
  assert.deepEqual(
    pads.map(({ person }) => person.id),
    [id, mate!.person.id],
  );
  assert.deepEqual(
    pads.flatMap(({ pack }) => pack!.items.map(({ id }) => id)),
    [spare.id],
  );
});

test('another desk changing the equipped gun cannot transfer XP or a casualty loss to its replacement', () => {
  for (const status of ['standing', 'left'] as const) {
    const { open, crew, have, board, id, fly } = desk();
    const lead = crew().soldiers[0]!;
    have((crew) => {
      storeGun(crew, 6, 'Replacement');
    });
    const spare = board().storage['vessel']!.items[0]!;
    const cargo = [{ id, equipped: lead.weapon, deployed: [], items: [] }];
    gearDesk(open, 'Mariner', { id, gun: spare.id, revision: board().revision });
    const report = sortieOf(sortie('late', [sent(lead, { status, gun: lead.weapon, shots: 5 })], { cargo }))!;
    assert.equal(fly([report]).error, undefined);
    const after = board();
    assert.equal(after.guns.find((gun) => gun.id === spare.id)!.weapon!.xp, 0);
    const flown = after.guns.find((gun) => gun.id === lead.weapon);
    if (status === 'left') assert.equal(flown, undefined);
    else assert.equal(flown!.weapon!.xp, report.credits + 5);
    assert.equal(crew().mastery['Jovian/0'], report.credits);
    assert.equal(crew().mastery['Jovian/6'], undefined);
  }
});

test('a supply moved aboard in another window is consumed by its deployed serial, leaving new cargo intact', () => {
  for (const remaining of [0, 1]) {
    const { crew, have, board, move, id, fly } = desk();
    have((crew) => {
      crew.itemSerial = 2;
      crew.goods = [
        { id: 'i1', kind: 'frag', tier: 1, count: 2, where: id, x: 0, y: 0 },
        { id: 'i2', kind: 'frag', tier: 0, count: 1, where: 'vessel', x: 1, y: 0 },
      ];
    });
    const item = board().storage[id]!.items[0]!;
    move('i1', id, 'vessel');
    move('i2', 'vessel', id);
    const cargo = [{ id, deployed: ['i1'], items: remaining ? [{ ...item, count: remaining }] : [] }];
    const report = sortieOf(sortie('unload', [sent(crew().soldiers[0]!)], { cargo }))!;
    assert.equal(fly([report]).error, undefined);
    const after = board().storage;
    assert.deepEqual(
      after[id]!.items.map(({ id }) => id),
      ['i2'],
    );
    assert.deepEqual(
      after['vessel']!.items.map(({ id, count }) => [id, count]),
      remaining ? [['i1', 1]] : [],
    );
  }
});

test('a packed gun equipped on another desk is neither cloned after recovery nor retained after loss', () => {
  for (const home of [true, false]) {
    const { open, crew, have, board, move, id, fly } = desk();
    const [lead, other] = crew().soldiers;
    have((crew) => {
      storeGun(crew, 8, 'Spare');
    });
    const spare = board().storage['vessel']!.items[0]!;
    move(spare.id, 'vessel', id);
    gearDesk(open, 'Mariner', { id: other!.id, gun: spare.id, revision: board().revision });
    const cargo = [{ id, equipped: lead!.weapon, deployed: [spare.id], items: home ? [spare] : [] }];
    const report = sortieOf(sortie('return', [sent(lead!)], { cargo }))!;
    assert.equal(fly([report]).error, undefined);
    const grids = board().storage;
    const stored = Object.values(grids).flatMap(({ items }) => items.filter(({ id }) => id === spare.id));
    assert.equal(stored.length, Number(home));
    const inHand = grids['equipped-' + other!.id]!.items;
    assert.equal(inHand.length, 1);
    assert.equal(inHand[0]!.id === spare.id, home);
  }
});

test('a legacy armory cannot recycle a removed serial before another desk settles it', () => {
  const { have, board, command } = desk();
  have((crew) => {
    storeGun(crew, 2, 'Old');
    delete crew.gunSerial;
  });
  const spare = board().storage['vessel']!.items[0]!;
  command({ action: 'dismantle', item: spare.id, from: 'vessel' });
  have((crew) => {
    storeGun(crew, 6, 'New');
  });
  assert.notEqual(board().storage['vessel']!.items[0]!.id, spare.id);
});

test('a report needs every own pack, and equipped guns cannot also be packed or issued twice', () => {
  const { crew } = desk();
  const team = crew().soldiers.map((person) => sent(person, { shots: 0 }));
  const cargo = crew().soldiers.map(({ id, weapon }) => ({ id, equipped: weapon, deployed: [], items: [] }));
  const report = sortie('m1', team, { cargo });
  assert.ok(sortieOf(report));
  const [one, two] = cargo;
  const named = { ...report, team: [{ ...team[0]!, gun: one!.equipped }, team[1]!] };
  const older = { ...one, equipped: undefined };
  assert.deepEqual(sortieOf({ ...named, cargo: [older, two] })?.cargo, cargo);
  assert.equal(sortieOf({ ...named, cargo: [{ ...one, equipped: 'gzz' }, two] }), null);
  assert.equal(sortieOf({ ...named, cargo: [older, { ...two, deployed: [one!.equipped] }] }), null);
  for (const change of [
    [one],
    [one, { ...two, equipped: one!.equipped }],
    [one, { ...two, deployed: [one!.equipped] }],
    [one, { ...two, equipped: 'i1' }],
    [
      one,
      { ...two, deployed: ['i1'], items: [{ id: 'field-scrap0-i1', kind: 'credits', tier: 0, count: 3, x: 0, y: 0 }] },
    ],
  ])
    assert.equal(sortieOf({ ...report, cargo: change }), null);
});

test('the pack of a carried casualty who dies of wounds is stowed in the hold once, including locked items', () => {
  const { crew, have, board, id, fly } = desk();
  const [lead, mate] = crew().soldiers;
  const carried = sent(lead!, { status: 'carried' });
  const mission = Array.from({ length: 200 }, (_none, index) => 'rescue-' + index).find(
    (key) => diagnose(carried, [], key, 0).outcome === 'dead',
  );
  assert.ok(mission);
  const gun = rollFind(crew(), 'field-w0', 1);
  const cargo = [
    {
      id,
      equipped: lead!.weapon,
      deployed: [],
      items: [
        { kind: 'weapon' as const, id: 'field-w0', x: 0, y: 0, count: 1, locked: true, ...gun },
        { kind: 'frag' as const, id: 'field-f', x: 0, y: 2, count: 2, locked: true, tier: 1 },
      ],
    },
    { id: mate!.id, equipped: mate!.weapon, deployed: [], items: [] },
  ];
  const report = sortieOf(sortie(mission, [carried, sent(mate!)], { cargo }));
  assert.ok(report);
  assert.equal(fly([report]).error, undefined);
  assert.equal(crew().memorial[0]!.id, id);
  assert.equal(crew().goods!.find((one) => one.kind === 'frag')!.where, 'vessel');
  assert.equal(crew().guns.find((gun) => gun.locked)!.stowed!.where, 'vessel');
  const locked = () => board().storage['vessel']!.items.filter((slot) => slot.locked);
  const recovered = locked();
  assert.equal(recovered.length, 2);
  have((crew) => {
    storeGun(crew, 4, 'Next purchase');
  });
  assert.deepEqual(locked(), recovered);
});

test('old oversized pack stock comes aboard intact, then splits and tops up through both desks', () => {
  const { crew, kept, id, move, board } = desk();
  const legacy = crew();
  legacy.itemSerial = 1;
  legacy.goods = [{ id: 'i1', kind: 'highGrade', count: 13, tier: 0, where: id, x: 0, y: 0 }];
  kept.set(crewKeys('Mariner').primary, JSON.stringify(legacy));
  assert.equal(board().storage[id]!.items.length, 0);
  assert.equal(board().storage['vessel']!.items[0]!.count, 13);
  const moved = move('i1', 'vessel', id);
  assert.equal(moved.storage['vessel']!.items[0]!.count, 10);
  assert.deepEqual(
    moved.storage[id]!.items.map(({ id, count }) => [id, count]),
    [['i2', 3]],
  );
  const file = crew();
  transfer(file, { hold: 'vessel', cell: 0 }, id, 4);
  transfer(file, { hold: 'vessel', cell: 0 }, id, 2);
  const grid = storageOf(file)[id]!;
  assert.deepEqual(
    grid.items.map(({ count }) => count),
    [3, 3, 3],
  );
  assert.ok(validGrid(grid));
  transfer(file, { hold: id, cell: 0 }, 'vessel');
  assert.equal(storageOf(file)['vessel']!.items[0]!.count, 13);
  assert.deepEqual(storageOf(file)[id]!.items, []);
  file.goods![0]!.count = 500;
  const before = structuredClone(file);
  assert.throws(() => transfer(file, { hold: 'vessel', cell: 0 }, id), /Make room/);
  assert.deepEqual(file, before);
});

test('topping up a deployed serial only banks the new units and never loses the deployed ones', () => {
  const { crew, have, fly, board, id } = desk();
  have((crew) => {
    crew.itemSerial = 1;
    crew.goods = [{ id: 'i1', kind: 'material', tier: 0, count: 7, where: id, x: 0, y: 0 }];
  });
  const original = board().storage[id]!.items[0]!;
  const item = { ...original, count: 10, found: 3 };
  const report = (changed: CargoSlot) =>
    sortieOf(sortie('stack', [sent(crew().soldiers[0]!)], { cargo: [{ id, deployed: ['i1'], items: [changed] }] }));
  for (const change of [
    { found: 0 },
    { found: 10 },
    { found: 1.5 },
    { count: 11 },
    { kind: 'frag' as const },
    { id: 'field-x' },
  ]) {
    assert.equal(report({ ...item, ...change }), null);
  }
  const paid = report(item)!;
  assert.equal(fly([paid]).error, undefined);
  assert.equal(fly([paid]).error, undefined);
  assert.equal(held(board()), 10);
  assert.equal(board().storage[id]!.items[0]!.count, 7);
  assert.equal(board().storage['vessel']!.items[0]!.count, 3);
});

test('the workshop moves mixed locks without changing how much stock is protected', () => {
  const { crew, id } = desk();
  const file = crew();
  file.itemSerial = 4;
  file.goods = [
    { id: 'i1', kind: 'material', tier: 0, count: 6, where: 'vessel', x: 0, y: 0, locked: true },
    { id: 'i2', kind: 'material', tier: 0, count: 8, where: 'vessel', x: 1, y: 0 },
    { id: 'i3', kind: 'material', tier: 0, count: 8, where: id, x: 0, y: 0, locked: true },
    { id: 'i4', kind: 'material', tier: 0, count: 5, where: id, x: 1, y: 0 },
  ];
  // The workshop shows the locked apart, after the rest.
  transfer(file, { hold: 'vessel', cell: 1 }, id);
  transfer(file, { hold: 'vessel', cell: 0 }, id);
  const counts = (hold: string, locked: boolean) =>
    storageOf(file)
      [hold]!.items.filter((item) => !!item.locked === locked)
      .map((item) => item.count);
  assert.deepEqual(counts(id, true), [10, 4]);
  assert.deepEqual(counts(id, false), [10, 3]);
  transfer(file, { hold: id, cell: 1 }, 'vessel');
  transfer(file, { hold: id, cell: 0 }, 'vessel');
  assert.deepEqual(counts('vessel', true), [14]);
  assert.deepEqual(counts('vessel', false), [13]);
});

test('an extraction keeps a top-up at a second desk as well as the new units carried out', () => {
  const { crew, have, move, fly, id, board } = desk();
  have((file) => {
    file.itemSerial = 2;
    file.goods = [
      { id: 'i1', kind: 'material', tier: 0, count: 7, where: id, x: 0, y: 0 },
      { id: 'i2', kind: 'material', tier: 0, count: 3, where: 'vessel', x: 0, y: 0 },
    ];
  });
  const item = { ...board().storage[id]!.items[0]!, count: 10, found: 3 };
  const cargo = [{ id, deployed: ['i1'], items: [item] }];
  const report = sortieOf(sortie('return', [sent(crew().soldiers[0]!)], { cargo }))!;
  move('i2', 'vessel', id);
  assert.equal(fly([report]).error, undefined);
  assert.equal(fly([report]).error, undefined);
  assert.equal(held(board()), 13);
  assert.equal(board().storage[id]!.items[0]!.count, 10);
  assert.equal(board().storage['vessel']!.items[0]!.count, 3);
});

test('recovery opens another stack for excess and keeps locked finds separate', () => {
  const { crew, have, fly, id, board, open } = desk();
  have((file) => {
    file.itemSerial = 1;
    file.goods = [{ id: 'i1', kind: 'material', tier: 0, count: STACK_MOST - 1, where: 'vessel', x: 0, y: 0 }];
  });
  const items = [
    { id: 'field-1', kind: 'material', tier: 0, count: 3, x: 0, y: 0 },
    { id: 'field-2', kind: 'material', tier: 0, count: 5, x: 1, y: 0, locked: true },
  ] as const;
  const cargo = [{ id, deployed: [], items }];
  const report = sortieOf(sortie('overflow', [sent(crew().soldiers[0]!)], { cargo }))!;
  assert.equal(fly([report]).error, undefined);
  assert.equal(fly([report]).error, undefined);
  assert.deepEqual(crew().reports[0]!.loot, [{ item: 'material', tier: 0, count: 8 }]);
  const hold = board().storage['vessel']!;
  assert.ok(validGrid(hold));
  assert.deepEqual(
    hold.items.map(({ count, locked }) => [count, !!locked]),
    [
      [STACK_MOST, false],
      [2, false],
      [5, true],
    ],
  );
  // Both desks reload the committed roster. The market counts all of it, the workshop what is not locked.
  const factions = { Jovian: { points: 15, opened: 0 } };
  const market = { version: 1, patches: 0, outfits: [], glyphs: [], weapons: [], lastPurchase: 0, factions } as const;
  have((file) => Object.assign(file, { market }));
  const shop = () => marketDesk(open, 'Mariner', 'Jovian', now);
  const marketCount = () => shop().items.find(({ item }) => item.kind === 'material' && item.id === 'material')!.held;
  assert.equal(marketCount(), STACK_MOST + 7);
  const source = board().cargo.find(({ hold, item }) => hold === 'vessel' && item === 'material')!;
  assert.equal(source.count, STACK_MOST + 2);
  workshopDesk(open, 'Mariner', { kind: 'move', from: source, to: id, units: 2, revision: board().revision });
  assert.equal(marketCount(), STACK_MOST + 5);
  assert.equal(held(board()), STACK_MOST + 7);
  marketDesk(open, 'Mariner', 'Jovian', now, { key: 'exchange/highGrade', revision: shop().revision });
  assert.equal(marketCount(), STACK_MOST);
  assert.equal(held(board()), STACK_MOST + 2);
  assert.equal(held(board(), 'highGrade'), 1);
});

test('a dropped material serial loses its launch quantity once and older records retain their original rules', () => {
  for (const launched of [undefined, 7, 10]) {
    const { crew, have, fly, id, board } = desk();
    have((file) => {
      file.itemSerial = 1;
      file.goods = [{ id: 'i1', kind: 'material', tier: 0, count: 10, where: id, x: 0, y: 0, locked: true }];
    });
    const went = { id: 'i1', kind: 'material', tier: 0, count: launched ?? 1 } as const;
    const pack = { id, deployed: ['i1'], items: [], ...(launched && { down: [went] }) };
    const report = sortie('dropped', [sent(crew().soldiers[0]!)], { cargo: [pack] });
    for (const down of [null, {}, [{ ...went, count: -1 }], [{ ...went, count: 0 }], [{ ...went, count: 2.5 }]])
      assert.equal(sortieOf({ ...report, cargo: [{ ...pack, down }] }), null);
    assert.equal(sortieOf({ ...report, cargo: [{ ...pack, down: [{ ...went, id: 'i2' }] }] }), null);
    const verified = sortieOf(report)!;
    assert.equal(fly([verified]).error, undefined);
    assert.equal(held(board()), launched === 7 ? 3 : 0);
    assert.equal(crew().reports[0]!.loot, undefined);
    if (launched === 7) {
      const remainder = board().storage['vessel']!.items[0]!;
      assert.equal(remainder.locked, true);
      assert.notEqual(remainder.id, 'i1');
      assert.equal(fly([{ ...verified, id: 'another' }]).error, undefined);
      assert.equal(held(board()), 3);
    }
  }
});

test('one extracted stack settles its old and new units exactly once, even across different grades and locks', () => {
  for (const kind of ['grip', 'coil', 'glacier', 'medkit', 'inferno', 'vortex', 'frag', 'repairTool'] as const) {
    const { crew, have, board, id, fly } = desk();
    const tier = kind === 'medkit' || kind === 'grip' ? 2 : 0;
    const original = { id: 'i1', kind, tier, where: id, x: 0, y: 0, count: 1 };
    have((roster) => {
      roster.itemSerial = 1;
      roster.goods = [original];
    });
    const lead = crew().soldiers[0]!;
    const item = { ...original, count: 3, found: 2, locked: true };
    const report = sortie('topped', [sent(lead)], {
      credits: 0,
      cargo: [{ id, down: [original], deployed: ['i1'], items: [item] }],
    });
    const paid = sortieOf(report);
    if (kind === 'grip' || kind === 'glacier' || kind === 'repairTool') {
      // Only a room from before these stopped stacking tops one up. Each unit still comes home once.
      assert.ok(paid, kind);
      fly([paid]);
      assert.equal(fly([paid]).error, undefined);
      const grids = Object.values(board().storage);
      assert.equal(units(board(), kind), 3, kind);
      assert.ok(grids.every(validGrid) && board().storage[id]!.items.every((item) => item.count === 1));
      continue;
    }
    assert.ok(paid, kind);
    assert.equal(sortieOf({ ...report, cargo: [{ ...report.cargo![0]!, down: [{ ...original, tier: 1 }] }] }), null);
    assert.equal(fly([paid]).error, undefined);
    const after = board().storage;
    const supply = ['frag', 'medkit', 'inferno', 'vortex', 'repairTool'].includes(kind);
    assert.deepEqual(
      after[id]!.items.map((i) => [i.id, i.count, i.locked]),
      [['i1', supply ? 3 : 1, true]],
      kind,
    );
    assert.deepEqual(
      after[vessel]!.items.map((i) => [i.kind, i.count, i.tier, i.locked]),
      supply ? [] : [[kind, 2, tier, true]],
    );
    assert.equal(fly([paid]).error, undefined);
    assert.deepEqual(board().storage, after);
    assert.ok(!board().storage[id]!.items.some((i) => i.found));
  }
});

test('old unmerged finds, a new field pickup and a vessel transfer all respect the three patch cap', () => {
  const { crew, board, id, fly, move } = desk();
  const patch = { kind: 'medkit', tier: 1, x: 0, y: 0, count: 2 } as const;
  const items = [
    { ...patch, id: 'field-p1' },
    { ...patch, id: 'field-p2', y: 1 },
    { ...patch, id: 'field-p3', y: 2, locked: true },
  ];
  const report = sortieOf(sortie('legacy', [sent(crew().soldiers[0]!)], { cargo: [{ id, deployed: [], items }] }))!;
  assert.equal(fly([report]).error, undefined);
  const packed = board().storage[id]!.items;
  assert.deepEqual(
    packed.map((i) => [i.count, !!i.locked]),
    [
      [3, false],
      [1, false],
      [2, true],
    ],
  );
  for (const entry of packed.slice(0, 2)) move(entry.id, id, vessel);
  const stored = board().storage[vessel]!.items;
  assert.deepEqual(
    stored.map((i) => i.count),
    [4],
  );
  move(stored[0]!.id, vessel, id);
  assert.deepEqual(
    board().storage[vessel]!.items.map((i) => i.count),
    [1],
  );
  assert.deepEqual(
    board().storage[id]!.items.map((i) => i.count),
    [2, 3],
  );
});

test('currency reports accept four billion of each currency without stowing or duplicating the wallet', () => {
  const { crew, board, id, fly } = desk();
  const items = (['credits', 'alloy', 'shards'] as const).map((kind, y) => ({
    id: 'field-' + kind,
    kind,
    tier: 0,
    x: 0,
    y,
    count: 4_000_000_000,
  }));
  const report = sortie('rich', [sent(crew().soldiers[0]!)], { credits: 0, cargo: [{ id, deployed: [], items }] });
  const paid = sortieOf(report);
  assert.ok(paid);
  assert.equal(sortieOf({ ...report, cargo: [{ id, deployed: [], items: [{ ...items[0]!, count: 2 ** 32 }] }] }), null);
  assert.equal(fly([paid]).error, undefined);
  assert.equal(board().storage[id]!.items.length + board().storage[vessel]!.items.length, 0);
});

test('all nine Medpatches from a legacy pack survive import and can deploy in legal stacks', () => {
  const { crew, kept, id, move, board } = desk();
  const legacy = crew();
  legacy.itemSerial = 1;
  legacy.goods = [{ id: 'i1', kind: 'medkit', count: 9, tier: 0, where: id, x: 0, y: 0, locked: true }];
  kept.set(crewKeys('Mariner').primary, JSON.stringify(legacy));
  const stock = board().storage['vessel']!.items.find((i) => i.id === 'i1');
  assert.equal(stock?.count, 9);
  assert.equal(stock?.locked, true);
  assert.equal(board().storage[id]!.items.length, 0);
  for (const y of [0, 1, 2]) move('i1', 'vessel', id, 0, y);
  const home = board().storage;
  assert.ok(!home['vessel']!.items.some((i) => i.id === 'i1'));
  const pack = home[id]!;
  assert.equal(pack.items.length, 3);
  assert.ok(pack.items.every((i) => i.kind === 'medkit' && i.count === 3 && i.locked));
  assert.ok(validGrid(pack));
});
