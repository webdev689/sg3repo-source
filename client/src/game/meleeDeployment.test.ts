import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { crewOf, now } from '../../../shared/crew/crewForTests.ts';
import { stow } from '../../../shared/crew/storage.ts';
import { gearDesk } from '../../../shared/crew/gearDesk.ts';
import { meleeOf, type MeleeId } from '../../../shared/crew/melee.ts';
import { going, muster } from '../../../shared/crew/muster.ts';
import { flight, OPTIONS } from './deploymentForTests.ts';
import { pausedOf } from './menuState.ts';
import { KIT } from './shellForTests.ts';

const wasm = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const scenarios = [
  ['hold', 'shiv'],
  ['open', 'cleaver'],
  ['conquest', 'estoc'],
  ['expedition', 'honorblade'],
] as const;

for (const [mode, blade] of scenarios) {
  test(mode + ' carries melee from storage through the room to the deployed soldier and the pause menu', () => {
    const { open, owner, crew, have } = crewOf(2);
    have((roster) => {
      stow(roster, { item: 'estoc', tier: 1, count: 1 });
      stow(roster, { item: blade, tier: 4, count: 1 });
      for (const one of roster.goods!)
        if (one.kind === 'estoc' || one.kind === blade) one.plus = one.tier === 4 ? 10 : 2;
    });
    const { alias } = owner;
    const [first, second] = crew().soldiers;
    const equip = (id: string, melee: MeleeId) =>
      gearDesk(open, alias, {
        revision: gearDesk(open, alias)!.revision,
        id,
        melee,
        item: gearDesk(open, alias)!.storage.vessel!.items.find((one) => one.kind === melee)!.id,
      });
    equip(first!.id, 'estoc');
    equip(second!.id, blade);
    const crewAtPads = going(muster(open, alias, now)!, [second!.id, first!.id]);
    const members = crewAtPads.map(({ person: record, gun, pack }) => ({ record, gun, ...(pack && { pack }) }));
    const { mission, rules } = flight(wasm, '?operation=' + mode + '&seed=7031', undefined, members);
    const { run } = mission.land(OPTIONS);
    assert.equal(run.melee, blade);
    assert.equal(run.meleeTier, 4);
    assert.equal(run.meleePlus, 10);
    assert.equal(run.squad!.mates[0]!.meleeTier, 1);
    assert.equal(run.squad!.mates[0]!.meleePlus, 2);
    assert.equal(run.squad!.mates[0]!.melee, 'estoc');
    const menu = pausedOf(KIT, run, run.profile, { touch: false, pad: false });
    assert.equal(menu.soldier?.id, second!.id);
    assert.equal(menu.melee, blade);
    assert.equal(menu.meleeTier, 4);
    assert.equal(menu.meleePlus, 10);
    for (let i = 0; i < 90; i++) rules.tick({});
    rules.tick({ acts: ['quick'] });
    const cut = rules.state()!.blade;
    assert.equal(cut?.action, 'quick');
    assert.equal(cut.melee ?? 'honorblade', blade);
    let elapsed = 0;
    while (rules.state()!.blade && elapsed < 100) {
      elapsed++;
      rules.tick({});
    }
    assert.ok(Math.abs(elapsed - meleeOf(blade).quick.ms * 0.06) <= 1, 'quick cut ran for ' + elapsed + ' ticks');
  });
}
