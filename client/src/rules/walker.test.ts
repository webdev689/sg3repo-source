import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COURSE, SCRIPT, START, SWEEP } from '../../../generated/messages/ts/walkerAgreement.ts';
import * as testground from '../../../generated/messages/ts/walkerCourse.ts';
import {
  BODY_FLOATS,
  BODY_MODE,
  BODY_POSE,
  BODY_X,
  CONTROLS_CROUCH,
  CONTROLS_FORWARD,
  CONTROLS_JUMP,
  CONTROLS_RUN,
  CONTROLS_SIDEWAYS,
  CONTROLS_YAW,
  POSES,
  WALKER_LAYOUT,
} from '../../../generated/messages/ts/walkerLayout.ts';
import { inputsBytes, readFromRoom } from '../../../shared/rooms/pageForTests.ts';
import { openRoomDoor } from '../../../shared/rooms/roomDoor.ts';
import { ROOM_WASM, WALKER_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import {
  type Block,
  type Body,
  type Held,
  type Walker,
  WalkerNotLoaded,
  loadWalker,
  readBody,
  sameBits,
  standingAt,
  walkerFrom,
} from './walker.ts';

/** The value pinned under `name` in the file both languages' tests read: lines of a name, a space, then the value. */
function pinned(name: string): string {
  const pins = readFileSync(new URL('../../../crates/walker/agreed.txt', import.meta.url), 'utf8');
  const line = pins.split('\n').find((each) => each.startsWith(`${name} `));
  assert.ok(line, `${name} is pinned`);
  return line.slice(name.length + 1);
}

/** FNV-1a 64 over each number's little-endian bits, in order, as the walker's crate takes its fingerprint. */
function fingerprint(numbers: readonly number[]): string {
  const bytes = new DataView(new ArrayBuffer(8));
  let hash = 0xcbf2_9ce4_8422_2325n;
  for (const number of numbers) {
    bytes.setFloat64(0, number, true);
    for (let byte = 0; byte < 8; byte++)
      hash = ((hash ^ BigInt(bytes.getUint8(byte))) * 0x0100_0000_01b3n) & 0xffff_ffff_ffff_ffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

/** The held controls a row's numbers give, from `from` on, as the crate reads them: a flag over a half is held. */
function heldFrom(row: readonly number[], from: number): Held {
  const number = (index: number): number => row[from + index] ?? Number.NaN;
  return {
    forward: number(CONTROLS_FORWARD),
    sideways: number(CONTROLS_SIDEWAYS),
    yaw: number(CONTROLS_YAW),
    run: number(CONTROLS_RUN) > 0.5,
    crouch: number(CONTROLS_CROUCH) > 0.5,
    jump: number(CONTROLS_JUMP) > 0.5,
  };
}

/** A course's block from the numbers the agreement writes. */
function blockOf(row: readonly number[]): Block {
  const [minX = 0, minY = 0, maxX = 0, maxY = 0, top = 0, bottom = 0] = row;
  return { minX, minY, maxX, maxY, top, bottom };
}

const STILL: Held = { forward: 0, sideways: 0, yaw: 0, run: false, crouch: false, jump: false };
const CRATE: Block = { minX: -5, minY: -4, maxX: 5, maxY: -1, top: 1.7, bottom: 0 };

test('the scripted run and the sweep through the WebAssembly move to the fingerprint the crate pinned natively', () => {
  const walker = walkerFrom(WALKER_WASM);
  walker.setCourse(COURSE.map(blockOf));
  let body: Body = Float64Array.from(START);
  const run: number[] = [];
  for (const phase of SCRIPT) {
    const held = heldFrom(phase, 1);
    for (let tick = 0; tick < (phase[0] ?? 0); tick++) {
      body = walker.step(body, held);
      run.push(...body);
    }
  }
  for (const swept of SWEEP)
    run.push(...walker.step(Float64Array.from(swept.slice(0, BODY_FLOATS)), heldFrom(swept, BODY_FLOATS)));
  assert.equal(fingerprint(run), pinned('walker.agreement'));
});

/** Controls that walk a body from the course's start west, then north onto the chest-high block, the jump held as it
 *  nears; and the poses it shows on the way, stepped by `walker`. */
function ontoTheBlock(walker: Walker): { held: Held[]; poses: Set<string> } {
  let body = standingAt(...testground.START, testground.START_FACING);
  const [held, poses] = [[] as Held[], new Set<string>()];
  const stepped = (controls: Held) => {
    held.push(controls);
    body = walker.step(body, controls);
    poses.add(readBody(body).pose);
  };
  while (readBody(body).x > -1) stepped({ ...STILL, sideways: -1 });
  for (let tick = 0; tick < 240; tick++) stepped({ ...STILL, forward: 1, jump: readBody(body).y < -0.4 });
  return { held, poses };
}

test("the room's WebAssembly steps a player over the course through the agreement's controls as the page's walker does, to the bit", () => {
  const walker = walkerFrom(WALKER_WASM);
  walker.setCourse(testground.COURSE);
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join();
  const { held, poses } = ontoTheBlock(walker);
  assert.ok(poses.has('mantle'), `the way onto the block mantles: ${[...poses].join()}`);
  held.push(...SCRIPT.flatMap((phase) => Array<Held>(phase[0] ?? 0).fill(heldFrom(phase, 1))));
  held.push(...SWEEP.map((swept) => heldFrom(swept, BODY_FLOATS)));
  let foreseen = standingAt(...testground.START, testground.START_FACING);
  const unlike: number[] = [];
  for (const [index, controls] of held.entries()) {
    door.input(player, inputsBytes([{ sequence: index + 1, seen: 0n, ...controls }]));
    door.tick();
    foreseen = walker.step(foreseen, controls);
    const read = readFromRoom(door.snapshotFor(player));
    const snapshot = 'snapshot' in read && read.snapshot.acknowledged === index + 1 ? read.snapshot : null;
    const own = snapshot?.bodies.find((body) => body.player === player);
    if (!own || !sameBits(own.body, foreseen)) unlike.push(index + 1);
  }
  assert.deepEqual(unlike, [], 'inputs after which the room stood the body elsewhere');
});

test('a walker stepped into a crate with the jump held mantles it, its progress rising, and lands on its top', () => {
  const walker = walkerFrom(WALKER_WASM);
  walker.setCourse([CRATE]);
  let body = walker.step(standingAt(0, -0.6, 0, 0), { ...STILL, forward: 1, jump: true });
  assert.deepEqual([readBody(body).pose, readBody(body).progress], ['mantle', 0]);
  const progress: number[] = [];
  while (readBody(body).pose === 'mantle') {
    body = walker.step(body, STILL);
    progress.push(readBody(body).progress);
  }
  assert.ok(progress.slice(0, -1).every((now, index) => index === 0 || now > (progress[index - 1] ?? 1)));
  const landed = readBody(body);
  assert.deepEqual([landed.pose, landed.z, landed.progress], ['land', 1.7, 0]);
  assert.ok(landed.y < -1, `it stands on the crate, at ${String(landed.y)}`);
});

test('a walker reads back where it is, the way it faces, its speed and its pose as it walks, runs and crouches', () => {
  const walker = walkerFrom(WALKER_WASM);
  walker.setCourse([]);
  const here = standingAt(1, 2, 0, 0.5);
  assert.deepEqual(readBody(here), {
    x: 1,
    y: 2,
    z: 0,
    facing: 0.5,
    speed: 0,
    pose: 'idle',
    progress: 0,
    eye: 1.7,
    crouched: false,
  });
  const east = { ...STILL, forward: 1, yaw: Math.PI / 2 };
  const walked = readBody(walker.step(here, east));
  assert.equal(walked.pose, 'walk');
  assert.ok(walked.x > 1 && Math.abs(walked.facing - Math.PI / 2) < 1e-12);
  assert.equal(readBody(walker.step(here, { ...east, run: true })).pose, 'run');
  const crept = readBody(walker.step(here, { ...east, crouch: true }));
  assert.deepEqual([crept.pose, crept.crouched, Math.abs(crept.eye - 0.9) < 1e-12], ['crouch_walk', true, true]);
  assert.ok(crept.speed > 0 && crept.speed < walked.speed);
  assert.equal(readBody(walker.step(here, { ...STILL, jump: true })).pose, 'jump');
  assert.deepEqual(
    [...POSES],
    ['idle', 'walk', 'run', 'crouch', 'crouch_walk', 'jump', 'fall', 'land', 'mantle', 'vault'],
  );
});

test('a step leaves the body it was handed as it was, and gives the same answer each time', () => {
  const walker = walkerFrom(WALKER_WASM);
  const body = standingAt(1.5, -0.25, 0, 0.3);
  const first = walker.step(body, { ...STILL, forward: 0.9, sideways: -0.3, run: true });
  assert.deepEqual(body, standingAt(1.5, -0.25, 0, 0.3));
  assert.deepEqual(first, walker.step(body, { ...STILL, forward: 0.9, sideways: -0.3, run: true }));
});

test('a course with a block turned inside out or not a number is refused, and the course before kept', () => {
  const walker = walkerFrom(WALKER_WASM);
  walker.setCourse([CRATE]);
  assert.throws(() => walker.setCourse([CRATE, { ...CRATE, minX: 6 }]), /refused the course, answering 2/);
  assert.throws(() => walker.setCourse([{ ...CRATE, top: Number.NaN }]), /refused the course, answering 2/);
  const body = walker.step(standingAt(0, -0.6, 0, 0), { ...STILL, forward: 1, jump: true });
  assert.equal(readBody(body).pose, 'mantle', 'the crate is kept');
});

test('a body that is no body is refused, not stepped or filled', () => {
  const walker = walkerFrom(WALKER_WASM);
  const broken = standingAt(0, 0, 0, 0);
  broken[BODY_MODE] = 7;
  assert.throws(() => walker.step(broken, STILL), /refused a step, answering 2/);
  assert.throws(() => walker.step(standingAt(Number.NaN, 0, 0, 0), STILL), /refused a step, answering 2/);
  assert.throws(() => walker.fill(broken), /refused to fill a body, answering 2/);
});

test('a body with nothing of what it reads as is filled as a step writes it, and left as it was', () => {
  const walker = walkerFrom(WALKER_WASM);
  walker.setCourse([CRATE]);
  let stepped = standingAt(0, -0.6, 0, 0);
  for (let tick = 0; tick < 10; tick++) stepped = walker.step(stepped, { ...STILL, forward: 1, jump: true });
  assert.equal(readBody(stepped).pose, 'mantle');
  const bare = stepped.map((number, index) => (index < BODY_POSE ? number : 0));
  const filled = walker.fill(bare);
  assert.deepEqual([...filled], [...stepped]);
  assert.ok(
    bare.slice(BODY_POSE).every((number) => number === 0),
    'the body handed in is left as it was',
  );
});

test('two bodies are the same to the bit in their state alone: a zero below zero differs, what they read as does not', () => {
  const body = standingAt(0, 1, 0, 0);
  assert.ok(sameBits(body, standingAt(0, 1, 0, 0)));
  assert.ok(!sameBits(body, standingAt(-0, 1, 0, 0)));
  assert.ok(
    sameBits(
      body,
      body.map((number, index) => (index < BODY_POSE ? number : 9)),
    ),
  );
  const moved = Float64Array.from(body);
  moved[BODY_X] = Number.MIN_VALUE;
  assert.ok(!sameBits(body, moved));
});

test('a module whose exports are not exactly the walker door is refused at load', () => {
  assert.throws(() => walkerFrom(ROOM_WASM), /exports function room_.*lacks function walker_step/);
});

test('a walker that lays its numbers out otherwise than this build is refused at load', () => {
  const moved = [...WALKER_LAYOUT.slice(0, -1), 7];
  assert.throws(() => walkerFrom(WALKER_WASM, moved), /lays its numbers out as 0,1,2,.*29, this build as .*7/);
});

test('a walker that does not download is refused as not loaded, apart from one refused at load', async (t) => {
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('not found', { status: 404 })));
  await assert.rejects(loadWalker(), WalkerNotLoaded);
});
