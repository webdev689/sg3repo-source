import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Muster } from '../../../shared/crew/muster.ts';
import type { Where } from '../../../shared/rooms/rally.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { suppliesOf } from '../../../shared/crew/supplies.ts';
import type { BriefCompany, BriefingMenu } from '../platform/briefing.ts';
import { type Perk, PERKS } from '../../../shared/war/perks.ts';
import { companyCue, marked, marksOf, matesPanel, sharedFoot, spotsOf } from './briefingCompany.ts';
import { goersOf, kept, type Pads, padsOf, planPanel, put, squadPanel, squadWords, within } from './briefingSquad.ts';

type Mate = BriefCompany['mates'][number];
const menu: BriefingMenu = {
  ...{ world: 'Kestrel', site: 'High Kite', kind: 'open', level: 1, steady: false, touch: false },
  ...{ commander: 'Mariner', commanderLevel: 1, localCrew: true, shared: false, support: ['Gatling', 'Railcannon'] },
  soldier: { name: 'Bram <Li>', call: 'Slip', record: null },
  gun: { name: 'Crimson', icon: 2 },
};
/** Six aboard, `a` to `f`: `b` recovers, and `c` has no gun. */
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const crewOf = (squad: string[]): Muster => ({
  squad,
  supplies: suppliesOf(),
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
    shown = squadPanel(menu, crew, padsOf(crew), { ready: false });
  assert.equal(shown.match(/ brEmpty/g)!.length, 2);
  assert.match(shown, /Pad <\/span>1 \/ You.*Call a.*Sentry.*Frags.*Medpatches.*Pad <\/span>2<.*Call d.*Barrage/s);
  assert.match(shown, /<b>2<\/b><small>Frags.*<b>3<\/b><small>Medpatches/s);
  const stocked = { ...crew, supplies: { pouch: true, patch: 1 } } as const;
  assert.match(squadPanel(menu, stocked, padsOf(crew), { ready: false }), /<b>4<\/b><small>Frags/);
  const [first, ...rest] = crew.crew;
  const mender = { ...crew, crew: [{ ...first!, person: { ...first!.person, utility: 'Repair Tool' } }, ...rest] };
  const mends = squadPanel(menu, mender, padsOf(crew), { ready: false });
  assert.match(mends, /<b>1<\/b><small>Repair Tool/);
  assert.doesNotMatch(mends, /Medpatches/, 'one utility to a soldier');
  assert.match(shown, /data-do="who:b"[^>]* disabled[^>]*Recovering/);
  assert.match(shown, /data-do="who:d"[^>]* data-on[^>]*aria-label="Call d, Pad 2\. Put on pad 3"/);
  assert.match(shown, /data-do="pad:2"[^>]*aria-pressed="true"[^>]*aria-label="Pad 3, empty"/);
  assert.deepEqual(squadWords(crew, padsOf(crew)), [true, '2 soldiers go down.']);
  assert.deepEqual(squadWords(crew, padsOf(crewOf(['a']))), [true, 'You go down alone.']);
});

test('a commander with no crew goes down as the soldier of their file, and one whose crew is unread waits', () => {
  const pads = { on: [null, null, null, null], chosen: 0 };
  const none = squadPanel(menu, null, pads, { ready: true });
  assert.match(none, /data-ready.*Slip.*Bram &lt;Li&gt;.*>Ready<.*Crimson.*--row:12\.5%/s);
  assert.equal(none.match(/ brEmpty/g)!.length, 3);
  assert.doesNotMatch(none, /data-do/);
  assert.equal(squadPanel(menu, undefined, pads, { ready: false }).match(/ brEmpty/g)!.length, 4);
  assert.deepEqual([squadWords(null, pads)[0], squadWords(undefined, pads)[0]], [true, false]);
});

test('the plan says how many revives a squad shares, and that a soldier alone has none', () => {
  assert.match(planPanel('open', 2, undefined, 3), /Hard.*4 shared revives/s);
  assert.match(planPanel('hold', 4, undefined, 1), /No revives alone/);
  assert.match(planPanel('open', 2, undefined, 3, ['spore']), /5 shared revives/);
});

test('in a Company each commander fills their own pads, the one with a place left over the most', () => {
  const crew = crewOf(['a', 'd', 'e']),
    told = { name: 'Ana <R>', call: 'Rook', faction: 'Saturnian', seed: 3, points: 0 } as const;
  const stands = { leads: false, at: 'pads', down: false, mark: null } as const;
  const lead = { ...stands, name: 'Kestrel', ready: true, squad: [{ ...told, gun: null, field: null }] },
    mariner = { ...stands, name: 'Mariner', ready: false, squad: [] };
  const company: BriefCompany = {
    ...{
      mates: [lead, mariner],
      you: 1,
      led: true,
      ready: false,
      changed: false,
      plan: null,
      count: null,
      wait: null,
      refused: null,
      flown: null,
    },
  };
  const spots = spotsOf(company);
  assert.deepEqual(
    spots.map(({ nth, mate }) => [nth, mate?.name]),
    [
      [0, 'Kestrel'],
      [0, undefined],
      [1, 'Kestrel'],
      [1, undefined],
    ],
  );
  const mine = within(padsOf(crew), 2);
  assert.deepEqual(mine, { on: ['a', 'd'], chosen: 1 });
  const shown = squadPanel(menu, crew, mine, { spots, shared: true, ready: false });
  assert.match(
    shown,
    /Pad <\/span>1 \/ Kestrel.*Rook.*Ana &lt;R&gt;.*>Ready<.*Field issue.*Pad <\/span>2 \/ You.*Call a.*Not ready/s,
  );
  assert.match(shown, /Pad <\/span>3 \/ Kestrel<.*Empty.*Pad <\/span>4 \/ Your crew.*Call d/s);
  assert.equal(shown.match(/data-do="pad:/g)!.length, 2, 'only the player’s own pads are theirs to fill');
  assert.match(shown, /data-do="who:d"[^>]*aria-label="Call d, Pad 4\. Take off"/);
  assert.deepEqual(squadWords(crew, mine, { first: 2, others: 1 }), [true, '3 soldiers go down.']);
  assert.equal(
    squadWords(crew, { on: [null, 'd'], chosen: 0 }, { first: 2 })[1],
    'Put a soldier on pad 2. That one is you.',
  );
  // Another pick leaves whoever waits for a third pad where they were, unless it is them.
  const full = { on: ['a', 'd', 'e', 'f'], chosen: 1 };
  assert.deepEqual(kept(put(within(full, 2), 'e'), full).on, ['a', 'e', null, 'f']);
});

test('the pads say who the Company waits for, and count down only once the room does', () => {
  const pads = 'pads' as Where;
  const mates = ['Kestrel', 'Mariner', 'Rook', 'Tern'].map((name, i) => ({
    ...{ name, leads: !i, at: pads, ready: false, down: false, mark: null, squad: [] },
  }));
  const base: BriefCompany = {
    ...{ mates, you: 1, led: true, ready: false, changed: false, count: null, wait: null, refused: null },
    flown: null,
    plan: { world: 'Kestrel', site: 'High Kite', kind: 'open', level: 1 },
  };
  const foot = (more: Partial<BriefCompany> | null, step = 1) =>
    sharedFoot(more && { ...base, ...more }, step, true, { squad: [true, '4 soldiers go down.'], fixed: false });
  assert.deepEqual(foot(null), { act: 'Ready up', said: 'Connecting to the transmat.', can: false });
  assert.deepEqual(foot({}), { act: 'Ready up', said: '4 soldiers go down.', can: true });
  assert.equal(foot({}, 0).said, 'Mark where you would land. Kestrel chooses.');
  assert.equal(foot({ you: 0 }, 0).said, 'Pick a point on the map to land there.');
  assert.deepEqual(foot({ ready: true }), { act: 'Cancel', said: 'Waiting for Kestrel, Rook and Tern.', can: true });
  assert.deepEqual(foot({ ready: true, count: 2 }), {
    act: 'Cancel',
    said: 'Transmat in 2',
    can: true,
    counting: true,
  });
  assert.deepEqual(
    [foot({ plan: null }).can, foot({ plan: null }).said],
    [false, 'Waiting for Kestrel to choose a mission.'],
  );
  assert.equal(foot({ plan: null, you: 0 }).said, 'Set a landing site on the galaxy map first.');
  assert.equal(foot({ refused: 'quiet' }).can, false);
  assert.match(foot({ refused: 'quiet', you: 0 }).said, /No fighting there now/);
  assert.match(foot({ refused: 'sides', you: 0 }).said, /on the same side of that front/);
  const without = { you: 0, led: false, mates: [mates[1]!] };
  assert.equal(foot({ ...without, plan: null }).said, 'Waiting for whoever leads your Company to choose a mission.');
  assert.equal(foot(without).can, true, 'the rest can be ready before whoever leads comes');
  assert.equal(foot({ ...without, ready: true }).said, 'Waiting for whoever leads your Company.');
  assert.deepEqual([foot({ flown: 'theirs' }).can, foot({ flown: 'yours' }).act], [false, 'Rejoin']);
  const [kestrel, mariner, rook, tern] = mates as readonly Mate[] as [Mate, Mate, Mate, Mate];
  const set = { ready: true, led: true, you: 0 };
  assert.equal(
    foot({ ...set, wait: 24, mates: [kestrel, { ...rook, at: 'city' }] }).said,
    'Waiting 24 s for Rook, in Sol Court.',
  );
  const away = [
    { ...rook, at: 'vessel' as const },
    { ...tern, at: 'pads' as const, down: true },
  ];
  assert.equal(foot({ ...set, wait: 8, mates: [kestrel, ...away] }).said, 'Waiting 8 s for Rook and Tern.');
  assert.equal(foot({ ...set, wait: 8, mates: [kestrel, mariner, ...away] }).said, 'Waiting for Mariner.');
  assert.equal(
    foot({ ...set, led: false, mates: [mariner, { ...kestrel, at: 'vessel' }] }).said,
    'Waiting for Kestrel, aboard.',
  );
  assert.equal(spotsOf({ ...base, you: 0, mates: [kestrel, ...away] }).filter(({ mate }) => mate).length, 0);
  assert.match(matesPanel({ ...base, mates: [kestrel, mariner, ...away] }), /Rook<\/b><small>Aboard.*On the mission/s);
  const panel = matesPanel({ ...base, mates: [mates[0]!, mates[1]!, { ...mates[2]!, down: true }], ready: true });
  assert.match(panel, /Kestrel.*Not ready.*data-ready.*You.*Ready.*Rook.*On the mission/s);
  assert.equal(matesPanel({ ...base, mates: [mates[1]!], you: 0 }), '', 'one at the pads alone has nobody to wait for');
  const one = { ...base, mates: [{ ...kestrel, ready: true }, ...mates.slice(1)] };
  assert.deepEqual([companyCue(base, one), companyCue(one, one)], ['menu.move', undefined]);
  assert.deepEqual([companyCue(one, { ...one, count: 3 }), companyCue(base, base)], ['menu.open', undefined]);
});

test('a landing one of the Company marks is told to the rest once, by their name', () => {
  const mate = (name: string, mark: Mate['mark']): Mate => ({
    ...{ name, leads: false, at: 'pads', ready: false, down: false, squad: [] },
    mark,
  });
  const company = (...mates: Mate[]): BriefCompany => ({
    ...{ mates, you: 0, led: true, ready: false, changed: false, plan: null, count: null, wait: null },
    ...{ refused: null, flown: null },
  });
  const before = company(mate('Kestrel', null), mate('Rook', null)),
    after = company(mate('Kestrel', { x: 1, z: 2 }), mate('Rook', { x: 30, z: -4 }));
  assert.deepEqual(marksOf(after), [
    { mate: 0, name: 'Kestrel', yours: true, x: 1, z: 2 },
    { mate: 1, name: 'Rook', yours: false, x: 30, z: -4 },
  ]);
  assert.deepEqual([marked(before, after), marked(after, after)], ['Rook marked a landing.', '']);
  assert.deepEqual([companyCue(before, after), companyCue(after, after)], ['menu.move', undefined]);
});

test('what the squad’s planets send is on their pads, and counted among what they carry', () => {
  const nobody: Pads = { on: [null, null, null, null], chosen: 0 };
  const carried = (perks: readonly Perk[]) => {
    const shown = squadPanel({ ...menu, war: { front: null, perks } }, null, nobody, { ready: false });
    return [/<b>(\d)<\/b><small>Frags/, /<b>(\d)<\/b><small>Medpatches/].map((what) => Number(what.exec(shown)![1]));
  };
  const [frags, patches] = carried([]) as [number, number];
  assert.deepEqual(carried(['cinder', 'storm']), [frags + 1, patches]);
  assert.deepEqual(carried(['ocean']), [frags, patches + 1]);
  const all = squadPanel({ ...menu, war: { front: null, perks: PERKS } }, null, nobody, { ready: false });
  assert.equal(all.match(/planets<\/b>/g)!.length, PERKS.length);
  assert.doesNotMatch(squadPanel(menu, null, nobody, { ready: false }), /From your planets/);
});

test('the support listed is what the player brings', () => {
  const shown = squadPanel(menu, undefined, padsOf(crewOf([])), { ready: false });
  assert.match(shown, /<ul><li>Gatling<\/li><li>Railcannon<\/li><\/ul>/);
});
