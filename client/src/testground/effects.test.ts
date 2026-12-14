import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEEL } from '../platform/testgroundFeel.ts';
import { Camera, STILL } from './camera.ts';
import { Effects } from './effects.ts';
import type { Player } from './player.ts';
import { STRIKE_S } from './swingFeel.ts';

const RAMP = [
  [0, 0, 0],
  [0.3, 0.3, 0.3],
  [0.6, 0.6, 0.6],
  [1, 1, 1],
] as const;
const RAMPS = { shot: RAMP, dust: RAMP, chips: RAMP, scorch: RAMP };

/** A figure as the effects read it. */
function playerOf(over: Partial<Record<string, unknown>> = {}, blade: Partial<Record<string, unknown>> = {}) {
  const struck = { striking: null, elapsed: null, swings: 0, ...blade };
  const aim = { raised: 0 };
  return { shotLeft: false, bladeLanded: false, firstPerson: false, aim, ...over, blade: struck } as unknown as Player;
}

test('a landed blow leans the view, which never turns while a crosshair shows, and none with the kick off', () => {
  const effects = new Effects();
  effects.stepped(1 / 60, playerOf({ bladeLanded: true }, { striking: 'left' }));
  effects.stepped(1 / 60, playerOf());
  const free = effects.viewKick(playerOf(), false);
  assert.ok(free.yaw < 0 && free.ahead > 0, 'leans left and in');
  const aimed = effects.viewKick(playerOf(), true);
  assert.deepEqual([aimed.yaw, aimed.pitch, aimed.ahead], [0, 0, free.ahead]);
  effects.feel = { ...FEEL, kick: false };
  assert.deepEqual(effects.viewKick(playerOf(), false), { yaw: 0, pitch: 0, ahead: 0 });
});

test('the lunge drives the figure, carries the eye half as far in first person, and stops with the lunge off', () => {
  const effects = new Effects();
  effects.feel = { ...FEEL, kick: false };
  const thrust = { striking: 'up', elapsed: STRIKE_S, swings: 1 };
  assert.ok(Math.abs(effects.lunge(playerOf({}, thrust)).ahead - 0.32) < 1e-9);
  assert.ok(Math.abs(effects.viewKick(playerOf({ firstPerson: true }, thrust), false).ahead - 0.16) < 1e-9);
  assert.equal(effects.viewKick(playerOf({}, thrust), false).ahead, 0, 'the third-person eye stays');
  effects.still = true;
  assert.deepEqual(effects.viewKick(playerOf({ firstPerson: true }, thrust), false), STILL, 'reduced motion');
  effects.still = false;
  effects.feel = { ...FEEL, lunge: false };
  assert.deepEqual(effects.lunge(playerOf({}, thrust)), { ahead: 0, down: 0 });
});

test('a round that left fires once, from the muzzle as drawn, and none without a muzzle', () => {
  const effects = new Effects();
  const seen = new Camera().seen([0, 0, 1.7], 0, 0, 1.6, [], 1);
  const meshed = () => effects.meshes(1 / 60, seen, playerOf(), [0, 0, 0], false, 0, RAMPS).marks.length;
  effects.fire([0.3, -0.5, 1.4], seen, []);
  assert.equal(meshed(), 0, 'nothing due');
  effects.stepped(1 / 60, playerOf({ shotLeft: true }));
  effects.fire(null, seen, []);
  effects.fire([0.3, -0.5, 1.4], seen, []);
  assert.equal(meshed(), 0, 'given up without a muzzle');
  effects.stepped(1 / 60, playerOf({ shotLeft: true }));
  effects.fire([0.3, -0.5, 1.4], seen, []);
  assert.ok(meshed() > 0);
});

test('a shot kicks the view up from the next frame, less at the sights, a third in third person, even unseen', () => {
  const seen = new Camera().seen([0, 0, 1.7], 0, 0, 1.6, [], 1);
  const kickAfter = (player: Player) => {
    const effects = new Effects();
    effects.feel = { ...FEEL, shake: false };
    effects.stepped(1 / 60, playerOf({ shotLeft: true }));
    effects.fire(null, seen, []);
    assert.equal(effects.viewKick(player, true).pitch, 0, 'not before the next frame');
    effects.stepped(0.04, playerOf());
    return effects.viewKick(player, true);
  };
  const hip = kickAfter(playerOf({ firstPerson: true }));
  const sights = kickAfter(playerOf({ firstPerson: true, aim: { raised: 1 } }));
  const third = kickAfter(playerOf());
  assert.ok(hip.pitch < 0 && hip.yaw > 0, 'up, and a little to the right');
  assert.ok(Math.abs(sights.pitch - hip.pitch * 0.6) < 1e-12);
  assert.ok(Math.abs(third.pitch - hip.pitch / 3) < 1e-12);
});

test('a shot blooms the crosshair and lights the hands, each only with its switch on', () => {
  const effects = new Effects();
  const seen = new Camera().seen([0, 0, 1.7], 0, 0, 1.6, [], 1);
  effects.stepped(1 / 60, playerOf({ shotLeft: true }));
  effects.fire([0.3, -0.5, 1.4], seen, []);
  assert.ok(effects.bloom > 0 && effects.lit.lift > 0);
  effects.feel = { ...FEEL, bloom: false, lit: false };
  assert.ok(effects.bloom === 0 && effects.lit.lift === 0);
});

test('the figure’s own swing smears its card in third person with the arcs on, never in first person', () => {
  const effects = new Effects();
  const cut = { striking: 'left', elapsed: STRIKE_S, swings: 1 };
  assert.equal(Math.abs(effects.smear(playerOf({}, cut), false, 0, [1, 0]) ?? 0), 4);
  assert.equal(effects.smear(playerOf({ firstPerson: true }, cut), false, 0, [1, 0]), null);
  assert.equal(effects.smear(playerOf(), false, 0, [1, 0]), null, 'no blow');
  effects.feel = { ...FEEL, arc: false };
  assert.equal(effects.smear(playerOf({}, cut), false, 0, [1, 0]), null);
});
