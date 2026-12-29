import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { missionNames } from '../platform/warWords.ts';
import { missionFrom } from '../rules/mission.ts';
import { flight, OPTIONS } from './deploymentForTests.ts';
import { pausedOf, type FieldRun, type Kit } from './menuState.ts';
import { fileOf, runAt } from './shellForTests.ts';

const gun = { name: 'Claret', icon: 5, mag: 24, feed: 'Fused rounds' };
const kit: Kit = {
  guns: { Crimson: gun, Jovian: gun, Dorset: gun, Saturnian: gun, Gatling: gun, Flamethrower: gun, Lobber: gun },
  options: { outfit: [] },
};
/** The mission the pause menu says it is on, which the opening has none of. */
const placeOf = (run: FieldRun) => pausedOf(kit, run, run.profile, { touch: false, pad: false }).place;

test('the paused transcript uses Commander only for the opening officer, leaving the voice identity intact', () => {
  const profile = fileOf({ intro: { seed: 83544, vessel: '', livery: 1, commander: false } });
  const note = { who: 'Venn', text: 'Still nothing. Stay focused.', born: 2, end: 4.4 };
  const transcript = (run: FieldRun) => pausedOf(kit, run, run.profile, { touch: false, pad: false }).note;
  assert.deepEqual(transcript(runAt('search', { profile, note })), { who: 'Commander', text: note.text });
  assert.equal(note.who, 'Venn');
  assert.equal(transcript(runAt('search', { note }))?.who, 'Venn');
  assert.equal(transcript(runAt('operation', { profile, context: 'deployment', note }))?.who, 'Venn');
  assert.equal(transcript(runAt('search', { profile, note: { ...note, who: 'You' } }))?.who, 'You');
});

test('the pause menu says which kind of mission it is on, and names none in the opening', () => {
  const places = ['open&at=juniper/sower-fen', 'hold&seed=7031', 'conquest&at=juniper/sower-fen'].map((search) =>
    placeOf(flight(MISSION_WASM, `?operation=${search}`).mission.land(OPTIONS).run),
  );
  assert.deepEqual(places, [missionNames.open, missionNames.hold, missionNames.conquest]);
  const opening = missionFrom(MISSION_WASM);
  opening.make({ version: 3, alias: 'Kestrel', save: 'breach', starter: 'Crimson' }, OPTIONS, 1847);
  assert.equal(placeOf({ ...opening.state()!, context: 'deployment' }), undefined);
});
