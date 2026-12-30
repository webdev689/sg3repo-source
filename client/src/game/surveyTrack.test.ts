import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airframe, breachArc, convoyAt, groundBurst } from '../mission/field/conflictClock.ts';
import { combatant, fronts } from '../mission/field/fronts.ts';
import { survey, surveyTime } from '../mission/field/survey.ts';
import type { SurveyCue } from '../platform/soundSaid.ts';
import { runAt, scene, shellAt } from './shellForTests.ts';

test('starting a new game follows the visible fire, escort, road, and breach in both camera modes', () => {
  for (const steady of [false, true]) {
    const { shell, score, clear } = shellAt('account');
    shell.prefs = { ...shell.prefs, steady };
    const peaks = new Map<SurveyCue['id'], { age: number; gain: number }>();
    for (let tick = 0; tick < 1080; tick++) {
      const age = tick / 60;
      clear();
      shell.stepped(runAt('survey', { age }), tick ? [] : [scene('survey', 'account')]);
      if (!tick) assert.deepEqual(score[0], { kind: 'cue', name: 'survey' });
      const camera = survey(surveyTime(age, steady));
      const bearing = ({ x, z }: { x: number; z: number }) =>
        Math.sin(Math.atan2(x - camera.x, camera.z - z) - camera.yaw);
      for (const command of score) {
        if (command.kind !== 'survey') continue;
        for (const { id, gain, pan, offset } of command.cues) {
          if ((peaks.get(id)?.gain ?? 0) < gain) peaks.set(id, { age, gain });
          assert.ok(gain > 0 && gain < 0.55 && Math.abs(pan) <= 1);
          if (id === 'orbit.convoy' || id.startsWith('panther.')) {
            const source = id === 'orbit.convoy' ? airframe(age, 12) : convoyAt(age, 1);
            assert.ok(offset !== undefined && offset >= 0 && Math.sign(pan) === Math.sign(bearing(source)));
          } else if (id === 'hull.wireSnap') assert.ok(breachArc.age(age) < 0.05);
          else if (id === 'orbit.blast') assert.ok([0, 1, 2].some((j) => groundBurst(age, 0, j).age < 0.05));
          else {
            const front = fronts[0];
            const firing = Array.from({ length: front.units }, (_unused, i) => combatant(front, i, age));
            assert.ok(
              firing.some(({ team, shot }) => team === (id === 'orbit.auto' ? 2 : 0) && shot >= 0 && shot < 0.05),
            );
          }
        }
      }
    }
    assert.equal(peaks.size, 7);
    assert.ok(Math.abs(peaks.get('orbit.convoy')!.age - 4.5) < 0.25);
    assert.ok(Math.abs(peaks.get('panther.drive')!.age - 11.4) < 0.4);
    assert.ok(peaks.get('hull.wireSnap')!.age >= 14);
  }
});

test('a pause, repeated tick, seek or skip cannot replay a missed barrage', () => {
  const { shell, score, clear } = shellAt('survey', { age: 4 });
  clear();
  shell.stepped(runAt('survey', { age: 4 }), []);
  shell.stepped(runAt('survey', { age: 11.4, paused: true }), []);
  assert.ok(!score.some(({ kind }) => kind === 'survey'));
  shell.stepped(runAt('survey', { age: 11.4 }), []);
  const command = score.find(({ kind }) => kind === 'survey');
  assert.ok(command?.kind === 'survey');
  const motor = command.cues.find(({ id }) => id === 'panther.drive');
  assert.ok(motor && motor.offset! > 2 && command.cues.length < 6);
  clear();
  shell.stepped(runAt('descent', { age: 0 }), [scene('descent', 'survey')]);
  assert.ok(!score.some(({ kind }) => kind === 'survey'));
  assert.ok(score.some((cue) => cue.kind === 'cue' && cue.name === 'wreck'));
});
