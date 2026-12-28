import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OrbitDialogue } from '../mission/dialogue.ts';
import { ShiftLog } from '../mission/operations/expeditionLog.ts';
import { planExpedition } from '../mission/operations/expeditionPlan.ts';
import { calls, excerptOf } from '../mission/operations/shiftRadio.ts';
import { blurbPlan } from '../platform/blurbPlan.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import type { ExpeditionState } from '../rules/operation.ts';
import { SpeechTrack } from './speechTrack.ts';

const voices = { wreck: 'S. Orr', cave: 'M. Saye', derelict: 'B. Ren' };
for (let seed = 1; seed <= 27; seed++) {
  const plan = planExpedition(seed, 2);
  const name = voices[plan.site];
  test(plan.district + ' ' + seed + ' plays only calls and one recording', () => {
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
    const site = calls[plan.district][excerptOf(seed)];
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

test('each account can play on all four orders without changing the first eighteen surveys', () => {
  const sets = new Map<string, Set<number>>();
  const lines = new Set<string>();
  for (let seed = 1; seed <= 108; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const copy = excerptOf(seed);
    const key = plan.district + '/' + copy;
    const orders = sets.get(key) ?? new Set<number>();
    orders.add(Math.floor((seed - 1) / 9) % 4);
    sets.set(key, orders);
    if (seed <= 18) assert.equal(copy, seed <= 9 ? 'a' : 'b');
    assert.equal(excerptOf(seed + 108), copy);
    for (const [seconds, , text] of Object.values(calls[plan.district][copy])) {
      assert.ok(seconds >= 4.8 && text.split(/\s+/).length <= 14, text);
      lines.add(text);
    }
  }
  assert.equal(sets.size, 27);
  assert.equal(lines.size, 81);
  for (const [key, orders] of sets) assert.equal(orders.size, 4, key);
});
