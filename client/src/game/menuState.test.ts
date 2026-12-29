import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { missionNames } from '../platform/warWords.ts';
import { missionFrom } from '../rules/mission.ts';
import { flight, OPTIONS, squad } from './deploymentForTests.ts';
import { packAction, pausedOf, type FieldRun, type Kit } from './menuState.ts';

const gun = { name: 'Claret', icon: 5, mag: 24, feed: 'Fused rounds' };
const kit: Kit = {
  guns: { Crimson: gun, Jovian: gun, Dorset: gun, Saturnian: gun, Gatling: gun, Flamethrower: gun, Lobber: gun },
  options: { outfit: [] },
};
/** The mission the pause menu says it is on, which the opening has none of. */
const placeOf = (run: FieldRun) => pausedOf(kit, run, run.profile, { touch: false, pad: false }).place;

test('the pause menu says which kind of mission it is on, and names none in the opening', () => {
  const places = ['open&at=juniper/sower-fen', 'hold&seed=7031', 'conquest&at=juniper/sower-fen'].map((search) =>
    placeOf(flight(MISSION_WASM, `?operation=${search}`).mission.land(OPTIONS).run),
  );
  assert.deepEqual(places, [missionNames.open, missionNames.hold, missionNames.conquest]);
  const opening = missionFrom(MISSION_WASM);
  opening.make({ version: 3, alias: 'Kestrel', save: 'breach', starter: 'Crimson' }, OPTIONS, 1847);
  assert.equal(placeOf({ ...opening.state()!, context: 'deployment' }), undefined);
});

test('the field keeps same-foundry primary and secondary equipment in order across a real swap', () => {
  const first = squad[0]!;
  const record = {
    ...first.record,
    traits: [{ id: 'H7', name: 'Cross-Trained', text: '' }],
    secondary: { ...first.gun, variant: 8 },
  };
  const { mission } = flight(MISSION_WASM, '?operation=hold&seed=7031', undefined, [{ ...first, record }]);
  const { run } = mission.land(OPTIONS);
  const menu = (state: FieldRun) => pausedOf(kit, state, state.profile, { touch: false, pad: false });
  const ids = (state: FieldRun) =>
    [menu(state).primary, menu(state).secondary].map((gun) => [gun?.armory?.variant, gun?.active]);
  assert.deepEqual(ids(run), [
    [0, true],
    [8, false],
  ]);
  const other = packAction(kit, run, { kind: 'packAction', action: 'secondary' });
  assert.equal(other, 'secondary');
  const next = mission.tick({ acts: [other] })!.run;
  assert.deepEqual(ids(next), [
    [0, false],
    [8, true],
  ]);
  assert.equal(menu(next).secondary?.ammo, next.armory?.rounds);
  assert.equal(menu(next).primary?.ammo, next.otherArmory?.rounds);
});
