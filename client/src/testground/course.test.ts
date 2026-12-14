import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { IDLE, armed, combatFrom } from '../rules/combat.ts';
import { type Block, readBody, standingAt } from '../rules/walker.ts';
import { COURSE } from './course.ts';

const walker = combatFrom(
  new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/combat.wasm', import.meta.url))),
);
walker.setCourse(COURSE);

/** The course's block whose footprint holds the line x = `x` north of the start. */
const blockAt = (x: number): Block => {
  const found = COURSE.find((block) => block.minX < x && x < block.maxX && block.top > 0.8);
  assert.ok(found, `a block at x ${x}`);
  return found;
};

/** Walks north along x = `x` from the field for three seconds, the jump held from `jumpFrom` metres short of the first
 *  block on the way (never, if null): the poses shown, in turn, the highest the feet came, and where they ended. */
function walkNorth(x: number, jumpFrom: number | null) {
  let body = armed(standingAt(x, 1.5, 0, 0));
  const poses: string[] = [];
  let highest = 0;
  for (let tick = 0; tick < 180; tick++) {
    const near = jumpFrom !== null && readBody(body).y < -1 + jumpFrom;
    body = walker.step(body, { forward: 1, sideways: 0, yaw: 0, run: false, crouch: false, jump: near, arms: IDLE });
    const read = readBody(body);
    if (poses.at(-1) !== read.pose) poses.push(read.pose);
    highest = Math.max(highest, read.z);
  }
  return { poses, highest, end: readBody(body) };
}

test('the steps are walked up one after another, with no jump', () => {
  const { poses, highest } = walkNorth(-10.5, null);
  assert.equal(highest, 0.75);
  assert.ok(!poses.includes('jump') && !poses.includes('mantle'), poses.join());
});

test('the waist-high wall is vaulted, and the walk goes on past it', () => {
  const wall = blockAt(-5.5);
  const { poses, end } = walkNorth(-5.5, 0.6);
  assert.ok(poses.includes('vault') && !poses.includes('mantle'), poses.join());
  assert.ok(end.y < wall.minY, `ended at ${end.y}`);
});

test('the chest-high block and each crate are mantled onto', () => {
  for (const x of [-1, 6.5, 8.5, 10.5, 12.5]) {
    const { poses, highest } = walkNorth(x, 0.6);
    assert.ok(poses.includes('mantle') && !poses.includes('vault'), `${x}: ${poses.join()}`);
    assert.ok(highest >= blockAt(x).top, `${x}: rose to ${highest}`);
  }
});

test('the high block is out of reach: the figure jumps at it and stays below', () => {
  const high = blockAt(3);
  const { poses, highest, end } = walkNorth(3, 0.6);
  assert.ok(poses.includes('jump') && !poses.includes('mantle') && !poses.includes('vault'), poses.join());
  assert.ok(highest < high.top - 1.5 && end.y > high.maxY, `rose to ${highest}, ended at ${end.y}`);
});
