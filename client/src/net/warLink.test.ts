import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { WarLink, warOf } from './warLink.ts';

const war = warWith({
  region: 'juniper/sower-fen',
  attacker: 'Lattice',
  defender: 'Jovian',
});

test('the war is asked for on deck, each minute, and again once a mission has moved it', async () => {
  let asked = 0,
    now = 5000,
    answer: Record<string, unknown> | null = { ...war };
  const link = new WarLink(
    { war: () => Promise.resolve((asked++, answer)) },
    { now: () => now } as ConstructorParameters<typeof WarLink>[1],
    // A page's clock counts from when it opened, and the war's from the day everyone has.
    () => HOUR_NOW * 3_600_000 + 1_795_000 + now,
  );
  const passes = async (onDeck: boolean, seconds: number) => {
    now += seconds * 1000;
    link.frame(onDeck);
    await new Promise(setImmediate);
  };
  await passes(false, 0);
  assert.deepEqual([asked, link.war], [0, null]);
  await passes(true, 0);
  assert.equal(link.war!.fronts[0]!.region, 'juniper/sower-fen');
  assert.equal(link.hour, HOUR_NOW + 0.5);
  await passes(true, 30);
  assert.equal(asked, 1);
  answer = null;
  await passes(true, 31);
  assert.deepEqual([asked, link.war!.hour], [2, HOUR_NOW], 'no answer leaves the war as it was');
  link.stale();
  await passes(true, 1);
  assert.equal(asked, 3);
});

test('what is left of a front is by the war’s hour and not by a device’s clock that is hours off', async () => {
  for (const ahead of [-7.25, -0.5, 0, 0.75, 7.25]) {
    const time = { today: (HOUR_NOW + 0.5 + ahead) * 3_600_000 };
    const link = new WarLink(
      { war: () => Promise.resolve({ ...war }) },
      { now: () => 0 } as ConstructorParameters<typeof WarLink>[1],
      () => time.today,
    );
    link.frame(true);
    await new Promise(setImmediate);
    const heard = link.hour - HOUR_NOW;
    assert.ok(heard >= 0 && heard <= 1, `a clock ${ahead} hours ahead reads ${heard} into the hour`);
    if (Math.abs(ahead) <= 0.5) assert.equal(heard, 0.5 + ahead, 'one that may be right is as it is');
    time.today += 1_800_000;
    assert.ok(Math.abs(link.hour - HOUR_NOW - heard - 0.5) < 1e-6, 'and it goes on by it');
  }
});

/** A page's war at `time.passed` hours past its first, on a device whose clock is `time.ahead` hours off: how far into
 *  it the page has it once the accounts are heard, which is after `time.wait`. */
function pageAt(time: { passed: number; ahead: number; wait?: Promise<void> }) {
  const link = new WarLink(
    {
      war: async () => {
        const hour = HOUR_NOW + Math.floor(time.passed);
        await time.wait;
        return { ...war, hour };
      },
    },
    { now: () => 0 } as ConstructorParameters<typeof WarLink>[1],
    () => (HOUR_NOW + time.passed + time.ahead) * 3_600_000,
  );
  return async () => {
    link.stale();
    link.frame(true);
    await new Promise(setImmediate);
    return link.hour - HOUR_NOW;
  };
}
const near = (read: number, right: number) => assert.ok(Math.abs(read - right) < 1e-6, `${read} for ${right}`);

test('a device’s clock that is right is gone by from the next answer, whatever was heard before', async () => {
  const time: Parameters<typeof pageAt>[0] = { passed: 0.25, ahead: 5 },
    read = pageAt(time);
  assert.equal(await read(), 1);
  // It is set right while the page is open.
  Object.assign(time, { passed: 0.5, ahead: 0 });
  near(await read(), 0.5);
  // It sleeps with an answer on its way.
  let wake = () => undefined as void;
  time.wait = new Promise((done) => (wake = done));
  await read();
  time.passed = 4.75;
  wake();
  await new Promise(setImmediate);
  delete time.wait;
  near(await read(), 4.75);
});

test('a device’s clock that is less than an hour off comes to the war’s hour and stays with it', async () => {
  for (const ahead of [-0.6, 0.6]) {
    const time = { passed: 0, ahead },
      read = pageAt(time);
    for (let minute = 0, was = 0; minute < 180; minute++) {
      time.passed = minute / 60;
      const now = await read();
      assert.ok(now >= was - 0.02, `${ahead} ahead, ${minute} minutes on: ${now} after ${was}`);
      if (minute >= 60) assert.ok(Math.abs(now - time.passed) < 0.02, `${ahead} ahead, ${minute} minutes on: ${now}`);
      was = now;
    }
  }
});

test('what is no war of this map is none', () => {
  assert.ok(warOf({ ...war }));
  for (const other of [
    {},
    { ...war, held: 'CJ' },
    { ...war, fronts: [{ ...war.fronts[0], region: 'raum/sol-court' }] },
    { ...war, news: null },
  ])
    assert.equal(warOf(other), null);
});

test('a later poll of an older account snapshot cannot reopen the previous front or roll back a result', async () => {
  let answer: Record<string, unknown> = { ...war, version: 9 };
  const link = new WarLink({ war: () => Promise.resolve(answer) }, { now: () => 0 } as ConstructorParameters<
    typeof WarLink
  >[1]);
  const poll = async (next: Record<string, unknown>) => {
    answer = next;
    link.stale();
    link.frame(true);
    await new Promise(setImmediate);
    return link.war;
  };
  const current = await poll(answer);
  for (const stale of [
    { ...war, version: 8, fronts: [] },
    { ...war, hour: war.hour - 1, version: 12, fronts: [] },
    { ...war, version: 9, news: [null] },
  ])
    assert.equal(await poll(stale), current);
  assert.equal((await poll({ ...war, version: 10, fronts: [] }))?.fronts.length, 0);
});

test('the chart refuses malformed territory, objectives and history before rendering', () => {
  const [active] = war.fronts;
  for (const change of [
    { hour: -1 },
    { version: -1 },
    { version: 9.5 },
    { held: '?' + war.held.slice(1) },
    { news: [null] },
    { news: [{ at: war.hour, place: 'lost', what: 'arrived', by: 'Lattice', from: null }] },
    { recent: null },
    { axis: { planet: 'lost' } },
    { rests: [] },
    { vigor: Infinity },
    { fronts: [active, active] },
    ...[
      { bar: 2 },
      { bar: NaN },
      { opened: war.hour + 1 },
      { attacker: 'ghost' },
      { pushed: null },
      { ends: 'now' },
    ].map((part) => ({ fronts: [{ ...active, ...part }] })),
  ])
    assert.equal(warOf({ ...war, ...change }), null, JSON.stringify(change));
});

test('invalid regional history cannot create orders or discard a healthy map', () => {
  const region = 'nacre/east-pier';
  const fort = { post: 0, owner: 'Jovian', until: HOUR_NOW + 72 };
  const field = { sites: [fort], wrecks: [HOUR_NOW + 1], craters: [], crossing: HOUR_NOW + 3 };
  const read = (snapshot: unknown) => warOf({ ...war, battlefields: snapshot });
  assert.deepEqual(read({ [region]: field })?.battlefields, { [region]: field });
  for (const bad of [
    null,
    [],
    { 'missing/ground': field },
    { [region]: null },
    { [region]: { ...field, sites: [fort, fort] } },
    { [region]: { ...field, craters: [HOUR_NOW + 50] } },
    { [region]: { ...field, sites: [{ ...fort, owner: 'Lattice' }] } },
    { [region]: { ...field, wrecks: [1, 2, 3, 4].map((n) => HOUR_NOW + n) } },
    { [region]: { ...field, crossing: HOUR_NOW + 7 } },
  ]) {
    const report = read(bad);
    assert.ok(report);
    assert.equal(report.battlefields, undefined);
  }
});
