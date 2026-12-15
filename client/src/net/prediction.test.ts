import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hosted, joined } from '../../../shared/rooms/hostForTests.ts';
import { COURSE, START, START_FACING } from '../../../generated/messages/ts/walkerCourse.ts';
import { BODY_FLOATS, BODY_POSE } from '../../../generated/messages/ts/walkerLayout.ts';
import { COMBAT_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { type Combat, type Fighter as Body, type Held, IDLE, armed, combatFrom, sameBits } from '../rules/combat.ts';
import { standingAt } from '../rules/walker.ts';
import { Prediction, SENT_MOST, WAITING_MOST } from './prediction.ts';
import { inputsBytes, readFromRoom } from './wire.ts';

const WALKER = combatFrom(COMBAT_WASM);
WALKER.setCourse(COURSE);
const TICK_MS = 1000 / 60;
const STILL: Held = { forward: 0, sideways: 0, yaw: 0, run: false, crouch: false, jump: false, arms: IDLE };
/** Sideways to the right while looking north: east, along the field, clear of the course. */
const RIGHT: Held = { ...STILL, sideways: 1 };
/** Where a body starts. */
const atStart = (): Body => armed(standingAt(...START, START_FACING));

/** Combat, counting every step it is asked for. */
function counting(walker: Pick<Combat, 'step'> = WALKER) {
  const counted = {
    steps: 0,
    walker: { step: (body: Body, held: Held) => (counted.steps++, walker.step(body, held)) },
  };
  return counted;
}

/** A script of controls: a push, a slanting run, a let-go, a jump and a crouched push back, each held a while. */
const SCRIPT: Held[] = [
  ...Array<Held>(30).fill(RIGHT),
  ...Array<Held>(30).fill({ ...STILL, forward: -0.5, sideways: 0.75, yaw: 0.4, run: true }),
  ...Array<Held>(30).fill(STILL),
  ...Array<Held>(30).fill({ ...STILL, sideways: -1, jump: true }),
  ...Array<Held>(30).fill({ ...STILL, forward: -1, sideways: -1, crouch: true }),
];

test('while the room agrees, its word is the body predicted at the input it took, to the bit, and nothing is stepped again', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const welcome = readFromRoom(page.received[0] ?? new Uint8Array());
  assert.ok(welcome?.kind === 'welcome');
  const counted = counting();
  const prediction = new Prediction(counted.walker);
  /** The body after each input, stepped here apart from the prediction. */
  const expected: Body[] = [];
  let [heard, seen, agreed] = [0, 0, 0];
  const hear = () => {
    for (const bytes of page.received.slice(heard)) {
      const snapshot = readFromRoom(bytes);
      if (snapshot?.kind !== 'snapshot') continue;
      const own = snapshot.bodies.get(welcome.player);
      assert.ok(own);
      const predicted = expected[snapshot.acknowledged - 1];
      if (predicted) agreed += Number(sameBits(own, predicted));
      prediction.heard(own, snapshot.acknowledged);
      seen = snapshot.tick;
    }
    heard = page.received.length;
  };
  // The room's first word stands the body where it starts, before any input.
  clock.advance(TICK_MS * 2.5);
  hear();
  let body = prediction.body;
  assert.ok(body, 'the room said where the body is');
  for (const controls of SCRIPT) {
    const inputs = prediction.next(controls, seen);
    assert.ok(inputs);
    host.message(page, inputsBytes(inputs));
    body = WALKER.step(body, controls);
    expected.push(body);
    clock.advance(TICK_MS);
    hear();
  }
  assert.equal(page.closed, null);
  assert.ok(agreed > 50, `the room's word was heard at most inputs: ${agreed}`);
  assert.equal(agreed, page.snapshots().filter((shot) => shot.acknowledged > 0).length, 'and agreed each time');
  assert.equal(counted.steps, SCRIPT.length, 'one step an input: none stepped again');
  assert.ok(prediction.body && sameBits(prediction.body, body), 'the prediction is where the room will put it');
});

/** A prediction that has heard the body standing at the start, and predicted `inputs` inputs pushing right. */
function predicted(inputs: number, walker: Pick<Combat, 'step'> = WALKER) {
  const prediction = new Prediction(walker);
  prediction.heard(atStart(), 0);
  for (let input = 0; input < inputs; input++) prediction.next(RIGHT, 0);
  return prediction;
}

/** A body the room stood elsewhere than predicted. */
const elsewhere = (): Body => armed(standingAt(-2, 3, 0, 1.5));

test('where the room knows better, its word is taken at the input it took, and those it has not are stepped on it', () => {
  const prediction = predicted(5);
  const room = elsewhere();
  prediction.heard(room, 2);
  const replayed = [RIGHT, RIGHT, RIGHT].reduce((body, controls) => WALKER.step(body, controls), room);
  assert.ok(prediction.body && sameBits(prediction.body, replayed));
});

test('a word that is, to the bit, what was predicted at that input steps nothing again', () => {
  const counted = counting();
  const prediction = predicted(5, counted.walker);
  const atTwo = WALKER.step(WALKER.step(atStart(), RIGHT), RIGHT);
  const before = prediction.body;
  counted.steps = 0;
  prediction.heard(atTwo, 2);
  assert.equal(counted.steps, 0);
  assert.equal(prediction.body, before, 'the prediction stands as it was');
});

test("a word agrees by the body's state alone, whatever it reads as: the room sends none of that", () => {
  const counted = counting();
  const prediction = predicted(5, counted.walker);
  const atTwo = WALKER.step(WALKER.step(atStart(), RIGHT), RIGHT);
  counted.steps = 0;
  prediction.heard(
    atTwo.map((number, index) => (index >= BODY_POSE && index < BODY_FLOATS ? 0 : number)),
    2,
  );
  assert.equal(counted.steps, 0);
});

test('a second word at the input already heard steps nothing again when it agrees', () => {
  const counted = counting();
  const prediction = predicted(5, counted.walker);
  const atTwo = WALKER.step(WALKER.step(atStart(), RIGHT), RIGHT);
  prediction.heard(atTwo, 2);
  counted.steps = 0;
  prediction.heard(atTwo, 2);
  assert.equal(counted.steps, 0, 'the room took nothing new, and agrees as before');
  prediction.heard(elsewhere(), 2);
  assert.equal(counted.steps, 3, 'one that disagrees steps those not taken on it');
  counted.steps = 0;
  prediction.heard(elsewhere(), 2);
  assert.equal(counted.steps, 0, 'and once heard, it is agreed with');
});

test('past the most inputs kept, a tick makes no input and predicts nothing until the room takes some', () => {
  const prediction = predicted(WAITING_MOST);
  const before = prediction.body;
  assert.equal(prediction.next(RIGHT, 0), null);
  assert.equal(prediction.body, before);
  prediction.heard(before ?? atStart(), WAITING_MOST);
  assert.ok(prediction.next(RIGHT, 0), 'once taken, the next is made');
});

test('each message carries the newest input and up to seven before it, and the room passes over those it has', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const prediction = new Prediction(WALKER);
  const sizes: number[] = [];
  for (let input = 1; input <= 12; input++) {
    const inputs = prediction.next(RIGHT, 0);
    assert.ok(inputs);
    sizes.push(inputs.length);
    assert.deepEqual(
      inputs.map((each) => each.sequence),
      Array.from({ length: Math.min(input, SENT_MOST) }, (_each, index) => input - inputs.length + 1 + index),
    );
    // The fifth message is lost on the way: the sixth carries its input.
    if (input !== 5) host.message(page, inputsBytes(inputs));
  }
  assert.deepEqual(sizes, [1, 2, 3, 4, 5, 6, 7, 8, 8, 8, 8, 8]);
  for (let tick = 0; tick < 8; tick++) clock.advance(TICK_MS);
  assert.equal(page.closed, null, 'nothing out of order');
  assert.equal(page.snapshots().at(-1)?.acknowledged, 12, 'every input taken once');
});

test('a step of the walker that throws makes no input, so the next one leaves no gap in the numbers', () => {
  let throwing = true;
  const prediction = new Prediction({
    step: (body, controls) => {
      if (throwing) throw new WebAssembly.RuntimeError('unreachable');
      return WALKER.step(body, controls);
    },
  });
  prediction.heard(atStart(), 0);
  assert.throws(() => prediction.next(RIGHT, 0), WebAssembly.RuntimeError);
  throwing = false;
  assert.deepEqual(
    prediction.next(RIGHT, 0)?.map((input) => input.sequence),
    [1],
  );
});
