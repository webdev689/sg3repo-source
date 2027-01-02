import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { lootColor, lootIcon } from '../platform/loot.ts';
import type { Outcome, Returned } from '../platform/outcome.ts';
import { pilotName } from '../platform/pilotGlyph.ts';
import { STYLE } from './menuLook.ts';
import { outcomeCard, outcomeFirst, outcomeFront } from './menuOutcome.ts';
import { plates } from './missionPlates.ts';
import { outcomeStyle } from './outcomeStyle.ts';
import { surfaceInk } from './starfarerSurface.ts';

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
  primary: how === 'out' || how === 'left',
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
const fought = (how: How, left: readonly [number, number]): Extract<Outcome, { posts: unknown }> => ({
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
  assert.match(outcomeCard(held('down')), /Not finished, 48% health left/);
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
  assert.match(outcomeCard(open('left', 3)), /Every objective is done, but the transmat left without you/);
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
  const swept = outcomeCard({
    ...fought('lost', [12, 42]),
    posts: ['theirs', 'theirs', 'theirs', 'theirs', 'theirs'] as const,
  });
  assert.match(swept, /The enemy held every command post/);
  assert.doesNotMatch(swept, /no reinforcements left/);
  const victory = { ...fought('out', [42, 12]), posts: ['ours', 'ours', 'ours'] as const };
  assert.match(outcomeCard(victory), /Your side held every command post and you extracted/);
  assert.match(outcomeCard(victory), /Hold every command post<\/b><small>Done/);
  assert.match(outcomeCard({ ...victory, how: 'down' }), /Objectives 1 \/ 2.*Hold every command post<\/b><small>Done/s);
});

test('everyone who went is on it: who they are, how they came home and their kills, with no markup from a name', () => {
  const card = outcomeCard({ ...open('out', 3), team: [you, mate, { ...mate, call: 'Vey', status: 'left', of: '' }] });
  assert.match(card, /data-you.*Slip<em>You<\/em>.*Bram &lt;Li&gt;.*Walked out<\/b><small>12 kills/s);
  assert.match(card, /data-status="carried".*Osei<em>Quill<\/em>.*Carried out<\/b><small>1 kill</s);
  assert.match(card, /data-status="left".*Vey<\/b>.*Left behind/s);
  assert.equal(titleOf({ ...open('down', 1), team: [you, mate] }), 'Squad down');
  const takeover = outcomeCard({ ...open('out', 3), team: [{ ...you, of: '<Quill>' }] });
  assert.match(takeover, /You · &lt;Quill&gt;’s crew/);
});

test('the squad can extract even if the player was carried or left behind, on any pad', () => {
  for (const end of [held('out'), open('out', 3), fought('out', [9, 0])]) {
    const card = (status: Returned['status']) =>
      outcomeCard({
        ...end,
        team: [
          { ...mate, status: 'standing' },
          { ...you, status },
        ],
      });
    assert.match(card('left'), /data-how="left".*dialogTitle">Left behind/s);
    assert.match(card('left'), /Your squad extracted. You were left behind./);
    assert.doesNotMatch(card('left'), /you extracted/);
    assert.match(card('left'), /Squad extraction<\/b><small>Done.*1 of 2 extracted/s);
    assert.match(card('carried'), /Your squad carried you out.*2 of 2 extracted/s);
    assert.match(card('standing'), /you extracted.*2 of 2 extracted/s);
  }
});

test('all objective totals include the extraction, even where there is only one other task', () => {
  for (const mission of [held('left'), fought('left', [4, 0])]) {
    assert.match(outcomeCard(mission), /Objectives 1 \/ 2/);
    assert.match(outcomeCard({ ...mission, how: 'out' }), /Objectives 2 \/ 2/);
    assert.match(outcomeCard({ ...mission, how: 'lost', primary: false }), /Objectives 0 \/ 2/);
    assert.match(outcomeCard({ ...mission, how: 'down', primary: true }), /Objectives 1 \/ 2.*data-done/s);
    assert.match(outcomeCard({ ...mission, how: 'down', primary: false }), /Objectives 0 \/ 2/);
  }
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

test('debrief uses mission plates, Starfarer surfaces and the inventory artwork and colors for every payment', () => {
  const card = outcomeCard({ ...held('out'), paid: { credits: 125, alloy: 3, shards: 2, weapon: 1 } }, true);
  assert.ok(outcomeStyle.includes(plates('#outcome')));
  assert.ok(outcomeStyle.includes(surfaceInk));
  assert.match(card, /data-reduced-motion/);
  for (const kind of ['credits', 'alloy', 'shards', 'weapon'] as const) {
    const item = { kind, tier: 0 };
    assert.ok(card.includes(`--loot:${lootColor(item)}`));
    assert.ok(card.includes(lootIcon(item)));
  }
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
  assert.match(part.innerHTML, /Salt &lt;Orchard&gt;.*--was:50\.000%;--now:56\.000%.*Front moved 6% your way/s);
  assert.match(part.innerHTML, /Before 50\.0%.*Now 56\.0%/);
  outcomeFront(panel, { ...news, front: { ...front, share: [0.9996, 0.9998] } });
  assert.match(part.innerHTML, /--was:99\.960%;--now:99\.980%.*Now over 99\.9%/);
  outcomeFront(panel, { ...news, front: { ...front, share: [0, 0.0002] } });
  assert.match(part.innerHTML, /Before 0\.0%.*Now under 0\.1%/);
  outcomeFront(panel, { ...news, front: { ...front, share: null } });
  assert.doesNotMatch(part.innerHTML, /ouFront/, 'nor has a front that is over a bar');
});

test('on a phone held upright the results have the whole screen, not the old records’ page of twice its width', () => {
  const whole = /#panel:is\(([^)]*)\)\{inset:0;width:100%;height:100%/.exec(STYLE);
  assert.ok(whole?.[1]?.split(',').includes('.view-outcome'));
  assert.doesNotMatch(STYLE, /:not\(\.view-paused,\.view-foundry\)/, 'nor its small type');
});

test('the mission report discloses recovered goods, recovered supplies and packed losses separately', () => {
  const card = outcomeCard({
    ...held('out'),
    shared: true,
    paid: { credits: 250, weapon: 0, shards: 0, alloy: 0 },
    recovery: {
      goods: [
        { item: 'material', tier: 0, count: 13 },
        { item: 'grip', tier: 2, count: 1 },
      ],
      ...{ medkit: 2, repairTool: 0, frag: 0, inferno: 0, vortex: 3, lost: 1 },
    },
  });
  assert.match(card, />13<\/b><small>Materials/);
  assert.match(card, />1<\/b><small>Rare Grip/);
  assert.match(card, />2<\/b><small>Medpatch/);
  assert.match(card, />3<\/b><small>Vortex/);
  assert.match(card, /1 packed stack lost/);
  assert.doesNotMatch(card, />Repair Tool</);
});

test('optional work shows what was secured, lost or still moving separately from required objectives', () => {
  const card = outcomeCard({
    ...held('out'),
    field: {
      ours: 'Jovian',
      sites: [
        { kind: 'post', state: 'held' },
        { kind: 'post', state: 'lost' },
        { kind: 'post', state: 'open' },
        { kind: 'recover', state: 'held' },
        { kind: 'escort', state: 'moving' },
        { kind: 'intel', state: 'held' },
        { kind: 'intel', state: 'lost' },
      ],
    },
  });
  assert.match(card, /Defense complete/);
  assert.match(card, /Objectives 2 \/ 2/);
  assert.match(card, /Jovian garrison · Optional/);
  assert.match(card, /Outposts<\/b><small>1 secured · 1 lost · 1 open/);
  assert.match(card, /Vehicles<\/b><small>1 recovered/);
  assert.match(card, /Escorts<\/b><small>1 en route/);
  assert.match(card, /Patrol reports<\/b><small>1 retrieved · 1 expired/);
  assert.doesNotMatch(outcomeCard(held('out')), /garrison/);
});

test('The Last Shift counts only power, the crew roll and extraction, even if the recorder unlocks a case', () => {
  const shift = {
    ...base('out'),
    expedition: { powered: true, opened: true, shortcut: true },
    paid: { credits: 120, weapon: 0, alloy: 0, shards: 0 },
  };
  const card = outcomeCard(shift);
  assert.match(card, /data-expedition.*The Last Shift.*brought their names home to the memorial/s);
  assert.match(outcomeStyle, /\[data-expedition\] :is\(h2,h3\)\{text-transform:none/);
  assert.match(card, /Objectives 3 \/ 3.*Restore power.*Copy the crew roll.*Extract.*Optional/s);
  assert.match(card, /Recorder.*Played.*Freight door.*Open/s);
  assert.doesNotMatch(card, />Weapon</, 'opening the case does not prove anyone took the weapon home');
  const direct = outcomeCard({ ...shift, expedition: { powered: true, opened: false, shortcut: false } });
  assert.match(direct, /Objectives 3 \/ 3.*Recorder.*Not played.*Freight door.*Closed/s);
  const missed = outcomeCard({
    ...shift,
    team: [
      { ...you, status: 'left' },
      { ...mate, status: 'standing' },
    ],
  });
  assert.match(missed, /Left behind.*Join your squad in the ring.*Objectives 3 \/ 3.*Squad extraction/s);
  assert.doesNotMatch(missed, /brought their names home/);
  const carried = outcomeCard({
    ...shift,
    team: [
      { ...you, status: 'carried' },
      { ...mate, status: 'standing' },
    ],
  });
  assert.match(carried, /Your squad carried you out/);
});

test('an Expedition failure tells the squad where it stopped without claiming the crew roll went through', () => {
  const failed = (how: How, powered: boolean, primary: boolean) =>
    outcomeCard({
      ...base(how),
      primary,
      expedition: { powered, opened: false, shortcut: false },
      team: [
        { ...you, status: 'left' },
        { ...mate, status: 'left' },
      ],
    });
  assert.match(failed('down', false, false), /Squad down.*relay ring.*Objectives 0 \/ 3/s);
  assert.match(failed('down', true, false), /Copy the crew roll to unlock the transmat.*Objectives 1 \/ 3/s);
  assert.match(failed('down', true, true), /Call the transmat and hold the entry pad.*Objectives 2 \/ 3/s);
  const empty = failed('left', true, true);
  assert.match(empty, /Left behind.*Stay in the ring until the transmat leaves.*Objectives 2 \/ 3/s);
  assert.doesNotMatch(empty, /went through|brought their names home/);
  for (const card of [failed('down', false, false), failed('down', true, false), failed('down', true, true), empty]) {
    const tip = /id="ouLine">([^<]+)</.exec(card)![1]!;
    assert.match(tip, /^[^.]+\.$/);
    assert.ok(tip.split(' ').length <= 12);
  }
});

test('each contract reports its own success, unfinished work and missed extraction', () => {
  const titles = [
    'Dead Freight',
    'Blackwater',
    'The Hollow',
    'Silent Orbit',
    'Buried Signal',
    'Last Contact',
    'Quarantine',
    'Deep Descent',
  ];
  const actions = [3, 5, 10, 12, 17, 22, 24, 28];
  for (const [i, title] of titles.entries()) {
    const job = (how: How, primary: boolean, action: number) => ({
      ...base(how),
      primary,
      expedition: {
        powered: i % 2 === 1,
        opened: false,
        shortcut: false,
        job: 0,
        contract: { kind: i + 1, action, survivor: false, power: 0, depth: i === 7 ? 1 : 0 },
      },
    });
    const victory = job('out', true, 0);
    assert.equal(titleOf(victory), title);
    assert.match(outcomeCard(victory), /Objectives 2 \/ 2/);
    const failed = outcomeCard(job('down', false, actions[i]!));
    assert.match(failed, /Objectives 0 \/ 2/);
    assert.doesNotMatch(failed + outcomeCard(victory), /The Last Shift|crew roll|relay ring/);
    assert.match(outcomeCard(job('down', true, 0)), /hold the entry pad/);
    const missed = { ...victory, team: [{ ...you, status: 'left' as const }, mate] };
    assert.equal(titleOf(missed), 'Left behind');
    assert.match(outcomeCard(missed), /Join your squad/);
  }
});

test('a lost evacuation crew shows its actual fate and the completed fallback', () => {
  const html = outcomeCard({
    ...base('out'),
    order: 6,
    jobs: [{ task: 'order', title: 'Recover the names', done: true }],
    field: { ours: 'Crimson', sites: [{ kind: 'rescue', state: 'lost' }] },
  });
  assert.match(html, /Last shuttle/);
  assert.match(html, /Recover the names<\/b><small>Done/);
  assert.match(html, /Rescues<\/b><small>1 lost/);
  assert.doesNotMatch(html, /garrison · Optional/);
});

test('relief duty discloses the loan in place of pay and returns to the vessel', () => {
  const card = outcomeCard({ ...held('out'), shared: true, borrowed: true });
  assert.match(card, /Borrowed kit\. No pay, loot or career credit\./);
  assert.match(card, /Return to vessel/);
  assert.doesNotMatch(card, />Paid<|>Go again</);
});

test('the debrief marks the credited commander even after Last Stand, never a human with the same name', () => {
  const borrowed = { ...you, of: 'Quill', pilot: 'p42' };
  const card = outcomeCard({ ...held('out'), team: [borrowed, mate] });
  assert.ok(card.includes('You · ' + pilotName('Quill') + '’s crew'));
  assert.match(card, /Osei<em>Quill<\/em>/);
  assert.equal(card.match(/<sg-pilot/g)?.length, 1);
  const absent = outcomeCard({
    ...held('out'),
    team: [
      { ...borrowed, of: '' },
      { ...mate, pilot: 'p1500' },
    ],
  });
  assert.doesNotMatch(absent, /<sg-pilot/);
});
