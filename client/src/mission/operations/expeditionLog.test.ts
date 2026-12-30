import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calls, type Take } from '../../platform/lastShiftCalls.ts';
import { records, storyPages } from '../../platform/lastShiftRecords.ts';
import type { Performed } from '../dialogue.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import { ShiftLog } from './expeditionLog.ts';
import { planExpedition } from './expeditionPlan.ts';

const quiet: ExpeditionState = {
  t: 60,
  powered: true,
  recovered: false,
  opened: false,
  shortcut: false,
  use: null,
  warning: null,
  outcome: null,
  charge: null,
  finds: [],
  exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
};
const ready = { ...quiet.exit, phase: 'ready' as const };
const arriving = { ...quiet.exit, phase: 'arriving' as const, span: 45, clock: 45 };
const words = (scene: readonly Take[]) => scene.map(([, who, line]) => who + ': ' + line);

/** What a soldier hears and what goes in their Archive, five times a second, as `at` changes the mission. */
function hear(seed: number, level: number, end: number, at: (t: number) => Partial<ExpeditionState>, from = 0) {
  const plan = planExpedition(seed, level);
  const log = new ShiftLog();
  const heard: Performed[] = [];
  const filed: string[] = [];
  for (let i = from * 5; i <= end * 5; i++) {
    const t = i / 5;
    const line = log.read(plan, { t, dead: false, expedition: { ...quiet, ...at(t), t } });
    const page = log.drain();
    if (page) filed.push(page.id);
    if (line && line !== heard.at(-1)) heard.push(line);
  }
  return { plan, heard, filed, lines: heard.map(({ who, text }) => who + ': ' + text) };
}

test('one run tells the whole story of its place, in order, whatever the seed or the difficulty', () => {
  for (let seed = 1; seed <= 27; seed++) {
    const { plan, heard, filed, lines } = hear(seed, seed % 5, 120, (t) => ({
      powered: t >= 20,
      recovered: t >= 40,
      opened: t >= 60,
      exit: t >= 90 ? arriving : t >= 40 ? ready : quiet.exit,
    }));
    const { log, roll } = records[plan.site];
    const { entry, opened, leaving } = calls[plan.site];
    assert.deepEqual(lines, [...words(entry), log.join(': '), roll.join(': '), ...words(opened), ...words(leaving)]);
    assert.deepEqual(
      filed,
      storyPages.filter((page) => page.place === plan.site).map(({ id }) => id),
    );
    for (const [i, line] of heard.entries()) if (i) assert.ok(line.born >= heard[i - 1]!.end - 1e-9, 'no line is cut');
  }
});

test('a squad that leaves the recorder alone still learns who it fought', () => {
  for (const seed of [1, 2, 3]) {
    const { plan, filed, lines } = hear(seed, 1, 60, (t) => ({
      recovered: t >= 10,
      exit: t >= 30 ? arriving : ready,
    }));
    assert.deepEqual(lines.slice(-2), words(calls[plan.site].leaving));
    assert.deepEqual(filed, ['roll/' + plan.site]);
  }
});

test('squad events that land at once are told one after another, and a late join is told none of them', () => {
  const done = { recovered: true, opened: true, exit: ready };
  const both = hear(12, 3, 60, (t) => (t >= 13 ? done : { powered: false }), 12);
  assert.deepEqual(both.filed, ['document/' + both.plan.site, 'roll/' + both.plan.site, 'recording/' + both.plan.site]);
  const late = hear(12, 3, 60, () => done, 14);
  assert.deepEqual([late.lines, late.filed], [[], []]);
});

test('a record is only kept once the soldier can see it', () => {
  const plan = planExpedition(3, 2);
  const out = { out: true, fall: null } as never;
  for (const [hidden, back, kept] of [
    [{ paused: true }, 14, 'document/derelict'],
    [{ paused: true }, 20, undefined],
    [{ behind: true }, 14, 'document/derelict'],
    [{ squad: out }, 14, 'document/derelict'],
    [{ squad: out }, 20, undefined],
  ] as const) {
    const log = new ShiftLog();
    const read = (
      t: number,
      { behind = false, ...run }: { behind?: boolean; paused?: boolean; squad?: never } = {},
    ) => {
      log.read(plan, { t, dead: false, ...run, expedition: { ...quiet, t, powered: t >= 13 } }, behind);
      return log.drain()?.id;
    };
    assert.equal(read(12), undefined);
    assert.equal(read(13, hidden), undefined);
    assert.equal(read(back), kept);
    assert.equal(read(back + 0.2), undefined, 'a record is kept once');
  }
});

test('a recording half heard is kept whole, once', () => {
  const plan = planExpedition(2, 1);
  const log = new ShiftLog();
  const read = (t: number, paused: boolean) => {
    log.read(plan, { t, paused, dead: false, expedition: { ...quiet, t, recovered: true, opened: t >= 61 } });
    return log.drain();
  };
  assert.equal(read(60, false), null);
  assert.equal(read(61, true), null);
  assert.equal(read(66, true), null);
  assert.equal(read(68, false)?.text, storyPages.find(({ id }) => id === 'recording/cave')!.text);
  for (let t = 69; t < 80; t++) assert.equal(read(t, false), null);
});

test('the landing call never gives an order the mission display already gives', () => {
  for (const seed of [1, 2, 3])
    for (const line of hear(seed, 3, 12, () => ({ powered: false })).lines)
      assert.doesNotMatch(line, /relay|power up|head to|go to|copy|recorder/i);
});
