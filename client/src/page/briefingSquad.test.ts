import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archetypeName, archetypesFor } from '../../../shared/armory.ts';
import type { Muster } from '../../../shared/crew/muster.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { fieldRecord, starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { suppliesOf } from '../../../shared/crew/supplies.ts';
import type { BriefCompany, BriefingMenu } from '../platform/briefing.ts';
import { pilotName } from '../platform/pilotGlyph.ts';
import { type Perk, PERKS } from '../../../shared/war/perks.ts';
import { companyCue, marked, marksOf, matesPanel, pickWords, sharedFoot, spotsOf } from './briefingCompany.ts';
import { ordnanceBadge } from './operationsPanel.ts';
import { squadPictures } from './briefingPictures.ts';
import { ordnance } from '../platform/ordnance.ts';
import { EMBLEM_WIDTH, EMBLEM_HEIGHT, drawOrdnanceEmblem } from '../platform/ordnanceEmblems.ts';
import { rarityFrame } from './rarityFrame.ts';
import { goersOf, kept, type Pads, padsOf, planPanel, put, squadPanel, squadWords, within } from './briefingSquad.ts';

type Mate = BriefCompany['mates'][number];
const menu: BriefingMenu = {
  ...{ world: 'Kestrel', site: 'High Kite', kind: 'open', level: 1, steady: false, touch: false },
  ...{ commander: 'Mariner', commanderLevel: 1, localCrew: true, shared: false, support: ['Gatling', 'Railcannon'] },
  soldier: { name: 'Bram <Li>', call: 'Slip', record: null },
  gun: { name: 'Crimson', icon: 2 },
  ...{ leads: true, locked: false, squad: [] },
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
      held: id === 'c' ? null : `g${i}`,
      back: id === 'b' ? 1 : null,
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

test('those on the pads go down in their order, each with their own gun and pack', () => {
  const crew = crewOf([]);
  const pads = { on: ['d', null, 'a', null], chosen: 1 };
  const pack = { width: 5, height: 4, items: [{ id: 'i1', kind: 'frag', tier: 0, count: 2, x: 0, y: 1 }] };
  Object.assign(crew.crew[0]!, { pack });
  assert.deepEqual(
    goersOf(pads, crew).map(({ record, gun, pack }) => [record.id, gun, pack]),
    [
      ['d', { foundry: 'Dorset', variant: 3, sight: 0 }, undefined],
      ['a', { foundry: 'Dorset', variant: 0, sight: 0 }, pack],
    ],
  );
});

test('the pads show who stands on them, and the row says where each stands or why they cannot', () => {
  const crew = crewOf(['a', 'd']),
    shown = squadPanel(menu, crew, padsOf(crew));
  assert.equal(shown.match(/ brEmpty/g)!.length, 2);
  assert.match(shown, /Pad <\/span>1 \/ You.*Call a.*Sentry.*Frags.*Medpatches.*Pad <\/span>2<.*Call d.*Barrage/s);
  assert.match(shown, /<b>2<\/b><small>Frags.*<b>3<\/b><small>Medpatches/s);
  const stocked = { ...crew, supplies: { pouch: true, patch: 1 } } as const;
  assert.match(squadPanel(menu, stocked, padsOf(crew)), /<b>4<\/b><small>Frags/);
  const [lead, ...others] = crew.crew;
  const burner = { ...lead!.person, throwable: 'Inferno', brought: { kind: 'inferno', tier: 1 } } as const;
  const armed = { ...crew, crew: [{ ...lead!, person: burner }, ...others] };
  assert.match(squadPanel(menu, armed, padsOf(crew)), /<b>2<\/b><small>Inferno/);
  const [first, ...rest] = crew.crew;
  const mender = { ...crew, crew: [{ ...first!, person: { ...first!.person, utility: 'Repair Tool' } }, ...rest] };
  const empty = { ...crew, crew: [{ ...first!, person: { ...first!.person, utility: 'No utility' } }, ...rest] };
  assert.match(squadPanel(menu, empty, padsOf(crew)), /No utility/);
  assert.doesNotMatch(squadPanel(menu, empty, padsOf(crew)), /Medpatches|Repair Tool/);
  const mends = squadPanel(menu, mender, padsOf(crew));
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
  const none = squadPanel(menu, null, pads);
  assert.match(none, /Slip.*Bram &lt;Li&gt;.*Crimson.*--row:12\.5%/s);
  assert.equal(none.match(/ brEmpty/g)!.length, 3);
  assert.doesNotMatch(none, /data-do/);
  assert.equal(squadPanel(menu, undefined, pads).match(/ brEmpty/g)!.length, 4);
  assert.deepEqual([squadWords(null, pads)[0], squadWords(undefined, pads)[0]], [true, false]);
});

test('the plan says how many revives a squad shares, and that a soldier alone has none', () => {
  assert.match(planPanel('open', 2, undefined, 3), /Hard.*Revives.*4 shared/s);
  assert.match(planPanel('hold', 4, undefined, 1), /None solo/);
  assert.match(planPanel('open', 1, undefined, 2, [], 0, true), /Normal · Reduced damage/);
  assert.doesNotMatch(planPanel('open', 1, undefined, 2), /Reduced damage/);
  assert.match(planPanel('open', 2, undefined, 3, ['spore']), /5 shared/);
});

test('in a Company each commander fills their own pads, the one with a place left over the most', () => {
  const crew = crewOf(['a', 'd', 'e']),
    told = { name: 'Ana <R>', call: 'Rook', faction: 'Saturnian', seed: 3, points: 0 } as const;
  const stands = { leads: false, at: 'pads', down: false, mark: null } as const;
  const lead = { ...stands, name: 'Kestrel', ready: true, squad: [{ ...told, gun: null, field: null }] },
    mariner = { ...stands, name: 'Mariner', ready: false, squad: [] };
  const company: BriefCompany = {
    ...{ mates: [lead, mariner], you: 1, locked: false, plan: null, refused: null, flown: null },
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
  const shown = squadPanel(menu, crew, mine, { spots, shared: true });
  assert.match(shown, /Pad <\/span>1 \/ Kestrel.*Rook.*Ana &lt;R&gt;.*Field issue.*Pad <\/span>2 \/ You.*Call a/s);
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

test('planning says who chooses, what a player can still do, and what is locked in', () => {
  const mates = ['Kestrel', 'Mariner', 'Rook'].map((name, i) => ({
    ...{ name, leads: !i, at: 'console' as const, ready: false, down: false, mark: null, squad: [] },
  }));
  const base: BriefCompany = {
    ...{ mates, you: 1, locked: false, refused: null, flown: null },
    plan: { world: 'Kestrel', site: 'High Kite', kind: 'open', level: 1 },
  };
  const foot = (more: Partial<BriefCompany> | null, step = 1, can = true) => {
    const company = more && { ...base, ...more },
      squad = [can, can ? '4 soldiers go down.' : 'Nobody in your crew can go now.'] as const;
    return sharedFoot(company, step, true, { squad, fixed: false, leads: company?.you === 0 });
  };
  assert.deepEqual(foot(null), { act: 'Lock in', said: 'Connecting.', can: false });
  assert.deepEqual(foot({ you: 0 }), { act: 'Lock in', said: '4 soldiers go down.', can: true });
  assert.deepEqual(foot({ you: 0 }, 0), {
    ...{ act: 'Squad', said: 'Pick a point on the map to land there.', can: true },
  });
  assert.equal(foot({ you: 0 }, 1, false).can, false, 'nobody is locked in with nobody to go');
  assert.equal(foot({ you: 0, locked: true }, 0).said, 'Locked in. A change closes the pads.');
  assert.equal(foot({}, 0).said, 'Mark where you would land. Kestrel chooses the mission.');
  assert.equal(foot({ locked: true }, 0).said, 'Kestrel locked in the mission.');
  assert.deepEqual(foot({}), { act: 'Lock in', said: '4 soldiers go down. Kestrel chooses the mission.', can: true });
  assert.deepEqual(foot({ plan: null }), {
    ...{ act: 'Lock in', said: 'Waiting for Kestrel to choose a mission.', can: false },
  });
  assert.deepEqual([foot({ refused: 'quiet' }).can, foot({ refused: 'quiet' }, 0).can], [false, true]);
  assert.match(foot({ refused: 'quiet', you: 0 }).said, /No fighting there now/);
  assert.match(foot({ refused: 'sides', you: 0 }).said, /on the same side of that front/);
  assert.match(foot({ flown: 'yours' }).said, /Rejoin it at a transmat pad/);
  assert.equal(foot({ flown: 'theirs' }).can, false);
  assert.match(pickWords({ shown: true, fixed: false, locked: false }, 'conquest'), /nearest friendly post/);
  assert.equal(pickWords({ shown: true, fixed: true, locked: false }, 'hold'), '', 'one place to land is not picked');
});

test('a Company sees where each of them is, and hears it as the mission is locked in', () => {
  const mate = (name: string, more: Partial<Mate>): Mate => ({
    ...{ name, leads: false, at: 'vessel', ready: false, down: false, mark: null, squad: [] },
    ...more,
  });
  const kestrel = mate('Kestrel', { leads: true, at: 'console' }),
    mariner = mate('Mariner', { at: 'pads', ready: true }),
    away = [mate('Rook', {}), mate('Tern', { at: 'pads', down: true })];
  const base: BriefCompany = {
    ...{ mates: [kestrel, mariner, ...away], you: 1, locked: false, refused: null, flown: null, plan: null },
  };
  assert.match(
    matesPanel(base),
    /Kestrel<\/b><small>Leads, at the galaxy map.*data-ready.*You<\/b><small>Ready.*Rook<\/b><small>Aboard.*On the mission/s,
  );
  assert.equal(matesPanel({ ...base, mates: [mariner], you: 0 }), '', 'one alone has nobody to wait for');
  assert.equal(spotsOf({ ...base, you: 0, mates: [kestrel, away[1]!] }).filter((spot) => spot.mate).length, 0);
  const set = { ...base, locked: true };
  assert.deepEqual([companyCue(base, set), companyCue(set, set)], ['menu.open', undefined]);
  assert.equal(companyCue({ ...base, you: 0 }, { ...set, you: 0 }), undefined, 'whoever leads did it themselves');
});

test('a landing one of the Company marks is told to the rest once, by their name', () => {
  const mate = (name: string, mark: Mate['mark']): Mate => ({
    ...{ name, leads: false, at: 'pads', ready: false, down: false, squad: [] },
    mark,
  });
  const company = (...mates: Mate[]): BriefCompany => ({
    ...{ mates, you: 0, locked: false, plan: null, refused: null, flown: null },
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
    const shown = squadPanel({ ...menu, war: { front: null, perks } }, null, nobody);
    return [/<b>(\d)<\/b><small>Frags/, /<b>(\d)<\/b><small>Medpatches/].map((what) => Number(what.exec(shown)![1]));
  };
  const [frags, patches] = carried([]) as [number, number];
  assert.deepEqual(carried(['cinder', 'storm']), [frags + 1, patches]);
  assert.deepEqual(carried(['ocean']), [frags, patches + 1]);
  const all = squadPanel({ ...menu, war: { front: null, perks: PERKS } }, null, nobody);
  assert.equal(all.match(/planets<\/b>/g)!.length, PERKS.length);
  assert.doesNotMatch(squadPanel(menu, null, nobody), /From your planets/);
});

test('the support listed is what the player brings', () => {
  const shown = squadPanel(menu, undefined, padsOf(crewOf([])));
  assert.ok(shown.includes(ordnanceBadge('gatling') + '<span>Gatling</span>'));
  assert.ok(shown.includes(ordnanceBadge('railcannon') + '<span>Railcannon</span>'));
  assert.doesNotMatch(shown, /Artillery Strike/);
  assert.match(squadPanel({ ...menu, support: [] }, null, padsOf(crewOf([]))), /None selected/);
});

test('a rarity stays with the fitted gun when soldiers change pads, and is never invented', () => {
  const crew = crewOf(['a', 'd']);
  const graded = {
    ...crew,
    crew: crew.crew.map((one, i) => (i ? one : { ...one, grade: { tier: 2, rarity: 'Rare', nickname: 'Old Habit' } })),
  };
  const slots = padsOf(graded);
  const before = squadPanel(menu, graded, slots);
  assert.ok(before.includes(rarityFrame(2)));
  assert.ok(before.includes('Old Habit'));
  assert.equal(before.match(/class="gunFrame"/g)?.length, 1);
  assert.match(before, /Call a.*Rare.*Call d/s);
  const after = squadPanel(menu, graded, put({ ...slots, chosen: 1 }, 'a'));
  assert.match(after, /Call d.*Call a.*Rare/s);
  assert.doesNotMatch(squadPanel(menu, crew, slots), /gunFrame/);
  assert.match(before, /2 \/ 4 pads.*Pad 3 selected/);
});

test('the line under a gun gives its fire rate shortly, and its hover text by name', () => {
  for (const archetype of archetypesFor(0)) {
    const crew = crewOf(['a']);
    const gun = { foundry: 'Dorset', variant: 0, sight: 0, archetype, tuning: {} } as const;
    Object.assign(crew.crew[0]!, { gun, grade: { tier: 0, rarity: 'Common' } });
    const shown = squadPanel(menu, crew, padsOf(crew));
    const [, hover, line] = /class="brArm" title="([^"]*)".*?<\/b><small>([^<]*)/s.exec(shown) ?? [];
    assert.equal(hover, `Carbine · ${archetypeName(archetype)}`);
    assert.equal(line, `Common · ${archetypeName(archetype).replace(' fire rate', '')}`);
  }
});

test('a squad change replaces every support icon with the exact badge shown at the vessel', () => {
  const simulated = () => {
    const strokes: unknown[] = [];
    return {
      strokes,
      fillStyle: '',
      clearRect() {
        strokes.length = 0;
      },
      fillRect(...values: number[]) {
        strokes.push([...values, this.fillStyle]);
      },
    };
  };
  const pen = simulated();
  const badge = { dataset: { icon: '' }, width: EMBLEM_WIDTH, height: EMBLEM_HEIGHT, getContext: () => pen };
  const draw = squadPictures({
    querySelectorAll: (which: string) => (which === 'canvas[data-icon]' ? [badge] : []),
  } as unknown as HTMLElement);
  for (const { id, name, tint } of ordnance) {
    const shown = squadPanel({ ...menu, support: [name] }, null, padsOf(crewOf([])));
    const tag = ordnanceBadge(id);
    assert.ok(shown.includes(tag), id);
    assert.ok(tag.includes(`width="${badge.width}" height="${badge.height}"`), id);
    badge.dataset.icon = id;
    draw([], []);
    const station = simulated();
    assert.ok(drawOrdnanceEmblem(station, id, tint));
    assert.deepEqual(pen.strokes, station.strokes, id);
  }
});

test('the Conquest briefing shows army aid even alone, including the extra Spore charge', () => {
  assert.match(planPanel('conquest', 1, undefined, 1), /4 .*army/i);
  assert.match(planPanel('conquest', 4, undefined, 1, ['spore']), /4 .*army/i);
  assert.match(planPanel('conquest', 2, undefined, 4), /4 shared/);
});

test('the briefing explains how to help an AI casualty only when those soldiers deploy', () => {
  const allPlayers = planPanel('conquest', 2, undefined, 4, [], 0);
  assert.match(allPlayers, /same pool/);
  assert.doesNotMatch(allPlayers, /downed soldier|with Revive/);
  const pair = planPanel('conquest', 2, undefined, 2, [], 1);
  assert.match(pair, /direct aid/);
  assert.doesNotMatch(pair, /with Revive/);
  assert.match(planPanel('conquest', 2, undefined, 4, [], 2), /with Revive/);
  assert.doesNotMatch(planPanel('open', 2, undefined, 4, [], 3), /Army medics/);
});

test('pads count the cells of their own pack and explain a hold that needs unloading', () => {
  const crew = crewOf(['a', 'd']);
  const shown = squadPanel(
    menu,
    {
      ...crew,
      crew: crew.crew.map((one, index) => ({
        ...one,
        pack: {
          width: index ? 7 : 5,
          height: index ? 6 : 4,
          items: [{ kind: 'repairTool', id: 'i1', tier: 0, count: 1, x: 0, y: 0 }],
        },
      })),
    },
    padsOf(crew),
  );
  assert.match(shown, /Pack 4\/20/);
  assert.match(shown, /Pack 4\/42/);
  assert.match(shown, /lose worn gear and pack contents, even locked items/);
  const full: Muster = { ...crew, crew: crew.crew.map((one) => ({ ...one, unfit: 'Clear storage' })) };
  assert.deepEqual(squadWords(full, padsOf(full)), [
    false,
    'Sell or dismantle spares to reach 300 gear items or fewer.',
  ]);
});

test('the briefing shows both issued weapons and the reserve reduction only on the paired pad', () => {
  const crew = crewOf(['a', 'd']);
  assert.doesNotMatch(squadPanel(menu, crew, padsOf(crew)), /−25% reserves/);
  crew.crew[0]!.person.secondary = { foundry: 'Dorset', variant: 8, sight: 0 };
  const panel = squadPanel(menu, crew, padsOf(crew));
  assert.match(panel, /<b>Sentry \+ Marshal<\/b><small>−25% reserves<\/small>/);
  assert.equal(panel.match(/<small>−25% reserves<\/small>/g)?.length, 1);
});

test('each pad displays only the protection sent by its own roster, and stale pads stay empty', () => {
  const crew = crewOf(['a', 'd']);
  crew.crew[0]!.person.protection = { hp: 19, stamina: -8 };
  const field = { ...fieldRecord(crew.crew[0]!.person), protection: { hp: -3, stamina: 33 } };
  const mate: Mate = {
    leads: true,
    at: 'pads',
    down: false,
    mark: null,
    name: 'Kestrel',
    ready: true,
    squad: [{ name: 'Vera', call: 'Lark', faction: 'Crimson', seed: 4, points: 0, gun: null, field }],
  };
  const shown = squadPanel(menu, crew, padsOf(crew), {
    spots: [{ nth: 0 }, { nth: 1 }, { nth: 0, mate }],
    shared: true,
  });
  assert.match(shown, /Call a.*\+19 HP · −8 stamina.*Call d.*Lark.*−3 HP · \+33 stamina/s);
  assert.equal(shown.match(/Armor and headgear/g)?.length, 2);
  assert.deepEqual(padsOf(crew, ['a', 'a', 'c', 'd']).on, ['a', null, null, 'd']);
  const stale = squadPanel(menu, crew, { chosen: 0, on: ['a', 'a', 'b', 'c'] });
  assert.equal(stale.match(/brEmpty/g)?.length, 3);
});

test('the briefing shows an equipped box stack or one drone per soldier', () => {
  const crew = crewOf(['a']);
  const [lead, ...rest] = crew.crew;
  const showing = (utility: string) =>
    squadPanel(
      menu,
      {
        ...crew,
        supplies: { pouch: false, patch: 0, medDrone: 0, supportDrone: 2, ammoCrate: 2 },
        crew: [{ ...lead!, person: { ...lead!.person, utility } }, ...rest],
      },
      padsOf(crew),
    );
  assert.match(showing('Ammo Box'), /<b>3<\/b><small>Ammo Box/);
  for (const name of ['Med Drone', 'Support Drone']) {
    const shown = showing(name);
    assert.ok(shown.includes('<b>1</b><small>' + name));
    assert.doesNotMatch(shown, /Medpatches/);
  }
});

test('a pad an AI commander fills is titled with their callsign, and a selected soldier still replaces them', () => {
  const guest = {
    name: 'Tessa Reed',
    call: 'Gale',
    faction: 'Jovian',
    seed: 23,
    points: 4,
    gun: { foundry: 'Jovian', variant: 5, sight: 1, tuning: {} },
    field: null,
    relief: { id: 'p42', name: 'Ash', role: 'Scout', trait: 'Bold', level: 17, kit: 3 },
  } as const;
  const owner: Mate = {
    ...{ name: 'Mariner', leads: true, down: false, ready: false, mark: null, squad: [], relief: [guest] },
    at: 'console',
  };
  const company: BriefCompany = { mates: [owner], you: 0, locked: false, flown: null, refused: null, plan: null };
  const crew = crewOf(['a']);
  const show = (pads: Pads) => squadPanel(menu, crew, pads, { spots: spotsOf(company) });
  const open = padsOf(crew);
  assert.ok(show(open).includes('Pad </span>2 / ' + pilotName('Ash')));
  assert.match(show(open), /<h2>Gale.*Tessa Reed.*Legendary/s);
  assert.doesNotMatch(show(open), /Scout/);
  const placed = put(open, 'd');
  assert.match(show(placed), /Pad <\/span>2<.*Call d.*Pad <\/span>3 \/ /s);
  assert.ok(show(placed).includes('Pad </span>3 / ' + pilotName('Ash')));
  assert.equal(show(placed).match(/<sg-pilot/g)?.length, 1);
  assert.doesNotMatch(show(padsOf(crew, ['a', 'd', 'e', 'f'])), /<sg-pilot|Ash/);
});
