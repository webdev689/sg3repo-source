import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, report, step, type Front, type War } from '../../../shared/war/war.ts';
import { Warp } from './warp.ts';

test('a vessel that moves streaks from the planet it leaves to the one it comes to, under cover', () => {
  const warp = new Warp();
  assert.equal(warp.frame('', 'Raum', 0, false), false, 'seen first, it is where it is');
  assert.equal(warp.frame('', 'Kestrel', 0.02, false), true);
  assert.deepEqual([warp.active, warp.outside, warp.berth, warp.streaks], [true, 'Raum', '', 0]);
  let changed = 0;
  for (let i = 0; i < 400 && warp.active; i++) {
    const before = warp.outside;
    assert.equal(warp.frame('', 'Kestrel', 0.01, false), false, 'it leaves once');
    if (warp.outside !== before) {
      changed++;
      assert.equal(warp.streaks, 1, 'nothing outside shows as the planet changes');
    }
  }
  assert.deepEqual([changed, warp.active, warp.berth, warp.streaks], [1, false, 'Kestrel', 0]);
});

test('boarding another vessel, coming back on deck and a steady view have no streaks', () => {
  const warp = new Warp();
  warp.frame('', 'Raum', 0, false);
  assert.equal(warp.frame('Harrow', 'Nacre', 0.02, false), false);
  assert.equal(warp.outside, 'Nacre');
  warp.frame(null, 'Nacre', 0.02, false);
  assert.equal(warp.frame('Harrow', 'Tern', 0.02, false), false);
  assert.equal(warp.frame('Harrow', 'Rusk', 0.02, true), true);
  assert.deepEqual([warp.active, warp.outside, warp.streaks], [true, 'Rusk', 0], 'at once, with none round it yet');
  warp.frame('Harrow', 'Rusk', 1.5, true);
  assert.equal(warp.streaks, 0);
  // A leader who warps takes those aboard along, and one who leaves the deck during it is not shown the rest.
  assert.equal(warp.frame('Harrow', 'Mire', 0.02, false), true);
  warp.frame(null, 'Mire', 0.5, false);
  assert.equal(warp.active, false);
});

const arrival = step(begin(480000), 480018);
const told = (war: War, hour = war.hour) => ({ war, hour, pledge: null });
const before = [0, 0, 0, 0, 1];
const taken = [1, 1, 1, 0, 1];

function defend(war: War, { region, opened }: Front) {
  for (let i = 0; i < 60 && war.fronts.some((front) => front.region === region); i++) {
    war = report(war, {
      region,
      opened,
      id: `${region}-${opened}-${i}`,
      level: 4,
      out: true,
      pledges: ['Crimson'],
    }).war;
  }
  assert.ok(!war.fronts.some((front) => front.region === region));
  return war;
}

test('Brindle changes with the shared war and keeps captured ground across return visits', () => {
  const warp = new Warp();
  warp.frame('', 'Brindle', 0, false);
  assert.deepEqual(warp.window(told(arrival)), {
    planet: 'Brindle',
    steady: false,
    hour: arrival.hour,
    elapsed: 0,
    present: true,
    firing: true,
    regions: before,
  });
  const later = step(arrival, arrival.hour + 12);
  const view = warp.window(told(later))!;
  assert.equal(view.elapsed, 43200);
  assert.ok(view.regions.slice(0, 3).every((value) => Math.abs(value - 0.425) < 1e-10));
  const clock = told(later, later.hour + 0.25);
  assert.equal(warp.window(clock)!.regions, view.regions);
  const visitor = new Warp();
  visitor.frame('Venture', 'Brindle', 0, false);
  assert.deepEqual(visitor.window(clock), warp.window(clock));
  assert.equal(visitor.window(clock)!.elapsed, 44100);
  const conquered = step(later, arrival.hour + 24);
  assert.deepEqual(warp.window(told(conquered)), {
    planet: 'Brindle',
    steady: false,
    hour: conquered.hour,
    elapsed: 0,
    present: false,
    firing: false,
    regions: taken,
  });
  warp.frame(null, '', 0, false);
  warp.frame('', 'Brindle', 0, false);
  assert.deepEqual(warp.window(told(conquered)), visitor.window(told(conquered)));
  // A later mission frees Canvas Road. The remaining changes survive.
  const retake = step(conquered, 480243);
  const front = retake.fronts.find((each) => each.region === 'brindle/canvas-road')!;
  assert.equal(front.attacker, null);
  assert.deepEqual(warp.window(told(retake))!.regions, taken);
  assert.deepEqual(warp.window(told(defend(retake, front)))!.regions, [0, 1, 1, 0, 1]);
});

test('a regular incursion changes the ground without bringing a second Axis', () => {
  const warp = new Warp();
  warp.frame('', 'Rusk', 0, false);
  const raid = arrival.fronts.find(({ region }) => region === 'rusk/battery-hill')!;
  const view = warp.window(told(arrival))!;
  assert.ok(!view.present && !view.firing && view.elapsed === 0);
  assert.deepEqual(view.regions, [0, 0, 0, 0, 0, 0.85 * (2 * raid.bar - 1)]);
  const saved = warp.window(told(defend(arrival, raid)))!;
  assert.ok(saved.regions.every((value) => !value));
});

test('a stale report expires without awarding territory, and an updated report can confirm it', () => {
  const warp = new Warp();
  warp.frame('', 'Brindle', 0, false);
  const stale = step(arrival, arrival.hour + 23);
  const end = stale.axis!.until;
  const last = warp.window(told(stale, end - 0.01))!;
  assert.ok(last.firing && last.regions[0]! > 0.8);
  const expired = warp.window(told(stale, end))!;
  assert.ok(!expired.present && !expired.firing);
  assert.equal(expired.elapsed, 0);
  assert.deepEqual(expired.regions, before);
  assert.deepEqual(warp.window(told(step(stale, end)))!.regions, taken);
});

test('the bridge shows the Axis until the last assault is defended, then clears it immediately', () => {
  const warp = new Warp();
  warp.frame('', 'Brindle', 0, false);
  const fronts = arrival.fronts.filter((front) => front.region.startsWith('brindle/'));
  assert.equal(fronts.length, 3);
  const remaining = fronts.slice(0, 2).reduce(defend, arrival);
  const active = warp.window(told(remaining))!;
  assert.ok(active.present && active.firing);
  const saved = defend(remaining, fronts[2]!);
  assert.equal(saved.axis, null);
  const quiet = warp.window(told(saved))!;
  assert.ok(!quiet.present && !quiet.firing);
  assert.equal(quiet.elapsed, 0);
  assert.deepEqual(quiet.regions, before);
  assert.equal(warp.window(told(step(saved, saved.hour + 1)))!.present, false);
});

test('only a settled, reported planet with ground shows the war, following the host through steady jumps', () => {
  const warp = new Warp();
  const news = told(arrival, arrival.hour + 0.5);
  for (const planet of ['Raum', 'Aurum', 'Unknown']) {
    warp.frame(planet, planet, 0, false);
    assert.equal(warp.window(news), undefined);
  }
  for (const steady of [false, true]) {
    warp.frame('', 'Nacre', 0, steady);
    assert.equal(warp.window(news)!.present, false);
    warp.frame('Harrow', 'Brindle', 0, steady);
    assert.equal(warp.window(null), undefined);
    assert.equal(warp.window(news)!.firing, true);
    warp.frame('Harrow', 'Nacre', 1, steady);
    assert.equal(warp.window(news), undefined);
    warp.frame('Harrow', 'Nacre', 4, steady);
    assert.equal(warp.window(news)!.present, false);
    warp.frame('Harrow', 'Brindle', 1, steady);
    warp.frame('Harrow', 'Brindle', 3, steady);
    assert.equal(warp.outside, 'Brindle');
    const during = warp.skyTime(news.hour);
    assert.equal(during, steady ? 0 : news.hour * 3600);
    assert.equal(warp.window(news), undefined);
    warp.frame('Harrow', 'Brindle', 1, steady);
    assert.equal(warp.skyTime(news.hour), during);
    assert.equal(warp.window(news)!.steady, steady);
    assert.equal(warp.window(news)!.elapsed, 1800);
    warp.frame(null, 'Brindle', 0, steady);
    assert.equal(warp.window(news), undefined);
  }
});
