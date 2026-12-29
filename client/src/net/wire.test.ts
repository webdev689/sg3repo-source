import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ByteBuffer } from 'flatbuffers';
import { Flags, Inputs, ToRoom, ToRoomBody } from '../../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { readHello } from '../../../shared/rooms/hello.ts';
import { ANSWER, openRoomDoor } from '../../../shared/rooms/roomDoor.ts';
import { MISSION_WASM, ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import type { MissionAct, MissionCommand, MissionInput } from '../rules/input.ts';
import { type MissionState, missionFrom } from '../rules/mission.ts';
import { type Sent, helloBytes, inputsBytes, readFromRoom } from './wire.ts';

test('a hello carries the protocol, the ticket and each setting, as the room reads them', () => {
  const settings = [false, true].flatMap((assist) =>
    [false, true].flatMap((story) => [false, true].map((steady) => ({ assist, story, steady }))),
  );
  const read = settings.map((options) => readHello(helloBytes('a-ticket', options)));
  assert.deepEqual(
    read.map((hello) => hello?.options),
    [0, 4, 2, 6, 1, 5, 3, 7],
  );
  assert.ok(read.every((hello) => hello?.protocol === PROTOCOL && hello.ticket === 'a-ticket'));
});

/** The inputs of a message, as the room's flatc code reads them. */
function readInputs(bytes: Uint8Array): Inputs {
  const message = ToRoom.getRootAsToRoom(new ByteBuffer(bytes));
  assert.equal(message.bodyType(), ToRoomBody.Inputs);
  return message.body(new Inputs()) as Inputs;
}

test('inputs cross as the run read them: each number to the bit, a zero without its sign, and acts as their JSON', () => {
  const sent: Sent[] = [
    { sequence: 7, fingerprint: 2n ** 64n - 1n, input: { x: -0, z: 0.1 + 0.2, turn: -1, sprint: true, fire: true } },
    {
      sequence: 8,
      fingerprint: 3n,
      input: { tilt: 5e-324, orbitals: true, aim: true, interact: true, look: [-0, -Math.PI], acts: [] },
    },
    { sequence: 9, fingerprint: 0n, input: { acts: ['begin', { account: 'Kestrel' }] } },
  ];
  const read = readInputs(inputsBytes(sent));
  const inputs = Array.from({ length: read.inputsLength() }, (_unused, index) => read.inputs(index));
  const held = inputs.map((input) => input?.held());
  assert.deepEqual(
    inputs.map((input) => [input?.sequence(), input?.fingerprint()]),
    sent.map(({ sequence, fingerprint }) => [sequence, fingerprint]),
  );
  const numbers = held.map((each) => [each?.x(), each?.z(), each?.turn(), each?.tilt(), each?.yaw(), each?.pitch()]);
  assert.deepEqual(numbers, [
    [0, 0.1 + 0.2, -1, 0, 0, 0],
    [0, 0, 0, 5e-324, 0, -Math.PI],
    [0, 0, 0, 0, 0, 0],
  ]);
  assert.ok(Object.is(numbers[0]?.[0], 0) && Object.is(numbers[1]?.[4], 0), 'a zero below zero crosses as zero');
  assert.deepEqual(
    held.map((each) => each?.flags()),
    [Flags.Sprint | Flags.Fire, Flags.Aim | Flags.Look | Flags.Interact | Flags.Orbitals, 0],
  );
  assert.equal(read.actsLength(), 1, 'none for an input without acts');
  assert.deepEqual([read.acts(0)?.sequence(), read.acts(0)?.json()], [9, '["begin",{"account":"Kestrel"}]']);
});

test("the room's welcome and answers are read whole, and bytes that are no message are none", () => {
  const saved = '{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}';
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join(1, saved);
  const welcome = readFromRoom(door.welcome(player));
  assert.ok(welcome?.kind === 'welcome');
  assert.deepEqual(welcome, { kind: 'welcome', protocol: PROTOCOL, player, tickHz: 60, saved, seed: welcome.seed });
  assert.equal((readFromRoom(door.welcome(door.join(0, null))) as typeof welcome).saved, null);
  door.input(player, inputsBytes([{ sequence: 1, fingerprint: 0n, input: {} }]));
  door.tick();
  const answer = readFromRoom(door.steppedFor(player));
  assert.ok(answer?.kind === 'stepped' && answer.sequence === 1 && typeof answer.fingerprint === 'bigint');
  for (const none of [
    new Uint8Array(),
    new Uint8Array(16),
    helloBytes('', { assist: false, story: false, steady: false }),
  ])
    assert.equal(readFromRoom(none), null);
});

const COMMANDS: MissionCommand[] = [
  'skip',
  'frag',
  'ordnance',
  'use',
  'reload',
  'switch',
  'primary',
  'secondary',
  'jump',
  'crouch',
  'selectGatling',
  'selectSupply',
  'selectStrike',
  'cancelOrbital',
  'selectBoost',
];

/** The acts a pilot takes in tick `tick` where the run stands at `step`: through the title and the forms, a reel's
 *  skip now and then, a command a second in play, and the settings changed once. */
function actsAt(step: MissionState['step'], tick: number): MissionAct[] {
  if (step === 'title') return ['begin'];
  if (step === 'account') return [{ account: 'Kestrel' }];
  if (step === 'create') return [{ look: { face: 1, skin: 2, hair: 3, beard: 1, color: 2, headset: 1, outfit: 0 } }];
  if (step === 'history') return [{ pledge: { origin: 2, path: 3, foundry: 0 } }];
  if (tick === 450) return [{ options: { assist: false, story: true, steady: false } }];
  if (tick % 30 === 0) return ['skip'];
  return tick % 60 === 1 ? [COMMANDS[Math.floor(tick / 60) % COMMANDS.length] ?? 'use'] : [];
}

/** What a pilot holds in tick `tick`: a walk that weaves by numbers no decimal writes short, a zero below zero, the
 *  aim raised and fire held in turn, and a look that wanders, given two ticks in three. */
function piloted(step: MissionState['step'], tick: number): MissionInput {
  return {
    x: Math.sin(tick * 0.37),
    z: 1 - (tick % 7) / 3,
    turn: Math.cos(tick / Math.E) / 3,
    tilt: -0,
    sprint: tick % 240 < 60,
    aim: tick % 120 < 60,
    fire: tick % 90 < 20,
    ...(tick % 3 === 0 ? {} : { look: [tick / Math.PI / 30, Math.sin(tick / 40) / 4] as const }),
    acts: actsAt(step, tick),
  };
}

test("the page's run and the room's run come out alike over the same inputs, sent as the link sends them", () => {
  const mission = missionFrom(MISSION_WASM);
  const door = openRoomDoor(ROOM_WASM, 23);
  const options = { assist: true, story: false, steady: true };
  const player = door.join(5, null);
  const welcome = readFromRoom(door.welcome(player));
  assert.ok(welcome?.kind === 'welcome');
  mission.make(welcome.saved, options, welcome.seed);
  const [prints, sent, steps] = [[mission.fingerprint()], [] as Sent[], new Set<string>()];
  let answered = 0;
  for (let tick = 0; tick < 1200; tick++) {
    const input = piloted(mission.state()?.step ?? 'title', tick);
    mission.tick(input);
    mission.events();
    steps.add(mission.state()?.step ?? 'none');
    prints.push(mission.fingerprint());
    sent.push({ sequence: tick + 1, fingerprint: mission.fingerprint(), input });
    assert.equal(door.input(player, inputsBytes(sent.slice(-8))), ANSWER.taken);
    if (!door.tick()) continue;
    const answer = readFromRoom(door.steppedFor(player));
    assert.ok(answer?.kind === 'stepped');
    assert.equal(answer.fingerprint, prints[answer.sequence], `tick ${tick}, input ${answer.sequence}`);
    answered += 1;
  }
  assert.equal(door.disagreed(player), false);
  assert.equal(answered, 600);
  assert.equal(mission.state()?.options.story, true, 'the settings changed by an act');
  for (const step of ['crossing', 'account', 'survey', 'descent', 'wake', 'eyes', 'radio', 'search'])
    assert.ok(steps.has(step), [...steps].join());
  assert.equal(steps.has('create') || steps.has('history'), false);
  assert.equal(mission.profile()?.starter, '');
  assert.match(door.kept(player) ?? '', /"alias":"Kestrel"/, "the room's run saved as the page's did");
});
