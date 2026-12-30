import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadModule, type Mission, type MissionEvent, missionFrom, MissionNotLoaded } from './mission.ts';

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

test('a module that does not download is asked for once more, and only then named as not loaded', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', () => Promise.reject(new TypeError('Failed to fetch')));
  let failures = 1;
  const compiled = t.mock.method(WebAssembly, 'compileStreaming', async (source: Promise<Response>) => {
    if (failures-- > 0) await source;
    void source.catch(() => undefined);
    return MODULE;
  });
  /** What a load comes to, its second try let come. */
  const load = async () => {
    const loading = loadModule().catch((error: unknown) => error);
    await new Promise(setImmediate);
    t.mock.timers.tick(2000);
    return loading;
  };
  assert.ok((await load()) === MODULE);
  failures = 2;
  assert.ok((await load()) instanceof MissionNotLoaded);
  assert.equal(compiled.mock.callCount(), 4);
});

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
  assert.ok(Math.abs(state.t - 1 / 60) < 1e-9);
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
  assert.equal(state.gun, 'Dorset');
  assert.equal(state.p.z, 294);
  assert.equal(state.ammo.Gatling, undefined);
  assert.equal(state.ordnance, 'locked');
  assert.ok(state.walls.some((wall) => wall.kind === 'frag' && wall.broken < 0));
  assert.equal(state.host.length, 9);
  assert.equal(state.contactClosed, true);
  assert.equal(state.ramps.length, 12);
  assert.equal(state.host.filter((h) => h.contact === 'rush' && h.t < 0).length, 5);
  assert.deepEqual(state.sites, [
    { x: -26, z: 196, radius: 2.8, alerted: false, linked: false, progress: 0 },
    { x: 26, z: 196, radius: 2.8, alerted: false, linked: false, progress: 0 },
  ]);
  assert.ok(state.host.every((enemy) => ['skitter', 'husk', 'bulwark'].includes(enemy.kind)));
  assert.equal(mission.profile()?.alias, 'Returned');
});

/** A run resumed through the crossing, to the search unless told, where the player looks about. */
function searching(save = 'search'): Mission {
  const mission = fresh({ version: 3, alias: 'Looker', rescueDone: true, save, starter: 'Jovian' });
  mission.tick({ acts: ['begin'] });
  for (let tick = 0; tick < 180 && mission.state()?.step === 'crossing'; tick++) mission.tick();
  assert.equal(mission.state()?.step, save);
  return mission;
}

test('a returning search team still has the walk to the first contact ahead of it', () => {
  const mission = searching();
  assert.equal(mission.state()?.p.z, 430);
  for (let i = 0; i < 360; i++) mission.tick();
  const waiting = mission.state();
  assert.ok(waiting);
  assert.equal(waiting.gun, null);
  assert.equal(waiting.host.length, 0);
  for (let i = 0; i < 300; i++) mission.tick({ z: 1, sprint: true });
  const bend = mission.state();
  assert.ok(bend);
  assert.equal(bend.step, 'search');
  assert.ok(bend.p.z < 413 && bend.p.z > 391 && bend.p.x < -1);
  assert.equal(bend.host.length, 0);
});

test('the recorder checkpoint is at the power exit, a passage before the sentries', () => {
  const mission = fresh({ version: 3, alias: 'Archivist', save: 'survivors', starter: 'Crimson' });
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 180 && mission.state()?.step === 'crossing'; i++) mission.tick();
  const state = mission.state();
  assert.equal(state?.step, 'survivors');
  assert.equal(state.p.z, 190);
  assert.equal(state.host.length, 0);
  assert.deepEqual(
    state.sites.map(({ x, z }) => [x, z]),
    [
      [-26, 70],
      [24.7, 74],
    ],
  );
});

test('the look the page sends turns the player where play is under way', () => {
  const mission = searching();
  mission.tick({ look: [0.5, 9] });
  assert.equal(mission.state()?.p.yaw, 0.5);
  assert.equal(mission.state()?.p.pitch, 1.26);
});

test('a run read every tick has the marks of one read now and then, and a new run has none', () => {
  const [often, seldom] = [searching('breach'), searching('breach')];
  let most = 0;
  for (let tick = 1; tick <= 480; tick++) {
    // A frag burns the floor, and then another beside it.
    const input = tick % 220 === 1 ? { look: [tick / 300, 0] as const, acts: ['frag' as const] } : {};
    for (const mission of [often, seldom]) mission.tick(input);
    const { marks } = often.state()!;
    if (tick % 60 !== 0) continue;
    assert.deepEqual(marks, seldom.state()!.marks);
    most = marks.length;
  }
  assert.ok(most > 1, `${String(most)} marks`);
  often.make(null, PLAIN, 1847);
  assert.deepEqual(often.state()!.marks, []);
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

test('Use lifts and lowers Hale, only a continuous hold revives, and the completed rescue stays open on reload', () => {
  const room = fresh({ version: 3, alias: 'Kestrel', save: 'search', starter: 'Crimson' });
  room.tick({ acts: ['begin'] });
  const walk = (n: number, x = 0, z = 0) => {
    for (let i = 0; i < n; i++) room.tick({ x, z });
  };
  const use = () => room.tick({ acts: ['use'] });
  for (let i = 0; i < 180 && room.state()?.step === 'crossing'; i++) room.tick();
  const phase = () => room.state()?.rescue?.phase;
  assert.equal(phase(), 'find');
  walk(35, 0, 1);
  use();
  assert.equal(phase(), 'lift');
  walk(125);
  assert.equal(phase(), 'carry');
  walk(130, -1, -1);
  use();
  assert.equal(phase(), 'lower');
  walk(113);
  assert.equal(phase(), 'blast');
  walk(216);
  assert.equal(phase(), 'aid');
  use();
  assert.equal(phase(), 'aid', 'a tap alone cannot start an automatic revive');
  const hold = (ticks: number) => {
    for (let i = 0; i < ticks; i++) room.tick({ interact: true });
  };
  hold(179);
  assert.equal(phase(), 'revive');
  room.tick();
  assert.equal(phase(), 'aid', 'releasing the key breaks the hold');
  assert.equal(room.profile()?.rescueDone, undefined);
  hold(179);
  assert.equal(phase(), 'revive');
  hold(1);
  assert.equal(phase(), 'loss');
  assert.equal(room.profile()?.rescueDone, true);
  walk(372);
  assert.equal(phase(), 'done');
  const file = room.profile();
  assert.equal(file?.rescueDone, true);
  const resumed = fresh(file);
  resumed.tick({ acts: ['begin'] });
  for (let i = 0; i < 180 && resumed.state()?.step === 'crossing'; i++) resumed.tick();
  assert.equal(resumed.state()?.rescue?.phase, 'done');
  for (let i = 0; i < 135; i++) resumed.tick({ z: 1 });
  assert.ok(resumed.state()!.p.z < 426);
});

test('the boost beacon fits the suit directly and restores the fitted pack from a real save', () => {
  const mission = fresh({ version: 3, alias: 'RelayTest', save: 'pad', starter: 'Dorset' });
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 180 && mission.state()?.step === 'crossing'; i++) mission.tick();
  assert.equal(mission.state()?.support?.available[3], true);
  mission.tick({ acts: ['selectBoost'] });
  assert.equal(mission.state()?.support?.selected, 4);
  assert.equal(mission.state()?.support?.flight, null);
  assert.equal(mission.profile()?.boostPack, undefined);
  mission.tick({ acts: ['ordnance'] });
  assert.equal(mission.state()?.support?.flight?.slot, 4);
  for (let i = 1; i < 143; i++) mission.tick();
  assert.equal(mission.profile()?.boostPack, undefined);
  mission.events();
  mission.tick();
  const state = mission.state();
  assert.equal(state?.support?.impact?.slot, 4);
  assert.equal(state?.support?.strikes, 2);
  assert.equal(state?.support?.crate, null);
  assert.equal(state?.support?.available[3], false);
  assert.equal(state?.profile.boostPack, true);
  assert.equal(state?.profile.haul, undefined);
  const save = mission.events().find((event) => event.kind === 'save');
  assert.ok(save?.kind === 'save');
  const restored = fresh(JSON.parse(save.profile));
  restored.tick({ acts: ['begin'] });
  for (let i = 0; i < 180 && restored.state()?.step === 'crossing'; i++) restored.tick();
  assert.equal(restored.profile()?.boostPack, true);
  restored.tick({ acts: ['jump'] });
  for (let i = 0; i < 17; i++) restored.tick();
  restored.tick({ acts: ['jump'] });
  assert.equal(restored.state()?.p.motion?.kind, 'boost');
});

test('every form after Raum crosses WebAssembly, and a file kept before the last film signs as the same recruit', () => {
  const intro = { seed: 0xffffffff, vessel: '', livery: 0, commander: false, rack: 8 };
  const kit = { foundry: 'Dorset', variant: 8, sight: 0 };
  // An older file, from when the vessel was named first, sees the film from its start.
  const game = fresh({ version: 3, save: 'commission', alias: 'Kestrel', starter: 'Dorset', armory: kit, intro });
  function cross(mission: Mission, to: string) {
    mission.tick({ acts: ['begin'] });
    for (let tick = 0; tick < 160 && mission.state()?.step === 'crossing'; tick++) mission.tick();
    assert.equal(mission.state()?.step, to);
  }
  const plays = (mission: Mission, to: string) => {
    const step = mission.state()!.step;
    for (let i = 0; i < 60 * 60 && mission.state()?.step === step; i++) mission.tick();
    assert.equal(mission.state()?.step, to);
  };
  cross(game, 'boarding');
  plays(game, 'create');
  const look = { ...game.profile()!.look, hair: 3, face: 1 };
  game.tick({ acts: [{ look }] });
  assert.equal(game.state()?.step, 'history');
  game.tick({ acts: [{ history: { origin: 6, path: 1 } }] });
  assert.equal(game.state()?.step, 'commission');
  const commission = { name: "Moth's Wake", livery: 3 };
  game.tick({ acts: [{ commission }] });
  const second = fresh(game.state()?.saved);
  cross(second, 'foundries');
  plays(second, 'pledge');
  second.tick({ acts: [{ pledge: { origin: 6, path: 1, foundry: 2 } }] });
  assert.equal(second.state()?.saved?.pledge, 'Saturnian');
  assert.equal(second.state()?.step, 'meeting');
  assert.deepEqual(second.state()?.saved?.intro, { ...intro, vessel: commission.name, livery: 3, commander: true });
  assert.deepEqual(second.state()?.saved?.armory, kit);
  assert.equal(second.profile()?.look.hair, 3);
  // The last film holds on its end until the player takes the deck.
  plays(second, 'meeting');
  second.tick({ acts: ['boardVessel'] });
  assert.equal(second.state()?.step, 'orbit');
});
