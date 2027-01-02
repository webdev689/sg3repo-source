import { pilotName } from '../platform/pilotGlyph.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createRegistry, register, view } from '../../../shared/union/registry.ts';
import { issue, uniform } from '../../../shared/union/uniform.ts';
import { nearest } from './briefingFocus.ts';
import { Desk } from './unionDesk.ts';
import { arrange, draftAt } from './unionArrange.ts';
import { builder, frigate } from './unionFrigate.ts';
import { equipment, market } from './unionMarket.ts';
import { archive, charter, directory, invitations, members, recruit } from './unionSocial.ts';

/** Presses the first button whose name, before its count or price, is `name` on `page`. */
function press(desk: Desk, page: (desk: Desk) => string, name: string, css = '') {
  desk.keys = [];
  const named = (button: string) => /aria-label="([^"]*)"/.exec(button)?.[1] ?? button.replace(/<[^>]*>/g, '');
  const button = [...page(desk).matchAll(/<button[^>]*>.*?<\/button>/gs)].find(([one]) => {
    const label = named(one);
    return one.includes('class="' + css) && (label === name || label.startsWith(name + ' · '));
  });
  assert.ok(button, 'no button is named ' + name);
  desk.keys[Number(/data-act="(\d+)"/.exec(button[0])![1])]!();
}

test('the archive, charter, market and inventory agree on single counts and currency shortfalls', () => {
  const state = createRegistry(12);
  const pilot = register(state, { id: 'pilot', name: 'Esker', foundry: 'Dorset', credits: 1000, ai: false });
  const desk = new Desk();
  desk.place = 'vendor';
  const visitor = register(state, { id: 'visitor', name: 'Tern', foundry: 'Dorset', credits: 499, ai: false });
  desk.view = view(state, visitor.id);
  assert.match(charter(desk), /Earn 1 more Credit to apply/);
  act(state, pilot.id, { type: 'apply' });
  act(state, pilot.id, { type: 'found', name: 'Ash Fleet', tag: 'FIRE', sigil: { base: 1, mark: 2, tint: 5 } });
  act(state, pilot.id, { type: 'pledge', credits: 1 });
  pilot.writs = pilot.earned = 9;
  act(state, pilot.id, { type: 'purchase', item: 'banner' });
  desk.view = view(state, pilot.id);
  desk.view.union!.applications.push(visitor.id);
  assert.match(members(desk), />1 application</);
  desk.view.union!.applications.pop();
  assert.match(market(desk), /aria-label="Union banner · 6 Writs"[^>]*>.*?<small>6 Writs<\/small>/s);
  assert.match(archive(desk), /1 day<.*pledged 1 Credit toward/s);
  assert.match(invitations(desk), /class="uhNumber">1 Union<\/span> ·/);
  assert.match(equipment(desk), />1 item</);
  desk.slot = 'lamp';
  assert.match(market(desk), /Earn 1 more Writ from/);
  state.day++;
  desk.view = view(state, pilot.id);
  assert.match(archive(desk), />2 days</);
});

test('the Unionmaster keeps the faction counter: a rack by kind, one card, and the hold whose items have their own uses', () => {
  const state = createRegistry(0);
  const pilot = register(state, { id: 'pilot', name: 'Esker', foundry: 'Crimson', credits: 9000, ai: false });
  act(state, pilot.id, { type: 'apply' });
  act(state, pilot.id, { type: 'found', name: 'Ash Fleet', tag: 'FIRE', sigil: { base: 1, mark: 2, tint: 5 } });
  act(state, pilot.id, { type: 'pledge', credits: 6000 });
  act(state, pilot.id, { type: 'frigate' });
  act(state, pilot.id, { type: 'board' });
  pilot.writs = pilot.earned = 89;
  for (const item of ['banner', 'banner', 'outfit'] as const) act(state, pilot.id, { type: 'purchase', item });
  act(state, pilot.id, { type: 'equip', item: 'outfit' });
  const desk = new Desk();
  desk.place = 'vendor';
  desk.view = view(state, pilot.id);
  desk.select('Market');
  const tiles = () => [...market(desk).matchAll(/class="fxTile"[^>]*aria-label="([^"]*)"/g)].map((match) => match[1]);
  const html = market(desk);
  assert.match(html, /class="fxTrade">\s*<section class="fxStock".*<section class="fxFocus".*<section class="fxHold"/s);
  assert.deepEqual(
    [...html.matchAll(/<button[^>]*aria-pressed="(\w+)"[^>]*>(All|Regalia|Arms|Props)</g)].map(
      ([, pressed, name]) => name! + pressed!,
    ),
    ['Alltrue', 'Regaliafalse', 'Armsfalse', 'Propsfalse'],
  );
  assert.equal(tiles().length, 14);
  assert.match(html, /class="fxTile" aria-label="Union Outfit · Owned"[^>]*data-state="Owned"/);
  assert.match(html, /class="evPrimary" aria-label="Buy · 24 Writs"[^>]*>Buy<span>24 Writs<\/span>/);
  press(desk, market, 'Arms');
  assert.deepEqual(tiles(), ['Deep Reach Veil · 48 Writs']);
  assert.match(market(desk), /class="fxTile"[^>]*aria-pressed="true"[^>]*data-wide/);
  assert.match(market(desk), /<h3>Deep Reach · Veil<\/h3>.*class="sfMeters"/s);
  assert.match(market(desk), /aria-label="Buy · 48 Writs" disabled/);
  press(desk, market, 'Props');
  assert.equal(tiles().length, 10);
  const slots = [...market(desk).matchAll(/class="cgSlot"[^>]*aria-label="([^"]*)"/g)].map((match) => match[1]);
  assert.deepEqual(slots, ['Union Outfit · quantity 1, equipped', 'Union banner · quantity 2']);
  assert.match(market(desk), /class="cgSlot" aria-label="Union banner[^>]*>.*?<b>2<\/b><\/button>/s);
  assert.doesNotMatch(market(desk), />Donate/);
  press(desk, market, 'Union banner', 'cgSlot');
  const card = market(desk);
  assert.doesNotMatch(card, /class="fxTile"[^>]*aria-pressed="true"|>Buy</);
  assert.match(card, /class="cgSlot" aria-label="Union banner[^>]*aria-pressed="true"/);
  press(desk, market, 'Donate banner');
  assert.equal(desk.confirm?.message, 'Give this banner to the Union permanently?');
  desk.confirm = undefined;
  press(desk, market, 'Furnish');
  assert.equal(desk.tab, 'Build');
  assert.equal(desk.placing, 'banner');
});

test('up and down on the rack take the tile that stands nearest, past a wide tile and a gap, and then none', () => {
  const tile = (left: number, top: number, width = 100) =>
    ({ getBoundingClientRect: () => ({ left, top, width, height: 90 }) }) as HTMLElement;
  const [insignia, outfit, starfarer] = [tile(0, 0), tile(100, 0), tile(200, 0)];
  const [gun, bench, table] = [tile(0, 100, 200), tile(200, 100), tile(300, 100)];
  const rack = [insignia, outfit, starfarer, gun, bench, table];
  assert.equal(nearest(rack, insignia, [0, 1]), gun);
  assert.equal(nearest(rack, outfit, [0, 1]), gun);
  assert.equal(nearest(rack, starfarer, [0, 1]), bench);
  assert.equal(nearest(rack, table, [0, -1]), starfarer);
  assert.equal(nearest(rack, table, [0, 1]), undefined);
});

test('a former member can change personal gear and crew without reopening Union services', () => {
  const state = createRegistry(0);
  const pilot = register(state, { id: 'pilot', name: 'Esker', foundry: 'Dorset', credits: 1000, ai: false });
  const desk = new Desk();
  desk.place = 'vendor';
  desk.crew = [{ serial: 3, name: 'Morgan' }];
  desk.view = view(state, pilot.id);
  assert.ok(!desk.tabs.includes('Equipment'));
  act(state, pilot.id, { type: 'apply' });
  act(state, pilot.id, { type: 'found', name: 'Ash Fleet', tag: 'FIRE', sigil: { base: 1, mark: 2, tint: 5 } });
  pilot.writs = pilot.earned = 200;
  for (const item of ['veil', 'outfit', 'insignia', 'starfarer', 'banner'] as const) {
    act(state, pilot.id, { type: 'purchase', item });
    if (item !== 'banner') act(state, pilot.id, { type: 'equip', item });
  }
  act(state, pilot.id, { type: 'dress', serial: 3, headgear: 2, outfit: true });
  act(state, pilot.id, { type: 'leave' });
  const balance = pilot.writs;
  desk.view = view(state, pilot.id);
  desk.select('Equipment');
  assert.ok(desk.tabs.includes('Equipment'));
  assert.ok(!desk.tabs.includes('Market'));
  assert.equal(desk.view.union, null);
  assert.ok(issue(uniform(pilot), pilot.foundry));
  desk.run = (action) => {
    act(state, pilot.id, action);
    desk.busy = false;
    desk.view = view(state, pilot.id);
  };
  const html = equipment(desk);
  assert.doesNotMatch(html, /uhBadge|Shop at the Unionmaster|Donate banner|Furnish/);
  assert.match(html, /Morgan/);
  press(desk, equipment, 'Union banner', 'cgSlot');
  assert.match(equipment(desk), /In personal storage/);
  for (const [slot, label] of [
    ['Deep Reach Veil', 'Unequip'],
    ['Union Outfit', 'Unequip'],
    ['Vessel Insignia', 'Unequip'],
    ['Starfarer Outfit', 'Unequip for crew'],
  ] as const) {
    press(desk, equipment, slot, 'cgSlot');
    press(desk, equipment, label);
    if (slot.startsWith('Deep')) assert.equal(issue(uniform(pilot), pilot.foundry), null);
  }
  assert.deepEqual(pilot.equipped, []);
  press(desk, equipment, 'Restore outfit');
  press(desk, equipment, 'Original');
  assert.deepEqual(pilot.dress?.['3'], { outfit: false, headgear: 0 });
  assert.equal(pilot.owned.banner, 1);
  assert.equal(pilot.writs, balance);
  act(state, pilot.id, { type: 'apply' });
  act(state, pilot.id, { type: 'found', name: 'Ice Fleet', tag: 'COLD', sigil: { base: 3, mark: 5, tint: 2 } });
  desk.view = view(state, pilot.id);
  assert.match(equipment(desk), /uhBadge/);
  assert.ok(desk.tabs.includes('Market'));
});

test('officers find commanders by name and invite the selected identity with the same controls for everyone', () => {
  const state = createRegistry(0);
  const captain = register(state, { id: 's5', name: 'Esker', foundry: 'Dorset', credits: 1000, ai: false });
  const voss = register(state, { id: 's8', name: 'Voss', foundry: 'Crimson', credits: 0, ai: true });
  const raven = register(state, { id: 's9', name: 'Raven', foundry: 'Dorset', credits: 0, ai: false });
  act(state, captain.id, { type: 'apply' });
  act(state, captain.id, { type: 'found', name: 'Ash Fleet', tag: 'FIRE', sigil: { base: 1, mark: 2, tint: 5 } });
  const desk = new Desk();
  desk.run = (action) => {
    act(state, captain.id, action);
    desk.busy = false;
  };
  for (const target of [voss, raven]) {
    desk.view = view(state, captain.id);
    desk.select('Recruit');
    desk.query = ' ' + target.name.slice(1).toUpperCase() + ' ';
    const html = recruit(desk);
    assert.ok(html.includes(target.name));
    assert.equal(html.includes(pilotName(target.name)), target.ai);
    assert.doesNotMatch(html.replace(/<[^>]*>/g, ''), /\b(?:AI|Player|Players|Human|Bot)\b/i);
    const matches = [...html.matchAll(/data-act="(\d+)"[^>]*>Invite<\/button>/g)];
    assert.equal(matches.length, 1);
    desk.keys[Number(matches[0]![1])]!();
    assert.equal(target.invites[0]?.from, captain.id);
    act(state, target.id, { type: 'accept', tag: 'FIRE' });
  }
  desk.view = view(state, captain.id);
  desk.select('Members');
  const roster = members(desk);
  const named = pilotName('Voss <em>[FIRE]</em>');
  assert.ok(roster.includes(named));
  assert.ok(!roster.includes(pilotName('Raven')));
  assert.match(roster, /Raven <em>\[FIRE\]/);
  assert.doesNotMatch(roster, /Transfer command|Remove<|uhMember/);
  press(desk, members, 'Inspect Voss', 'uhInspect');
  assert.ok(members(desk).includes(pilotName('Voss')), 'inspection caption');
  assert.equal(members(desk).match(/<sg-pilot>/g)?.length, 2, 'inspection caption and roster');
  for (const [action, css] of [
    ['Promote', ''],
    ['Transfer command', ''],
    ['Remove', 'danger'],
  ] as const) {
    press(desk, members, action, css);
    assert.ok(desk.confirmationText(desk.confirm!.message).includes(named));
    desk.confirm = undefined;
  }
  press(desk, members, 'Inspect Raven', 'uhInspect');
  const record = desk.view.union!.roster.find((person) => person.id === raven.id)!;
  Object.assign(record, { vessel: 'Iron <Vow>', level: 21, equipped: ['outfit', 'surge'] });
  desk.view.union!.roster.reverse();
  assert.match(
    members(desk),
    /Raven.*?uhMember.*?21.*?Iron &lt;Vow&gt;.*?Union Outfit · Deep Reach · Surge.*?Transfer command/s,
  );
  assert.doesNotMatch(members(desk), /<Vow>/);
  assert.equal(desk.inspectedMember, raven.id);
  desk.view.union!.roster = desk.view.union!.roster.filter((person) => person.id !== raven.id);
  assert.doesNotMatch(members(desk), /Transfer command|uhMember/);
  assert.equal(desk.inspectedMember, '');
  assert.doesNotMatch(roster.replace(/<[^>]*>/g, ''), /\b(?:AI|Player|Human|Bot)\b/i);
});

test('one Credit or Union is said as one, and a world goes by its name', () => {
  const state = createRegistry(0);
  const pilot = register(state, { id: 'pilot', name: 'Esker', foundry: 'Dorset', credits: 9000, ai: false });
  const guest = register(state, { id: 'guest', name: 'Arden', foundry: 'Dorset', credits: 0, ai: false });
  const desk = new Desk();
  desk.place = 'vendor';
  act(state, pilot.id, { type: 'apply' });
  act(state, pilot.id, { type: 'found', name: 'Ash Fleet', tag: 'FIRE', sigil: { base: 1, mark: 2, tint: 5 } });
  act(state, guest.id, { type: 'request', tag: 'FIRE' });
  pilot.owned.sofa = 1;
  act(state, pilot.id, { type: 'pledge', credits: 5999 });
  desk.pledge = '1';
  const shown = () => {
    desk.keys = [];
    desk.view = view(state, pilot.id);
  };
  shown();
  assert.match(members(desk), />1 application</);
  assert.match(frigate(desk), /> ?1 Credit still needed|\. 1 Credit still needed/);
  const pledge = [...frigate(desk).matchAll(/data-act="(\d+)"[^>]*>([^<]*)</g)].findLast(
    (match) => match[2] === 'Pledge',
  )!;
  desk.keys[Number(pledge[1])]!();
  assert.equal(desk.confirm?.message, 'Give 1 Credit to this project permanently?');
  desk.view = view(state, guest.id);
  assert.match(directory(desk), /1 Union</);
  act(state, pilot.id, { type: 'pledge', credits: 1 });
  act(state, pilot.id, { type: 'frigate' });
  act(state, pilot.id, { type: 'board' });
  shown();
  assert.match(frigate(desk), /galaxy map, on the starboard side/);
  act(state, pilot.id, { type: 'donate', kind: 'sofa' });
  act(state, pilot.id, { type: 'place', kind: 'sofa', x: 1, z: 1, turn: 0 });
  shown();
  desk.select('Build');
  Object.assign(desk, { arranging: true, placing: 'bench', x: 1, z: 1 });
  assert.match(
    arrange(desk, draftAt(desk)!, () => {}),
    /Occupied by Deep sofa/,
  );
});

test('a sentence reads as a sentence, a count as a reading, and no small capitals hold either', () => {
  const state = createRegistry(12);
  const pilot = register(state, { id: 'pilot', name: 'Esker', foundry: 'Dorset', credits: 9000, ai: false });
  act(state, pilot.id, { type: 'apply' });
  act(state, pilot.id, { type: 'found', name: 'Ash Fleet', tag: 'FIRE', sigil: { base: 1, mark: 2, tint: 5 } });
  pilot.writs = pilot.earned = 900;
  act(state, pilot.id, { type: 'purchase', item: 'outfit' });
  act(state, pilot.id, { type: 'purchase', item: 'banner' });
  const desk = new Desk();
  desk.place = 'vendor';
  const pages = () => {
    desk.view = view(state, pilot.id);
    desk.code = 'unknown';
    desk.layer = 3;
    return [equipment, market, frigate, charter, archive].map((page) => page(desk)).join('');
  };
  const before = pages();
  act(state, pilot.id, { type: 'pledge', credits: 6000 });
  act(state, pilot.id, { type: 'frigate' });
  act(state, pilot.id, { type: 'board' });
  const html = before + pages() + builder(desk);
  assert.doesNotMatch(html, /<small[^>]*>[^<]*\.<\/small>/);
  assert.match(html, /<p>A commander coat with the Union sigil\.<\/p>/);
  assert.match(html, /Flying alongside<\/h2><i><\/i><small><span class="uhNumber">1 ship<\/span>/);
  assert.match(html, /pledged 6,000 Credits toward/);
});

test('Union confirmations distinguish matching callsigns by membership ID and keep text escaped', () => {
  const state = createRegistry(0);
  for (const [id, pilot] of [
    ['p4', true],
    ['s4', false],
  ] as const)
    register(state, { id, ai: pilot, name: 'Echo', foundry: 'Crimson', credits: 1000 });
  const desk = new Desk();
  desk.view = view(state, 's4');
  for (const person of desk.view.people) person.name = '<Echo>';
  assert.equal(desk.confirmationText(['Remove ', 's4', '?']), 'Remove &lt;Echo&gt;?');
  assert.equal(desk.confirmationText(['Remove ', 'p4', '?']), 'Remove ' + pilotName('&lt;Echo&gt;') + '?');
  assert.equal(desk.confirmationText('<pilot>'), '&lt;pilot&gt;');
});
