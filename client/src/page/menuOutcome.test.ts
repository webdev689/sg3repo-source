import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcomeCard, outcomeFirst } from './menuOutcome.ts';

test("each end of a mission says which it was, the machine's state and the time, with a way on and a way back", () => {
  const card = (how: 'out' | 'left' | 'lost' | 'down') =>
    outcomeCard({ kind: 'outcome', how, machine: 48, seconds: 425.9 });
  const titles = (['out', 'left', 'lost', 'down'] as const).map((how) => /dialogTitle">([^<]+)</.exec(card(how))?.[1]);
  assert.deepEqual(titles, ['Place held', 'Left behind', 'Machine destroyed', 'Soldier down']);
  assert.match(card('out'), /Machine 48% · 7:05/);
  assert.match(card('down'), /id="retry" class="primary".*id="finish"/);
});

test('an open mission says how many of its jobs were done in place of the machine', () => {
  const card = (how: 'out' | 'left' | 'down', done: number) =>
    outcomeCard({ kind: 'outcome', how, jobs: [done, 3], seconds: 61 });
  assert.match(card('out', 3), /dialogTitle">Mission complete<.*Jobs 3\/3 · 1:01/s);
  assert.match(card('left', 3), /Every job is done, but the transmat left without you/);
  assert.match(card('down', 1), /dialogTitle">Soldier down<.*Jobs 1\/3/s);
});

test('a mission its room ran is not gone on again from its end: there is only the way back, and the crew’s report', () => {
  const card = outcomeCard({ kind: 'outcome', how: 'out', machine: 90, seconds: 300, shared: true });
  assert.doesNotMatch(card, /id="retry"/);
  assert.match(card, /id="finish" class="primary"[^>]*>Return to vessel</);
  assert.match(card, /The crew console has the report/);
  const down = outcomeCard({ kind: 'outcome', how: 'down', jobs: [1, 3], seconds: 300, shared: true });
  assert.match(down, /dialogTitle">Squad down<.*Nobody was left standing/s);
});

test('the button a card opens on is one that it has', () => {
  for (const shared of [true, undefined]) {
    const menu = { kind: 'outcome', how: 'down', machine: 0, seconds: 1, ...(shared && { shared }) } as const;
    assert.match(outcomeCard(menu), new RegExp(`id="${outcomeFirst(menu)}" class="primary"`));
  }
});
