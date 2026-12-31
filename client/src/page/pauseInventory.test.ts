// The strip of the pause menu's inventory, over a pack: what it counts, how it follows the pack, and what the key of
// a Medpatch opens it on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CargoSlot } from '../../../shared/cargo.ts';
import type { CargoView, Paused } from '../platform/messages.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { bindCargo } from './cargoScreens.ts';
import { Menus } from './menu.ts';
import { bindInventory } from './menuKeys.ts';
import { deployedAt } from './pausedForTests.ts';
import { recovered } from './recovery.ts';
import { fieldInventory, inspectItem, inventory, worded } from './pauseInventory.ts';

const stack = (kind: 'medkit' | 'frag' | 'credits', count: number, tier = 0, locked = false): CargoSlot => ({
  ...{ id: `${kind}-${tier}-${locked}`, kind, count, tier, locked },
  ...{ x: 0, y: 0 },
});
const NONE = [0, 0, 0, 0, 0];
/** The pack of `items`, as the mission says it beside the Medpatches issued and every Frag there is to throw. */
const viewOf = (items: readonly CargoSlot[], revision = 1, medkit: readonly number[] = NONE, frags = 0): CargoView => ({
  ...{ label: 'Field loot', pad: 0, opened: 0, revision, medkit, frags },
  pack: { width: 5, height: 4, items },
});
/** A mission paused with the Medpatches `issued`, by the five grades a save has, and `items` in the pack. */
function packed(issued: readonly number[], items: readonly CargoSlot[], more: Partial<Paused> = {}): Paused {
  const field = { credits: 0, alloy: 0, plate: [], medkit: issued };
  const cargo = { ...viewOf(items, 1, issued, more.frags), ...(more.grenade && { grenade: more.grenade }) };
  return deployedAt('operation', { haul: { bank: field, field }, cargo, ...more });
}
const slotOf = (run: Paused, id: string) => fieldInventory(run).equipment.find((item) => item.id === id)!;

test('the Utility slot counts the Medpatches that can be used: those issued and the unlocked ones in the pack', () => {
  const empty = slotOf(packed(NONE, [stack('medkit', 2)], { utilityEmpty: true }), 'Utility');
  assert.deepEqual([empty.name, empty.available, empty.inspection], ['Empty', false, undefined]);
  const others = [stack('frag', 4), stack('credits', 90)];
  const both = slotOf(
    packed([1, 0, 2, 0, 1], [stack('medkit', 2, 1), stack('medkit', 3, 0, true), ...others]),
    'Utility',
  );
  assert.deepEqual([both.count, both.available], ['6', true]);
  assert.deepEqual([both.inspection?.count, both.inspection?.grades], [6, [1, 2, 3]], 'each grade adds up to it');
  const found = slotOf(packed(NONE, [stack('medkit', 2, 1)]), 'Utility');
  assert.deepEqual([found.count, found.available], ['2', true], 'the issued ones are used up');
  assert.match(found.detail, /^2 carried\./);
  const locked = slotOf(packed(NONE, [stack('medkit', 2, 1, true)]), 'Utility');
  assert.deepEqual([locked.count, locked.available], ['0', false]);
  const engineer = slotOf(packed(NONE, [stack('medkit', 2, 1)], { tool: true }), 'Utility');
  assert.deepEqual([engineer.name, engineer.count], ['Repair Tool', '1'], 'who repairs machines uses no Medpatch');
});

/** A part of a stand-in page: it keeps what is written on it, and makes a part of its own for each selector. */
class Part {
  readonly marks = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly style = { setProperty: () => undefined };
  readonly classList = { toggle: (name: string, has: boolean) => void this.marks.set('.' + name, String(has)) };
  readonly isConnected = true;
  readonly parentElement: Part | null;
  private readonly found = new Map<string, Part>();
  innerHTML = '';
  textContent = '';
  hidden = false;
  open = false;
  onclick: ((event: { preventDefault(): void }) => void) | null = null;
  constructor(parent: Part | null = null) {
    this.parentElement = parent;
  }
  setAttribute = (name: string, value: string) => void this.marks.set(name, value);
  getAttribute = (name: string) => this.marks.get(name) ?? null;
  toggleAttribute = () => undefined;
  addEventListener = () => undefined;
  insertAdjacentHTML = () => undefined;
  scrollIntoView = () => undefined;
  showModal = () => undefined;
  focus = () => undefined;
  querySelectorAll = (): Part[] => [];
  querySelector = (selector: string): Part | null => {
    if (!this.found.has(selector)) this.found.set(selector, new Part(this));
    return this.found.get(selector)!;
  };
}

/** The pause menu open on `run`: the page's own menus, over what the inventory's markup gives a name alone. */
function opened(run: Paused) {
  const parts = new Map(['pause', 'skip', 'continue'].map((id) => [id, new Part()]));
  const pane = new Part();
  for (const [tag, id] of inventory(run, null).matchAll(/<\w+[^>]* id="(\w+)"[^>]*>/g)) {
    const part = new Part(pane);
    for (const [, name, value] of tag.matchAll(/ ([\w-]+)="([^"]*)"/g)) part.setAttribute(name!, value!);
    const item = part.getAttribute('data-item');
    if (item) part.dataset['item'] = item;
    parts.set(id!, part);
  }
  let focused = '';
  for (const [id, part] of parts) part.focus = () => void (focused = id);
  // A name, and a state it may have to be in; the first of a list that is there.
  const find = (selector: string) => {
    for (const one of selector.split(', ')) {
      const [, id = '', name, value] = /^#(\w+)(?:\[([\w-]+)="(\w+)"\])?$/.exec(one) ?? [];
      const part = parts.get(id);
      if (part && (!name || part.getAttribute(name) === value)) return part;
    }
    return null;
  };
  const panel = new Part();
  panel.querySelector = find;
  panel.querySelectorAll = () => [...parts.values()].filter((part) => part.dataset['item']);
  parts.get('pause')!.querySelector = (selector) => find(selector) ?? new Part();
  const menus = Object.create(Menus.prototype) as Menus;
  Object.assign(menus, {
    ...{ page: { getElementById: (id: string) => parts.get(id) ?? null }, panel, send: () => undefined },
    openPaused(this: { firstPauseTab: number; paused: Paused; cargo: unknown }, shown: Paused) {
      this.firstPauseTab = 0;
      bindInventory(menus, shown);
      this.cargo = bindCargo(menus, shown);
      this.paused = shown;
    },
  });
  menus.open(run);
  const part = (id: string) => parts.get(id)!;
  return {
    ...{ menus, part, focused: () => focused },
    said: (id: string) => part(id).getAttribute('aria-label'),
    press: (id: string) => part(id).onclick?.({ preventDefault: () => undefined }),
    paused: () => (menus as unknown as { paused: Paused }).paused,
  };
}

test('locking a stack or taking one into the open pack changes the counts in the strip over it', () => {
  const run = packed([1, 0, 0, 0, 0], [stack('medkit', 2), stack('frag', 3)], { frags: 4 });
  const { menus, part, said, press, paused } = opened(run);
  const heard = (items: readonly CargoSlot[], frags: number, revision: number, issued = 1) =>
    menus.heard({ kind: 'cargoView', cargo: viewOf(items, revision, [issued, 0, 0, 0, 0], frags) });
  const strip = () => [said('equipUtility'), said('equipFrag')];
  assert.deepEqual(strip(), ['Utility, Medpatch, 3', 'Throw, Frag grenade, 4']);
  press('equipUtility');
  heard([stack('medkit', 2, 0, true), stack('frag', 3, 0, true)], 1, 2);
  assert.deepEqual(strip(), ['Utility, Medpatch, 1', 'Throw, Frag grenade, 1']);
  assert.match(part('equipUtility').innerHTML, /<b>1<\/b>/);
  assert.match(part('itemInfo').innerHTML, /Medpatch.*1 carried/s, 'the slot looked at says so too');
  heard([stack('medkit', 2), stack('medkit', 3, 2), stack('frag', 5)], 6, 3);
  assert.deepEqual(strip(), ['Utility, Medpatch, 6', 'Throw, Frag grenade, 6']);
  press('equipUtility');
  const card = part('sfItemCard').querySelector('[data-inspection-body]')!.innerHTML;
  assert.match(card, /Carried<\/small><b>× 6<.*Common<\/small><b>3<.*Uncommon<\/small><b>0<.*Rare<\/small><b>3</s);
  const again = fieldInventory(paused()).equipment.map((item) => item.count);
  assert.deepEqual(again, [undefined, '6', '6'], 'the menu drawn again counts the same');
  part('packGrid').innerHTML = 'as it was';
  heard([stack('medkit', 2), stack('medkit', 3, 2), stack('frag', 5)], 5, 3, 0);
  assert.deepEqual(strip(), ['Utility, Medpatch, 5', 'Throw, Frag grenade, 5'], 'the issued ones, spent meanwhile');
  assert.equal(part('packGrid').innerHTML, 'as it was', 'the cells under them stay');
});

test('the Throw slot names the grenade that is next, and follows the pack to another', () => {
  const vortex = { kind: 'vortex', grade: 2 } as const;
  const { menus, part, said } = opened(packed(NONE, [stack('frag', 2)], { frags: 3, grenade: vortex }));
  assert.equal(said('equipFrag'), 'Throw, Rare Vortex grenade, 3');
  menus.heard({ kind: 'cargoView', cargo: viewOf([stack('frag', 2)], 2, NONE, 2) });
  assert.equal(said('equipFrag'), 'Throw, Frag grenade, 2');
  menus.heard({ kind: 'cargoView', cargo: { ...viewOf([], 3, NONE, 2), grenade: { kind: 'inferno', grade: 0 } } });
  assert.equal(said('equipFrag'), 'Throw, Common Inferno grenade, 2');
  assert.match(part('equipFrag').innerHTML, /<small>Throw · Common<\/small><strong>Inferno grenade<\/strong>/);
  assert.match(part('equipFrag').innerHTML, /<b>2<\/b>/);
  menus.heard({
    kind: 'cargoView',
    cargo: { ...viewOf([stack('frag', 1, 2)], 4, NONE, 1), grenade: { kind: 'frag', grade: 2 } },
  });
  assert.equal(said('equipFrag'), 'Throw, Rare Frag grenade, 1');
  assert.match(part('equipFrag').innerHTML, /<small>Throw · Rare<\/small><strong>Frag grenade<\/strong>/);
});

test('the last Medpatch locked away empties its slot, and one unlocked fills it', () => {
  const { menus, part, said } = opened(packed(NONE, [stack('medkit', 2)]));
  assert.equal(said('equipUtility'), 'Utility, Medpatch, 2');
  menus.heard({ kind: 'cargoView', cargo: viewOf([stack('medkit', 2, 0, true)], 2) });
  assert.equal(said('equipUtility'), 'Utility, empty, 0');
  assert.equal(part('equipUtility').getAttribute('.pEmpty'), 'true');
  menus.heard({ kind: 'cargoView', cargo: viewOf([stack('medkit', 2)], 3) });
  assert.equal(said('equipUtility'), 'Utility, Medpatch, 2');
  assert.equal(part('equipUtility').getAttribute('.pEmpty'), 'false');
});

test('F at full health opens the menu on the Medpatch: its slot in the strip marked, and what it does beside', () => {
  const { part, focused } = opened(packed([3, 0, 0, 0, 0], [stack('medkit', 2)], { focus: 'utility' }));
  assert.equal(focused(), 'equipUtility');
  assert.equal(part('equipUtility').getAttribute('aria-pressed'), 'true');
  assert.equal(part('equipFrag').getAttribute('aria-pressed'), 'false');
  assert.match(part('itemInfo').innerHTML, /Medpatch.*5 carried/s);
});

test('equipment names are visible with the role and the full count remains in the accessible name', () => {
  const patch = worded(slotOf(packed([4294967295], []), 'Utility'));
  assert.match(patch.text, /<small>Utility<\/small><strong>Medpatch<\/strong>.*<b>4.2B<\/b>/);
  assert.equal(patch.said, 'Utility, Medpatch, 4294967295');
  assert.match(worded(slotOf(packed(NONE, []), 'Utility')).text, /<strong>Empty<\/strong>/);
  assert.match(worded(slotOf(packed(NONE, [], { tool: true }), 'Utility')).text, /<strong>Repair Tool<\/strong>/);
});

test('full currency balances and grouped Medpatch units agree with the item inspector', () => {
  const max = 4294967295;
  const items = recovered(
    { credits: Number.MAX_SAFE_INTEGER, alloy: 0, plate: [], medkit: [0, 0, max, max, max] },
    false,
  );
  assert.match(inspectItem(items[0]!), /<strong class="pAmount">9,007,199,254,740,991<\/strong> · Carried/);
  const patches = items[1]!;
  assert.equal(patches.stacks, max);
  assert.equal(patches.count, String(patches.inspection?.count));
  assert.match(inspectItem(patches), /12,884,901,885 · 4,294,967,295 stacks of 3/);
});

test('a second issued weapon gets a separate field slot and inspector while the carried supplies stay put', () => {
  const primary = { name: 'Horizon', icon: 0, mag: 30, feed: 'Rounds', ammo: 20, active: true, action: 'idle' };
  const secondary = { ...primary, name: 'Warden', ammo: 9, active: false };
  const run = packed(NONE, [], { primary, secondary, canOperate: true });
  const markup = inventory(run, null);
  assert.equal(slotOf(run, 'Primary').action, 'reload');
  assert.equal(slotOf(run, 'Secondary').action, 'secondary');
  assert.equal(slotOf(run, 'Secondary').count, '9');
  assert.match(markup, /data-paired/);
  for (const id of ['equipPrimary', 'equipSecondary', 'equipUtility', 'sfGunOpen', 'sfSecondaryOpen'])
    assert.equal(markup.split('id="' + id + '"').length, 2, id);
  assert.doesNotMatch(inventory(packed(NONE, [], { primary }), null), /equipSecondary|sfSecondaryOpen|data-paired/);
});

test('a partially filled gun with no reserve cannot reload, and burst RPM matches its inspector', () => {
  const armory = {
    foundry: 'Dorset' as const,
    weapon: 'Sentry',
    variant: 1,
    sight: 0,
    mag: 30,
    interval: 60 / 540 / 2.25,
    reload: 1.75,
    commit: 1.75,
    rounds: 12,
    loadedRounds: 12,
    reserve: 0,
    capacity: 144,
    heat: 0,
    pressure: 0,
    damage: 30,
    rpm: 540,
    range: 60,
    shot: -1,
  };
  const gun = {
    armory,
    interval: armory.interval,
    reload: armory.reload,
    name: armory.weapon,
    icon: 0,
    mag: 30,
    feed: 'Rounds',
    ammo: 12,
    active: true,
    action: 'idle',
  };
  const secondary = slotOf(
    packed(NONE, [], { primary: { ...gun, active: false }, secondary: gun, canOperate: true }),
    'Secondary',
  );
  assert.equal(secondary.action, undefined);
  assert.match(inspectItem(secondary), /540 RPM/);
  const vent = { ...gun, armory: { ...armory, foundry: 'Crimson' as const, loadedRounds: 30 } };
  const primary = slotOf(packed(NONE, [], { primary: vent, canOperate: true }), 'Primary');
  assert.equal(primary.action, 'reload');
  assert.match(inspectItem(primary), />Vent</);
});

test('the deployed blade opens a read-only field inspection and stays outside the pack', () => {
  const run = packed(NONE, [], { melee: 'estoc', pledge: 'Jovian' });
  const { part, press, said } = opened(run);
  const { equipment, bag } = fieldInventory(run);
  const blade = slotOf(run, 'Melee');
  assert.equal(blade.action, undefined);
  assert.ok(!bag.includes(blade) && equipment.includes(blade));
  const art = meleeArt('estoc', 'Jovian');
  assert.ok(blade.art.includes(art));
  assert.equal(said('equipMelee'), 'Melee · Common, Estoc');
  press('equipMelee');
  const card = part('sfItemCard').querySelector('[data-inspection-body]')!.innerHTML;
  assert.ok(card.includes(art));
  assert.match(card, /Estoc.*Quick cut.*>32<.*3.8 m.*520 ms.*Heavy.*>74<.*4.2 m.*980 ms/s);
  assert.doesNotMatch(card, /\+\d|overcharge|data-issue|data-fit|sfLevel/i);
  assert.equal(slotOf({ ...run, meleePlus: 4 }, 'Melee').name, 'Estoc +4');
  assert.ok(part('packAction').hidden);
  assert.doesNotMatch(inventory({ ...run, context: 'intro' }, null), /equipMelee/);
  assert.doesNotMatch(inventory({ ...run, rescue: { order: 'Help', action: 'Revive', hint: '' } }, null), /equipMelee/);
  assert.doesNotMatch(inventory(packed(NONE, []), null), /equipMelee/);
});

test('the utility strip follows the issued device and never counts packed patches as launches', () => {
  const issued = (kind: 'medDrone' | 'supportDrone' | 'ammoCrate', stock: number, flying = false) =>
    slotOf(packed(NONE, [stack('medkit', 3)], { device: { kind, grade: 2, stock, flying } }), 'Utility');
  const box = issued('ammoCrate', 2);
  assert.match(worded(box).said, /Rare Ammo Box, 2/);
  assert.equal(box.inspection?.facts.art, 'ammo');
  const active = issued('medDrone', 0, true);
  assert.match(worded(active).said, /Rare Med Drone, Live/);
  assert.equal(active.inspection?.count, 0);
  assert.equal(active.inspection?.facts.stats[0]?.value, '150 HP');
  const spent = issued('supportDrone', 0);
  assert.match(worded(spent).said, /Rare Support Drone, Spent/);
  assert.equal(spent.inspection?.facts.stats[0]?.value, '90 rounds');
});
