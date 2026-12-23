import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Glide } from './glide.ts';

/** How fast the walker of these tests walks, metres a millisecond. */
const PACE = 0.00334;
const FRAME_MS = 1000 / 60;

/** Draws `seconds` of one walking east who says where they are every `sayEvery` milliseconds, each word reaching the
 *  page after `delay` of it, the page seeing only the newest the room had at its last tick, ten a second. Gives how far
 *  they were drawn moving each frame, once the clock has settled. */
function steps(sayEvery: number, delay: (word: number) => number, seconds = 12): number[] {
  const glide = new Glide();
  const drawn: number[] = [];
  for (let now = 1000; now < seconds * 1000; now += FRAME_MS) {
    const tick = Math.floor(now / 100) * 100;
    let word = Math.floor(tick / sayEvery);
    while (word * sayEvery + delay(word) > tick) word -= 1;
    const when = word * sayEvery;
    drawn.push(glide.follow({ when, x: when * PACE, z: 0, yaw: 0, walking: true }, FRAME_MS).x);
  }
  return drawn
    .slice(1)
    .map((place, frame) => place - drawn[frame]!)
    .slice(180);
}

/** Every step within `share` of the walker's own pace. */
function smooth(moved: readonly number[], share: number): void {
  const own = PACE * FRAME_MS;
  const [least, most] = [Math.min(...moved) / own, Math.max(...moved) / own];
  assert.ok(least > 1 - share && most < 1 + share, `drawn at ${least.toFixed(2)} to ${most.toFixed(2)} of the pace`);
}

test('one who says where they are in step with the room, or a little out of it, walks on at their own pace', () => {
  for (const sayEvery of [100, 105, 116.7])
    smooth(
      steps(sayEvery, () => 30),
      0.25,
    );
});

test('words that come early and late still draw a steady walk, never backward', () => {
  smooth(
    steps(105, (word) => 20 + ((word * 37) % 60)),
    0.35,
  );
});

test('one seen again after a pause is drawn where they are, not walking there', () => {
  const glide = new Glide();
  const word = (when: number, x: number) => ({ when, x, z: 0, yaw: 0, walking: false });
  glide.follow(word(0, 0), 0);
  assert.equal(glide.follow(word(60_000, 40), 60_000).x, 40);
});

test('one whose words stop stands where the last put them', () => {
  const glide = new Glide();
  let x = 0;
  for (let frame = 0; frame < 600; frame += 1) {
    const when = Math.min(2000, Math.floor((frame * FRAME_MS) / 100) * 100);
    x = glide.follow({ when, x: when * PACE, z: 0, yaw: 0, walking: when < 2000 }, FRAME_MS).x;
  }
  assert.equal(x, 2000 * PACE);
});

test('legs move while the body does, and stand with it, also when the link is lost mid-walk', () => {
  for (const lost of [false, true]) {
    const glide = new Glide();
    const drawn: { x: number; walking: boolean }[] = [];
    for (let now = 0; now < 8000; now += FRAME_MS) {
      const when = Math.min(lost ? 4050 : Infinity, Math.floor(now / 105) * 105);
      const walked = Math.min(when, 4000);
      drawn.push(glide.follow({ when, x: walked * PACE, z: 0, yaw: 0, walking: lost || when < 4000 }, FRAME_MS));
    }
    const odd = drawn.slice(1).filter(({ x, walking }, frame) => walking !== x > drawn[frame]!.x).length;
    assert.ok(odd <= (lost ? 26 : 2), `${odd} frames out of step, link lost: ${lost}`);
    assert.equal(drawn.at(-1)?.walking, false);
  }
});
