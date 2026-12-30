import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { crewOf } from '../../../shared/crew/crewForTests.ts';
import { boardOf, gearDesk } from '../../../shared/crew/gearDesk.ts';
import { gunLevels } from '../../../shared/crew/marketWeapon.ts';
import { storeGun } from '../../../shared/crew/recruitRoster.ts';
import { workshopDesk } from '../../../shared/crew/workshop.ts';
import { commanderExperience } from './commanderProgress.ts';
import { promotions } from './promotionRecord.ts';
import { promotionPanel } from './promotionView.ts';
import { progress } from './weaponInspection.ts';

test('a long commander name gets a full line alongside the complete award and max-level reading', () => {
  const alias = 'W'.repeat(18);
  const { crew } = crewOf(1, alias);
  const before = crew();
  const [change] = promotions(before, { ...before, banked: Number.MAX_SAFE_INTEGER });
  assert.ok(change?.kind === 'commander');
  const panel = promotionPanel(change);
  assert.match(panel, /data-wide/);
  assert.ok(panel.includes(alias));
  assert.match(panel, /\+9,007,199,254,740,991 XP/);
  assert.ok(panel.includes(commanderExperience(change.progress, true)));
  assert.match(panel, /Max level/);
  assert.match(panel, /Unlocked Hard, Brutal, Grim missions/);
});

test('the final overcharge names the secondary, its base level and the capped inspection reading', () => {
  const { have, crew, open, owner } = crewOf(1);
  have((all) => {
    all.soldiers[0]!.handling = 'H7';
    storeGun(all, 0, 'Second weapon');
    Object.assign(all.guns[1]!, { level: gunLevels, plus: 9, failures: 4 });
    addCargo(all, 'anomalous', 0, 3);
  });
  const all = crew();
  const gun = all.guns[1]!.id;
  const person = all.soldiers[0]!;
  gearDesk(open, owner.alias, { revision: boardOf(all).revision, id: person.id, gun, slot: 'secondary' });
  const before = crew();
  workshopDesk(open, owner.alias, { revision: boardOf(before).revision, kind: 'push', gun });
  const [change] = promotions(before, crew());
  assert.ok(change?.kind === 'overcharge');
  const panel = promotionPanel(change);
  assert.ok(panel.includes('Serial ' + gun));
  assert.ok(panel.includes('Level ' + gunLevels + ' · ' + person.call + ' · secondary'));
  assert.ok(panel.includes(progress('Overcharge', 10, 10, '+10 / +10. Maximum power')));
  assert.doesNotMatch(panel, /Next rank|Upgrade ready|XP to level/);
});
