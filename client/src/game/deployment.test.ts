import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { utilities } from '../../../shared/crew/supplies.ts';
import type { Goer } from '../platform/briefing.ts';
import { revives } from '../platform/difficulty.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import type { MissionInput } from '../rules/input.ts';
import { flight as flown, landed as down, OPTIONS } from './deploymentForTests.ts';
import type { Deployment as Sortie } from './deployment.ts';
import type { Kit } from './menuState.ts';

const { menuOf } = await import('./menuState.ts');
const { askedMission, drill } = await import('./deployment.ts');
const { landing } = await import('../mission/operations/landings.ts');
const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const PLAYED = { storable: true, online: false, discord: false, settled: true, touch: false, pad: false };

const flight = (search: string, file?: unknown, goers?: readonly Goer[]) => flown(MODULE, search, file, goers).mission;
const landed = (file?: unknown) => down(MODULE, file);

/** Three of a crew, as the briefing's page names them. */
const squad: Goer[] = [0, 1, 2].map((variant) => {
  const record = openingRecruit('Mercer', { seed: variant + 5, points: 0, kills: 0 });
  return { record: starfarerRecord(record, 'Mercer')!, gun: { foundry: 'Jovian', variant: variant * 2, sight: 0 } };
});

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
  const { run } = flight('?operation=hold&seed=7031', undefined, [lead, second]).land(OPTIONS);
  assert.deepEqual([run.p.hp, run.soldier?.maxHp, run.soldier?.bionicArm], [110, 110, true]);
  assert.deepEqual(run.armory?.perks, ['Momentum']);
  assert.equal(run.squad!.mates.length, 1);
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
  const squad = { ...run.squad!, me: 0, out: true, mates: [] };
  const paid = (
    outcome: 'out' | 'left' | 'down',
    phase: 'locked' | 'gone',
    whose: typeof company | null = company,
    out = true,
  ) => {
    const sortie = { ...run.sortie!, outcome, finds, credits: 15, exit: { ...run.sortie!.exit, phase } };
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
  assert.deepEqual(paid('left', 'gone'), { credits: 35, alloy: 0, shards: 10, weapon: 0 });
  assert.deepEqual(paid('down', 'locked'), { credits: 0, alloy: 0, shards: 10, weapon: 0 });
  assert.equal(paid('out', 'gone', company, false)?.weapon, 0, 'nobody of theirs brought it out');
  assert.equal(paid('out', 'gone', null), undefined, 'one the page plays by itself pays nothing');
  const fought = flight('?operation=conquest&at=calyx/battle-reef&level=2').land(OPTIONS).run,
    conquest = {
      ...fought.conquest!,
      outcome: 'out' as const,
      finds,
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
  const { mission, first } = landed();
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
  assert.deepEqual([over.how, 'machine' in over && over.machine, over.seconds], ['down', 100, run.hold!.t]);
  const again = mission.tick({ acts: [{ retry: false }] })!;
  assert.notEqual(again.odds, first.odds);
  assert.equal(again.run.hold!.phase, 'ready');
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

test('the player who goes on as another in Last Stand is that soldier from then on', () => {
  const mission = flight('?operation=hold&seed=7031&level=4', undefined, squad);
  mission.land(OPTIONS);
  // The player stands and does nothing: hurt until the shared revives are gone, and down once more.
  const last = until(mission, {}, ({ run: { squad: now, hold } }) => !!hold!.outcome || (!now!.charges && !!now!.fall));
  const stands = last.run.squad!.mates.find(({ fall }) => !fall)!;
  assert.ok(stands, 'somebody is on their feet');
  const { run } = mission.tick({ acts: [{ take: stands.slot }] })!;
  assert.equal(run.squad!.me, stands.slot);
  assert.equal(fieldIdentity(run.profile).soldier, squad[stands.slot]!.record);
});
