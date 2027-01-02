import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readSigil, sigilColors, sigilGrid, sigilKey } from '../platform/unionSigil.ts';
import { accents, bases, frames, marks, metals, patterns, tints } from '../../../shared/union/catalog.ts';
import { badge } from './unionArt.ts';
import { test } from 'node:test';
import { act, createRegistry, register, view } from '../../../shared/union/registry.ts';
import type { UnionChoice, UnionPlace } from '../platform/union.ts';
import { updateUnionTags, unionTag } from '../platform/unionTags.ts';
import { openPage, Piece } from './deskPageForTests.ts';
import { registryFields } from './menuText.ts';
import { chatRow } from './chatPanel.ts';
import { equippedRoster, groupList } from './socialPanel.ts';
import { soloRoster } from '../platform/social.ts';
import { Menus } from './menu.ts';
import { PadEdges } from './menuKeys.ts';
import { unionScreen } from './unionScreen.ts';

test('the pause card and wardrobe use the live suffix and protect anonymous aliases', () => {
  const page = openPage();
  page.body.innerHTML = '<h2 data-alias></h2><h2 data-alias></h2>';
  const paused = { alias: 'Sora', anonymous: false };
  const menu = Object.assign(Object.create(Menus.prototype) as object, { paused, panel: page.body });
  const update = () => Menus.prototype.unionNames.call(menu as unknown as Menus);
  const labels = () => Array.from(page.body.querySelectorAll('[data-alias]'), (entry) => entry.textContent);
  updateUnionTags([['Sora', 'GOLD']]);
  update();
  assert.deepEqual(labels(), ['Sora [GOLD]', 'Sora [GOLD]']);
  updateUnionTags([['Sora', 'NOVA']]);
  update();
  assert.deepEqual(labels(), ['Sora [NOVA]', 'Sora [NOVA]']);
  paused.anonymous = true;
  update();
  assert.deepEqual(labels(), ['Commander', 'Commander']);
  paused.anonymous = false;
  updateUnionTags([]);
  update();
  assert.deepEqual(labels(), ['Sora', 'Sora']);
});
test('transport failures preserve the exit action, and a closed station drops its input listeners', () => {
  const page = openPage();
  Object.defineProperty(globalThis, 'HTMLInputElement', { configurable: true, value: class Input extends Piece {} });
  Object.assign(Piece.prototype, { scrollTo: () => {} });
  const state = createRegistry(1);
  const actor = register(state, { id: 'pilot', ai: false, name: 'Esker', credits: 7000, foundry: 'Crimson' });
  act(state, actor.id, { type: 'apply' });
  act(state, actor.id, { type: 'found', name: 'River Crew', tag: 'WAVE', sigil: { base: 1, mark: 2, tint: 4 } });
  act(state, actor.id, { type: 'pledge', credits: 6000 });
  act(state, actor.id, { type: 'frigate' });
  act(state, actor.id, { type: 'board' });
  const presses: UnionChoice[] = [];
  const focus: boolean[] = [];
  const hall = unionScreen(
    (choice) => presses.push(choice),
    () => {},
    (active) => focus.push(active),
  );
  const post = { kind: 'union', place: 'social', view: view(state, actor.id), revision: 5 } as const;
  hall.show({ ...post, tags: [['Esker', 'WAVE']] });
  const old = page.find('#unionHall');
  hall.show({ ...post, refused: 'The accounts service is unreachable.' });
  assert.match(page.find('footer').textContent, /Refresh/);
  const depart = Array.from(page.find('footer').querySelectorAll('button')).find(
    (element) => element.textContent === 'Disembark',
  );
  assert.ok(depart);
  depart.click();
  assert.deepEqual(presses, [{ kind: 'union', action: { type: 'exit' }, revision: 5 }]);
  hall.show({ kind: 'union', place: null });
  assert.equal(hall.active, false);
  hall.show(post);
  old.dispatchEvent(new Event('cancel', { cancelable: true }));
  assert.equal(presses.length, 1);
  page.press('Escape');
  assert.equal(presses.at(-1)?.action, 'close');
  hall.dispose();
  assert.deepEqual(focus, [true, false, true, false]);
  assert.equal(unionTag('Esker'), '');
  assert.equal(page.querySelector('#unionHall'), null);
});

/** The hall of a commander aboard their Union's frigate. */
function openHall() {
  const page = openPage();
  Object.defineProperty(globalThis, 'HTMLInputElement', { configurable: true, value: class Input extends Piece {} });
  Object.assign(Piece.prototype, { scrollTo: () => {} });
  const state = createRegistry(1);
  const actor = register(state, { id: 'pilot', ai: false, name: 'Esker', credits: 7000, foundry: 'Crimson' });
  act(state, actor.id, { type: 'apply' });
  act(state, actor.id, { type: 'found', name: 'River Crew', tag: 'WAVE', sigil: { base: 1, mark: 2, tint: 4 } });
  act(state, actor.id, { type: 'pledge', credits: 6000 });
  act(state, actor.id, { type: 'frigate' });
  act(state, actor.id, { type: 'board' });
  const choices: UnionChoice[] = [];
  const cues: string[] = [];
  const hall = unionScreen(
    (choice) => choices.push(choice),
    (cue) => cues.push(cue),
    () => {},
  );
  const open = (place: UnionPlace) => hall.show({ kind: 'union', place, revision: 1, view: view(state, actor.id) });
  return { page, hall, choices, cues, open };
}
const padded = (held: number[], axes = [0, 0]) => ({
  ...{ standard: true, buttons: [], axes },
  pressed: Array.from({ length: 17 }, (_none, i) => held.includes(i)),
});

test('a button or stick held as the hall opens or closes does nothing on the other side until it is let go', () => {
  const { page, hall, choices, open } = openHall();
  assert.deepEqual(hall.pad(padded([0], [1, 0])), padded([0], [1, 0]), 'the game has the pad while the hall is shut');
  open('exit');
  assert.equal(page.activeElement.textContent, 'Cancel');
  assert.equal(hall.pad(padded([0], [0.9, 0])), undefined);
  assert.ok(page.querySelector('#uhPrompt'), 'the press on the door does not answer what the door asks');
  assert.equal(page.activeElement.textContent, 'Cancel', 'nor does the tilted stick walk from it');
  hall.pad(padded([]));
  hall.pad(padded([0]));
  assert.equal(page.querySelector('#uhPrompt'), null);
  hall.pad(padded([]));
  page.find('.uhQuit').focus();
  hall.pad(padded([0]));
  assert.equal(choices.pop()?.action, 'close');
  hall.show({ kind: 'union', place: null });
  const after = hall.pad(padded([0, 2]))?.pressed;
  assert.deepEqual(after, padded([2]).pressed, 'the press that closed the hall opens it no second time');
  hall.pad(padded([]));
  assert.deepEqual(hall.pad(padded([0])), padded([0]));
});

test('the pad leaves the pause menu alone while the hall is open over it', () => {
  const page = openPage();
  const done: string[] = [];
  const menu = Object.assign(Object.create(Menus.prototype) as object, {
    ...{ edges: new PadEdges(), route: 'paused' },
    panel: Object.assign(page.body, { classList: { contains: () => false } }),
    back: () => done.push('back'),
  }) as unknown as Menus;
  const frame = (held: number[], covered: boolean) => {
    const buttons = Array.from({ length: 17 }, (_none, i) => ({ pressed: held.includes(i) }));
    menu.frame([{ connected: true, index: 0, mapping: 'standard', axes: [], buttons } as unknown as Gamepad], covered);
  };
  frame([1], true);
  frame([1], false);
  assert.deepEqual(done, [], 'the B that closed the hall does not close the menu as well');
  frame([], false);
  frame([1], false);
  assert.deepEqual(done, ['back']);
});

test('a lost connection is heard once, not at every try', () => {
  const { hall, cues, open } = openHall();
  open('social');
  const lost = { kind: 'union', place: 'social', refused: 'The accounts service is unreachable.' } as const;
  for (let i = 0; i < 3; i++) hall.show(lost);
  assert.equal(cues.filter((cue) => cue === 'court.refuse').length, 1);
  hall.show({ ...lost, done: 'request' });
  assert.equal(cues.filter((cue) => cue === 'court.refuse').length, 2, 'an order of the player is always answered');
});

test('room plans show the exact prop quote, respond to a concurrent purchase and spend only after confirmation', () => {
  const page = openPage();
  Object.defineProperty(globalThis, 'HTMLInputElement', { configurable: true, value: class Input extends Piece {} });
  Object.assign(Piece.prototype, { scrollTo: () => {} });
  const state = createRegistry(1);
  const actor = register(state, { id: 'pilot', ai: false, name: 'Esker', credits: 7000, foundry: 'Crimson' });
  act(state, actor.id, { type: 'apply' });
  act(state, actor.id, { type: 'found', name: 'River Crew', tag: 'WAVE', sigil: { base: 1, mark: 2, tint: 4 } });
  act(state, actor.id, { type: 'pledge', credits: 6000 });
  act(state, actor.id, { type: 'frigate' });
  act(state, actor.id, { type: 'board' });
  const choices: UnionChoice[] = [];
  const hall = unionScreen(
    (choice) => choices.push(choice),
    () => {},
    () => {},
  );
  const show = (revision: number) =>
    hall.show({ kind: 'union', place: 'layout', revision, view: view(state, actor.id) });
  const button = (label: string) => {
    const found = page.body.querySelectorAll('button').find((entry) => entry.textContent.startsWith(label));
    assert.ok(found, label);
    return found;
  };
  show(1);
  button('Stargazer').click();
  assert.equal(page.body.querySelectorAll('.uhPlanned span').length, 11);
  assert.ok(button('Install Stargazer').disabled);
  actor.writs = actor.earned = 100;
  show(2);
  button('Install Stargazer').click();
  assert.match(page.find('#uhPrompt').textContent, /65 personal Writs.*donate 11/);
  act(state, actor.id, { type: 'purchase', item: 'sofa' });
  show(3);
  assert.equal(page.querySelector('#uhPrompt'), null);
  assert.equal(choices.length, 0);
  button('Install Stargazer').click();
  assert.match(page.find('#uhPrompt').textContent, /57 personal Writs.*10 new.*donate 11.*1 from your inventory/);
  button('Confirm').click();
  assert.deepEqual(choices, [
    { kind: 'union', action: { type: 'furnish', plan: 'Stargazer', cost: 57, donating: 11 }, revision: 3 },
  ]);
  const order = choices[0]!.action;
  assert.ok(typeof order === 'object');
  act(state, actor.id, order);
  hall.show({ kind: 'union', place: 'layout', revision: 4, view: view(state, actor.id), done: 'furnish' });
  assert.equal(actor.writs, 35);
  assert.doesNotMatch(page.body.textContent, /Empty deck/);
  const firstTile = page.find('.uhDeck button');
  firstTile.focus();
  page.press('Tab');
  assert.equal(page.activeElement, button('Arrange in 3D'));
  button('Arrange in 3D').click();
  assert.ok(page.activeElement.closest('.uhTray'));
  assert.ok(page.find('#unionHall').hasAttribute('data-fitting'));
  const right = { standard: true, buttons: [], pressed: [], axes: [1, 0] };
  hall.pad(right);
  assert.equal(choices.at(-1)?.draft?.x, 1);
  hall.pad(right);
  assert.equal(choices.at(-1)?.draft?.x, 1, 'holding the stick does not repeatedly skip tiles');
  hall.pad({ ...right, pressed: [false, false, true] });
  assert.equal(choices.at(-1)?.draft?.turn, 1);
  page.press('Escape');
  assert.equal(page.find('#unionHall').hasAttribute('data-fitting'), false);
  assert.equal(page.activeElement, button('Arrange in 3D'));
  assert.equal(choices.at(-1)?.action, 'preview');
  assert.equal(choices.at(-1)?.draft, undefined);
  hall.dispose();
});

test('the vessel registry and commander wardrobe reflect the active slot without replacing pending registry fields', () => {
  const page = openPage();
  page.body.innerHTML = registryFields + '<span data-writs hidden></span><button data-union-outfit hidden></button>';
  const paused = { alias: 'Esker', anonymous: false };
  const menu = Object.assign(Object.create(Menus.prototype) as object, {
    slot: 2,
    paused,
    panel: page.body,
  }) as unknown as Menus;
  const record = {
    slot: 2,
    foundry: 'Dorset',
    writs: 46,
    tag: 'WAVE',
    owned: true,
    equipped: false,
    outfit: true,
    sigil: { base: 1, mark: 0, tint: 1 },
  };
  const field = page.find('#hullName');
  field.focus();
  menu.unionNames(undefined, record);
  assert.match(page.find('[data-hull-foundry]').textContent, /Dorset/);
  assert.ok(page.find('[data-hull-foundry] image'));
  assert.equal(page.find('#unionGear').disabled, false);
  assert.match(page.find('#unionGear').textContent, /Equip/);
  assert.match(page.find('[data-writs]').textContent, /Writs 46/);
  assert.ok(!page.find('[data-union-outfit]').hidden);
  menu.unionNames(undefined, { ...record, equipped: true });
  assert.match(page.find('#unionGear').textContent, /\[WAVE\]/);
  assert.ok(page.find('#unionGear .uhBadge'));
  assert.equal(page.activeElement, field);
  for (const other of [{ ...record, slot: 3 }, null]) {
    menu.unionNames(undefined, other);
    assert.equal(page.find('#unionGear').disabled, true);
    assert.ok(page.find('[data-writs]').hidden);
    assert.ok(page.find('[data-union-outfit]').hidden);
    assert.equal(page.activeElement, field);
  }
});

test('social and chat use authenticated account tags without assigning a coincidentally matching callsign', () => {
  updateUnionTags([
    ['Kite', 'MIST'],
    ['Alex', 'LAKE'],
  ]);
  try {
    const friend = { id: '@Kite', name: 'Kite', online: true };
    const room = equippedRoster({
      ...soloRoster('Esker', 'space', 'Sol Court'),
      game: [{ ...friend, name: 'Alex', tag: 'BEAM' }],
      friends: [friend, { ...friend, id: '@Alex', name: 'Alex', tag: 'FOAM' }],
    });
    const contacts = groupList(room, 'friends');
    assert.match(contacts, /Alex \[FOAM\]/);
    assert.doesNotMatch(contacts, /MIST|LAKE/);
    assert.match(groupList(room, 'game'), /Alex \[BEAM\]/);
    const line = { id: 'abcd', name: 'Kite', text: 'Ready', at: 0 };
    assert.doesNotMatch(chatRow(line, 'Kite'), /MIST/);
    assert.match(chatRow({ ...line, tag: 'FOAM' }, 'Kite'), /<strong>Kite \[FOAM\]<\/strong>/);
    const pilot = chatRow({ ...line, name: '[AI] Alex', pilot: 'p3' }, 'Kite');
    assert.match(pilot, /Alex \[LAKE\]/);
    assert.doesNotMatch(pilot, /\[AI\]/);
  } finally {
    updateUnionTags([]);
  }
});

test('all 256 issued three-part designs keep their original pixels and accept a reversible code', () => {
  const hash = createHash('sha256');
  for (let base = 0; base < 4; base++)
    for (let mark = 0; mark < 8; mark++)
      for (let tint = 0; tint < 8; tint++) {
        const sigil = { base, mark, tint };
        const colors = sigilColors(sigil);
        const grid = sigilGrid(sigil);
        const restored = readSigil(sigilKey(sigil))!;
        assert.deepEqual(sigilGrid(restored), grid);
        assert.deepEqual(sigilColors(restored), colors);
        for (const row of grid) hash.update([...row].map((index) => colors[Number(index)]).join(''));
      }
  // Recorded from the approved stencil at fd97c5d, including transparency and trim.
  assert.equal(hash.digest('hex'), '9d7896f231d40e5cf61b941b7b23525521cfe1c1c047281d1825050ea78f0955');
});

test('each stencil has its own silhouette, visible inlay and frame, and the code accepts only catalogued layers', () => {
  for (const code of ['0M2-D134', '6O2-D134', '6M2-Z134', '6M2-D904', '<script>', '6M2-D134X'])
    assert.equal(readSigil(code), undefined);
  const sigil = { base: 5, mark: 11, tint: 1, pattern: 3, accent: 0, metal: 2, frame: 3 };
  assert.deepEqual(readSigil(' 6m2-d134 '), sigil);
  assert.equal(sigilKey(sigil), '6M2-D134');
  const colors = new Set<string>();
  for (const tint of tints.keys())
    for (const metal of metals.keys())
      for (const accent of accents.keys()) {
        const mark = { ...sigil, tint, metal, accent };
        assert.deepEqual(readSigil(sigilKey(mark)), mark);
        const inks = sigilColors(mark);
        assert.equal(inks[2], tints[tint]);
        assert.equal(inks.length, 10);
        for (const ink of inks.slice(1)) assert.match(ink, /^#[a-f0-9]{6}$/);
        colors.add(inks.join(''));
      }
  assert.equal(colors.size, tints.length * metals.length * accents.length);
  for (const base of bases.keys()) {
    const devices = new Set<string>();
    for (const mark of marks.keys()) {
      const stamps = new Set<string>();
      for (const frame of frames.keys())
        for (const pattern of patterns.keys()) {
          const stamp = { ...sigil, base, mark, frame, pattern };
          const rows = sigilGrid(stamp);
          assert.equal(rows.length, 19);
          const ink = rows.join('');
          assert.match(ink, /^\d{361}$/);
          if (pattern) assert.ok(ink.includes('6'), sigilKey(stamp));
          stamps.add(ink);
          if (!pattern && !frame) devices.add(ink);
        }
      assert.equal(stamps.size, patterns.length * frames.length);
    }
    assert.equal(devices.size, marks.length);
  }
  assert.notEqual(badge(sigil), badge({ ...sigil, accent: 1 }));
  assert.notEqual(badge(sigil), badge(sigil, true));
});

test('the charter edits published designs by layer and keeps the draft across tabs and competing revisions', () => {
  const page = openPage();
  Object.defineProperty(globalThis, 'HTMLInputElement', { configurable: true, value: class Input extends Piece {} });
  Object.assign(Piece.prototype, { scrollTo: () => {} });
  const state = createRegistry(1);
  const pilot = register(state, { id: 's4', ai: false, name: 'Voss', foundry: 'Crimson', credits: 850 });
  const sigil = { base: 0, mark: 0, tint: 0 };
  act(state, pilot.id, { type: 'apply' });
  act(state, pilot.id, { type: 'found', tag: 'LUNA', name: 'Luna Watch', sigil });
  const choices: UnionChoice[] = [];
  const hall = unionScreen(
    (choice) => choices.push(choice),
    () => {},
    () => {},
  );
  const show = (revision: number) =>
    hall.show({ kind: 'union', place: 'vendor', revision, view: view(state, pilot.id) });
  const press = (label: string) => {
    const button = page.body
      .querySelectorAll('button')
      .find((target) => (target.getAttribute('aria-label') ?? target.textContent) === label);
    assert.ok(button, label);
    assert.ok(!button.disabled, label);
    button.click();
  };
  show(2);
  press('Charter');
  press('Hexagon');
  press('Falcon');
  press('Field');
  press('Quarters');
  press('Enamel Blue');
  press('Trim');
  press('Bevel');
  press('Copper');
  assert.match(page.body.textContent, /6M2-D134/);
  press('Designs');
  press('Harbor');
  assert.match(page.body.textContent, /4J8-M144/);
  press('Undo');
  press('Redo');
  press('Undo');
  press('Members');
  press('Charter');
  press('Raise new sigil');
  assert.ok(page.find('#uhPrompt'));
  act(state, pilot.id, { type: 'sigil', sigil: { ...sigil, mark: 1 } });
  show(3);
  assert.equal(page.querySelector('#uhPrompt'), null);
  assert.match(page.body.textContent, /6M2-D134/);
  press('Reset');
  assert.match(page.body.textContent, /1B1-A111/);
  press('Undo');
  press('Raise new sigil');
  assert.equal(choices.length, 0);
  press('Confirm');
  assert.deepEqual(choices, [
    {
      kind: 'union',
      revision: 3,
      action: { type: 'sigil', sigil: { base: 5, mark: 11, tint: 1, pattern: 3, metal: 2, frame: 3 } },
    },
  ]);
  act(state, pilot.id, choices[0]!.action);
  hall.show({ kind: 'union', place: 'vendor', revision: 4, done: 'sigil', view: view(state, pilot.id) });
  assert.match(page.body.textContent, /6M2-D134/);
  assert.equal(state.unions['LUNA']!.sigil.mark, 11);
  hall.dispose();
});

test('focus follows a commander through roster changes, confirmation, refresh and dismissal', () => {
  const page = openPage();
  Object.defineProperty(globalThis, 'HTMLInputElement', { configurable: true, value: class Input extends Piece {} });
  page.body.innerHTML = '<button id="opener">Union services</button>';
  const opener = page.find('#opener');
  opener.focus();
  const state = createRegistry(1);
  for (const id of ['captain', 'first', 'second']) {
    register(state, { id, ai: false, name: id === 'captain' ? 'Holder' : 'Echo', foundry: 'Crimson', credits: 850 });
    if (id === 'captain') {
      act(state, id, { type: 'apply' });
      act(state, id, { type: 'found', tag: 'LUNA', name: 'Luna Watch', sigil: { base: 1, mark: 1, tint: 1 } });
    } else {
      act(state, 'captain', { type: 'invite', id });
      act(state, id, { type: 'accept', tag: 'LUNA' });
    }
  }
  const choices: UnionChoice[] = [];
  const hall = unionScreen(
    (choice) => choices.push(choice),
    () => {},
    () => {},
  );
  const show = (revision: number) =>
    hall.show({ kind: 'union', place: 'social', revision, view: view(state, 'captain') });
  const remove = () => page.find('[data-scope="member-second"] .danger');
  show(1);
  assert.ok(hall.openTab('Members'));
  assert.match(page.find('[data-scope="member-second"]').getAttribute('aria-label') ?? '', /Echo/);
  const inspect = () => page.find('[data-scope="member-second"] .uhInspect');
  assert.equal(page.querySelector('.uhPerson .danger'), null);
  inspect().focus();
  inspect().click();
  assert.ok(page.activeElement === inspect());
  assert.equal(inspect().getAttribute('aria-expanded'), 'true');
  assert.equal(page.querySelector('[data-scope="member-first"] .danger'), null);
  assert.ok(page.find('[data-scope="member-second"] .uhMember'));
  page.press('PageDown');
  assert.equal(page.find('.uhPage').scrollTop, 72);
  remove().focus();
  act(state, 'first', { type: 'leave' });
  show(2);
  assert.equal(page.activeElement, remove());
  remove().click();
  assert.equal(page.activeElement, page.find('.uhCancel'));
  page.press('Tab');
  assert.equal(page.activeElement.textContent, 'Confirm');
  show(2);
  assert.equal(page.activeElement.textContent, 'Confirm');
  page.press('Tab');
  assert.equal(page.activeElement, page.find('.uhCancel'));
  page.press('Escape');
  assert.equal(page.activeElement, remove());
  assert.equal(page.find('.uhPage').scrollTop, 72);
  const tap = (button: number) => {
    hall.pad(null);
    hall.pad({
      standard: true,
      axes: [],
      buttons: [],
      pressed: Array.from({ length: 16 }, (_unused, index) => index === button),
    });
  };
  tap(7);
  assert.equal(page.find('.uhPage').scrollTop, 144);
  assert.ok(page.find('#unionHall').hasAttribute('data-pad'));
  tap(0);
  assert.equal(page.activeElement, page.find('.uhCancel'));
  tap(1);
  assert.equal(page.activeElement, remove());
  remove().click();
  page.find('.uhCurtain').click();
  assert.equal(page.activeElement, remove());
  remove().click();
  show(3);
  assert.equal(page.activeElement, remove());
  assert.equal(choices.length, 0);
  page.press('i');
  assert.equal(choices.at(-1)?.action, 'close');
  assert.equal(page.find('#unionHall').hasAttribute('data-pad'), false);
  hall.dispose();
  assert.equal(page.activeElement, opener);
});
