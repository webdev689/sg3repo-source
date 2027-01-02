import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axisTuning, charterCost, destinations, frigateCost, stock, upgradeCost, validPlacement } from './catalog.ts';
import { advance, fitCrew } from './pilots.ts';
import { act, createRegistry, erase, register, report, view, type Registry } from './registry.ts';

const sigil = { base: 0, tint: 1, mark: 2 };
function add(state: Registry, id: string, computer = false, credits = 20000) {
  return register(state, { id, name: id, ai: computer, foundry: 'Crimson', credits });
}
function charter(state: Registry, id: string, tag: string, computer = false) {
  const member = add(state, id, computer);
  assert.equal(act(state, id, { type: 'apply' }), charterCost);
  act(state, id, { type: 'found', tag, name: tag + ' Watch', sigil });
  return member;
}
function join(state: Registry, id: string, tag: string, computer = false) {
  const member = add(state, id, computer);
  act(state, id, { type: 'request', tag });
  act(state, state.unions[tag]!.leader, { type: 'admit', id });
  return member;
}
function refused(state: Registry, id: string, action: unknown) {
  const before = JSON.stringify(state);
  assert.throws(() => act(state, id, action));
  assert.equal(JSON.stringify(state), before);
}
function board(state: Registry, id: string) {
  act(state, id, { type: 'pledge', credits: frigateCost });
  act(state, id, { type: 'frigate' });
  act(state, id, { type: 'board' });
}
function fight(state: Registry, key: string, members: string[], won = true, rescues = 0) {
  return report(state, { key, members, planet: 'raum', won, hard: true, rescues });
}
test('untrusted actions cannot mint a charter, take an identity or submit a mission', () => {
  const state = createRegistry(0),
    leader = charter(state, 'Ada', 'LUNA');
  const other = add(state, 'Beck');
  for (const action of [
    null,
    {},
    [],
    { type: 'apply', credits: 0 },
    { type: 'report', writs: 4000 },
    { type: '__proto__' },
  ])
    refused(state, leader.id, action);
  refused(state, other.id, { type: 'found', tag: 'LUNA', name: 'The Watch', sigil });
  act(state, other.id, { type: 'apply' });
  for (const [tag, name, crest] of [
    ['lUnA', 'Elsewhere', sigil],
    ['DARK', 'luna-watch', sigil],
    ['T3ST', 'Fresh', sigil],
    ['DARK', 'Fresh', { ...sigil, tint: 34 }],
    ['DARK', 'Fresh', null],
    ['DARK', 'x', sigil],
  ]) {
    refused(state, other.id, { type: 'found', tag, name, sigil: crest });
  }
  assert.equal(other.credits, 20000 - charterCost);
  assert.ok(other.approved);
  const poor = add(state, 'Cora', false, 499);
  refused(state, poor.id, { type: 'apply' });
  assert.throws(() => add(state, 'constructor'));
  assert.throws(() => add(state, '__proto__'));
  refused(state, other.id, { type: 'accept', tag: 'constructor' });
  assert.deepEqual(Object.keys(state.unions), ['LUNA']);
});
test('each member earns personal daily Writs once, XP is shared, and receipts are replay-safe', () => {
  const state = createRegistry(0);
  const leader = charter(state, 'Ada', 'LUNA'),
    mate = join(state, 'Beck', 'LUNA'),
    outside = add(state, 'Other');
  const house = state.unions['LUNA']!;
  assert.equal(fight(state, 'first', ['Ada']), true);
  assert.equal(fight(state, 'first', ['Ada']), false);
  assert.equal(leader.writs, 9);
  assert.equal(mate.writs, 0);
  assert.equal(house.xp, 27);
  assert.throws(() => fight(state, 'repeat', ['Ada', 'Ada']));
  assert.throws(() => fight(state, 'missing', ['Ada', 'nobody']));
  fight(state, 'second', ['Ada', 'Beck', 'Other'], true, 1);
  fight(state, 'third', ['Ada', 'Beck']);
  fight(state, 'last', ['Ada', 'Beck']);
  assert.equal(leader.writs, 24);
  assert.equal(mate.writs, 24);
  assert.equal(outside.writs, 0);
  assert.equal(house.xp, 2 * 70 + 3 * 35);
  act(state, 'Ada', { type: 'purchase', item: 'insignia' });
  act(state, 'Ada', { type: 'equip', item: 'insignia' });
  assert.equal(leader.writs, 0);
  assert.equal(mate.writs, 24);
  act(state, 'Beck', { type: 'leave' });
  act(state, 'Beck', { type: 'request', tag: 'LUNA' });
  act(state, 'Ada', { type: 'admit', id: 'Beck' });
  fight(state, 'fourth', ['Beck']);
  assert.equal(mate.writs, 24);
  advance(state, 1);
  fight(state, 'fifth', ['Beck']);
  assert.equal(mate.writs, 33);
  advance(state, 1);
  fight(state, 'sixth', ['Beck']);
  assert.equal(mate.writs, 33);
});
test('ordinary and AI members have equal role gates, depleted wallets reject refits', () => {
  for (const computer of [true, false]) {
    const state = createRegistry(3);
    const leader = charter(state, 'Ada', 'LUNA', computer),
      mate = join(state, 'Beck', 'LUNA', !computer);
    const ship = state.unions['LUNA']!;
    for (const credits of [-1, 0, 0.5, NaN, Infinity, '20', frigateCost + 1]) {
      refused(state, mate.id, { type: 'pledge', credits });
    }
    assert.equal(act(state, mate.id, { type: 'pledge', credits: 5000 }), 5000);
    refused(state, leader.id, { type: 'frigate' });
    act(state, leader.id, { type: 'pledge', credits: 1000 });
    refused(state, mate.id, { type: 'frigate' });
    act(state, leader.id, { type: 'promote', id: mate.id });
    act(state, mate.id, { type: 'frigate' });
    assert.equal(ship.fund, 0);
    assert.equal(ship.ship?.foundry, 'Crimson');
    for (const level of [1, 2]) {
      act(state, leader.id, { type: 'pledge', credits: upgradeCost(level) });
      act(state, mate.id, { type: 'upgrade' });
    }
    assert.equal(ship.ship?.level, 3);
    refused(state, mate.id, { type: 'upgrade' });
    refused(state, mate.id, { type: 'pledge', credits: 1 });
    refused(state, mate.id, { type: 'transfer', id: leader.id });
    refused(state, mate.id, { type: 'remove', id: leader.id });
    const assets = JSON.stringify(ship.ship);
    act(state, leader.id, { type: 'transfer', id: mate.id });
    assert.equal(ship.leader, mate.id);
    assert.equal(JSON.stringify(ship.ship), assets);
  }
});
test('one prop remains one asset through free moves, undo, departure, succession and retirement', () => {
  const state = createRegistry(1),
    leader = charter(state, 'Ada', 'LUNA'),
    mate = join(state, 'Beck', 'LUNA');
  board(state, 'Ada');
  act(state, 'Beck', { type: 'board' });
  fight(state, 'one', ['Beck']);
  act(state, 'Beck', { type: 'purchase', item: 'sofa' });
  act(state, 'Beck', { type: 'donate', kind: 'sofa' });
  const house = state.unions['LUNA']!,
    ship = house.ship!;
  const place = { type: 'place', kind: 'sofa', x: 2, z: -3, turn: 1 } as const;
  for (const [x, z, turn] of [
    [0, 1, 0],
    [1, 0, 0],
    [1, 5, 0],
    [1, -5, 0],
    [7, 1, 0],
    [1.4, 2, 0],
    [1, 1, 4],
  ])
    refused(state, 'Beck', { ...place, x, z, turn });
  act(state, 'Beck', place);
  refused(state, 'Beck', place);
  assert.ok(!validPlacement(ship, 2, -3, 1));
  const id = ship.props[0]!.id;
  act(state, 'Beck', { type: 'move', id, x: -5, z: -4, turn: 3 });
  act(state, 'Ada', { type: 'store', id });
  refused(state, 'Beck', { type: 'undo' });
  act(state, 'Ada', { type: 'undo' });
  act(state, 'Beck', { type: 'undo' });
  assert.equal(ship.props[0]!.x, 2);
  assert.equal(house.stock.sofa, 0);
  assert.equal(mate.writs, 1);
  assert.equal(leader.writs, 0);
  act(state, 'Beck', { type: 'leave' });
  assert.equal(ship.props.length, 1);
  erase(state, mate.id);
  assert.equal(ship.props[0]!.by, 'retired');
  const successor = join(state, 'Cora', 'LUNA');
  successor.seen = 29;
  advance(state, 31);
  assert.equal(house.leader, successor.id);
  assert.equal(ship.props.length, 1);
  erase(state, successor.id);
  assert.equal(house.leader, leader.id);
  assert.equal(house.ship, ship);
  erase(state, leader.id);
  assert.equal(Object.keys(state.unions).length, 0);
});
test('allied visits, jumps and exits match the orbit manifest and revoke immediately on rivalry', () => {
  const state = createRegistry(4);
  charter(state, 'Ada', 'LUNA');
  charter(state, 'Beck', 'DUSK');
  board(state, 'Ada');
  board(state, 'Beck');
  act(state, 'Ada', { type: 'ally', tag: 'DUSK' });
  refused(state, 'Ada', { type: 'visit', tag: 'DUSK' });
  act(state, 'Beck', { type: 'ally', tag: 'LUNA' });
  act(state, 'Ada', { type: 'visit', tag: 'DUSK' });
  const planet = destinations.find((key) => key !== 'raum')!;
  act(state, 'Beck', { type: 'jump', planet });
  const projected = view(state, 'Ada');
  assert.equal(projected.visiting?.planet, planet);
  assert.deepEqual(projected.visiting?.log, []);
  const flight = projected.formations.find((row) => row.tag === 'DUSK')!;
  assert.deepEqual(
    flight.aboard.map((person) => person.id),
    ['Ada', 'Beck'],
  );
  assert.ok(!('credits' in flight.aboard[1]!));
  assert.ok(!('invites' in projected.people[1]!));
  projected.me.writs = 12345;
  flight.aboard[1]!.name = 'Spurious';
  assert.equal(state.members['Ada']!.writs, 0);
  assert.equal(state.members['Beck']!.name, 'Beck');
  act(state, 'Beck', { type: 'rival', tag: 'LUNA' });
  assert.equal(state.members['Ada']!.aboard, '');
  act(state, 'Beck', { type: 'exit' });
  assert.ok(view(state, 'Beck').formations.every((group) => !group.aboard.length));
});
test('rotating Axis weapons, gear ownership, headgear, and one weapon at a time', () => {
  const state = createRegistry(0),
    person = charter(state, 'Ada', 'LUNA');
  person.writs = 240;
  refused(state, 'Ada', { type: 'purchase', item: 'surge' });
  refused(state, 'Ada', { type: 'dress', serial: 0, outfit: true, headgear: 3 });
  for (const [day, item] of (['veil', 'shatter', 'surge'] as const).entries()) {
    advance(state, day);
    assert.ok(stock(day).some((offer) => offer.item === item));
    act(state, 'Ada', { type: 'purchase', item });
    act(state, 'Ada', { type: 'equip', item });
    assert.deepEqual(person.equipped, [item]);
    refused(state, 'Ada', { type: 'purchase', item });
  }
  assert.deepEqual(axisTuning('veil'), { range: 25, spread: 15 });
  assert.deepEqual(axisTuning('shatter'), { damage: 15 });
  assert.deepEqual(axisTuning('surge'), { rpm: 10, reload: 20 });
  act(state, 'Ada', { type: 'purchase', item: 'starfarer' });
  for (const headgear of [-1, 0.1, 4]) refused(state, 'Ada', { type: 'dress', serial: 1, outfit: true, headgear });
  act(state, 'Ada', { type: 'dress', serial: 3, outfit: true, headgear: 2 });
  assert.deepEqual(person.dress?.[3], { outfit: true, headgear: 2 });
  act(state, 'Ada', { type: 'leave' });
  assert.ok(person.owned.starfarer);
  assert.equal(person.equipped[0], 'surge');
});
test('AI leaders actively recruit humans while honoring refusals, privacy settings and blocked contacts', () => {
  const state = createRegistry(0);
  charter(state, 'Officer', 'LUNA', true);
  const human = add(state, 'Real'),
    muted = add(state, 'Muted'),
    blocked = add(state, 'Blocked'),
    closed = add(state, 'Closed');
  muted.muted = ['*'];
  blocked.muted = ['Officer'];
  act(state, closed.id, { type: 'recruitment', open: false });
  fight(state, 'rescue1', ['Officer', 'Real'], true, 1);
  fight(state, 'rescue2', ['Officer', 'Real'], true, 1);
  advance(state, 1);
  assert.match(human.invites[0]!.reason, /2 of our runs/);
  assert.equal(closed.invites.length + blocked.invites.length + muted.invites.length, 0);
  act(state, human.id, { type: 'decline', tag: 'LUNA' });
  for (let day = 2; day <= 12; day++) {
    human.seen = day;
    advance(state, day);
    assert.equal(human.invites.length, 0);
  }
  refused(state, 'Officer', { type: 'invite', id: human.id });
});
test('a return watch can outlive its teacher and fades after failed extractions or inactivity', () => {
  const state = createRegistry(0);
  charter(state, 'Ada', 'LUNA');
  for (const name of ['Beck', 'Cora', 'Dina', 'Eddy']) join(state, name, 'LUNA');
  fight(state, '1', ['Ada', 'Beck'], true, 1);
  fight(state, '2', ['Ada', 'Beck'], true, 1);
  fight(state, '3', ['Ada', 'Cora'], true, 1);
  act(state, 'Ada', { type: 'leave' });
  fight(state, '4', ['Cora', 'Dina'], true, 1);
  fight(state, '5', ['Cora', 'Eddy'], true, 1);
  assert.equal(state.members['Eddy']!.drill?.origin, 'Ada');
  assert.equal(state.count['retransmitted'], 1);
  fight(state, '6', ['Eddy', 'Cora'], false);
  assert.equal(state.members['Eddy']!.drill, undefined);
  advance(state, 14);
  assert.equal(state.members['Cora']!.drill, undefined);
});
test('a late charter can recruit a willing member after the population joins existing crews', () => {
  const state = createRegistry(0);
  charter(state, 'Ada', 'LUNA');
  charter(state, 'Beck', 'DUSK');
  const member = join(state, 'Cora', 'LUNA', true);
  refused(state, 'Beck', { type: 'invite', id: 'Ada' });
  for (let i = 0; i < 3; i++) fight(state, 'flight-' + i, ['Beck', 'Cora'], true, 1);
  const retained = member.writs;
  act(state, 'Beck', { type: 'invite', id: 'Cora' });
  assert.equal(member.tag, 'LUNA');
  advance(state, 1);
  assert.equal(member.tag, 'DUSK');
  assert.equal(member.writs, retained);
  assert.ok(!state.unions['LUNA']!.ids.includes('Cora'));
});
test('the AI tailor dresses only active Starfarers without a repeat charge', () => {
  const state = createRegistry(1),
    owner = charter(state, 'Ada', 'LUNA', true);
  fitCrew(state, owner, [1]);
  assert.equal(owner.dress, undefined);
  owner.writs = 26;
  act(state, owner.id, { type: 'purchase', item: 'starfarer' });
  fitCrew(state, owner, [1, 2]);
  fitCrew(state, owner, [2, 3]);
  assert.deepEqual(Object.keys(owner.dress ?? {}), ['2', '3']);
  assert.equal(owner.writs, 0);
  assert.equal(state.count['ai.dress'], 3);
});
test('a human captain controls their layout and AI never restores a deliberately cleared tile', () => {
  const state = createRegistry(0);
  charter(state, 'Ada', 'LUNA');
  const pilot = join(state, 'Beck', 'LUNA', true);
  const house = state.unions['LUNA']!;
  board(state, 'Ada');
  pilot.writs = 200;
  for (let day = 1; day <= 6; day++) advance(state, day);
  assert.equal(house.ship!.props.length, 0);
  assert.equal(house.ship!.level, 1);
  act(state, 'Ada', { type: 'transfer', id: 'Beck' });
  pilot.writs = 200;
  advance(state, 7);
  const piece = house.ship!.props[0]!;
  act(state, 'Ada', { type: 'store', id: piece.id });
  act(state, 'Ada', { type: 'style', paint: 4, light: 3 });
  for (let day = 8; day <= 22; day++) advance(state, day);
  assert.equal(house.ship!.paint, 4);
  assert.equal(house.ship!.light, 3);
  assert.ok(house.ship!.props.every((prop) => prop.x !== piece.x || prop.z !== piece.z));
});

test('the log and the invitations name planets, ranks and duties as a player reads them', () => {
  const state = createRegistry(1);
  for (const [id, name] of [
    ['one', 'Ada'],
    ['two', 'Beck'],
    ['three', 'Cole'],
  ] as const)
    register(state, { id, name, foundry: 'Jovian', ai: false, credits: 9000 });
  act(state, 'one', { type: 'apply' });
  act(state, 'one', { type: 'found', name: 'Glass Harbor', tag: 'GLAS', sigil: { base: 0, mark: 1, tint: 2 } });
  act(state, 'one', { type: 'invite', id: 'two' });
  assert.match(state.members['two']!.invites[0]!.reason, /recruiting for exploration duty out of Raum/);
  act(state, 'two', { type: 'accept', tag: 'GLAS' });
  act(state, 'one', { type: 'promote', id: 'two' });
  act(state, 'one', { type: 'demote', id: 'two' });
  act(state, 'one', { type: 'home', planet: 'juniper' });
  report(state, { key: 'log', members: ['one', 'two'], planet: 'juniper', won: true, hard: true });
  const log = state.unions['GLAS']!.log.map(({ text }) => text);
  for (const line of [
    'Ada appointed Beck as Officer.',
    'Ada returned Beck to member rank.',
    'Ada named Juniper home port.',
    'Ada, Beck won on Juniper.',
    'Vanguard now leads the watch after operations at Juniper.',
  ])
    assert.ok(log.includes(line), line + ' is not in ' + log.join(' '));
});
test('a tag or name another Union has is refused in words that do not read as a reservation made', () => {
  const state = createRegistry(0);
  charter(state, 'Ada', 'LUNA');
  add(state, 'Beck');
  act(state, 'Beck', { type: 'apply' });
  const found = (tag: string, name: string) => () => act(state, 'Beck', { type: 'found', tag, name, sigil });
  assert.throws(found('luna', 'Tide Watch'), { message: 'Another Union has that tag.' });
  assert.throws(found('TIDE', 'Luna-Watch'), { message: 'Another Union has that name.' });
});

test('a withdrawn office cannot leave live invitations behind or revive them when reappointed', () => {
  for (const automated of [true, false]) {
    const state = createRegistry(1);
    const leader = charter(state, 'Ada', 'LUNA');
    const deputy = join(state, 'Beck', 'LUNA', automated);
    const recruit = add(state, 'Cass');
    const promote = { type: 'promote', id: deputy.id };
    refused(state, leader.id, { type: 'demote', id: deputy.id });
    act(state, leader.id, promote);
    refused(state, leader.id, promote);
    act(state, deputy.id, { type: 'invite', id: recruit.id });
    act(state, leader.id, { type: 'demote', id: deputy.id });
    act(state, leader.id, promote);
    refused(state, recruit.id, { type: 'accept', tag: 'LUNA' });
    act(state, deputy.id, { type: 'invite', id: recruit.id });
    act(state, deputy.id, { type: 'leave' });
    assert.equal(recruit.invites.length, 0);
    act(state, leader.id, { type: 'invite', id: recruit.id });
    act(state, recruit.id, { type: 'decline', tag: 'LUNA' });
    refused(state, leader.id, { type: 'invite', id: recruit.id });
    act(state, leader.id, { type: 'leave' });
    const replacement = charter(state, 'NewCaptain', 'LUNA');
    act(state, replacement.id, { type: 'invite', id: recruit.id });
    assert.deepEqual(
      recruit.invites.map((offer) => offer.from),
      [replacement.id],
    );
  }
});

test('only catalogue layers enter a charter and a raised sigil is shared, never charged', () => {
  const state = createRegistry(0);
  const leader = add(state, 'Ada');
  const design = { base: 5, mark: 11, tint: 1, pattern: 3, accent: 0, metal: 2, frame: 3 };
  const found = { type: 'found', tag: 'LUNA', name: 'Luna Watch', sigil: design };
  act(state, leader.id, { type: 'apply' });
  const balance = leader.credits;
  for (const bad of [
    { pattern: 12 },
    { metal: 6 },
    { frame: -1 },
    { accent: 8 },
    { base: 8 },
    { mark: 24 },
    { metal: 0.5 },
    { frame: null },
    { pattern: '3' },
    { accent: {} },
    { pattern: [0] },
    { glyph: '<svg/>' },
  ])
    refused(state, leader.id, { ...found, sigil: { ...design, ...bad } });
  act(state, leader.id, found);
  const member = join(state, 'Beck', 'LUNA');
  const mine = view(state, member.id);
  assert.deepEqual(mine.union?.sigil, design);
  assert.deepEqual(mine.directory[0]?.sigil, design);
  refused(state, member.id, { type: 'sigil', sigil });
  refused(state, leader.id, { type: 'sigil', sigil: { ...design, mark: 999 } });
  act(state, leader.id, { type: 'sigil', sigil });
  assert.deepEqual(view(state, member.id).union?.sigil, sigil);
  assert.equal(leader.credits, balance);
});
test('a deleted callsign leaves the logs only where it named the commander', () => {
  const state = createRegistry(0);
  charter(state, 'Mariner', 'LUNA');
  board(state, 'Mariner');
  for (const id of ['Ash', 'ColdAsh']) join(state, id, 'LUNA');
  act(state, 'Mariner', { type: 'promote', id: 'Ash' });
  act(state, 'Mariner', { type: 'demote', id: 'Ash' });
  act(state, 'Mariner', { type: 'transfer', id: 'Ash' });
  act(state, 'Ash', { type: 'transfer', id: 'Mariner' });
  fight(state, 'squad', ['Mariner', 'Ash', 'ColdAsh'], true, 1);
  add(state, 'Ember');
  act(state, 'Ember', { type: 'apply' });
  act(state, 'Ember', { type: 'found', tag: 'EMBR', name: 'Ash Company', sigil });
  act(state, 'Ember', { type: 'ally', tag: 'LUNA' });
  const { log, annals } = state.unions['LUNA']!;
  const words = () => [...log, ...annals].map((row) => row.text);
  const before = words();
  // None of these is in a Union, and each is a word or a part of a word in the lines.
  for (const id of ['the', 'joined', 'founded', 'Explorers', 'Cold', 'Company', 'Watch', 'rescued']) {
    add(state, id);
    erase(state, id);
  }
  assert.deepEqual(words(), before);
  erase(state, 'Ash');
  const after = words();
  assert.ok(after.includes('ColdAsh joined the watch.'));
  assert.ok(after.includes('Ash Company proposed an alliance.'));
  assert.ok(after.includes('Retired pilot joined the watch.'));
  assert.ok(after.includes('Mariner appointed Retired pilot as Officer.'));
  assert.ok(after.includes('Mariner returned Retired pilot to member rank.'));
  assert.ok(after.includes('Retired pilot took command from Mariner by appointment.'));
  assert.ok(after.includes('Mariner took command from Retired pilot by appointment.'));
  assert.ok(after.some((line) => line.startsWith('Mariner, Retired pilot, ColdAsh won on ')));
  const named = after.filter((line) => /(?<![\w-])Ash(?![\w-])/.test(line));
  assert.deepEqual(named, ['Ash Company proposed an alliance.']);
});
test('a treaty that would change nothing is refused and leaves no line in the other log', () => {
  const state = createRegistry(0);
  charter(state, 'Ada', 'LUNA');
  charter(state, 'Beck', 'MARE');
  refused(state, 'Beck', { type: 'truce', tag: 'LUNA' });
  act(state, 'Beck', { type: 'rival', tag: 'LUNA' });
  refused(state, 'Beck', { type: 'rival', tag: 'LUNA' });
  act(state, 'Ada', { type: 'truce', tag: 'MARE' });
  // A proposal is turned down by whoever has it, and taken back by whoever made it.
  for (const id of ['Ada', 'Beck']) {
    act(state, 'Beck', { type: 'ally', tag: 'LUNA' });
    act(state, id, { type: 'truce', tag: id === 'Ada' ? 'MARE' : 'LUNA' });
    assert.deepEqual(state.unions['LUNA']!.requests, []);
  }
  refused(state, 'Ada', { type: 'truce', tag: 'MARE' });
});
