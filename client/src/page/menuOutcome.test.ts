import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcomeCard } from './menuOutcome.ts';

test("each end of a mission says which it was, the machine's state and the time, with a way on and a way back", () => {
  const card = (how: 'out' | 'left' | 'lost' | 'down') =>
    outcomeCard({ kind: 'outcome', how, machine: 48, seconds: 425.9 });
  const titles = (['out', 'left', 'lost', 'down'] as const).map((how) => /dialogTitle">([^<]+)</.exec(card(how))?.[1]);
  assert.deepEqual(titles, ['Place held', 'Left behind', 'Machine destroyed', 'Soldier down']);
  assert.match(card('out'), /Machine 48% · 7:05/);
  assert.match(card('down'), /id="retry" class="primary".*id="finish"/);
});
