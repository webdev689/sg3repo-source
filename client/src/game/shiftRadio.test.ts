import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OrbitDialogue } from '../mission/dialogue.ts';
import { ShiftLog } from '../mission/operations/expeditionLog.ts';
import { planExpedition } from '../mission/operations/expeditionPlan.ts';
import { calls } from '../mission/operations/shiftRadio.ts';
import { blurbPlan } from '../platform/blurbPlan.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import type { ExpeditionState } from '../rules/operation.ts';
import { SpeechTrack } from './speechTrack.ts';

for (const [seed, name] of [
  [1, 'S. Orr'],
  [2, 'M. Saye'],
  [3, 'B. Ren'],
] as const) {
  test(name + ' speaks once on the recorder between dispatch calls, with no voice on the terminal', () => {
    const plan = planExpedition(seed, 2);
    const log = new ShiftLog(),
      dialogue = new OrbitDialogue();
    const sent: Extract<ScoreCommand, { kind: 'blurb' }>[] = [];
    const track = new SpeechTrack((line) => sent.push(line));
    const state: ExpeditionState = {
      t: 0,
      powered: false,
      recovered: false,
      opened: false,
      shortcut: false,
      finds: [],
      charge: null,
      warning: null,
      use: null,
      outcome: null,
      exit: { ...plan.exit, radius: 8, phase: 'locked', span: 0, clock: 0 },
    };
    let snapshot = state;
    const read = (t: number, changes: Partial<ExpeditionState> = {}, hidden = false) => {
      snapshot = { ...snapshot, ...changes, t };
      const note = log.read(plan, { t, dead: false, expedition: snapshot });
      const run = {
        step: 'operation',
        age: t,
        t,
        dead: false,
        profile: {},
        expedition: snapshot,
        note,
      } as MissionState;
      const current = dialogue.read(run, hidden);
      track.follow({ ...run, note: current.note }, hidden);
      return current;
    };
    assert.equal(read(0).note, null);
    const first = read(1.5);
    assert.equal(first.note?.who, 'Dispatch');
    assert.match(first.say, /Dispatch/);
    assert.equal(read(2).say, '');
    assert.equal(sent.length, 1);
    assert.ok(read(8, { powered: true }).note);
    assert.equal(sent.at(-1)?.line, null);
    const ready = { ...state.exit, phase: 'ready' as const };
    assert.equal(read(14, { recovered: true, exit: ready }).note?.who, 'Crew roll');
    assert.equal(sent.length, 2);
    const { note } = read(20, { opened: true });
    assert.equal(note?.who, name);
    assert.equal(sent.at(-1)?.line?.text, note.text);
    read(20.4);
    assert.equal(sent.length, 3);
    read(21, {}, true);
    assert.equal(sent.at(-1)?.line, null);
    assert.equal(read(21.5).say, '');
    assert.equal(sent.at(-1)?.offset, 1.5);
    read(27, { exit: { ...ready, phase: 'arriving', span: 45, clock: 45 } });
    const spoken = sent.flatMap(({ line }) => (line ? [line] : []));
    assert.deepEqual(
      spoken.map((line) => [line.speaker, line.channel]),
      [
        ['Dispatch', 'radio'],
        [name, 'recording'],
        [name, 'recording'],
        ['Dispatch', 'radio'],
      ],
    );
    const site = calls[plan.site];
    for (const [i, [seconds, who, text]] of [site.entry, site.opened, site.opened, site.leaving].entries()) {
      const line = spoken[i]!;
      assert.equal(line.speaker, who);
      assert.equal(line.text, text);
      assert.ok(Math.abs(line.duration - seconds) < 1e-6);
      assert.ok(blurbPlan(line).grains.length > 0);
    }
    assert.equal(read(28, { outcome: 'left' }).note, null);
    assert.equal(sent.at(-1)?.line, null);
  });
}
