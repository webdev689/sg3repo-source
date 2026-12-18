import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Mission, type MissionEvent, missionFrom } from './mission.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const PLAIN = { assist: false, story: false, steady: false };

/** The value pinned under `name` in the mission's file both languages' tests read: lines of a name, a space, then
 *  it. */
function pinned(name: string): string {
  const pins = readFileSync(new URL('../../../crates/mission/agreed.txt', import.meta.url), 'utf8');
  const line = pins.split('\n').find((each) => each.startsWith(`${name} `));
  assert.ok(line, `${name} is pinned`);
  return line.slice(name.length + 1);
}

/** A run of its own module at the title. */
function fresh(saved: unknown = null): Mission {
  const mission = missionFrom(MODULE);
  mission.make(saved, PLAIN, 1847);
  return mission;
}

test('the WebAssembly flies the campaign to the fingerprint the crate pins', () => {
  assert.equal(missionFrom(MODULE).agreement().toString(16).padStart(16, '0'), pinned('mission.agreement'));
});

test('a run is made at the title and steps with the input a tick carries', () => {
  const mission = missionFrom(MODULE);
  assert.equal(mission.state(), null);
  assert.equal(mission.fingerprint(), 0n);
  assert.throws(() => mission.tick(), /no run/);
  mission.make(null, PLAIN, 1847);
  assert.deepEqual(mission.events(), [{ kind: 'scene', step: 'title', prev: 'title' }]);
  mission.tick({ acts: ['begin'] });
  const state = mission.state();
  assert.equal(state?.step, 'crossing');
  assert.equal(state.t, 1 / 60);
  assert.equal(state.p.hp, 100);
  assert.deepEqual(state.options, PLAIN);
  assert.equal(mission.profile()?.save, 'survey');
  assert.deepEqual(mission.events(), [{ kind: 'scene', step: 'crossing', prev: 'title' }]);
  assert.notEqual(mission.fingerprint(), 0n);
});

test('a number in the input that is not finite steps as 0, as the rules read it; a seed must be whole', () => {
  const [odd, plain] = [fresh(), fresh()];
  odd.tick({ x: Number.NaN, z: Number.POSITIVE_INFINITY });
  plain.tick({ x: 0, z: 0 });
  assert.equal(odd.fingerprint(), plain.fingerprint());
  assert.throws(() => missionFrom(MODULE).make(null, PLAIN, 1.5), /refused the run/);
});

test('the forms make a file the run saves as the reference does', () => {
  const mission = fresh();
  mission.tick({ acts: ['begin', { options: { ...PLAIN, steady: true } }] });
  while (mission.state()?.step === 'crossing') mission.tick();
  assert.equal(mission.state()?.step, 'account');
  mission.events();
  mission.tick({ acts: [{ account: 'Kestrel' }] });
  const saves = mission.events().filter((event): event is Extract<MissionEvent, { kind: 'save' }> => {
    return event.kind === 'save';
  });
  assert.equal(saves.length, 1);
  const saved: unknown = JSON.parse(saves[0]?.profile ?? 'null');
  assert.deepEqual(saved, mission.profile());
  assert.equal(mission.state()?.step, 'survey');
  assert.equal(mission.state()?.saved?.alias, 'Kestrel');
});

test('a saved file is resumed by the crossing, and what is no input steps nothing', () => {
  const file = { version: 3, alias: 'Returned', save: 'breach', starter: 'Dorset' };
  const mission = fresh(file);
  for (const bad of [{ x: 'left' }, { acts: ['dance'] }, { look: [1] }]) {
    const before = mission.fingerprint();
    assert.throws(() => mission.tick(bad as never), /not an input/);
    assert.equal(mission.fingerprint(), before);
  }
  assert.throws(() => mission.make(null, { ...PLAIN, story: 1 } as never, 1), /not a start/);
  mission.tick({ acts: ['begin'] });
  for (let tick = 0; tick < 180 && mission.state()?.step === 'crossing'; tick++) mission.tick();
  const state = mission.state();
  assert.equal(state?.step, 'breach');
  assert.equal(state.gun, 'Gatling');
  assert.equal(state.host.length, 3);
  assert.ok(state.host.every((enemy) => ['skitter', 'husk', 'bulwark'].includes(enemy.kind)));
  assert.equal(mission.profile()?.alias, 'Returned');
});

/** A run resumed through the crossing to the search, where the player looks about. */
function searching(): Mission {
  const mission = fresh({ version: 3, alias: 'Looker', save: 'search', starter: 'Jovian' });
  mission.tick({ acts: ['begin'] });
  for (let tick = 0; tick < 180 && mission.state()?.step === 'crossing'; tick++) mission.tick();
  assert.equal(mission.state()?.step, 'search');
  return mission;
}

test('the look the page sends turns the player where play is under way', () => {
  const mission = searching();
  mission.tick({ look: [0.5, 9] });
  assert.equal(mission.state()?.p.yaw, 0.5);
  assert.equal(mission.state()?.p.pitch, 1.26);
});

test('a look that is not finite is no look, as the room reads it', () => {
  for (const look of [
    [Number.NaN, 0.3],
    [0.3, Number.NEGATIVE_INFINITY],
  ] as const) {
    const [odd, none] = [searching(), searching()];
    odd.tick({ look });
    none.tick({});
    assert.equal(odd.fingerprint(), none.fingerprint());
  }
});

test('a module that is not the door is refused before it runs', () => {
  const room = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/room.wasm', import.meta.url)));
  assert.throws(() => missionFrom(room), /not the mission's door/);
});
