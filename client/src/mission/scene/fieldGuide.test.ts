import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Profile, Run } from '../run.ts';
import { callGuide, FieldGuide } from './fieldGuide.ts';
import type { Hands } from './heavyHint.ts';
import { conquest, hold, exit, sortie } from './missionHudForTests.ts';

const file = { alias: 'Mercer' } as Profile;
const p = { hp: 100, stam: 100, x: 0, z: -48 };
const support = { available: [true, false, false, false], selected: 0 };
const scene = (more: object) =>
  ({ step: 'throw', t: 20, gun: 'Dorset', action: 'idle', p, sites: [], host: [], support, ...more }) as unknown as Run;
const guide = (more: object, mode: Hands = 'keys', profile = file) =>
  new FieldGuide().hint(scene(more), profile, mode, false, -1, false);

test('the first row calls Gatling in the lane or the Boost pack at the west relay', () => {
  for (const [device, hold, sheathe, cast, row] of [
    ['keys', 'Tap Q', '3', 'Q', '1'],
    ['pad', 'Hold D-pad ↑', 'Hold B', 'D-pad ↑', 'A'],
    ['touch', 'Orbitals', 'Sheathe', 'Cast', 'Tap'],
  ] as const) {
    assert.ok(guide({}, device)?.startsWith(hold));
    assert.ok(guide({ blade: { drawn: true } }, device)?.startsWith(sheathe));
    assert.ok(guide({ support: { ...support, selected: 1 }, ordnance: 'ready' }, device)?.startsWith(cast));
    assert.ok(callGuide(scene({ action: 'orbitals' }), file, device, true)?.startsWith(row));
    const relay = { step: 'breach', p: { ...p, x: -8.5, z: 196 }, support: { available: [false, false, false, true] } };
    assert.match(guide(relay, device)!, /Boost pack/);
    assert.ok(callGuide(scene(relay), file, device, true)?.startsWith(row));
    assert.equal(guide({ ...relay, support: { available: [false, false, false, false] } }, device), undefined);
    assert.equal(guide({ step: 'inbound' }, device), undefined);
    assert.equal(guide({ p: { ...p, z: -53 } }, device), undefined);
    assert.equal(guide({ p: { ...p, z: -47 } }, device), undefined);
  }
});

test('a deployment aims while the row is held and distinguishes overhead cover and rearming', () => {
  const brought = [{ slot: 7, ready: true }];
  const deployed = { step: 'operation', sortie, brought };
  const armed = {
    ...deployed,
    action: 'throw',
    ordnance: 'ready',
    support: { ...support, selected: 7, target: { x: 0, z: 0 } },
  };
  for (const mode of ['keys', 'pad', 'touch'] as const) {
    assert.match(
      callGuide(scene(deployed), file, mode, true)!,
      mode === 'touch' ? /Drag to aim. Lift to throw/ : /to aim. Release to throw/,
    );
    assert.match(callGuide(scene(armed), file, mode, false)!, /to throw/);
    assert.match(
      callGuide(scene({ ...armed, support: { ...armed.support, target: { covered: true } } }), file, mode, false)!,
      /open sky/,
    );
    assert.match(
      callGuide(scene({ ...deployed, brought: [{ slot: 6, ready: false, left: 0, away: false }] }), file, mode, true)!,
      /Rearm/,
    );
    assert.equal(callGuide(scene({ ...deployed, expedition: {} }), file, mode, true), undefined);
  }
});

test('a lesson follows an input change, expires on room time and waits before introducing another', () => {
  const state = new FieldGuide();
  const read = (t: number, mode: Hands, profile = file) =>
    state.hint(scene({ step: 'search', p: { ...p, z: 410 }, t }), profile, mode, false, -1, false);
  assert.match(read(1, 'keys')!, /^M   /);
  assert.match(read(4.99, 'touch')!, /^Codex   /);
  assert.equal(read(5, 'keys'), undefined);
  const encounter = (t: number) =>
    state.hint(scene({ step: 'breach', contactClosed: true, t }), file, 'pad', false, -1, false);
  assert.equal(encounter(8.9), undefined);
  assert.match(encounter(9)!, /LT   Aim     RT   Fire/);
  assert.equal(read(1, 'keys'), undefined);
  assert.match(read(1, 'pad', { ...file, alias: 'Hale' })!, /^View   /);
});

test('map pins wait for the actual briefing and movement tips respect charge and stamina', () => {
  const sites = [{ linked: false }, { linked: false }];
  for (const [step, z] of [
    ['breach', 217],
    ['survivors', 90],
  ] as const) {
    assert.equal(guide({ step, sites, p: { ...p, z: z + 1 } }), undefined);
    assert.match(guide({ step, sites, p: { ...p, z } })!, /Pin a route/);
    assert.equal(guide({ step, sites: [{ linked: true }, sites[1]], p: { ...p, z } }), undefined);
  }
  const jump = (kind: string, charge: number, stam = 100) =>
    guide({ step: 'breach', p: { ...p, stam, motion: { kind, charge, ledge: 0 } } }, 'touch', {
      ...file,
      boostPack: true,
    });
  assert.match(jump('ground', 1)!, /^Jump/);
  assert.match(jump('jump', 1)!, /^Boost/);
  assert.equal(jump('ground', 0.99), undefined);
  assert.equal(jump('jump', 1, 13), undefined);
});

test('only suggest a usable Medpatch, an available reload, or a drawn and ready blade', () => {
  const utility = { stock: 1, item: { kind: 'medkit' } };
  const hurt = { step: 'operation', utility, p: { ...p, hp: 46 } };
  assert.equal(guide(hurt, 'pad'), 'D-pad ←   Use a Medpatch');
  assert.equal(guide({ ...hurt, soldier: { bionicArm: true } }), undefined);
  assert.equal(guide({ ...hurt, utility: { ...utility, stock: 0 } }), undefined);
  const armory = { foundry: 'Dorset', mag: 20, rounds: 4, loadedRounds: 9, reserve: 5 };
  assert.equal(guide({ step: 'survivors', armory }, 'pad'), 'X   Reload');
  assert.equal(guide({ step: 'survivors', armory: { ...armory, reserve: 0 } }), undefined);
  assert.match(
    guide({
      step: 'survivors',
      gun: 'Crimson',
      armory: { ...armory, foundry: 'Crimson', loadedRounds: 20, reserve: 12 },
    })!,
    /Vent/,
  );
  assert.match(guide({ step: 'survivors', blade: { drawn: true, ready: true } }, 'touch')!, /^Hold Strike/);
  assert.equal(guide({ step: 'survivors', blade: { drawn: true, ready: false } }, 'touch'), undefined);
});

test('orders follow a living crew member and the remaining recovery charges', () => {
  const mate = { slot: 1, fall: null, out: false };
  const down = { slot: 2, fall: { by: null }, out: false };
  const orders = (mates: object[], charges = 1) =>
    guide({ step: 'operation', hold: { exit }, squad: { me: 0, charges, mates } }, 'pad');
  assert.match(orders([mate])!, /^Hold D-pad ↓   Give squad orders/);
  assert.match(orders([mate, down])!, /REVIVE/);
  assert.match(orders([mate, down], 0)!, /CARRY/);
  assert.equal(orders([down]), undefined);
  assert.equal(orders([{ ...mate, seat: 1 }, down]), undefined);
  assert.equal(orders([mate, { ...down, fall: { by: 0 } }]), undefined);
});

const company = { seat: 0, names: ['Mercer'], owners: [0], level: 0 };
const ore = { x: 32, z: p.z, taken: null, kind: 'alloy', count: 2, ore: 'intact' } as const;
const loose = { x: 8, z: p.z, taken: null, kind: 'weapon', count: 1 } as const;

test('a deposit teaches the actual Codex and mine controls, then the two kinds of packed loot', () => {
  const state = new FieldGuide();
  const prefs = { customKeys: { standard: { codex: 'L', interact: 'O' } } };
  const hint = (t: number, mode: Hands, x: number, items: object[] = [], extra = {}) =>
    state.hint(
      scene({
        step: 'operation',
        company,
        t,
        hold: { ...hold, cargo: { pack: { items } }, finds: [{ ...ore, x }], ...extra },
      }),
      file,
      mode,
      false,
      -1,
      false,
      prefs,
    );
  assert.match(hint(0, 'keys', 32)!, /^L   .*Silver hexagons/);
  assert.match(hint(2, 'pad', 22)!, /^View   .*Alloy/);
  assert.match(hint(3, 'touch', 11)!, /^Codex   .*Alloy/);
  assert.equal(hint(4, 'keys', 8), undefined);
  assert.match(hint(8, 'keys', 8)!, /^Hold O   Mine Alloy/);
  assert.match(hint(9, 'pad', 8)!, /^Hold A   Mine Alloy/);
  assert.match(hint(10, 'touch', 8)!, /^Hold Use   Mine Alloy/);
  assert.equal(hint(11, 'touch', 1, [], { use: { does: 'take' } }), undefined);
  const items = [
    { id: 'field-ore', kind: 'alloy' },
    { id: 'field-l0', kind: 'material' },
  ];
  assert.equal(hint(16, 'keys', 1, items, { cargo: { source: { items: [] }, pack: { items } } }), undefined);
  assert.match(hint(17, 'keys', 1, items, { finds: [] })!, /anyone extracts/);
  assert.equal(hint(22, 'keys', 1, items, { finds: [] }), undefined);
  assert.match(hint(25, 'keys', 1, items, { finds: [] })!, /personal finds/);
  assert.equal(hint(0, 'keys', 32, items), undefined, 'same commander, new deployment');
  assert.match(guide({ step: 'operation', hold: { ...hold, cargo: { pack: { items } } } })!, /Training/);
});

test('a loose find must still be present, on the scanner and clear of priority actions', () => {
  const see = (find: object, extra = {}, run = {}) =>
    guide({ step: 'operation', hold: { ...hold, finds: [find], ...extra }, ...run });
  for (const find of [
    { ...ore, ore: 'broken' },
    { ...ore, x: 60 },
    { ...ore, taken: 0 },
    { ...ore, ore: undefined, container: 'locker' },
    { ...loose, searched: true },
    { ...loose, container: 'safe' },
  ])
    assert.equal(see(find), undefined);
  assert.match(see({ ...ore, x: 89 }, {}, { worlds: ['crystal'] })!, /Alloy/);
  assert.equal(see({ ...ore, x: 90 }, {}, { worlds: ['crystal'] }), undefined);
  assert.match(see(loose)!, /^Hold E   Search weapon cases/);
  assert.match(see({ ...loose, kind: 'shards' })!, /satchels/);
  for (const extra of [{ use: { does: 'take' } }, { outcome: 'out' }, { exit: { ...exit, phase: 'arriving' } }])
    assert.equal(see(ore, extra), undefined);
  for (const run of [{ hurt: 1 }, { aim: 1 }, { paused: true }, { action: 'fire' }, { returnToArea: {} }])
    assert.equal(see(ore, {}, run), undefined);
  assert.match(see(ore, { exit: { ...exit, phase: 'ready' } })!, /transmat/);
  for (const job of [{ conquest: { ...conquest, finds: [ore] } }, { sortie: { ...sortie, finds: [ore] } }])
    assert.match(guide({ step: 'operation', ...job })!, /Alloy/);
});

test('cargo guidance distinguishes carried supplies from new finds and yields to extraction', () => {
  const read = (items: object[], phase = 'locked') =>
    guide({ step: 'operation', company, hold: { exit: { ...exit, phase }, cargo: { pack: { items } } } });
  const old = { kind: 'medkit', id: 'packed-0' };
  assert.equal(read([old]), undefined);
  assert.match(read([{ ...old, found: 1 }])!, /personal finds/);
  assert.match(read([{ kind: 'credits', id: 'field-1' }])!, /personal finds/);
  assert.match(read([old, { kind: 'alloy', id: 'field-1' }])!, /anyone extracts/);
  assert.match(read([{ ...old, found: 1 }], 'ready')!, /transmat/);
  assert.equal(read([{ ...old, found: 1 }], 'closing'), undefined);
});

test('no extra lesson during a drill, a film, a rescue, an injury or an urgent warning', () => {
  for (const more of [
    { dead: 1 },
    { p: { ...p, hp: 0 } },
    { note: {} },
    { step: 'awaken' },
    { utility: { held: true } },
    { squad: { fall: {}, mates: [] } },
    { squad: { out: true, mates: [] } },
    { returnToArea: {} },
    { ride: {} },
    { action: 'frag' },
    { aim: 1 },
  ])
    assert.equal(guide(more), undefined);
  for (const profile of [
    { ...file, drill: true },
    { ...file, practice: true },
  ] as const)
    assert.equal(guide({}, 'keys', profile), undefined);
});

test('the aid on a rifle burst needs a live bracket, even during the relay fight', () => {
  const read = (bracketed: boolean) =>
    new FieldGuide().hint(scene({ step: 'pad', age: 8 }), file, 'keys', false, -1, bracketed);
  assert.equal(read(false), undefined);
  assert.match(read(true)!, /Sidestep the burst/);
});

test('the Defense setup and breaker advice read the actual fort and leave the field plate free for interactions', () => {
  const hold = { exit, phase: 'ready', fort: { kits: 1 }, gates: [{ bars: 'open' }] };
  assert.match(guide({ step: 'operation', hold })!, /Reinforce/);
  assert.equal(guide({ step: 'operation', hold: { ...hold, fort: { kits: 0 } } }), undefined);
  assert.match(guide({ step: 'operation', hold: { ...hold, fort: { outage: 4 } } })!, /breaker at the machine/);
  assert.equal(guide({ step: 'operation', hold: { ...hold, use: { does: 'shut' } } }), undefined);
});

test('a spent Fletcher can be rearmed and the second group of shortcuts needs RB', () => {
  const unavailable = { slot: 5, ready: false, away: true, left: 0 };
  const row = { slot: 6, ready: false, away: false, left: 0 };
  const read = (mode: Hands, last: object) =>
    callGuide(
      scene({
        step: 'operation',
        sortie,
        brought: [unavailable, unavailable, unavailable, unavailable, unavailable, last],
      }),
      file,
      mode,
      true,
    );
  assert.match(read('keys', row)!, /^6   Rearm/);
  assert.match(read('pad', row)!, /^RB \+ B   Rearm/);
  assert.match(read('touch', row)!, /^Tap Rearm/);
  assert.match(read('pad', { slot: 7, ready: true })!, /^Hold RB \+ B.*Release B/);
  assert.equal(read('keys', unavailable), undefined);
});

test('a ready weapon follows the actual Switch target and an empty alternative is never offered', () => {
  const armory = { foundry: 'Dorset', weapon: 'Old', rounds: 0, loadedRounds: 0, reserve: 0, mag: 20 };
  const otherArmory = { ...armory, weapon: 'Horizon', rounds: 4, loadedRounds: 4 };
  const equipped = { step: 'operation', hold: { exit }, ammo: { Dorset: 0 }, armory, otherArmory };
  const swap = (more: object, mode: Hands = 'keys') =>
    new FieldGuide().hint(scene({ ...equipped, ...more }), file, mode, true, -1, false);
  assert.match(swap({})!, /^X   Out of ammo · Switch to Horizon/);
  assert.match(swap({}, 'pad')!, /^Y   /);
  assert.match(swap({}, 'touch')!, /^Swap   /);
  assert.equal(swap({ otherArmory: armory }), undefined);
  assert.match(
    swap({ armory: { ...armory, secondaryActive: true }, ammo: { Dorset: 0, Lobber: 5 } })!,
    /Switch to Lobber/,
  );
  assert.match(
    swap({ gun: 'Crimson', armory: { ...armory, foundry: 'Crimson', rounds: 4, loadedRounds: 20 } })!,
    /Switch to Horizon/,
  );
});

test('an idle blade can heal, a mantle interrupts it and a quick cut never teaches a reload', () => {
  const blade = { drawn: true, ready: true };
  const pLow = { ...p, hp: 40 };
  const wounded = { step: 'operation', utility: { stock: 1, item: { kind: 'medkit' } }, blade, p: pLow };
  assert.match(guide(wounded, 'touch')!, /Utility   Use a Medpatch/);
  for (const kind of ['climb', 'mantle'])
    assert.equal(guide({ ...wounded, p: { ...pLow, motion: { kind } } }), undefined);
  assert.equal(guide({ ...wounded, blade: { drawn: true, ready: false, action: 'light1' } }), undefined);
  assert.equal(guide({ ...wounded, blade: { drawn: false, ready: false, action: 'quick' } }), undefined);
});

test('spent advice stops competing with the next lesson even with the same wound or magazine', () => {
  const state = new FieldGuide();
  const armory = { foundry: 'Dorset', mag: 20, rounds: 5, loadedRounds: 15, reserve: 10 };
  const read = (t: number) =>
    state.hint(
      scene({
        step: 'operation',
        t,
        sortie,
        armory,
        utility: { stock: 1, item: { kind: 'medkit' } },
        p: { ...p, hp: 45 },
      }),
      file,
      'keys',
      false,
      -1,
      false,
    );
  assert.match(read(0)!, /Medpatch/);
  assert.match(read(8)!, /Reload/);
  assert.match(read(16)!, /mission objectives/);
  assert.equal(read(24), undefined);
  assert.equal(guide({ step: 'operation', armory: { ...armory, rounds: 0 } }), undefined);
  assert.equal(guide({ step: 'operation', armory: { ...armory, loadedRounds: 5 } }), undefined);
});

test('the heavy primer also observes the boundary, captures, live grenades and extraction', () => {
  const equipped = {
    step: 'operation',
    hold: { exit },
    brought: [{ slot: 12 }],
    gun: 'Lobber',
    ammo: { Lobber: 6 },
    heavy: { spares: 2 },
  };
  for (const more of [
    { returnToArea: {} },
    { hurt: 1 },
    { frag: { age: 0.1 } },
    { hold: { exit: { ...exit, phase: 'closing' } } },
    { squad: { out: true, mates: [] } },
  ])
    assert.equal(guide({ ...equipped, ...more }), undefined);
  assert.match(guide(equipped)!, /Lob a grenade/);
});

test('command’s radio leaves the help for a beacon up, and a squadmate’s line still takes its place', () => {
  const armed = {
    step: 'operation',
    sortie,
    brought: [{ slot: 7, ready: true }],
    action: 'throw',
    ordnance: 'ready',
    support: { ...support, selected: 7, target: { x: 0, z: 0 } },
  };
  const line = { who: 'Dorset command', text: 'Fleetfall. Get clear.', born: 19, end: 22 };
  const command = { ...line, command: { serial: 1, distress: false } };
  assert.match(callGuide(scene({ ...armed, note: command }), file, 'keys', false)!, /to throw/);
  assert.equal(callGuide(scene({ ...armed, note: line }), file, 'keys', false), undefined);
});

test('the live lesson follows the device preset and menu mode independently', () => {
  const hint = (more: object, keyPreset: 'close' | 'classic') =>
    new FieldGuide().hint(scene(more), file, 'keys', false, -1, false, { keyPreset, ordnanceMode: 'hold' });
  assert.match(hint({}, 'close')!, /^Hold Q/);
  assert.match(hint({ blade: { drawn: true } }, 'classic')!, /^Z   Sheathe/);
  const wounded = { step: 'operation', p: { ...p, hp: 35 }, utility: { stock: 1, item: { kind: 'medkit' } } };
  assert.match(hint(wounded, 'close')!, /^4   Use a Medpatch/);
  assert.match(hint(wounded, 'classic')!, /^F   Use a Medpatch/);
});

test('movement, reloading and squad tips update without changing controller and touch labels', () => {
  const prefs = { customKeys: { standard: { jump: 'L', crouch: 'O', reload: '5', orders: 'N' } } };
  const hint = (more: object, mode: Hands = 'keys') =>
    new FieldGuide().hint(scene(more), file, mode, false, -1, false, prefs);
  const walk = { step: 'search', p: { ...p, z: 340 } };
  assert.equal(hint(walk), 'L   Jump     O   Crouch');
  assert.equal(hint(walk, 'pad'), 'LB   Jump     R3   Crouch');
  assert.equal(hint(walk, 'touch'), 'Jump   Clear obstacles     Low   Crouch');
  const armory = { foundry: 'Dorset', mag: 20, rounds: 4, loadedRounds: 9, reserve: 5 };
  assert.equal(hint({ step: 'survivors', armory }), '5   Reload');
  const squad = { me: 0, charges: 1, mates: [{ slot: 1, fall: null, out: false }] };
  assert.match(hint({ step: 'operation', hold: { exit }, squad })!, /^Hold N   Give squad orders/);
});
