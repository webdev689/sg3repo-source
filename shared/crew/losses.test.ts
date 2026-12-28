import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CargoItem, type CargoSlot, firstFit, salvage } from '../cargo.ts';
import { addCargo, countCargo, materials, parts, skins, STACK_MOST, takeCargo, vessel } from './cargo.ts';
import { crewOf, now, sent, sortie } from './crewForTests.ts';
import { boardOf, type GearBoard, gearDesk, type GearOrder } from './gearDesk.ts';
import { type Down, downOf, hasPart } from './losses.ts';
import { diagnose } from './medical.ts';
import { muster } from './muster.ts';
import { roll } from './recruitIdentity.ts';
import { type Roster, storeGun } from './recruitRoster.ts';
import { sortieOf } from './sortie.ts';
import { type WorkshopAction, workshopDesk } from './workshop.ts';

const grip = { under: { item: 'grip', tier: 4 } } as const;
const findGun = (crew: Roster, tier: number, attachments: object = {}, where?: string, y = 0) => {
  const perks = ['Deadeye', 'Desperation', 'Scavenger', 'Entrenched'].slice(0, tier);
  const id = storeGun(crew, 0, 'Spare', { found: { rarity: tier, perks } });
  Object.assign(crew.guns.at(-1)!, { attachments, ...(where && { stowed: { where, x: 0, y } }) });
  return id;
};

/** What the console is asked, of the board it shows. */
type Gear = GearOrder extends infer Order ? (Order extends unknown ? Omit<Order, 'revision'> : never) : never;
/** A crew at its console, as `fill` leaves it, and the missions it goes on with what the vessel has at the time. */
function aboard(size: number, fill: (crew: Roster) => void) {
  const made = crewOf(size);
  made.have(fill);
  const { open, crew, fly } = made;
  const board = () => boardOf(crew());
  const works = (order: WorkshopAction, { revision } = board()) =>
    workshopDesk(open, 'Mariner', { revision, ...order });
  const gear = (order: Gear, { revision } = board()) => gearDesk(open, 'Mariner', { revision, ...order });
  /** Everyone goes down now. The room says later what each came back with, or that they were left there. */
  const launch = (id = 'm1') => {
    const gone = muster(open, 'Mariner', now)!.crew;
    const lands = (back: readonly (readonly CargoSlot[] | 'left')[], told = true) => {
      const team = gone.map(({ person, held }, pad) =>
        sent(person, { status: back[pad] === 'left' ? 'left' : 'standing', gun: held! }),
      );
      const cargo = gone.map(({ person, held, pack, down }, pad) => ({
        ...{ id: person.id, equipped: held!, deployed: pack!.items.map((item) => item.id) },
        items: back[pad] === 'left' ? [] : (back[pad] as CargoSlot[]),
        ...(told && down && { down }),
      }));
      const report = sortieOf(JSON.parse(JSON.stringify(sortie(id, team, { cargo, credits: 0 }))));
      assert.ok(report, 'the accounts take it as it is said');
      return report;
    };
    return { gone, packs: gone.map(({ pack }) => pack!.items), lands };
  };
  const settles = (...reports: Parameters<typeof fly>[0]) => assert.equal(fly(reports).error, undefined);
  return { ...made, board, works, gear, launch, settles };
}

/** The lead has a fitted gun in hand, and an Isotope one, five Materials and three Frags in the pack. The hold has a
 *  Grip, and forty Materials the commander has locked. */
function kitted() {
  const made = aboard(1, (crew) => {
    const [lead] = crew.soldiers;
    crew.guns.find(({ id }) => id === lead!.weapon)!['attachments'] = { ...grip, sight: { item: 'optic', tier: 4 } };
    findGun(crew, 4, { mag: { item: 'light', tier: 3 } }, lead!.id);
    crew.itemSerial = 2;
    crew.goods = [
      { id: 'i1', kind: 'material', tier: 0, count: 5, where: lead!.id, x: 0, y: 3 },
      { id: 'i2', kind: 'frag', tier: 0, count: 3, where: lead!.id, x: 1, y: 3 },
    ];
    addCargo(crew, 'material', 0, 40, true);
    addCargo(crew, 'grip', 4, 1);
  });
  const { crew, works, gear, board } = made;
  const lead = crew().soldiers[0]!;
  const gun = crew().guns.at(-1)!.id;
  /** All of it is stripped, broken down or sent aboard at the console. */
  const strip = () => {
    for (const slot of ['under', 'sight'] as const) works({ kind: 'remove', gun: lead.weapon, slot });
    works({ kind: 'dismantle', gun });
    gear({ id: lead.id, cargo: { action: 'dismantle', item: 'i2', from: lead.id } });
    const { hold, cell } = board().cargo.find((stack) => stack.hold === lead.id)!;
    works({ kind: 'move', from: { hold, cell }, to: vessel });
  };
  /** What the hold has of each thing in question. */
  const goods = () => [
    ...materials.map((item) => countCargo(crew(), item)),
    ...[countCargo(crew(), 'grip', 4), countCargo(crew(), 'optic', 4), countCargo(crew(), 'light', 3)],
  ];
  return { ...made, lead, gun, strip, goods };
}

test('gear stripped, broken down or sent aboard while it is down is lost with the soldier who had it', () => {
  for (const changed of [false, true]) {
    const { launch, strip, settles, goods, crew, gun, lead } = kitted();
    const { lands } = launch();
    if (changed) strip();
    settles(lands(['left']));
    assert.deepEqual(goods(), [40, 0, 0, 1, 0, 0], 'what was aboard all along, and no more');
    const kept = crew().goods!.map(({ kind, count, locked }) => [kind, count, !!locked]);
    assert.deepEqual(kept, [
      ['material', 40, true],
      ['grip', 1, false],
    ]);
    assert.ok(!crew().guns.some(({ id }) => id === gun || id === lead.weapon));
  }
});

test('gear that came back is neither taken nor given twice, whatever became of it aboard', () => {
  const { launch, strip, settles, goods, crew } = kitted();
  const { lands, packs } = launch();
  strip();
  const [[count, ...others], guns] = [goods() as [number], crew().guns.map(({ id }) => id)];
  settles(lands([packs[0]!.map((item) => (item.kind === 'frag' ? { ...item, count: 2 } : item))]));
  assert.deepEqual([goods(), crew().guns.map(({ id }) => id)], [[count - 1, ...others], guns], 'but for a Frag thrown');
});

test('a gun broken down in the field leaves what came home of it once, with the parts it went with', () => {
  const pieces = (gun: string, count: number) =>
    [...salvage({ kind: 'weapon', tier: 4, count: 1 }).entries()]
      .slice(0, count)
      .map(
        ([n, units]) =>
          ({ id: `field-scrap${n}-${gun}`, kind: materials[n]!, count: units, tier: 0, x: n, y: 0 }) as const,
      );
  const { launch, strip, settles, goods, gun } = kitted();
  const { lands, packs } = launch();
  strip();
  settles(lands([[...pieces(gun, 2), packs[0]![0]!]]));
  assert.deepEqual(goods(), [55, 3, 0, 2, 1, 1], 'broken down aboard too, less the Frags and the piece left there');
  const other = kitted();
  const flight = other.launch();
  other.works({ kind: 'fit', gun: other.gun, item: 'grip', tier: 4 });
  other.settles(flight.lands([pieces(other.gun, 3)]));
  assert.deepEqual(other.goods(), [50, 3, 1, 1, 0, 1], 'with the part it was fitted with aboard since');
  assert.deepEqual(
    other.crew().reports[0]!.loot!.map(({ item }) => item),
    [...materials.slice(0, 1), 'light', ...materials.slice(1)],
    'which did not come home',
  );
});

test('goods added to a stack that is down stay aboard, whether or not the soldier comes back', () => {
  const packed = (locked: boolean) => {
    const made = aboard(1, (crew) => {
      const where = crew.soldiers[0]!.id;
      crew.itemSerial = 1;
      crew.goods = [{ id: 'i1', kind: 'material', tier: 0, count: 5, where, x: 0, y: 0, locked }];
      addCargo(crew, 'material', 0, 40, locked);
    });
    const { id } = made.crew().soldiers[0]!;
    const stacks = () =>
      made.board().cargo.map(({ hold, count, locked }) => [hold === vessel ? 'hold' : 'pack', count, !!locked]);
    return { ...made, id, stacks };
  };
  for (const locked of [false, true])
    for (const home of [true, false]) {
      const { launch, works, settles, stacks, id } = packed(locked);
      const { lands, packs } = launch();
      works({ kind: 'move', from: { hold: vessel, cell: 0 }, to: id });
      assert.deepEqual(stacks(), [['pack', 45, locked]]);
      settles(lands(home ? packs : ['left']));
      assert.deepEqual(stacks(), [home ? ['pack', 45, locked] : ['hold', 40, locked]]);
    }
  const { launch, gear, settles, id, stacks, have } = packed(false);
  have((crew) => takeCargo(crew, 'material', 0, 40));
  const { lands } = launch();
  gear({ id, cargo: { action: 'move', item: 'i1', from: id, to: vessel, x: 0, y: 0, turned: false } });
  have((crew) => addCargo(crew, 'material', 0, 4));
  assert.deepEqual(stacks(), [['hold', 9, false]]);
  settles(lands(['left']));
  assert.deepEqual(stacks(), [['hold', 4, false]]);
});

test('what was lost is taken from wherever it was put since, and never from what came home', () => {
  for (const spent of [false, true]) {
    const { launch, works, settles, crew, have, board } = aboard(2, (crew) => {
      crew.itemSerial = 2;
      crew.goods = crew.soldiers.map(({ id, weapon }, pad) => {
        crew.guns.find((gun) => gun.id === weapon)!['attachments'] = structuredClone(grip);
        return { id: 'i' + (pad + 1), kind: 'material', tier: 0, count: 5, where: id, x: 0, y: 0 };
      });
      findGun(crew, 0);
    });
    const [lead, mate] = crew().soldiers;
    const spare = crew().guns.at(-1)!.id;
    const { lands, packs } = launch();
    works({ kind: 'remove', gun: lead!.weapon, slot: 'under' });
    const { hold, cell } = board().cargo.find((stack) => stack.hold === lead!.id)!;
    works({ kind: 'move', from: { hold, cell }, to: spent ? vessel : mate!.id });
    if (!spent) works({ kind: 'fit', gun: spare, item: 'grip', tier: 4 });
    else
      have((crew) => {
        takeCargo(crew, 'grip', 4, 1);
        takeCargo(crew, 'material', 0, 5);
      });
    settles(lands(['left', packs[1]!]));
    const fitted = (id: string) => crew().guns.find((gun) => gun.id === id)!['attachments'];
    assert.deepEqual([fitted(spare), fitted(mate!.weapon)], [{}, grip]);
    assert.deepEqual(
      board().cargo.map(({ hold, count }) => [hold, count]),
      [[mate!.id, 5]],
    );
  }
});

test('what is locked pays for a loss only where nothing else can', () => {
  const { launch, works, settles, crew, board } = aboard(2, (crew) => {
    const [{ id: where, weapon }] = crew.soldiers as [Roster['soldiers'][number]];
    crew.guns.find(({ id }) => id === weapon)!['attachments'] = structuredClone(grip);
    crew.itemSerial = 1;
    crew.goods = [{ id: 'i1', kind: 'material', tier: 0, count: 5, where, x: 0, y: 0 }];
    addCargo(crew, 'material', 0, 5, true);
    addCargo(crew, 'grip', 4, 1, true);
  });
  const [lead, mate] = crew().soldiers;
  const { lands, packs } = launch();
  works({ kind: 'remove', gun: lead!.weapon, slot: 'under' });
  works({ kind: 'fit', gun: mate!.weapon, item: 'grip', tier: 4 });
  const { hold, cell } = board().cargo.find((stack) => stack.hold === lead!.id)!;
  works({ kind: 'move', from: { hold, cell }, to: mate!.id });
  settles(lands(['left', packs[1]!]));
  assert.deepEqual(
    board().cargo.map(({ item, count, locked }) => [item, count, !!locked]),
    [
      ['material', 5, true],
      ['grip', 1, true],
    ],
  );
  assert.deepEqual(crew().guns.find(({ id }) => id === mate!.weapon)!['attachments'], {});
});

test('a part moved onto a gun that was lost as well pays for one that was lost, and no other', () => {
  const { launch, works, settles, crew, board } = aboard(1, (crew) => {
    for (const y of [0, 2]) findGun(crew, 0, structuredClone(grip), crew.soldiers[0]!.id, y);
    findGun(crew, 0);
  });
  const { lands } = launch();
  const [hand, one, other, spare] = crew().guns.map(({ id }) => id) as [string, string, string, string];
  for (const [from, to] of [
    [one, hand],
    [other, spare],
  ] as const) {
    works({ kind: 'remove', gun: from, slot: 'under' });
    works({ kind: 'fit', gun: to, item: 'grip', tier: 4 });
  }
  settles(lands(['left']));
  assert.deepEqual(crew().guns.find(({ id }) => id === spare)!['attachments'], {});
  assert.deepEqual(board().cargo, []);
});

test('gear on two missions at once is lost once, whichever of them loses it and however they are read', () => {
  const { lead } = kitted();
  const survived = (id: string) => diagnose(sent(lead, { status: 'left' }), [], id, 0).outcome !== 'dead';
  const missions = Array.from({ length: 50 }, (_none, index) => 'm' + index).filter(survived);
  for (const together of [true, false])
    for (const homes of [
      [false, false],
      [true, false],
      [false, true],
    ]) {
      const { launch, settles, goods, crew, gun } = kitted();
      const flights = missions.slice(0, 2).map((id) => launch(id));
      const [one, two] = flights.map(({ lands, packs }, n) => lands(homes[n] ? packs : ['left']));
      if (!together) settles(one!);
      settles(one!, two!);
      assert.equal(crew().reports.length, 2);
      assert.deepEqual(goods(), [40, 0, 0, 1, 0, 0]);
      assert.ok(!crew().goods!.some(({ kind }) => kind === 'frag'));
      assert.ok(!crew().guns.some(({ id }) => id === gun || id === lead.weapon));
    }
});

test('what is changed between two missions at once is lost with whichever had it, however they are read', () => {
  const { lead } = kitted();
  const missions = Array.from({ length: 50 }, (_none, index) => 'm' + index).filter(
    (id) => diagnose(sent(lead, { status: 'left' }), [], id, 0).outcome !== 'dead',
  );
  for (const turned of [false, true]) {
    const { launch, works, settles, board, crew } = aboard(1, (crew) => {
      const [{ id: where, weapon }] = crew.soldiers as [Roster['soldiers'][number]];
      crew.guns.find(({ id }) => id === weapon)!['attachments'] = { sight: { item: 'optic', tier: 4 } };
      crew.itemSerial = 1;
      crew.goods = [{ id: 'i1', kind: 'material', tier: 0, count: 5, where, x: 0, y: 0 }];
      addCargo(crew, 'material', 0, 40);
      addCargo(crew, 'grip', 4, 1);
    });
    const { id: to, weapon: gun } = crew().soldiers[0]!;
    const one = launch(missions[0]);
    works({ kind: 'remove', gun, slot: 'sight' });
    works({ kind: 'fit', gun, item: 'grip', tier: 4 });
    works({ kind: 'move', from: { hold: vessel, cell: 0 }, to });
    const reports = [one, launch(missions[1])].map(({ lands }) => lands(['left']));
    for (const report of turned ? reports.reverse() : reports) settles(report);
    assert.equal(crew().reports.length, 2);
    assert.deepEqual(board().cargo, [], 'the Optic went with the first, the Grip and all 45 with the second');
  }
});

test('what a stack lost on earlier missions pays for nothing of what it went down with since', () => {
  const { lead } = kitted();
  const survived = (id: string) => diagnose(sent(lead, { status: 'left' }), [], id, 0).outcome !== 'dead';
  const missions = Array.from({ length: 50 }, (_none, index) => 'm' + index).filter(survived);
  for (const kind of ['frag', 'medkit', 'repairTool'] as const) {
    const count = kind === 'medkit' ? 3 : 9;
    const remaining = kind === 'medkit' ? 1 : 4;
    const { crew, launch, gear, settles } = aboard(1, (roster) => {
      roster.itemSerial = 1;
      roster.goods = [{ id: 'i1', kind, tier: 0, count, where: roster.soldiers[0]!.id, x: 0, y: 0 }];
    });
    const { id } = crew().soldiers[0]!;
    const first = launch(missions[0]);
    settles(first.lands([first.packs[0]!.map((item) => (item.id === 'i1' ? { ...item, count: remaining } : item))]));
    const second = launch(missions[1]);
    gear({ id, cargo: { action: 'dismantle', item: 'i1', from: id } });
    assert.equal(countCargo(crew(), 'material'), remaining);
    settles(second.lands(['left']));
    assert.equal(countCargo(crew(), 'material'), 0, 'the second loss is independent of what was used up before');
  }
});

test('a report that does not say what went down settles by the serials alone', () => {
  const { launch, strip, settles, goods } = kitted();
  const { lands } = launch();
  strip();
  settles(lands(['left'], false));
  assert.deepEqual(goods(), [58, 3, 1, 2, 1, 1]);
});

test('what a report says went down is the pack’s own serials, each once and each a real thing', () => {
  const { launch, lead } = kitted();
  const { lands, packs } = launch();
  const report = lands(packs);
  const [pack] = report.cargo!;
  const [stack, frags, gun, hand] = pack!.down!;
  assert.deepEqual([gun!.count, gun!.tier, gun!.parts], [1, 4, [{ item: 'light', tier: 3 }]]);
  assert.deepEqual([stack!.kind, stack!.count, frags!.count], ['material', 5, 3]);
  assert.deepEqual([hand!.id, hand!.parts!.length, pack!.down!.length], [lead.weapon, 2, 4]);
  const read = (down: unknown) => sortieOf({ ...report, cargo: [{ ...pack, down }] });
  assert.deepEqual(read([gun, stack])?.cargo![0]!.down, [gun, stack]);
  for (const down of [
    ...['none', {}, [null], [gun, gun], [{ ...gun, id: 'gzz' }], [{ ...stack, count: 0 }], [{ ...frags, count: 1.5 }]],
    ...[[{ ...stack, count: STACK_MOST + 1 }], [{ ...stack, kind: 'weapon' }], [{ ...gun, tier: 5 }]],
    ...[[{ ...gun, count: 2 }], [{ ...gun, parts: [{ item: 'dusk', tier: 0 }] }], [{ ...gun, parts: {} }]],
    ...[[{ ...frags, parts: gun!.parts }], [{ ...gun, parts: Array.from({ length: 4 }, () => gun!.parts![0]) }]],
  ])
    assert.equal(read(down), null, JSON.stringify(down));
});

const kinds = [
  ...[...materials, ...skins].map((item) => ({ item, tier: 0 })),
  ...parts.flatMap((item) => [0, 1, 2, 3, 4].map((tier) => ({ item, tier }))),
];
/** How many of each of the workshop's goods `things` come to, with the parts on guns and, unless only what lies `loose`
 *  counts, what the guns and supplies break down to. */
function worth(things: readonly Down[], loose = false) {
  const sum = new Map<string, number>();
  const add = (key: string, count: number) => sum.set(key, (sum.get(key) ?? 0) + count);
  for (const { kind, tier, count, parts = [] } of things) {
    const broken = salvage({ kind, tier, count });
    if (!broken.some(Boolean)) add(`${kind}/${tier}`, count);
    else if (!loose) for (const [n, units] of broken.entries()) add(`${materials[n]}/0`, units);
    for (const part of parts) add(`${part.item}/${part.tier}`, 1);
  }
  return (key: string) => sum.get(key) ?? 0;
}

type Doing = 'nothing' | 'orders' | 'spending';
/** Random packs go down, random orders are given at the console meanwhile, with goods spent among them or not, and each
 *  soldier comes back with some of what went down in whoever's pack, or not at all. */
function round(seed: number, doing: Doing, told = true) {
  let step = 0;
  const chance = () => roll('losses', seed, step++);
  const below = (most: number) => Math.floor(chance() * most);
  const pick = <T>(all: readonly T[]) => all[below(all.length)]!;
  const { crew, board, works, gear, launch, settles, have } = aboard(1 + below(3), (crew) => {
    for (const { item, tier } of kinds) if (chance() < 0.3) addCargo(crew, item, tier, 1 + below(9));
    for (let left = 2 + below(6); left--;)
      findGun(crew, below(5), chance() < 0.7 ? { under: { item: pick(['grip', 'laser']), tier: 3 + below(2) } } : {});
    for (let left = below(6); left--;) {
      const id = 'i' + (crew.itemSerial = (crew.itemSerial ?? 0) + 1).toString(36);
      crew.goods!.push({ id, kind: pick(['frag', 'medkit', 'repairTool']), tier: 0, count: 1 + below(3) });
    }
  });
  const tries = (count: number, orders: readonly ((now: GearBoard) => unknown)[]) => {
    while (count--)
      try {
        pick(orders)(board());
      } catch {
        // The desk refuses what cannot be done, as it would for a player.
      }
  };
  const carry = (now: GearBoard) => {
    const { id } = pick(now.crew);
    const [from, to] = chance() < 0.7 ? [vessel, id] : [id, vessel];
    const item = pick(now.storage[from]!.items);
    const { x, y, turned } = firstFit(now.storage[to]!, item)!;
    gear({ id, cargo: { action: 'move', item: item.id, from, to, x, y, turned: !!turned } }, now);
  };
  const send = (now: GearBoard) => {
    const { hold, cell, count } = pick(now.cargo);
    works({ kind: 'move', from: { hold, cell }, to: pick(Object.keys(now.storage)), units: 1 + below(count) }, now);
  };
  const cargo = (action: 'lock' | 'dismantle') => (now: GearBoard) => {
    const from = pick([vessel, ...now.crew.map(({ id }) => id)]);
    const id = from === vessel ? now.crew[0]!.id : from;
    gear({ id, cargo: { action, item: pick(now.storage[from]!.items).id, from } }, now);
  };
  tries(14, [carry, carry, send]);
  const { gone, packs, lands } = launch('m' + seed);
  const known = new Set(crew().guns.map(({ id }) => id));
  const spend = () => have((crew) => (({ item, tier }) => takeCargo(crew, item, tier, 1))(pick(kinds)));
  if (doing !== 'nothing')
    tries(20, [
      ...[carry, send, cargo('lock'), cargo('dismantle'), ...(doing === 'spending' ? [spend, spend] : [])],
      (now) => gear({ id: pick(now.crew).id, gun: pick(now.guns).id }, now),
      (now) => works({ kind: 'dismantle', gun: pick(now.guns).id }, now),
      (now) => works({ kind: 'remove', gun: pick(now.guns).id, slot: 'under' }, now),
      (now) => works({ kind: 'fit', gun: pick(now.guns).id, item: 'grip', tier: 3 + below(2) }, now),
      (now) => works({ kind: 'fit', gun: pick(now.guns).id, item: 'laser', tier: 3 + below(2) }, now),
    ]);
  const [back, finds]: [Down[], Down[]] = [[], []];
  const home = packs.map(() => (chance() < 0.4 ? null : ([] as CargoSlot[])));
  const put = (item: CargoItem) => {
    const items = pick(home);
    const slot = items && firstFit({ width: 7, height: 6, items }, item);
    if (slot) items.push(slot);
    return !!slot;
  };
  for (const item of packs.flat()) {
    const [one] = downOf([item]) as [Down];
    // The field uses up supplies one at a time, and breaks down what is left of them, or a gun.
    const count = item.count - (item.count > 1 && item.kind === 'frag' ? below(2) : 0);
    const how = chance();
    if (how < 0.5 && put({ ...item, count })) back.push({ ...one, count });
    else if (how > 0.7)
      for (const [n, units] of salvage({ ...item, count }).entries()) {
        const scrap = { id: `field-scrap${n}-${item.id}`, kind: materials[n]!, tier: 0, count: units };
        if (!units || chance() < 0.3 || !put(scrap)) continue;
        back.push({ ...scrap, ...(!n && one.parts && { parts: one.parts }) });
      }
  }
  for (const [pad, { down }] of gone.entries()) {
    const { item, tier } = pick(kinds);
    const find = { id: `field-l${pad}-weapon0-0`, kind: item, tier, count: 1 };
    if (put(find)) finds.push(find);
    if (home[pad]) back.push(...down!.filter(({ id }) => id === gone[pad]!.held));
  }
  const everything = () => downOf(Object.values(board().storage).flatMap(({ items }) => items));
  const before = everything();
  settles(
    lands(
      home.map((items) => items ?? 'left'),
      told,
    ),
  );
  // Whoever lost the gun in hand is issued another for nothing.
  const issued = new Set(crew().guns.flatMap(({ id, standard }) => (standard && !known.has(id) ? [id] : [])));
  const after = everything().filter(({ id }) => !issued.has(id));
  return { crew: crew(), before, after, went: gone.flatMap(({ down }) => down!), back, finds };
}

test('no order given meanwhile makes an item, saves a lost one or loses more than was left there', () => {
  for (const doing of ['orders', 'spending'] as const)
    for (let seed = 0; seed < 25; seed++) {
      const { before, after, went, back, finds } = round(seed, doing);
      const home = [...back, ...finds];
      for (const { item, tier } of kinds) {
        const key = `${item}/${tier}`;
        const taken = worth(before)(key) + worth(finds)(key) - worth(after)(key);
        const lost = worth(went)(key) - worth(back)(key);
        // What was spent meanwhile cannot be taken, and then no more of it is aboard than came home.
        const spent = doing === 'spending' && taken < lost && worth(after, true)(key) <= worth(home, true)(key);
        assert.ok(taken === lost || spent, `${key} of round ${seed}, ${doing}: ${taken} taken for ${lost} lost`);
      }
      for (const { id, count, parts = [] } of back) {
        const [had, has] = [before, after].map((all) => all.find((one) => one.id === id));
        const fitted = parts.filter((part) => hasPart(had?.parts ?? [], part));
        if (!had) continue;
        assert.ok(has && has.count >= Math.min(had.count, count), `${id} of round ${seed}, ${doing}, came home`);
        assert.ok(fitted.every((part) => hasPart(has.parts ?? [], part)));
      }
    }
});

test('left alone, a crew comes to exactly what the serials alone would leave it', () => {
  for (let seed = 0; seed < 25; seed++) {
    const [said, silent] = [true, false].map((told) => round(seed, 'nothing', told).crew);
    for (const report of said!.reports) delete (report as { lost?: unknown }).lost;
    assert.deepEqual(said, silent);
  }
});

test('merged spares neither escape losses nor spend unrelated materials on a second desk', () => {
  for (const where of ['pack', 'vessel'])
    for (const action of ['use', 'break', 'lose', 'keep']) {
      const { launch, gear, settles, board, crew } = aboard(1, (roster) => {
        roster.itemSerial = 2;
        roster.goods = [
          { id: 'i1', kind: 'frag', tier: 1, count: 2, where: roster.soldiers[0]!.id, x: 0, y: 0 },
          { id: 'i2', kind: 'frag', tier: 1, count: 5, where: vessel, x: 0, y: 0 },
        ];
        addCargo(roster, 'material', 0, 5);
      });
      const { lands, packs } = launch();
      const id = crew().soldiers[0]!.id;
      const original = packs[0]![0]!;
      const toPack = where === 'pack';
      gear({
        id,
        cargo: {
          action: 'move',
          item: toPack ? 'i2' : 'i1',
          from: toPack ? vessel : id,
          to: toPack ? id : vessel,
          x: 0,
          y: 0,
          turned: false,
        },
      });
      assert.equal(board().storage[toPack ? id : vessel]!.items.find((i) => i.kind === 'frag')!.count, 7);
      const scrap = { id: 'field-scrap0-i1', kind: 'material', tier: 0, count: 2, x: 0, y: 0 } as const;
      const result = lands([
        action === 'lose' ? 'left' : action === 'break' ? [scrap] : [{ ...original, count: action === 'use' ? 1 : 2 }],
      ]);
      settles(result);
      const goods = crew().goods!;
      assert.equal(
        goods.filter((slot) => slot.kind === 'frag').reduce((n, slot) => n + slot.count, 0),
        action === 'keep' ? 7 : action === 'use' ? 6 : 5,
        where + action,
      );
      assert.equal(countCargo(crew(), 'material'), action === 'break' ? 7 : 5, where + action);
    }
});

test('losing both ends of a merge settles the same in either deployment order', () => {
  for (const reverse of [false, true]) {
    const { launch, gear, settles, board, crew } = aboard(1, (roster) => {
      const where = roster.soldiers[0]!.id;
      roster.itemSerial = 2;
      roster.goods = [
        { id: 'i1', kind: 'frag', tier: 1, count: 2, where, x: 0, y: 0 },
        { id: 'i2', kind: 'frag', tier: 1, count: 5, where, x: 1, y: 0 },
      ];
      addCargo(roster, 'material', 0, 5);
    });
    const { lands } = launch();
    const id = crew().soldiers[0]!.id;
    gear({
      id,
      cargo: { action: 'move', item: reverse ? 'i2' : 'i1', from: id, to: id, x: reverse ? 0 : 1, y: 0, turned: false },
    });
    assert.equal(board().storage[id]!.items.find((i) => i.kind === 'frag')!.count, 7);
    settles(lands(['left']));
    assert.ok(!crew().goods!.some((slot) => slot.kind === 'frag'));
    assert.equal(countCargo(crew(), 'material'), 5);
  }
});

test('a dismantled pack owes its own Materials and leaves identical spares alone', () => {
  for (const locked of [true, false]) {
    const { launch, gear, settles, crew } = aboard(1, (roster) => {
      roster.itemSerial = 2;
      roster.goods = [
        { id: 'i1', kind: 'frag', tier: 1, count: 2, where: roster.soldiers[0]!.id, x: 0, y: 0 },
        { id: 'i2', kind: 'frag', tier: 1, count: 5, where: vessel, x: 0, y: 0, locked },
      ];
      addCargo(roster, 'material', 0, 5);
    });
    const { lands } = launch();
    const id = crew().soldiers[0]!.id;
    gear({ id, cargo: { action: 'dismantle', item: 'i1', from: id } });
    assert.equal(countCargo(crew(), 'material'), 7);
    settles(lands(['left']));
    assert.equal(crew().goods!.find((slot) => slot.id === 'i2')?.count, 5);
    assert.equal(countCargo(crew(), 'material'), 5);
  }
});

test('a merged spare is collected from the receiving serial, through another merge', () => {
  const { launch, gear, settles, crew } = aboard(1, (roster) => {
    roster.itemSerial = 4;
    roster.goods = [
      { id: 'i1', kind: 'frag', tier: 0, count: 2, where: roster.soldiers[0]!.id, x: 0, y: 0 },
      { id: 'i2', kind: 'frag', tier: 0, count: 5, where: vessel, x: 0, y: 0 },
      { id: 'i3', kind: 'frag', tier: 0, count: 1, where: vessel, x: 1, y: 0 },
      { id: 'i4', kind: 'frag', tier: 0, count: 3, where: vessel, x: 2, y: 0 },
    ];
  });
  const { lands } = launch();
  const id = crew().soldiers[0]!.id;
  gear({ id, cargo: { action: 'move', item: 'i1', from: id, to: vessel, x: 1, y: 0, turned: false } });
  gear({ id, cargo: { action: 'move', item: 'i3', from: vessel, to: vessel, x: 2, y: 0, turned: false } });
  settles(lands(['left']));
  assert.deepEqual(
    crew().goods!.map((slot) => [slot.id, slot.count]),
    [
      ['i2', 5],
      ['i4', 4],
    ],
  );
});
