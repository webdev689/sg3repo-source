import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import type { Outcome, Returned } from '../platform/outcome.ts';
import { outcomeCard, outcomeFirst, outcomeFront } from './menuOutcome.ts';

const you: Returned = {
  ...{ record: null, name: 'Bram <Li>', call: 'Slip', kills: 12, status: 'standing', you: true, of: '' },
};
const record = starfarerRecord(openingRecruit('Mariner', { seed: 3, points: 0, kills: 0 }), 'Mariner')!;
const mate: Returned = {
  ...{ record, name: record.name, call: 'Osei', kills: 1, status: 'carried', you: false, of: 'Quill' },
};
type How = Outcome['how'];
const base = (how: How) => ({
  ...({ kind: 'outcome', how, world: 'Kestrel', site: 'High Kite', level: 2, seconds: 425.9, team: [you] } as const),
  revives: null,
});
const held = (how: How, machine = 48): Outcome => ({ ...base(how), machine });
const open = (how: How, done: number): Outcome => ({
  ...base(how),
  jobs: [
    { task: 'machine', done: done > 0, started: true },
    { task: 'carry', done: done > 1 },
    { task: 'nest', done: done > 2, left: done > 2 ? 0 : 2, nests: 3 },
  ],
});
const fought = (how: How, left: readonly [number, number]): Outcome => ({
  ...base(how),
  posts: ['ours', 'ours', null, 'theirs', 'ours'],
  armies: [
    { left: left[0], full: 80 },
    { left: left[1], full: 80 },
  ],
});
const titleOf = (outcome: Outcome) => /dialogTitle">([^<]+)</.exec(outcomeCard(outcome))?.[1];

test('each end of a mission says which it was, where it was, how hard, how long and with how many kills', () => {
  const titles = (['out', 'left', 'lost', 'down'] as const).map((how) => titleOf(held(how)));
  assert.deepEqual(titles, ['Defense complete', 'Left behind', 'Machine destroyed', 'Soldier down']);
  const card = outcomeCard({ ...held('out'), team: [you, mate], revives: [2, 4] });
  assert.match(card, /<h1>Kestrel<\/h1><span class="brWhere">High Kite</);
  const facts = [...card.matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)</g)].map(([, name, value]) => `${name} ${value}`);
  assert.deepEqual(facts, ['Mission Defense', 'Difficulty Hard', 'Time 7:05', 'Kills 13', 'Revives left 2 of 4']);
  assert.match(card, /data-done.*Protect the machine<\/b><small>48% health left/s);
  assert.match(
    outcomeCard(held('lost', 0)),
    /<li><i aria-hidden="true"><\/i><b>Protect the machine<\/b><small>Destroyed/,
  );
  assert.match(outcomeCard(held('out')), /<h1>Kestrel/);
  assert.match(outcomeCard({ ...held('out'), world: '', site: '' }), /<h1>Results</, 'one asked for by its seed');
});

test('an open mission lists each thing it asked, and which were done', () => {
  const goals = (outcome: Outcome) =>
    [
      ...outcomeCard(outcome).matchAll(/<li( data-done)?><i aria-hidden="true"><\/i><b>([^<]+)<\/b><small>([^<]+)</g),
    ].map(([, done, asks, said]) => `${done ? '+' : '-'} ${asks}: ${said}`);
  assert.equal(titleOf(open('out', 3)), 'Mission complete');
  assert.deepEqual(goals(open('out', 3)), [
    ...['+ Run the machine: Done', '+ Load the power cell: Done', '+ Break 3 nests: Done', '+ Extract: Done'],
  ]);
  assert.deepEqual(goals(open('down', 0)), [
    ...['- Run the machine: Not finished', '- Load the power cell: Not done', '- Break 3 nests: 2 left'],
    '- Extract: Not done',
  ]);
  assert.match(outcomeCard(open('down', 1)), /Objectives 1 \/ 4/);
  assert.match(outcomeCard(open('left', 3)), /Every job is done, but the transmat left without you/);
});

test('a fight for posts says who has each, and what each army had left', () => {
  const card = outcomeCard(fought('out', [40, 0]));
  assert.equal(titleOf(fought('out', [40, 0])), 'Conquest won');
  assert.match(card, /aria-label="Post A is yours\. Post B is yours\. Post C is nobody’s\. Post D is the enemy’s\./);
  assert.match(card, /You hold 3 of 5 posts/);
  assert.match(card, /Your reinforcements<\/b><small>40 of 80 left.*--got:50%.*Enemy reinforcements.*0 of 80 left/s);
  assert.match(outcomeCard(fought('left', [40, 0])), /You won the Conquest, but the transmat left without you/);
  assert.match(
    outcomeCard(fought('lost', [0, 12])),
    /dialogTitle">Conquest lost<.*Your side has no reinforcements left/s,
  );
  assert.equal(titleOf(fought('down', [9, 12])), 'Soldier down');
});

test('everyone who went is on it: who they are, how they came home and their kills, with no markup from a name', () => {
  const card = outcomeCard({ ...open('out', 3), team: [you, mate, { ...mate, call: 'Vey', status: 'left', of: '' }] });
  assert.match(card, /data-you.*Slip<em>You<\/em>.*Bram &lt;Li&gt;.*Walked out<\/b><small>12 kills/s);
  assert.match(card, /data-status="carried".*Osei<em>Quill<\/em>.*Carried out<\/b><small>1 kill</s);
  assert.match(card, /data-status="left".*Vey<\/b>.*Left behind/s);
  assert.equal(titleOf({ ...open('down', 1), team: [you, mate] }), 'Squad down');
});

test("a room's mission is not gone on again by one of them: there is only the way back to the vessel", () => {
  const card = outcomeCard({ ...held('out'), shared: true });
  assert.doesNotMatch(card, /id="retry"/);
  assert.match(card, /id="finish" class="ouFirst">Return to vessel</);
  assert.match(outcomeCard(held('out')), /id="finish">Leave<.*id="retry" class="ouFirst">Go again</s);
  for (const shared of [true, undefined]) {
    const menu = { ...held('down', 0), ...(shared && { shared }) };
    assert.match(outcomeCard(menu), new RegExp(`id="${outcomeFirst(menu)}" class="ouFirst"`), 'the focus is on it');
  }
});

test('a mission a room ran says what it paid the player, and that work left undone pays nothing', () => {
  const card = (paid: NonNullable<Outcome['paid']>) => outcomeCard({ ...open('out', 3), shared: true, paid });
  const rows = [
    ...card({ credits: 1140, alloy: 12, shards: 0, weapon: 1 }).matchAll(/<b>([\d,]+)<\/b><small>([\w ]+)<\/small>/g),
  ];
  assert.deepEqual(
    rows.map(([, count, kind]) => [kind, count]),
    [
      ['Credits', '1,140'],
      ['Alloy', '12'],
      ['Weapon', '1'],
    ],
  );
  assert.match(card({ credits: 0, alloy: 0, shards: 0, weapon: 0 }), /No pay for work left undone/);
  assert.doesNotMatch(outcomeCard(open('out', 3)), /No pay|>Paid</);
});

test('the screen of a mission a room ran says what it did for its front, once the war has counted it', () => {
  assert.match(outcomeCard({ ...open('out', 3), shared: true }), /id="outcomeFront"/);
  const part = { innerHTML: '' },
    panel = { querySelector: (id: string) => (id === '#outcomeFront' ? part : null) } as unknown as ParentNode,
    none = { querySelector: () => null } as unknown as ParentNode;
  const news = { kind: 'news', text: 'Front moved 6% your way.' } as const,
    front = { site: 'Salt <Orchard>', share: [0.5, 0.56] } as const;
  assert.equal(outcomeFront(none, { ...news, front }), false, 'where no screen is up it is told as other news is');
  assert.equal(outcomeFront(panel, news), false, 'as news of anything else is');
  assert.equal(outcomeFront(panel, { ...news, front }), true);
  assert.match(part.innerHTML, /Salt &lt;Orchard&gt;.*--was:50\.0%;--now:56\.0%.*Front moved 6% your way/s);
  outcomeFront(panel, { ...news, front: { ...front, share: null } });
  assert.doesNotMatch(part.innerHTML, /ouFront/, 'nor has a front that is over a bar');
});

test('the mission report discloses banked Parts, recovered supplies and packed losses separately', () => {
  const card = outcomeCard({
    ...held('out'),
    shared: true,
    paid: { credits: 250, weapon: 0, shards: 0, alloy: 0 },
    recovery: { parts: 13, medkit: 2, repairTool: 0, frag: 0, lost: 1 },
  });
  assert.match(card, />13<\/b><small>Parts/);
  assert.match(card, />2<\/b><small>Medpatch/);
  assert.match(card, /1 packed stack lost/);
  assert.doesNotMatch(card, />Repair Tool</);
});
