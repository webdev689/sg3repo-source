import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OrbitDialogue } from '../mission/dialogue.ts';
import { ShiftLog } from '../mission/operations/expeditionLog.ts';
import { planExpedition } from '../mission/operations/expeditionPlan.ts';
import { calls } from '../platform/lastShiftCalls.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import type { ExpeditionState } from '../rules/operation.ts';
import { SpeechTrack } from './speechTrack.ts';

for (const seed of [1, 2, 3]) {
  const plan = planExpedition(seed, 2);
  test('at ' + plan.site + ' the people are voiced, each line for its own time, and the papers are silent', () => {
    const log = new ShiftLog(),
      dialogue = new OrbitDialogue();
    const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
    const track = new SpeechTrack((line) => sent.push(line));
    const exit = { ...plan.exit, radius: 8, phase: 'locked' as const, span: 0, clock: 0 };
    const read = (tick: number, hidden = false) => {
      const t = tick / 10;
      const expedition: ExpeditionState = {
        ...{ t, powered: t >= 14, recovered: t >= 24, opened: t >= 34, shortcut: false },
        ...{ finds: [], charge: null, warning: null, use: null, outcome: t >= 80 ? 'left' : null },
        exit: { ...exit, phase: t >= 60 ? 'arriving' : t >= 24 ? 'ready' : 'locked' },
      };
      const note = log.read(plan, { t, dead: false, expedition });
      const run = { step: 'operation', age: t, t, dead: false, profile: {}, expedition, note } as MissionState;
      const current = dialogue.read(run, hidden);
      track.follow({ ...run, note: current.note }, hidden);
      return current;
    };
    const { entry, opened, leaving } = calls[plan.site];
    for (let tick = 0; tick <= 350; tick++) read(tick);
    // Behind the menu the recording falls silent. It goes on from the same place in the line.
    read(351, true);
    assert.equal(sent.at(-1)?.line, null);
    read(352);
    assert.equal(sent.at(-1)?.line?.text, opened[0]![2]);
    assert.ok(Math.abs(sent.at(-1)!.offset - 1.2) < 0.11);
    for (let tick = 353; tick < 800; tick++) read(tick);
    const spoken = sent.flatMap(({ line }) => (line ? [line] : []));
    const told = [...entry, ...opened, ...leaving];
    assert.deepEqual(
      spoken.filter((line, i) => line.text !== spoken[i - 1]?.text).map((line) => [line.speaker, line.text]),
      told.map(([, who, words]) => [who, words]),
    );
    for (const line of spoken) {
      const [seconds] = told.find(([, , words]) => words === line.text)!;
      assert.ok(Math.abs(line.duration - seconds) < 1e-6);
      assert.equal(line.channel, opened.some(([, , words]) => words === line.text) ? 'recording' : 'radio');
    }
    assert.equal(read(800).note, null);
    assert.equal(sent.at(-1)?.line, null);
  });
}
