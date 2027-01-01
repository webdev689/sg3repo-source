import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { crewOf, now } from '../../../shared/crew/crewForTests.ts';
import { RANGE_DOOR } from '../mission/keel/rangeDoor.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { watchMembers, type WatchMember } from '../platform/deckRoster.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { Choice, ScoreCommand } from '../platform/messages.ts';
import { missionFrom, type Mission } from '../rules/mission.ts';
import { stationButton } from './deckStation.ts';
import { FirstWatch } from './firstWatch.ts';
import { fileOf, key, padOf, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';

// Only the overlay import needs a wrist surface. Do not leave its stub for other renderers.
async function loadRange() {
  const canvas = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  if (canvas) return import('./firingRange.ts');
  globalThis.OffscreenCanvas = class {
    readonly getContext = () => ({ createImageData: () => ({ data: [] }) });
  } as unknown as typeof OffscreenCanvas;
  try {
    return await import('./firingRange.ts');
  } finally {
    Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  }
}
const { booking, FiringRange } = await loadRange();

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const middle = [REF_SCREEN.width / 2, REF_SCREEN.height / 2] as const;
const pose = { x: 0.4, y: 1.61, z: RANGE_DOOR.z, yaw: RANGE_DOOR.yaw, pitch: 0 };
const intro = { vessel: 'Night Watch', seed: 45, livery: 1, commander: true };
const profile = fileOf({ cleared: true, save: 'orbit', intro, pledge: 'Jovian' });

function deck(file = profile, members: readonly WatchMember[] = [], age = 1) {
  const { shell, asked } = shellAt('orbit', { profile: file, p: { ...runAt('orbit').p, ...pose }, age });
  const score: ScoreCommand[] = [];
  const page = {
    view: VIEW,
    pad: null as Pad | null,
    store: { read: () => Promise.resolve(undefined), keep: () => assert.fail('no records in free practice') },
    sound: { score: (command: ScoreCommand) => void score.push(command), flush() {} },
  };
  const berth = { vessel: () => '', fit: members, visits: 0, slot: () => 0, visited: (): void => void berth.visits++ };
  const lanes: Mission[] = [];
  const range = new FiringRange(
    page,
    { glyphs: {} },
    () => {
      const lane = missionFrom(MODULE);
      lanes.push(lane);
      return lane;
    },
    berth,
  );
  range.lens({ ...pose, fov: 1.04 });
  const step = (...events: InputEvent[]) => range.step(shell, REF_SCREEN, events);
  const frame = (events: InputEvent[] = [], choices: Choice[] = []) =>
    range.holds(shell, REF_SCREEN, 0.1, events, choices);
  const rounds = (which = 0) => lanes[which]!.state()!.armory!.rounds;
  return { shell, asked, page, score, berth, lanes, range, step, frame, rounds };
}

test('the range accepts only a fresh interaction facing the passage door on a live command deck', () => {
  const { shell, step, range, berth } = deck();
  const actor = shell.run!.p;
  for (const place of [{ yaw: Math.PI / 2 }, { z: 4.5 }]) {
    Object.assign(actor, pose, place);
    step(key('e'));
    step(pointer('down', 'mouse', ...middle), pointer('up', 'mouse', ...middle));
    assert.equal(range.active, false);
  }
  Object.assign(actor, pose);
  step(key('e', true, true));
  step(pointer('down', 'touch', ...middle));
  step(pointer('move', 'touch', 80, 30), pointer('up', 'touch', 80, 30));
  step(pointer('down', 'touch', ...middle), { kind: 'blur' }, pointer('up', 'touch', ...middle));
  range.step(shell, REF_SCREEN, [key('e')], true);
  assert.equal(berth.visits, 0);
  for (const file of [fileOf({ ...profile, practice: true }), fileOf({ cleared: false })]) {
    const closed = deck(file);
    closed.step(key('e'));
    assert.equal(closed.range.active, false);
  }
});

test('E, the door and the touch prompt enter a separate lane and return to the same deck without orders', () => {
  const box = stationButton(REF_SCREEN, VIEW);
  const prompt = [box.x + box.w / 2, box.y + box.h / 2] as const;
  for (const how of ['E', 'mouse', 'touch', 'prompt'] as const) {
    const { shell, asked, step, frame, berth, range, lanes, rounds, score } = deck(
      fileOf({ cleared: true, save: 'orbit' }),
    );
    const before = JSON.stringify(shell.run);
    if (how === 'E') assert.deepEqual(step(key('E')), []);
    else {
      const point = how === 'prompt' ? prompt : middle;
      const type = how === 'mouse' ? 'mouse' : 'touch';
      if (how === 'prompt') range.lens({ ...pose, yaw: -pose.yaw, fov: 1.04 });
      assert.deepEqual(step(pointer('down', type, ...point)), []);
      assert.equal(range.active, false);
      assert.deepEqual(step(pointer('up', type, ...point)), []);
    }
    assert.ok(range.active);
    const touch = how === 'touch' || how === 'prompt';
    assert.equal(shell.touchMode, touch);
    assert.equal(berth.visits, 1);
    assert.equal(lanes.length, 1, 'no recruit is required');
    const full = rounds();
    for (let i = 0; i < 7; i++) assert.ok(frame());
    assert.equal(rounds(), full, 'the entry press did not fire');
    assert.ok(frame(touch ? [pointer('down', 'touch', REF_SCREEN.width - 50, 30)] : [key('x')]));
    assert.equal(range.active, false);
    assert.equal(frame(), false);
    assert.equal(JSON.stringify(shell.run), before);
    assert.deepEqual(shell.take(), {});
    assert.equal(score.filter((cue) => cue.kind === 'fx' && cue.voice === 'gate').length, 2);
    if (!touch) assert.ok(!asked.includes('lock false'), 'the view keeps the pointer all along');
    assert.equal(berth.visits, 1);
  }
});

test('First Watch follows a successful entry even if the player leaves before starting a drill', async () => {
  const { step, frame, berth } = deck();
  const saved: unknown[] = [];
  const store = {
    read: () => Promise.resolve('range'),
    keep: (_key: string, value: unknown) => {
      saved.push(value);
      return Promise.resolve();
    },
  };
  const watch = new FirstWatch({ store, menus() {} }, berth.slot);
  berth.visited = () => watch.visitRange();
  watch.deck(profile, { actor: pose });
  await Promise.resolve();
  assert.equal(watch.station, 'range');
  assert.ok(watch.atStation);
  for (let i = 0; i < 2; i++) {
    step(key('e'));
    assert.ok(frame([key('x')]));
    assert.equal(watch.station, 'operations');
  }
  assert.deepEqual(saved, ['operations']);
});

test('A and RT held through entry and resume cannot start or fire until released, and B stays off deck', () => {
  const { shell, page, step, frame, range, rounds } = deck();
  page.pad = padOf([0, 7]);
  step();
  assert.ok(shell.padMode && range.active);
  const full = rounds();
  for (let i = 0; i < 8; i++) frame();
  assert.equal(rounds(), full);
  range.hidden(shell, true);
  assert.equal(shell.route, 'paused');
  range.hidden(shell, false);
  assert.ok(frame([], [{ kind: 'resume' }]));
  for (let i = 0; i < 8; i++) frame();
  assert.equal(rounds(), full);
  page.pad = padOf();
  frame();
  page.pad = padOf([7]);
  for (let i = 0; i < 3; i++) frame();
  assert.ok(rounds() < full);
  page.pad = padOf([0, 1, 7]);
  assert.ok(frame());
  assert.equal(range.active, false);
  assert.equal(shell.bindings[1], true);
  assert.equal(shell.waitForTrigger, true);
  step();
  assert.equal(range.active, false, 'the held A did not enter again');
});

test('blur pauses the lane, releases fire and consumes the resume press before returning control', () => {
  const { shell, step, frame, range, rounds, lanes, berth } = deck();
  step(key('e'));
  const full = rounds();
  frame([pointer('down', 'mouse', ...middle), { kind: 'blur' }]);
  assert.equal(shell.route, 'paused');
  const paused = lanes[0]!.fingerprint();
  assert.ok(frame([key('x')]));
  assert.ok(frame([key('j')], [{ kind: 'resume' }]));
  assert.equal(lanes[0]!.fingerprint(), paused);
  assert.equal(shell.route, '');
  for (let i = 0; i < 7; i++) frame();
  assert.equal(rounds(), full);
  assert.ok(range.active);
  berth.slot = () => 1;
  assert.equal(frame([key('e')]), true);
  assert.equal(range.active, false, 'a different commander never inherits the lane');
});

test('the neighboring lane has quiet stretches and keeps a real recruit on the same booking between visits', () => {
  const roster = crewOf(2, profile.alias);
  const fit = watchMembers(roster.crew(), profile.alias, now);
  assert.equal(fit.length, 2);
  const start = 90 - (fit[0]!.seed % 90);
  assert.equal(booking([], start), undefined);
  assert.equal(booking(fit, start), fit[1]);
  assert.equal(booking(fit, start + 47), fit[1]);
  assert.equal(booking(fit, start + 48), undefined);
  assert.equal(booking(fit, start + 90), fit[0]);
  const { step, frame, lanes, rounds, berth } = deck(profile, fit, start);
  step(key('e'));
  assert.equal(lanes.length, 2);
  const shooter = rounds(),
    partner = rounds(1);
  for (let i = 0; i < 24; i++) frame();
  assert.equal(rounds(), shooter);
  assert.ok(rounds(1) < partner);
  const left = lanes[1]!.fingerprint();
  berth.fit = fit.slice(0, 1);
  for (let i = 0; i < 15; i++) frame();
  assert.equal(lanes[1]!.fingerprint(), left, 'the recruit left the roster');
});

test("a Crimson gun out of charges is fitted again, as another foundry's is out of rounds", () => {
  const { frame, step, lanes } = deck(fileOf({ cleared: true, save: 'orbit', intro, pledge: 'Crimson' }));
  step(key('e'));
  frame([key('g')]);
  frame([key('g')]);
  frame([key('j')]);
  // Rouge carries 50 charges, which held fire spends in 69 seconds.
  let refits = 0;
  for (let i = 0, left = Infinity; i < 900; i++) {
    frame();
    const { reserve } = lanes[0]!.state()!.armory!;
    if (reserve > left) refits++;
    left = reserve;
  }
  assert.equal(refits, 1);
});

test("the recruit's gun is heard from the next lane, so it cannot cut or mute the player's own", () => {
  const fit = watchMembers(crewOf(2, profile.alias).crew(), profile.alias, now);
  const { step, frame, score } = deck(profile, fit, 90 - (fit[0]!.seed % 90));
  const shots = () =>
    score.flatMap((sound) => (sound.kind === 'fx' && /^(fire|reload)/.test(sound.voice) ? [sound] : []));
  step(key('e'));
  for (let i = 0; i < 24; i++) frame();
  const theirs = shots();
  assert.equal(theirs.length, 2);
  for (const { at } of theirs) assert.ok(at && at[0] < 0 && Math.hypot(...at) <= 4, 'to the left, and heard whole');
  const first = score.findIndex((sound) => sound.kind === 'fx' && !!sound.at);
  assert.deepEqual(score[first - 1], { kind: 'ear', ear: { x: 0, z: 0, yaw: 0 } });
  score.length = 0;
  frame([key('j')]);
  frame();
  assert.ok(shots().some(({ at, pan }) => !at && pan === 0));
});

test('invert Y turns the arrow keys over too, as on a mission', () => {
  const tilt = (invertY: boolean) => {
    const { shell, step, frame, lanes } = deck();
    shell.prefs = { ...shell.prefs, invertY };
    step(key('e'));
    frame([key('ArrowUp')]);
    frame();
    return lanes[0]!.state()!.p.pitch;
  };
  assert.ok(tilt(false) > 0);
  assert.ok(tilt(true) < 0);
});

test('looking down the passage at the centre of the door works even near its edge', () => {
  for (const [x, z, to] of [
    [-0.6, 1.1, 0.16],
    [-0.8, -2.6, -2.074],
  ] as const) {
    const { step, shell, range } = deck();
    const yaw = Math.atan2(RANGE_DOOR.x - x, z - to);
    Object.assign(shell.run!.p, { x, z, yaw });
    range.lens({ ...pose, x, z, yaw, fov: 1.04 });
    step(pointer('down', 'mouse', ...middle), pointer('up', 'mouse', ...middle));
    assert.equal(range.active, true);
  }
});
test('native lock loss pauses even without an Escape event and consumes a pending shot', () => {
  const { step, shell, frame, rounds } = deck();
  step(key('e'));
  const full = rounds();
  for (let i = 0; i < 7; i++) frame();
  frame([{ kind: 'lock', held: true }, key('j'), { kind: 'lock', held: false }]);
  assert.equal(shell.route, 'paused');
  frame([], [{ kind: 'resume' }]);
  for (let i = 0; i < 7; i++) frame();
  assert.equal(rounds(), full);
});
test('the range owns its last frame if the ship changes under the same commander', () => {
  const { step, frame, berth, range } = deck();
  step(key('e'));
  berth.vessel = () => 'Other';
  assert.ok(frame([key('e')]));
  assert.equal(range.active, false);
});
test('hot-plugging a held trigger cannot shoot and losing an active controller pauses the drill', () => {
  const { step, shell, frame, page, rounds } = deck();
  step(key('e'));
  const full = rounds();
  page.pad = padOf([7]);
  for (let i = 0; i < 12; i++) frame();
  assert.equal(rounds(), full);
  page.pad = padOf();
  frame();
  page.pad = padOf([0]);
  frame();
  page.pad = null;
  frame();
  assert.equal(shell.route, 'paused');
});

test('a cancelled touch cannot discharge, and a short touch survives the high refresh frame', () => {
  const { shell, step, range, frame, rounds } = deck();
  step(pointer('down', 'touch', ...middle), pointer('up', 'touch', ...middle));
  for (let i = 0; i < 8; i++) frame();
  const full = rounds();
  const x = REF_SCREEN.width / 2 + 3 * 94;
  const y = REF_SCREEN.height - 37;
  const touch = pointer('down', 'touch', x, y);
  const end = pointer('up', 'touch', x, y);
  frame([touch, { kind: 'pointer', phase: 'cancel', button: 0, type: 'touch', x, y, id: 1 }]);
  assert.equal(rounds(), full);
  range.holds(shell, REF_SCREEN, 1 / 240, [touch, end], []);
  assert.equal(rounds(), full);
  frame();
  assert.equal(rounds(), full - 1);
  for (let i = 0; i < 4; i++) frame();
  assert.equal(rounds(), full - 1);
});
