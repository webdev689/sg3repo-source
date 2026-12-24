import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Muster } from '../../../shared/crew/muster.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import type { BriefingMenu } from '../platform/briefing.ts';
import { goersOf, padsOf, planPanel, put, squadPanel, squadWords } from './briefingSquad.ts';

const menu: BriefingMenu = {
  ...{ world: 'Kestrel', site: 'High Kite', kind: 'open', level: 1, frags: 2, patches: 3, steady: false, touch: false },
  ...{ commander: 'Mariner', localCrew: true },
  soldier: { name: 'Bram <Li>', call: 'Slip', record: null },
  gun: { name: 'Crimson', icon: 2 },
};
/** Six aboard, `a` to `f`: `b` recovers, and `c` has no gun. */
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const crewOf = (squad: string[]): Muster => ({
  squad,
  crew: ids.map((id, i) => {
    const record = starfarerRecord(openingRecruit('Mariner', { seed: i + 1, points: 0, kills: 0 }), 'Mariner')!;
    return {
      person: { ...record, id, call: `Call ${id}` },
      gun: id === 'c' ? null : { foundry: 'Dorset', variant: i, sight: 0 },
      unfit: id === 'b' ? 'Recovering' : id === 'c' ? 'No weapon' : null,
    };
  }),
});

test('the crew’s own squad stands on the pads, and nobody takes the place of one who cannot go', () => {
  assert.deepEqual(padsOf(crewOf(['d', 'b', 'a'])), { on: ['d', null, 'a', null], chosen: 1 });
  const led = padsOf(crewOf(['b', 'a']));
  assert.deepEqual(led.on, [null, 'a', null, null]);
  assert.deepEqual(squadWords(crewOf([]), led), [false, 'Put a soldier on pad 1. That one is you.']);
  assert.deepEqual(padsOf(crewOf(['a']), ['e', 'c', 'f', null]).on, ['e', null, 'f', null], 'as they were left');
});

test('a soldier picked goes to the chosen pad, the next empty one after it, and changes places with whoever is there', () => {
  let pads = padsOf(crewOf(['a']));
  pads = put(pads, 'd');
  assert.deepEqual(pads, { on: ['a', 'd', null, null], chosen: 2 });
  pads = put({ ...pads, chosen: 0 }, 'd');
  assert.deepEqual(pads, { on: ['d', 'a', null, null], chosen: 0 });
  pads = put(pads, 'e');
  assert.deepEqual(pads.on, ['e', 'a', null, null], 'the one there before steps off');
  pads = put(pads, 'e');
  assert.deepEqual(pads, { on: [null, 'a', null, null], chosen: 0 });
  pads = ['e', 'f', 'd'].reduce(put, pads);
  assert.deepEqual(pads, { on: ['e', 'a', 'f', 'd'], chosen: 3 });
});

test('those on the pads go down in their order with their own guns, the player’s as their file has it fitted', () => {
  const crew = crewOf([]);
  const pads = { on: ['d', null, 'a', null], chosen: 1 };
  assert.deepEqual(
    goersOf(pads, crew, { foundry: 'Dorset', variant: 3, sight: 1 }).map(({ record, gun }) => [record.id, gun]),
    [
      ['d', { foundry: 'Dorset', variant: 3, sight: 1 }],
      ['a', { foundry: 'Dorset', variant: 0, sight: 0 }],
    ],
  );
  assert.equal(goersOf(pads, crew, { foundry: 'Dorset', variant: 0, sight: 1 })[1]!.gun.sight, 0, 'a mate’s is theirs');
});

test('the pads show who stands on them, and the row says where each stands or why they cannot', () => {
  const crew = crewOf(['a', 'd']),
    shown = squadPanel(menu, crew, padsOf(crew), false);
  assert.equal(shown.match(/ brEmpty/g)!.length, 2);
  assert.match(shown, /Pad 1 \/ You.*Call a.*Sentry.*Frags.*Medpatches.*Pad 2<.*Call d.*Barrage/s);
  assert.match(shown, /data-do="who:b"[^>]* disabled[^>]*Recovering/);
  assert.match(shown, /data-do="who:d"[^>]* data-on[^>]*aria-label="Call d, Pad 2\. Put on pad 3"/);
  assert.match(shown, /data-do="pad:2"[^>]*aria-pressed="true"[^>]*aria-label="Pad 3, empty"/);
  assert.deepEqual(squadWords(crew, padsOf(crew)), [true, '2 soldiers go down.']);
  assert.deepEqual(squadWords(crew, padsOf(crewOf(['a']))), [true, 'You go down alone.']);
});

test('a commander with no crew goes down as the soldier of their file, and one whose crew is unread waits', () => {
  const pads = { on: [null, null, null, null], chosen: 0 };
  const none = squadPanel(menu, null, pads, true);
  assert.match(none, /data-ready.*Slip.*Bram &lt;Li&gt;.*>Ready<.*Crimson.*--row:12\.5%/s);
  assert.equal(none.match(/ brEmpty/g)!.length, 3);
  assert.doesNotMatch(none, /data-do/);
  assert.equal(squadPanel(menu, undefined, pads, false).match(/ brEmpty/g)!.length, 4);
  assert.deepEqual([squadWords(null, pads)[0], squadWords(undefined, pads)[0]], [true, false]);
});

test('the plan says how many revives a squad shares, and that a soldier alone has none', () => {
  assert.match(planPanel('open', 2, undefined, 3), /Hard.*4 shared revives/s);
  assert.match(planPanel('hold', 4, undefined, 1), /No revives alone/);
});
