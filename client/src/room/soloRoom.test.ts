import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { helloBytes, inputsBytes, readFromRoom } from '../../../shared/rooms/pageForTests.ts';
import { isClose } from '../../../shared/rooms/portSocket.ts';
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

test('a room played alone speaks over a port as a room online does, and lets the player go when they leave', async (t) => {
  const { port1: game, port2: room } = new MessageChannel();
  t.after(() => game.close());
  const clock = new HandClock();
  hostAlone(ROOM_WASM, asRoomPort(room), clock, () => assert.fail('the room failed'));
  game.postMessage(helloBytes('').slice().buffer);
  assert.deepEqual(readFromRoom(bytes(await next(game))), {
    welcome: { protocol: PROTOCOL, player: 1, tickHz: 60, snapshotEvery: 2 },
  });
  game.postMessage(inputsBytes([{ sequence: 1, seen: 0n, sideways: 1 }]).slice().buffer);
  const snapshot = next(game);
  // The input crosses the port before the room's clock moves on.
  await new Promise((resolve) => setImmediate(resolve));
  clock.advance(17);
  clock.advance(17);
  const read = readFromRoom(bytes(await snapshot));
  assert.ok('snapshot' in read);
  assert.deepEqual([read.snapshot.tick, read.snapshot.acknowledged], [2n, 1]);
  game.postMessage(CLOSES.left);
  await new Promise((resolve) => room.once('close', resolve));
  assert.equal(clock.waiting, 0, 'the room stopped ticking');
});

test('a room alone that cannot read the game closes the port, saying why', async (t) => {
  const { port1: game, port2: room } = new MessageChannel();
  t.after(() => game.close());
  hostAlone(ROOM_WASM, asRoomPort(room), new HandClock(), () => assert.fail('the room failed'));
  game.postMessage('hello');
  const frame = await next(game);
  assert.ok(isClose(frame));
  assert.deepEqual(frame, CLOSES.notAMessage);
});

test('a player alone who sends nothing for minutes keeps their room, as no place is shared', async (t) => {
  const { port1: game, port2: room } = new MessageChannel();
  t.after(() => game.close());
  const clock = new HandClock();
  hostAlone(ROOM_WASM, asRoomPort(room), clock, () => assert.fail('the room failed'));
  const frames: unknown[] = [];
  game.on('message', (frame: unknown) => frames.push(frame));
  game.postMessage(helloBytes('').slice().buffer);
  while (frames.length === 0) await new Promise((resolve) => setImmediate(resolve));
  for (let second = 0; second < 180; second++) clock.advance(1000);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(frames.filter(isClose), [], 'never let go');
  assert.ok(frames.length > 1, 'and its snapshots still come');
});
