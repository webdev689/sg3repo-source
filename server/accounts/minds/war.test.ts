import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { ACTS, attackerCue, CUES, planetCue } from '../../../shared/minds/cues.ts';
import { LIVE } from '../../../shared/minds/live.ts';
import { whose } from '../../../shared/minds/people.ts';
import { GROUND } from '../../../shared/war/territory.ts';
import { begin, type Front, type News, type War } from '../../../shared/war/war.ts';
import { HOUR } from '../limits.ts';
import { DAWN, fleet, inside } from './mindsForTests.ts';
import { mindsTurn, type WarNote } from './turn.ts';

const timeOf = (hour: number) => hour * HOUR;

/** Commanders who do nothing, and a war that is whatever a test says at each hour. */
function theatre() {
  const all = fleet();
  const { database, watch } = all;
  const stored = async () =>
    (await database.prepare('SELECT version,body FROM war').first<{ version: number; body: string }>())!;
  async function turn(hour: number, war: War) {
    await database
      .prepare('INSERT OR REPLACE INTO war(id,version,body) VALUES (1,?1,?2)')
      .bind(hour, JSON.stringify(war))
      .run();
    await watch(hour);
    assert.equal(await mindsTurn(database, timeOf(hour)), true);
  }
  return { ...all, stored, turn };
}

const told = (text: string, act: number) =>
  inside(text, (mind) => mind.scenes().filter((scene) => scene.act === act)).map(({ when, came, cues }) => [
    ...[when, came, cues],
  ]);

test('the galaxy is surprised by every front as it moved, and by how those that are over ended', async () => {
  const { turn, row, stored } = theatre();
  const war = begin(DAWN - 1);
  const [pushed, still, held, quiet] = war.fronts as [Front, Front, Front, Front];
  await turn(DAWN, { ...war, hour: DAWN });
  const note = JSON.parse((await row('war'))!.note) as WarNote;
  assert.equal(note.fronts![pushed.region]!.ends, pushed.ends);
  const after = (front: Front, over: Partial<Front>) => ({ ...front, ...over });
  const news: News[] = [{ at: DAWN, what: 'took', place: held.region, by: held.attacker, from: held.defender }];
  const next: War = {
    ...{ ...war, hour: DAWN + 2, news },
    fronts: [
      after(pushed, { bar: pushed.bar + 0.05, pushed: { ...pushed.pushed, Crimson: 60 } }),
      after(still, {}),
      ...war.fronts.slice(3).filter((front) => front !== quiet),
    ],
  };
  await turn(DAWN + 2, next);
  const { body } = (await row('war'))!;
  const scenes = new Map(told(body, ACTS.TIDE).map((scene) => [(scene[2] as number[])[0], scene]));
  const cues = (front: Front, ...more: number[]) => [
    ...[planetCue(front.region), attackerCue(war, front.region), CUES.GONE_SO_FAR + Math.floor(front.bar * 4), ...more],
  ];
  const near = (came: readonly number[], right: readonly number[]) =>
    came.every((part, kind) => Math.abs(part - right[kind]!) < 1e-4);
  // A twentieth of the way in two hours is half of all it could be.
  const [, came, found] = scenes.get(planetCue(pushed.region)) as [number, number[], number[]];
  assert.ok(near(came, [0, 0.5, 0]), came.join());
  assert.deepEqual(found, cues(pushed, CUES.PEOPLED));
  assert.deepEqual(scenes.get(planetCue(held.region))?.slice(1), [[0, 1, 0], cues(held)], 'the news says it fell');
  const gone = scenes.get(planetCue(quiet.region)) as [number, number[], number[]];
  assert.deepEqual(gone[2], cues(quiet));
  assert.equal(gone[1][1], 0, 'and nothing says that this one did');
  assert.ok(
    inside(body, (mind) => mind.links()).some(({ act, cue }) => act === ACTS.TIDE && cue === CUES.EMPTY),
    'nobody was at the one that stood still',
  );
  assert.equal(
    inside(body, (mind) => mind.times(ACTS.TIDE)),
    war.fronts.length,
  );
  assert.deepEqual(await stored(), { version: DAWN + 2, body: JSON.stringify(next) }, 'and changes nothing in the war');
});

test('a front that is thrown back is a loss, as one that was held is for who came, and it sleeps on it', async () => {
  const { turn, row } = theatre();
  const war = begin(DAWN - 1);
  const [back, steadied, held] = war.fronts as [Front, Front, Front];
  await turn(DAWN, { ...war, hour: DAWN });
  const news: News[] = [{ at: DAWN, what: 'held', place: held.region, by: held.defender, from: held.attacker }];
  await turn(DAWN + 1, {
    ...{ ...war, hour: DAWN + 1, news },
    fronts: [
      { ...back, bar: back.bar - 0.02 },
      { ...steadied, steady: DAWN + 8 },
    ],
  });
  const { body } = (await row('war'))!;
  const scenes = new Map(told(body, ACTS.TIDE).map((scene) => [(scene[2] as number[])[0], scene]));
  const [, thrown] = scenes.get(planetCue(back.region)) as [number, number[]];
  assert.ok(Math.abs(thrown[0]! - 0.4) < 1e-4 && thrown[1] === 0, thrown.join());
  assert.deepEqual(scenes.get(planetCue(held.region))?.[1], [1, 0, 0]);
  assert.ok(
    (scenes.get(planetCue(steadied.region))?.[2] as number[]).includes(CUES.PEOPLED),
    'whoever holds the Lattice where it is was there',
  );
  const nights = (text: string) => inside(text, (mind) => mind.scenes().map((scene) => scene.nights));
  assert.ok(nights(body).every((slept) => slept === 0));
  await turn(DAWN + 24, { ...war, hour: DAWN + 24, fronts: [] });
  const rested = inside((await row('war'))!.body, (mind) => mind.scenes().filter(({ when }) => when === DAWN + 1));
  assert.ok(rested.length && rested.every((scene) => scene.nights === 1));
});

test('a front about to be decided is another thing than the same front with days to go', async () => {
  const { turn, row } = theatre();
  const war = begin(DAWN - 1);
  const [front] = war.fronts as [Front];
  await turn(DAWN, { ...war, fronts: [{ ...front, ends: DAWN + 6 }] });
  await turn(DAWN + 1, { ...war, fronts: [{ ...front, ends: DAWN + 6 }] });
  const ends = inside((await row('war'))!.body, (mind) =>
    mind.links().filter(({ act, cue }) => act === ACTS.TIDE && cue === CUES.ENDS),
  );
  assert.equal(ends.length, 1);
});

/** Three places of the Lattice: one it took, one it was thrown out of and one that was held against it, and one that is
 *  news of the hour begun. */
const [took, lost, held, later] = [...new Map(GROUND.map((region) => [planetCue(region), region])).values()] as [
  ...[string, string, string, string],
  ...string[],
];
const news = (hour: number): News[] => [
  { at: hour, what: 'took', place: later, by: 'Lattice', from: 'Crimson' },
  { at: hour - 1, what: 'saved', place: lost, by: 'Jovian', from: 'Crimson' },
  { at: hour - 1, what: 'took', place: took, by: 'Lattice', from: 'Crimson' },
  { at: hour - 1, what: 'held', place: held, by: 'Dorset', from: 'Lattice' },
  { at: hour - 1, what: 'held', place: later, by: 'Dorset', from: 'Crimson' },
  { at: hour - 2, what: 'took', place: later, by: 'Lattice', from: 'Crimson' },
];
function live(context: TestContext) {
  LIVE.lattice = true;
  context.after(() => {
    LIVE.lattice = false;
  });
}

test('the Lattice learns nothing, and nothing of it is written, until the owner lets it', async () => {
  assert.deepEqual(LIVE, { lattice: false, ageing: false });
  const { turn, row, stored } = theatre();
  const war = { ...begin(DAWN - 1), news: news(DAWN) };
  for (const hour of [DAWN, DAWN + 1]) await turn(hour, war);
  assert.equal(await row('lattice'), undefined);
  assert.deepEqual(await stored(), { version: DAWN + 1, body: JSON.stringify(war) });
});

test('let, it learns where its attacks do well, each once, and says so in the war by half to twice', async (context) => {
  live(context);
  const { turn, row, stored } = theatre();
  const war = { ...begin(DAWN - 1), news: news(DAWN) };
  await turn(DAWN, war);
  const { body, hour } = (await row('lattice'))!;
  const lattice = CUES.ATTACKER;
  assert.equal(hour, DAWN);
  assert.deepEqual(told(body, ACTS.STRIKES), [
    [DAWN - 1, [1, 0, 0], [planetCue(held), lattice]],
    [DAWN - 1, [0, 1, 0], [planetCue(took), lattice]],
    [DAWN - 1, [1, 0, 0], [planetCue(lost), lattice]],
  ]);
  const { version, body: kept } = await stored();
  const { favours, ...rest } = JSON.parse(kept) as War;
  assert.deepEqual([version, rest], [DAWN + 1, JSON.parse(JSON.stringify(war))], 'whoever had read it reads it again');
  assert.ok(favours![took]! > 1 && favours![lost]! < 1 && favours![held]! < 1, JSON.stringify(favours));
  assert.equal(favours![later], undefined, 'nothing of where it has not been yet');
  assert.ok(Object.entries(favours!).every(([region, one]) => GROUND.includes(region) && one >= 0.5 && one <= 2));
  assert.ok(!inside(body, (mind) => mind.links()).some(({ cue }) => whose(cue) !== null));

  // An hour with no news of it leaves both as they are.
  await turn(DAWN + 1, { ...rest, news: [], favours: favours! });
  assert.equal((await stored()).version, DAWN + 1);
  assert.equal((await row('lattice'))!.body, body);

  await turn(DAWN + 24, { ...rest, news: [], favours: favours! });
  const rested = inside((await row('lattice'))!.body, (mind) => mind.scenes().map(({ nights }) => nights));
  assert.deepEqual(rested, [1, 1, 1], 'and the night is slept');
});

test('what the Axis does is no luck of the Lattice’s own, where the hour itself settles its front', async (context) => {
  live(context);
  const { turn, row } = theatre();
  const war = begin(DAWN - 1);
  const [own] = war.fronts.filter(({ attacker }) => attacker === 'Lattice') as [Front];
  const place = GROUND.find((region) => planetCue(region) !== planetCue(own.region))!;
  const axis = { planet: place.split('/')[0]!, until: DAWN + 99, took: 0 };
  const fronts = [own, { ...own, region: place }];
  await turn(DAWN, { ...war, axis, fronts });
  // Both fall in the step of the next hour, before its turn, and are news of that hour. The Axis goes home.
  const news = [own.region, place].map((region): News => ({
    ...{ at: DAWN + 1, what: 'took', place: region, by: 'Lattice', from: 'Dorset' },
  }));
  for (const hour of [DAWN + 1, DAWN + 2, DAWN + 3]) await turn(hour, { ...war, axis: null, fronts: [], news });
  const foes = new Map(told((await row('lattice'))!.body, ACTS.STRIKES).map(([, , cues]) => cues as [number, number]));
  assert.deepEqual(
    foes,
    new Map([
      [planetCue(own.region), CUES.ATTACKER],
      [planetCue(place), CUES.ATTACKER + 1],
    ]),
  );
  assert.equal(
    inside((await row('lattice'))!.body, (mind) => mind.times(ACTS.STRIKES)),
    2,
    'each once',
  );
});
