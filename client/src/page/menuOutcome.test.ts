import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Outcome } from '../platform/outcome.ts';
import { outcomeCard, outcomeFirst, outcomeFront } from './menuOutcome.ts';

test("each end of a mission says which it was, the machine's state and the time, with a way on and a way back", () => {
  const card = (how: 'out' | 'left' | 'lost' | 'down') =>
    outcomeCard({ kind: 'outcome', how, machine: 48, seconds: 425.9 });
  const titles = (['out', 'left', 'lost', 'down'] as const).map((how) => /dialogTitle">([^<]+)</.exec(card(how))?.[1]);
  assert.deepEqual(titles, ['Defense complete', 'Left behind', 'Machine destroyed', 'Soldier down']);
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

test('a fight for posts says who has them, and what each army had left', () => {
  const card = (how: 'out' | 'left' | 'lost' | 'down', left: readonly [number, number]) =>
    outcomeCard({ kind: 'outcome', how, posts: [3, 5], left, seconds: 61 });
  assert.match(card('out', [41, 0]), /dialogTitle">Conquest won<.*Posts 3\/5 · Yours 41 · Enemy 0 · 1:01/s);
  assert.match(card('left', [41, 0]), /You won the Conquest, but the transmat left without you/);
  assert.match(card('lost', [0, 12]), /dialogTitle">Conquest lost<.*Your side has no reinforcements left/s);
  assert.match(card('down', [9, 12]), /dialogTitle">Soldier down</);
});

test("a Company's mission is not gone on again by one of them: there is only the way back to the vessel", () => {
  const card = outcomeCard({ kind: 'outcome', how: 'out', machine: 90, seconds: 300, shared: true });
  assert.doesNotMatch(card, /id="retry"/);
  assert.match(card, /id="finish" class="primary"[^>]*>Return to vessel</);
  const down = outcomeCard({ kind: 'outcome', how: 'down', jobs: [1, 3], seconds: 300, shared: true });
  assert.match(down, /dialogTitle">Squad down<.*Nobody was left standing/s);
});

test('a mission a room ran says what it paid the player, and that work left undone pays nothing', () => {
  const card = (paid: NonNullable<Outcome['paid']>) =>
    outcomeCard({ kind: 'outcome', how: 'out', jobs: [3, 3], seconds: 300, shared: true, paid });
  const rows = [...card({ credits: 140, alloy: 12, shards: 0, weapon: 1 }).matchAll(/<\/svg>([\w ]+) <strong>(\d+)</g)];
  assert.deepEqual(
    rows.map(([, kind, count]) => [kind, count]),
    [
      ['Credits', '140'],
      ['Alloy', '12'],
      ['Weapon case', '1'],
    ],
  );
  assert.match(card({ credits: 0, alloy: 0, shards: 0, weapon: 0 }), /No pay for work left undone/);
  assert.doesNotMatch(outcomeCard({ kind: 'outcome', how: 'out', jobs: [3, 3], seconds: 300 }), /pay|Paid/i);
});

test('the card of a mission a room ran says what it did for its front, once the war has counted it', () => {
  assert.match(
    outcomeCard({ kind: 'outcome', how: 'out', jobs: [3, 3], seconds: 1, shared: true }),
    /id="outcomeFront"/,
  );
  const part = { innerHTML: '' },
    panel = { querySelector: (id: string) => (id === '#outcomeFront' ? part : null) } as unknown as ParentNode,
    none = { querySelector: () => null } as unknown as ParentNode;
  const news = { kind: 'news', text: 'Front moved 6% your way.' } as const,
    front = { site: 'Salt <Orchard>', share: [0.5, 0.56] } as const;
  assert.equal(outcomeFront(none, { ...news, front }), false, 'where no card is up it is told as other news is');
  assert.equal(outcomeFront(panel, news), false, 'as news of anything else is');
  assert.equal(outcomeFront(panel, { ...news, front }), true);
  assert.match(part.innerHTML, /Salt &lt;Orchard&gt;.*--was:50\.0%;--now:56\.0%.*Front moved 6% your way/s);
  outcomeFront(panel, { ...news, front: { ...front, share: null } });
  assert.doesNotMatch(part.innerHTML, /pFront/, 'nor has a front that is over a bar');
});

test('the button a card opens on is one that it has', () => {
  for (const shared of [true, undefined]) {
    const menu = { kind: 'outcome', how: 'down', machine: 0, seconds: 1, ...(shared && { shared }) } as const;
    assert.match(outcomeCard(menu), new RegExp(`id="${outcomeFirst(menu)}" class="primary"`));
  }
});
