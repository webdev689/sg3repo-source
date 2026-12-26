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
const data = { lockers: [locker], foundry: 'Dorset', parts: 2 } as const;

test('an equipped weapon and the loose copy share rarity, size, XP, cap and perk readings', () => {
  const first = cells(data, locker, 0);
  assert.match(first, /Inspect Uncommon Breacher, 3 by 2/);
  assert.match(first, /gunFrame/);
  const ready = inspectCargo(data, locker, pack.items[0]!);
  assert.match(ready, /1000 \/ 1000 XP/);
  assert.match(ready, /Rank 5 · Deadeye/);
  assert.match(ready, /data-do="rank">Rank up/);
  const capped = inspectCargo(data, { ...locker, fixed: true }, { ...gun, weapon: { ...weapon, level: 20 } });
  assert.match(capped, /Max rank/);
  assert.doesNotMatch(capped, /data-do="(?:rank|dismantle)"/);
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
  assert.doesNotMatch(inspectCargo(panel, locker, pack.items[0]!), /data-do="rank"/);
  assert.match(inventory(run, null), /aria-controls="cgCard"/);
  assert.equal(inventory({ ...run, context: 'intro' }, null), '');
});

test('inspection identifies the next perk, currency risk and where to retrieve dismantled materials', () => {
  const item = pack.items[0]!;
  assert.match(inspectCargo(data, locker, item), /Next rank unlocks Deadeye/);
  assert.match(cells(data, locker, 0), /aria-valuetext="14 cells free"/);
  const source = { ...locker, key: 'source' };
  const field = { lockers: [source, locker] };
  assert.match(inspectCargo(field, source, item, true), /Collect the Parts here and extract/);
  assert.match(inspectCargo(field, locker, item, true), /Extract with the Parts/);
  assert.match(inspectCargo(field, locker, { ...item, locked: true }), /Unlock to return/);
  assert.match(inspectCargo(field, source, { kind: 'medkit', tier: 2, id: 'med', x: 0, y: 0, count: 2 }), /Healing/);
});
