import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as agreement from '../../../generated/messages/ts/combatAgreement.ts';
import {
  ARMS_HAND,
  ARMS_LANDED,
  BLADE_DRAW_TICKS,
  COMBAT_LAYOUT,
  FIGHTER_ARMS,
  LANDS_TICKS,
  RAISE_TICKS,
  RIFLE_DRAW_TICKS,
  RELOAD_TICKS,
} from '../../../generated/messages/ts/combatLayout.ts';
import { COURSE, SCRIPT, START, SWEEP } from '../../../generated/messages/ts/walkerAgreement.ts';
import * as testground from '../../../generated/messages/ts/walkerCourse.ts';
import { BODY_FLOATS, BODY_MODE, BODY_POSE, BODY_X, POSES } from '../../../generated/messages/ts/walkerLayout.ts';
import { COMBAT_WASM, ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { heldFrom } from './agreedForTests.ts';
import {
  type ArmsHeld,
  type Combat,
  CombatNotLoaded,
  type Fighter,
  type Held,
  IDLE,
  armed,
  combatFrom,
  loadCombat,
  readArms,
  sameBits,
} from './combat.ts';
import { type Block, readBody, standingAt } from './walker.ts';

/** The value pinned under `name` in a crate's file both languages' tests read: lines of a name, a space, then it. */
function pinned(crate: string, name: string): string {
  const pins = readFileSync(new URL(`../../../crates/${crate}/agreed.txt`, import.meta.url), 'utf8');
  const line = pins.split('\n').find((each) => each.startsWith(`${name} `));
  assert.ok(line, `${name} is pinned`);
  return line.slice(name.length + 1);
}

/** FNV-1a 64 over each number's little-endian bits, in order, as the crates take their fingerprints. */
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

/** A course's block from the numbers the agreement writes. */
function blockOf(row: readonly number[]): Block {
  const [minX = 0, minY = 0, maxX = 0, maxY = 0, top = 0, bottom = 0] = row;
  return { minX, minY, maxX, maxY, top, bottom };
}

const STILL: Held = { forward: 0, sideways: 0, yaw: 0, run: false, crouch: false, jump: false, arms: IDLE };
const CRATE: Block = { minX: -5, minY: -4, maxX: 5, maxY: -1, top: 1.7, bottom: 0 };
/** Arms that press `button` once. */
const pressing = (button: 'swing' | 'fire'): ArmsHeld => ({ ...IDLE, [button]: { pressed: true, held: true } });
/** A fighter standing at the course's start, its arms stowed. */
const starting = (): Fighter => armed(standingAt(...testground.START, testground.START_FACING));

/** `fighter` stepped `ticks` times under `held`. */
function stepped(combat: Combat, fighter: Fighter, held: Held, ticks = 1): Fighter {
  let now = fighter;
  for (let tick = 0; tick < ticks; tick++) now = combat.step(now, held);
  return now;
}

test("the walker's scripted run and sweep through combat's WebAssembly move to the fingerprint the walker pinned", () => {
  const combat = combatFrom(COMBAT_WASM);
  combat.setCourse(COURSE.map(blockOf));
  let fighter = armed(Float64Array.from(START));
  const run: number[] = [];
  for (const phase of SCRIPT) {
    const held = heldFrom(phase, 1);
    for (let tick = 0; tick < (phase[0] ?? 0); tick++) {
      fighter = combat.step(fighter, held);
      run.push(...fighter.subarray(0, BODY_FLOATS));
    }
  }
  for (const swept of SWEEP) {
    const body = armed(Float64Array.from(swept.slice(0, BODY_FLOATS)));
    run.push(...combat.step(body, heldFrom(swept, BODY_FLOATS)).subarray(0, BODY_FLOATS));
  }
  assert.equal(fingerprint(run), pinned('walker', 'walker.agreement'));
});

test("combat's scripted run through the WebAssembly comes to the fingerprint the crate pinned natively", () => {
  const combat = combatFrom(COMBAT_WASM);
  let fighter: Fighter = Float64Array.from(agreement.START);
  const run: number[] = [];
  for (const phase of agreement.SCRIPT) {
    const held = heldFrom(phase, 1, true);
    for (let tick = 0; tick < (phase[0] ?? 0); tick++) {
      fighter = combat.step(fighter, held);
      run.push(...fighter);
    }
  }
  assert.equal(fingerprint(run), pinned('combat', 'combat.agreement'));
});

test('a click with empty hands draws the last weapon held, read back as a draw under way, and swings as it arrives', () => {
  const combat = combatFrom(COMBAT_WASM);
  let fighter = combat.step(starting(), { ...STILL, arms: pressing('swing') });
  assert.deepEqual([readArms(fighter).wanted, readArms(fighter).moving], ['blade', null], 'the click wants the blade');
  fighter = combat.step(fighter, STILL);
  const drawing = readArms(fighter);
  assert.deepEqual([drawing.ready, drawing.moving?.weapon, drawing.moving?.draw], ['none', 'blade', true]);
  fighter = stepped(combat, fighter, STILL, BLADE_DRAW_TICKS - 2);
  assert.equal(readArms(fighter).moving?.progress, (BLADE_DRAW_TICKS - 1) / BLADE_DRAW_TICKS);
  fighter = combat.step(fighter, STILL);
  const swinging = readArms(fighter);
  assert.deepEqual([swinging.ready, swinging.swing, swinging.swings], ['blade', { way: 'left', elapsed: 1 / 60 }, 1]);
  fighter = stepped(combat, fighter, STILL, LANDS_TICKS - 2);
  assert.ok(!readArms(fighter).did.landed);
  fighter = combat.step(fighter, STILL);
  assert.deepEqual([readArms(fighter).did.landed, readArms(fighter).swing?.elapsed], [true, LANDS_TICKS / 60]);
});

test("the rifle's shot, magazine, reload and aim read back as the crate steps them", () => {
  const combat = combatFrom(COMBAT_WASM);
  let fighter = stepped(combat, starting(), { ...STILL, arms: { ...IDLE, ask: 'rifle' } });
  fighter = stepped(combat, fighter, STILL, RIFLE_DRAW_TICKS);
  assert.equal(readArms(fighter).ready, 'rifle');
  fighter = combat.step(fighter, { ...STILL, arms: pressing('fire') });
  const fired = readArms(fighter);
  assert.deepEqual([fired.did.pulled, fired.did.shot, fired.rifle.firing, fired.rifle.spent], [true, true, true, 1]);
  fighter = stepped(combat, fighter, STILL, 60);
  fighter = combat.step(fighter, { ...STILL, arms: { ...IDLE, reload: true } });
  assert.equal(readArms(fighter).rifle.reloading, 1 / RELOAD_TICKS);
  fighter = stepped(combat, fighter, STILL, RELOAD_TICKS);
  assert.deepEqual([readArms(fighter).rifle.reloading, readArms(fighter).rifle.spent], [null, 0]);
  fighter = stepped(combat, fighter, { ...STILL, arms: { ...IDLE, aim: true } }, RAISE_TICKS / 2);
  assert.deepEqual(readArms(fighter).aim, { holding: true, raised: 0.5, yaw: 0, pitch: 0 });
});

test('a walker stepped into a crate with the jump held mantles it, its progress rising, and lands on its top', () => {
  const combat = combatFrom(COMBAT_WASM);
  combat.setCourse([CRATE]);
  let fighter = combat.step(armed(standingAt(0, -0.6, 0, 0)), { ...STILL, forward: 1, jump: true });
  assert.deepEqual([readBody(fighter).pose, readBody(fighter).progress], ['mantle', 0]);
  const progress: number[] = [];
  while (readBody(fighter).pose === 'mantle') {
    fighter = combat.step(fighter, STILL);
    progress.push(readBody(fighter).progress);
  }
  assert.ok(progress.slice(0, -1).every((now, index) => index === 0 || now > (progress[index - 1] ?? 1)));
  const landed = readBody(fighter);
  assert.deepEqual([landed.pose, landed.z, landed.progress], ['land', 1.7, 0]);
  assert.ok(landed.y < -1, `it stands on the crate, at ${String(landed.y)}`);
});

test('a body reads back where it is, the way it faces, its speed and its pose as it walks, runs and crouches', () => {
  const combat = combatFrom(COMBAT_WASM);
  const here = armed(standingAt(1, 2, 0, 0.5));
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
  const walked = readBody(combat.step(here, east));
  assert.equal(walked.pose, 'walk');
  assert.ok(walked.x > 1 && Math.abs(walked.facing - Math.PI / 2) < 1e-12);
  assert.equal(readBody(combat.step(here, { ...east, run: true })).pose, 'run');
  const crept = readBody(combat.step(here, { ...east, crouch: true }));
  assert.deepEqual([crept.pose, crept.crouched, Math.abs(crept.eye - 0.9) < 1e-12], ['crouch_walk', true, true]);
  assert.ok(crept.speed > 0 && crept.speed < walked.speed);
  assert.equal(readBody(combat.step(here, { ...STILL, jump: true })).pose, 'jump');
  assert.deepEqual(
    [...POSES],
    ['idle', 'walk', 'run', 'crouch', 'crouch_walk', 'jump', 'fall', 'land', 'mantle', 'vault'],
  );
});

test('a step leaves the fighter it was handed as it was, and gives the same answer each time', () => {
  const combat = combatFrom(COMBAT_WASM);
  const fighter = armed(standingAt(1.5, -0.25, 0, 0.3));
  const held = { ...STILL, forward: 0.9, sideways: -0.3, run: true, arms: pressing('swing') };
  const first = combat.step(fighter, held);
  assert.deepEqual(fighter, armed(standingAt(1.5, -0.25, 0, 0.3)));
  assert.deepEqual(first, combat.step(fighter, held));
});

test('a course with a block turned inside out or not a number is refused, and the course before kept', () => {
  const combat = combatFrom(COMBAT_WASM);
  combat.setCourse([CRATE]);
  assert.throws(() => combat.setCourse([CRATE, { ...CRATE, minX: 6 }]), /refused the course, answering 2/);
  assert.throws(() => combat.setCourse([{ ...CRATE, top: Number.NaN }]), /refused the course, answering 2/);
  const fighter = combat.step(armed(standingAt(0, -0.6, 0, 0)), { ...STILL, forward: 1, jump: true });
  assert.equal(readBody(fighter).pose, 'mantle', 'the crate is kept');
});

test('a fighter that is no fighter is refused, not stepped or filled: a body in no mode, or arms holding no weapon', () => {
  const combat = combatFrom(COMBAT_WASM);
  const broken = armed(standingAt(0, 0, 0, 0));
  broken[BODY_MODE] = 7;
  const unarmed = armed(standingAt(0, 0, 0, 0));
  unarmed[FIGHTER_ARMS + ARMS_HAND] = 3;
  for (const fighter of [broken, unarmed, armed(standingAt(Number.NaN, 0, 0, 0))])
    assert.throws(() => combat.step(fighter, STILL), /refused a step, answering 2/);
  assert.throws(() => combat.fill(broken), /refused to fill a fighter, answering 2/);
  assert.throws(() => combat.fill(unarmed), /refused to fill a fighter, answering 2/);
});

test('a fighter with nothing of what it reads as is filled as a step writes it, but for what it did, and kept', () => {
  const combat = combatFrom(COMBAT_WASM);
  combat.setCourse([CRATE]);
  let fighter = combat.step(armed(standingAt(0, -0.6, 0, 0)), { ...STILL, arms: pressing('swing') });
  fighter = stepped(combat, fighter, STILL, BLADE_DRAW_TICKS);
  fighter = stepped(combat, fighter, { ...STILL, forward: 1, jump: true }, LANDS_TICKS - 1);
  assert.deepEqual([readBody(fighter).pose, readArms(fighter).did.landed], ['mantle', true]);
  const bare = fighter.map((number, index) => (index >= BODY_POSE && index < BODY_FLOATS ? 0 : number));
  const filled = combat.fill(bare);
  assert.deepEqual(
    [...filled.subarray(0, FIGHTER_ARMS + ARMS_LANDED)],
    [...fighter.subarray(0, FIGHTER_ARMS + ARMS_LANDED)],
  );
  assert.equal(readArms(filled).did.landed, false, 'what a tick did is no fill');
  assert.ok(
    bare.slice(BODY_POSE, BODY_FLOATS).every((number) => number === 0),
    'the fighter handed in is left as it was',
  );
});

test('two fighters are the same to the bit in their state alone: a zero below zero differs, and so do their arms', () => {
  const fighter = armed(standingAt(0, 1, 0, 0));
  assert.ok(sameBits(fighter, armed(standingAt(0, 1, 0, 0))));
  assert.ok(!sameBits(fighter, armed(standingAt(-0, 1, 0, 0))));
  const read = fighter.map((number, index) => (index >= BODY_POSE && index < BODY_FLOATS ? 9 : number));
  assert.ok(sameBits(fighter, read), 'what a body reads as does not count');
  const did = Float64Array.from(fighter);
  did[FIGHTER_ARMS + ARMS_LANDED] = 1;
  assert.ok(sameBits(fighter, did), 'what the arms did does not count');
  const moved = Float64Array.from(fighter);
  moved[BODY_X] = Number.MIN_VALUE;
  assert.ok(!sameBits(fighter, moved));
  const drawn = Float64Array.from(fighter);
  drawn[FIGHTER_ARMS + ARMS_HAND] = 1;
  assert.ok(!sameBits(fighter, drawn), 'arms count');
});

test("a module whose exports are not exactly combat's door is refused at load", () => {
  assert.throws(() => combatFrom(ROOM_WASM), /exports function room_.*lacks function combat_step/);
});

test('combat that lays its numbers out otherwise than this build is refused at load', () => {
  const moved = [...COMBAT_LAYOUT.slice(0, -1), 7];
  assert.throws(() => combatFrom(COMBAT_WASM, moved), /lays its numbers out as 0,1,2,.*63, this build as .*7/);
});

test('combat that does not download is refused as not loaded, apart from one refused at load', async (t) => {
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('not found', { status: 404 })));
  await assert.rejects(loadCombat(), CombatNotLoaded);
});
