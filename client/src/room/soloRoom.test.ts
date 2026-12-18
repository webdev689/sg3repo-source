import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { pageRun } from '../../../shared/rooms/missionForTests.ts';
import { helloBytes, inputsBytes, readFromRoom } from '../../../shared/rooms/pageForTests.ts';
import { isClose, isKept } from '../../../shared/rooms/portSocket.ts';
import { ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { type RoomPort, hostAlone } from './soloRoom.ts';

/** Node's port as the room uses a browser's. */
const asRoomPort = (port: MessagePort): RoomPort => ({
  postMessage: (frame, transfer) => port.postMessage(frame, transfer),
  close: () => port.close(),
  addEventListener: (_type, listener) => port.on('message', (data: unknown) => listener({ data })),
  start: () => port.start(),
});

/** The next frame the room sends the game. */
const next = (port: MessagePort) =>
  new Promise<unknown>((resolve) => port.once('message', (frame: unknown) => resolve(frame)));

const bytes = (frame: unknown) => new Uint8Array(frame as ArrayBuffer);

/** A file a run resumes at the breach. */
const AT_THE_BREACH = '{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}';

test('a room played alone speaks over a port as a room online does, and lets the player go when they leave', async (t) => {
  const { port1: game, port2: room } = new MessageChannel();
  t.after(() => game.close());
  const clock = new HandClock();
  hostAlone(ROOM_WASM, asRoomPort(room), clock, () => assert.fail('the room failed'), AT_THE_BREACH);
  game.postMessage(helloBytes('').slice().buffer);
  const welcome = readFromRoom(bytes(await next(game)));
  assert.ok('welcome' in welcome);
  const { seed } = welcome.welcome;
  assert.deepEqual(welcome.welcome, { protocol: PROTOCOL, player: 1, tickHz: 60, saved: AT_THE_BREACH, seed });
  const fingerprint = pageRun(AT_THE_BREACH, {}, seed).tick({ x: 1 });
  game.postMessage(inputsBytes([{ sequence: 1, fingerprint, x: 1 }]).slice().buffer);
  const answer = next(game);
  // The input crosses the port before the room's clock moves on.
  await new Promise((resolve) => setImmediate(resolve));
  clock.advance(17);
  clock.advance(17);
  assert.deepEqual(readFromRoom(bytes(await answer)), { stepped: { sequence: 1, fingerprint } });
  game.postMessage(CLOSES.left);
  await new Promise((resolve) => room.once('close', resolve));
  assert.equal(clock.waiting, 0, 'the room stopped ticking');
});

test('a room alone that cannot read the game closes the port, saying why', async (t) => {
  const { port1: game, port2: room } = new MessageChannel();
  t.after(() => game.close());
  hostAlone(ROOM_WASM, asRoomPort(room), new HandClock(), () => assert.fail('the room failed'), null);
  game.postMessage('hello');
  const frame = await next(game);
  assert.ok(isClose(frame));
  assert.deepEqual(frame, CLOSES.notAMessage);
});

test('a player alone who sends nothing for minutes keeps their room, as no place is shared', async (t) => {
  const { port1: game, port2: room } = new MessageChannel();
  t.after(() => game.close());
  const clock = new HandClock();
  hostAlone(ROOM_WASM, asRoomPort(room), clock, () => assert.fail('the room failed'), null);
  const frames: unknown[] = [];
  game.on('message', (frame: unknown) => frames.push(frame));
  game.postMessage(helloBytes('').slice().buffer);
  while (frames.length === 0) await new Promise((resolve) => setImmediate(resolve));
  for (let second = 0; second < 180; second++) clock.advance(1000);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(frames.filter(isClose), [], 'never let go');
  assert.ok(frames.length > 1, 'and its answers still come');
});

test("each file a run alone saves goes back over the port for the game's thread to keep", async (t) => {
  const { port1: game, port2: room } = new MessageChannel();
  t.after(() => game.close());
  const clock = new HandClock();
  hostAlone(ROOM_WASM, asRoomPort(room), clock, () => assert.fail('the room failed'), null);
  const frames: unknown[] = [];
  game.on('message', (frame: unknown) => frames.push(frame));
  game.postMessage(helloBytes('').slice().buffer);
  while (frames.length === 0) await new Promise((resolve) => setImmediate(resolve));
  const welcome = readFromRoom(bytes(frames[0]));
  assert.ok('welcome' in welcome);
  const run = pageRun(null, {}, welcome.welcome.seed);
  // The title, the crossing played out, and the account form's alias, which saves the file.
  for (let sequence = 1; sequence <= 200; sequence++) {
    const acts = sequence === 1 ? '["begin"]' : '[{"account":"Kestrel"}]';
    const fingerprint = run.tick({ acts: JSON.parse(acts) as unknown });
    game.postMessage(inputsBytes([{ sequence, fingerprint, acts }]).slice().buffer);
    await new Promise((resolve) => setImmediate(resolve));
    clock.advance(17);
  }
  await new Promise((resolve) => setTimeout(resolve, 50));
  const kept = frames.filter(isKept);
  assert.equal(kept.length, 1);
  assert.match(kept[0]?.kept ?? '', /"alias":"Kestrel"/);
  assert.deepEqual(frames.filter(isClose), []);
});

test('a file a run alone saves as the room lets the player go is kept before the port closes', async (t) => {
  for (const parts of [false, true]) {
    const { port1: game, port2: room } = new MessageChannel();
    t.after(() => game.close());
    const clock = new HandClock();
    hostAlone(ROOM_WASM, asRoomPort(room), clock, () => assert.fail('the room failed'), null);
    const frames: unknown[] = [];
    game.on('message', (frame: unknown) => frames.push(frame));
    game.postMessage(helloBytes('').slice().buffer);
    while (frames.length === 0) await new Promise((resolve) => setImmediate(resolve));
    const welcome = readFromRoom(bytes(frames[0]));
    assert.ok('welcome' in welcome);
    const run = pageRun(null, {}, welcome.welcome.seed);
    // The crossing played out, then the account form's alias, which saves the file, on a tick the page's run comes
    // out of otherwise than the room's, if it `parts`.
    const saves = 190;
    for (let sequence = 1; sequence <= 200; sequence++) {
      const acts = sequence === 1 ? '["begin"]' : sequence === saves ? '[{"account":"Kestrel"}]' : '[]';
      const stepped = run.tick({ acts: JSON.parse(acts) as unknown });
      const fingerprint = parts && sequence === saves ? stepped ^ 1n : stepped;
      game.postMessage(inputsBytes([{ sequence, fingerprint, acts }]).slice().buffer);
      await new Promise((resolve) => setImmediate(resolve));
      clock.advance(17);
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    const ends = frames.filter((frame) => isKept(frame) || isClose(frame));
    assert.equal(ends.length, parts ? 2 : 1, `parts: ${parts}`);
    assert.match((ends[0] as { kept?: string }).kept ?? '', /"alias":"Kestrel"/, `parts: ${parts}`);
    if (parts) assert.deepEqual(ends[1], CLOSES.disagreed);
  }
});
