import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createRegistry, register, view } from '../../../shared/union/registry.ts';
import { issue, uniform } from '../../../shared/union/uniform.ts';
import { Desk } from './unionDesk.ts';
import { arrange, draftAt } from './unionArrange.ts';
import { builder, chart, frigate } from './unionFrigate.ts';
import { equipment, market } from './unionMarket.ts';
import { archive, charter, directory, invitations, members, recruit } from './unionSocial.ts';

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
  assert.match(market(desk), /aria-label="Union banner · 6 Writs"[^>]*data-stock="6 W"/);
  assert.match(archive(desk), /1 day<.*pledged 1 Credit toward/s);
  assert.match(invitations(desk), /class="uhNumber">1 Union<\/span> ·/);
  assert.match(equipment(desk), />1 type</);
  desk.slot = 'lamp';
  assert.match(market(desk), /Earn 1 more Writ from/);
  state.day++;
  desk.view = view(state, pilot.id);
  assert.match(archive(desk), />2 days</);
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
  function press(row: string, label: string) {
    desk.keys = [];
    const html = equipment(desk);
    const section = html.split(/<div class="uhRow"[^>]*>|<article[^>]*>/).find((entry) => entry.includes(row));
    assert.ok(section);
    const target = [...section.matchAll(/data-act="(\d+)"[^>]*>([^<]*)<\/button>/g)].find(
      (match) => match[2] === label,
    );
    assert.ok(target);
    desk.keys[Number(target[1])]!();
  }
  const html = equipment(desk);
  assert.doesNotMatch(html, /uhBadge|Shop at the Unionmaster|Donate banner|Furnish/);
  assert.match(html, /In personal storage/);
  assert.match(html, /Morgan/);
  press('Deep Reach', 'Unequip');
  assert.equal(issue(uniform(pilot), pilot.foundry), null);
  press('Union Outfit', 'Unequip');
  press('Vessel Insignia', 'Unequip');
  press('Starfarer Outfit', 'Unequip for crew');
  assert.deepEqual(pilot.equipped, []);
  press('Morgan', 'Restore outfit');
  press('Morgan', 'Original');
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
    assert.doesNotMatch(html, /\b(?:AI|Player|Players|Human|Bot)\b/i);
    const matches = [...html.matchAll(/data-act="(\d+)"[^>]*>Invite<\/button>/g)];
    assert.equal(matches.length, 1);
    desk.keys[Number(matches[0]![1])]!();
    assert.equal(target.invites[0]?.from, captain.id);
    act(state, target.id, { type: 'accept', tag: 'FIRE' });
  }
  desk.view = view(state, captain.id);
  desk.select('Members');
  const roster = members(desk);
  assert.match(roster, /Voss <em>\[FIRE\]/);
  assert.match(roster, /Raven <em>\[FIRE\]/);
  assert.doesNotMatch(roster, /\b(?:AI|Player|Human|Bot)\b/i);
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
  desk.planet = 'tern';
  const page = chart(desk);
  assert.match(page, /aria-label="Inspect Tern"/);
  for (const [name, message] of [
    ['Travel', 'Take the frigate and everyone aboard to Tern?'],
    ['Make home', 'Set Tern as the home port?'],
    ['Call rally', 'Call Union members and allies to Tern for three days?'],
  ]) {
    const press = [...page.matchAll(/data-act="(\d+)"[^>]*>([^<]*)</g)].find((match) => match[2] === name);
    desk.keys[Number(press![1])]!();
    assert.equal(desk.confirm?.message, message);
  }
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
