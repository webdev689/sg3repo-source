import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { protectionTotal } from '../../../shared/crew/protection.ts';
import { packSize } from '../../../shared/crew/storage.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { type Brought, utilities } from '../../../shared/crew/supplies.ts';
import type { Goer } from '../platform/briefing.ts';
import { revives } from '../platform/difficulty.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import type { MissionInput } from '../rules/input.ts';
import { flight as flown, landed as down, OPTIONS, squad } from './deploymentForTests.ts';
import type { Deployment as Sortie } from './deployment.ts';
import type { Kit } from './menuState.ts';

const { menuOf } = await import('./menuState.ts');
const { askedMission, drill } = await import('./deployment.ts');
const { landing } = await import('../mission/operations/landings.ts');
const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const PLAYED = { online: false, discord: false, settled: true, touch: false, pad: false };

const flight = (search: string, file?: unknown, goers?: readonly Goer[]) => flown(MODULE, search, file, goers).mission;
const landed = (file?: unknown) => down(MODULE, file);

/** Plays until `done`, or a tenth of an hour. */
function until(mission: Sortie, input: MissionInput, done: (step: NonNullable<ReturnType<Sortie['tick']>>) => boolean) {
  for (let tick = 0; tick < 60 * 360; tick++) {
    const step = mission.tick(input)!;
    if (done(step)) return step;
  }
  return assert.fail('it never came');
}

test('an address asks for a hold by a place of the galaxy map or by a whole seed', () => {
  assert.equal(askedMission('?operation=hold&seed=7031')!.seed, 7031);
  assert.deepEqual(askedMission('?operation=hold&at=cairn/stone-choir&seed=1'), {
    ...landing('cairn/stone-choir')!,
    ...{ at: 'cairn/stone-choir', kind: 'hold', level: 1 },
  });
  assert.equal(askedMission('?operation=hold&at=aurum/crown-spar&seed=9')!.seed, 9, 'a gas giant has no ground');
  assert.equal(askedMission('?operation=other&seed=7031'), undefined);
  assert.equal(askedMission(''), undefined);
  for (const odd of ['?operation=hold', '?operation=hold&seed=-1', '?operation=hold&seed=one'])
    assert.ok(Number.isInteger(askedMission(odd)!.seed), odd);
});

test('an address asks for a mission at a difficulty, and never at one there is not', () => {
  for (const kind of ['open', 'hold']) {
    const level = (search: string) => askedMission(`?operation=${kind}&at=juniper/sower-fen${search}`)!.level;
    assert.deepEqual(['&level=3', '', '&level=9', '&level=-2', '&level=x'].map(level), [3, 1, 4, 0, 0]);
  }
});

test('a crew goes down as who they are, with what their guns have earned', () => {
  const [first, second] = squad as [Goer, Goer];
  const sturdy = openingRecruit('Mercer', { seed: 5, points: 0, kills: 0 });
  Object.assign(sturdy, { handling: '', skill: '', habit: '', conditioning: 'C1', bionics: ['left arm'] });
  const lead = { record: starfarerRecord(sturdy, 'Mercer')!, gun: { ...first.gun, perks: ['Momentum'] } };
  const { width, height } = packSize(lead.record);
  const pack = {
    width,
    height,
    items: [{ id: 'i1', kind: 'medkit' as const, tier: 1, count: 2, locked: true, x: 0, y: 0 }],
  };
  const { run } = flight('?operation=hold&seed=7031', undefined, [{ ...lead, pack }, second]).land(OPTIONS);
  assert.deepEqual(run.hold!.cargo!.pack, pack);
  assert.deepEqual([run.p.hp, run.soldier?.maxHp, run.soldier?.bionicArm], [110, 110, true]);
  assert.deepEqual(run.armory?.perks, ['Momentum']);
  assert.equal(run.squad!.mates.length, 1);
});

test('worn armor and headgear affect spawn and capacity while a reinforced spare only occupies pack space', () => {
  const recruit = openingRecruit('Mercer', { seed: 5, points: 0, kills: 0 });
  Object.assign(recruit, { handling: '', skill: '', habit: '', conditioning: 'C1' });
  const person = starfarerRecord(recruit, 'Mercer')!;
  const { width, height } = packSize(person);
  const pack = {
    width,
    height,
    items: [{ id: 'i1', kind: 'fieldVest' as const, tier: 4, plus: 7, count: 1, x: 0, y: 0 }],
  };
  for (const [vest, helm, health, stamina] of [
    ['siegeVest', 'siegeHelm', 160, 83],
    ['scoutVest', 'scoutHelm', 107, 138],
  ] as const) {
    const protection = protectionTotal([
      { kind: vest, tier: 4, plus: 10 },
      { kind: helm, tier: 4, plus: 10 },
    ]);
    const lead = { record: { ...person, protection }, gun: squad[0]!.gun, pack };
    const { run } = flight('?operation=hold&seed=7031', undefined, [lead]).land(OPTIONS);
    assert.deepEqual(run.hold!.cargo!.pack, pack);
    assert.deepEqual([run.p.hp, run.soldier?.maxHp], [health, health]);
    assert.deepEqual([run.p.stam, run.soldier?.maxStamina], [stamina, stamina]);
  }
});

/** The results as the page is told of them. */
function overOf(run: Parameters<typeof menuOf>[2]) {
  const menu = menuOf({} as Kit, 'defeat', run, run.profile, PLAYED);
  return menu.kind === 'outcome' ? menu : assert.fail(menu.kind);
}

test('an open mission lands the soldier on its quietest ground, and its end tells each job', () => {
  const mission = flight('?operation=open&at=juniper/sower-fen'),
    { run } = mission.land(OPTIONS);
  assert.equal(run.sortie!.jobs.length, 3);
  assert.equal(run.sortie!.hunted, false);
  const [machine] = run.sortie!.jobs;
  assert.ok(mission.field.route!(run.p, machine!).length > 0, 'nothing leads to the machine');
  const ended = { ...run, sortie: { ...run.sortie!, outcome: 'down' as const } };
  const over = overOf(ended);
  assert.ok('jobs' in over);
  assert.deepEqual([over.how, over.world, over.site, over.level], ['down', 'Juniper', 'Sower Fen', 1]);
  assert.deepEqual([over.seconds, over.jobs.length, over.shared], [run.sortie!.t, 3, undefined]);
  assert.ok(over.jobs.every(({ done }) => !done));
  assert.deepEqual(over.jobs[0], { task: 'machine', done: false, started: false });
  assert.deepEqual(
    over.team.map(({ you, status, kills }) => [you, status, kills]),
    [[true, 'left', 0]],
    'nobody brings one alone back',
  );
});

test("a fight for posts is between the soldier's own faction and another, and its end tells how the field stood", () => {
  const mission = flight('?operation=conquest&at=calyx/battle-reef&level=2'),
    { run } = mission.land(OPTIONS),
    { ours, theirs, attacks, posts, armies } = run.conquest!;
  const named = drill({ starter: 'Dorset' });
  assert.deepEqual([ours, theirs, attacks], [named.ours, named.theirs, true]);
  assert.notEqual(theirs, ours);
  assert.deepEqual(
    posts.map(({ holder }) => holder),
    ['ours', null, null, 'theirs', 'theirs'],
  );
  assert.ok(Math.hypot(posts[0]!.x - run.p.x, posts[0]!.z - run.p.z) < 30, 'they land by their own post');
  assert.ok(mission.field.route!(run.p, posts[4]!).length > 0, 'nothing leads across the field');
  const [mine, others] = armies.map(({ strength }) => strength);
  for (let tick = 0; tick < 60 * 5; tick++) mission.tick({});
  const { conquest } = mission.tick({})!.run;
  assert.ok(conquest!.friends.length > 4, 'nobody of their side is there');
  const ended = { ...run, conquest: { ...run.conquest!, outcome: 'lost' as const } };
  const over = overOf(ended);
  assert.ok('posts' in over);
  assert.deepEqual(over.posts, ['ours', null, null, 'theirs', 'theirs']);
  assert.deepEqual(
    over.armies.map(({ left }) => left),
    [mine, others],
  );
  assert.ok(over.armies.every(({ left, full }) => left === full));
});

test('a mission a room ran says at its end what it paid: by its work, and for what was found by who got out', () => {
  const { run } = flight('?operation=open&at=juniper/sower-fen').land(OPTIONS),
    company = { seat: 0, names: ['Harrow'], owners: [0], level: 2 },
    lying = { x: 0, z: 0, taken: null };
  const finds = [
    { ...lying, kind: 'alloy', count: 2, taken: 60 },
    { ...lying, kind: 'alloy', count: 2 },
    { ...lying, kind: 'shards', count: 10, taken: 90 },
    { ...lying, kind: 'weapon', count: 1, taken: 99 },
  ] as const;
  const contents = ['alloy', 'shards', 'weapon', 'credits'].map((kind, i) => ({
    id: 'field-' + i,
    kind: kind as 'alloy' | 'shards' | 'weapon' | 'credits',
    x: i,
    y: 0,
    tier: 0,
    count: [2, 10, 1, 15][i]!,
  }));
  const squad = { ...run.squad!, me: 0, out: true, mates: [] };
  const paid = (
    outcome: 'out' | 'left' | 'down',
    phase: 'locked' | 'gone',
    whose: typeof company | null = company,
    out = true,
  ) => {
    const haul = { alloy: 2, shards: 10, returned: [contents] };
    const sortie = { ...run.sortie!, ...haul, outcome, finds, exit: { ...run.sortie!.exit, phase } };
    const menu = menuOf(
      {} as Kit,
      'defeat',
      { ...run, sortie, squad: { ...squad, out }, ...(whose && { company: whose }) },
      run.profile,
      PLAYED,
    );
    return menu.kind === 'outcome' ? menu.paid : assert.fail(menu.kind);
  };
  assert.deepEqual(paid('out', 'gone'), { credits: 155, alloy: 2, shards: 10, weapon: 1 });
  assert.deepEqual(paid('left', 'gone'), { credits: 35, alloy: 0, shards: 0, weapon: 0 });
  assert.deepEqual(paid('down', 'locked'), { credits: 0, alloy: 0, shards: 0, weapon: 0 });
  assert.equal(paid('out', 'gone', company, false)?.weapon, 0, 'nobody of theirs brought it out');
  assert.equal(paid('out', 'gone', null), undefined, 'one the page plays by itself pays nothing');
  const fought = flight('?operation=conquest&at=calyx/battle-reef&level=2').land(OPTIONS).run,
    conquest = {
      ...fought.conquest!,
      ...{ alloy: 2, shards: 10 },
      outcome: 'out' as const,
      finds,
      returned: [contents.slice(0, 3)],
      exit: { ...fought.conquest!.exit, phase: 'gone' },
    };
  const over = { ...fought, company, squad, conquest } as typeof fought;
  const menu = menuOf({} as Kit, 'defeat', over, fought.profile, PLAYED);
  assert.deepEqual(
    menu.kind === 'outcome' && menu.paid,
    { credits: 140, alloy: 2, shards: 10, weapon: 1 },
    'a battle as well',
  );
});

test('the soldier of the file lands as deployed, and a player with none lands armed all the same', () => {
  const { run } = landed().first;
  assert.equal(run.context, 'deployment');
  assert.equal(run.gun, 'Dorset');
  assert.equal(run.profile.alias, 'Mercer');
  assert.equal(landed({ version: 3, alias: 'New', save: 'survey', starter: '' }).first.run.gun, 'Crimson');
});

test('a soldier who falls can go again on whole ground, and leaving ends it', () => {
  const mission = flight('?operation=hold&seed=15'),
    first = mission.land(OPTIONS);
  const full = first.run.hold!.core.full;
  assert.equal(first.run.hold!.core.hp, full);
  const { run, events } = until(mission, {}, (step) => !!step.run.hold!.outcome);
  assert.equal(run.hold!.outcome, 'down');
  assert.ok(
    events.some(({ kind }) => kind === 'defeat'),
    'no menu would open',
  );
  assert.ok(
    events.every(({ kind }) => kind !== 'save'),
    'it wrote to the file',
  );
  const over = overOf(run);
  // On this ground the attackers reach the machine before the soldier falls.
  assert.ok(run.hold!.core.hp < full);
  assert.notEqual(run.hold!.core.struck, null);
  const remaining = Math.ceil((run.hold!.core.hp / full) * 100);
  assert.ok(remaining > 0 && remaining < 100);
  assert.deepEqual([over.how, 'machine' in over && over.machine, over.seconds], ['down', remaining, run.hold!.t]);
  const again = mission.tick({ acts: [{ retry: false }] })!;
  assert.notEqual(again.odds, first.odds);
  assert.equal(again.run.hold!.phase, 'ready');
  assert.equal(again.run.hold!.core.hp, full);
  assert.equal(again.run.hold!.core.struck, null);
  assert.equal(again.run.p.hp, 100);
  assert.equal(mission.tick({ acts: [{ title: false }] }), undefined);
});

test('a squad lands with the guns its pads named, the player as the first of it, and the revives the briefing says', () => {
  for (const [search, kind] of [
    ['?operation=open&at=juniper/sower-fen', 'open'],
    ['?operation=hold&seed=7031', 'hold'],
    ['?operation=conquest&at=calyx/battle-reef', 'conquest'],
  ] as const)
    for (const level of [0, 4]) {
      const mission = flight(`${search}&level=${level}`, undefined, squad),
        { run } = mission.land(OPTIONS);
      assert.deepEqual([run.squad!.me, run.squad!.given], [0, revives[kind][level]]);
      assert.deepEqual(
        [run.armory!, ...run.squad!.mates.map(({ armory }) => armory)].map(({ foundry, variant }) => [
          foundry,
          variant,
        ]),
        squad.map(({ gun }) => [gun.foundry, gun.variant]),
      );
      assert.equal(fieldIdentity(run.profile).call, squad[0]!.record.call);
      assert.equal(run.members!.length, 3);
    }
});

test('a Starfarer equipped with the Repair Tool lands with it in their slot, and no Medpatches', () => {
  const [first, ...rest] = squad;
  const mender = { ...first!, record: { ...first!.record, utility: utilities.repairTool } };
  for (const [goer, kind, patches] of [
    [mender, 'repairTool', 0],
    [first!, 'medkit', 3],
  ] as const) {
    const mission = flight('?operation=open&at=juniper/sower-fen', undefined, [goer, ...rest]),
      { run } = mission.land(OPTIONS);
    const carried = run.profile.haul?.field.medkit ?? [];
    assert.equal(
      carried.reduce((sum, count) => sum + count, 0),
      patches,
    );
    assert.equal(run.utility?.item.kind ?? 'medkit', kind);
    const after = mission.tick({ acts: ['utility'] })!.run;
    assert.equal(after.utility?.held ?? false, kind === 'repairTool', 'its key takes it in the hand');
  }
});

test('an empty utility stays empty on landing and use', () => {
  const [first, ...rest] = squad;
  const empty = { ...first!, record: { ...first!.record, utility: utilities.none } };
  const mission = flight('?operation=open&at=juniper/sower-fen', undefined, [empty, ...rest]);
  const { run } = mission.land(OPTIONS);
  assert.equal(run.utilityEmpty, true);
  assert.equal(run.utility, undefined);
  assert.ok(!(run.profile.haul?.field.medkit ?? []).some(Boolean));
  assert.equal(mission.tick({ acts: ['utility'] })!.run.utility, undefined);
});

test('a Starfarer lands with the grenade their slot holds, and throws that one', () => {
  const [first, ...rest] = squad;
  const thrower = (throwable: string, brought?: Brought) => ({
    ...first!,
    record: { ...first!.record, throwable, ...(brought && { brought }) },
  });
  for (const [goer, grenade] of [
    [thrower('Inferno', { kind: 'inferno', tier: 2 }), { kind: 'inferno', grade: 2 }],
    [thrower('Vortex', { kind: 'vortex', tier: 0 }), { kind: 'vortex', grade: 0 }],
    [thrower('Vortex'), undefined],
    [first!, undefined],
  ] as const) {
    const mission = flight('?operation=open&at=juniper/sower-fen', undefined, [goer, ...rest]);
    const { run } = mission.land(OPTIONS);
    assert.deepEqual([run.grenade, run.frags], [grenade, 2]);
    mission.tick({ acts: ['frag'] });
    const { run: after } = until(mission, {}, ({ run: { frag } }) => !!frag);
    assert.deepEqual([after.frag!.kind, after.frag!.grade], [grenade?.kind, grenade?.grade]);
    assert.equal(after.frags, 1);
  }
});

test('the player who goes on as another in Last Stand is that soldier from then on', () => {
  // A hold where the player does not fall last, which depends on how the whole fight goes.
  const mission = flight('?operation=hold&seed=7042&level=3', undefined, squad);
  mission.land(OPTIONS);
  // The player stands and does nothing: hurt until the shared revives are gone, and down once more.
  const last = until(mission, {}, ({ run: { squad: now, hold } }) => !!hold!.outcome || (!now!.charges && !!now!.fall));
  const stands = last.run.squad!.mates.find(({ fall }) => !fall)!;
  assert.ok(stands, 'somebody is on their feet');
  const { run } = mission.tick({ acts: [{ take: stands.slot }] })!;
  assert.equal(run.squad!.me, stands.slot);
  assert.equal(fieldIdentity(run.profile).soldier, squad[stands.slot]!.record);
});

test('a generated cache opens on the page, moves once in the room and stays changed on replay', async () => {
  const { companyFrom } = await import('../rules/company.ts');
  const { holdGround, holdRegion } = await import('../mission/operations/holdGround.ts');
  const { firsts } = await import('../mission/operations/provinces.ts');
  const { openCompanyDoor } = await import('../../../shared/rooms/companyDoor.ts');
  const { flightCargo } = await import('../../../shared/crew/flightCargo.ts');
  const { cargoCommand } = await import('../../../shared/fieldCargo.ts');
  const { ROOM_WASM } = await import('../../../shared/rooms/roomWasmForTests.ts');
  const seed = 96;
  const { land, orders, hold, samples } = holdGround(holdRegion(firsts[0]!, seed), 1);
  // Change only the fixture's landing, to the actual search point of the first furnished source.
  const spot = hold.containers.find((one) => one.storey === 0 && samples.room[samples.near(one)] === 2);
  assert.ok(spot);
  const bytes = new DataView(orders.buffer, orders.byteOffset, orders.byteLength);
  bytes.setInt32(16, Math.round(spot.x * 1000), true);
  bytes.setInt32(20, Math.round(spot.z * 1000), true);
  const cargo = flightCargo([{ person: squad[0]!.record, seat: 0, faction: 'Dorset' }], seed, 1);
  const saved = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' };
  const manifest = JSON.stringify({ commanders: [{ saved, options: OPTIONS }], mates: [], cargo });
  const room = openCompanyDoor(ROOM_WASM, { land, orders }, manifest, seed)!;
  assert.ok(room);
  const page = companyFrom(MODULE);
  page.join({ land, orders }, manifest, seed, 0);
  page.joined(0);
  function play(input: MissionInput = {}) {
    room.tick();
    const news = room.news();
    if (news.length) assert.ok(page.hear(news));
    const message = page.tick(input);
    if (message.length) assert.equal(room.hear(0, message), 0);
  }
  for (let i = 0; i < 35; i++) play({ interact: true });
  const open = page.state()!.hold!;
  assert.equal(open.finds[open.cargo!.index!]!.container, spot.container);
  assert.equal(open.finds[open.cargo!.index!]!.solid, spot.solid);
  const gunFinds = open.finds.filter((find) => find.kind === 'weapon');
  assert.deepEqual(
    gunFinds.map((gun) => gun.item?.weapon),
    cargo.weapons.map((gun) => gun.weapon),
  );
  const state = open.cargo!;
  assert.deepEqual([state.source!.width, state.source!.height], [5, 4]);
  const first = state.source!.items[0]!;
  const word = cargoCommand(state, {
    action: 'move',
    item: first.id,
    from: 'source',
    to: 'pack',
    x: 0,
    y: 0,
    turned: false,
  })!;
  play({ acts: [{ cargo: word }, { cargo: word }] });
  for (let i = 0; i < 8; i++) play();
  const inventory = page.state()!.hold!.cargo!;
  assert.equal(inventory.pack.items.length, 1);
  assert.equal(inventory.pack.items[0]!.id, first.id);
  assert.equal(inventory.source!.items.length, state.source!.items.length - 1);
  const result = JSON.parse(room.result()) as { cargo: { items: unknown[] }[] };
  assert.deepEqual(result.cargo[0]!.items, inventory.pack.items);
  const again = companyFrom(MODULE);
  again.join({ land, orders }, manifest, seed, 0);
  again.joined(room.received(0));
  assert.ok(again.hear(room.piece(1)!));
  for (let i = 0; i < 8; i++) again.tick({});
  assert.deepEqual(again.state()!.hold!.cargo, inventory);
});

test('the expedition drill can hold a seed fixed between planets, and a named landing still wins', () => {
  const here = askedMission('?operation=expedition&seed=3&planet=tern')!;
  const there = askedMission('?operation=expedition&seed=3&planet=mire')!;
  assert.equal(here.province.id, 'tern');
  assert.equal(there.province.id, 'mire');
  assert.equal(here.seed, there.seed);
  assert.deepEqual(
    askedMission('?operation=expedition&seed=3&planet=unknown'),
    askedMission('?operation=expedition&seed=3'),
  );
  const named = askedMission('?operation=expedition&seed=3&planet=mire&at=tern/south-cut')!;
  assert.equal(named.province.id, 'tern');
  assert.equal(named.at, 'tern/south-cut');
});

test('the offline battle selector is scoped to Conquest', () => {
  assert.equal(askedMission('?operation=conquest&battle=total-war&seed=3')?.battle, 5);
  assert.equal(askedMission('?operation=conquest&battle=three-way&at=juniper/sower-fen')?.battle, 6);
  assert.equal(askedMission('?operation=open&battle=siege&seed=3')?.battle, undefined);
  assert.equal(askedMission('?operation=conquest&battle=invalid&seed=3')?.battle, undefined);
});
