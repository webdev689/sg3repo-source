import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCRIPT, START, SWEEP } from '../../../generated/messages/ts/agreement.ts';
import { CONTROLS_X, CONTROLS_Y, LAYOUT, PROBE_FLOATS } from '../../../generated/messages/ts/layout.ts';
import { inputsBytes, readFromRoom } from '../../../shared/rooms/pageForTests.ts';
import { openRoomDoor } from '../../../shared/rooms/roomDoor.ts';
import { ROOM_WASM, RULES_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { type Controls, type Probe, RulesNotLoaded, loadRules, probeOf, rulesFrom, sameBits } from './rules.ts';

/** The value pinned under `name` in the file both languages' tests read: lines of a name, a space, then the value. */
function pinned(name: string): string {
  const pins = readFileSync(new URL('../../../crates/rules/agreed.txt', import.meta.url), 'utf8');
  const line = pins.split('\n').find((each) => each.startsWith(`${name} `));
  assert.ok(line, `${name} is pinned`);
  return line.slice(name.length + 1);
}

/** FNV-1a 64 over each number's little-endian bits, in order, as the rules' crate takes its fingerprint. */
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

test('the scripted run and the sweep through the WebAssembly move to the fingerprint the crate pinned natively', () => {
  const rules = rulesFrom(RULES_WASM);
  let probe: Probe = Float64Array.from(START);
  const run: number[] = [];
  for (const [ticks, x, y] of SCRIPT) {
    for (let tick = 0; tick < ticks; tick++) {
      probe = rules.step(probe, { x, y });
      run.push(...probe);
    }
  }
  for (const swept of SWEEP) {
    const controls = swept.slice(PROBE_FLOATS);
    const [x, y] = [controls[CONTROLS_X] ?? Number.NaN, controls[CONTROLS_Y] ?? Number.NaN];
    run.push(...rules.step(Float64Array.from(swept.slice(0, PROBE_FLOATS)), { x, y }));
  }
  assert.equal(fingerprint(run), pinned('probe.agreement'));
});

test("the room's WebAssembly steps a player through the agreement's controls as the rules' does, to the bit", () => {
  const rules = rulesFrom(RULES_WASM);
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join();
  const held: Controls[] = SCRIPT.flatMap(([ticks, x, y]) => Array<Controls>(ticks).fill({ x, y }));
  held.push(
    ...SWEEP.map((swept) => ({ x: swept[PROBE_FLOATS + CONTROLS_X] ?? 0, y: swept[PROBE_FLOATS + CONTROLS_Y] ?? 0 })),
  );
  let foreseen: Probe = probeOf(0, 0, 0, 0);
  const unlike: number[] = [];
  for (const [index, controls] of held.entries()) {
    door.input(player, inputsBytes([{ sequence: index + 1, seen: 0n, ...controls }]));
    door.tick();
    foreseen = rules.step(foreseen, controls);
    const read = readFromRoom(door.snapshotFor(player));
    const snapshot = 'snapshot' in read && read.snapshot.acknowledged === index + 1 ? read.snapshot : null;
    const own = snapshot?.bodies.find((body) => body.player === player);
    if (!own || !sameBits(probeOf(own.x, own.y, own.vx, own.vy), foreseen)) unlike.push(index + 1);
  }
  assert.deepEqual(unlike, [], 'inputs after which the room stood elsewhere');
});

test('a step leaves the probe it was handed as it was, and gives the same answer each time', () => {
  const rules = rulesFrom(RULES_WASM);
  const probe = probeOf(1.5, -0.25, 3, -4.5);
  const first = rules.step(probe, { x: -0.3, y: 0.9 });
  assert.ok(sameBits(probe, probeOf(1.5, -0.25, 3, -4.5)));
  assert.ok(sameBits(first, rules.step(probe, { x: -0.3, y: 0.9 })));
});

test('a module whose exports are not exactly the rules door is refused at load', () => {
  assert.throws(() => rulesFrom(ROOM_WASM), /exports function room_open.*lacks function rules_step/);
});

test('rules that lay their numbers out otherwise than this build are refused at load', () => {
  const moved = [...LAYOUT.slice(0, -1), 7];
  assert.throws(() => rulesFrom(RULES_WASM, moved), /lays its numbers out as 4,0,1,2,3,2,0,1,6, this build as .*7/);
});

test('two probes are the same only to the bit: a zero and a zero below it differ', () => {
  assert.ok(sameBits(probeOf(0, 1, 2, 3), probeOf(0, 1, 2, 3)));
  assert.ok(!sameBits(probeOf(0, 1, 2, 3), probeOf(-0, 1, 2, 3)));
});

test('rules that do not download are refused as not loaded, apart from rules refused at load', async (t) => {
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('not found', { status: 404 })));
  await assert.rejects(loadRules(), RulesNotLoaded);
});
