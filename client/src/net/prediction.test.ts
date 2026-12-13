import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hosted, joined } from '../../../shared/rooms/hostForTests.ts';
import { RULES_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { type Controls, NO_CONTROLS, type Probe, type Rules, probeOf, rulesFrom, sameBits } from '../rules/rules.ts';
import { Prediction, SENT_MOST, WAITING_MOST } from './prediction.ts';
import { inputsBytes, readFromRoom } from './wire.ts';

const RULES = rulesFrom(RULES_WASM);
const TICK_MS = 1000 / 60;
const RIGHT: Controls = { x: 1, y: 0 };

/** The rules, counting every step they are asked for. */
function counting(rules: Rules = RULES) {
  const counted = {
    steps: 0,
    rules: { step: (probe: Probe, controls: Controls) => (counted.steps++, rules.step(probe, controls)) },
  };
  return counted;
}

/** A script of controls: a push, a slant, a let-go and a push back, each held a while. */
const SCRIPT: Controls[] = [
  ...Array<Controls>(30).fill(RIGHT),
  ...Array<Controls>(30).fill({ x: -0.5, y: 0.75 }),
  ...Array<Controls>(30).fill(NO_CONTROLS),
  ...Array<Controls>(30).fill({ x: -1, y: -1 }),
];

test('while the room agrees, its word is the probe predicted at the input it took, to the bit, and nothing is stepped again', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const welcome = readFromRoom(page.received[0] ?? new Uint8Array());
  assert.ok(welcome?.kind === 'welcome');
  const counted = counting();
  const prediction = new Prediction(counted.rules);
  /** The probe after each input, stepped here apart from the prediction. */
  const expected: Probe[] = [];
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
  // The room's first word stands the probe where it starts, before any input.
  clock.advance(TICK_MS * 2.5);
  hear();
  let probe = prediction.probe;
  assert.ok(probe, 'the room said where the probe is');
  for (const controls of SCRIPT) {
    const inputs = prediction.next(controls, seen);
    assert.ok(inputs);
    host.message(page, inputsBytes(inputs));
    probe = RULES.step(probe, controls);
    expected.push(probe);
    clock.advance(TICK_MS);
    hear();
  }
  assert.equal(page.closed, null);
  assert.ok(agreed > 50, `the room's word was heard at most inputs: ${agreed}`);
  assert.equal(agreed, page.snapshots().filter((shot) => shot.acknowledged > 0).length, 'and agreed each time');
  assert.equal(counted.steps, SCRIPT.length, 'one step an input: none stepped again');
  assert.ok(prediction.probe && sameBits(prediction.probe, probe), 'the prediction is where the room will put it');
});

/** A prediction that has heard the probe at rest at the origin, and predicted `inputs` inputs pushing right. */
function predicted(inputs: number, rules: Rules = RULES) {
  const prediction = new Prediction(rules);
  prediction.heard(probeOf(0, 0, 0, 0), 0);
  for (let input = 0; input < inputs; input++) prediction.next(RIGHT, 0);
  return prediction;
}

test('where the room knows better, its word is taken at the input it took, and those it has not are stepped on it', () => {
  const prediction = predicted(5);
  const room = probeOf(-2, 3, 0.5, 0);
  prediction.heard(room, 2);
  const replayed = [RIGHT, RIGHT, RIGHT].reduce((probe, controls) => RULES.step(probe, controls), room);
  assert.ok(prediction.probe && sameBits(prediction.probe, replayed));
});

test('a word that is, to the bit, what was predicted at that input steps nothing again', () => {
  const counted = counting();
  const prediction = predicted(5, counted.rules);
  const atTwo = RULES.step(RULES.step(probeOf(0, 0, 0, 0), RIGHT), RIGHT);
  const before = prediction.probe;
  counted.steps = 0;
  prediction.heard(atTwo, 2);
  assert.equal(counted.steps, 0);
  assert.equal(prediction.probe, before, 'the prediction stands as it was');
});

test('a second word at the input already heard steps nothing again when it agrees', () => {
  const counted = counting();
  const prediction = predicted(5, counted.rules);
  const atTwo = RULES.step(RULES.step(probeOf(0, 0, 0, 0), RIGHT), RIGHT);
  prediction.heard(atTwo, 2);
  counted.steps = 0;
  prediction.heard(atTwo, 2);
  assert.equal(counted.steps, 0, 'the room took nothing new, and agrees as before');
  prediction.heard(probeOf(-2, 3, 0.5, 0), 2);
  assert.equal(counted.steps, 3, 'one that disagrees steps those not taken on it');
  counted.steps = 0;
  prediction.heard(probeOf(-2, 3, 0.5, 0), 2);
  assert.equal(counted.steps, 0, 'and once heard, it is agreed with');
});

test('past the most inputs kept, a tick makes no input and predicts nothing until the room takes some', () => {
  const prediction = predicted(WAITING_MOST);
  const before = prediction.probe;
  assert.equal(prediction.next(RIGHT, 0), null);
  assert.equal(prediction.probe, before);
  prediction.heard(before ?? probeOf(0, 0, 0, 0), WAITING_MOST);
  assert.ok(prediction.next(RIGHT, 0), 'once taken, the next is made');
});

test('each message carries the newest input and up to seven before it, and the room passes over those it has', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const prediction = new Prediction(RULES);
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

test('a step of the rules that throws makes no input, so the next one leaves no gap in the numbers', () => {
  let throwing = true;
  const prediction = new Prediction({
    step: (probe, controls) => {
      if (throwing) throw new WebAssembly.RuntimeError('unreachable');
      return RULES.step(probe, controls);
    },
  });
  prediction.heard(probeOf(0, 0, 0, 0), 0);
  assert.throws(() => prediction.next(RIGHT, 0), WebAssembly.RuntimeError);
  throwing = false;
  assert.deepEqual(
    prediction.next(RIGHT, 0)?.map((input) => input.sequence),
    [1],
  );
});
