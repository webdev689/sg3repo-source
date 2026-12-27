import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunRecord } from '../../../shared/crew/marketWeapon.ts';
import { standardRoll } from '../../../shared/crew/recruitRoster.ts';
import { cargoDialog, cells, inspectCargo } from './cargoPanel.ts';
import { fieldPanel } from './cargoScreens.ts';
import { pausedAt } from './pausedForTests.ts';
import { inventory } from './pauseInventory.ts';

const gun = { id: 'g1', kind: 'weapon', variant: 6, tier: 1, count: 1, x: 0, y: 0 } as const;
const weapon = gunRecord({
  ...standardRoll(),
  f: 'Dorset',
  id: 'g1',
  history: [],
  perks: ['Deadeye'],
  rarity: 1,
  xp: 1000,
  level: 4,
})!;
const pack = { width: 5, height: 4, items: [{ ...gun, weapon }] };
const locker = { key: 'pack', name: 'Kestrel', grid: pack };
const data = { lockers: [locker], foundry: 'Dorset', materials: 2 } as const;

test('an equipped weapon and the loose copy share rarity, size, XP, cap and perk readings', () => {
  const first = cells(data, locker, 0);
  assert.match(first, /Inspect Uncommon Breacher, 3 by 2/);
  assert.match(first, /gunFrame/);
  const ready = inspectCargo(data, locker, pack.items[0]!);
  assert.match(ready, /1000 \/ 1000 XP/);
  assert.match(ready, /Level 5 · Deadeye/);
  assert.match(ready, /Upgrade ready in the workshop/);
  const capped = inspectCargo(data, { ...locker, fixed: true }, { ...gun, weapon: { ...weapon, level: 20 } });
  assert.match(capped, /Max level/);
  assert.doesNotMatch(capped, /data-do="dismantle"/);
  const locked = inspectCargo(data, locker, { ...gun, locked: true });
  assert.match(locked, /Unlock/);
  assert.match(locked, /data-do="dismantle" disabled/);
  assert.match(cargoDialog(true), /cgClose/);
});

test('only a deployed Starfarer sees the field grid, with the actual source, grade and remaining cells', () => {
  const cargo = {
    pack,
    pad: 0,
    revision: 1,
    opened: 1,
    index: 0,
    label: 'Desk <a>',
    source: { width: 3, height: 2, items: [] },
  };
  const run = pausedAt('operation', { cargo, pledge: 'Dorset', context: 'deployment', shared: true });
  const panel = fieldPanel(cargo, run);
  const source = cells(panel, panel.lockers[0]!, 0);
  assert.match(source, /Desk &lt;a&gt;/);
  assert.match(source, /0 \/ 6 cells/);
  assert.match(cells(panel, panel.lockers[1]!, 1), /6 \/ 20 cells/);
  assert.match(inspectCargo(panel, locker, pack.items[0]!), /Upgrade aboard/);
  assert.match(inventory(run, null), /aria-controls="cgCard"/);
  assert.equal(inventory({ ...run, context: 'intro' }, null), '');
});

test('inspection identifies the next perk, currency risk and where to retrieve dismantled materials', () => {
  const item = pack.items[0]!;
  assert.match(inspectCargo(data, locker, item), /Next level unlocks Deadeye/);
  assert.match(cells(data, locker, 0), /aria-valuetext="14 cells free"/);
  const source = { ...locker, key: 'source' };
  const field = { lockers: [source, locker] };
  assert.match(inspectCargo(field, source, item, true), /for 4 Materials\? Collect them here and extract/);
  assert.match(inspectCargo(field, locker, item, true), /Extract with them/);
  assert.match(inspectCargo(field, locker, { ...item, locked: true }), /Unlock to return/);
  assert.match(inspectCargo(field, source, { kind: 'medkit', tier: 2, id: 'med', x: 0, y: 0, count: 2 }), /Healing/);
  const grip = { kind: 'grip', tier: 2, id: 'field-l0', x: 0, y: 0, count: 1 } as const;
  assert.match(
    inspectCargo(field, source, grip),
    /Rare · 1 × 1[\s\S]*Grip[\s\S]*−20% recoil[\s\S]*Extract with this stack/,
  );
  assert.doesNotMatch(inspectCargo(field, source, grip), /data-do="dismantle"/);
});

test('the pack shows the material limit and leaves transfer enabled when a full grid can take a partial stack', () => {
  const alloy = { id: 'field-0-1', kind: 'alloy', tier: 0, count: 2, x: 0, y: 0 } as const;
  const source = { key: 'source', name: 'Field loot', grid: { width: 2, height: 1, items: [alloy] } };
  const show = (count: number) =>
    inspectCargo(
      {
        lockers: [source, { ...locker, grid: { width: 2, height: 1, items: [{ ...alloy, id: 'field-0-0', count }] } }],
      },
      source,
      alloy,
    );
  assert.match(show(9), /Stack 2 \/ 10/);
  assert.match(show(9), /Dismantle · 1 Material</);
  assert.match(show(9), /data-do="transfer">To pack/);
  assert.match(show(10), /data-do="transfer" disabled>No space/);
  for (const [kind, name, cap] of [
    ['highGrade', 'Legendary', 3],
    ['anomalous', 'Isotope', 2],
  ] as const) {
    const card = inspectCargo({ lockers: [source] }, source, { ...alloy, kind });
    assert.ok(card.includes(name) && card.includes('Stack 2 / ' + cap));
  }
});

test('bulk supplies explain their safe dismantle location instead of offering an illegal field stack', () => {
  const frag = { id: 'i1', kind: 'frag', tier: 0, count: 11, x: 0, y: 0 } as const;
  const held = { ...locker, grid: { ...pack, items: [frag] } };
  const field = inspectCargo({ lockers: [held] }, held, frag);
  assert.match(field, /data-do="dismantle" disabled>Dismantle aboard/);
  assert.match(inspectCargo(data, held, frag), /data-do="dismantle">Dismantle · 11 Materials/);
});

test('a narrow storage badge keeps the precise quantity in the label and inspector', () => {
  const coil = { id: 'i3', kind: 'coil', tier: 0, count: 65535, x: 0, y: 0 } as const;
  const shelf = { key: 'vessel', name: 'Stores', grid: { width: 10, height: 12, items: [coil] } };
  const cell = cells(data, shelf, 0);
  assert.match(cell, /data-compact="65k">65535</);
  assert.match(cell, /quantity 65535/);
  assert.match(inspectCargo(data, shelf, coil), /Copper winding × 65535/);
});
