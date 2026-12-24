import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { Choice, MenuSaid } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import { consoleWall, CrewConsole } from './crewConsole.ts';
import { fileOf, key, padOf, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';
import { atWall, hitsWall } from './wallStation.ts';

const bank = { credits: 90, alloy: 4, plate: [0, 0, 0, 0, 0], medkit: [0, 0, 0, 0, 0] };
const intro = { vessel: 'Night Watch', seed: 1, livery: 3, commander: true };
const ship: Partial<MissionFile> = {
  ...{ cleared: true, save: 'orbit', planet: 'Raum', intro, pledge: 'Dorset' },
  haul: { bank, field: bank },
};
/** Before the console, which is to starboard: at a yaw of a quarter turn to the right. */
const player = { ...runAt('orbit').p, x: 0.4, y: 1.61, z: 0, yaw: Math.PI / 2, pitch: 0 };
const lens = { x: 0.4, y: 1.61, z: 0, yaw: Math.PI / 2, pitch: 0.05, fov: 1.04 };
const leave: Choice = { kind: 'envoy', action: 'leave' };

function deck({ profile = ship, own = true, stood = player } = {}) {
  const { shell, asked } = shellAt('orbit', { profile: fileOf(profile), p: stood });
  const said: MenuSaid[] = [];
  const platform = { view: VIEW, pad: null as Pad | null, menus: (each: MenuSaid) => void said.push(each) };
  const station = new CrewConsole(platform, { glyphs: {} }, () => own);
  station.lens(lens);
  const frame = (...events: InputEvent[]) => station.step(shell, REF_SCREEN, events);
  return { shell, asked, said, platform, station, frame };
}

test('the console is used from the passage, facing its glass, which is hit through its own edges', () => {
  assert(atWall(consoleWall, player));
  assert(!atWall(consoleWall, { ...player, yaw: -Math.PI / 2 }));
  assert(!atWall(consoleWall, { ...player, z: 5 }));
  const middle = [REF_SCREEN.width / 2, REF_SCREEN.height / 2] as const;
  assert(hitsWall(consoleWall, lens, REF_SCREEN, ...middle));
  assert(!hitsWall(consoleWall, { ...lens, yaw: -Math.PI / 2 }, REF_SCREEN, ...middle));
  assert(!hitsWall(consoleWall, { ...lens, pitch: 0.8 }, REF_SCREEN, ...middle));
});

test('use, the pad and the glass open it with what the commander banked, and it holds the deck until it is left', () => {
  const middle = [VIEW.width / VIEW.ratio / 2, VIEW.height / VIEW.ratio / 2] as const;
  const ways: ((vessel: ReturnType<typeof deck>) => void)[] = [
    ({ frame }) => frame(key('E')),
    ({ frame, platform }) => {
      platform.pad = padOf([0]);
      frame();
    },
    ({ frame }) => {
      frame(pointer('down', 'touch', ...middle));
      frame(pointer('up', 'touch', ...middle));
    },
  ];
  for (const open of ways) {
    const vessel = deck();
    open(vessel);
    const { said, shell, station, platform } = vessel;
    assert(station.active);
    const [first] = said;
    assert(first?.kind === 'envoy' && first.data);
    assert.deepEqual([first.data.name, first.data.index, first.data.console], ['Night Watch', 3, { bank }]);
    assert(station.holds(shell, []));
    platform.pad = padOf([1]);
    assert(!station.holds(shell, [leave]));
    assert.equal(shell.bindings[1], true, 'the button that left it does nothing on the deck');
    assert.deepEqual(said.at(-1), { kind: 'envoy', data: null });
  }
});

test('the mouse is the deck’s again as the console shuts', () => {
  const { frame, shell, station, asked } = deck();
  shell.locked = true;
  frame(key('e'));
  assert(asked.includes('lock false'));
  asked.length = 0;
  station.holds(shell, [leave]);
  assert(asked.includes('lock true'));
});

test('another’s console, and one of a commander with no foundry, stay shut', () => {
  for (const { frame, station, said } of [deck({ own: false }), deck({ profile: { ...ship, pledge: null } })]) {
    frame(key('e'));
    assert(!station.active);
    station.leave();
    assert.deepEqual(said, []);
  }
});
