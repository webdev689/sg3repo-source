import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRIDGE_MOUTH, BRIDGE_Z } from '../../platform/vessel.ts';
import { tiersOf, withLevel } from '../../platform/vesselModules.ts';
import { watchStations } from '../../platform/watchStations.ts';
import { jambs, pressureMotors } from './pressureDoors.ts';
import { deckWatch, type WatchPost } from './watch.ts';

const full = 63;
const feet = ({ x, z, yaw }: WatchPost) => [x, z, yaw];

test('the watch uses the supplied roster and keeps every existing route when a berth fills', () => {
  assert.deepEqual(deckWatch(0, full, 0), []);
  assert.deepEqual(deckWatch(1, full, NaN), []);
  for (const count of [1, 2, 3, 4, 6, 8]) {
    for (let t = 0; t < 144; t += 3) {
      const crew = deckWatch(count, full, t);
      assert.equal(crew.length, count);
      assert.deepEqual(crew.map(feet), deckWatch(8, 0, t).slice(0, count).map(feet));
      crew.forEach((person, i) => assert.equal(person.index, i));
    }
  }
});

test('all eight recruits cross both thresholds in both directions with room to pass, turning clear of the table and pads', () => {
  const crossings = Array.from({ length: 8 }, () => new Set<string>());
  const doors = pressureMotors();
  let before = deckWatch(8, full, 0);
  for (let tick = 1; tick <= 144 * 10; tick++) {
    const crew = deckWatch(8, full, tick / 10);
    const gaps = doors(0.1, crew);
    for (const person of crew) {
      const { index, x, z, action, yaw, distance } = person;
      const prev = before[index]!;
      assert.ok(Math.hypot(x - prev.x, z - prev.z) <= 0.16, 'no instantaneous travel, even on a new lap');
      assert.ok(Math.cos(yaw - prev.yaw) > 0.5, 'turn into and away from each station');
      assert.ok(person.age >= 0 && (action === 'walk') === (distance !== undefined));
      if (action === 'walk' && prev.action === 'walk') {
        const direction = Math.atan2(x - prev.x, prev.z - z);
        assert.ok(Math.cos(yaw - direction) > 0.7, 'pivot before striding away from the controls or a partner');
      }
      if (person.consoleTime !== undefined) {
        assert.ok(person.consoleTime >= 0 && person.consoleTime <= person.age);
        assert.ok(Math.abs(person.consoleTime - (prev.consoleTime ?? 0)) < 0.101, 'continuous reach');
      } else if (prev.consoleTime !== undefined) {
        assert.ok(prev.consoleTime < 0.101, 'release before stepping away');
      }
      for (let i = 0; i < index; i++) {
        const other = crew[i]!;
        assert.ok(Math.hypot(x - other.x, z - other.z) >= 1.4);
      }
      for (const [i, gate] of jambs.entries()) {
        if (Math.abs(z - gate) < 0.5) assert.ok(gaps[i]! > Math.abs(x) + 0.6, 'both leaves clear the recruit');
        const crossing = z < gate ? prev.z >= gate : prev.z < gate;
        if (crossing) crossings[index]!.add(gate + '/' + Math.sign(z - prev.z));
      }
      if (z < BRIDGE_MOUTH) {
        const radius = Math.hypot(x, z - BRIDGE_Z);
        assert.ok(radius >= 1.91 && radius <= 5.48, 'inside the bridge rail and outside the chart');
        for (const degrees of [-72, -36, 36, 72]) {
          const a = (degrees * Math.PI) / 180;
          assert.ok(Math.hypot(x - 4.75 * Math.sin(a), z - BRIDGE_Z + 4.75 * Math.cos(a)) > 0.9);
        }
      } else if (z <= 5.6) {
        assert.ok(Math.abs(x) <= 0.75, 'clear the lockers, both door frames and the crew desk');
        assert.equal(action, 'walk');
        assert.ok((z - prev.z) * x > 0, 'separate lanes for opposite directions');
      } else {
        assert.ok(Math.abs(x) <= 5.5 && z <= 20, 'inside the hangar rail and the Operations walls');
      }
    }
    before = crew;
  }
  for (const passed of crossings) assert.equal(passed.size, 4);
});

test('each real control is staffed only once fitted, for all 64 combinations of module levels', () => {
  const at = new Map<(typeof watchStations)[number], number>();
  for (let t = 0; t < 144; t++) {
    const recruit = deckWatch(1, full, t)[0]!;
    if (recruit.action !== 'work') continue;
    const station = watchStations.find((s) => s.x === recruit.x && s.z === recruit.z && s.yaw === recruit.yaw);
    assert.ok(station);
    at.set(station, t);
  }
  assert.equal(at.size, watchStations.length);
  for (const [station, t] of at) {
    for (let fitted = 0; fitted <= full; fitted++) {
      const recruit = deckWatch(1, fitted, t)[0]!;
      const active = tiersOf(fitted)[station.slot] >= station.tier;
      assert.equal(recruit.action, active ? 'work' : 'idle');
      assert.equal(recruit.station, active ? station.slot : undefined);
      assert.equal(recruit.consoleTime !== undefined, active);
    }
  }
});

test('a handover takes two, with one voice at a time and a pause before the reply', () => {
  for (const count of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const answers: WatchPost[] = [];
    let last = '';
    for (let tick = 0; tick < 144 * 4; tick++) {
      const crew = deckWatch(count, full, tick / 4);
      const talking = crew.filter((post) => post.action === 'talk');
      assert.ok(talking.length <= 1);
      const speaker = talking[0];
      if (!speaker) {
        last = '';
        continue;
      }
      const listener = crew[speaker.index ^ 1]!;
      assert.ok(listener && speaker.line && speaker.age < 3);
      assert.equal(listener.action, 'idle');
      assert.equal(listener.z, speaker.z);
      assert.equal(listener.yaw, -speaker.yaw);
      if (last !== speaker.line) {
        assert.equal(last, '', 'one voice finishes before the next');
        answers.push(speaker);
      }
      last = speaker.line;
    }
    const pairs = Math.floor(count / 2);
    assert.equal(answers.length, pairs * (count < 6 ? 4 : 2));
    assert.equal(new Set(answers.map((person) => person.line)).size, answers.length);
    for (let i = 0; i < answers.length; i += 2) assert.equal(answers[i]!.index ^ 1, answers[i + 1]!.index);
  }
  assert.match(deckWatch(2, full, 47)[0]!.line!, /hoist/);
  assert.doesNotMatch(deckWatch(2, 0, 47)[0]!.line!, /hoist/);
});

test('bridge handovers use the installed array and command gallery', () => {
  const report = (tier: number) => deckWatch(2, withLevel(0, 2, tier), 47 + 4 * 72)[0]!.line!;
  assert.match(report(1), /wrench/);
  assert.match(report(2), /sensor array/);
  assert.match(report(3), /command gallery/);
});
