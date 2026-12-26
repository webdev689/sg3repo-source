import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CargoOrder, type CargoSlot, salvage, validGrid } from '../cargo.ts';
import { packSize, rankCost, storageLimit } from './cargo.ts';
import { crewOf, now, sent, sortie } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { flightCargo } from './flightCargo.ts';
import { gearDesk } from './gearDesk.ts';
import { diagnose } from './medical.ts';
import { going, muster } from './muster.ts';
import { storeGun } from './recruitRoster.ts';
import { sortieOf } from './sortie.ts';
import { rollFind } from './weaponFind.ts';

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
    return board().cargo;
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
  const { cargo, revision } = board();
  const [side, rifle] = cargo.grids['vessel']!.items;
  const moved = move(side!.id, 'vessel', id, 0, 0, true);
  assert.equal(moved.grids[id]!.items[0]!.turned, true);
  assert.deepEqual(muster(open, 'Mariner', now)!.crew[0]!.pack, moved.grids[id]);
  assert.throws(() => move(rifle!.id, 'vessel', id), /room/);
  assert.throws(() => move(rifle!.id, 'vessel', id, 6, 0), /room/);
  assert.throws(() => move(rifle!.id, 'vessel', board().crew[1]!.id), /room/);
  assert.throws(() => command({ action: 'lock', from: 'vessel', item: side!.id }, revision), /changed/);
  assert.deepEqual(board().cargo, moved, 'a rejected command never mutates either side');
  const protectedGun = { from: id, item: side!.id };
  command({ action: 'lock', ...protectedGun });
  assert.throws(() => command({ action: 'dismantle', ...protectedGun }), /Unlock/);
  const equipped = gearDesk(open, 'Mariner', { revision: board().revision, id, gun: side!.id })!;
  const from = 'equipped-' + id;
  assert.equal(equipped.cargo.grids[from]!.items[0]!.locked, true);
  assert.equal(equipped.cargo.grids[id]!.items[0]!.id, cargo.grids[from]!.items[0]!.id);
  command({ action: 'lock', from, item: side!.id });
  assert.throws(() => command({ action: 'dismantle', from, item: side!.id }), /unequip/);
  assert.throws(() => move(side!.id, from, 'vessel'), /room/);
  const scrapped = command({ action: 'dismantle', from: 'vessel', item: rifle!.id });
  assert.equal(scrapped.parts, salvage(rifle!));
  assert.equal(
    board().guns.some((gun) => gun.id === rifle!.id),
    false,
  );
  assert.throws(() => command({ action: 'dismantle', from: 'vessel', item: rifle!.id }), /no longer/);
  assert.equal(board().cargo.parts, scrapped.parts);
});

test('XP alone never wakes perks. Each paid rank carries the surplus through the last rank and into actual field perks', () => {
  const { id, open, have, crew, board, fly, command } = desk();
  const lead = crew().soldiers[0]!;
  have((crew) => {
    Object.assign(crew.guns[0]!, { rarity: 4, perks: ['Momentum', 'Deadeye', 'Field Medic', 'Scavenger'] });
  });
  const rank = () => command({ action: 'rank', item: lead.weapon, from: 'equipped-' + id });
  assert.throws(rank, /1000 more XP/);
  fly([sortie('m1', [sent(lead)], { credits: 21000 })]);
  assert.throws(rank, /more parts/);
  const cost = Array.from({ length: 19 }, (_none, index) => rankCost(index + 1)).reduce((sum, one) => sum + one, 0);
  have((crew) => {
    crew.salvage = cost;
  });
  let left = cost;
  for (let level = 1; level <= 20; level++) {
    const weapon = board().cargo.grids['equipped-' + id]!.items[0]!.weapon!;
    assert.equal(weapon.level, level);
    assert.equal(weapon.xp + (weapon.banked ?? 0), (20 - level) * 1000);
    const perks = weapon.perks.slice(0, Math.floor(level / 5)).map((perk) => perk.name);
    assert.deepEqual(muster(open, 'Mariner', now)!.crew[0]!.gun!.perks ?? [], perks);
    if (level < 20) assert.equal(rank().parts, (left -= rankCost(level)));
  }
  assert.equal(left, 0);
  assert.throws(rank, /maximum/);
});

test('field rolls, positions and locks survive extraction exactly once. Funds never remain as cargo', () => {
  const { crew, fly, id, board, command } = desk();
  const lead = crew().soldiers[0]!;
  const { tier, variant, weapon } = rollFind(crew(), 'field-w0', 4);
  const items: CargoSlot[] = [
    { id: 'field-w0', kind: 'weapon', tier, variant, weapon, count: 1, locked: true, x: 0, y: 0 },
    { id: 'field-f', kind: 'frag', count: 2, tier: 1, x: 1, y: 2 },
    { id: 'field-p', kind: 'parts', count: 6, tier: 0, x: 2, y: 2 },
    { id: 'field-c', kind: 'credits', count: 15, tier: 0, x: 0, y: 2 },
    { id: 'field-a', kind: 'alloy', count: 2, tier: 0, x: 3, y: 2 },
    { id: 'field-s', kind: 'shards', count: 10, tier: 0, x: 0, y: 3 },
  ];
  const flown = sortieOf(sortie('m1', [sent(lead)], { credits: 0, cargo: [{ id, deployed: [], items }] }))!;
  assert.ok(flown);
  assert.equal(fly([flown]).error, undefined);
  const before = board().cargo;
  fly([flown]);
  assert.deepEqual(board().cargo, before);
  assert.equal(before.parts, 6);
  const pack = before.grids[id]!;
  assert.equal(pack.items.length, 2);
  const gun = pack.items.find((item) => item.kind === 'weapon')!;
  assert.match(gun.id, /^g/);
  assert.equal(gun.locked, true);
  assert.equal(gun.variant, variant);
  assert.deepEqual(gun.weapon, { ...weapon, id: gun.id });
  assert.deepEqual(crew().reports[0]!.found, { variant, tier });
  const frag = pack.items.find((item) => item.kind === 'frag')!;
  assert.deepEqual([frag.x, frag.y, frag.count], [1, 2, 2]);
  assert.equal(command({ action: 'dismantle', item: frag.id, from: id }).parts, 8);
  const retry = sortie('m2', [sent(lead)], { cargo: [{ id, deployed: [gun.id], items: [{ ...gun, y: 1 }] }] });
  fly([retry]);
  assert.equal(board().cargo.grids[id]!.items[0]!.id, gun.id);
  assert.equal(board().cargo.grids[id]!.items[0]!.y, 1);
  assert.equal(board().guns.length, 3);
  const lost = sortie('m3', [sent(lead, { status: 'left' })], { cargo: [{ id, deployed: [gun.id], items: [] }] });
  fly([lost]);
  assert.ok(!board().guns.some((item) => item.id === gun.id));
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

test('a large legacy armory stays intact, and dismantling one spare allows the next launch', () => {
  const { open, have, board, command } = desk();
  have((crew) => {
    while (crew.guns.length <= storageLimit) storeGun(crew, 2, 'Existing gun');
  });
  const grid = board().cargo.grids['vessel']!;
  assert.ok(validGrid(grid) && grid.height > 12);
  assert.equal(grid.items.length, storageLimit - 1);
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
    const item = board().cargo.grids['vessel']!.items[0]!;
    move(item.id, 'vessel', id);
    const parts = { id: 'field-scrap-' + item.id, kind: 'parts', count: salvage(item), tier: 0, x: 0, y: 0 } as const;
    const pack = { id, deployed: [item.id], items: [parts] };
    const report = sortie('m1', [sent(crew().soldiers[0]!)], { cargo: [pack] });
    assert.equal(sortieOf({ ...report, cargo: [{ ...pack, items: [parts, { ...item, y: 1 }] }] }), null);
    if (simultaneous) command({ action: 'dismantle', from: id, item: item.id });
    fly([sortieOf(report)!]);
    assert.equal(board().cargo.parts, parts.count);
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
    own.weapons.map(({ variant, tier }) => ({ variant, tier })),
  );
  assert.equal(crew().guns.length, 8);
  const back = muster(open, 'Mariner', now)!.crew;
  for (const [i, { pack }] of back.entries()) {
    const item = pack!.items[0]!;
    assert.deepEqual(item.weapon, { ...own.weapons[i]!.weapon, id: item.id });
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
  const spare = board().cargo.grids['vessel']!.items[0]!;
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
    const spare = board().cargo.grids['vessel']!.items[0]!;
    const cargo = [{ id, equipped: lead.weapon, deployed: [], items: [] }];
    gearDesk(open, 'Mariner', { id, gun: spare.id, revision: board().revision });
    const report = sortieOf(sortie('late', [sent(lead, { status })], { cargo }))!;
    assert.equal(fly([report]).error, undefined);
    const after = board();
    assert.equal(after.guns.find((gun) => gun.id === spare.id)!.weapon!.xp, 0);
    const flown = after.guns.find((gun) => gun.id === lead.weapon);
    if (status === 'left') assert.equal(flown, undefined);
    else assert.equal(flown!.weapon!.xp, report.credits);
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
    const item = board().cargo.grids[id]!.items[0]!;
    move('i1', id, 'vessel');
    move('i2', 'vessel', id);
    const cargo = [{ id, deployed: ['i1'], items: remaining ? [{ ...item, count: remaining }] : [] }];
    const report = sortieOf(sortie('unload', [sent(crew().soldiers[0]!)], { cargo }))!;
    assert.equal(fly([report]).error, undefined);
    const after = board().cargo.grids;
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
    const spare = board().cargo.grids['vessel']!.items[0]!;
    move(spare.id, 'vessel', id);
    gearDesk(open, 'Mariner', { id: other!.id, gun: spare.id, revision: board().revision });
    const cargo = [{ id, equipped: lead!.weapon, deployed: [spare.id], items: home ? [spare] : [] }];
    const report = sortieOf(sortie('return', [sent(lead!)], { cargo }))!;
    assert.equal(fly([report]).error, undefined);
    const grids = board().cargo.grids;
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
  const spare = board().cargo.grids['vessel']!.items[0]!;
  command({ action: 'dismantle', item: spare.id, from: 'vessel' });
  have((crew) => {
    storeGun(crew, 6, 'New');
  });
  assert.notEqual(board().cargo.grids['vessel']!.items[0]!.id, spare.id);
});

test('a report needs every own pack, and equipped guns cannot also be packed or issued twice', () => {
  const { crew } = desk();
  const team = crew().soldiers.map((person) => sent(person));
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
      { ...two, deployed: ['i1'], items: [{ id: 'field-scrap-i1', kind: 'credits', tier: 0, count: 3, x: 0, y: 0 }] },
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
  assert.equal(crew().goods![0]!.where, 'vessel');
  assert.equal(crew().guns.find((gun) => gun.locked)!.stowed!.where, 'vessel');
  const locked = () => board().cargo.grids['vessel']!.items.filter((slot) => slot.locked);
  const recovered = locked();
  assert.equal(recovered.length, 2);
  have((crew) => {
    storeGun(crew, 4, 'Next purchase');
  });
  assert.deepEqual(locked(), recovered);
});
