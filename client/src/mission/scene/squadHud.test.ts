import { updateUnionTags } from '../../platform/unionTags.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fall, SquadState } from '../../rules/squad.ts';
import type { Run } from '../run.ts';
import { activePilot } from '../squad.ts';
import { type Frame, setFrame } from './frame.ts';
import { equipment, fieldStrip, throwEnabled } from './gear.ts';
import { orbitalSlots } from './quickOrbitals.ts';
import { REF_SCREEN } from './screen.ts';
import {
  aidOrder,
  revivePanel,
  callOf,
  commands,
  drawMates,
  drawSquad,
  nameRow,
  obeys,
  orderCell,
  squadChoices,
  squadHint,
  squadHit,
  squadLayout,
  squadPins,
  squadStatus,
  successors,
} from './squadHud.ts';

test('teammates distinguish active drone launches, box refills and treatment, with casualty states first', () => {
  const run = sent();
  const mate = run.squad!.mates[0]!;
  assert.equal(squadStatus(run, { ...mate, patch: 0 }), 'HEALING');
  assert.equal(squadStatus(run, { ...mate, mending: 0 }), 'HEALING');
  assert.equal(squadStatus(run, { ...mate, device: 'ammoCrate' }), 'RESUPPLY');
  for (const device of ['medDrone', 'supportDrone'] as const) {
    assert.equal(squadStatus(run, { ...mate, device }), 'LAUNCH');
    assert.equal(squadStatus(run, { ...mate, device, fall: fall('down', null) }), 'DOWN');
  }
});

const edges = { l: 0, r: 0, t: 0, b: 0, x: 0, y: 0, w: 768, h: 432 };
const fall = (state: Fall['state'], by: number | null, age = 1): Fall => ({ state, by, age });
/** A squad of four, the player on the first pad, each fallen as told. */
function sent(falls: (Fall | null)[] = [], more: Partial<SquadState> = {}) {
  const mates = [1, 2, 3].map((slot) => {
    const fallen = falls[slot] ?? null;
    return { slot, p: { x: 10 * slot, z: 0 }, fall: fallen, out: false, errand: null };
  });
  const squad = { me: 0, fall: falls[0] ?? null, charges: 2, pointed: null, said: null, aid: null, mates, ...more };
  return { p: { x: 0, z: 0, yaw: 0 }, dead: 0, step: 'operation', squad } as unknown as Run;
}

test('the tab and each order answer where they are drawn, on a phone and with a mouse', () => {
  for (const touch of [false, true]) {
    const at = squadLayout(edges, touch, 3),
      run = sent(),
      hit = (x: number, y: number, open = true) => squadHit(run, edges, x, y, touch, open);
    assert.equal(hit(at.left + 4, at.tab + 4), 'tab');
    assert.equal(hit(at.left + at.half + 8, at.tab + 4), null, 'the revives are only told');
    const cells = [0, 1, 2, 3].map((n) =>
      hit(at.left + 9 + (n % 2) * (at.half + 2), at.list + 5 + (n >> 1) * at.stride),
    );
    assert.deepEqual(cells, [0, 1, 2, 3]);
    assert.equal(hit(at.left + 9, at.list + 5, false), null, 'a shut list takes no press');
    assert.equal(hit(at.left + 9, at.list + 2 * at.stride), touch ? null : 4);
    if (touch) assert.ok(at.list + 2 * at.stride < 235, 'clear of the left thumb');
  }
  const alone = { ...sent(), squad: { ...sent().squad!, mates: [] } };
  assert.equal(squadHit(alone, edges, 20, 80, false, true), null);
});

test('a soldier with their hands on somebody, or on the ground, has no throw and no call to make', () => {
  const armed = (run: Run) => throwEnabled({ ...run, frags: 2 });
  const support = { available: [false, true, true, true], cooldown: [0, 0, 0, 0] };
  const calls = ({ squad }: Run) => orbitalSlots({ step: 'operation', profile: {}, squad, support } as never).length;
  assert.ok(armed(sent()) && calls(sent()) > 0);
  for (const run of [sent([null, fall('revive', 0)]), sent([null, fall('carry', 0)]), sent([fall('down', null)])]) {
    assert.ok(!armed(run));
    assert.equal(calls(run), 0);
  }
  assert.ok(armed(sent([null, fall('carry', 2)])), 'another of them carrying changes nothing');
});

test('choosing a successor in Last Stand never competes with the numbered blade or utility slots', () => {
  const run = {
    ...sent([fall('down', null)], { charges: 0 }),
    gun: 'Lobber' as const,
    frag: null,
    action: 'idle' as const,
  };
  assert.equal(successors(run.squad).length, 3);
  const strip = fieldStrip(run, {}, edges, 'keys', false, { keyPreset: 'close' });
  assert.ok(!strip.cells.some(({ key }) => key === '3' || key === '4'));
  assert.equal(equipment(run, {}), null);
});

test('the prompt says what use does for whoever is in reach, and how far along it is', () => {
  const aid = (does: 'revive' | 'carry' | 'lower', held = 0, seconds = 0) => ({
    aid: { does, slot: 2, held, seconds },
  });
  assert.deepEqual(squadHint(sent([], aid('revive', 1, 4)), 'E'), ['E   Hold · Revive Pad 3', { progress: 0.25 }]);
  assert.deepEqual(squadHint(sent([], aid('carry')), 'A'), ['A   Carry Pad 3']);
  assert.deepEqual(squadHint(sent([], aid('lower')), 'Use'), ['Use   Set down Pad 3']);
  assert.equal(squadHint(sent(), 'E'), undefined);
});

test('a fallen player is told who is coming, who is on them, and nothing over the choice of Last Stand', () => {
  assert.deepEqual(squadHint(sent([fall('down', null)]), 'E'), ['You are down']);
  const coming = sent([fall('down', null)]);
  Object.assign(coming.squad!.mates[1]!, { errand: 0 });
  assert.deepEqual(squadHint(coming, 'E'), ['You are down · Pad 3 is coming']);
  assert.equal(squadHint(sent([fall('revive', 1)]), 'E')?.[0], 'Pad 2 · Reviving you');
  assert.equal(squadHint(sent([fall('carry', 3)]), 'E')?.[0], 'Pad 4 · Carrying you');
  const last = sent([fall('down', null), null, fall('down', null)], { charges: 0 });
  assert.equal(squadHint(last, 'E'), undefined);
  assert.deepEqual(
    successors(last.squad).map(({ slot }) => slot),
    [1, 3],
  );
  assert.deepEqual(
    successors(sent([null, fall('down', null)], { charges: 0 }).squad),
    [],
    'only once the player is down',
  );
});

test('somebody alone who is down is told when a soldier of the army beside them comes, and no more', () => {
  const alone = (state: Fall, medics: number[] = []) =>
    ({ ...sent(), squad: { ...sent().squad!, fall: state, mates: [] }, conquest: { medics } }) as unknown as Run;
  assert.deepEqual(squadHint(alone(fall('down', null)), 'E'), ['You are down']);
  assert.deepEqual(squadHint(alone(fall('down', null), [0]), 'E'), ['You are down · An ally is coming']);
  assert.equal(squadHint(alone(fall('revive', null), [0]), 'E')?.[0], 'An ally is reviving you');
  assert.equal(squadHint({ ...alone(fall('down', null)), squad: { ...sent().squad!, mates: [] } }, 'E'), undefined);
});

test('the compass points at whoever is down with nobody on them', () => {
  const run = sent([null, fall('down', null), fall('revive', 3), null]);
  const pins = squadPins(run);
  assert.deepEqual(
    pins.map(({ aid, distance }) => [aid, distance]),
    [[true, 10]],
  );
});

test('another commander is known by their own name, and takes no orders; only the crew the player brought does', () => {
  const company = { seat: 0, names: ['Harrow', 'Quill'], owners: [0, 1, 1, 0], level: 1 };
  const run = { ...sent(), company };
  Object.assign(run.squad!.mates[0]!, { seat: 1 });
  assert.deepEqual([callOf(run, 1), callOf(run, 2)], ['Quill', 'Pad 3']);
  assert.ok(commands(run), 'the soldier on pad 4 is the player’s own');
  const theirs = { ...run, company: { ...company, owners: [0, 1, 1, 1] } };
  assert.ok(!commands(theirs));
  const at = squadLayout(edges, false, 3);
  assert.equal(squadHit(theirs, edges, at.left + 4, at.tab + 4, false, true), null, 'no tab without anyone to order');
});

test('at a Last Stand no commander who is playing is taken over, and one whose page is gone may be', () => {
  const last = sent([fall('down', null)], { charges: 0 });
  Object.assign(last.squad!.mates[0]!, { seat: 1, away: false });
  Object.assign(last.squad!.mates[1]!, { seat: 2, away: true });
  assert.deepEqual(successors(last.squad), [], 'a standing human can still carry us');
  Object.assign(last.squad!, { fall: fall('carry', 1) });
  assert.deepEqual(squadHint(last, 'E'), ['Pad 2 · Carrying you']);
  Object.assign(last.squad!, { fall: fall('down', null) });
  Object.assign(last.squad!.mates[0]!, { fall: fall('down', null) });
  assert.deepEqual(
    successors(last.squad).map(({ slot }) => slot),
    [2, 3],
  );
});

test('those in a vehicle are named one over the other, and those in the player’s own not at all', () => {
  const at = (slot: number, aboard?: number) => ({ slot, ...(aboard !== undefined && { aboard }) });
  const squad = { mates: [at(1, 7), at(2, 7), at(3)] } as unknown as SquadState;
  const rows = (ride?: number) =>
    squad.mates.map((mate) => nameRow({ squad, ride: ride === undefined ? null : { id: ride } } as never, mate));
  assert.deepEqual(rows(), [0, 11, 0]);
  assert.deepEqual(rows(7), [null, null, 0]);
  assert.deepEqual(rows(8), [0, 11, 0]);
});

test('whoever is under a bridge is named and marked there, and not up on its deck', () => {
  const [bed, deck] = [20, 24];
  const height = (_x: number, _z: number, from = Infinity) => (deck <= from ? deck : bed);
  for (const feet of [bed, deck]) {
    const run = sent([null, fall('down', null)]);
    Object.assign(run, { craters: [], t: 1 });
    for (const { p } of run.squad!.mates) Object.assign(p, { motion: { height: feet } });
    const [named, marked]: [number[], number[]] = [[], []];
    const project = (_x: number, y: number) => (named.push(y), { x: 0, y: 0, depth: 0, k: 1 });
    setFrame({ g: { project }, run, field: { height }, screen: REF_SCREEN } as unknown as Frame);
    drawMates(run, (_x, y) => marked.push(y));
    assert.deepEqual(marked, [feet + 0.9]);
    assert.deepEqual(named, [feet + 1.25, feet + 2.06, feet + 2.06]);
  }
});

test('solo army aid is visible without squad controls, and the last order changes when the pool is empty', () => {
  const alone = sent([], { mates: [], charges: 4 });
  const flight = { ...alone, conquest: { medics: [] } };
  assert.equal(revivePanel(alone), undefined);
  assert.equal(revivePanel(flight)?.charges, 4);
  assert.equal(revivePanel({ ...flight, dead: true }), undefined);
  assert.equal(commands(flight), false);
  assert.equal(squadHit(flight, edges, 23, 82, true, false), null);
  assert.equal(aidOrder(1), 'REVIVE');
  assert.equal(aidOrder(0), 'CARRY');
});

test('a field gunner and two squad passengers share one name stack, hidden when we board', () => {
  const squad = { mates: [{ slot: 1, aboard: 7 }, { slot: 2 }, { slot: 3, aboard: 7 }] } as unknown as SquadState;
  const crews = [{ id: 7, pad: 2 }];
  const rows = (ride?: number) =>
    squad.mates.map((mate) =>
      nameRow(
        { squad, conquest: { armour: { crews } }, ride: ride === undefined ? null : { id: ride } } as never,
        mate,
      ),
    );
  assert.deepEqual(rows(), [0, 11, 22]);
  assert.deepEqual(rows(7), [null, null, null]);
});

test('all eight orders hit their own cells, leave the reticle and thumb free and retire the duplicate carry', () => {
  for (const touch of [true, false]) {
    const layout = squadLayout(edges, touch, 3);
    const run = sent([null, fall('down', null)]);
    for (const i of squadChoices.keys()) {
      const cell = orderCell(layout, touch, i);
      assert.ok(cell.x + cell.width < 320);
      if (touch) assert.ok(cell.y + cell.height < 235);
      const x = cell.x + cell.width / 2;
      const y = cell.y + cell.height / 2;
      assert.equal(squadHit(run, edges, x, y, touch, true), i);
      if (i === 7) assert.equal(squadHit(sent([], { charges: 0 }), edges, x, y, touch, true), null);
    }
  }
});

test('touch orders leave the return warning clear with any crew size', () => {
  for (const n of [1, 2, 3]) {
    const layout = squadLayout(edges, true, n, true);
    for (const i of squadChoices.keys()) {
      const cell = orderCell(layout, true, i);
      assert.ok(cell.y > 158 && cell.y + cell.height < 235);
    }
  }
});

test('the field prompt gives separate lift and treatment controls and follows a lift through set-down', () => {
  const aid = { does: 'revive', slot: 1, held: 0, seconds: 3 } as const;
  const run = sent([null, fall('down', null)], { aid });
  assert.match(squadHint(run, 'E')![0], /Hold to revive.*RMB \+ E.*Carry/);
  assert.match(squadHint(run, 'A', 'keys')![0], /RMB \+ A.*Carry/);
  assert.match(squadHint(run, 'A', 'pad')![0], /LT \+ A.*Carry/);
  assert.match(squadHint(run, 'Use', 'touch')![0], /Hold Use to revive or tap Carry/);
  const on = { aid: { ...aid, does: 'lower' as const, seconds: 0 } };
  assert.deepEqual(squadHint(sent([null, fall('lift', 0)], on), 'E'), ['Lifting Pad 2']);
  assert.deepEqual(squadHint(sent([null, fall('lower', 0)], on), 'E'), ['Setting down Pad 2']);
});

test('a relief player can only see other AI successors, never the host’s crew', () => {
  const last = sent([fall('down', null)], { charges: 0 });
  Object.assign(last.squad!.mates[0]!, { seat: 1, away: true, automated: true });
  for (const mate of last.squad!.mates.slice(1)) Object.assign(mate, { restricted: true });
  assert.deepEqual(
    successors(last.squad).map(({ slot }) => slot),
    [1],
  );
});

test('squad names on the field and compact roster follow current Union membership, not the borrowed crew slot', () => {
  const company = { seat: 0, names: ['Harrow', 'Quill Rising'], owners: [0, 1, 1, 0], level: 1 };
  const run = { ...sent(), company };
  Object.assign(run.squad!.mates[0]!, { seat: 1 });
  try {
    updateUnionTags([
      ['Quill Rising', 'DAWN'],
      ['Pad 3', 'FAKE'],
    ]);
    assert.equal(callOf(run, 1), 'Quill Rising [DAWN]');
    assert.equal(callOf(run, 1, true), 'Quill R… [DAWN]');
    assert.equal(callOf(run, 2), 'Pad 3');
  } finally {
    updateUnionTags([]);
  }
  assert.equal(callOf(run, 1), 'Quill Rising');
});

test('rescue prompts mark the active pilot, keeping progress and removing the mark on a same-name handoff', () => {
  const run = sent([], { aid: { does: 'revive', slot: 2, held: 0, seconds: 4 } });
  const mate = run.squad!.mates[1]!;
  const pilot = { id: 'p43', name: 'Ash', reserve: true };
  Object.assign(run, {
    company: { seat: 0, owners: [0, 0, 1, 0], names: ['Harrow', 'Ash'], airRoster: [null, null, pilot] },
  });
  Object.assign(mate, { seat: 1, away: true, automated: true });
  assert.deepEqual(squadHint(run, 'E')?.[1], { pilot: { part: 'detail' } });
  assert.deepEqual(squadHint(run, 'Use', 'touch')?.[1], { pilot: { part: 'action' } });
  Object.assign(run.squad!.aid!, { held: 1 });
  assert.deepEqual(squadHint(run, 'E')?.[1], { pilot: { part: 'detail' }, progress: 0.25 });
  Object.assign(run.squad!, { fall: fall('down', null) });
  Object.assign(mate, { errand: 0 });
  assert.deepEqual(squadHint(run, 'E'), ['You are down · Ash is coming', { pilot: { part: 'detail', end: 3 } }]);
  Object.assign(mate, { away: false, automated: false });
  assert.deepEqual(squadHint(run, 'E'), ['You are down · Ash is coming']);
  Object.assign(mate, { seat: undefined });
  assert.equal(callOf(run, 2), 'Pad 3', 'a vacated reserve seat does not name the recruit');
});

test('a reserve keeps the mark once a player in Last Stand has taken their soldier and left them the fallen one', () => {
  const company = {
    seat: 0,
    owners: [0, 1],
    names: ['Harrow', 'Ash'],
    airRoster: [null, { id: 'p43', name: 'Ash', reserve: true }],
  } as unknown as NonNullable<Run['company']>;
  const body = { ...sent().squad!.mates[0]!, slot: 0, seat: 1, away: true };
  assert.equal(activePilot(company, body)?.id, 'p43');
  assert.equal(activePilot({ ...company, names: ['Harrow', 'Ada'] }, body), undefined, 'the seat is another’s now');
  assert.equal(activePilot(company, { ...body, away: false }), undefined, 'a player has the seat');
});

test('the squad list marks every commander’s rank, an assigned AI’s too, and leaves a recruit the plain bar', () => {
  const run = sent();
  const company = {
    seat: 0,
    owners: [0, 1, 0, 0],
    names: ['Harrow', 'Ash'],
    airRoster: [null, null, { id: 'p43', name: 'Ash', reserve: false }, null],
  };
  Object.assign(run.squad!.mates[0]!, { seat: 1, away: true, automated: true });
  for (const mate of run.squad!.mates) Object.assign(mate, { order: 'follow', p: { ...mate.p, hp: 9, most: 9 } });
  Object.assign(run, { company, t: 1 });
  const at = squadLayout(edges, false, 3);
  const bars: number[] = [];
  const marks: number[] = [];
  const measured: string[] = [];
  const noop = () => undefined;
  const ctx = {
    ...{ save: noop, restore: noop, globalAlpha: 1 },
    fillText: noop,
    measureText(words: string) {
      measured.push(words);
      return { width: words.length * 6 };
    },
    fillRect(x: number, y: number, w: number, h: number) {
      if (x === at.left + 2 && w === 2 && h === 8) bars.push((y - 3 - at.top) / 15);
      if (x > at.left + 26 && x < at.left + 78 && y >= at.top && y < at.tab && w <= 12 && h <= 12)
        marks.push(Math.floor((y - at.top) / 15));
    },
  };
  setFrame({ run, ctx, prefs: {}, screen: REF_SCREEN } as unknown as Frame);
  drawSquad({ glyphs: {} }, run, 'keys', false);
  assert.deepEqual(bars, [2]);
  assert.deepEqual([...new Set(marks)], [1], 'only the pilot of the two named Ash gets the glyph');
  assert.deepEqual(
    run.squad!.mates.map((mate) => obeys(run.company, mate)),
    [false, false, true],
    'only the recruit takes orders',
  );
  assert.deepEqual(
    run.squad!.mates.map((mate) => squadStatus(run, mate)),
    ['10 M', '20 M', 'FOLLOW'],
  );
  assert.ok(commands(run));
  const pilot = company.airRoster[2]!;
  Object.assign(pilot, { name: 'Harrow Nine', tag: 'MINT' });
  drawSquad({ glyphs: {} }, run, 'keys', false);
  drawSquad({ glyphs: {} }, run, 'keys', false);
  Object.assign(pilot, { tag: 'DAWN' });
  drawSquad({ glyphs: {} }, run, 'keys', false);
  assert.deepEqual(measured, ['Harrow … [MINT]', 'Harrow … [DAWN]']);
  let letters = '';
  const glyphs = new Proxy(
    {},
    {
      get: (_, key: string) => {
        letters += key;
      },
    },
  );
  drawSquad({ glyphs }, run, 'touch', true);
  assert.match(letters, /MY CREW/);
  letters = '';
  Object.assign(run.squad!, { pointed: 3 });
  drawSquad({ glyphs }, run, 'touch', true);
  assert.match(letters, /TO PAD 4.*MOVE CREW.*CREW FOCUS/);
  Object.assign(run.squad!, { pointed: null });
  Object.assign(run.squad!.mates[2]!, { fall: fall('down', null) });
  assert.ok(!commands(run), 'the two commanders still standing cannot be ordered');
  assert.equal(revivePanel(run)?.charges, 2);
  for (const touch of [true, false]) {
    const layout = squadLayout(edges, touch, 3);
    for (const y of [layout.tab, layout.list])
      assert.equal(squadHit(run, edges, layout.left + 4, y + 4, touch, true), null);
  }
});
